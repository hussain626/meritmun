"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { ArrowRight } from "@/components/icons/ArrowRight";
import { Eye } from "@/components/icons/Eye";
import { EyeOff } from "@/components/icons/EyeOff";
import { signInDais, type DaisSignInState } from "@/lib/dais/actions";

const REASON_MESSAGES: Record<string, string> = {
  forbidden: "This account is not on a committee dais. Sign in with your dais account.",
  expired: "Your session has ended. Sign in again to get back to your committee.",
};

const fieldClass =
  "w-full rounded-full border border-gavel-line bg-gavel-field py-4 text-gavel-body text-gavel-fg placeholder:text-gavel-fg-muted/60 transition-colors duration-150 ease-out focus:border-gavel-primary focus:outline-none focus:ring-1 focus:ring-gavel-primary";

const primaryButton =
  "mt-2 inline-flex w-full items-center justify-center gap-2 rounded-full bg-gavel-primary px-6 py-4 text-gavel-label text-gavel-on-primary transition-opacity duration-150 ease-out hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary disabled:cursor-wait disabled:opacity-75";

type SignInFormProps = {
  configured: boolean;
  nextPath: string;
  reason?: string;
  helpEmail: string;
};

export function SignInForm({ configured, nextPath, reason, helpEmail }: SignInFormProps) {
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [state, formAction, pending] = useActionState<DaisSignInState, FormData>(
    signInDais,
    null,
  );
  const message = state?.message ?? (reason ? REASON_MESSAGES[reason] : null);

  if (!configured) {
    return (
      <div className="flex flex-col gap-4">
        <p className="rounded-sm bg-gavel-feedback px-4 py-2 text-gavel-body text-gavel-feedback-fg">
          Supabase is not configured, so the portal runs in demo mode as a
          Committee Director.
        </p>
        <Link href="/dais" className={primaryButton}>
          Continue in demo mode
          <ArrowRight className="size-4.5" />
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="next" value={nextPath} />

      <label className="flex w-full flex-col gap-1">
        <span className="text-gavel-label text-gavel-fg">Email</span>
        <input
          type="email"
          name="email"
          autoComplete="username"
          placeholder="chair.unsc@meritmun.org"
          className={`${fieldClass} px-6`}
        />
      </label>

      <div className="flex w-full flex-col gap-1">
        <label htmlFor="dais-password" className="text-gavel-label text-gavel-fg">
          Password
        </label>
        <div className="relative flex items-center">
          <input
            id="dais-password"
            type={isPasswordVisible ? "text" : "password"}
            name="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            className={`${fieldClass} pr-12 pl-6`}
          />
          <button
            type="button"
            onClick={() => setIsPasswordVisible((visible) => !visible)}
            aria-label={isPasswordVisible ? "Hide password" : "Show password"}
            className="absolute right-4 grid size-8 place-items-center rounded-full text-gavel-fg-muted hover:text-gavel-fg focus-visible:outline-2 focus-visible:outline-gavel-primary"
          >
            {isPasswordVisible ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <label className="inline-flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            name="remember"
            defaultChecked
            className="size-4 rounded-xs accent-gavel-primary"
          />
          <span className="text-gavel-body text-gavel-fg-muted">Keep me signed in</span>
        </label>
        <a
          href={`mailto:${helpEmail}?subject=MERITMUNGavel%20Dais%20Access`}
          className="rounded-xs text-gavel-label-sm text-gavel-fg-muted underline underline-offset-4 transition-colors duration-150 hover:text-gavel-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gavel-primary"
        >
          Forgot password?
        </a>
      </div>

      {message ? (
        <p
          role="alert"
          className="rounded-sm bg-gavel-feedback px-4 py-2 text-gavel-body text-gavel-feedback-fg"
        >
          {message}
        </p>
      ) : null}

      <button type="submit" disabled={pending} className={primaryButton}>
        {pending ? (
          <>
            <span
              aria-hidden="true"
              className="size-4.5 animate-spin rounded-full border-2 border-current border-t-transparent"
            />
            Signing in
          </>
        ) : (
          <>
            Sign in
            <ArrowRight className="size-4.5" />
          </>
        )}
      </button>
    </form>
  );
}
