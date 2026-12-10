"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** prefetch: fetch the whole page ahead of time. Only for pages with no data of their own (Reportar). */
export type NavItem = { href: string; label: string; prefetch?: boolean };

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Principal" className="flex flex-wrap">
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={item.prefetch ? true : undefined}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-12 items-center px-2 text-[15px] font-bold no-underline ${
              active ? "text-ink shadow-[inset_0_-3px_0_var(--terracotta)]" : "text-ink-muted hover:text-ink"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
