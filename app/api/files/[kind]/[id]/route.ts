import { NextResponse } from "next/server";
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { prisma } from "@/lib/db";
import { isSafeFilename, outputPath, uploadPath } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ kind: string; id: string }> };

function asDownloadName(name: string) {
  return name.replace(/[^\w.\- ()[\]]+/g, "_");
}

export async function GET(request: Request, context: Ctx) {
  const { kind, id } = await context.params;
  const download = new URL(request.url).searchParams.get("download") === "1";

  if (kind !== "uploads" && kind !== "outputs") {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  let abs: string;
  let mimeType = "image/png";
  let filename = `${id}.png`;

  if (kind === "uploads") {
    const image = await prisma.image.findUnique({ where: { id } });
    if (!image || !isSafeFilename(image.path)) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    abs = uploadPath(image.path);
    mimeType = image.mimeType;
    filename = image.originalName;
  } else {
    const item = await prisma.jobItem.findUnique({
      where: { id },
      include: { sourceImage: true },
    });
    if (!item?.resultPath || !isSafeFilename(item.resultPath)) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    abs = outputPath(item.resultPath);
    const base = item.sourceImage.originalName.replace(/\.[^.]+$/, "");
    filename = `${base}-edited.png`;
  }

  try {
    const info = await stat(abs);
    const stream = createReadStream(abs);
    const webStream = Readable.toWeb(stream) as unknown as ReadableStream;
    const headers = new Headers({
      "Content-Type": mimeType,
      "Content-Length": String(info.size),
      "Cache-Control": "private, max-age=31536000, immutable",
    });
    if (download) {
      headers.set(
        "Content-Disposition",
        `attachment; filename="${asDownloadName(filename)}"`,
      );
    }
    return new NextResponse(webStream, { headers });
  } catch {
    return NextResponse.json({ error: "File missing." }, { status: 404 });
  }
}
