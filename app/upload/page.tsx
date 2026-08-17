"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { DropZone } from "@/components/DropZone";
import { ImageCard } from "@/components/ImageCard";
import type { ImageDto } from "@/lib/dto";

export default function UploadPage() {
  const [images, setImages] = useState<ImageDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/images", { cache: "no-store" });
    const data = await res.json();
    setImages(data.images ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onFiles(files: File[]) {
    setError(null);
    setUploading(true);
    try {
      const form = new FormData();
      for (const file of files) form.append("files", file);
      const res = await fetch("/api/images", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed.");
      setImages((prev) => [...(data.images as ImageDto[]), ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function remove(id: string) {
    setError(null);
    const res = await fetch(`/api/images?id=${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error ?? "Could not delete.");
      return;
    }
    setImages((prev) => prev.filter((img) => img.id !== id));
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.28em] text-gold-soft">
          Library
        </p>
        <h1 className="font-serif text-3xl text-cream">Upload</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Add source images here. They stay in your local library so you can
          select them from the Dashboard whenever you run an edit.
        </p>
      </div>

      <DropZone
        disabled={uploading}
        onFiles={(files) => void onFiles(files)}
        label={uploading ? "Uploading…" : "Drop images here, or click to browse"}
      />
      {error && <p className="text-sm text-red-300">{error}</p>}

      {images.length === 0 ? (
        <p className="text-sm text-muted">No uploads yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => (
            <div key={img.id} className="relative">
              <ImageCard src={img.url} name={img.originalName} />
              <button
                type="button"
                onClick={() => void remove(img.id)}
                className="absolute right-2 top-2 rounded-full border border-white/15 bg-black/60 p-1.5 text-cream hover:bg-red-900/80"
                title="Delete"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
