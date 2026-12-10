import { requireBoard } from "@/lib/auth";

export default async function BoardLayout({ children }: LayoutProps<"/board">) {
  await requireBoard();
  return (
    <div className="flex flex-col gap-8">
      <p className="rounded-md bg-sky-tint px-4 py-2 text-[14px] leading-5 text-sky-ink">
        Vista de la junta: solo la junta ve qué casa hizo cada reporte.
      </p>
      {children}
    </div>
  );
}
