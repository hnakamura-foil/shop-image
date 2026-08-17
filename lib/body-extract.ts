import sharp from "sharp";
import { ensureModels } from "./models";
import { segmentHuman } from "./human-seg";
import { detectTextRects } from "./ocr";
import { outputPath } from "./storage";
import type { Quality } from "./cost";
import {
  largestComponentBBox,
  maskBBox,
  type Rect,
} from "./geometry";

const CANVAS = 1600;

const THRESHOLD: Record<Quality, number> = {
  low: 200,
  medium: 170,
  high: 140,
};

const FEATHER: Record<Quality, number> = {
  low: 0,
  medium: 1,
  high: 2,
};

type Rgb = { r: number; g: number; b: number };

async function normalizeSource(sourceAbsPath: string) {
  return sharp(sourceAbsPath).rotate().ensureAlpha().raw().toBuffer({
    resolveWithObject: true,
  });
}

function softenMask(
  mask: Buffer,
  width: number,
  height: number,
  feather: number,
) {
  if (feather <= 0) return mask;
  const out = Buffer.from(mask);
  for (let pass = 0; pass < feather; pass++) {
    const next = Buffer.from(out);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        let sum = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            sum += out[(y + dy) * width + (x + dx)];
          }
        }
        next[y * width + x] = Math.round(sum / 9);
      }
    }
    out.set(next);
  }
  return out;
}

function closeMask(
  mask: Buffer,
  width: number,
  height: number,
  radius: number,
) {
  if (radius <= 0) return mask;
  const dilate = Buffer.alloc(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x] < 128) continue;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      for (let yy = y0; yy <= y1; yy++) {
        dilate.fill(255, yy * width + x0, yy * width + x1 + 1);
      }
    }
  }
  const out = Buffer.alloc(width * height, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (dilate[y * width + x] >= 128) continue;
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(height - 1, y + radius);
      const x0 = Math.max(0, x - radius);
      const x1 = Math.min(width - 1, x + radius);
      for (let yy = y0; yy <= y1; yy++) {
        out.fill(0, yy * width + x0, yy * width + x1 + 1);
      }
    }
  }
  return out;
}

function keepLargestComponent(
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
) {
  const box = largestComponentBBox(mask, width, height, threshold);
  if (!box) return mask;
  const out = Buffer.alloc(width * height);
  const seen = Buffer.alloc(width * height);
  const qx = new Int32Array(width * height);
  const qy = new Int32Array(width * height);
  let best = 0;
  let bestX = box.x;
  let bestY = box.y;

  for (let y = box.y; y < box.y + box.h; y++) {
    for (let x = box.x; x < box.x + box.w; x++) {
      const start = y * width + x;
      if (mask[start] < threshold || seen[start]) continue;
      let head = 0;
      let tail = 0;
      qx[0] = x;
      qy[0] = y;
      tail = 1;
      seen[start] = 1;
      let count = 0;
      let seedX = x;
      let seedY = y;
      while (head < tail) {
        const cx = qx[head];
        const cy = qy[head];
        head += 1;
        count += 1;
        const nbs = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of nbs) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const ni = ny * width + nx;
          if (seen[ni] || mask[ni] < threshold) continue;
          seen[ni] = 1;
          qx[tail] = nx;
          qy[tail] = ny;
          tail += 1;
        }
      }
      if (count > best) {
        best = count;
        bestX = seedX;
        bestY = seedY;
      }
    }
  }

  seen.fill(0);
  let head = 0;
  let tail = 0;
  qx[0] = bestX;
  qy[0] = bestY;
  tail = 1;
  seen[bestY * width + bestX] = 1;
  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head];
    head += 1;
    out[cy * width + cx] = mask[cy * width + cx];
    const nbs = [
      [cx - 1, cy],
      [cx + 1, cy],
      [cx, cy - 1],
      [cx, cy + 1],
    ];
    for (const [nx, ny] of nbs) {
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const ni = ny * width + nx;
      if (seen[ni] || mask[ni] < threshold) continue;
      seen[ni] = 1;
      qx[tail] = nx;
      qy[tail] = ny;
      tail += 1;
    }
  }
  return out;
}

