"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { VoteResult } from "@/app/api/polls/[id]/vote/route";
import { generateReceipt } from "@/lib/codes";

type Option = { id: string; letter: string; title: string; detail: string };

const ERRORS: Record<string, string> = {
  voted: "Su casa ya votó en esta votación. Cada casa vota una sola vez.",
  closed: "La votación ya no está abierta. Recargue la página para ver su estado.",
  invalid: "No se pudo emitir el voto. Recargue la página e intente de nuevo.",
  failed: "No se pudo emitir el voto. Intente de nuevo en un momento.",
};

/**
 * Choose, confirm, vote, and see the receipt. The receipt is made here, in the
 * browser, and shown only once: it never goes into a URL or into storage.
 */
export function VoteForm({
  pollId,
  question,
  options,
  alreadyVoted,
  title,
  closesLabel,
  quorum,
  houseCode,
}: {
  pollId: string;
  question: string;
  options: Option[];
  alreadyVoted: boolean;
  title: string;
  closesLabel: string;
  quorum: number;
  houseCode: string;
}) {
  const [choice, setChoice] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dialog = useRef<HTMLDialogElement>(null);
  const review = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const picked = options.find((o) => o.id === choice);

  useEffect(() => {
    if (receipt) done.current?.focus();
  }, [receipt]);

  async function cast() {
    setSending(true);
    setError("");
    try {
      // A receipt already taken by another ballot is rare; a new one fixes it.
      for (let attempt = 0; attempt < 3; attempt++) {
        const code = generateReceipt();
        const response = await fetch(`/api/polls/${pollId}/vote`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ optionId: choice, receipt: code }),
        });
        const result = (await response.json().catch(() => ({ error: "failed" }))) as VoteResult;
        if ("ok" in result) {
          dialog.current?.close();
          setReceipt(code);
          return;
        }
        if (result.error !== "receipt_taken") {
          dialog.current?.close();
          setError(ERRORS[result.error] ?? ERRORS.failed);
          return;
        }
      }
      dialog.current?.close();
      setError(ERRORS.failed);
    } catch {
      dialog.current?.close();
      setError("Sin conexión. Su voto no se emitió: intente de nuevo.");
    } finally {
      setSending(false);
    }
  }

  async function copy() {
    let note = "Copiado";
    try {
      await navigator.clipboard.writeText(receipt);
    } catch {
      note = "No se pudo copiar. Anótelo a mano.";
    }
    // Empty first, so copying twice is announced twice; then clear it so no stale "Copiado" stays.
    clearTimeout(copyTimer.current);
    setCopyNote("");
    requestAnimationFrame(() => setCopyNote(note));
    copyTimer.current = setTimeout(() => setCopyNote(""), 3000);
  }

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  if (receipt) {
    const share = `Ya votó la Casa ${houseCode} en Verana sobre «${title}». La votación cierra el ${closesLabel}.`;
    return (
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-1 rounded-md bg-lime-tint p-5 text-olive">
          <h2 ref={done} tabIndex={-1} className="font-display text-[26px] leading-8 font-semibold">
            Su voto quedó registrado
          </h2>
          <p>
            {title}. La Casa {houseCode} ya aparece en la lista de casas que votaron.
          </p>
        </section>

        <section aria-labelledby="receipt" className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5">
          <h2 id="receipt" className="text-[20px] leading-[26px] font-bold">
            Su comprobante
          </h2>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-sunken p-4">
            <span className="font-mono text-[28px] leading-[34px] font-bold tracking-[0.08em]">{receipt}</span>
            <span className="flex flex-wrap items-center gap-3">
              {/* The status sits outside the button: a live region inside a button is not reliably read. */}
              <span role="status" className="text-[15px] font-bold text-olive">
                {copyNote}
              </span>
              <button
                type="button"
                onClick={copy}
                className="min-h-12 rounded-md border-2 border-terracotta bg-surface px-5 text-[15px] font-bold text-terracotta"
              >
                Copiar
              </button>
            </span>
          </div>
          <p>
            Guárdelo para verificar su voto al cierre: ese día se publica la lista de todos los comprobantes con la opción de
            cada uno. <strong>Solo se muestra esta vez.</strong>
          </p>
          <p className="text-[14px] leading-5 text-ink-muted">El comprobante no dice de qué casa es. Solo usted sabe que es suyo.</p>
        </section>

        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 className="text-[20px] leading-[26px] font-bold">Qué sigue</h2>
          <ol className="flex list-decimal flex-col gap-2 pl-[22px]">
            <li>
              La votación cierra el {closesLabel}, o antes si una opción llega a {quorum} votos.
            </li>
            <li>Al cierre se publican los resultados y la lista de comprobantes.</li>
            <li>Cualquiera puede recalcular la huella del cierre con esa lista y comprobar que nada cambió.</li>
          </ol>
        </section>

        <p className="rounded-md bg-sky-tint px-5 py-4 text-sky-ink">
          Nadie puede ver qué eligió su casa: ni la junta, ni administración, ni quien hizo la plataforma. El voto y la casa se
          guardan por separado.
        </p>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface no-underline hover:bg-terracotta-strong hover:text-surface"
          >
            Volver al inicio
          </Link>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(share)}`}
            className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-5 text-[15px] font-bold text-ink no-underline hover:text-ink"
          >
            Avisar en WhatsApp que ya votó
          </a>
        </div>
      </div>
    );
  }

  if (alreadyVoted) {
    return (
      <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
        <h2 className="text-[20px] leading-[26px] font-bold">Su casa ya votó</h2>
        <p>
          El comprobante se mostró al votar. Si lo guardó, podrá buscarlo en la lista que se publica al cierre: el{" "}
          {closesLabel}, o antes si una opción llega a la mayoría
        </p>
      </section>
    );
  }

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!choice) return;
          dialog.current?.showModal();
          // React's autoFocus does not write the HTML attribute, so start on the safe action by hand.
          review.current?.focus();
        }}
        className="flex flex-col gap-4 rounded-md border border-line bg-surface p-5"
      >
        <fieldset className="flex min-w-0 flex-col gap-3">
          <legend className="mb-1 text-[20px] leading-[26px] font-bold">{question}</legend>
          {options.map((option) => (
            <label
              key={option.id}
              className={`flex min-h-12 cursor-pointer items-start gap-3.5 rounded-md px-4 py-3.5 ${
                choice === option.id ? "border-2 border-terracotta bg-orange-tint" : "border border-line-strong bg-surface"
              }`}
            >
              <input
                type="radio"
                name="option"
                value={option.id}
                checked={choice === option.id}
                onChange={() => setChoice(option.id)}
                className="mt-0.5 size-[22px] flex-none accent-terracotta"
              />
              <span className="flex-none font-mono font-bold">{option.letter}</span>
              <span className="flex min-w-0 flex-col">
                <span className="font-bold">{option.title}</span>
                {option.detail ? <span className="text-[15px] leading-[22px] text-ink-muted">{option.detail}</span> : null}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-[14px] leading-5 text-ink-muted">
          Las opciones aparecen en el orden en que se publicaron, igual para todas las casas.
        </p>
        {error ? (
          <p role="alert" className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger">
            {error}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!choice}
            className="min-h-12 rounded-md bg-terracotta px-7 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
          >
            Votar
          </button>
          <span className="text-[14px] leading-5 text-ink-muted">
            {choice ? "Le pediremos confirmar antes de emitirlo." : "Elija una opción para votar."}
          </span>
        </div>
      </form>

      {/* showModal() makes the rest of the page inert (focus stays inside) and Esc closes it. */}
      <dialog
        ref={dialog}
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        onCancel={(event) => sending && event.preventDefault()}
        className="m-auto w-[calc(100%-32px)] max-w-[440px] rounded-md bg-surface p-6 text-ink backdrop:bg-[rgb(43_42_44/0.55)]"
      >
        <div className="flex flex-col gap-4">
          <h1 id="confirm-title" className="text-[20px] leading-[26px] font-bold">
            ¿Confirma su voto por la opción {picked?.letter}?
          </h1>
          <p className="font-bold">{picked?.title}</p>
          <p id="confirm-text" className="text-ink-muted">
            Una vez emitido no se puede cambiar. Nadie, ni la junta, podrá ver qué eligió su casa.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={cast}
              disabled={sending}
              className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
            >
              {sending ? "Emitiendo…" : "Sí, emitir mi voto"}
            </button>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              disabled={sending}
              ref={review}
              className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
            >
              Revisar
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
