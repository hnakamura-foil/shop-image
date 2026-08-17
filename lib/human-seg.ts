import { InferenceSession, Tensor } from "onnxruntime-node";
import sharp from "sharp";
import { modelPath } from "./models";

const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

let sessionPromise: Promise<InferenceSession> | null = null;

function getSession() {
  if (!sessionPromise) {
    sessionPromise = InferenceSession.create(modelPath("humanSeg"), {
      executionProviders: ["cpu"],
      graphOptimizationLevel: "all",
    });
  }
  return sessionPromise;
}

function toNchw(image: Buffer) {
  const out = new Float32Array(1 * 3 * SIZE * SIZE);
  const plane = SIZE * SIZE;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 3;
      const p = y * SIZE + x;
      const r = image[i] / 255;
      const g = image[i + 1] / 255;
      const b = image[i + 2] / 255;
      out[p] = (r - MEAN[0]) / STD[0];
      out[plane + p] = (g - MEAN[1]) / STD[1];
      out[2 * plane + p] = (b - MEAN[2]) / STD[2];
    }
  }
  return out;
}

export function toMono(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
) {
  if (channels === 1 && data.length === width * height) return data;
  const out = Buffer.alloc(width * height);
  const srcChannels = Math.max(1, Math.round(data.length / (width * height)));
  for (let i = 0; i < width * height; i++) {
    out[i] = data[i * srcChannels] ?? 0;
  }
  return out;
}

export async function segmentHuman(options: {
  image: Buffer;
  width: number;
  height: number;
  channels: number;
}) {
  const { width, height, channels } = options;

  const resized = await sharp(options.image, {
    raw: { width, height, channels: channels as 3 | 4 },
  })
    .resize(SIZE, SIZE, { fit: "fill" })
    .removeAlpha()
    .toColorspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  if (resized.info.channels !== 3) {
    throw new Error("Human segmentation expected an RGB input tensor.");
  }

  const session = await getSession();
  const inputName = session.inputNames[0];
  const input = new Tensor("float32", toNchw(Buffer.from(resized.data)), [
    1,
    3,
    SIZE,
    SIZE,
  ]);
  const results = await session.run({ [inputName]: input });
  const output = results[session.outputNames[0]].data as Float32Array;
  const plane = SIZE * SIZE;
  const offset = Math.max(0, output.length - plane);

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < plane; i++) {
    const v = output[offset + i];
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;

  const mask320 = Buffer.alloc(plane);
  for (let i = 0; i < plane; i++) {
    mask320[i] = Math.round(((output[offset + i] - min) / span) * 255);
  }

  const maskResized = await sharp(mask320, {
    raw: { width: SIZE, height: SIZE, channels: 1 },
  })
    .resize(width, height, { fit: "fill", kernel: sharp.kernel.lanczos3 })
    .grayscale()
    .toColorspace("b-w")
    .raw()
    .toBuffer({ resolveWithObject: true });

  return toMono(
    Buffer.from(maskResized.data),
    width,
    height,
    maskResized.info.channels,
  );
}
