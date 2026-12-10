import { ALL_HOUSE_CODES } from "@/lib/houses";

/** "31 de 82 casas votaron (38 %)" with a bar and the quorum marked on it. */
export function TurnoutBar({ voted, total, quorum }: { voted: number; total: number; quorum: number }) {
  const pct = total ? (voted / total) * 100 : 0;
  const mark = total ? (quorum / total) * 100 : 0;
  return (
    <div className="flex flex-col gap-2">
      <p>
        <strong className="tabular-nums">
          {voted} de {total}
        </strong>{" "}
        casas votaron ({Math.round(pct)}&nbsp;%)
      </p>
      <div className="relative h-2.5 rounded-full bg-sunken">
        <div className="h-2.5 rounded-full bg-olive" style={{ width: `${pct}%` }} />
        <div aria-hidden="true" className="absolute -top-1 h-[18px] w-0.5 bg-ink" style={{ left: `${mark}%` }} />
      </div>
      <div className="relative h-5 text-[14px] leading-5 text-ink-muted">
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${mark}%` }}>
          Quórum: {quorum}
        </span>
      </div>
    </div>
  );
}

/** One square per house, A-1 to G-2: who voted is public, what they voted never is. */
export function ParticipationGrid({ voted, mine }: { voted: Set<string>; mine?: string }) {
  return (
    <div
      role="img"
      aria-label={`${voted.size} de ${ALL_HOUSE_CODES.length} casas ya votaron`}
      className="grid grid-cols-[repeat(17,12px)] gap-[3px]"
    >
      {ALL_HOUSE_CODES.map((code) => (
        <span
          key={code}
          title={`Casa ${code}: ${voted.has(code) ? "ya votó" : "no ha votado"}`}
          className={`size-3 rounded-[3px] ${voted.has(code) ? "bg-olive" : "bg-sunken shadow-[inset_0_0_0_1px_var(--line-strong)]"} ${
            code === mine ? "outline-2 outline-offset-1 outline-terracotta" : ""
          }`}
        />
      ))}
    </div>
  );
}