function punchNonBodyText(
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
  texts: Rect[],
) {
  const out = Buffer.from(mask);
  for (const text of texts) {
    const x0 = Math.max(0, text.x);
    const y0 = Math.max(0, text.y);
    const x1 = Math.min(width, text.x + text.w);
    const y1 = Math.min(height, text.y + text.h);
    let body = 0;
    let total = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        total += 1;
        if (out[y * width + x] >= threshold) body += 1;
      }
    }
    if (total === 0 || body / total >= 0.18) continue;
    for (let y = y0; y < y1; y++) {
      out.fill(0, y * width + x0, y * width + x1);
    }
  }
  return out;
}

function countForeground(mask: Buffer, threshold: number) {
  let n = 0;
  for (const v of mask) if (v >= threshold) n++;
  return n;
}

function medianRgb(samples: [number, number, number][]): Rgb {
  const mid = (values: number[]) => {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 236;
  };
  return {
    r: mid(samples.map((s) => s[0])),
    g: mid(samples.map((s) => s[1])),
    b: mid(samples.map((s) => s[2])),
  };
}

function sampleMainBackground(
  image: Buffer,
  mask: Buffer,
  width: number,
  height: number,
  channels: number,
): Rgb {
  const samples: [number, number, number][] = [];
  const bandY = Math.max(2, Math.floor(height * 0.07));
  const bandX = Math.max(2, Math.floor(width * 0.05));

  const push = (x: number, y: number) => {
    const i = y * width + x;
    if (mask[i] >= 96) return;
    const o = i * channels;
    samples.push([image[o], image[o + 1], image[o + 2]]);
  };

  for (let y = 0; y < bandY; y++) {
    for (let x = 0; x < width; x++) push(x, y);
  }
  for (let y = height - bandY; y < height; y++) {
    for (let x = 0; x < width; x++) push(x, y);
  }
  for (let y = bandY; y < height - bandY; y++) {
    for (let x = 0; x < bandX; x++) push(x, y);
    for (let x = width - bandX; x < width; x++) push(x, y);
  }

  if (samples.length < 8) {
    for (const [x, y] of [
      [0, 0],
      [width - 1, 0],
      [0, height - 1],
      [width - 1, height - 1],
    ] as const) {
      const o = (y * width + x) * channels;
      samples.push([image[o], image[o + 1], image[o + 2]]);
    }
  }
  return medianRgb(samples);
}

function compositeBodyOnBackground(options: {
  image: Buffer;
  mask: Buffer;
  width: number;
  height: number;
  channels: number;
  threshold: number;
  bg: Rgb;
}) {
  const { image, mask, width, height, channels, threshold, bg } = options;
  const out = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i++) {
    const o = i * channels;
    const keep = mask[i];
    if (keep >= threshold) {
      out[o] = image[o];
      out[o + 1] = image[o + 1];
      out[o + 2] = image[o + 2];
      if (channels === 4) out[o + 3] = 255;
      continue;
    }
    if (keep > threshold - 40) {
      const t = (keep - (threshold - 40)) / 40;
      out[o] = Math.round(image[o] * t + bg.r * (1 - t));
      out[o + 1] = Math.round(image[o + 1] * t + bg.g * (1 - t));
      out[o + 2] = Math.round(image[o + 2] * t + bg.b * (1 - t));
    } else {
      out[o] = bg.r;
      out[o + 1] = bg.g;
      out[o + 2] = bg.b;
    }
    if (channels === 4) out[o + 3] = 255;
  }
  return out;
}

function cropRaw(
  src: Buffer,
  srcW: number,
  srcH: number,
  channels: number,
  rect: Rect,
) {
  const out = Buffer.alloc(rect.w * rect.h * channels);
  for (let y = 0; y < rect.h; y++) {
    const sy = rect.y + y;
    if (sy < 0 || sy >= srcH) continue;
    for (let x = 0; x < rect.w; x++) {
      const sx = rect.x + x;
      if (sx < 0 || sx >= srcW) continue;
      src.copy(
        out,
        (y * rect.w + x) * channels,
        (sy * srcW + sx) * channels,
        (sy * srcW + sx) * channels + channels,
      );
    }
  }
  return out;
}

function paintRaw(
  dest: Buffer,
  destW: number,
  destH: number,
  channels: number,
  src: Buffer,
  srcW: number,
  srcH: number,
  ox: number,
  oy: number,
) {
  for (let y = 0; y < srcH; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= destH) continue;
    for (let x = 0; x < srcW; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= destW) continue;
      src.copy(
        dest,
        (dy * destW + dx) * channels,
        (y * srcW + x) * channels,
        (y * srcW + x) * channels + channels,
      );
    }
  }
}

