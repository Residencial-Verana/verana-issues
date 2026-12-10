"use client";

import { useState } from "react";
import { verifyChain, type ChainCheck, type ChainRow } from "@/lib/audit";
import { createClient } from "@/lib/supabase/browser";

const group = (hash: string) => hash.toUpperCase().match(/.{1,4}/g)?.join(" ");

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
            <p className="text-[14px] leading-5 text-ink-muted">Huella más reciente:</p>
            <p className="font-mono font-bold tracking-[0.08em] [overflow-wrap:anywhere]">{group(state.last)}</p>
          </>
        ) : typeof state === "object" ? (
          <p className="font-bold text-danger">
            No coincide en la entrada #{state.id}: {state.reason === "hash" ? "su contenido cambió" : "falta una entrada antes"}.
            Avise a la comisión verificadora.
          </p>
        ) : null}
      </div>
    </div>
  );
}
