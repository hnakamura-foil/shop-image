import path from "path";
import { mkdir } from "fs/promises";

export function uploadPath(filename: string) {
  return path.join(process.cwd(), "data", "uploads", filename);
}

export function outputPath(filename: string) {
  return path.join(process.cwd(), "data", "outputs", filename);
}

export function isSafeFilename(name: string) {
  return Boolean(name) && name === path.basename(name) && !name.includes("..");
}

export async function ensureDirs() {
  await mkdir(path.join(process.cwd(), "data", "uploads"), { recursive: true });
  await mkdir(path.join(process.cwd(), "data", "outputs"), { recursive: true });
}

export function extFromMime(mimeType: string) {
  if (mimeType === "image/jpeg") return "jpg";
  if (mimeType === "image/webp") return "webp";
  return "png";
}

export function mimeAllowed(mimeType: string) {
  return (
    mimeType === "image/png" ||
    mimeType === "image/jpeg" ||
    mimeType === "image/webp"
  );
}

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
