import type { Metadata } from "next";
import { LiveRefresh } from "@/components/live-refresh";
import { requireViewer } from "@/lib/auth";
import { advancePolls, listPolls } from "@/lib/polls";
import { createClient } from "@/lib/supabase/server";
import { ClosedPollItem, LivePollCard } from "./poll-card";

export const metadata: Metadata = { title: "Votaciones" };

export default async function PollsPage() {
  const viewer = await requireViewer();
  const supabase = await createClient();
  await advancePolls(supabase);
  const { live, closed, turnout, mine } = await listPolls(supabase, viewer.house?.id ?? null);

  return (
    <div className="flex max-w-[760px] flex-col gap-8">
      <LiveRefresh topic="polls" />
      <div>
        <h1 className="font-display text-[36px] leading-[42px] font-semibold">Votaciones</h1>
        <p className="mt-2 text-ink-muted">Una casa, un voto. El voto es secreto y la junta ejecuta lo que gane.</p>
      </div>

      <section aria-labelledby="live" className="flex flex-col gap-3">
        <h2 id="live" className="text-[20px] leading-[26px] font-bold">
          Ahora
        </h2>
        {live.length ? (
          live.map((poll) => (
            <LivePollCard key={poll.id} poll={poll} voted={turnout.get(poll.id) ?? 0} houseVoted={mine.has(poll.id)} />
          ))
        ) : (
          <p className="rounded-md border border-line bg-surface p-5">
            No hay votaciones abiertas. Cuando la junta prepare una, aparecerá aquí primero para comentarla.
          </p>
        )}
      </section>

      {closed.length ? (
        <section aria-labelledby="closed" className="flex flex-col gap-4">
          <h2 id="closed" className="text-[20px] leading-[26px] font-bold">
            Cerradas
          </h2>
          <ul className="flex flex-col gap-4">
            {closed.map((poll) => (
              <li key={poll.id} className="border-b border-line pb-4">
                <ClosedPollItem poll={poll} voted={turnout.get(poll.id) ?? 0} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
