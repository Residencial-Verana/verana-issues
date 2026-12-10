import "server-only";
import type { createClient } from "@/lib/supabase/server";
import { MAJORITY, TOTAL_HOUSES } from "@/lib/houses";

export type PollStatus = "draft" | "comments" | "open" | "closed";

export type Poll = {
  id: string;
  issue_id: string | null;
  question: string;
  status: PollStatus;
  comments_close_at: string | null;
  opens_at: string | null;
  closes_at: string | null;
  closed_at: string | null;
  close_hash: string | null;
  quorum: number | null;
  total_houses: number | null;
  issues: unknown;
};

export const POLL_COLUMNS =
  "id, issue_id, question, status, comments_close_at, opens_at, closes_at, closed_at, close_hash, quorum, total_houses, issues(title, summary)";

export const LETTERS = ["A", "B", "C", "D"];

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Opens and closes the polls that are due. Cheap; every poll page runs it first. */
export async function advancePolls(supabase: Supabase) {
  await supabase.rpc("advance_polls");
}

/** The issue a poll is about (PostgREST returns the join as an object or a one-item array). */
export function pollIssue(poll: Poll): { title: string; summary: string } {
  const row = Array.isArray(poll.issues) ? poll.issues[0] : poll.issues;
  return (row as { title: string; summary: string } | null) ?? { title: poll.question, summary: "" };
}

/** Rules are frozen when the vote opens; before that, the platform's rules apply. */
export const pollQuorum = (poll: Poll) => poll.quorum ?? MAJORITY;
export const pollTotal = (poll: Poll) => poll.total_houses ?? TOTAL_HOUSES;

/** House codes that voted in a poll, as a set. */
export async function pollVoters(supabase: Supabase, pollId: string): Promise<Set<string>> {
  const { data } = await supabase.from("poll_participation").select("houses(code)").eq("poll_id", pollId).limit(200);
  return new Set(
    (data ?? []).map((row) => {
      const house = Array.isArray(row.houses) ? row.houses[0] : row.houses;
      return (house as { code: string } | null)?.code ?? "";
    }),
  );
}

/** Live polls first (open, then in comments), and the latest closed ones, with turnout counts. */
export async function listPolls(supabase: Supabase, houseId: string | null, closedLimit = 20) {
  const [{ data: live }, { data: closed }] = await Promise.all([
    supabase.from("polls").select(POLL_COLUMNS).in("status", ["comments", "open"]).order("closes_at"),
    supabase
      .from("polls")
      .select(POLL_COLUMNS)
      .eq("status", "closed")
      .order("closed_at", { ascending: false })
      .limit(closedLimit),
  ]);
  const polls = [...((live ?? []) as Poll[]), ...((closed ?? []) as Poll[])];
  const ids = polls.map((p) => p.id);
  const { data: participation } = ids.length
    ? await supabase.from("poll_participation").select("poll_id, house_id").in("poll_id", ids).limit(5000)
    : { data: [] };
  const turnout = new Map<string, number>();
  const mine = new Set<string>();
  for (const row of participation ?? []) {
    turnout.set(row.poll_id, (turnout.get(row.poll_id) ?? 0) + 1);
    if (row.house_id === houseId) mine.add(row.poll_id);
  }
  const liveSorted = ((live ?? []) as Poll[]).sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1));
  return { live: liveSorted, closed: (closed ?? []) as Poll[], turnout, mine };
}
