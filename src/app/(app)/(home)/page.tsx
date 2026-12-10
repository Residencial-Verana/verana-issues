import { LiveRefresh } from "@/components/live-refresh";
import { getViewer } from "@/lib/auth";
import { TOTAL_HOUSES } from "@/lib/houses";
import { advancePolls, listPolls } from "@/lib/polls";
import { createClient } from "@/lib/supabase/server";
import { ClosedPollItem, LivePollCard } from "../polls/poll-card";
import { RankingList, type RankedIssue } from "./ranking-list";
import { HomeHowTo, HomeRankingIntro } from "../intros";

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
        <h1 className="sr-only">Inicio</h1>
        {live.length ? <LiveRefresh topic="polls" /> : null}
        {live.map((poll) => (
          <LivePollCard key={poll.id} poll={poll} voted={turnout.get(poll.id) ?? 0} houseVoted={mine.has(poll.id)} />
        ))}

        <section aria-labelledby="ranking" className="flex flex-col gap-3">
          <HomeRankingIntro />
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
        <HomeHowTo />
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
