"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { formatUsd } from "@/lib/cost";
import type { JobSummaryDto } from "@/lib/dto";

export default function HistoryPage() {
  const [jobs, setJobs] = useState<JobSummaryDto[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/jobs", { cache: "no-store" });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? "Could not load history.");
        setJobs(data.jobs ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load history.");
      }
    }
    void load();
  }, []);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6">
      <div>
        <p className="text-[10px] uppercase tracking-[0.28em] text-gold-soft">
          Archive
        </p>
        <h1 className="font-serif text-3xl text-cream">History</h1>
        <p className="mt-2 text-sm text-muted">
          Every edit run is stored locally with prompt, cost, and results.
        </p>
      </div>

      {error && <p className="text-sm text-red-300">{error}</p>}

      {jobs.length === 0 ? (
        <div className="rounded-2xl border border-[var(--line)] bg-surface/70 p-10 text-center">
          <p className="font-serif text-xl text-cream">No jobs yet</p>
          <p className="mt-2 text-sm text-muted">
            Start an edit from the Dashboard and it will show up here.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {jobs.map((job) => (
            <Link
              key={job.id}
              href={`/history/${job.id}`}
              className="flex items-center gap-4 rounded-2xl border border-[var(--line)] bg-surface/70 p-4 transition hover:border-gold/40"
            >
              <div className="h-16 w-16 overflow-hidden rounded-xl bg-black/40">
                {job.previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={job.previewUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-surface-2" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-cream">{job.prompt}</p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(job.createdAt).toLocaleString()} · {job.itemCount}{" "}
                  images · {job.quality} · {formatUsd(job.totalCostUsd)}
                </p>
              </div>
              <StatusBadge status={job.status} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
