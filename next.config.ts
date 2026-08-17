import type { NextConfig } from "next";

const publicHost = process.env.PUBLIC_HOST ?? "65.109.30.73";
const publicPort = process.env.PUBLIC_PORT ?? "3000";

const allowedOrigins = [
  publicHost,
  `${publicHost}:${publicPort}`,
  "localhost:3000",
  "127.0.0.1:3000",
];

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@prisma/client",
    "prisma",
    "tesseract.js",
    "sharp",
    "@gutenye/ocr-node",
    "@gutenye/ocr-common",
    "@gutenye/ocr-models",
    "onnxruntime-node",
  ],
  allowedDevOrigins: allowedOrigins,
  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
      allowedOrigins,
    },
  },
};

export default nextConfig;
