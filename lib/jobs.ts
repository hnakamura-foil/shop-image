import { prisma } from "./db";
import { extractBodyLocal, outputPathForItem } from "./body-extract";
import { ensureDirs, isSafeFilename, uploadPath } from "./storage";
import type { Quality } from "./cost";

const running = new Set<string>();
let queue: Promise<void> = Promise.resolve();

export function kickJob(jobId: string) {
  queue = queue.then(() => processJob(jobId)).catch((error) => {
    console.error("Job processing error", error);
  });
}

async function refreshJobTotals(jobId: string) {
  const items = await prisma.jobItem.findMany({
    where: { jobId },
    select: { status: true, costUsd: true },
  });
  const processedCount = items.filter((i) => i.status === "completed").length;
  const totalCostUsd = items.reduce(
    (sum, i) => (i.status === "completed" ? sum + i.costUsd : sum),
    0,
  );
  const pending = items.some(
    (i) => i.status === "pending" || i.status === "processing",
  );
  const failed = items.some((i) => i.status === "failed");
  const completed = items.some((i) => i.status === "completed");

  let status = "running";
  let completedAt: Date | null = null;
  if (!pending) {
    if (failed && completed) status = "partial";
    else if (failed) status = "failed";
    else status = "completed";
    completedAt = new Date();
  }

  await prisma.job.update({
    where: { id: jobId },
    data: { processedCount, totalCostUsd, status, completedAt },
  });
}

export async function processJob(jobId: string) {
  if (running.has(jobId)) return;
  running.add(jobId);
  try {
    await ensureDirs();
    const job = await prisma.job.findUnique({
      where: { id: jobId },
      include: {
        items: { include: { sourceImage: true }, orderBy: { createdAt: "asc" } },
      },
    });
    if (!job) return;

    const pending = job.items.filter(
      (item) => item.status === "pending" || item.status === "processing",
    );
    if (pending.length === 0) {
      if (job.status === "pending" || job.status === "running") {
        await refreshJobTotals(jobId);
      }
      return;
    }

    await prisma.job.update({
      where: { id: jobId },
      data: { status: "running", completedAt: null },
    });

    for (const item of pending) {
      await prisma.jobItem.update({
        where: { id: item.id },
        data: { status: "processing", error: null },
      });

      try {
        if (!isSafeFilename(item.sourceImage.path)) {
          throw new Error("Invalid source file path.");
        }
        const sourceAbsPath = uploadPath(item.sourceImage.path);
        const destAbsPath = outputPathForItem(item.id);
        const { costUsd, usage } = await extractBodyLocal({
          sourceAbsPath,
          destAbsPath,
          quality: job.quality as Quality,
          prompt: job.prompt,
        });

        await prisma.jobItem.update({
          where: { id: item.id },
          data: {
            status: "completed",
            resultPath: `${item.id}.png`,
            costUsd,
            usageJson: JSON.stringify(usage),
            error: null,
          },
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown processing error";
        await prisma.jobItem.update({
          where: { id: item.id },
          data: { status: "failed", error: message },
        });
      }

      await refreshJobTotals(jobId);
    }
  } finally {
    running.delete(jobId);
  }
}
