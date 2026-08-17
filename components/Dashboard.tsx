"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCheck, Download, Loader2, Play, Square } from "lucide-react";
import { DropZone } from "./DropZone";
import { ImageCard } from "./ImageCard";
import { ImageModal } from "./ImageModal";
import { pingStats } from "./StatsProvider";
import { DEFAULT_PROMPT, DEFAULT_QUALITY, type Quality } from "@/lib/cost";
import type { ImageDto, JobDto } from "@/lib/dto";

async function uploadFiles(files: File[]) {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  const res = await fetch("/api/images", { method: "POST", body: form });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Upload failed.");
  return data.images as ImageDto[];
}

async function downloadZip(itemIds: string[]) {
  const res = await fetch("/api/download", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ itemIds }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Download failed.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "ted-boss-results.zip";
  a.click();
  URL.revokeObjectURL(url);
}

export function Dashboard() {
  const [images, setImages] = useState<ImageDto[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [quality, setQuality] = useState<Quality>(DEFAULT_QUALITY);
  const [job, setJob] = useState<JobDto | null>(null);
  const [selectedResults, setSelectedResults] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<{ src: string; name: string; downloadHref?: string } | null>(null);

  const loadImages = useCallback(async () => {
    const res = await fetch("/api/images", { cache: "no-store" });
    const data = await res.json();
    setImages(data.images ?? []);
  }, []);

  useEffect(() => {
    void loadImages();
  }, [loadImages]);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const res = await fetch("/api/jobs", { cache: "no-store" });
      const data = await res.json();
      const latest = data.jobs?.[0];
      if (!latest || cancelled) return;
      const detail = await fetch(`/api/jobs/${latest.id}`, { cache: "no-store" });
      const payload = await detail.json();
      if (!cancelled && payload.job) setJob(payload.job);
    }
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const running = job?.status === "pending" || job?.status === "running";

  useEffect(() => {
    if (!job || !running) return;
    const timer = window.setInterval(async () => {
      const res = await fetch(`/api/jobs/${job.id}`, { cache: "no-store" });
      const data = await res.json();
      if (data.job) {
        setJob(data.job);
        pingStats();
      }
    }, 1200);
    return () => window.clearInterval(timer);
  }, [job, running]);

  const completedResults = useMemo(
    () => job?.items.filter((item) => item.status === "completed" && item.resultUrl) ?? [],
    [job],
  );

  async function onFiles(files: File[]) {
    setError(null);
    setUploading(true);
    try {
      const uploaded = await uploadFiles(files);
      setImages((prev) => [...uploaded, ...prev]);
      setSelected((prev) => {
        const next = new Set(prev);
        for (const img of uploaded) next.add(img.id);
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleResult(id: string) {
    setSelectedResults((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function startJob() {
    if (selected.size === 0 || running) return;
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageIds: [...selected],
          prompt,
          quality,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not start job.");
      setJob(data.job);
      setSelectedResults(new Set());
      pingStats();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start job.");
    } finally {
      setBusy(false);
    }
  }

  const progressLabel = job
    ? `${job.processedCount}/${job.items.length}`
    : "0/0";

  return (
    <div className="flex h-[calc(100vh-4rem)] flex-col gap-4 p-5">
      <section className="rounded-2xl border border-[var(--line)] bg-surface/80 p-4 shadow-[0_0_80px_rgba(212,175,55,0.04)]">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.28em] text-gold-soft">
              Body cutout
            </p>
            <h1 className="font-serif text-2xl text-cream">Dashboard</h1>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={quality}
              onChange={(event) => setQuality(event.target.value as Quality)}
              className="rounded-xl border border-[var(--line)] bg-surface-2 px-3 py-2 text-sm text-cream outline-none focus:border-gold/50"
            >
              <option value="low">Low · tight</option>
              <option value="medium">Medium</option>
              <option value="high">High · soft</option>
            </select>
            <button
              type="button"
              onClick={() => void startJob()}
              disabled={busy || running || selected.size === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#e3c35a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy || running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {running ? `Working ${progressLabel}` : `Start · ${selected.size}`}
            </button>
          </div>
        </div>
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={2}
          className="w-full resize-none rounded-xl border border-[var(--line)] bg-black/30 px-4 py-3 text-sm leading-6 text-cream outline-none focus:border-gold/50"
        />
        <p className="mt-2 text-xs leading-5 text-muted">
          Cuts out the person, clothes, and attached accessories with the
          segmentation mask — not a photo rectangle. Overlay text panels are
          dropped. The leftover area is filled with the photo&apos;s main
          background color, then scaled to 1600.
        </p>
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
      </section>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="flex min-h-0 flex-col rounded-2xl border border-[var(--line)] bg-surface/70">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted">
                Sources
              </p>
              <p className="text-sm text-cream">
                {selected.size} selected · {images.length} uploaded
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSelected(new Set(images.map((img) => img.id)))}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-cream hover:border-gold/40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Select all
              </button>
              <button
                type="button"
                onClick={() => setSelected(new Set())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-cream hover:border-gold/40"
              >
                <Square className="h-3.5 w-3.5" />
                Deselect all
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            <DropZone
              compact
              disabled={uploading}
              onFiles={(files) => void onFiles(files)}
              label={uploading ? "Uploading…" : "Drop images onto this pane"}
            />
            {images.length === 0 ? (
              <p className="mt-6 text-center text-sm text-muted">
                No images yet. Drop files here or use the Upload page.
              </p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
                {images.map((img) => (
                  <ImageCard
                    key={img.id}
                    src={img.url}
                    name={img.originalName}
                    selected={selected.has(img.id)}
                    onToggle={() => toggle(img.id)}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="flex min-h-0 flex-col rounded-2xl border border-[var(--line)] bg-surface/70">
          <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.22em] text-muted">
                Results
              </p>
              <p className="text-sm text-cream">
                {completedResults.length} ready
                {job ? ` · ${progressLabel}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={selectedResults.size === 0}
                onClick={() => void downloadZip([...selectedResults])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-cream hover:border-gold/40 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Download selected
              </button>
              <button
                type="button"
                disabled={completedResults.length === 0}
                onClick={() =>
                  void downloadZip(completedResults.map((item) => item.id))
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-gold/15 px-2.5 py-1.5 text-xs text-gold hover:bg-gold/25 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                Download all
              </button>
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-auto p-4">
            {!job || job.items.length === 0 ? (
              <div className="flex h-full min-h-48 flex-col items-center justify-center text-center">
                <p className="font-serif text-xl text-cream">Results appear here</p>
                <p className="mt-2 max-w-sm text-sm text-muted">
                  Select images on the left, then press Start. Zoomed clothes
                  photos with text swapped out will land in this pane.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {job.items.map((item) => (
                  <ImageCard
                    key={item.id}
                    src={item.resultUrl ?? item.source.url}
                    name={item.source.originalName}
                    selected={selectedResults.has(item.id)}
                    onToggle={
                      item.status === "completed"
                        ? () => toggleResult(item.id)
                        : undefined
                    }
                    onPreview={
                      item.status === "completed" && item.resultUrl
                        ? () =>
                            setPreview({
                              src: item.resultUrl!,
                              name: item.source.originalName,
                              downloadHref: `${item.resultUrl}?download=1`,
                            })
                        : undefined
                    }
                    status={item.status}
                    error={item.error}
                    downloadHref={
                      item.resultUrl ? `${item.resultUrl}?download=1` : null
                    }
                    dimmed={item.status === "pending"}
                  />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      {preview && (
        <ImageModal
          src={preview.src}
          name={preview.name}
          downloadHref={preview.downloadHref}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
