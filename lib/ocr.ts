import { mkdtemp, rm, writeFile } from "fs/promises";
import { tmpdir } from "os";
import path from "path";
import sharp from "sharp";
import { boxToRect, type Rect } from "./geometry";

type OcrEngine = {
  detect: (imagePath: string) => Promise<
    Array<{
      text?: string;
      mean?: number;
      box?: number[][];
      frame?: { top: number; left: number; width: number; height: number };
    }>
  >;
};

let enginePromise: Promise<OcrEngine> | null = null;

async function getEngine() {
  if (!enginePromise) {
    enginePromise = (async () => {
      const Ocr = (await import("@gutenye/ocr-node")).default;
      return Ocr.create({
        onnxOptions: { executionProviders: ["cpu"] },
      });
    })();
  }
  return enginePromise;
}

function lineToRect(line: {
  text?: string;
  mean?: number;
  box?: number[][];
  frame?: { top: number; left: number; width: number; height: number };
}): Rect | null {
  if ((line.mean ?? 1) < 0.5) return null;
  if (!(line.text ?? "").trim()) return null;
  if (line.frame) {
    return {
      x: Math.floor(line.frame.left),
      y: Math.floor(line.frame.top),
      w: Math.max(1, Math.ceil(line.frame.width)),
      h: Math.max(1, Math.ceil(line.frame.height)),
    };
  }
  return boxToRect(line.box);
}

export async function detectTextRects(options: {
  image: Buffer;
  width: number;
  height: number;
  channels: number;
}): Promise<Rect[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "ted-ocr-"));
  const file = path.join(dir, "source.png");
  try {
    const png = await sharp(options.image, {
      raw: {
        width: options.width,
        height: options.height,
        channels: options.channels as 3 | 4,
      },
    })
      .png()
      .toBuffer();
    await writeFile(file, png);
    const engine = await getEngine();
    const lines = await engine.detect(file);
    const rects: Rect[] = [];
    for (const line of lines ?? []) {
      const rect = lineToRect(line);
      if (!rect) continue;
      if (rect.w * rect.h < 48) continue;
      if (rect.x + rect.w < 0 || rect.y + rect.h < 0) continue;
      if (rect.x >= options.width || rect.y >= options.height) continue;
      rects.push({
        x: Math.max(0, rect.x),
        y: Math.max(0, rect.y),
        w: Math.min(options.width - Math.max(0, rect.x), rect.w),
        h: Math.min(options.height - Math.max(0, rect.y), rect.h),
      });
    }
    return rects;
  } catch (error) {
    console.warn(
      "OCR failed; continuing without text crops.",
      error instanceof Error ? error.message : error,
    );
    return [];
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}
