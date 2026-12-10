"use client";

import Link from "next/link";

/** A page failed on the server: say so in Spanish and offer to try again. */
export default function PageError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <div className="flex max-w-[560px] flex-col gap-4 py-6">
      <h1 className="font-display text-[28px] leading-[34px] font-semibold">No se pudo cargar esta página</h1>
      <p className="text-ink-muted">Puede ser la conexión. Intente de nuevo; si sigue fallando, vuelva más tarde.</p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong"
        >
          Intentar de nuevo
        </button>
        <Link
          href="/"
          className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-5 text-[15px] font-bold text-ink no-underline hover:text-ink"
        >
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
