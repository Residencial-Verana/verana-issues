"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export type ActionState = { error?: string; message?: string };

/** A form posting to a Server Action, with its result announced to screen readers. */
export function ActionForm({
  action,
  children,
  className,
  id,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form id={id} action={formAction} className={className}>
      {children}
      <div role="status" className="contents">
        {state.message ? <p className="text-[15px] leading-[22px] text-olive">{state.message}</p> : null}
      </div>
      {state.error ? (
        <p role="alert" className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

const VARIANTS = {
  primary: "bg-terracotta text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted",
  secondary: "border border-line-strong bg-surface text-ink disabled:text-ink-muted",
};

export function SubmitButton({
  children,
  pendingLabel = "Guardando…",
  variant = "secondary",
  name,
  value,
  disabled,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: keyof typeof VARIANTS;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={pending || disabled}
      className={`min-h-12 rounded-md px-5 text-[15px] font-bold ${VARIANTS[variant]}`}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}
