import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import JSZip from "jszip";
import { prisma } from "@/lib/db";
import { isSafeFilename, outputPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeName(name: string) {
  return name.replace(/[^\w.\- ()[\]]+/g, "_");
}

export async function POST(request: Request) {
  const body = (await request.json()) as { itemIds?: string[] };
  const itemIds = Array.isArray(body.itemIds)
    ? [...new Set(body.itemIds.filter(Boolean))]
    : [];

  if (itemIds.length === 0) {
    return NextResponse.json(
      { error: "Select at least one result to download." },
      { status: 400 },
    );
  }

  const items = await prisma.jobItem.findMany({
    where: { id: { in: itemIds }, status: "completed" },
    include: { sourceImage: true },
  });

  if (items.length === 0) {
    return NextResponse.json(
      { error: "No completed results found." },
      { status: 404 },
    );
  }

  const zip = new JSZip();
  const used = new Set<string>();
  for (const item of items) {
    if (!item.resultPath || !isSafeFilename(item.resultPath)) continue;
    const abs = outputPath(item.resultPath);
    const base = item.sourceImage.originalName.replace(/\.[^.]+$/, "");
    let name = safeName(`${base}-edited.png`);
    let i = 1;
    while (used.has(name)) {
      name = safeName(`${base}-edited-${i}.png`);
      i += 1;
    }
    used.add(name);
    zip.file(name, await readFile(abs));
  }

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
  });

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="ted-boss-results.zip"',
    },
  });
}
