import type { Image, Job, JobItem } from "@prisma/client";

export type ImageDto = {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  url: string;
};

export type JobItemDto = {
  id: string;
  sourceImageId: string;
  status: string;
  costUsd: number;
  error: string | null;
  resultUrl: string | null;
  source: ImageDto;
};

export type JobDto = {
  id: string;
  prompt: string;
  quality: string;
  status: string;
  processedCount: number;
  totalCostUsd: number;
  createdAt: string;
  completedAt: string | null;
  items: JobItemDto[];
};

export type JobSummaryDto = Omit<JobDto, "items"> & {
  itemCount: number;
  failedCount: number;
  previewUrl: string | null;
};

export function imageDto(img: Image): ImageDto {
  return {
    id: img.id,
    originalName: img.originalName,
    mimeType: img.mimeType,
    sizeBytes: img.sizeBytes,
    createdAt: img.createdAt.toISOString(),
    url: `/api/files/uploads/${img.id}`,
  };
}

export function jobItemDto(
  item: JobItem & { sourceImage: Image },
): JobItemDto {
  return {
    id: item.id,
    sourceImageId: item.sourceImageId,
    status: item.status,
    costUsd: item.costUsd,
    error: item.error,
    resultUrl: item.resultPath ? `/api/files/outputs/${item.id}` : null,
    source: imageDto(item.sourceImage),
  };
}

export function jobDto(
  job: Job & { items: (JobItem & { sourceImage: Image })[] },
): JobDto {
  return {
    id: job.id,
    prompt: job.prompt,
    quality: job.quality,
    status: job.status,
    processedCount: job.processedCount,
    totalCostUsd: job.totalCostUsd,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
    items: job.items.map(jobItemDto),
  };
}

export function jobSummaryDto(
  job: Job & { items: (JobItem & { sourceImage: Image })[] },
): JobSummaryDto {
  const failedCount = job.items.filter((i) => i.status === "failed").length;
  const preview = job.items.find((i) => i.resultPath);
  return {
    id: job.id,
    prompt: job.prompt,
    quality: job.quality,
    status: job.status,
    processedCount: job.processedCount,
    totalCostUsd: job.totalCostUsd,
    createdAt: job.createdAt.toISOString(),
    completedAt: job.completedAt?.toISOString() ?? null,
    itemCount: job.items.length,
    failedCount,
    previewUrl: preview ? `/api/files/outputs/${preview.id}` : null,
  };
}
