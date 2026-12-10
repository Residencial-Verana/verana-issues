import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDigest } from "@/lib/digest-store";
import { HouseTag } from "@/components/house-tag";
import { joinedCode } from "@/lib/board";
import { formatLong, formatWhen, pollSchedule } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { PollForm } from "./poll-form";
import { PageTitle } from "../../../../intros";

export const metadata: Metadata = { title: "Junta: preparar votación" };

export default async function PollSetupPage({ params }: PageProps<"/board/issues/[id]/poll">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const supabase = await createClient();
  await supabase.rpc("advance_polls");
  const [{ data: issue }, { data: poll }, { count: activeHouses }] = await Promise.all([
    supabase.from("issues").select("id, title, summary, status").eq("id", id).maybeSingle(),
    supabase
      .from("polls")
      .select("id, question, status, comments_close_at, closes_at, quorum, poll_options(position, title, detail)")
      .eq("issue_id", id)
      .in("status", ["draft", "comments", "open"])
      .maybeSingle(),
    supabase.from("houses").select("id", { count: "exact", head: true }).eq("active", true),
  ]);
  if (!issue) notFound();

  const back = (
    <Link href={`/board/issues/${id}`} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold">
      ← {issue.title}
    </Link>
  );
  if (!poll && issue.status !== "selected") {
    return (
      <div className="flex max-w-[640px] flex-col gap-3">
        {back}
        <PageTitle>Preparar la votación</PageTitle>
        {issue.status === "reported" || issue.status === "ranked" ? (
          <>
            <p>Primero seleccione el problema para resolverlo. Después podrá preparar las opciones.</p>
            <Link
              href={`/board/issues/${id}`}
              className="inline-flex min-h-12 items-center self-start rounded-md border-2 border-terracotta px-5 text-[15px] font-bold no-underline"
            >
              Ir a seleccionarlo
            </Link>
          </>
        ) : (
          <p>
            La votación de este problema ya cerró. Sus resultados están en <Link href="/polls">Votaciones</Link>.
          </p>
        )}
      </div>
    );
  }

  const [digest, { data: commentRows }] = await Promise.all([
    getDigest(issue),
    poll && poll.status !== "draft"
      ? supabase
          .from("poll_comments")
          .select("id, body, created_at, houses(code)")
          .eq("poll_id", poll.id)
          .order("created_at")
      : Promise.resolve({ data: [] }),
  ]);
  const comments = commentRows ?? [];
  const options = ((poll?.poll_options ?? []) as { position: number; title: string; detail: string }[])
    .sort((a, b) => a.position - b.position)
    .map(({ title, detail }) => ({ title, detail }));
  const { commentsClose, votingClose } = pollSchedule(new Date());
  const published =
    poll && poll.status !== "draft"
      ? { commentsClose: poll.comments_close_at as string, votingClose: poll.closes_at as string }
      : null;

  return (
    <PollForm
      back={back}
      issueId={id}
      initialQuestion={poll?.question ?? ""}
      initialOptions={options}
      suggestions={digest?.solutions ?? []}
      // Formatted here so server and browser render the same text.
      schedule={{
        commentsClose: formatLong(published?.commentsClose ?? commentsClose),
        votingClose: formatLong(published?.votingClose ?? votingClose),
      }}
      stage={!poll || poll.status === "draft" ? "draft" : poll.status === "comments" ? "comments" : "locked"}
      pollId={poll?.id}
      quorum={poll?.quorum ?? Math.floor((activeHouses ?? 0) / 2) + 1}
      comments={
        published ? (
          <section id="comments" aria-labelledby="comments-title" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h2 id="comments-title" className="text-[20px] leading-[26px] font-bold">
                Comentarios de las casas
              </h2>
              <span className="text-[14px] leading-5 text-ink-muted">{comments.length} · solo la junta los ve</span>
            </div>
            {comments.length ? (
              comments.map((comment) => (
                <article key={comment.id} className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <HouseTag code={joinedCode(comment.houses)} />
                    <span className="text-[14px] leading-5 text-ink-muted">{formatWhen(comment.created_at)}</span>
                  </div>
                  <p className="whitespace-pre-line">{comment.body}</p>
                </article>
              ))
            ) : (
              <p className="rounded-md border border-line bg-surface p-5 text-ink-muted">
                Ninguna casa ha comentado todavía.
              </p>
            )}
          </section>
        ) : null
      }
    />
  );
}
