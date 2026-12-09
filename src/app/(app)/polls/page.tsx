import type { Metadata } from "next";

export const metadata: Metadata = { title: "Votaciones" };

// Coming in the next steps of the plan.
export default function PollsPage() {
  return (
    <section className="flex max-w-[640px] flex-col gap-3">
      <h1 className="font-display text-[36px] leading-[42px] font-semibold">Votaciones</h1>
      <p className="text-ink-muted">Aquí estarán las votaciones abiertas, sus reglas y los resultados con sus comprobantes.</p>
      <p className="rounded-sm bg-sky-tint px-4 py-3 text-sky-ink">Esta sección se está construyendo.</p>
    </section>
  );
}
