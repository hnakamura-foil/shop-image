"use client";

import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { ImageCard } from "@/components/ImageCard";
import { ImageModal } from "@/components/ImageModal";
import { StatusBadge } from "@/components/StatusBadge";
import { formatUsd } from "@/lib/cost";
import type { JobDto } from "@/lib/dto";

export default function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [job, setJob] = useState<JobDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<{
    src: string;
    name: string;
    downloadHref?: string;
  } | null>(null);

  useEffect(() => {
    async function load() {
      const res = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Job not found.");
        return;
      }
      setJob(data.job);
    }
    void load();
  }, [id]);

  const completed = useMemo(
    () => job?.items.filter((item) => item.resultUrl) ?? [],
    [job],
  );

  async function download(itemIds: string[]) {
    const res = await fetch("/api/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemIds }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "ted-boss-results.zip";
    a.click();
    URL.revokeObjectURL(url);
  }

  if (error) {
    return (
      <div className="p-6">
        <p className="text-sm text-red-300">{error}</p>
        <Link href="/history" className="mt-4 inline-block text-gold">
          Back to history
        </Link>
      </div>
    );
  }

  if (!job) {
    return <div className="p-6 text-sm text-muted">Loading…</div>;
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/history"
            className="mb-3 inline-flex items-center gap-2 text-sm text-muted hover:text-gold"
          >
            <ArrowLeft className="h-4 w-4" />
            History
          </Link>
          <h1 className="font-serif text-3xl text-cream">Job detail</h1>
          <p className="mt-2 max-w-2xl text-sm text-cream/80">{job.prompt}</p>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
            <StatusBadge status={job.status} />
            <span>{new Date(job.createdAt).toLocaleString()}</span>
            <span>
              {job.processedCount}/{job.items.length} images
            </span>
            <span>{job.quality}</span>
            <span className="text-gold">{formatUsd(job.totalCostUsd)}</span>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => void download([...selected])}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs text-cream disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Download selected
          </button>
          <button
            type="button"
            disabled={completed.length === 0}
            onClick={() => void download(completed.map((item) => item.id))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-2 text-xs font-semibold text-black disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            Download all
          </button>
        </div>
      </div>

      <div className="grid gap-4">
        {job.items.map((item) => (
          <div
            key={item.id}
            className="grid gap-3 rounded-2xl border border-[var(--line)] bg-surface/70 p-3 md:grid-cols-2"
          >
            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                Original
              </p>
              <ImageCard src={item.source.url} name={item.source.originalName} />
            </div>
            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[0.2em] text-muted">
                Edited
              </p>
              <ImageCard
                src={item.resultUrl ?? item.source.url}
                name={item.source.originalName}
                selected={selected.has(item.id)}
                onToggle={
                  item.resultUrl
                    ? () => {
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        });
                      }
                    : undefined
                }
                onPreview={
                  item.resultUrl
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
              />
            </div>
          </div>
        ))}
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
