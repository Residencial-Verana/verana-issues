"use client";

import { useActionState } from "react";
import { signInStaff, type SignInState } from "./actions";

export function StaffForm() {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInStaff, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="text-[15px] leading-5 font-bold">
          Correo
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          key={state.email ?? ""}
          defaultValue={state.email}
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3"
        />
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="password" className="text-[15px] leading-5 font-bold">
          Contraseña
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          className="min-h-12 rounded-sm border border-line-strong bg-sunken px-3"
        />
      </div>
      {state.error ? (
        <p role="alert" className="rounded-sm bg-danger-tint px-3 py-2 text-[15px] leading-[22px] text-danger">
          {state.error}
        </p>
      ) : null}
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
