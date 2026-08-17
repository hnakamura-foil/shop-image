export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export function area(rect: Rect) {
  return Math.max(0, rect.w) * Math.max(0, rect.h);
}

export function clampRect(rect: Rect, bounds: Rect): Rect {
  const x = Math.max(bounds.x, Math.min(rect.x, bounds.x + bounds.w));
  const y = Math.max(bounds.y, Math.min(rect.y, bounds.y + bounds.h));
  const right = Math.min(bounds.x + bounds.w, Math.max(x, rect.x + rect.w));
  const bottom = Math.min(bounds.y + bounds.h, Math.max(y, rect.y + rect.h));
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.max(1, Math.round(right - x)),
    h: Math.max(1, Math.round(bottom - y)),
  };
}

export function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function intersection(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= x || bottom <= y) return null;
  return { x, y, w: right - x, h: bottom - y };
}

export function inflate(rect: Rect, pad: number, bounds: Rect): Rect {
  return clampRect(
    {
      x: rect.x - pad,
      y: rect.y - pad,
      w: rect.w + pad * 2,
      h: rect.h + pad * 2,
    },
    bounds,
  );
}

export function boxToRect(box: number[][] | undefined): Rect | null {
  if (!box || box.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of box) {
    const x = Number(point[0]);
    const y = Number(point[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return null;
  return {
    x: Math.floor(minX),
    y: Math.floor(minY),
    w: Math.max(1, Math.ceil(maxX - minX)),
    h: Math.max(1, Math.ceil(maxY - minY)),
  };
}

export function maskBBox(
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      if (mask[row + x] < threshold) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function textHitsRect(rect: Rect, texts: Rect[], unavoidable: Rect[]) {
  for (const text of texts) {
    if (!intersects(rect, text)) continue;
    const isUnavoidable = unavoidable.some((coreText) =>
      intersects(coreText, text),
    );
    if (!isUnavoidable) return true;
  }
  return false;
}

function shrinkToExcludeText(
  rect: Rect,
  core: Rect,
  texts: Rect[],
  bounds: Rect,
): Rect {
  let next = { ...rect };
  for (const text of texts) {
    const hit = intersection(next, text);
    if (!hit) continue;
    if (intersects(text, core)) continue;

    const leftGap = text.x + text.w - next.x;
    const rightGap = next.x + next.w - text.x;
    const topGap = text.y + text.h - next.y;
    const bottomGap = next.y + next.h - text.y;
    const minGap = Math.min(leftGap, rightGap, topGap, bottomGap);

    if (minGap === leftGap && text.x + text.w <= core.x) {
      next = {
        x: text.x + text.w,
        y: next.y,
        w: next.x + next.w - (text.x + text.w),
        h: next.h,
      };
    } else if (minGap === rightGap && text.x >= core.x + core.w) {
      next = { ...next, w: text.x - next.x };
    } else if (minGap === topGap && text.y + text.h <= core.y) {
      next = {
        x: next.x,
        y: text.y + text.h,
        w: next.w,
        h: next.y + next.h - (text.y + text.h),
      };
    } else if (minGap === bottomGap && text.y >= core.y + core.h) {
      next = { ...next, h: text.y - next.y };
    }
  }
  next = {
    x: Math.min(next.x, core.x),
    y: Math.min(next.y, core.y),
    w: Math.max(next.x + next.w, core.x + core.w) - Math.min(next.x, core.x),
    h: Math.max(next.y + next.h, core.y + core.h) - Math.min(next.y, core.y),
  };
  return clampRect(next, bounds);
}

function expandSide(
  rect: Rect,
  side: "left" | "right" | "top" | "bottom",
  texts: Rect[],
  unavoidable: Rect[],
  bounds: Rect,
): Rect {
  const loHi =
    side === "left"
      ? [bounds.x, rect.x]
      : side === "right"
        ? [rect.x + rect.w, bounds.x + bounds.w]
        : side === "top"
          ? [bounds.y, rect.y]
          : [rect.y + rect.h, bounds.y + bounds.h];

  let lo = loHi[0];
  let hi = loHi[1];
  if (side === "left" || side === "top") {
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      const trial =
        side === "left"
          ? { ...rect, x: mid, w: rect.x + rect.w - mid }
          : { ...rect, y: mid, h: rect.y + rect.h - mid };
      if (textHitsRect(trial, texts, unavoidable)) lo = mid + 1;
      else hi = mid;
    }
    return side === "left"
      ? { ...rect, x: hi, w: rect.x + rect.w - hi }
      : { ...rect, y: hi, h: rect.y + rect.h - hi };
  }

  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const trial =
      side === "right"
        ? { ...rect, w: mid - rect.x }
        : { ...rect, h: mid - rect.y };
    if (textHitsRect(trial, texts, unavoidable)) hi = mid - 1;
    else lo = mid;
  }
  return side === "right" ? { ...rect, w: lo - rect.x } : { ...rect, h: lo - rect.y };
}

export function largestComponentBBox(
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
): Rect | null {
  const seen = Buffer.alloc(width * height);
  const qx = new Int32Array(width * height);
  const qy = new Int32Array(width * height);
  let bestCount = 0;
  let best: Rect | null = null;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (mask[start] < threshold || seen[start]) continue;
      let head = 0;
      let tail = 0;
      qx[tail] = x;
      qy[tail] = y;
      tail += 1;
      seen[start] = 1;
      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;
      while (head < tail) {
        const cx = qx[head];
        const cy = qy[head];
        head += 1;
        count += 1;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        const neighbors = [
          [cx - 1, cy],
          [cx + 1, cy],
          [cx, cy - 1],
          [cx, cy + 1],
        ];
        for (const [nx, ny] of neighbors) {
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const ni = ny * width + nx;
          if (seen[ni] || mask[ni] < threshold) continue;
          seen[ni] = 1;
          qx[tail] = nx;
          qy[tail] = ny;
          tail += 1;
        }
      }
      if (count > bestCount) {
        bestCount = count;
        best = { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
      }
    }
  }
  return best;
}

function stampTextMask(
  width: number,
  height: number,
  texts: Rect[],
) {
  const mask = Buffer.alloc(width * height);
  for (const text of texts) {
    const x0 = Math.max(0, text.x);
    const y0 = Math.max(0, text.y);
    const x1 = Math.min(width, text.x + text.w);
    const y1 = Math.min(height, text.y + text.h);
    for (let y = y0; y < y1; y++) {
      mask.fill(1, y * width + x0, y * width + x1);
    }
  }
  return mask;
}

function bboxBodyMinusText(
  mask: Buffer,
  textMask: Buffer,
  width: number,
  height: number,
  threshold: number,
  bounds: Rect,
): Rect | null {
  let minX = bounds.x + bounds.w;
  let minY = bounds.y + bounds.h;
  let maxX = bounds.x - 1;
  let maxY = bounds.y - 1;
  const x1 = bounds.x + bounds.w;
  const y1 = bounds.y + bounds.h;
  for (let y = bounds.y; y < y1; y++) {
    const row = y * width;
    for (let x = bounds.x; x < x1; x++) {
      const i = row + x;
      if (mask[i] < threshold) continue;
      if (textMask[i]) continue;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < minX) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function columnBody(
  mask: Buffer,
  textMask: Buffer,
  width: number,
  x: number,
  y0: number,
  y1: number,
  threshold: number,
) {
  let body = 0;
  let texty = 0;
  for (let y = y0; y < y1; y++) {
    const i = y * width + x;
    if (mask[i] < threshold) continue;
    body += 1;
    if (textMask[i]) texty += 1;
  }
  return { body, texty };
}

function rowBody(
  mask: Buffer,
  textMask: Buffer,
  width: number,
  y: number,
  x0: number,
  x1: number,
  threshold: number,
) {
  let body = 0;
  let texty = 0;
  const row = y * width;
  for (let x = x0; x < x1; x++) {
    const i = row + x;
    if (mask[i] < threshold) continue;
    body += 1;
    if (textMask[i]) texty += 1;
  }
  return { body, texty };
}

function shrinkTextEdges(
  rect: Rect,
  mask: Buffer,
  textMask: Buffer,
  width: number,
  height: number,
  threshold: number,
): Rect {
  let { x, y, w, h } = rect;
  const minW = Math.max(16, Math.round(rect.w * 0.45));
  const minH = Math.max(16, Math.round(rect.h * 0.45));
  let changed = true;
  while (changed) {
    changed = false;
    const y0 = y;
    const y1 = y + h;
    const x0 = x;
    const x1 = x + w;
    const left = columnBody(mask, textMask, width, x, y0, y1, threshold);
    const right = columnBody(mask, textMask, width, x + w - 1, y0, y1, threshold);
    const top = rowBody(mask, textMask, width, y, x0, x1, threshold);
    const bottom = rowBody(mask, textMask, width, y + h - 1, x0, x1, threshold);
    if (w > minW && right.texty > 0 && right.texty * 2 >= right.body) {
      w -= 1;
      changed = true;
      continue;
    }
    if (w > minW && left.texty > 0 && left.texty * 2 >= left.body) {
      x += 1;
      w -= 1;
      changed = true;
      continue;
    }
    if (h > minH && bottom.texty > 0 && bottom.texty * 2 >= bottom.body) {
      h -= 1;
      changed = true;
      continue;
    }
    if (h > minH && top.texty > 0 && top.texty * 2 >= top.body) {
      y += 1;
      h -= 1;
      changed = true;
    }
  }
  return clampRect({ x, y, w, h }, { x: 0, y: 0, w: width, h: height });
}

export function largestBodyRect(options: {
  body?: Rect;
  mask?: Buffer;
  texts: Rect[];
  width: number;
  height: number;
  threshold?: number;
}): Rect {
  const image: Rect = { x: 0, y: 0, w: options.width, h: options.height };
  const threshold = options.threshold ?? 170;
  let core =
    options.mask != null
      ? largestComponentBBox(
          options.mask,
          options.width,
          options.height,
          threshold,
        )
      : options.body ?? null;
  if (!core) core = options.body ?? image;
  core = clampRect(core, image);

  const obstacles = options.texts
    .map((text) => inflate(text, 8, image))
    .filter((text) => text.w >= 4 && text.h >= 4);

  const integral = options.mask
    ? bodyIntegral(options.mask, options.width, options.height, threshold)
    : null;
  const fullBody = integral
    ? bodyInRect(integral, options.width, core)
    : area(core);
  const minKeep = Math.max(1, Math.floor(fullBody * 0.55));

  let rect = { ...core };
  for (let step = 0; step < 40; step++) {
    const hit = obstacles.find((text) => intersects(text, rect));
    if (!hit) break;

    const cuts: Rect[] = [];
    if (hit.x > rect.x) {
      cuts.push({ x: rect.x, y: rect.y, w: hit.x - rect.x, h: rect.h });
    }
    if (hit.x + hit.w < rect.x + rect.w) {
      cuts.push({
        x: hit.x + hit.w,
        y: rect.y,
        w: rect.x + rect.w - (hit.x + hit.w),
        h: rect.h,
      });
    }
    if (hit.y > rect.y) {
      cuts.push({ x: rect.x, y: rect.y, w: rect.w, h: hit.y - rect.y });
    }
    if (hit.y + hit.h < rect.y + rect.h) {
      cuts.push({
        x: rect.x,
        y: hit.y + hit.h,
        w: rect.w,
        h: rect.y + rect.h - (hit.y + hit.h),
      });
    }

    let best: Rect | null = null;
    let bestScore = -1;
    for (const cut of cuts) {
      const next = clampRect(cut, image);
      if (next.w < 12 || next.h < 12) continue;
      const score = integral
        ? bodyInRect(integral, options.width, next)
        : area(next);
      if (score >= minKeep && score > bestScore) {
        best = next;
        bestScore = score;
      }
    }
    if (!best) break;
    rect = best;
  }

  const pad = inflate(rect, 4, image);
  if (!obstacles.some((text) => intersects(text, pad))) rect = pad;
  return clampRect(rect, image);
}

function bodyIntegral(
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
) {
  const stride = width + 1;
  const integral = new Uint32Array((height + 1) * stride);
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += mask[y * width + x] >= threshold ? 1 : 0;
      integral[(y + 1) * stride + (x + 1)] =
        integral[y * stride + (x + 1)] + row;
    }
  }
  return integral;
}

function bodyInRect(integral: Uint32Array, width: number, rect: Rect) {
  const stride = width + 1;
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.max(x0, rect.x + rect.w);
  const y1 = Math.max(y0, rect.y + rect.h);
  return (
    integral[y1 * stride + x1] -
    integral[y0 * stride + x1] -
    integral[y1 * stride + x0] +
    integral[y0 * stride + x0]
  );
}

export function clusterRects(rects: Rect[], gap: number): Rect[] {
  if (rects.length === 0) return [];
  const groups: Rect[] = rects.map((rect) => ({ ...rect }));
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const a = inflate(groups[i], gap, {
          x: -1e6,
          y: -1e6,
          w: 2e6,
          h: 2e6,
        });
        if (!intersects(a, groups[j])) continue;
        const x = Math.min(groups[i].x, groups[j].x);
        const y = Math.min(groups[i].y, groups[j].y);
        groups[i] = {
          x,
          y,
          w: Math.max(groups[i].x + groups[i].w, groups[j].x + groups[j].w) - x,
          h: Math.max(groups[i].y + groups[i].h, groups[j].y + groups[j].h) - y,
        };
        groups.splice(j, 1);
        merged = true;
        break;
      }
      if (merged) break;
    }
  }
  return groups;
}

export function mapRect(
  rect: Rect,
  from: Rect,
  scale: number,
  offsetX: number,
  offsetY: number,
): Rect | null {
  const hit = intersection(rect, from);
  if (!hit) return null;
  return {
    x: Math.round(offsetX + (hit.x - from.x) * scale),
    y: Math.round(offsetY + (hit.y - from.y) * scale),
    w: Math.max(1, Math.round(hit.w * scale)),
    h: Math.max(1, Math.round(hit.h * scale)),
  };
}

export function rectOverlapsMask(
  rect: Rect,
  mask: Buffer,
  width: number,
  height: number,
  threshold: number,
) {
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(width, rect.x + rect.w);
  const y1 = Math.min(height, rect.y + rect.h);
  for (let y = y0; y < y1; y++) {
    const row = y * width;
    for (let x = x0; x < x1; x++) {
      if (mask[row + x] >= threshold) return true;
    }
  }
  return false;
}
