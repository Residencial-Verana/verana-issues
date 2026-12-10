"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import type { SimilarIssue } from "@/app/api/issues/similar/route";
import { setEndorsement, submitReport, type ReportState } from "./actions";

const IMPACTS = [
  { id: "bother", label: "Me incomoda" },
  { id: "home", label: "Afecta a mi casa" },
  { id: "urgent", label: "Es urgente o peligroso" },
] as const;

/** Suggestions start once the text says something. */
const SUGGEST_FROM = 15;

export function ReportForm({ houseCode }: { houseCode: string }) {
  const [body, setBody] = useState("");
  const [solution, setSolution] = useState("");
  const [impact, setImpact] = useState<string>("home");
  const [joinedIssueId, setJoinedIssueId] = useState("");
  const [similar, setSimilar] = useState<SimilarIssue[]>([]);
  const [joinError, setJoinError] = useState("");
  const [joining, startJoin] = useTransition();

  const [state, action, pending] = useActionState<ReportState, FormData>(async (prev, formData) => {
    const result = await submitReport(prev, formData);
    if (result.sentAt) {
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
        {state.sentAt ? (
          <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
            <h2 className="text-[20px] leading-[26px] font-bold">Reporte recibido</h2>
            <p>{state.message}</p>
            <Link href="/" className="inline-flex min-h-11 items-center self-start font-bold text-olive hover:text-olive">
              Volver al ranking
            </Link>
          </section>
        ) : null}
      </div>

      <form action={action} className="flex flex-col gap-6 rounded-md border border-line bg-surface p-5" noValidate>
        <input type="hidden" name="joinedIssueId" value={joinedIssueId} />

        <div className="flex flex-col gap-2">
          <label htmlFor="body" className="text-[15px] leading-5 font-bold">
            ¿Qué problema ve?
          </label>
          <textarea
            id="body"
            name="body"
            rows={4}
            required
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            aria-invalid={Boolean(state.bodyError)}
            aria-describedby={state.bodyError ? "body-error" : undefined}
            className="resize-y rounded-sm border border-line-strong bg-sunken p-3"
          />
          {state.bodyError ? (
            <p id="body-error" className="text-[15px] leading-[22px] text-danger">
              {state.bodyError}
            </p>
          ) : null}
        </div>

        <div aria-live="polite" className="contents">
          {suggestions.length > 0 ? (
            <div className="flex flex-col gap-3 rounded-md bg-sky-tint p-4">
              <p className="font-bold text-sky-ink">Otras casas ya reportaron algo parecido</p>
              <ul className="flex flex-col gap-2">
                {suggestions.map((issue) => (
                  <li key={issue.id} className="flex flex-wrap items-center gap-3 rounded-sm bg-surface p-3">
                    <div className="min-w-0 flex-[1_1_240px]">
                      <p className="font-bold">{issue.title}</p>
                      <p className="font-mono text-[15px] leading-5 text-ink-muted">
                        {issue.houses} {issue.houses === 1 ? "casa" : "casas"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleJoin(issue)}
                      disabled={joining}
                      aria-pressed={issue.joined}
                      className={`min-h-12 rounded-md border-2 px-5 text-[15px] font-bold disabled:opacity-60 ${
                        issue.joined ? "border-olive bg-lime-tint text-olive" : "border-terracotta bg-surface text-terracotta"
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
                  ? "Su casa ya cuenta en ese problema. Si además envía el reporte, se agrega a ese problema."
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

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[15px] leading-5 font-bold">¿Cuánto le afecta?</legend>
          <div className="flex flex-wrap gap-2">
            {IMPACTS.map((level) => (
              <label
                key={level.id}
                className={`flex min-h-12 flex-[1_1_160px] cursor-pointer items-center gap-2.5 rounded-md px-3.5 py-2.5 ${
                  impact === level.id ? "border-2 border-terracotta bg-orange-tint" : "border border-line-strong bg-surface"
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
            disabled={pending}
            className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
          >
            {pending ? "Enviando…" : "Enviar reporte"}
          </button>
          <span className="text-[14px] leading-5 text-ink-muted">Se enviará como reporte de la Casa {houseCode}.</span>
        </div>
      </form>
    </>
  );
}
