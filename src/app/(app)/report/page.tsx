import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { ReportForm } from "./report-form";

export const metadata: Metadata = { title: "Reportar" };

export default async function ReportPage() {
  const viewer = await requireViewer();

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div>
          <h1 className="font-display text-[36px] leading-[42px] font-semibold text-balance">Reportar un problema</h1>
          <p className="mt-2 text-ink-muted">
            Describa lo que pasa, no a quien lo causa. La junta verá que el reporte es de su casa; las demás casas solo
            verán el problema.
          </p>
        </div>
        {viewer.house ? (
          <ReportForm houseCode={viewer.house.code} />
        ) : (
          <p className="rounded-sm bg-sky-tint px-4 py-3 text-sky-ink">
            Solo las casas pueden reportar. Entre con el código de una casa.
          </p>
        )}
      </div>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <section className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
          <h2 className="text-[20px] leading-[26px] font-bold">Un buen reporte</h2>
          <ul className="flex list-disc flex-col gap-2 pl-[22px]">
            <li>Un problema por reporte.</li>
            <li>Qué pasa, dónde y desde cuándo.</li>
            <li>Sin nombres ni números de otras casas: si los escribe, la plataforma los quita antes de guardarlo.</li>
          </ul>
        </section>
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 className="text-[20px] leading-[26px] font-bold">Qué pasa después</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-[22px]">
            <li>Su reporte se agrupa con otros iguales.</li>
            <li>Si lo comparten 2 casas o más, aparece en el ranking.</li>
            <li>La junta lo estudia y, si lo elige, prepara opciones para votar.</li>
          </ol>
        </section>
      </aside>
    </div>
  );
}
