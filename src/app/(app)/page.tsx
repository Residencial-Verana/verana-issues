import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { getViewer } from "@/lib/auth";
import { TOTAL_HOUSES } from "@/lib/houses";
import { advancePolls, listPolls } from "@/lib/polls";
import { createClient } from "@/lib/supabase/server";
import { ClosedPollItem, LivePollCard } from "./polls/poll-card";
import { RankingList, type RankedIssue } from "./ranking-list";

export default async function HomePage() {
  const supabase = await createClient();
  await advancePolls(supabase);
  const viewer = await getViewer();
  const [{ live, closed, turnout, mine }, { data, error }] = await Promise.all([
    listPolls(supabase, viewer?.house?.id ?? null, 1),
    supabase
      .from("issue_ranking")
      .select("id, title, summary, status, in_tension, houses, urgent")
      .order("houses", { ascending: false })
      .order("urgent", { ascending: false })
      .limit(20),
  ]);
  const ranking: RankedIssue[] = (data ?? []).map((issue) => ({
    ...(issue as Omit<RankedIssue, "pct">),
    pct: Math.round((issue.houses / TOTAL_HOUSES) * 100),
  }));

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div>
          <h1 className="font-display text-[36px] leading-[42px] font-semibold text-balance">Lo que más afecta a las casas</h1>
          <p className="mt-2 text-ink-muted">
            Problemas que reportan 2 casas o más, ordenados por cuántas casas los comparten. Se actualiza en tiempo real.
          </p>
        </div>

        {live.length ? <LiveRefresh topic="polls" /> : null}
        {live.map((poll) => (
          <LivePollCard key={poll.id} poll={poll} voted={turnout.get(poll.id) ?? 0} houseVoted={mine.has(poll.id)} />
        ))}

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
            <RankingList issues={ranking} isBoard={Boolean(viewer?.isBoard)} />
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
        {closed[0] ? (
          <section aria-labelledby="decisions" className="flex flex-col gap-3 border-t border-line pt-5">
            <h2 id="decisions" className="text-[20px] leading-[26px] font-bold">
              Última votación
            </h2>
            <ClosedPollItem poll={closed[0]} voted={turnout.get(closed[0].id) ?? 0} />
          </section>
        ) : null}
      </aside>
    </div>
  );
}
