import { NextResponse } from "next/server";
import { writeFile } from "fs/promises";
import { prisma } from "@/lib/db";
import { imageDto } from "@/lib/dto";
import {
  ensureDirs,
  extFromMime,
  MAX_UPLOAD_BYTES,
  mimeAllowed,
  uploadPath,
} from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const images = await prisma.image.findMany({
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ images: images.map(imageDto) });
}

export async function POST(request: Request) {
  await ensureDirs();
  const form = await request.formData();
  const files = form
    .getAll("files")
    .filter((value): value is File => value instanceof File);

  if (files.length === 0) {
    return NextResponse.json({ error: "No files uploaded." }, { status: 400 });
  }

  const saved = [];
  for (const file of files) {
    if (!mimeAllowed(file.type)) {
      return NextResponse.json(
        {
          error: `Unsupported type for ${file.name}. Use PNG, JPEG, or WebP.`,
        },
        { status: 400 },
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: `${file.name} is larger than 20MB.` },
        { status: 400 },
      );
    }

    const image = await prisma.image.create({
      data: {
        originalName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        path: "pending",
      },
    });
    const filename = `${image.id}.${extFromMime(file.type)}`;
    const abs = uploadPath(filename);
    const buffer = Buffer.from(await file.arrayBuffer());
    await writeFile(abs, buffer);
    const updated = await prisma.image.update({
      where: { id: image.id },
      data: { path: filename },
    });
    saved.push(imageDto(updated));
  }

  return NextResponse.json({ images: saved });
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing id." }, { status: 400 });
  }

  const used = await prisma.jobItem.count({ where: { sourceImageId: id } });
  if (used > 0) {
    return NextResponse.json(
      {
        error:
          "This image is used in a job history record and cannot be deleted.",
      },
      { status: 409 },
    );
  }

  const image = await prisma.image.findUnique({ where: { id } });
  if (!image) {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }

  const { unlink } = await import("fs/promises");
  try {
    await unlink(uploadPath(image.path));
  } catch {
    // file may already be gone
  }
  await prisma.image.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
