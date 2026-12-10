import { getDigest } from "@/lib/digest-store";

/** "Qué dicen las casas" and "Soluciones que proponen". Streams in: the AI can take a few seconds. */
export async function IssueDigest({ issue }: { issue: { id: string; title: string; summary: string } }) {
  const digest = await getDigest(issue);
  return (
    <>
      <section aria-labelledby="summary" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 id="summary" className="text-[20px] leading-[26px] font-bold">
            Qué dicen las casas
          </h2>
          <span className="text-[14px] leading-5 text-ink-muted">
            {digest ? "Resumen con IA · revíselo con los reportes" : "Resumen del problema"}
          </span>
        </div>
        {digest?.points.length ? (
          <ul className="flex list-disc flex-col gap-2 pl-[22px]">
            {digest.points.map((point) => (
              <li key={point.text}>
                {point.text}{" "}
                <span className="text-ink-muted">
                  ({point.reports} {point.reports === 1 ? "reporte" : "reportes"})
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p>{issue.summary || "Todavía no hay resumen."}</p>
        )}
      </section>

      <section aria-labelledby="solutions" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
        <h2 id="solutions" className="text-[20px] leading-[26px] font-bold">
          Soluciones que proponen
        </h2>
        {digest?.solutions.length ? (
          <ul className="flex flex-col gap-3">
            {digest.solutions.map((solution) => (
              <li key={solution.text} className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-3">
                  <span className="font-bold">{solution.text}</span>
                  <span className="flex-none font-mono text-[15px]">
                    {solution.houses} {solution.houses === 1 ? "casa" : "casas"}
                  </span>
                </div>
                <div aria-hidden="true" className="h-1.5 rounded-full bg-sunken">
                  <div
                    className="h-1.5 rounded-full bg-olive"
                    style={{ width: `${Math.round((solution.houses / digest.solutions[0].houses) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">
            {digest ? "Ninguna casa propuso una solución todavía." : "Las propuestas están en cada reporte, abajo."}
          </p>
        )}
      </section>
    </>
  );
}
