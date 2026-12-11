import { type NextRequest } from "next/server";
import { siteUrl } from "@/lib/env";
import { z } from "zod";
import { getViewer } from "@/lib/auth";
import { buildCertificate, certificateFileName } from "@/lib/certificate";
import { compareHouseCodes } from "@/lib/houses";
import type { ResultRow } from "@/lib/outcome";
import { POLL_COLUMNS, pollIssue, pollQuorum, pollTotal, pollVoters, type Poll } from "@/lib/polls";
import { createClient } from "@/lib/supabase/server";

/** The closed poll's certificate as a PDF, for any signed-in house to keep and share. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/polls/[id]/certificate">) {
  const viewer = await getViewer();
  if (!viewer) return new Response("Inicie sesión.", { status: 401 });
  const { id } = await ctx.params;
  if (!z.guid().safeParse(id).success) return new Response("No existe.", { status: 404 });

  const supabase = await createClient();
  const { data: poll } = await supabase
    .from("polls")
    .select(POLL_COLUMNS)
    .eq("id", id)
    .eq("status", "closed")
    .maybeSingle<Poll>();
  if (!poll?.close_hash || !poll.closed_at) return new Response("La votación todavía no cerró.", { status: 404 });

  const [{ data: results }, { data: receipts }, voters, { data: keyLog }, { data: lastLog }] = await Promise.all([
    supabase.rpc("poll_results", { p_poll: id }),
    supabase.rpc("poll_receipts", { p_poll: id }),
    pollVoters(supabase, id),
    supabase
      .from("audit_log")
      .select("details")
      .eq("action", "poll.key_created")
      .eq("details->>poll_id", id)
      .order("id")
      .limit(1)
      .maybeSingle<{ details: { fingerprint: string } }>(),
    supabase.from("audit_log").select("id, hash").order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const issue = pollIssue(poll);
  const pdf = await buildCertificate({
    issueTitle: issue.title,
    question: poll.question,
    results: (results ?? []) as ResultRow[],
    receipts: (receipts ?? []) as { receipt: string; option_position: number }[],
    voters: [...voters].sort(compareHouseCodes),
    tookBallot: voters.size,
    total: pollTotal(poll),
    quorum: pollQuorum(poll),
    openedAt: poll.opens_at!,
    closedAt: poll.closed_at,
    closeHash: poll.close_hash,
    keyFingerprint: keyLog?.details.fingerprint ?? null,
    log: lastLog,
    // The same address as the card QR codes; behind a tunnel the request would name this server instead.
    url: `${siteUrl()}/polls/${id}`,
    generatedAt: new Date(),
  });

  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${certificateFileName(issue.title, poll.closed_at)}"`,
      "Cache-Control": "no-store",
    },
  });
}
