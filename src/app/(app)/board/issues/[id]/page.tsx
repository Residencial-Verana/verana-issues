import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ConfirmSubmit } from "@/components/confirm";
import { StatusChip, type IssueStatus } from "@/components/status-chip";
import { describeLogEntry, REGROUPABLE, shownStatus } from "@/lib/board";
import { formatWhen } from "@/lib/dates";
import { TOTAL_HOUSES } from "@/lib/houses";
import { createClient } from "@/lib/supabase/server";
import { mergeIssue, setSelected } from "../../actions";
import { MoveReportsForm } from "../../move-reports-form";
import { signReportPhotos } from "@/lib/report-photos";
import { REPORT_COLUMNS, ReportCard, type BoardReport } from "../../report-card";
import { IssueDigest } from "./digest";

export const metadata: Metadata = { title: "Junta: estudio de un problema" };

type LogEntry = {
  id: number;
  at: string;
  actor: string;
  action: string;
  details: Record<string, unknown>;
};
type Issue = {
  id: string;
  title: string;
  summary: string;
  status: IssueStatus;
  in_tension: boolean;
};

const disclosure = "group rounded-md border border-line-strong bg-surface [&_summary::-webkit-details-marker]:hidden";
const disclosureSummary =
  "flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-[15px] font-bold";

/** A disclosure reads as a section that opens, not as a button that acts. */
function Chevron() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className="size-5 flex-none text-ink-muted transition-transform group-open:rotate-180"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}

