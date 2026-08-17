import sharp from "sharp";
import { ensureModels } from "./models";
import { segmentHuman } from "./human-seg";
import { detectTextRects } from "./ocr";
import { generateMarginBackground } from "./openai";
import { outputPath } from "./storage";
import type { Quality } from "./cost";
import {
  largestBodyRect,
  largestComponentBBox,
  maskBBox,
  type Rect,
} from "./geometry";

const CANVAS = 1600;
const DETECT_THRESHOLD = 170;
const DETECT_FEATHER = 1;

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

function countForeground(mask: Buffer, threshold: number) {
  let n = 0;
  for (const v of mask) if (v >= threshold) n++;
  return n;
}

function medianRgb(samples: [number, number, number][]): Rgb {
  const mid = (values: number[]) => {
    const sorted = values.slice().sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)] ?? 245;
  };
  return {
    r: mid(samples.map((s) => s[0])),
    g: mid(samples.map((s) => s[1])),
    b: mid(samples.map((s) => s[2])),
  };
}

function sampleNearbyColor(
  image: Buffer,
  mask: Buffer,
  width: number,
  height: number,
  channels: number,
  threshold: number,
  body: Rect,
): Rgb {
  const samples: [number, number, number][] = [];
  const x0 = Math.max(0, body.x - 24);
  const y0 = Math.max(0, body.y - 24);
  const x1 = Math.min(width, body.x + body.w + 24);
  const y1 = Math.min(height, body.y + body.h + 24);

  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * width + x;
      if (mask[i] >= threshold) continue;
      let nearBody = false;
      for (let dy = -6; dy <= 6 && !nearBody; dy++) {
        for (let dx = -6; dx <= 6; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          if (mask[ny * width + nx] >= threshold) {
            nearBody = true;
            break;
          }
        }
      }
      if (!nearBody) continue;
      const o = i * channels;
      samples.push([image[o], image[o + 1], image[o + 2]]);
      if (samples.length > 6000) break;
    }
    if (samples.length > 6000) break;
  }

  if (samples.length < 12) {
    for (let i = 0; i < width * height; i += 5) {
      if (mask[i] >= threshold) continue;
      const o = i * channels;
      samples.push([image[o], image[o + 1], image[o + 2]]);
      if (samples.length > 4000) break;
    }
  }

  if (samples.length === 0) return { r: 236, g: 236, b: 236 };
  return medianRgb(samples);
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
    if (channels === 1) {
      out[d] = buf[s] ?? 0;
      continue;
    }
    out[d] = buf[s] ?? 0;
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

function fillRect(
  dest: Buffer,
  destW: number,
  destH: number,
  channels: number,
  rect: Rect,
  color: Rgb,
) {
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(destW, rect.x + rect.w);
  const y1 = Math.min(destH, rect.y + rect.h);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const o = (y * destW + x) * channels;
      dest[o] = color.r;
      dest[o + 1] = color.g;
      dest[o + 2] = color.b;
      if (channels === 4) dest[o + 3] = 255;
    }
  }
}

function copySeam(
  dest: Buffer,
  destW: number,
  destH: number,
  channels: number,
  src: Buffer,
  srcW: number,
  srcH: number,
  srcX: number,
  srcY: number,
  destX: number,
  destY: number,
  copyW: number,
  copyH: number,
) {
  for (let y = 0; y < copyH; y++) {
    const sy = Math.max(0, Math.min(srcH - 1, srcY + y));
    const dy = destY + y;
    if (dy < 0 || dy >= destH) continue;
    for (let x = 0; x < copyW; x++) {
      const sx = Math.max(0, Math.min(srcW - 1, srcX + x));
      const dx = destX + x;
      if (dx < 0 || dx >= destW) continue;
      src.copy(
        dest,
        (dy * destW + dx) * channels,
        (sy * srcW + sx) * channels,
        (sy * srcW + sx) * channels + channels,
      );
    }
  }
}

