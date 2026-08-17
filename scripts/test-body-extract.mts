import sharp from "sharp";
import { extractBodyLocal } from "../lib/body-extract";
import { mkdir } from "fs/promises";
import path from "path";

const outDir = path.join(process.cwd(), "data", "outputs");
await mkdir(outDir, { recursive: true });

// Simple person-like silhouette for smoke testing when no real photo is available.
const svg = `<svg width="640" height="900" xmlns="http://www.w3.org/2000/svg">
  <rect width="640" height="900" fill="#f2ece4"/>
  <rect x="0" y="0" width="640" height="80" fill="#222"/>
  <text x="40" y="52" font-size="28" fill="white" font-family="Arial">SALE 50% OFF</text>
  <ellipse cx="320" cy="170" rx="55" ry="65" fill="#f5c9a8"/>
  <rect x="250" y="230" width="140" height="220" rx="20" fill="#4a90d9"/>
  <rect x="220" y="250" width="40" height="160" rx="15" fill="#4a90d9"/>
  <rect x="380" y="250" width="40" height="160" rx="15" fill="#4a90d9"/>
  <rect x="270" y="450" width="45" height="220" rx="12" fill="#333"/>
  <rect x="325" y="450" width="45" height="220" rx="12" fill="#333"/>
</svg>`;

const src = path.join(outDir, "_test-body-src.png");
const dst = path.join(outDir, "_test-body-out.png");
await sharp(Buffer.from(svg)).png().toFile(src);

const log = console.log;
console.log = () => {};
try {
  const result = await extractBodyLocal({
    sourceAbsPath: src,
    destAbsPath: dst,
    quality: "medium",
  });
  console.log = log;
  console.log(JSON.stringify(result, null, 2));
  console.log("Wrote", dst);
} catch (err) {
  console.log = log;
  throw err;
}
