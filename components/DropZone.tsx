"use client";

import { useCallback, useState } from "react";
import { UploadCloud } from "lucide-react";

type Props = {
  onFiles: (files: File[]) => void;
  compact?: boolean;
  disabled?: boolean;
  label?: string;
};

function takeFiles(list: FileList | File[] | null) {
  if (!list) return [];
  return Array.from(list).filter((file) => file.type.startsWith("image/"));
}

export function DropZone({
  onFiles,
  compact = false,
  disabled = false,
  label = "Drop images here, or click to browse",
}: Props) {
  const [over, setOver] = useState(false);

  const onDrop = useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      setOver(false);
      if (disabled) return;
      const files = takeFiles(event.dataTransfer.files);
      if (files.length) onFiles(files);
    },
    [disabled, onFiles],
  );

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed transition-colors ${
        compact ? "min-h-32 gap-2 p-4" : "min-h-56 gap-3 p-8"
      } ${
        over
          ? "border-gold bg-gold/10"
          : "border-[var(--line)] bg-surface/60 hover:border-gold/40 hover:bg-surface-2/80"
      } ${disabled ? "pointer-events-none opacity-50" : ""}`}
    >
      <UploadCloud className={compact ? "h-6 w-6 text-gold" : "h-10 w-10 text-gold"} />
      <p className={`text-center text-cream ${compact ? "text-sm" : "text-base"}`}>
        {label}
      </p>
      <p className="text-xs tracking-wide text-muted">
        PNG, JPEG, WebP · up to 20MB each
      </p>
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        disabled={disabled}
        className="hidden"
        onChange={(event) => {
          const files = takeFiles(event.target.files);
          if (files.length) onFiles(files);
          event.target.value = "";
        }}
      />
    </label>
  );
}
