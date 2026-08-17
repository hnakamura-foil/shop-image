import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { QUALITIES, type Quality } from "@/lib/cost";
import { jobDto, jobSummaryDto } from "@/lib/dto";
import { kickJob } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      items: { include: { sourceImage: true }, orderBy: { createdAt: "asc" } },
    },
  });
  return NextResponse.json({ jobs: jobs.map(jobSummaryDto) });
}

export async function POST(request: Request) {
  const body = (await request.json()) as {
    imageIds?: string[];
    prompt?: string;
    quality?: string;
  };

  const imageIds = Array.isArray(body.imageIds)
    ? [...new Set(body.imageIds.filter(Boolean))]
    : [];
  const prompt = (body.prompt ?? "").trim();
  const quality = (body.quality ?? "low") as Quality;

  if (imageIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one image." },
      { status: 400 },
    );
  }
  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }
  if (!QUALITIES.includes(quality)) {
    return NextResponse.json({ error: "Invalid quality." }, { status: 400 });
  }

  const images = await prisma.image.findMany({
    where: { id: { in: imageIds } },
  });
  if (images.length !== imageIds.length) {
    return NextResponse.json(
      { error: "One or more images were not found." },
      { status: 404 },
    );
  }

  const ordered = imageIds
    .map((id) => images.find((img) => img.id === id))
    .filter((img): img is (typeof images)[number] => Boolean(img));

  const job = await prisma.job.create({
    data: {
      prompt,
      quality,
      status: "pending",
      items: {
        create: ordered.map((img) => ({
          sourceImageId: img.id,
          status: "pending",
        })),
      },
    },
    include: {
      items: { include: { sourceImage: true }, orderBy: { createdAt: "asc" } },
    },
  });

  kickJob(job.id);
  return NextResponse.json({ job: jobDto(job) });
}
