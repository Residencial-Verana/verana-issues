"use client";

import { useState } from "react";
import { verifyChain, type ChainCheck, type ChainRow } from "@/lib/audit";
import { createClient } from "@/lib/supabase/browser";

const group = (hash: string) =>
  hash
    .toUpperCase()
    .match(/.{1,4}/g)
    ?.join(" ");

/** Downloads the whole log and recomputes its chain of hashes here, in the browser. */
export function ChainCheckButton() {
  const [state, setState] = useState<"idle" | "working" | "error" | ChainCheck>("idle");

  async function check() {
    setState("working");
    const { data, error } = await createClient().rpc("audit_chain");
    if (error) return setState("error");
    setState(await verifyChain((data ?? []) as ChainRow[]));
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        onClick={check}
        disabled={state === "working"}
        className="min-h-12 self-start rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold disabled:text-ink-muted"
      >
        {state === "working" ? "Comprobando…" : "Comprobar todo el registro"}
      </button>
      <div role="status" className="flex flex-col gap-2">
        {state === "error" ? (
          <p className="text-danger">No se pudo descargar el registro. Intente de nuevo.</p>
        ) : typeof state === "object" && state.ok ? (
          <>
            <p className="text-olive">
              Coincide: las {state.count} entradas están completas y en orden. Ninguna se cambió ni se borró.
            </p>
            <p className="text-[14px] leading-5 text-ink-muted">Sello más reciente (anote estos 8 caracteres):</p>
            <p className="font-mono text-[24px] leading-8 font-bold tracking-[0.08em]">
              {group(state.last.slice(0, 8))}
            </p>
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-bold text-terracotta">
                Ver el sello completo
              </summary>
              <p className="font-mono text-[15px] leading-6 [overflow-wrap:anywhere]">{group(state.last)}</p>
            </details>
          </>
        ) : typeof state === "object" ? (
          <p className="font-bold text-danger">
            No coincide en la entrada #{state.id}:{" "}
            {state.reason === "hash" ? "su contenido cambió" : "falta una entrada antes"}. Tome una captura de esta
            pantalla y avise a la junta y a administración.
          </p>
        ) : null}
      </div>
    </div>
  );
}
