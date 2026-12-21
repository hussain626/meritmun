"use client";

import { useActionState } from "react";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { signInDelegate, type DelegateSignInState } from "@/lib/delegate/actions";

/** `demoCode` is a sample ID, given only when the site runs without a database. */
export function DelegateSignInForm({ demoCode }: { demoCode: string | null }) {
  const [state, formAction, pending] = useActionState<DelegateSignInState, FormData>(
    signInDelegate,
    null,
  );

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <label className="flex w-full flex-col gap-1">
        <span className="text-gavel-label text-gavel-fg">Delegate ID</span>
        <input
          // Remounts after a failed attempt, so the typed ID stays in the field.
          key={state?.code ?? ""}
          type="text"
          name="code"
          defaultValue={state?.code ?? ""}
          autoComplete="username"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          aria-invalid={state ? true : undefined}
          aria-describedby={state ? "delegate-signin-error" : undefined}
          className="w-full rounded-full border border-gavel-line bg-gavel-field px-6 py-4 font-(family-name:--font-source-code) text-[18px]/[24px] tracking-[0.2em] text-gavel-fg uppercase transition-colors duration-150 ease-out focus:border-gavel-primary focus:ring-1 focus:ring-gavel-primary focus:outline-none"
        />
      </label>

      {demoCode && (
        <p className="text-gavel-body text-gavel-fg-muted">
          Demo mode: sign in with <strong className="text-gavel-fg">{demoCode}</strong>.
        </p>
      )}

      {state && (
        <p
          id="delegate-signin-error"
          role="alert"
          className="rounded-sm bg-gavel-feedback px-4 py-2 text-gavel-body text-gavel-feedback-fg"
        >
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gavel-primary px-6 py-4 text-gavel-label text-gavel-on-primary transition-opacity duration-150 ease-out hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary disabled:cursor-wait disabled:opacity-75"
      >
        {pending ? "Signing in…" : "Sign in"}
        {!pending && <ArrowRight className="size-4.5" />}
      </button>
    </form>
  );
}
