"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import type { SimilarIssue } from "@/app/api/issues/similar/route";
import { IMPACT_LABELS } from "@/lib/board";
import { setEndorsement, submitReport, type ReportState } from "./actions";
import { PhotoPicker, type PreparedPhoto } from "./photo-picker";

const IMPACTS = Object.entries(IMPACT_LABELS).map(([id, label]) => ({ id, label }));

/** Suggestions start once the text says something. */
const SUGGEST_FROM = 15;

export function ReportForm({ houseCode }: { houseCode: string }) {
  const [body, setBody] = useState("");
  const [solution, setSolution] = useState("");
  const [impact, setImpact] = useState<string>("home");
  const [joinedIssueId, setJoinedIssueId] = useState("");
  const [photos, setPhotos] = useState<PreparedPhoto[]>([]);
  const [preparing, setPreparing] = useState(0);
  const [similar, setSimilar] = useState<SimilarIssue[]>([]);
  const [joinError, setJoinError] = useState("");
  const [joining, startJoin] = useTransition();
  // The report that was just sent, until the house asks to write another one.
  const [dismissedAt, setDismissedAt] = useState<number | undefined>();
  const received = useRef<HTMLHeadingElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const [state, action, pending] = useActionState<ReportState, FormData>(async (prev, formData) => {
    // Only the shrunk WebP copies are sent; the file input has no name, so originals never leave the phone.
    for (const photo of photos) formData.append("photos", photo.file);
    const result = await submitReport(prev, formData);
    if (result.sentAt) {
      for (const photo of photos) URL.revokeObjectURL(photo.url);
      setPhotos([]);
      setBody("");
      setSolution("");
      setImpact("home");
      setJoinedIssueId("");
      setSimilar([]);
    }
    return result;
  }, {});

  // While the house types, look for issues other houses already reported.
  useEffect(() => {
    if (body.trim().length < SUGGEST_FROM) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/issues/similar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: body }),
          signal: controller.signal,
        });
        if (response.ok) setSimilar(await response.json());
      } catch {
        // Aborted or offline: suggestions are a help, not a requirement.
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body]);

  const suggestions = body.trim().length >= SUGGEST_FROM ? similar : [];
  const showReceived = Boolean(state.sentAt) && state.sentAt !== dismissedAt;

  // On a phone the house is at the bottom of a long form: bring the answer to it.
  useEffect(() => {
    if (state.sentAt) {
      received.current?.scrollIntoView({ block: "start" });
      received.current?.focus();
    }
  }, [state.sentAt]);
  useEffect(() => {
    if (state.bodyError) bodyRef.current?.focus();
  }, [state]);

  function toggleJoin(issue: SimilarIssue) {
    setJoinError("");
    startJoin(async () => {
      const result = await setEndorsement(issue.id, !issue.joined);
      if (result.error) {
        setJoinError(result.error);
        return;
      }
      setSimilar((list) =>
        list.map((item) =>
          item.id === issue.id ? { ...item, joined: !issue.joined, houses: result.houses ?? item.houses } : item,
        ),
      );
      setJoinedIssueId(issue.joined ? "" : issue.id);
    });
  }

  return (
    <>
      {/* display: contents keeps the live regions from adding an empty gap. */}
      <div role="status" className="contents">
        {showReceived ? (
          <section className="flex scroll-mt-4 flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
            <h2 ref={received} tabIndex={-1} className="text-[20px] leading-[26px] font-bold">
              Reporte recibido
            </h2>
            <p>{state.message}</p>
            <div className="flex flex-wrap gap-x-6">
              <Link href="/" className="inline-flex min-h-11 items-center font-bold text-olive hover:text-olive">
                Volver al ranking
              </Link>
              <button
                type="button"
                onClick={() => setDismissedAt(state.sentAt)}
                className="inline-flex min-h-11 items-center font-bold text-olive"
              >
                Reportar otro problema
              </button>
            </div>
          </section>
        ) : null}
      </div>

      <form
        action={action}
        hidden={showReceived}
        className="flex flex-col gap-6 rounded-md border border-line bg-surface p-5"
        noValidate
      >
        <input type="hidden" name="joinedIssueId" value={joinedIssueId} />

        <div className="flex flex-col gap-2">
          <label htmlFor="body" className="text-[15px] leading-5 font-bold">
            ¿Qué problema ve?
          </label>
          <textarea
            ref={bodyRef}
            id="body"
            name="body"
            rows={4}
            required
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            aria-invalid={Boolean(state.bodyError)}
            aria-describedby={state.bodyError ? "body-error body-help" : "body-help"}
            className="resize-y rounded-sm border border-line-strong bg-sunken p-3 aria-invalid:border-2 aria-invalid:border-danger"
          />
          <p id="body-help" className="text-[14px] leading-5 text-ink-muted">
            Al menos 10 letras: qué pasa, dónde y desde cuándo. Sin nombres ni números de otras casas: si los escribe,
            la plataforma los quita.
          </p>
          {state.bodyError ? (
            <p id="body-error" role="alert" className="text-[15px] leading-[22px] text-danger">
              {state.bodyError}
            </p>
          ) : null}
        </div>

        <p aria-live="polite" className="sr-only">
          {suggestions.length
            ? `Hay ${suggestions.length === 1 ? "1 problema parecido" : `${suggestions.length} problemas parecidos`} debajo.`
            : ""}
        </p>
        <div className="contents">
          {suggestions.length > 0 ? (
            <div className="flex flex-col gap-3 rounded-md bg-sky-tint p-4">
              <p className="font-bold text-sky-ink">Otras casas ya reportaron algo parecido</p>
              <ul className="flex flex-col gap-2">
                {suggestions.map((issue) => (
                  <li key={issue.id} className="flex flex-wrap items-center gap-3 rounded-sm bg-surface p-3">
                    <div className="min-w-0 flex-[1_1_240px]">
                      <p className="font-bold">{issue.title}</p>
                      <p className="text-[15px] leading-5 text-ink-muted tabular-nums">
                        {issue.houses} {issue.houses === 1 ? "casa" : "casas"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleJoin(issue)}
                      disabled={joining}
                      aria-pressed={issue.joined}
                      className={`min-h-12 rounded-md border-2 px-5 text-[15px] font-bold disabled:opacity-60 ${
                        issue.joined
                          ? "border-olive bg-lime-tint text-olive"
                          : "border-terracotta bg-surface text-terracotta"
                      }`}
                    >
                      {issue.joined ? "Se sumó su casa" : "A mí también"}
                    </button>
                  </li>
                ))}
              </ul>
              {joinError ? (
                <p role="alert" className="text-[15px] leading-[22px] text-danger">
                  {joinError}
                </p>
              ) : null}
              <p className="text-[14px] leading-5 text-sky-ink">
                {joinedIssueId
                  ? "Listo: su casa ya cuenta en ese problema. No necesita enviar nada más; si quiere, envíe también su descripción."
                  : "Si se suma, su casa cuenta en ese problema y lo sube en el ranking. Si es otra cosa, siga escribiendo."}
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="solution" className="text-[15px] leading-5 font-bold">
            ¿Cómo lo resolvería? <span className="font-normal text-ink-muted">(opcional)</span>
          </label>
          <textarea
            id="solution"
            name="solution"
            rows={3}
            maxLength={1000}
            value={solution}
            onChange={(event) => setSolution(event.target.value)}
            className="resize-y rounded-sm border border-line-strong bg-sunken p-3"
          />
        </div>

        <PhotoPicker photos={photos} setPhotos={setPhotos} preparing={preparing} setPreparing={setPreparing} />

        <fieldset className="flex min-w-0 flex-col gap-2">
          <legend className="mb-2 text-[15px] leading-5 font-bold">¿Cuánto le afecta?</legend>
          <div className="flex flex-wrap gap-2">
            {IMPACTS.map((level) => (
              <label
                key={level.id}
                className={`flex min-h-12 flex-[1_1_160px] cursor-pointer items-center gap-2.5 rounded-md px-3.5 py-2.5 ${
                  impact === level.id
                    ? "border-2 border-terracotta bg-orange-tint"
                    : "border border-line-strong bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="impact"
                  value={level.id}
                  checked={impact === level.id}
                  onChange={() => setImpact(level.id)}
                  className="size-5 accent-terracotta"
                />
                <span>{level.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {state.error ? (
          <p role="alert" className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger">
            {state.error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={pending || preparing > 0}
            className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
          >
            {pending
              ? "Enviando…"
              : preparing > 0
                ? "Preparando fotos…"
                : joinedIssueId
                  ? "Enviar también mi descripción"
                  : "Enviar reporte"}
          </button>
          <span className="text-[14px] leading-5 text-ink-muted">
            Se enviará como reporte de la <span className="whitespace-nowrap">Casa {houseCode}</span>.
          </span>
        </div>
      </form>
    </>
  );
}
