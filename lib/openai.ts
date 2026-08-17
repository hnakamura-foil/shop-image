import OpenAI, { toFile } from "openai";
import { costFromUsage, MODEL, type ImageUsage, type Quality } from "./cost";

function getClient() {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing. Add it to your .env file.");
  }
  return new OpenAI({ apiKey });
}

const MARGIN_BG_PROMPT = `You are given two images:
1) A simple, mostly plain studio backdrop strip. It is not a complex scene.
2) A clothing / body photo. Use this only to read the existing backdrop color, lighting, and softness beside the person.

Return only an edited version of image 1, same framing.
Paint a clean, simple background that matches image 2's backdrop exactly so the strip can sit next to that photo with a seamless join.
No people, clothes, text, logos, props, shadows of extra objects, or busy texture.
Keep it a plain studio backdrop only.`;

export async function generateMarginBackground(options: {
  simpleStripPng: Buffer;
  bodyPng: Buffer;
  prompt: string;
  quality: Quality;
}) {
  const client = getClient();
  const prompt = [MARGIN_BG_PROMPT, options.prompt.trim()]
    .filter(Boolean)
    .join("\n\nUser instruction: ");

  const strip = await toFile(options.simpleStripPng, "margin-bg.png", {
    type: "image/png",
  });
  const body = await toFile(options.bodyPng, "body.png", {
    type: "image/png",
  });

  const response = await client.images.edit({
    model: MODEL,
    image: [strip, body],
    prompt,
    quality: options.quality,
    size: "auto",
    output_format: "png",
  });

  const b64 = response.data?.[0]?.b64_json;
  if (!b64) {
    throw new Error("OpenAI did not return image data.");
  }

  const usage = (response.usage ?? null) as ImageUsage | null;
  return {
    png: Buffer.from(b64, "base64"),
    ...costFromUsage(usage, prompt, options.quality),
  };
}
