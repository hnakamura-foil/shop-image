import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { jobDto } from "@/lib/dto";
import { kickJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Ctx) {
  const { id } = await context.params;

  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      items: { include: { sourceImage: true }, orderBy: { createdAt: "asc" } },
    },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found." }, { status: 404 });
  }

  const hasWork = job.items.some(
    (item) => item.status === "pending" || item.status === "processing",
  );
  if (hasWork) {
    kickJob(id);
  }

  return NextResponse.json({ job: jobDto(job) });
}
