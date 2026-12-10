"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useConfirm } from "@/components/confirm";
import { loadedWords } from "@/lib/neutrality";
import { savePoll, type PollState } from "../../../actions";
import { PollSetupIntro } from "../../../../intros";

type Option = { key: number; title: string; detail: string };

const LETTERS = ["A", "B", "C", "D"];
const MAX_OPTIONS = 4;
const CHECKS = [
  { id: "feasible", label: "Cada opción se puede ejecutar: costo, permisos y reglamento revisados" },
  { id: "distinct", label: "Las opciones son distintas entre sí" },
  { id: "names", label: "Ninguna opción nombra casas ni personas" },
  { id: "neutral", label: "El texto no sugiere cuál opción es mejor" },
];

const input = "rounded-sm border border-line-strong bg-sunken px-3 disabled:text-ink-muted";

export function PollForm({
  back,
  issueId,
  initialQuestion,
  initialOptions,
  suggestions,
  schedule,
  stage,
  pollId,
  quorum,
  comments,
}: {
  back: ReactNode;
  issueId: string;
  initialQuestion: string;
  initialOptions: { title: string; detail: string }[];
  suggestions: { text: string; houses: number }[];
  schedule: { commentsClose: string; votingClose: string };
  /** draft: private to the junta; comments: published, still editable (logged); locked: the vote opened. */
  stage: "draft" | "comments" | "locked";
  pollId?: string;
  quorum: number;
  comments: ReactNode;
}) {
  const published = stage !== "draft";
  const locked = stage === "locked";
  const [question, setQuestion] = useState(initialQuestion);
  const [options, setOptions] = useState<Option[]>(() => {
    const start = initialOptions.length
      ? initialOptions
      : [
          { title: "", detail: "" },
          { title: "", detail: "" },
        ];
    return start.map((option, key) => ({ key, ...option }));
  });
  const [nextKey, setNextKey] = useState(10);
  const [checks, setChecks] = useState<string[]>([]);
  const [state, action, pending] = useActionState<PollState, FormData>(savePoll, {});
  const [confirmDialog, ask] = useConfirm();
  // What was last saved, to warn before leaving with unsaved changes.
  const [saved, setSaved] = useState(() => JSON.stringify([initialQuestion, initialOptions]));
  const current = JSON.stringify([question, options.map(({ title, detail }) => ({ title, detail }))]);
  const dirty = !locked && current !== saved;

  const used = new Set(options.map((o) => o.title.trim().toLowerCase()));
  const pool = suggestions.filter((s) => !used.has(s.text.trim().toLowerCase()));
  const filled = options.filter((o) => o.title.trim());
  const loadedByOption = options.map((o) => loadedWords(`${o.title}\n${o.detail}`));
  const loadedInQuestion = loadedWords(question);
  const flagged = loadedByOption.flatMap((words, i) => (words.length ? [LETTERS[i]] : []));
  const unticked = CHECKS.filter((check) => !checks.includes(check.id)).length;
  // Named one by one: a disabled button cannot say why, and a screen reader never reaches it.
  const missing = [
    question.trim() ? "" : "escribir la pregunta",
    filled.length >= 2 ? "" : filled.length === 1 ? "1 opción más" : "2 opciones",
    flagged.length || loadedInQuestion.length ? "corregir la revisión de neutralidad" : "",
    unticked ? `${unticked === 1 ? "1 casilla" : `${unticked} casillas`} de la lista` : "",
  ].filter(Boolean);
  const canPublish = !locked && missing.length === 0;

  // When a save succeeds, what was sent becomes the saved version (adjusted during render, not in an effect).
  const [submitted, setSubmitted] = useState(saved);
  const [answered, setAnswered] = useState(state);
  if (state !== answered) {
    setAnswered(state);
    if (state.message) setSaved(submitted);
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Not a form action: React resets a form after its action runs, which would
  // untick the checklist on screen while the state still counts it as ticked.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    // Publishing reaches all 82 houses and cannot be withdrawn: show exactly what goes out.
    if (formData.get("intent") === "publish") {
      const ok = await ask({
        title: "¿Publicar para comentarios?",
        body: (
          <>
            <p className="font-bold">{question}</p>
            <ol className="flex flex-col gap-1">
              {filled.map((option, i) => (
                <li key={option.key}>
                  <span className="font-mono font-bold">{LETTERS[i]}</span> {option.title}
                </li>
              ))}
            </ol>
            <p className="text-[15px] leading-[22px] text-ink-muted">
              Las casas comentan hasta el {schedule.commentsClose} y votan hasta el {schedule.votingClose}; quórum:{" "}
              {quorum} casas. Después de publicar no se puede retirar; solo ajustar las opciones hasta que abra la
              votación.
            </p>
          </>
        ),
        confirmLabel: "Publicar",
        cancelLabel: "Volver a editar",
      });
      if (!ok) return;
    }
    setSubmitted(current);
    startTransition(() => action(formData));
  }

  const update = (key: number, patch: Partial<Option>) =>
    setOptions((list) => list.map((o) => (o.key === key ? { ...o, ...patch } : o)));
  function add(title = "", detail = "") {
    const empty = options.find((o) => !o.title.trim() && !o.detail.trim());
    if (empty && title) return update(empty.key, { title, detail });
    if (options.length >= MAX_OPTIONS) return;
    setOptions((list) => [...list, { key: nextKey, title, detail }]);
    setNextKey((k) => k + 1);
  }
  const full = options.length >= MAX_OPTIONS && options.every((o) => o.title.trim() || o.detail.trim());

  return (
    <div className="flex flex-wrap items-start gap-10">
      <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <div className="flex flex-col gap-2">
          {back}
          <PollSetupIntro />
        </div>

        <ol aria-label="Etapas" className="flex flex-wrap gap-2">
          {["1. Opciones", "2. Comentarios · 2 días", "3. Votación · 3 días"].map((step, i) => {
            const current = i === (locked ? 2 : published ? 1 : 0);
            return (
              <li
                key={step}
                aria-current={current ? "step" : undefined}
                className={`flex-[1_1_150px] rounded-md px-3.5 py-2.5 text-[15px] leading-5 font-bold ${
                  current ? "bg-orange-tint text-terracotta" : "bg-sunken text-ink-muted"
                }`}
              >
                {step}
              </li>
            );
          })}
        </ol>

        <div role="status" className="contents">
          {locked ? (
            <section className="flex flex-col gap-2 rounded-md bg-orange-tint p-5 text-terracotta">
              <h2 className="text-[20px] leading-[26px] font-bold">La votación está abierta</h2>
              <p>Las opciones quedaron fijas. Se vota hasta el {schedule.votingClose.replace(/\.?$/, ".")}</p>
              {pollId ? (
                <Link
                  href={`/polls/${pollId}`}
                  className="inline-flex min-h-11 items-center self-start font-bold text-terracotta"
                >
                  Ver la votación
                </Link>
              ) : null}
            </section>
          ) : published ? (
            <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
              <h2 className="text-[20px] leading-[26px] font-bold">Publicado para comentarios</h2>
              <p>
                Las casas pueden comentar hasta el {schedule.commentsClose}, y a esa hora las opciones quedan fijas y
                abre la votación. Hasta entonces puede ajustarlas: cada cambio queda en el{" "}
                <Link href="/log">registro público</Link>.
              </p>
              {state.message ? <p className="font-bold">{state.message}</p> : null}
              {pollId ? (
                <Link
                  href={`/polls/${pollId}`}
                  className="inline-flex min-h-11 items-center self-start font-bold text-olive"
                >
                  Ver como lo ve una casa
                </Link>
              ) : null}
            </section>
          ) : state.message ? (
            <p className="rounded-sm bg-lime-tint px-3 py-2 text-[15px] leading-[22px] text-olive">{state.message}</p>
          ) : null}
        </div>

        <form onSubmit={submit} className="flex flex-col gap-5 rounded-md border border-line bg-surface p-5">
          <input type="hidden" name="issueId" value={issueId} />
          {/* Disabled fieldsets send nothing; once the vote opens the form is only for reading. */}
          <fieldset disabled={locked || pending} className="flex min-w-0 flex-col gap-5">
            <div className="flex flex-col gap-2">
              <label htmlFor="question" className="text-[15px] leading-5 font-bold">
                Pregunta
              </label>
              {/* A textarea, so the whole question can be proofread on a phone. */}
              <textarea
                id="question"
                name="question"
                required
                rows={2}
                maxLength={200}
                value={question}
                onChange={(event) => setQuestion(event.target.value.replace(/\n/g, " "))}
                placeholder="¿Qué regla aplicamos a…?"
                className={`min-h-12 resize-none py-2.5 [field-sizing:content] ${input}`}
              />
            </div>

            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="mb-1 text-[20px] leading-[26px] font-bold">
                Opciones <span className="text-[15px] font-normal text-ink-muted">({filled.length} de 4)</span>
              </legend>
              {options.map((option, i) => (
                <div
                  key={option.key}
                  className="@container flex flex-col gap-2.5 rounded-md border border-line-strong p-3.5"
                >
                  {/* In a narrow card the title gets its own full-width line, below the letter and "Quitar". */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="font-mono font-bold">{LETTERS[i]}</span>
                    <input
                      name="option_title"
                      aria-label={`Opción ${LETTERS[i]}`}
                      maxLength={160}
                      value={option.title}
                      onChange={(event) => update(option.key, { title: event.target.value })}
                      className={`min-h-11 min-w-0 flex-auto font-bold @max-xs:order-1 @max-xs:basis-full ${input}`}
                    />
                    <button
                      type="button"
                      onClick={() => setOptions((list) => list.filter((o) => o.key !== option.key))}
                      disabled={options.length <= 2}
                      aria-label={`Quitar la opción ${LETTERS[i]}`}
                      className="min-h-11 flex-none px-3 text-[15px] font-bold text-ink-muted hover:text-ink disabled:hidden @max-xs:ml-auto"
                    >
                      Quitar
                    </button>
                  </div>
                  <textarea
                    name="option_detail"
                    aria-label={`Detalle de la opción ${LETTERS[i]}`}
                    rows={2}
                    maxLength={400}
                    value={option.detail}
                    onChange={(event) => update(option.key, { detail: event.target.value })}
                    placeholder="Qué pasaría si gana: quién lo hace, cuánto cuesta, desde cuándo."
                    className={`resize-y py-2.5 text-[15px] leading-[22px] ${input}`}
                  />
                </div>
              ))}
              {options.length < MAX_OPTIONS ? (
                <button
                  type="button"
                  onClick={() => add()}
                  className="min-h-11 self-start text-[15px] font-bold text-terracotta"
                >
                  Agregar opción
                </button>
              ) : null}
            </fieldset>

            {pool.length > 0 ? (
              <div className="flex flex-col gap-2.5 rounded-md bg-sky-tint p-4">
                <p className="font-bold text-sky-ink">Propuestas de las casas</p>
                {pool.map((suggestion) => (
                  <div key={suggestion.text} className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="min-w-0 flex-[1_1_220px]">
                      {suggestion.text}{" "}
                      <span className="font-mono text-[15px] text-sky-ink">
                        · {suggestion.houses} {suggestion.houses === 1 ? "casa" : "casas"}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => add(suggestion.text)}
                      disabled={full}
                      aria-label={`Agregar «${suggestion.text}» como opción`}
                      className="min-h-11 rounded-md border-2 border-terracotta bg-surface px-4 text-[15px] font-bold text-terracotta disabled:border-line disabled:text-ink-muted"
                    >
                      Agregar como opción
                    </button>
                  </div>
                ))}
              </div>
            ) : null}

            <div
              aria-live="polite"
              className={`flex flex-col gap-2 rounded-md px-4 py-3.5 ${
                flagged.length || loadedInQuestion.length ? "bg-orange-tint text-terracotta" : "bg-lime-tint text-olive"
              }`}
            >
              {flagged.length || loadedInQuestion.length ? (
                <>
                  <p className="font-bold">Revisión de neutralidad: hay palabras que inclinan el voto</p>
                  <p className="text-[15px] leading-[22px]">
                    Revise {flagged.length ? `la opción ${flagged.join(", ")}` : "la pregunta"}: palabras como «
                    {[...loadedInQuestion, ...loadedByOption.flat()][0]}» sugieren una respuesta. Describa qué pasaría,
                    sin calificarlo.
                  </p>
                </>
              ) : (
                <>
                  <p className="font-bold">Revisión de neutralidad: sin observaciones</p>
                  <p className="text-[15px] leading-[22px]">
                    Se revisa mientras escribe. Palabras como «mejor», «justo» u «obvio» bloquean la publicación.
                  </p>
                </>
              )}
            </div>

            <fieldset className="flex min-w-0 flex-col gap-1">
              <legend className="mb-2 text-[20px] leading-[26px] font-bold">
                {published ? "Antes de guardar cambios" : "Antes de publicar"}
              </legend>
              {stage === "comments" ? (
                <p className="mb-1 text-[15px] leading-[22px] text-ink-muted">
                  Confírmelo de nuevo: las casas ya ven estas opciones.
                </p>
              ) : null}
              {CHECKS.map((check) => (
                <label key={check.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    name="check"
                    value={check.id}
                    checked={locked || checks.includes(check.id)}
                    onChange={(event) =>
                      setChecks((list) =>
                        event.target.checked ? [...new Set([...list, check.id])] : list.filter((id) => id !== check.id),
                      )
                    }
                    className="size-[22px] flex-none accent-terracotta"
                  />
                  <span>{check.label}</span>
                </label>
              ))}
            </fieldset>
          </fieldset>

          {state.error ? (
            <p role="alert" className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger">
              {state.error}
            </p>
          ) : null}

          {locked ? null : stage === "comments" ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                name="intent"
                value="edit"
                disabled={!canPublish || pending}
                className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
              >
                {pending ? "Guardando…" : "Guardar cambios"}
              </button>
              <span className="text-[14px] leading-5 text-ink-muted">
                {canPublish ? "Las casas verán las opciones nuevas." : `Falta: ${missing.join(" · ")}.`}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                name="intent"
                value="publish"
                disabled={!canPublish || pending}
                className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
              >
                {pending ? "Guardando…" : "Publicar para comentarios"}
              </button>
              <button
                type="submit"
                name="intent"
                value="save"
                disabled={pending}
                className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
              >
                Guardar borrador
              </button>
              <span className="text-[14px] leading-5 text-ink-muted">
                {canPublish ? "Las casas lo verán al publicar." : `Para publicar falta: ${missing.join(" · ")}.`}
              </span>
            </div>
          )}
        </form>
        {comments}
        {confirmDialog}
      </div>

      <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-6">
        <section aria-labelledby="dates" className="flex flex-col gap-3 rounded-md border border-line bg-surface p-5">
          <h2 id="dates" className="text-[20px] leading-[26px] font-bold">
            Calendario y reglas
          </h2>
          <dl className="flex flex-col gap-2.5">
            <div>
              <dt className="text-[14px] leading-5 text-ink-muted">Comentarios</dt>
              <dd>Hasta el {schedule.commentsClose}</dd>
            </div>
            <div>
              <dt className="text-[14px] leading-5 text-ink-muted">Votación</dt>
              <dd>Hasta el {schedule.votingClose}</dd>
            </div>
            <div>
              <dt className="text-[14px] leading-5 text-ink-muted">Quórum</dt>
              <dd>Deben votar {quorum} casas</dd>
            </div>
            <div>
              <dt className="text-[14px] leading-5 text-ink-muted">Cierre anticipado</dt>
              <dd>Cuando una opción llega a {quorum} votos</dd>
            </div>
          </dl>
          <p className="text-[14px] leading-5 text-ink-muted">
            {published
              ? "Las fechas quedaron fijas al publicar."
              : "Si publica hoy. Las fechas y reglas vienen del reglamento de la plataforma y quedan fijas al abrir la votación."}
          </p>
        </section>

        <section aria-labelledby="preview" className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 id="preview" className="text-[20px] leading-[26px] font-bold">
            Así lo verán las casas
          </h2>
          <p className="font-bold">{question || "La pregunta aparecerá aquí."}</p>
          {filled.map((option, i) => (
            <div key={option.key} className="flex gap-2.5 rounded-md border border-line-strong bg-surface px-3 py-2.5">
              <span className="flex-none font-mono font-bold">{LETTERS[i]}</span>
              <span className="flex min-w-0 flex-col">
                <span>{option.title}</span>
                {option.detail ? (
                  <span className="text-[15px] leading-[22px] text-ink-muted">{option.detail}</span>
                ) : null}
              </span>
            </div>
          ))}
          <p className="text-[14px] leading-5 text-ink-muted">
            Todas las opciones con el mismo aspecto, en este orden.
          </p>
        </section>
      </aside>
    </div>
  );
}
