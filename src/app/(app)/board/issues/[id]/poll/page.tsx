import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDigest } from "@/lib/digest-store";
import { formatLong, pollSchedule } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { PollForm } from "./poll-form";

export const metadata: Metadata = { title: "Junta: preparar votación" };

export default async function PollSetupPage({ params }: PageProps<"/board/issues/[id]/poll">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const supabase = await createClient();
  const [{ data: issue }, { data: poll }, { count: activeHouses }] = await Promise.all([
    supabase.from("issues").select("id, title, summary, status").eq("id", id).maybeSingle(),
    supabase
      .from("polls")
      .select("id, question, status, comments_close_at, closes_at, poll_options(position, title, detail)")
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
        <h1 className="font-display text-[36px] leading-[42px] font-semibold">Preparar la votación</h1>
        <p>Primero seleccione el problema para resolverlo. Después podrá preparar las opciones.</p>
      </div>
    );
  }

  const digest = await getDigest(issue);
  const options = ((poll?.poll_options ?? []) as { position: number; title: string; detail: string }[])
    .sort((a, b) => a.position - b.position)
    .map(({ title, detail }) => ({ title, detail }));
  const { commentsClose, votingClose } = pollSchedule(new Date());
  const published =
    poll && poll.status !== "draft" ? { commentsClose: poll.comments_close_at as string, votingClose: poll.closes_at as string } : null;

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
      published={Boolean(published)}
      quorum={Math.floor((activeHouses ?? 0) / 2) + 1}
    />
  );
}
