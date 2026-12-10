import type { ReactNode } from "react";
import { HouseTag } from "@/components/house-tag";
import { IMPACT_LABELS, joinedCode, type Impact } from "@/lib/board";
import { formatDay } from "@/lib/dates";

export type BoardReport = {
  id: string;
  body: string;
  proposed_solution: string | null;
  impact: Impact;
  redacted: boolean;
  created_at: string;
  houses: unknown;
};

export const REPORT_COLUMNS = "id, body, proposed_solution, impact, redacted, created_at, houses(code)";

/** One report as the junta sees it: with the house that filed it. */
export function ReportCard({ report, children }: { report: BoardReport; children?: ReactNode }) {
  return (
    <article className="flex flex-col gap-2 rounded-md border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <HouseTag code={joinedCode(report.houses)} />
        <span className="text-[14px] leading-5 text-ink-muted">
          {formatDay(report.created_at)} · {IMPACT_LABELS[report.impact]}
        </span>
      </div>
      <p className="whitespace-pre-line">{report.body}</p>
      {report.proposed_solution ? (
        <p className="text-ink-muted">
          <strong className="text-ink">Propone:</strong> {report.proposed_solution}
        </p>
      ) : null}
      {report.redacted ? (
        <p className="text-[14px] leading-5 text-sky-ink">La IA quitó nombres o menciones a casas antes de guardarlo.</p>
      ) : null}
      {children}
    </article>
  );
}
