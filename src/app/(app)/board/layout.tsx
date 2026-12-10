import { requireBoard } from "@/lib/auth";

export default async function BoardLayout({ children }: LayoutProps<"/board">) {
  await requireBoard();
  return (
    <div className="flex flex-col gap-8">
      <p className="rounded-md bg-sky-tint px-4 py-3 text-[15px] leading-[22px] text-sky-ink">
        Vista de la junta: aquí se ve qué casa hizo cada reporte. Esta información no se comparte fuera de la junta.
      </p>
      {children}
    </div>
  );
}
