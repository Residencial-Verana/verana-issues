import type { Metadata } from "next";
import Link from "next/link";
import { StatusChip, type IssueStatus } from "@/components/status-chip";
import { REGROUPABLE, shownStatus } from "@/lib/board";
import { createClient } from "@/lib/supabase/server";
import { MoveReportsForm } from "./move-reports-form";
import { REPORT_COLUMNS, ReportCard, type BoardReport } from "./report-card";

export const metadata: Metadata = { title: "Junta" };

type Counts = { id: string; houses: number; urgent: number; reports: number };

export default async function BoardPage() {
  const supabase = await createClient();
  const [{ data: issueRows }, { data: countRows }, { data: looseRows }] = await Promise.all([
    supabase.from("issues").select("id, title, status").not("status", "in", "(resolved,confirmed)").limit(500),
    supabase.from("issue_counts").select("id, houses, urgent, reports").limit(1000),
    supabase.from("reports").select(REPORT_COLUMNS).is("issue_id", null).order("created_at", { ascending: false }).limit(100),
  ]);

  const counts = new Map(((countRows ?? []) as Counts[]).map((c) => [c.id, c]));
  const issues = ((issueRows ?? []) as { id: string; title: string; status: IssueStatus }[])
    .map((issue) => ({ ...issue, ...(counts.get(issue.id) ?? { houses: 0, urgent: 0, reports: 0 }) }))
    .sort((a, b) => b.houses - a.houses || b.urgent - a.urgent || a.title.localeCompare(b.title));
  const destinations = issues.filter((issue) => REGROUPABLE.includes(issue.status));
  const loose = (looseRows ?? []) as BoardReport[];

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="font-display text-[36px] leading-[42px] font-semibold">Junta</h1>
        <p className="mt-2 text-ink-muted">
          Estudie los problemas, corrija los grupos cuando la IA se equivoque y prepare las votaciones.
        </p>
      </div>

      {loose.length > 0 ? (
        <section aria-labelledby="loose" className="flex flex-col gap-3">
          <h2 id="loose" className="text-[20px] leading-[26px] font-bold">
            Reportes sin problema <span className="font-mono text-ink-muted">({loose.length})</span>
          </h2>
          <p className="text-ink-muted">
            La IA no los agrupó porque estaba apagada o falló, así que su texto no pasó por el filtro de nombres. Póngalos
            en un problema para que cuenten en el ranking.
          </p>
          {loose.map((report) => (
            <ReportCard key={report.id} report={report}>
              <div className="mt-2 border-t border-line pt-3">
                <MoveReportsForm reportIds={[report.id]} issues={destinations} submitLabel="Mover reporte" />
              </div>
            </ReportCard>
          ))}
        </section>
      ) : null}

      <section aria-labelledby="issues" className="flex flex-col gap-3">
        <h2 id="issues" className="text-[20px] leading-[26px] font-bold">
          Problemas abiertos
        </h2>
        {issues.length === 0 ? (
          <p className="rounded-md border border-line bg-surface p-5">Todavía no hay problemas reportados.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {issues.map((issue) => (
              <li key={issue.id} className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
                <Link href={`/board/issues/${issue.id}`} className="text-[20px] leading-[26px] font-bold">
                  {issue.title}
                </Link>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <StatusChip status={shownStatus(issue.status, issue.houses)} />
                  {issue.urgent > 0 ? (
                    <span className="text-[14px] leading-5 font-bold text-danger">
                      {issue.urgent} {issue.urgent === 1 ? "casa dice" : "casas dicen"} que es urgente
                    </span>
                  ) : null}
                  <span className="ml-auto font-mono text-[15px] leading-5 font-bold">
                    {issue.houses} {issue.houses === 1 ? "casa" : "casas"} · {issue.reports}{" "}
                    {issue.reports === 1 ? "reporte" : "reportes"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
