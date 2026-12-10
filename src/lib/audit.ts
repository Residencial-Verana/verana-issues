import { STATUS_WORDS } from "./board";

/** One audit_log row with the exact text forms that were hashed (from audit_chain()). */
export type ChainRow = {
  id: number;
  at: string;
  actor: string;
  action: string;
  details: string;
  prev_hash: string;
  hash: string;
};

export type ChainCheck = { ok: true; count: number; last: string } | { ok: false; id: number; reason: "hash" | "link" };

const GENESIS = "0".repeat(64);

/** The row's hash as the database made it: sha256("prev_hash|at|actor|action|details"). */
export async function rowHash(row: Omit<ChainRow, "id" | "hash">): Promise<string> {
  const text = [row.prev_hash, row.at, row.actor, row.action, row.details].join("|");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Recompute every hash and check each row points at the one before it. */
export async function verifyChain(rows: ChainRow[]): Promise<ChainCheck> {
  let previous = GENESIS;
  for (const row of rows) {
    if (row.prev_hash !== previous) return { ok: false, id: row.id, reason: "link" };
    if ((await rowHash(row)) !== row.hash) return { ok: false, id: row.id, reason: "hash" };
    previous = row.hash;
  }
  return { ok: true, count: rows.length, last: previous };
}

const POLL_WORDS: Record<string, string> = {
  draft: "borrador",
  comments: "comentarios",
  open: "votación",
  closed: "cerrada",
};

const quote = (value: unknown) => `«${String(value ?? "")}»`;
const reportWord = (n: number) => (n === 1 ? "1 reporte" : `${n} reportes`);

/** One audit log row in words, for the public log. */
export function describeEvent(action: string, d: Record<string, unknown>): string {
  switch (action) {
    case "issue.created":
      return `Nuevo problema: ${quote(d.issue)}.`;
    case "issue.status_changed":
      return `${quote(d.issue)} pasó a «${STATUS_WORDS[String(d.to)] ?? d.to}» (antes: «${STATUS_WORDS[String(d.from)] ?? d.from}»).`;
    case "issue.renamed":
      return `${quote(d.from)} ahora se llama ${quote(d.issue)}.`;
    case "issue.merged":
      return `Se unió ${quote(d.from)} con ${quote(d.issue)} (${reportWord(Number(d.reports ?? 0))}).`;
    case "reports.moved": {
      const n = Number(d.reports ?? 0);
      return `${reportWord(n)} ${n === 1 ? "pasó" : "pasaron"} a ${quote(d.issue)}.`;
    }
    case "poll.status_changed":
      if (d.to === "comments") return `Se publicó para comentarios: ${quote(d.poll)}.`;
      if (d.to === "open") return `Abrió la votación: ${quote(d.poll)}. Las opciones y reglas quedaron fijas.`;
      if (d.to === "closed") return `Cerró la votación: ${quote(d.poll)}.`;
      return `La votación ${quote(d.poll)} pasó a «${POLL_WORDS[String(d.to)] ?? d.to}» (antes: «${POLL_WORDS[String(d.from)] ?? d.from}»).`;
    case "poll.edited":
      return `Se ajustaron las opciones de ${quote(d.question)}: ${((d.options as string[] | undefined) ?? []).join(" · ")}.`;
    case "poll.key_created":
      return "Se creó la llave que firma las papeletas de esta votación. Es la misma para todas las casas.";
    case "poll.closed":
      return "Se publicó la huella del cierre con todos los comprobantes.";
    case "house.code_issued":
      return `Se entregó un código de acceso a la Casa ${d.house}. Cualquier código anterior dejó de servir.`;
    case "house.voter_changed":
      return `En la Casa ${d.house} ahora vota la persona ${d.voter === "tenant" ? "inquilina" : "propietaria"}.`;
    case "board.member_added":
      return `La Casa ${d.house} ahora es de la junta: puede ver qué casa hizo cada reporte y preparar votaciones.`;
    case "board.member_removed":
      return `La Casa ${d.house} dejó la junta.`;
    case "house.active_changed":
      return d.active ? `La Casa ${d.house} vuelve a votar.` : `La Casa ${d.house} deja de votar.`;
    default:
      return action;
  }
}
