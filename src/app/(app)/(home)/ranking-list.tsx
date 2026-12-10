"use client";

import Link from "next/link";
import { useState } from "react";
import { LiveRefresh } from "@/components/live-refresh";
import { StatusChip, type IssueStatus } from "@/components/status-chip";

export type RankedIssue = {
  id: string;
  title: string;
  summary: string;
  status: IssueStatus;
  in_tension: boolean;
  houses: number;
  urgent: number;
  pct: number;
};

/** The ranking, refreshed when any house reports or joins a problem. */
export function RankingList({ issues, isBoard }: { issues: RankedIssue[]; isBoard: boolean }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});

  return (
    <ol className="flex flex-col gap-3">
      <LiveRefresh topic="ranking" />
      {issues.map((issue, index) => {
        const expanded = Boolean(open[issue.id]);
        return (
          <li
            key={issue.id}
            className={`flex gap-3 rounded-md border border-line bg-surface p-4 ${
              isBoard
                ? "relative hover:border-line-strong has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-(--focus)"
                : ""
            }`}
          >
            <span className="w-6 flex-none font-mono text-[22px] leading-7 font-bold text-ink-muted">{index + 1}</span>
            <div className="flex min-w-0 flex-auto flex-col gap-2">
              <h3 className="text-[20px] leading-[26px] font-bold">
                {isBoard ? (
                  // The link covers the whole card (after:inset-0); the card shows the focus ring instead.
                  <Link
                    href={`/board/issues/${issue.id}`}
                    className="text-ink no-underline outline-none after:absolute after:inset-0 after:rounded-md hover:text-ink"
                  >
                    {issue.title}
                  </Link>
                ) : (
                  issue.title
                )}
              </h3>
              {issue.summary ? (
                <p id={`summary-${issue.id}`} className={`text-ink-muted ${expanded ? "" : "max-sm:hidden"}`}>
                  {issue.summary}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <StatusChip status={issue.status} />
                {issue.in_tension ? (
                  <span className="text-[14px] leading-5 text-sky-ink">Hay posturas opuestas</span>
                ) : null}
                {issue.urgent > 0 ? (
                  <span className="text-[14px] leading-5 font-bold text-danger">
                    {issue.urgent} {issue.urgent === 1 ? "casa dice" : "casas dicen"} que es urgente
                  </span>
                ) : null}
                {issue.summary ? (
                  <button
                    type="button"
                    onClick={() => setOpen((state) => ({ ...state, [issue.id]: !expanded }))}
                    aria-expanded={expanded}
                    aria-controls={`summary-${issue.id}`}
                    className="relative z-10 min-h-11 text-[15px] font-bold text-terracotta sm:hidden"
                  >
                    {expanded ? "Ocultar detalle" : "Ver detalle"}
                  </button>
                ) : null}
                <span className="ml-auto text-[15px] leading-5 font-bold whitespace-nowrap tabular-nums">
                  {issue.houses} casas · {issue.pct}&nbsp;%
                </span>
              </div>
              <div aria-hidden="true" className="h-1.5 rounded-full bg-sunken">
                <div className="h-1.5 rounded-full bg-olive" style={{ width: `${issue.pct}%` }} />
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
