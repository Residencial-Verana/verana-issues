import Link from "next/link";
import type { Viewer } from "@/lib/auth";
import { HouseTag } from "./house-tag";
import { NavLinks, type NavItem } from "./nav-links";

export function AppHeader({ viewer }: { viewer: Viewer }) {
  const items: NavItem[] = viewer.house
    ? [
        { href: "/", label: "Inicio" },
        { href: "/report", label: "Reportar", prefetch: true },
        { href: "/polls", label: "Votaciones" },
        ...(viewer.isBoard ? [{ href: "/board", label: "Junta" }] : []),
      ]
    : [];
  if (viewer.isStaff) items.push({ href: "/roster", label: "Padrón" });

  return (
    <header className="border-b-4 border-orange bg-paper print:hidden">
      <div className="mx-auto flex max-w-[1120px] flex-wrap items-center gap-x-6 gap-y-2 px-[clamp(16px,4vw,24px)] py-3">
        <div className="flex flex-auto items-center gap-3">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center font-display text-[18px] leading-6 font-semibold tracking-[0.28em] text-ink no-underline hover:text-ink"
          >
            VERANA
          </Link>
          {viewer.house ? (
            <HouseTag code={viewer.house.code} />
          ) : (
            <span className="text-[14px] text-ink-muted">Administración</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <NavLinks items={items} />
          <form action="/sign-out" method="post" className="ml-1 border-l border-line pl-3">
            <button type="submit" className="min-h-12 px-2 text-[14px] font-bold text-ink-muted hover:text-ink">
              Salir
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
