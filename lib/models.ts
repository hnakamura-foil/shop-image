import { createWriteStream } from "fs";
import { mkdir, stat } from "fs/promises";
import path from "path";
import { pipeline } from "stream/promises";
import { Readable } from "stream";

export const MODELS_DIR = path.join(process.cwd(), "data", "models");

export const MODEL_FILES = {
  humanSeg: {
    name: "u2net_human_seg.onnx",
    url: "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net_human_seg.onnx",
  },
};

export function modelPath(key: keyof typeof MODEL_FILES) {
  return path.join(MODELS_DIR, MODEL_FILES[key].name);
}

async function downloadFile(url: string, dest: string) {
  const res = await fetch(url, {
    headers: { "User-Agent": "ted-boss-body-extract" },
    redirect: "follow",
  });
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
  }
  await mkdir(path.dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(tmp));
  const { rename } = await import("fs/promises");
  await rename(tmp, dest);
}

export async function ensureModels() {
  await mkdir(MODELS_DIR, { recursive: true });
  for (const key of Object.keys(MODEL_FILES) as (keyof typeof MODEL_FILES)[]) {
    const dest = modelPath(key);
    try {
      const info = await stat(dest);
      if (info.size > 1024 * 1024) continue;
    } catch {
      // download
    }
    console.log(`Downloading ${MODEL_FILES[key].name}…`);
    await downloadFile(MODEL_FILES[key].url, dest);
  }
}
