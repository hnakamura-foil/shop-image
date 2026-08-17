"use client";

import { useEffect } from "react";
import { Download, X } from "lucide-react";

type Props = {
  src: string;
  name: string;
  downloadHref?: string | null;
  onClose: () => void;
};

export function ImageModal({ src, name, downloadHref, onClose }: Props) {
  useEffect(() => {
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = original;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={name}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 rounded-full border border-white/15 bg-black/50 p-2 text-cream hover:bg-black/80"
        aria-label="Close"
      >
        <X className="h-5 w-5" />
      </button>
      {downloadHref && (
        <a
          href={downloadHref}
          className="absolute right-16 top-4 rounded-full border border-white/15 bg-black/50 p-2 text-cream hover:bg-black/80"
          title="Download"
          onClick={(event) => event.stopPropagation()}
        >
          <Download className="h-5 w-5" />
        </a>
      )}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={name}
        className="max-h-[90vh] max-w-[92vw] rounded-xl object-contain shadow-[0_20px_80px_rgba(0,0,0,0.55)]"
        onClick={(event) => event.stopPropagation()}
      />
      <p className="absolute bottom-4 left-1/2 max-w-[80vw] -translate-x-1/2 truncate text-sm text-cream/80">
        {name}
      </p>
    </div>
  );
}
