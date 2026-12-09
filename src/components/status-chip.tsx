export type IssueStatus =
  | "reported"
  | "ranked"
  | "selected"
  | "in_comments"
  | "in_vote"
  | "decided"
  | "in_progress"
  | "resolved"
  | "confirmed";

const STATUS: Record<IssueStatus, { label: string; className: string }> = {
  reported: { label: "Reportado", className: "bg-sunken text-ink-muted" },
  ranked: { label: "En ranking", className: "bg-sunken text-ink-muted" },
  selected: { label: "Seleccionado", className: "bg-surface text-ink shadow-[inset_0_0_0_1px_var(--line-strong)]" },
  in_comments: { label: "En comentarios", className: "bg-sky-tint text-sky-ink" },
  in_vote: { label: "En votación", className: "bg-orange-tint text-terracotta" },
  decided: { label: "Decidido", className: "bg-wood text-surface" },
  in_progress: { label: "En ejecución", className: "bg-sky-tint text-sky-ink" },
  resolved: { label: "Resuelto", className: "bg-lime-tint text-olive" },
  confirmed: { label: "Confirmado por las casas", className: "bg-lime-tint text-olive" },
};

export function StatusChip({ status }: { status: IssueStatus }) {
  const s = STATUS[status];
  return (
    <span className={`inline-flex rounded-sm px-2.5 py-1 text-[15px] leading-5 font-bold ${s.className}`}>{s.label}</span>
  );
}
