export const MODEL = "gpt-image-1-mini";
export const DEFAULT_PROMPT =
  "Match the existing studio backdrop. Keep it plain. Do not change the clothes.";
export const DEFAULT_QUALITY = "low" as const;

export type Quality = "low" | "medium" | "high";

export const QUALITIES: Quality[] = ["low", "medium", "high"];

export const RATES = {
  textInputPerM: 2.0,
  imageInputPerM: 2.5,
  imageOutputPerM: 8.0,
} as const;

const OUTPUT_TOKENS: Record<Quality, Record<string, number>> = {
  low: { "1024x1024": 272, "1024x1536": 408, "1536x1024": 400 },
  medium: { "1024x1024": 1056, "1024x1536": 1584, "1536x1024": 1568 },
  high: { "1024x1024": 4160, "1024x1536": 6240, "1536x1024": 6208 },
};

export type ImageUsage = {
  input_tokens?: number;
  output_tokens?: number;
  input_tokens_details?: {
    text_tokens?: number;
    image_tokens?: number;
  };
};

function isQuality(value: string): value is Quality {
  return value === "low" || value === "medium" || value === "high";
}

export function costFromUsage(
  usage: ImageUsage | null | undefined,
  prompt: string,
  quality: string,
): { costUsd: number; usage: ImageUsage } {
  if (usage?.output_tokens != null) {
    const text = usage.input_tokens_details?.text_tokens ?? 0;
    const imgIn = usage.input_tokens_details?.image_tokens ?? 0;
    const imgOut = usage.output_tokens ?? 0;
    const costUsd =
      (text / 1_000_000) * RATES.textInputPerM +
      (imgIn / 1_000_000) * RATES.imageInputPerM +
      (imgOut / 1_000_000) * RATES.imageOutputPerM;
    return { costUsd, usage };
  }

  const q: Quality = isQuality(quality) ? quality : "low";
  const outputTokens = OUTPUT_TOKENS[q]["1024x1024"];
  const textTokens = Math.max(1, Math.ceil(prompt.length / 4));
  const imageInputTokens = 70;
  const fallback: ImageUsage = {
    input_tokens: textTokens + imageInputTokens,
    output_tokens: outputTokens,
    input_tokens_details: {
      text_tokens: textTokens,
      image_tokens: imageInputTokens,
    },
  };
  return costFromUsage(fallback, prompt, quality);
}

export function formatUsd(n: number) {
  if (!Number.isFinite(n) || n === 0) return "$0.00";
  if (Math.abs(n) < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}

export function formatCount(n: number) {
  return new Intl.NumberFormat("en-US").format(n);
}
