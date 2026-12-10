"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export type ConfirmOptions = {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** For what cannot be undone. */
  danger?: boolean;
};

/**
 * The app's own confirm dialog (native <dialog> with showModal: focus stays inside, Esc cancels),
 * instead of window.confirm, which is unstyled and speaks the phone's language.
 * Returns the dialog to render and an ask() that resolves to true when confirmed.
 */
export function useConfirm(): [ReactNode, (options: ConfirmOptions) => Promise<boolean>] {
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!options || !dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    // Start on the safe action; React's autoFocus does not write the HTML attribute.
    cancel.current?.focus();
  }, [options]);

  function finish(ok: boolean) {
    dialog.current?.close();
    resolver.current?.(ok);
    resolver.current = null;
    setOptions(null);
  }

  const ask = useCallback(
    (next: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        resolver.current = resolve;
        setOptions(next);
      }),
    [],
  );

  const element = options ? (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={options.body ? `${id}-body` : undefined}
      onCancel={(event) => {
        event.preventDefault();
        finish(false);
      }}
      className="m-auto w-[calc(100%-32px)] max-w-[480px] rounded-md bg-surface p-6 text-ink backdrop:bg-[rgb(43_42_44/0.55)]"
    >
      <div className="flex flex-col gap-4">
        <h1 id={`${id}-title`} className="text-[20px] leading-[26px] font-bold">
          {options.title}
        </h1>
        {options.body ? (
          <div id={`${id}-body`} className="flex flex-col gap-2">
            {options.body}
          </div>
        ) : null}
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => finish(true)}
            className={`min-h-12 rounded-md px-6 text-[15px] font-bold text-surface ${
              options.danger ? "bg-danger" : "bg-terracotta hover:bg-terracotta-strong"
            }`}
          >
            {options.confirmLabel}
          </button>
          <button
            ref={cancel}
            type="button"
            onClick={() => finish(false)}
            className="min-h-12 rounded-md border border-line-strong bg-surface px-5 text-[15px] font-bold"
          >
            {options.cancelLabel ?? "Cancelar"}
          </button>
        </div>
      </div>
    </dialog>
  ) : null;

  return [element, ask];
}

/** A submit button for a server-rendered form that asks first. */
export function ConfirmSubmit({
  children,
  confirm,
  pendingLabel = "Guardando…",
  danger,
}: {
  children: ReactNode;
  confirm: ConfirmOptions;
  pendingLabel?: string;
  danger?: boolean;
}) {
  const { pending } = useFormStatus();
  const [dialog, ask] = useConfirm();
  const submit = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={async (event) => {
          const form = event.currentTarget.form;
          if (!form) return;
          // Missing fields are pointed out before asking, not after.
          if (!form.reportValidity()) return;
          if (await ask(confirm)) form.requestSubmit(submit.current);
        }}
        className={`min-h-12 rounded-md px-5 text-[15px] font-bold disabled:text-ink-muted ${
          danger
            ? "border-2 border-danger text-danger disabled:border-line"
            : "border border-line-strong bg-surface text-ink"
        }`}
      >
        {pending ? pendingLabel : children}
      </button>
      <button ref={submit} type="submit" hidden tabIndex={-1} aria-hidden="true" />
      {dialog}
    </>
  );
}
