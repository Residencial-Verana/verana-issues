import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { LiveRefresh } from "@/components/live-refresh";
import { ParticipationGrid, TurnoutBar } from "@/components/turnout";
import { requireViewer } from "@/lib/auth";
import { pollPublicKey } from "@/lib/ballot-keys";
import { groupHex } from "@/lib/blind";
import { certificateFileName } from "@/lib/certificate";
import { formatLong, formatWhen } from "@/lib/dates";
import { compareHouseCodes } from "@/lib/houses";
import {
  advancePolls,
  LETTERS,
  POLL_COLUMNS,
  pollIssue,
  pollQuorum,
  pollTotal,
  pollVoters,
  type Poll,
} from "@/lib/polls";
import { pollOutcome, type ResultRow } from "@/lib/outcome";
import { createClient } from "@/lib/supabase/server";
import { addComment } from "../actions";
import { CertificateButton } from "./certificate-button";
import { ReceiptLookup } from "./receipt-lookup";
import { VoteForm } from "./vote-form";

export const metadata: Metadata = { title: "Votación" };

type Option = { id: string; position: number; title: string; detail: string };

const CHIP = {
  comments: { label: "En comentarios", className: "bg-sky-tint text-sky-ink" },
  open: { label: "En votación", className: "bg-orange-tint text-terracotta" },
  decided: { label: "Decidido", className: "bg-wood text-surface" },
  undecided: { label: "Sin decisión", className: "bg-sunken text-ink-muted" },
};

function Chip({ kind }: { kind: keyof typeof CHIP }) {
  return (
    <span className={`inline-flex rounded-sm px-2.5 py-1 text-[15px] leading-5 font-bold ${CHIP[kind].className}`}>
      {CHIP[kind].label}
    </span>
  );
}

