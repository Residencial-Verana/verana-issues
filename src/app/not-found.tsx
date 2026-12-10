import Link from "next/link";

export default function NotFound() {
  return (
    <main id="content" className="mx-auto flex max-w-[560px] flex-col gap-4 px-4 py-16">
      <p className="font-display text-[18px] leading-6 font-semibold tracking-[0.28em]">VERANA</p>
      <h1 className="font-display text-[28px] leading-[34px] font-semibold">Esta página no existe</h1>
      <p className="text-ink-muted">
        Puede que el enlace esté incompleto o que la votación o el problema ya no exista.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-12 items-center self-start rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface no-underline hover:bg-terracotta-strong hover:text-surface"
      >
        Volver al inicio
      </Link>
    </main>
  );
}
