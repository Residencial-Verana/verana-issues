import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { requireViewer } from "@/lib/auth";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await requireViewer();
  return (
    <>
      <a className="skip-link" href="#content">
        Saltar al contenido
      </a>
      <AppHeader viewer={viewer} />
      <main id="content" className="mx-auto max-w-[1120px] px-[clamp(16px,4vw,24px)] pt-8 pb-16">
        {children}
      </main>
      <footer className="border-t border-line print:hidden">
        <div className="mx-auto flex max-w-[1120px] flex-wrap gap-x-6 gap-y-2 px-[clamp(16px,4vw,24px)] py-5 text-[14px] leading-5 text-ink-muted">
          <span>Residencial Verana · 82 casas</span>
          <Link href="/log" className="-my-3 inline-flex min-h-11 items-center font-bold">
            Registro público
          </Link>
          <a
            href="https://github.com/Residencial-Verana/verana-issues"
            className="-my-3 inline-flex min-h-11 items-center font-bold"
          >
            Código abierto
          </a>
          <span>
            Versión <span className="font-mono">{(process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 7)}</span>
          </span>
        </div>
      </footer>
    </>
  );
}