function marginRects(body: Rect): Rect[] {
  const { x, y, w, h } = body;
  const out: Rect[] = [];
  if (h >= w) {
    if (x >= 2) out.push({ x: 0, y: 0, w: x, h: CANVAS });
    const right = CANVAS - (x + w);
    if (right >= 2) out.push({ x: x + w, y: 0, w: right, h: CANVAS });
    return out;
  }
  if (y >= 2) out.push({ x: 0, y: 0, w: CANVAS, h: y });
  const bottom = CANVAS - (y + h);
  if (bottom >= 2) out.push({ x: 0, y: y + h, w: CANVAS, h: bottom });
  return out;
}

function paintSimpleMargin(
  dest: Buffer,
  destW: number,
  destH: number,
  channels: number,
  margin: Rect,
  body: Rect,
  bodyPixels: Buffer,
  nearby: Rgb,
) {
  fillRect(dest, destW, destH, channels, margin, nearby);
  const seam = 6;
  if (margin.w < margin.h) {
    if (margin.x < body.x) {
      copySeam(
        dest,
        destW,
        destH,
        channels,
        bodyPixels,
        body.w,
        body.h,
        0,
        0,
        margin.x + margin.w - seam,
        body.y,
        seam,
        body.h,
      );
    } else {
      copySeam(
        dest,
        destW,
        destH,
        channels,
        bodyPixels,
        body.w,
        body.h,
        body.w - seam,
        0,
        margin.x,
        body.y,
        seam,
        body.h,
      );
    }
    return;
  }
  if (margin.y < body.y) {
    copySeam(
      dest,
      destW,
      destH,
      channels,
      bodyPixels,
      body.w,
      body.h,
      0,
      0,
      body.x,
      margin.y + margin.h - seam,
      body.w,
      seam,
    );
  } else {
    copySeam(
      dest,
      destW,
      destH,
      channels,
      bodyPixels,
      body.w,
      body.h,
      0,
      body.h - seam,
      body.x,
      margin.y,
      body.w,
      seam,
    );
  }
}

async function rawToPng(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
) {
  const minEdge = 256;
  const scale = Math.max(1, minEdge / Math.min(width, height));
  return sharp(data, {
    raw: { width, height, channels: channels as 3 | 4 },
  })
    .resize(Math.round(width * scale), Math.round(height * scale), {
      fit: "fill",
    })
    .png()
    .toBuffer();
}

