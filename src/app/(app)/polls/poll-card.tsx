import Link from "next/link";
import { TurnoutBar } from "@/components/turnout";
import { formatLong } from "@/lib/dates";
import { pollIssue, pollQuorum, pollTotal, type Poll } from "@/lib/polls";

/** A poll in comments or open, with what the house can do now. Used on Inicio and Votaciones. */
export function LivePollCard({ poll, voted, houseVoted }: { poll: Poll; voted: number; houseVoted: boolean }) {
  const open = poll.status === "open";
  const title = pollIssue(poll).title;
  return (
    <section
      aria-labelledby={`poll-${poll.id}`}
      className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className={`inline-flex rounded-sm px-2.5 py-1 text-[15px] leading-5 font-bold ${
            open ? "bg-orange-tint text-terracotta" : "bg-sky-tint text-sky-ink"
          }`}
        >
          {open ? "En votación" : "En comentarios"}
        </span>
        <span className="text-[14px] leading-5 text-ink-muted">
          {open ? `Cierra el ${formatLong(poll.closes_at!)}` : `Se vota desde el ${formatLong(poll.opens_at!)}`}
        </span>
      </div>
      <h2 id={`poll-${poll.id}`} className="text-[20px] leading-[26px] font-bold">
        {title}
      </h2>
      {open ? (
        <>
          <p className="text-ink-muted">{poll.question}</p>
          <TurnoutBar voted={voted} total={pollTotal(poll)} quorum={pollQuorum(poll)} />
        </>
      ) : (
        <p className="text-ink-muted">{poll.question} Lea las opciones y coméntelas antes de que queden fijas.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`/polls/${poll.id}`}
          className={`inline-flex min-h-12 items-center rounded-md px-6 text-[15px] font-bold no-underline ${
            open && !houseVoted
              ? "bg-terracotta text-surface hover:bg-terracotta-strong hover:text-surface"
              : "border-2 border-terracotta"
          }`}
        >
          {open ? (houseVoted ? "Ver la votación" : "Votar ahora") : "Ver opciones y comentar"}
        </Link>
        {open ? (
          <span className="text-[14px] leading-5 text-ink-muted">
            {houseVoted ? "Su casa ya votó." : "Su casa todavía no ha votado."}
          </span>
        ) : null}
      </div>
    </section>
  );
}

/** A closed poll in one line: for "Últimas decisiones" and the list of closed polls. */
export function ClosedPollItem({ poll, voted }: { poll: Poll; voted: number }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="font-bold">{pollIssue(poll).title}</p>
      <p className="text-[14px] leading-5 text-ink-muted">
        {voted} de {pollTotal(poll)} casas votaron · cerró el {formatLong(poll.closed_at!)}
      </p>
      <Link href={`/polls/${poll.id}`} className="inline-flex min-h-11 items-center self-start text-[15px] font-bold">
        Ver resultados y comprobantes
      </Link>
    </div>
  );
}
