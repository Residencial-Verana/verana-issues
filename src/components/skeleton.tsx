"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/**
 * The part of a page still loading. Hidden from screen readers and not interactive; one status line
 * says "Cargando…" instead. Styles live in globals.css under .skeleton[aria-busy="true"].
 */
export function Skeleton({ children, className }: { children: ReactNode; className?: string }) {
  // Live regions only announce changes: the line exists empty first, then gets its text.
  const [status, setStatus] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setStatus("Cargando…"), 100);
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      <p role="status" className="sr-only">
        {status}
      </p>
      <div className={`skeleton ${className ?? ""}`} aria-busy="true" aria-hidden="true" inert>
        {children}
      </div>
    </>
  );
}

/** One line of text. Give it the real text's size classes so the bar sits where the glyphs would. */
export function Line({ w = "100%", className = "" }: { w?: string; className?: string }) {
  return <span className={`sk-line ${className}`} style={{ "--w": w } as CSSProperties} />;
}

/** A button, input or chip: give it the real control's size and radius. */
export function Block({ className = "" }: { className?: string }) {
  return <span className={`sk-block ${className}`} />;
}