export default async function PollPage({ params }: PageProps<"/polls/[id]">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const viewer = await requireViewer();
  const supabase = await createClient();
  await advancePolls(supabase);
  const [{ data: poll }, { data: optionRows }, voters] = await Promise.all([
    supabase.from("polls").select(POLL_COLUMNS).eq("id", id).neq("status", "draft").maybeSingle<Poll>(),
    supabase.from("poll_options").select("id, position, title, detail").eq("poll_id", id).order("position"),
    pollVoters(supabase, id),
  ]);
  if (!poll) notFound();

  // The open vote needs the poll's signing key; making it logs its fingerprint.
  const key = poll.status === "open" && viewer.house ? await pollPublicKey(id) : null;
  // The browser compares its key with this one, read from the public log, not from the key table.
  const { data: keyLog } =
    poll.status === "comments"
      ? { data: null }
      : await supabase
          .from("audit_log")
          .select("details")
          .eq("action", "poll.key_created")
          .eq("details->>poll_id", id)
          .order("id")
          .limit(1)
          .maybeSingle<{ details: { fingerprint: string } }>();
  const loggedFingerprint = keyLog?.details.fingerprint ?? null;

  const issue = pollIssue(poll);
  const options = ((optionRows ?? []) as Option[]).map((o) => ({ ...o, letter: LETTERS[o.position - 1] }));
  const quorum = pollQuorum(poll);
  const total = pollTotal(poll);
  const rules = (
    <section aria-labelledby="rules" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
      <h2 id="rules" className="text-[20px] leading-[26px] font-bold">
        Reglas de esta votación
      </h2>
      <dl className="flex flex-col gap-2.5">
        {poll.status === "comments" ? (
          <div>
            <dt className="text-[14px] leading-5 text-ink-muted">Comentarios</dt>
            <dd>Hasta el {formatLong(poll.comments_close_at!)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[14px] leading-5 text-ink-muted">{poll.status === "comments" ? "Votación" : "Abrió"}</dt>
          <dd>
            {poll.status === "comments"
              ? `Del ${formatLong(poll.opens_at!)} al ${formatLong(poll.closes_at!)}`
              : formatLong(poll.opens_at!)}
          </dd>
        </div>
        {poll.status !== "comments" ? (
          <div>
            <dt className="text-[14px] leading-5 text-ink-muted">{poll.status === "closed" ? "Cerró" : "Cierra"}</dt>
            <dd>{formatLong(poll.closed_at ?? poll.closes_at!)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[14px] leading-5 text-ink-muted">Quórum</dt>
          <dd>{quorum} casas (la mitad más una)</dd>
        </div>
        <div>
          <dt className="text-[14px] leading-5 text-ink-muted">Cierre anticipado</dt>
          <dd>Si una opción llega a {quorum} votos, ya no puede perder</dd>
        </div>
        <div>
          <dt className="text-[14px] leading-5 text-ink-muted">Votos</dt>
          <dd>Una casa, un voto. Secreto y sin cambios</dd>
        </div>
        {loggedFingerprint ? (
          <div>
            <dt className="text-[14px] leading-5 text-ink-muted">Huella de la llave de esta votación</dt>
            <dd className="font-mono text-[15px] leading-6 [overflow-wrap:anywhere]">
              {groupHex(loggedFingerprint, 4)}
            </dd>
            <dd className="text-[14px] leading-5 text-ink-muted">
              Su teléfono la compara con la del <Link href="/log">registro público</Link> antes de votar.
            </dd>
          </div>
        ) : null}
        <div>
          <dt className="text-[14px] leading-5 text-ink-muted">Resultado</dt>
          <dd>La junta lo ejecuta</dd>
        </div>
      </dl>
      <p className="text-[14px] leading-5 text-ink-muted">
        {poll.status === "comments"
          ? "Las reglas y las opciones quedan fijas cuando abre la votación."
          : "Estas reglas quedaron fijas al abrir. Si cambian, la votación se reinicia."}
      </p>
    </section>
  );

  // ---- Comments: the houses read the options and tell the junta what to fix.
  if (poll.status === "comments") {
    const { data: mine } = viewer.house
      ? await supabase
          .from("poll_comments")
          .select("id, body, created_at")
          .eq("poll_id", id)
          .eq("house_id", viewer.house.id)
          .order("created_at")
      : { data: [] };
    return (
      <div className="flex flex-wrap items-start gap-10">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Chip kind="comments" />
              <span className="text-[14px] leading-5 text-ink-muted">
                Las opciones quedan fijas el {formatLong(poll.comments_close_at!)}
              </span>
            </div>
            <h1 className="font-display text-[28px] leading-[34px] font-semibold text-balance sm:text-[36px] sm:leading-[42px]">
              {issue.title}
            </h1>
            <p className="text-ink-muted">
              La junta preparó estas opciones. Antes de votar, las casas pueden comentarlas: si una opción no se puede
              ejecutar, cuesta más de lo que dice o falta algo, este es el momento de decirlo.
            </p>
          </div>

          <section
            aria-labelledby="options"
            className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5"
          >
            <h2 id="options" className="text-[20px] leading-[26px] font-bold">
              {poll.question}
            </h2>
            {options.map((option) => (
              <div key={option.id} className="flex gap-3.5 rounded-md border border-line-strong px-4 py-3.5">
                <span className="flex-none font-mono font-bold">{option.letter}</span>
                <span className="flex min-w-0 flex-col">
                  <span className="font-bold">{option.title}</span>
                  {option.detail ? (
                    <span className="text-[15px] leading-[22px] text-ink-muted">{option.detail}</span>
                  ) : null}
                </span>
              </div>
            ))}
            <p className="text-[14px] leading-5 text-ink-muted">Así se verán al votar.</p>
          </section>

          {viewer.house ? (
            <section
              aria-labelledby="comment"
              className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5"
            >
              <h2 id="comment" className="text-[20px] leading-[26px] font-bold">
                Comente las opciones
              </h2>
              <ActionForm action={addComment} className="flex flex-col gap-3">
                <input type="hidden" name="pollId" value={id} />
                <label htmlFor="body" className="text-[15px] leading-5 font-bold">
                  ¿Qué le cambiaría a estas opciones?
                </label>
                <textarea
                  id="body"
                  name="body"
                  rows={4}
                  required
                  maxLength={1000}
                  aria-describedby="body-help"
                  className="resize-y rounded-sm border border-line-strong bg-sunken p-3"
                />
                <p id="body-help" className="text-[14px] leading-5 text-ink-muted">
                  Diga a qué opción se refiere (A, B…). Sin nombres de personas.
                </p>
                <div>
                  <SubmitButton variant="primary" pendingLabel="Enviando…">
                    Enviar comentario
                  </SubmitButton>
                </div>
              </ActionForm>
              {mine?.length ? (
                <div className="flex flex-col gap-2 border-t border-line pt-4">
                  <h3 className="font-bold">Sus comentarios</h3>
                  <ul className="flex flex-col gap-3">
                    {mine.map((comment) => (
                      <li key={comment.id} className="flex flex-col">
                        <span className="text-[14px] leading-5 text-ink-muted">{formatWhen(comment.created_at)}</span>
                        <span className="whitespace-pre-line">{comment.body}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
          {rules}
          <section aria-labelledby="how" className="flex flex-col gap-3 border-t border-line pt-5">
            <h2 id="how" className="text-[20px] leading-[26px] font-bold">
              Quién lee los comentarios
            </h2>
            <p>
              Solo la junta, con el número de su casa. No se publican. La junta puede ajustar las opciones hasta que
              queden fijas, y cada cambio queda en el <Link href="/log">registro público</Link>.
            </p>
          </section>
        </aside>
      </div>
    );
  }

  const turnout = <TurnoutBar voted={voters.size} total={total} quorum={quorum} />;
  const voterCodes = [...voters].sort(compareHouseCodes);
  const mine = viewer.house?.code;
  // The squares are one image to a screen reader and have no tooltip on phones: the list says the same in text.
  const voterList = (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-bold text-terracotta">
        Ver la lista de casas que votaron
      </summary>
      <p className="font-mono text-[15px] leading-7">
        {voterCodes.length ? voterCodes.join(" · ") : "Ninguna todavía."}
      </p>
    </details>
  );

  // ---- Open: vote, with the live participation grid.
  if (poll.status === "open") {
    const closesLabel = formatLong(poll.closes_at!);
    return (
      <div className="flex flex-wrap items-start gap-10">
        <LiveRefresh topic="polls" />
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Chip kind="open" />
              <span className="text-[14px] leading-5 text-ink-muted">Cierra el {closesLabel}</span>
            </div>
            <h1 className="font-display text-[28px] leading-[34px] font-semibold text-balance sm:text-[36px] sm:leading-[42px]">
              {issue.title}
            </h1>
            {issue.summary ? <p className="text-ink-muted">{issue.summary}</p> : null}
          </div>
          {viewer.house ? (
            <VoteForm
              pollId={id}
              question={poll.question}
              options={options}
              alreadyVoted={voters.has(viewer.house.code)}
              title={issue.title}
              closesLabel={closesLabel}
              quorum={quorum}
              houseCode={viewer.house.code}
              publicKey={key!.publicKey}
              loggedFingerprint={loggedFingerprint}
            />
          ) : (
            <p className="rounded-md bg-sky-tint px-4 py-3 text-sky-ink">Solo las casas votan.</p>
          )}
        </div>
        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
          {rules}
          <section aria-labelledby="turnout" className="flex flex-col gap-3 border-t border-line pt-5">
            <h2 id="turnout" className="text-[20px] leading-[26px] font-bold">
              Participación
            </h2>
            {turnout}
            <ParticipationGrid voted={voters} mine={mine} />
            <p className="text-[14px] leading-5 text-ink-muted">
              Cada cuadro es una casa, de A-1 a G-2{mine ? `; el de borde naranja es la Casa ${mine}` : ""}. Se ve quién
              votó, nunca qué votó. Los resultados se publican al cierre.
            </p>
            {voterList}
          </section>
        </aside>
      </div>
    );
  }

  // ---- Closed: results, receipts and fingerprint.
  const [{ data: resultRows }, { data: receiptRows }] = await Promise.all([
    supabase.rpc("poll_results", { p_poll: id }),
    supabase.rpc("poll_receipts", { p_poll: id }),
  ]);
  const results = (resultRows ?? []) as ResultRow[];
  const receipts = (receiptRows ?? []) as { receipt: string; option_position: number }[];
  const { cast, top, quorumMet, decided, winner } = pollOutcome(results, quorum);
  const lost = voters.size - cast;

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Chip kind={decided ? "decided" : "undecided"} />
            <span className="text-[14px] leading-5 text-ink-muted">Cerró el {formatLong(poll.closed_at!)}</span>
          </div>
          <h1 className="font-display text-[28px] leading-[34px] font-semibold text-balance sm:text-[36px] sm:leading-[42px]">
            {issue.title}
          </h1>
          <p>
            <strong className="tabular-nums">
              {cast} de {total}
            </strong>{" "}
            casas votaron ({Math.round((cast / total) * 100)}&nbsp;%).{" "}
            {quorumMet ? `Se alcanzó el quórum de ${quorum} casas.` : `No se alcanzó el quórum de ${quorum} casas.`}
          </p>
          {lost > 0 ? (
            <p className="text-[15px] leading-[22px] text-ink-muted">
              {lost === 1 ? "1 casa pidió su papeleta" : `${lost} casas pidieron su papeleta`}, pero su voto no llegó:
              no se cuenta.
            </p>
          ) : null}
        </div>

        <section aria-labelledby="results" className="flex flex-col gap-5 rounded-md border border-line bg-surface p-5">
          <h2 id="results" className="text-[20px] leading-[26px] font-bold">
            {poll.question}
          </h2>
          {results.map((row) => {
            const pct = cast ? Math.round((row.votes / cast) * 100) : 0;
            const won = decided && row.votes === top;
            return (
              <div key={row.option_position} className="flex flex-col gap-2">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="font-mono font-bold">{LETTERS[row.option_position - 1]}</span>
                  <span className="min-w-0 flex-[1_1_240px] font-bold">{row.title}</span>
                  {won ? (
                    <span className="inline-flex rounded-sm bg-ink px-2.5 py-0.5 text-[15px] leading-5 font-bold text-surface">
                      Ganó
                    </span>
                  ) : null}
                  <span className="font-mono text-[15px] leading-5 whitespace-nowrap">
                    {row.votes} {row.votes === 1 ? "voto" : "votos"} · {pct}&nbsp;%
                  </span>
                </div>
                <div aria-hidden="true" className="h-3 rounded-full bg-sunken">
                  <div className="h-3 rounded-full bg-ink" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </section>

        <section aria-labelledby="next" className="flex flex-col gap-2 border-t border-line pt-5">
          <h2 id="next" className="text-[20px] leading-[26px] font-bold">
            Qué sigue
          </h2>
          <p>
            {decided
              ? `La junta ejecuta la opción ${LETTERS[winner!.option_position - 1]}: «${winner!.title}». Si resultara imposible, publicará por qué y el tema volverá a votación.`
              : !quorumMet
                ? "Sin quórum, el resultado no obliga a la junta. El tema vuelve a la junta, que puede llamar a votar de nuevo."
                : "Hubo un empate. El tema vuelve a la junta, que puede llamar a votar de nuevo."}
          </p>
        </section>
        <section
          aria-labelledby="certificate"
          className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5"
        >
          <h2 id="certificate" className="text-[20px] leading-[26px] font-bold">
            Certificado de la votación
          </h2>
          <p>
            Un PDF con el resultado, las casas que votaron, todos los comprobantes y las huellas. Guárdelo o compártalo:
            cada copia fuera de la app es una prueba más de cómo cerró la votación.
          </p>
          {viewer.isBoard ? (
            <p className="rounded-sm bg-sky-tint px-3 py-2 font-bold text-sky-ink">
              Junta: envíelo hoy al grupo de WhatsApp de Verana.
            </p>
          ) : null}
          <CertificateButton
            pollId={id}
            title={`Certificado de votación: ${issue.title}`}
            fileName={certificateFileName(issue.title, poll.closed_at!)}
          />
        </section>
        <section aria-labelledby="turnout" className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 id="turnout" className="text-[20px] leading-[26px] font-bold">
            Participación
          </h2>
          <ParticipationGrid voted={voters} mine={mine} />
          <p className="text-[14px] leading-5 text-ink-muted">
            Cada cuadro es una casa, de A-1 a G-2{mine ? `; el de borde naranja es la Casa ${mine}` : ""}.
          </p>
          {voterList}
        </section>
      </div>

      <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
        <ReceiptLookup receipts={receipts} fingerprint={poll.close_hash ?? ""} />
      </aside>
    </div>
  );
}
