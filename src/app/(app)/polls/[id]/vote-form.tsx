"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { CastResult } from "@/app/api/ballots/route";
import type { TakeBallotResult } from "@/app/api/polls/[id]/ballot/route";
import { blindSuite, fromBase64, importPublicKey, keyFingerprint, toBase64 } from "@/lib/blind";
import { generateReceipt } from "@/lib/codes";

type Option = { id: string; letter: string; title: string; detail: string };

const ERRORS: Record<string, string> = {
  voted: "Su casa ya votó en esta votación. Cada casa vota una sola vez.",
  closed: "La votación ya no está abierta. Recargue la página para ver su estado.",
  invalid: "No se pudo emitir el voto. Recargue la página e intente de nuevo.",
  failed: "No se pudo emitir el voto. Intente de nuevo en un momento.",
  key: "La llave de esta votación no coincide con la del registro público. No vote: tome una captura de esta pantalla y envíela a la junta y al grupo de WhatsApp de Verana.",
};

/** A signed ballot waiting to be sent. Kept in memory only, never in storage. */
type Pending = { token: Uint8Array; signature: Uint8Array; optionId: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// The ballot leaves some seconds after the house is marked as voted, so the two requests do not arrive together.
const randomDelay = () => 2000 + Math.floor(Math.random() * 4000);

/**
 * Choose, confirm, vote, and see the receipt. Voting takes two requests:
 * with the house's session, a blind signature on a token the server cannot
 * see; then, without session or cookies, the ballot with that signature. The
 * receipt is made here and shown only once: never in a URL or in storage.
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
  publicKey,
  loggedFingerprint,
}: {
  pollId: string;
  question: string;
  options: Option[];
  alreadyVoted: boolean;
  title: string;
  closesLabel: string;
  quorum: number;
  houseCode: string;
  publicKey: string;
  loggedFingerprint: string | null;
}) {
  const [choice, setChoice] = useState("");
  const [phase, setPhase] = useState<"choosing" | "taking" | "sending" | "stuck">("choosing");
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  // The ballot arrived but its answer did not, so there is no receipt to show.
  const [arrivedWithoutReceipt, setArrivedWithoutReceipt] = useState(false);
  const [copyNote, setCopyNote] = useState("");
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pending = useRef<Pending | null>(null);
  const unconfirmed = useRef("");
  const dialog = useRef<HTMLDialogElement>(null);
  const review = useRef<HTMLButtonElement>(null);
  const done = useRef<HTMLHeadingElement>(null);
  const picked = options.find((o) => o.id === choice);
  const busy = phase === "taking" || phase === "sending";

  useEffect(() => {
    if (receipt || arrivedWithoutReceipt) done.current?.focus();
  }, [receipt, arrivedWithoutReceipt]);

  // Closing the page between the two steps would lose the ballot: ask first.
  useEffect(() => {
    if (!busy && phase !== "stuck") return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, phase]);

  async function cast() {
    setPhase("taking");
    setError("");
    try {
      // The key must be the one in the public log, or the server could hand each house its own key and tell them apart.
      if (!loggedFingerprint || (await keyFingerprint(publicKey)) !== loggedFingerprint) {
        dialog.current?.close();
        setPhase("choosing");
        return setError(ERRORS.key);
      }
      const suite = await blindSuite();
      const key = await importPublicKey(publicKey);
      const token = suite.prepare(crypto.getRandomValues(new Uint8Array(32)));
      const { blindedMsg, inv } = await suite.blind(key, token);

      const response = await fetch(`/api/polls/${pollId}/ballot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blindedMsg: toBase64(blindedMsg) }),
      });
      const taken = (await response.json().catch(() => ({ error: "failed" }))) as TakeBallotResult;
      if ("error" in taken) {
        dialog.current?.close();
        setPhase("choosing");
        return setError(ERRORS[taken.error] ?? ERRORS.failed);
      }
      // finalize() also checks the signature against the key, so a wrong key fails here.
      const signature = await suite.finalize(key, token, fromBase64(taken.blindSignature)!, inv);
      pending.current = { token, signature, optionId: choice };
      setPhase("sending");
      await wait(randomDelay());
      await send();
    } catch {
      dialog.current?.close();
      if (pending.current) {
        setPhase("stuck");
      } else {
        setPhase("choosing");
        setError("Sin conexión. Su voto no se emitió: intente de nuevo.");
      }
    }
  }

  /** Step 2: the ballot, with no cookies. Safe to repeat: a token counts once. */
  async function send() {
    const ballot = pending.current;
    if (!ballot) return;
    setPhase("sending");
    const finish = (code: string, message = "") => {
      dialog.current?.close();
      pending.current = null;
      unconfirmed.current = "";
      setPhase("choosing");
      if (code) setReceipt(code);
      setError(message);
    };
    for (let attempt = 0; attempt < 4; attempt++) {
      const code = generateReceipt();
      let result: CastResult;
      try {
        const response = await fetch("/api/ballots", {
          method: "POST",
          credentials: "omit",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pollId,
            token: toBase64(ballot.token),
            signature: toBase64(ballot.signature),
            optionId: ballot.optionId,
            receipt: code,
          }),
        });
        result = (await response.json().catch(() => ({ error: "failed" }))) as CastResult;
      } catch {
        // The request may have arrived even though the answer did not.
        unconfirmed.current = code;
        await wait(2000 * (attempt + 1));
        continue;
      }
      if ("ok" in result) return finish(code);
      // Already spent: an earlier attempt arrived, with the receipt sent then.
      if (result.error === "used") {
        if (unconfirmed.current) return finish(unconfirmed.current);
        finish("");
        return setArrivedWithoutReceipt(true);
      }
      if (result.error === "receipt_taken" || result.error === "failed") continue;
      return finish("", ERRORS[result.error] ?? ERRORS.failed);
    }
    setPhase("stuck");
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
    const share = `Ya votó la Casa ${houseCode} en Verana sobre «${title}». La votación cierra el ${closesLabel.replace(/\.?$/, ".")}`;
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
          <p className="font-bold">Anótelo ahora en un papel: no se vuelve a mostrar.</p>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-sunken p-4">
            <span className="flex flex-col">
              <span className="font-mono text-[28px] leading-[34px] font-bold tracking-[0.08em]">{receipt}</span>
              {picked ? (
                <span className="text-[15px] leading-[22px]">
                  Votó: opción {picked.letter}, {picked.title}
                </span>
              ) : null}
            </span>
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
            Al cierre se publica la lista de todos los comprobantes con la opción de cada uno. Busque el suyo: debe
            decir opción {picked?.letter}.
          </p>
          <p className="text-[14px] leading-5 text-ink-muted">
            El comprobante no dice de qué casa es. Solo usted sabe que es suyo.
          </p>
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
          Su casa y su voto se guardan por separado, sin hora y sin ningún dato en común: ni la junta ni administración
          pueden unirlos.
        </p>

        <div className="flex flex-wrap gap-3">
          <Link
            href="/"
            className="inline-flex min-h-12 items-center rounded-md border border-line-strong px-5 text-[15px] font-bold text-ink no-underline hover:text-ink"
          >
            Ya lo anoté, volver al inicio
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

  if (arrivedWithoutReceipt) {
    return (
      <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
        <h2 ref={done} tabIndex={-1} className="text-[20px] leading-[26px] font-bold">
          Su voto llegó
        </h2>
        <p>
          Su voto cuenta, pero esta página no recibió la respuesta a tiempo y no puede mostrarle el comprobante. La Casa{" "}
          {houseCode} ya aparece en la lista de casas que votaron.
        </p>
      </section>
    );
  }

  // While this page is sending the vote, the live refresh already counts the house (its ballot was taken):
  // keep the dialog until the receipt arrives instead of saying it already voted.
  if (alreadyVoted && phase === "choosing") {
    return (
      <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
        <h2 className="text-[20px] leading-[26px] font-bold">Su casa ya votó</h2>
        <p>
          El comprobante se mostró al votar. Si lo anotó, búsquelo en la lista que se publica al cierre: el{" "}
          {closesLabel}, o antes si una opción llega a {quorum} votos.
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
                choice === option.id ? "border-2 border-terracotta bg-orange-tint" : "border-2 border-line bg-surface"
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
                {option.detail ? (
                  <span className="text-[15px] leading-[22px] text-ink-muted">{option.detail}</span>
                ) : null}
              </span>
            </label>
          ))}
        </fieldset>
        <p className="text-[14px] leading-5 text-ink-muted">Mismo orden para todas las casas: el de su publicación.</p>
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

      {/* showModal() makes the rest of the page inert (focus stays inside) and Esc closes it, except while sending. */}
      <dialog
        ref={dialog}
        aria-labelledby="confirm-title"
        aria-describedby="confirm-text"
        aria-busy={busy}
        onCancel={(event) => phase !== "choosing" && event.preventDefault()}
        className="m-auto w-[calc(100%-32px)] max-w-[440px] rounded-md bg-surface p-6 text-ink backdrop:bg-[rgb(43_42_44/0.55)]"
      >
        <div className="flex flex-col gap-4">
          <h1 id="confirm-title" className="text-[20px] leading-[26px] font-bold">
            {phase === "choosing"
              ? `¿Confirma su voto por la opción ${picked?.letter}?`
              : phase === "stuck"
                ? "Su voto todavía no llegó"
                : `Emitiendo su voto por la opción ${picked?.letter}…`}
          </h1>
          <div className="flex flex-col gap-1">
            <p className="text-[15px] leading-[22px] text-ink-muted">{question}</p>
            <p className="font-bold">{picked?.title}</p>
          </div>
          {phase === "choosing" ? (
            <p id="confirm-text" className="text-ink-muted">
              Una vez emitido no se puede cambiar. Nadie, ni la junta, podrá ver qué eligió su casa.
            </p>
          ) : phase === "stuck" ? (
            <p id="confirm-text">
              No hubo conexión para enviarlo. Su voto sigue guardado en esta página: vuelva a intentar cuando tenga
              señal. Si la cierra, su casa quedará como que votó y este voto se perderá.
            </p>
          ) : (
            <div className="flex items-start gap-3">
              <progress className="spinner" aria-label="Emitiendo su voto" />
              <p id="confirm-text">
                Su voto viaja por separado de su casa, para que nadie pueda unirlos. Tarda unos segundos.{" "}
                <strong>No cierre esta página ni cambie de aplicación.</strong>
              </p>
            </div>
          )}
          {/* Says each step out loud; the button keeps focus, so its changing label alone is not enough. */}
          <p role="status" className="sr-only">
            {busy ? "Emitiendo su voto." : phase === "stuck" ? "Su voto todavía no llegó." : ""}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              // aria-disabled instead of disabled: a disabled button drops focus out of the dialog.
              aria-disabled={busy}
              onClick={() => (phase === "stuck" ? send() : phase === "choosing" ? cast() : undefined)}
              className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong aria-disabled:cursor-wait aria-disabled:bg-sunken aria-disabled:text-ink-muted"
            >
              {phase === "stuck" ? "Reintentar" : busy ? "Emitiendo…" : "Sí, emitir mi voto"}
            </button>
            {phase === "choosing" ? (
              <button
                type="button"
                onClick={() => dialog.current?.close()}
                ref={review}
                className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
              >
                Volver a elegir
              </button>
            ) : null}
          </div>
        </div>
      </dialog>
    </>
  );
}
