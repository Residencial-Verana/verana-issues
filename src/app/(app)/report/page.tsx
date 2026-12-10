import type { Metadata } from "next";
import { requireViewer } from "@/lib/auth";
import { ReportForm } from "./report-form";
import { ReportAside, ReportIntro } from "../intros";

export const metadata: Metadata = { title: "Reportar" };

export default async function ReportPage() {
  const viewer = await requireViewer();

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <ReportIntro />
        {viewer.house ? (
          <ReportForm houseCode={viewer.house.code} />
        ) : (
          <p className="rounded-sm bg-sky-tint px-4 py-3 text-sky-ink">
            Solo las casas pueden reportar. Entre con el código de una casa.
          </p>
        )}
      </div>

      <ReportAside />
    </div>
  );
}
