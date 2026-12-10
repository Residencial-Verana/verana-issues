"use client";

import { useState } from "react";

const LETTERS = ["A", "B", "C", "D"];
const SAMPLE = 8;
const group = (hex: string) =>
  hex
    .toUpperCase()
    .match(/.{1,4}/g)
    ?.join(" ") ?? "";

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
  const [computed, setComputed] = useState("");
  const [theirs, setTheirs] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const q = query.trim().toUpperCase().replace(/\s+/g, "");
  const found = q
    ? receipts.filter((r) => r.receipt.replace("-", "").includes(q.replace("-", "")))
    : receipts.slice(0, SAMPLE);
  const exact = q ? receipts.find((r) => r.receipt.replace("-", "") === q.replace("-", "")) : undefined;
  // What the house brings from outside the app: the certificate or the WhatsApp group. At least 16 characters to compare.
  const outside = theirs.toLowerCase().replace(/[^0-9a-f]/g, "");

  async function verify() {
    const text = receipts.map((r) => `${r.receipt}:${r.option_position}`).join(",");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    setComputed([...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  }

  async function copyFingerprint() {
    try {
      await navigator.clipboard.writeText(fingerprint.toUpperCase());
      setCopyNote("Huella copiada");
    } catch {
      setCopyNote("No se pudo copiar.");
    }
    setTimeout(() => setCopyNote(""), 3000);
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
          autoCapitalize="characters"
          maxLength={8}
          spellCheck={false}
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3 font-mono tracking-[0.08em] uppercase placeholder:font-sans placeholder:tracking-normal placeholder:normal-case"
        />
        <p
          role="status"
          className={
            exact ? "rounded-sm bg-lime-tint px-3 py-2 font-bold text-olive" : "text-[14px] leading-5 text-ink-muted"
          }
        >
          {exact
            ? `Su comprobante ${exact.receipt} está en la lista con la opción ${LETTERS[exact.option_position - 1]}. Su voto se contó.`
            : q
              ? found.length
                ? "Comprobantes que se parecen al suyo:"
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

      <section aria-labelledby="fingerprint" className="flex flex-col gap-3 border-t border-line pt-5">
        <h2 id="fingerprint" className="text-[20px] leading-[26px] font-bold">
          Huella del cierre
        </h2>
        <p className="font-mono font-bold tracking-[0.08em] [overflow-wrap:anywhere]">{group(fingerprint)}</p>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={copyFingerprint}
            className="min-h-11 rounded-md border border-line-strong bg-surface px-4 text-[15px] font-bold"
          >
            Copiar huella
          </button>
          <span role="status" className="text-[15px] font-bold text-olive">
            {copyNote}
          </span>
        </div>
        <p className="text-[14px] leading-5 text-ink-muted">
          Se calculó al cerrar con la lista de comprobantes, y es la misma del certificado que circuló ese día. Si
          alguien cambiara un solo voto después, dejaría de coincidir.
        </p>

        <div className="flex flex-col gap-2 rounded-md bg-sunken p-4">
          <h3 className="font-bold">Compruébelo usted</h3>
          <p className="text-[15px] leading-[22px]">
            Su teléfono recalcula la huella con la lista de esta página. Para que la prueba valga, compárela con una
            copia que no venga de la app: la del certificado o la del grupo de WhatsApp.
          </p>
          <label htmlFor="their-fingerprint" className="text-[15px] leading-5 font-bold">
            Huella que usted tiene (opcional)
          </label>
          <input
            id="their-fingerprint"
            value={theirs}
            onChange={(event) => setTheirs(event.target.value)}
            placeholder="Pegue aquí la del certificado"
            autoComplete="off"
            spellCheck={false}
            className="min-h-12 rounded-sm border border-line-strong bg-surface px-3 font-mono uppercase placeholder:font-sans placeholder:normal-case"
          />
          <button
            type="button"
            onClick={verify}
            className="min-h-12 self-start rounded-md border-2 border-terracotta bg-surface px-5 text-[15px] font-bold text-terracotta"
          >
            Recalcular la huella
          </button>
          <div role="status" className="flex flex-col gap-1">
            {computed ? (
              <>
                <p className="text-[15px] leading-[22px]">La lista de esta página da:</p>
                <p className="font-mono text-[15px] leading-[22px] font-bold [overflow-wrap:anywhere]">
                  {group(computed)}
                </p>
                <p className={computed === fingerprint ? "text-olive" : "font-bold text-danger"}>
                  {computed === fingerprint
                    ? "Es la misma huella publicada al cierre."
                    : "No es la huella publicada al cierre: la lista cambió. Tome una captura y avise a la junta y al grupo de WhatsApp."}
                </p>
                {outside.length >= 16 ? (
                  <p className={computed.startsWith(outside) ? "font-bold text-olive" : "font-bold text-danger"}>
                    {computed.startsWith(outside)
                      ? "Coincide con la huella que usted tiene: nada cambió desde el cierre."
                      : "No coincide con la huella que usted tiene. Revise que la copió completa; si es así, avise a la junta y al grupo de WhatsApp."}
                  </p>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </section>
    </>
  );
}
