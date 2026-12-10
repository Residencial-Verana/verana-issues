import type { IssueStatus } from "@/components/status-chip";
import { describeEvent } from "./audit";

export const IMPACT_LABELS = {
  bother: "Me incomoda",
  home: "Afecta a mi casa",
  urgent: "Es urgente o peligroso",
} as const;

export type Impact = keyof typeof IMPACT_LABELS;

/** Statuses whose reports the junta can still regroup (no poll yet). */
export const REGROUPABLE: IssueStatus[] = ["reported", "ranked", "selected"];

/** An issue with 2+ houses is in the ranking even though its stored status is still "reported". */
export const shownStatus = (status: IssueStatus, houses: number): IssueStatus =>
  status === "reported" && houses >= 2 ? "ranked" : status;

/** PostgREST returns a to-one join as an object or a one-item array. */
export function joinedCode(houses: unknown): string {
  const row = Array.isArray(houses) ? houses[0] : houses;
  return (row as { code?: string } | null)?.code ?? "?";
}

export const STATUS_WORDS: Record<string, string> = {
  reported: "reportado",
  ranked: "en ranking",
  selected: "seleccionado",
  in_comments: "en comentarios",
  in_vote: "en votación",
  decided: "decidido",
  in_progress: "en ejecución",
  resolved: "resuelto",
  confirmed: "confirmado",
};

/** One audit log row about an issue, in words, from that issue's point of view. */
export function describeLogEntry(entry: { action: string; details: Record<string, unknown> }, issueId: string): string {
  const d = entry.details;
  const reports = Number(d.reports ?? 0);
  const reportWord = reports === 1 ? "1 reporte" : `${reports} reportes`;
  switch (entry.action) {
    case "issue.created":
      return "Se creó este problema.";
    case "issue.status_changed":
      return `Pasó a «${STATUS_WORDS[String(d.to)] ?? d.to}» (antes: «${STATUS_WORDS[String(d.from)] ?? d.from}»).`;
    case "issue.renamed":
      return `Cambió el título. Antes: «${d.from}».`;
    case "issue.merged":
      return d.issue_id === issueId
        ? `Se unió «${d.from}» con este problema (${reportWord}).`
        : `Se unió con «${d.issue}».`;
    case "reports.moved":
      return d.issue_id === issueId
        ? `${reports === 1 ? "Llegó" : "Llegaron"} ${reportWord} de otro grupo.`
        : `${reports === 1 ? "Salió" : "Salieron"} ${reportWord} hacia «${d.issue}».`;
    case "poll.edited":
      return `Se ajustaron las opciones durante los comentarios: ${(d.options as string[] | undefined)?.join(" · ") ?? ""}.`;
    case "poll.closed":
      return `Cerró la votación. Huella: ${String(d.fingerprint ?? "")
        .slice(0, 16)
        .toUpperCase()}…`;
    default:
      // Poll and other events read the same as in the public log.
      return describeEvent(entry.action, d);
  }
}
