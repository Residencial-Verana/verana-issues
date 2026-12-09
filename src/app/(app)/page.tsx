import Link from "next/link";
import { StatusChip, type IssueStatus } from "@/components/status-chip";
import { TOTAL_HOUSES } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";

type RankedIssue = {
  id: string;
  title: string;
  summary: string;
  status: IssueStatus;
  in_tension: boolean;
  houses: number;
};

export default async function HomePage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("issue_ranking")
    .select("id, title, summary, status, in_tension, houses")
    .order("houses", { ascending: false })
    .limit(20);
  const ranking = (data ?? []) as RankedIssue[];

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div>
          <h1 className="font-display text-[36px] leading-[42px] font-semibold text-balance">Lo que más afecta a las casas</h1>
          <p className="mt-2 text-ink-muted">
            Problemas que reportan 2 casas o más, ordenados por cuántas casas los comparten.
          </p>
        </div>

        <section aria-labelledby="ranking" className="flex flex-col gap-3">
          <h2 id="ranking" className="text-[20px] leading-[26px] font-bold">
            Ranking
          </h2>
          {error ? (
            <p role="alert" className="rounded-sm bg-danger-tint px-4 py-3 text-danger">
              No pudimos cargar el ranking. Intente de nuevo en un momento.
            </p>
          ) : ranking.length === 0 ? (
            <div className="rounded-md border border-line bg-surface p-5">
              <p className="font-bold">Todavía no hay problemas en el ranking.</p>
              <p className="mt-1 text-ink-muted">Cuando 2 casas o más reporten lo mismo, aparecerá aquí.</p>
            </div>
          ) : (
            <ol className="flex flex-col gap-3">
              {ranking.map((issue, index) => {
                const pct = Math.round((issue.houses / TOTAL_HOUSES) * 100);
                return (
                  <li key={issue.id} className="flex gap-3 rounded-md border border-line bg-surface p-4">
                    <span className="w-6 flex-none font-mono text-[22px] leading-7 font-bold text-ink-muted">{index + 1}</span>
                    <div className="flex min-w-0 flex-auto flex-col gap-2">
                      <h3 className="text-[20px] leading-[26px] font-bold">{issue.title}</h3>
                      {issue.summary ? <p className="text-ink-muted max-sm:hidden">{issue.summary}</p> : null}
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <StatusChip status={issue.status} />
                        {issue.in_tension ? <span className="text-[14px] leading-5 text-sky-ink">Hay posturas opuestas</span> : null}
                        <span className="ml-auto font-mono text-[15px] leading-5 font-bold">
                          {issue.houses} casas · {pct}&nbsp;%
                        </span>
                      </div>
                      <div aria-hidden="true" className="h-1.5 rounded-full bg-sunken">
                        <div className="h-1.5 rounded-full bg-olive" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
          <h2 className="text-[20px] leading-[26px] font-bold">¿Ve un problema?</h2>
          <p className="text-ink-muted">Repórtelo en un minuto. Si otra casa ya lo reportó, súmese con un toque.</p>
          <Link
            href="/report"
            className="inline-flex min-h-12 items-center justify-center rounded-md border-2 border-terracotta px-5 text-[15px] font-bold no-underline"
          >
            Reportar un problema
          </Link>
        </section>
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 className="text-[20px] leading-[26px] font-bold">Cómo se decide</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-5">
            <li>Las casas reportan problemas y proponen soluciones.</li>
            <li>Lo que comparten 2 casas o más sube al ranking.</li>
            <li>La junta estudia los primeros y prepara opciones.</li>
            <li>Las casas votan: una casa, un voto. La junta ejecuta lo que gane.</li>
          </ol>
        </section>
      </aside>
    </div>
  );
}
