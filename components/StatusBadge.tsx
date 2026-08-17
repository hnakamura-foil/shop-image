const styles: Record<string, string> = {
  pending: "border-white/10 bg-white/5 text-muted",
  running: "border-gold/30 bg-gold/10 text-gold",
  processing: "border-gold/30 bg-gold/10 text-gold",
  completed: "border-emerald-400/20 bg-emerald-400/10 text-emerald-300",
  partial: "border-amber-400/20 bg-amber-400/10 text-amber-200",
  failed: "border-red-400/20 bg-red-400/10 text-red-300",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.16em] ${
        styles[status] ?? styles.pending
      }`}
    >
      {status}
    </span>
  );
}