async function pngToRaw(
  png: Buffer,
  width: number,
  height: number,
  channels: number,
) {
  const raw = await sharp(png)
    .resize(width, height, { fit: "fill" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buf = Buffer.from(raw.data);
  const from = raw.info.channels;
  if (from === channels) return buf;
  const out = Buffer.alloc(width * height * channels);
  for (let i = 0; i < width * height; i++) {
    const s = i * from;
    const d = i * channels;
    out[d] = buf[s] ?? 0;
    out[d + 1] = buf[s + Math.min(1, from - 1)] ?? 0;
    out[d + 2] = buf[s + Math.min(2, from - 1)] ?? 0;
    if (channels === 4) out[d + 3] = 255;
  }
  return out;
}

function restoreRect(
  dest: Buffer,
  snapshot: Buffer,
  destW: number,
  channels: number,
  rect: Rect,
) {
  for (let y = 0; y < rect.h; y++) {
    const dy = rect.y + y;
    for (let x = 0; x < rect.w; x++) {
      const dx = rect.x + x;
      const o = (dy * destW + dx) * channels;
      snapshot.copy(dest, o, o, o + channels);
    }
  }
}

function paintRect(
  dest: Buffer,
  destW: number,
  destH: number,
  channels: number,
  src: Buffer,
  srcW: number,
  srcH: number,
  rect: Rect,
) {
  for (let y = 0; y < rect.h; y++) {
    const dy = rect.y + y;
    if (dy < 0 || dy >= destH) continue;
    for (let x = 0; x < rect.w; x++) {
      const dx = rect.x + x;
      if (dx < 0 || dx >= destW) continue;
      const sx = Math.min(srcW - 1, x);
      const sy = Math.min(srcH - 1, y);
      src.copy(
        dest,
        (dy * destW + dx) * channels,
        (sy * srcW + sx) * channels,
        (sy * srcW + sx) * channels + channels,
      );
    }
  }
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

  const rawMask = await segmentHuman({
    image: data,
    width,
    height,
    channels,
  });
  const mask = softenMask(rawMask, width, height, DETECT_FEATHER);
  const foreground = countForeground(mask, DETECT_THRESHOLD);
  if (foreground < width * height * 0.005) {
    throw new Error(
      "No person or clothing detected. Use a photo with a visible body.",
    );
  }

  const bodyBox =
    largestComponentBBox(mask, width, height, DETECT_THRESHOLD) ??
    maskBBox(mask, width, height, DETECT_THRESHOLD);
  if (!bodyBox) {
    throw new Error(
      "No person or clothing detected. Use a photo with a visible body.",
    );
  }

  const texts = await detectTextRects({
    image: data,
    width,
    height,
    channels,
  });

  const mainRect = largestBodyRect({
    body: bodyBox,
    mask,
    texts,
    width,
    height,
    threshold: DETECT_THRESHOLD,
  });

  const nearby = sampleNearbyColor(
    data,
    mask,
    width,
    height,
    channels,
    DETECT_THRESHOLD,
    mainRect,
  );

  const bodyCrop = cropRaw(data, width, height, channels, mainRect);
  const scale = CANVAS / Math.max(mainRect.w, mainRect.h);
  const bodyW = Math.max(1, Math.min(CANVAS, Math.round(mainRect.w * scale)));
  const bodyH = Math.max(1, Math.min(CANVAS, Math.round(mainRect.h * scale)));
  const ox = Math.floor((CANVAS - bodyW) / 2);
  const oy = Math.floor((CANVAS - bodyH) / 2);

  const scaledBody = await resizeRaw(
    bodyCrop,
    mainRect.w,
    mainRect.h,
    channels,
    bodyW,
    bodyH,
  );

  const canvas = fillCanvas(CANVAS, CANVAS, channels, nearby);
  paintRaw(canvas, CANVAS, CANVAS, channels, scaledBody, bodyW, bodyH, ox, oy);
  const bodyOnCanvas: Rect = { x: ox, y: oy, w: bodyW, h: bodyH };
  const bodySnapshot = Buffer.from(canvas);

  const bodyPng = await rawToPng(scaledBody, bodyW, bodyH, channels);
  const margins = marginRects(bodyOnCanvas);
  let costUsd = 0;
  const usages: unknown[] = [];

  for (const margin of margins) {
    const simple = Buffer.alloc(CANVAS * CANVAS * channels);
    paintSimpleMargin(
      simple,
      CANVAS,
      CANVAS,
      channels,
      margin,
      bodyOnCanvas,
      scaledBody,
      nearby,
    );
    const strip = cropRaw(simple, CANVAS, CANVAS, channels, margin);
    const result = await generateMarginBackground({
      simpleStripPng: await rawToPng(strip, margin.w, margin.h, channels),
      bodyPng,
      prompt: options.prompt ?? "",
      quality: options.quality,
    });
    costUsd += result.costUsd;
    usages.push(result.usage);

    const painted = await pngToRaw(result.png, margin.w, margin.h, channels);
    paintRect(
      canvas,
      CANVAS,
      CANVAS,
      channels,
      painted,
      margin.w,
      margin.h,
      margin,
    );
    restoreRect(canvas, bodySnapshot, CANVAS, channels, bodyOnCanvas);
  }

  await sharp(canvas, {
    raw: { width: CANVAS, height: CANVAS, channels: channels as 3 | 4 },
  })
    .png()
    .toFile(options.destAbsPath);

  return {
    costUsd,
    usage: {
      method: "body-crop-ai-margin-bg",
      canvas: CANVAS,
      foregroundPixels: foreground,
      mainRect,
      bodyOnCanvas,
      scale,
      nearbyColor: nearby,
      margins: margins.length,
      openaiCalls: usages.length,
      openai: usages,
      quality: options.quality,
    },
  };
}

export function outputPathForItem(itemId: string) {
  return outputPath(`${itemId}.png`);
}
