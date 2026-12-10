"use client";

import Link from "next/link";
import { startTransition, useActionState, useState, type FormEvent, type ReactNode } from "react";
import { loadedWords } from "@/lib/neutrality";
import { savePoll, type PollState } from "../../../actions";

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
    const start = initialOptions.length ? initialOptions : [{ title: "", detail: "" }, { title: "", detail: "" }];
    return start.map((option, key) => ({ key, ...option }));
  });
  const [nextKey, setNextKey] = useState(10);
  const [checks, setChecks] = useState<string[]>([]);
  const [state, action, pending] = useActionState<PollState, FormData>(savePoll, {});

  const used = new Set(options.map((o) => o.title.trim().toLowerCase()));
  const pool = suggestions.filter((s) => !used.has(s.text.trim().toLowerCase()));
  const filled = options.filter((o) => o.title.trim());
  const loadedByOption = options.map((o) => loadedWords(`${o.title}\n${o.detail}`));
  const loadedInQuestion = loadedWords(question);
  const flagged = loadedByOption.flatMap((words, i) => (words.length ? [LETTERS[i]] : []));
  const canPublish =
    !locked &&
    filled.length >= 2 &&
    CHECKS.every((check) => checks.includes(check.id)) &&
    flagged.length === 0 &&
    !loadedInQuestion.length;

  // Not a form action: React resets a form after its action runs, which would
  // untick the checklist on screen while the state still counts it as ticked.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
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
          <h1 className="font-display text-[36px] leading-[42px] font-semibold">Preparar la votación</h1>
          <p className="text-ink-muted">
            Pocas opciones, distintas entre sí y que se puedan ejecutar. Las casas las comentan 2 días; luego quedan fijas
            y se votan 3 días.
          </p>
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
              <p>Las opciones quedaron fijas. Se vota hasta el {schedule.votingClose}.</p>
              {pollId ? (
                <Link href={`/polls/${pollId}`} className="inline-flex min-h-11 items-center self-start font-bold text-terracotta">
                  Ver la votación
                </Link>
              ) : null}
            </section>
          ) : published ? (
            <section className="flex flex-col gap-2 rounded-md bg-lime-tint p-5 text-olive">
              <h2 className="text-[20px] leading-[26px] font-bold">Publicado para comentarios</h2>
              <p>
                Las casas pueden comentar hasta el {schedule.commentsClose}, y a esa hora las opciones quedan fijas y abre
                la votación. Hasta entonces puede ajustarlas: cada cambio queda en el <Link href="/log">registro público</Link>.
              </p>
              {state.message ? <p className="font-bold">{state.message}</p> : null}
              {pollId ? (
                <Link href={`/polls/${pollId}`} className="inline-flex min-h-11 items-center self-start font-bold text-olive">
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
              <input
                id="question"
                name="question"
                required
                maxLength={200}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="¿Qué regla aplicamos a…?"
                className={`min-h-12 ${input}`}
              />
            </div>

            <fieldset className="flex min-w-0 flex-col gap-3">
              <legend className="mb-1 text-[20px] leading-[26px] font-bold">
                Opciones <span className="text-[15px] font-normal text-ink-muted">({filled.length} de 4)</span>
              </legend>
              {options.map((option, i) => (
                <div key={option.key} className="@container flex flex-col gap-2.5 rounded-md border border-line-strong p-3.5">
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
                      className="min-h-11 flex-none px-3 text-[15px] font-bold text-ink-muted hover:text-ink @max-xs:ml-auto"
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
              <legend className="mb-2 text-[20px] leading-[26px] font-bold">Antes de publicar</legend>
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
                {canPublish ? "Las casas verán las opciones nuevas." : "Marque la lista y corrija las observaciones para guardar."}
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
                {canPublish ? "Las casas lo verán al publicar." : "Marque la lista y corrija las observaciones para publicar."}
              </span>
            </div>
          )}
        </form>
        {comments}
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
              <dt className="text-[14px] leading-5 text-ink-muted">Quórum y cierre anticipado</dt>
              <dd>{quorum} casas</dd>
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
              <span className="min-w-0">{option.title}</span>
            </div>
          ))}
          <p className="text-[14px] leading-5 text-ink-muted">Todas las opciones con el mismo aspecto, en este orden.</p>
        </section>
      </aside>
    </div>
  );
}