export default async function BoardIssuePage({ params }: PageProps<"/board/issues/[id]">) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();

  const supabase = await createClient();
  await supabase.rpc("advance_polls");
  const [
    { data: issue },
    { data: counts },
    { data: ranking },
    { data: reportRows },
    { data: others },
    { data: log },
    { data: lastPoll },
  ] = await Promise.all([
    supabase.from("issues").select("id, title, summary, status, in_tension").eq("id", id).maybeSingle<Issue>(),
    supabase.from("issue_counts").select("houses, urgent, reports").eq("id", id).maybeSingle(),
    supabase
      .from("issue_ranking")
      .select("id")
      .order("houses", { ascending: false })
      .order("urgent", { ascending: false }),
    supabase
      .from("reports")
      .select(REPORT_COLUMNS)
      .eq("issue_id", id)
      .order("created_at", { ascending: false })
      .limit(500),
    supabase.from("issues").select("id, title").in("status", REGROUPABLE).neq("id", id).order("title").limit(500),
    supabase.rpc("issue_log", { p_issue: id }),
    supabase
      .from("polls")
      .select("id, status")
      .eq("issue_id", id)
      .neq("status", "draft")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!issue) notFound();

  const houses = counts?.houses ?? 0;
  const urgent = counts?.urgent ?? 0;
  const place = (ranking ?? []).findIndex((row) => row.id === id) + 1;
  const reports = (reportRows ?? []) as BoardReport[];
  const photoUrls = await signReportPhotos(reports);
  const regroupable = REGROUPABLE.includes(issue.status);
  const destinations = others ?? [];

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-3">
          <Link href="/board" className="inline-flex min-h-11 items-center self-start text-[15px] font-bold">
            ← Junta
          </Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusChip status={shownStatus(issue.status, houses)} />
            <span className="font-mono text-[15px] leading-5 font-bold">
              {houses} {houses === 1 ? "casa" : "casas"} · {Math.round((houses / TOTAL_HOUSES) * 100)}&nbsp;% ·{" "}
              {place > 0 ? `puesto ${place} del ranking` : "fuera del ranking (necesita 2 casas)"}
            </span>
            {urgent > 0 ? (
              <span className="text-[14px] leading-5 font-bold text-danger">
                {urgent} {urgent === 1 ? "casa dice" : "casas dicen"} que es urgente
              </span>
            ) : null}
            {issue.in_tension ? (
              <span className="rounded-sm bg-sky-tint px-2.5 py-1 text-[14px] leading-5 text-sky-ink">
                <strong>Hay posturas opuestas:</strong> incluya una opción para cada postura.
              </span>
            ) : null}
          </div>
          <h1 className="font-display text-[28px] leading-[34px] sm:text-[36px] sm:leading-[42px] font-semibold text-balance">
            {issue.title}
          </h1>
        </div>

        <Suspense
          fallback={
            <p role="status" className="rounded-md border border-line bg-surface p-5 text-ink-muted">
              Resumiendo los reportes con IA…
            </p>
          }
        >
          <IssueDigest issue={issue} />
        </Suspense>

        <section aria-labelledby="reports" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 id="reports" className="text-[20px] leading-[26px] font-bold">
              Reportes
            </h2>
            <span className="text-[14px] leading-5 text-ink-muted">
              {reports.length} · más recientes primero
              {houses > reports.length ? " · las demás casas se sumaron con «A mí también»" : ""}
            </span>
          </div>
          {reports.map((report) => (
            <ReportCard key={report.id} report={report} photoUrls={photoUrls}>
              {regroupable ? (
                <label className="flex min-h-11 cursor-pointer items-center gap-3 self-start text-[15px]">
                  <input
                    type="checkbox"
                    name="report"
                    value={report.id}
                    form="split-form"
                    className="size-5 accent-terracotta"
                  />
                  Marcar para mover a otro problema
                </label>
              ) : null}
            </ReportCard>
          ))}
        </section>
      </div>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <section aria-labelledby="actions" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
          <h2 id="actions" className="text-[20px] leading-[26px] font-bold">
            Acciones de la junta
          </h2>

          {issue.status === "selected" ? (
            <Link
              href={`/board/issues/${id}/poll`}
              className="flex min-h-12 items-center justify-center rounded-md bg-terracotta px-5 text-[15px] font-bold text-surface no-underline hover:bg-terracotta-strong hover:text-surface"
            >
              Preparar opciones de votación
            </Link>
          ) : null}
          {issue.status === "in_comments" ? (
            <Link
              href={`/board/issues/${id}/poll#comments`}
              className="flex min-h-12 items-center justify-center rounded-md bg-terracotta px-5 text-[15px] font-bold text-surface no-underline hover:bg-terracotta-strong hover:text-surface"
            >
              Ver comentarios
            </Link>
          ) : null}
          {lastPoll && issue.status !== "in_comments" ? (
            <Link
              href={`/polls/${lastPoll.id}`}
              className="flex min-h-12 items-center justify-center rounded-md border-2 border-terracotta px-5 text-[15px] font-bold no-underline"
            >
              {lastPoll.status === "open" ? "Ver la votación" : "Ver resultados de la votación"}
            </Link>
          ) : null}
          {regroupable ? (
            <ActionForm action={setSelected} className="flex flex-col gap-2">
              <input type="hidden" name="issueId" value={id} />
              <input type="hidden" name="selected" value={issue.status === "selected" ? "false" : "true"} />
              {issue.status === "selected" ? (
                <SubmitButton>Devolver al ranking</SubmitButton>
              ) : (
                <SubmitButton variant="primary">Seleccionar para resolver</SubmitButton>
              )}
            </ActionForm>
          ) : null}

          {regroupable && destinations.length > 0 ? (
            <details className={disclosure}>
              <summary className={disclosureSummary}>
                Unir con otro problema
                <Chevron />
              </summary>
              <ActionForm action={mergeIssue} className="flex flex-col gap-3 border-t border-line p-4">
                <input type="hidden" name="from" value={id} />
                <label htmlFor="merge-into" className="text-[15px] leading-5 font-bold">
                  Unir con
                </label>
                <select
                  id="merge-into"
                  name="into"
                  required
                  defaultValue=""
                  className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3"
                >
                  <option value="" disabled>
                    Elija un problema
                  </option>
                  {destinations.map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.title}
                    </option>
                  ))}
                </select>
                <p className="text-[14px] leading-5 text-ink-muted">
                  Los reportes y las casas de este problema pasan al que elija, y este problema deja de existir.
                </p>
                <div>
                  <ConfirmSubmit
                    danger
                    pendingLabel="Uniendo…"
                    confirm={{
                      title: `¿Unir «${issue.title}» con el problema que eligió?`,
                      body: (
                        <p>
                          Sus reportes y sus casas pasan a ese problema, y este deja de existir. No se puede deshacer y
                          queda en el registro público.
                        </p>
                      ),
                      confirmLabel: "Unir",
                      danger: true,
                    }}
                  >
                    Unir
                  </ConfirmSubmit>
                </div>
              </ActionForm>
            </details>
          ) : null}

          {regroupable ? (
            <details className={disclosure}>
              <summary className={disclosureSummary}>
                Separar reportes
                <Chevron />
              </summary>
              <div className="flex flex-col gap-3 border-t border-line p-4">
                <p className="text-[14px] leading-5 text-ink-muted">
                  Marque en la lista los reportes que hablan de otra cosa y elija a dónde van.
                  {reports.length === 1
                    ? " Este problema tiene un solo reporte: si lo mueve, el problema deja de existir."
                    : ""}
                </p>
                <MoveReportsForm
                  id="split-form"
                  fromIssueId={id}
                  issues={destinations}
                  submitLabel="Mover los reportes marcados"
                />
              </div>
            </details>
          ) : null}

          <p className="text-[14px] leading-5 text-ink-muted">
            Cada acción queda en el <Link href="/log">registro público</Link>, con fecha y hora.
          </p>
        </section>

        <section aria-labelledby="log" className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 id="log" className="text-[20px] leading-[26px] font-bold">
            Historial de este problema
          </h2>
          {(log as LogEntry[] | null)?.length ? (
            <ol className="flex flex-col gap-3">
              {(log as LogEntry[]).map((entry) => (
                <li key={entry.id} className="flex flex-col">
                  <span className="text-[14px] leading-5 text-ink-muted">
                    {formatWhen(entry.at)} · {entry.actor}
                  </span>
                  <span>{describeLogEntry(entry, id)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-ink-muted">Sin cambios todavía.</p>
          )}
        </section>
      </aside>
    </div>
  );
}
