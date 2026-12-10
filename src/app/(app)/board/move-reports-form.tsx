"use client";

import { useId, useState } from "react";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { moveReports } from "./actions";

/**
 * Moves reports to an issue or a new one. The reports are either hidden fields
 * (`reportIds`) or checkboxes elsewhere on the page tied to this form by `id`.
 */
export function MoveReportsForm({
  id,
  reportIds = [],
  fromIssueId,
  issues,
  submitLabel,
}: {
  id?: string;
  reportIds?: string[];
  fromIssueId?: string;
  issues: { id: string; title: string }[];
  submitLabel: string;
}) {
  const [into, setInto] = useState("");
  const field = useId();
  return (
    <ActionForm action={moveReports} id={id} className="flex flex-col gap-3">
      {reportIds.map((reportId) => (
        <input key={reportId} type="hidden" name="report" value={reportId} />
      ))}
      {fromIssueId ? <input type="hidden" name="from" value={fromIssueId} /> : null}
      <div className="flex flex-col gap-2">
        <label htmlFor={`${field}-into`} className="text-[15px] leading-5 font-bold">
          Mover a
        </label>
        <select
          id={`${field}-into`}
          name="into"
          required
          value={into}
          onChange={(event) => setInto(event.target.value)}
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3"
        >
          <option value="" disabled>
            Elija un problema
          </option>
          <option value="new">Un problema nuevo…</option>
          {issues.map((issue) => (
            <option key={issue.id} value={issue.id}>
              {issue.title}
            </option>
          ))}
        </select>
      </div>
      {into === "new" ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={`${field}-title`} className="text-[15px] leading-5 font-bold">
            Título del problema nuevo
          </label>
          <input
            id={`${field}-title`}
            name="title"
            required
            minLength={3}
            maxLength={140}
            className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3"
          />
          <p className="text-[14px] leading-5 text-ink-muted">Lo verán todas las casas: sin nombres ni números de casa.</p>
        </div>
      ) : null}
      <div>
        <SubmitButton pendingLabel="Moviendo…">{submitLabel}</SubmitButton>
      </div>
    </ActionForm>
  );
}
