"use client";

import { useActionState, useEffect, useRef } from "react";
import { signInHouse, type SignInState } from "./actions";

export function HouseCodeForm({ placeholder }: { placeholder: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInHouse, {});
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const viaRef = useRef<HTMLInputElement>(null);

  // The QR on the printed card opens /sign-in#c=CODE. The code travels in the
  // fragment, which the browser never sends to the server; we read it, clear
  // it from the address bar and sign in.
  useEffect(() => {
    const match = /(?:^#|&)c=([^&]+)/.exec(window.location.hash);
    if (!match || !inputRef.current || !formRef.current) return;
    inputRef.current.value = decodeURIComponent(match[1]);
    if (viaRef.current) viaRef.current.value = "qr";
    history.replaceState(null, "", window.location.pathname);
    formRef.current.requestSubmit();
  }, []);

  return (
    <form ref={formRef} action={action} className="flex flex-col gap-4" noValidate>
      <input ref={viaRef} type="hidden" name="via" defaultValue="" />
      <div className="flex flex-col gap-2">
        <label htmlFor="code" className="text-[15px] leading-5 font-bold">
          Código de su casa
        </label>
        <input
          ref={inputRef}
          // A new key per answer keeps what was typed after an error (React resets the form after the action).
          key={state.code ?? ""}
          defaultValue={state.code}
          onChange={() => viaRef.current && (viaRef.current.value = "")}
          id="code"
          name="code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder={`Ej. ${placeholder}`}
          aria-describedby={state.error ? "code-error code-help" : "code-help"}
          aria-invalid={Boolean(state.error)}
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3 font-mono text-[17px] tracking-[0.08em] uppercase aria-invalid:border-2 aria-invalid:border-danger"
        />
        <p id="code-help" className="text-[14px] leading-5 text-ink-muted">
          Viene impreso en la tarjeta que le entregó administración. O apunte la cámara del teléfono al código QR de la
          tarjeta: entra sin escribir.
        </p>
        {state.error ? (
          <p
            id="code-error"
            role="alert"
            className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger"
          >
            {state.error}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-md bg-terracotta px-6 text-[15px] font-bold text-surface hover:bg-terracotta-strong disabled:bg-sunken disabled:text-ink-muted"
      >
        {pending ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