async function resizeRaw(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
  destW: number,
  destH: number,
) {
  const resized = await sharp(data, {
    raw: { width, height, channels: channels as 1 | 3 | 4 },
  })
    .resize(destW, destH, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buf = Buffer.from(resized.data);
  if (resized.info.channels === channels) return buf;
  const out = Buffer.alloc(destW * destH * channels);
  const from = resized.info.channels;
  for (let i = 0; i < destW * destH; i++) {
    const s = i * from;
    const d = i * channels;
    out[d] = buf[s] ?? 0;
    if (channels === 1) continue;
    out[d + 1] = buf[s + Math.min(1, from - 1)] ?? 0;
    out[d + 2] = buf[s + Math.min(2, from - 1)] ?? 0;
    if (channels === 4) out[d + 3] = 255;
  }
  return out;
}

function fillCanvas(
  width: number,
  height: number,
  channels: number,
  color: Rgb,
) {
  const out = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i++) {
    const o = i * channels;
    out[o] = color.r;
    out[o + 1] = color.g;
    out[o + 2] = color.b;
    if (channels === 4) out[o + 3] = 255;
  }
  return out;
}

export async function extractBodyLocal(options: {
  sourceAbsPath: string;
  destAbsPath: string;
  quality: Quality;
  prompt?: string;
}) {
  await ensureModels();
  const { data: workData, info } = await normalizeSource(options.sourceAbsPath);
  const data = Buffer.from(workData);
  const { width, height, channels } = info;
  const threshold = THRESHOLD[options.quality] ?? THRESHOLD.medium;
  const feather = FEATHER[options.quality] ?? FEATHER.medium;

  let mask = await segmentHuman({
    image: data,
    width,
    height,
    channels,
  });
  mask = softenMask(mask, width, height, feather);
  mask = closeMask(mask, width, height, 2);

  const texts = await detectTextRects({
    image: data,
    width,
    height,
    channels,
  });
  mask = punchNonBodyText(mask, width, height, threshold, texts);
  mask = keepLargestComponent(mask, width, height, threshold);

  const foreground = countForeground(mask, threshold);
  if (foreground < width * height * 0.005) {
    throw new Error(
      "No person or clothing detected. Use a photo with a visible body.",
    );
  }

  const bodyBox = maskBBox(mask, width, height, threshold);
  if (!bodyBox) {
    throw new Error(
      "No person or clothing detected. Use a photo with a visible body.",
    );
  }

  const bg = sampleMainBackground(data, mask, width, height, channels);
  const cutout = compositeBodyOnBackground({
    image: data,
    mask,
    width,
    height,
    channels,
    threshold,
    bg,
  });

  const pad = 8;
  const cropRect: Rect = {
    x: Math.max(0, bodyBox.x - pad),
    y: Math.max(0, bodyBox.y - pad),
    w: Math.min(width - Math.max(0, bodyBox.x - pad), bodyBox.w + pad * 2),
    h: Math.min(height - Math.max(0, bodyBox.y - pad), bodyBox.h + pad * 2),
  };

  const bodyCrop = cropRaw(cutout, width, height, channels, cropRect);
  const scale = CANVAS / Math.max(cropRect.w, cropRect.h);
  const bodyW = Math.max(1, Math.min(CANVAS, Math.round(cropRect.w * scale)));
  const bodyH = Math.max(1, Math.min(CANVAS, Math.round(cropRect.h * scale)));
  const ox = Math.floor((CANVAS - bodyW) / 2);
  const oy = Math.floor((CANVAS - bodyH) / 2);

  const scaled = await resizeRaw(
    bodyCrop,
    cropRect.w,
    cropRect.h,
    channels,
    bodyW,
    bodyH,
  );

  const canvas = fillCanvas(CANVAS, CANVAS, channels, bg);
  paintRaw(canvas, CANVAS, CANVAS, channels, scaled, bodyW, bodyH, ox, oy);

  await sharp(canvas, {
    raw: { width: CANVAS, height: CANVAS, channels: channels as 3 | 4 },
  })
    .png()
    .toFile(options.destAbsPath);

  return {
    costUsd: 0,
    usage: {
      method: "body-cutout-main-bg",
      canvas: CANVAS,
      foregroundPixels: foreground,
      bodyBox,
      cropRect,
      bodyOnCanvas: { x: ox, y: oy, w: bodyW, h: bodyH },
      backgroundColor: bg,
      quality: options.quality,
    },
  };
}

export function outputPathForItem(itemId: string) {
  return outputPath(`${itemId}.png`);
}
