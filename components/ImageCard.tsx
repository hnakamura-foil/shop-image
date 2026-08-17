"use client";

import { Check, Download, Loader2, X } from "lucide-react";
import { StatusBadge } from "./StatusBadge";

type Props = {
  src: string;
  name: string;
  selected?: boolean;
  onToggle?: () => void;
  onPreview?: () => void;
  status?: string;
  error?: string | null;
  downloadHref?: string | null;
  dimmed?: boolean;
};

export function ImageCard({
  src,
  name,
  selected = false,
  onToggle,
  onPreview,
  status,
  error,
  downloadHref,
  dimmed = false,
}: Props) {
  return (
    <div
      className={`group relative overflow-hidden rounded-2xl border bg-surface-2 transition ${
        selected
          ? "border-gold ring-2 ring-gold/50"
          : "border-[var(--line)] hover:border-gold/35"
      } ${dimmed ? "opacity-60" : ""}`}
    >
      <button
        type="button"
        onClick={onPreview ?? onToggle}
        className={`block w-full text-left ${onPreview ? "cursor-zoom-in" : ""}`}
        disabled={!onPreview && !onToggle}
      >
        <div className="relative aspect-square bg-black/40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={name} className="h-full w-full object-cover" />
          {status === "processing" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55">
              <Loader2 className="h-7 w-7 animate-spin text-gold" />
            </div>
          )}
          {status === "pending" && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/35">
              <span className="text-xs uppercase tracking-[0.2em] text-cream/80">
                Queued
              </span>
            </div>
          )}
          {status === "failed" && (
            <div className="absolute inset-0 flex items-center justify-center bg-red-950/50 p-3 text-center">
              <p className="text-xs text-red-200">{error ?? "Failed"}</p>
            </div>
          )}
        </div>
      </button>

      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className={`absolute left-2 top-2 flex h-6 w-6 items-center justify-center rounded-full border transition ${
            selected
              ? "border-gold bg-gold text-black"
              : "border-white/20 bg-black/50 text-transparent group-hover:text-cream"
          }`}
          aria-label={selected ? "Deselect" : "Select"}
        >
          {selected ? <Check className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5 opacity-0 group-hover:opacity-40" />}
        </button>
      )}

      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <p className="truncate text-xs text-cream/90" title={name}>
          {name}
        </p>
        <div className="flex items-center gap-1.5">
          {status && <StatusBadge status={status} />}
          {downloadHref && (
            <a
              href={downloadHref}
              className="rounded-full p-1 text-muted hover:bg-white/8 hover:text-gold"
              title="Download"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
