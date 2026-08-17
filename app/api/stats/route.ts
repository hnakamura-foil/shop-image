import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const aggregates = await prisma.job.aggregate({
    _sum: { processedCount: true, totalCostUsd: true },
  });
  const running = await prisma.job.count({
    where: { status: { in: ["pending", "running"] } },
  });

  return NextResponse.json({
    handledImages: aggregates._sum.processedCount ?? 0,
    totalCostUsd: aggregates._sum.totalCostUsd ?? 0,
    runningJobs: running,
  });
}
