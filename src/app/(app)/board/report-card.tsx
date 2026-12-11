import type { ReactNode } from "react";
import { HouseTag } from "@/components/house-tag";
import { IMPACT_LABELS, joinedCode, type Impact } from "@/lib/board";
import { formatDay } from "@/lib/dates";
import type { ReportPhoto } from "@/lib/photos";

export type BoardReport = {
  id: string;
  body: string;
  proposed_solution: string | null;
  impact: Impact;
  redacted: boolean;
  created_at: string;
  photos: ReportPhoto[];
  houses: unknown;
};

export const REPORT_COLUMNS = "id, body, proposed_solution, impact, redacted, created_at, photos, houses(code)";

/** One report as the junta sees it: with the house that filed it. `photoUrls` comes from signReportPhotos(). */
export function ReportCard({
  report,
  photoUrls,
  children,
}: {
  report: BoardReport;
  photoUrls: Map<string, string>;
  children?: ReactNode;
}) {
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
      {report.photos.length > 0 ? (
        <ul aria-label="Fotos del reporte" className="flex flex-wrap gap-2">
          {report.photos.map((photo, index) => {
            const url = photoUrls.get(photo.path);
            return url ? (
              <li key={photo.path}>
                <a href={url} target="_blank" rel="noreferrer" className="block rounded-sm">
                  {/* eslint-disable-next-line @next/next/no-img-element -- signed Storage link, already sized */}
                  <img
                    src={url}
                    alt={`Foto ${index + 1} de ${report.photos.length}`}
                    width={photo.width}
                    height={photo.height}
                    loading="lazy"
                    decoding="async"
                    className="h-28 w-auto max-w-full rounded-sm border border-line bg-sunken object-cover"
                  />
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
              </li>
            ) : (
              <li key={photo.path} className="text-[14px] leading-5 text-ink-muted">
                Foto {index + 1} no disponible
              </li>
            );
          })}
        </ul>
      ) : null}
      {report.redacted ? (
        <p className="text-[14px] leading-5 text-sky-ink">
          La IA quitó nombres o menciones a casas antes de guardarlo.
        </p>
      ) : null}
      {children}
    </article>
  );
}
