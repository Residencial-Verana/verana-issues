"use client";

import { useState } from "react";

const LETTERS = ["A", "B", "C", "D"];
const SAMPLE = 8;

/**
 * Find a receipt in the published list, and recompute the closing fingerprint
 * here in the browser: sha256 of "RECEIPT:option,…" in the order published.
 */
export function ReceiptLookup({
  receipts,
  fingerprint,
}: {
  receipts: { receipt: string; option_position: number }[];
  fingerprint: string;
}) {
  const [query, setQuery] = useState("");
  const [check, setCheck] = useState<"" | "match" | "mismatch">("");
  const q = query.trim().toUpperCase().replace(/\s+/g, "");
  const found = q ? receipts.filter((r) => r.receipt.replace("-", "").includes(q.replace("-", ""))) : receipts.slice(0, SAMPLE);

  async function verify() {
    const text = receipts.map((r) => `${r.receipt}:${r.option_position}`).join(",");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    setCheck(hex === fingerprint ? "match" : "mismatch");
  }

  return (
    <>
      <section aria-labelledby="verify" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
        <h2 id="verify" className="text-[20px] leading-[26px] font-bold">
          Verifique su voto
        </h2>
        <label htmlFor="receipt-code" className="text-[15px] leading-5 font-bold">
          Su comprobante
        </label>
        <input
          id="receipt-code"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Ej. K7-M2QX"
          autoComplete="off"
          spellCheck={false}
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3 font-mono tracking-[0.08em] uppercase"
        />
        <p aria-live="polite" className="text-[14px] leading-5 text-ink-muted">
          {q
            ? found.length
              ? "Coincidencias con su comprobante:"
              : "No aparece en la lista. Revise que esté bien escrito."
            : receipts.length > SAMPLE
              ? `Los primeros ${SAMPLE} de ${receipts.length}, en orden de comprobante.`
              : `Los ${receipts.length} comprobantes, en orden de comprobante.`}
        </p>
        <ul className="flex flex-col">
          {found.slice(0, 20).map((r) => (
            <li
              key={r.receipt}
              className="flex justify-between gap-3 border-b border-line py-2 font-mono text-[15px] leading-5"
            >
              <span className="tracking-[0.08em]">{r.receipt}</span>
              <span>Opción {LETTERS[r.option_position - 1]}</span>
            </li>
          ))}
        </ul>
        {receipts.length > SAMPLE ? (
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-[15px] font-bold text-terracotta">
              Ver los {receipts.length} comprobantes
            </summary>
            <ul className="grid grid-cols-2 gap-x-6 font-mono text-[15px] leading-7">
              {receipts.map((r) => (
                <li key={r.receipt} className="flex justify-between gap-2">
                  <span className="tracking-[0.08em]">{r.receipt}</span>
                  <span>{LETTERS[r.option_position - 1]}</span>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </section>

      <section aria-labelledby="fingerprint" className="flex flex-col gap-2 border-t border-line pt-5">
        <h2 id="fingerprint" className="text-[20px] leading-[26px] font-bold">
          Huella del cierre
        </h2>
        <p className="font-mono font-bold tracking-[0.08em] [overflow-wrap:anywhere]">
          {fingerprint.toUpperCase().match(/.{1,4}/g)?.join(" ")}
        </p>
        <p className="text-[14px] leading-5 text-ink-muted">
          Se calculó al cerrar con la lista de comprobantes. Si alguien cambiara un solo voto, la huella dejaría de coincidir.
        </p>
        <button
          type="button"
          onClick={verify}
          className="min-h-12 self-start rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
        >
          Comprobar la huella aquí
        </button>
        <p aria-live="polite" className={check === "mismatch" ? "font-bold text-danger" : "text-olive"}>
          {check === "match"
            ? "Coincide: la lista publicada es la misma que se contó al cerrar."
            : check === "mismatch"
              ? "No coincide. Avise a la comisión verificadora."
              : ""}
        </p>
      </section>
    </>
  );
}
