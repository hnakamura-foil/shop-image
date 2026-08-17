import { execSync } from "child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import path from "path";

const root = process.cwd();
const ortPkg = path.join(root, "node_modules", "onnxruntime-node");
const target = path.join(
  ortPkg,
  "bin",
  "napi-v3",
  process.platform,
  process.arch,
  "onnxruntime_binding.node",
);

if (existsSync(target)) {
  process.exit(0);
}

console.warn("onnxruntime-node native binary missing; extracting from npm pack…");

const extractDir = mkdtempSync(path.join(tmpdir(), "ort-pack-"));
const tgz = path.join(extractDir, "onnxruntime-node-1.17.3.tgz");

try {
  execSync("npm pack onnxruntime-node@1.17.3", {
    cwd: extractDir,
    stdio: "pipe",
  });
  execSync(`tar -xf "${tgz}"`, { cwd: extractDir, stdio: "pipe" });
  const src = path.join(
    extractDir,
    "package",
    "bin",
    "napi-v3",
    process.platform,
    process.arch,
    "onnxruntime_binding.node",
  );
  if (!existsSync(src)) {
    throw new Error(`Packed binary not found at ${src}`);
  }
  mkdirSync(path.dirname(target), { recursive: true });
  cpSync(src, target);
  console.warn("Installed onnxruntime binding to", target);
} catch (err) {
  console.error(
    "Failed to install onnxruntime-node binary:",
    err instanceof Error ? err.message : err,
  );
  process.exitCode = 1;
} finally {
  rmSync(extractDir, { recursive: true, force: true });
}
