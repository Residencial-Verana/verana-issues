import type { Metadata } from "next";

export const metadata: Metadata = { title: "Reportar" };

// Coming in the next steps of the plan.
export default function ReportPage() {
  return (
    <section className="flex max-w-[640px] flex-col gap-3">
      <h1 className="font-display text-[36px] leading-[42px] font-semibold">Reportar</h1>
      <p className="text-ink-muted">Aquí las casas podrán reportar problemas y sumarse a los de otras casas.</p>
      <p className="rounded-sm bg-sky-tint px-4 py-3 text-sky-ink">Esta sección se está construyendo.</p>
    </section>
  );
}
