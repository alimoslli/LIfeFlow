"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { SignInOptions } from "@/components/auth/sign-in-options";
import { NewPasswordField } from "@/components/password-field";
import { FormError } from "@/components/ui/field";
import { SkyButton } from "@/components/skylings/sky-button";
import { login, signup, type AuthState } from "./actions";

const input =
  "h-[3.25rem] w-full rounded-[1.125rem] bg-surface px-4 ring-1 ring-border text-[0.9375rem] text-text shadow-soft placeholder:text-muted transition-shadow focus:shadow-lift focus:outline-none focus:ring-2 focus:ring-[var(--ring)]";

export function AuthForm({
  mode,
  next,
  apple = false,
  google = false,
  notice,
  email,
  invite,
  shell = false,
}: {
  mode: "login" | "signup";
  next?: string;
  apple?: boolean;
  google?: boolean;
  /** A message above the form (e.g. "Password changed. Sign in."). */
  notice?: { text: string; tone: "info" | "danger" };
  email?: string;
  /** Invite code from a friend's link (sign-up only). */
  invite?: string;
  /** Inside the iPhone app: Apple first, then the passkey, then Google, then email */
  shell?: boolean;
}) {
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === "login" ? login : signup, null);
  // The browser's time zone, written straight to the hidden input after hydration.
  const tzRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (tzRef.current) tzRef.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  }, []);
  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="mb-3">
        <h1 className="font-display text-[2.375rem] leading-[1.1] font-medium tracking-tight">
          {mode === "login" ? "Welcome back." : "Your skyling is waiting."}
        </h1>
        <p className="mt-2 text-[0.9375rem] text-muted">
          {mode === "login" ? "Sign in to see your day." : "Just an email and a password. You'll meet the skylings next."}
        </p>
      </div>
      {notice && !state?.error && (
        <p
          role={notice.tone === "danger" ? "alert" : "status"}
          className={
            notice.tone === "danger" ? "rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger" : "rounded-2xl bg-accent-soft px-4 py-3 text-sm text-text"
          }
        >
          {notice.text}
        </p>
      )}
      {state?.existing && state.email ? (
        // an email that already has an account: say so, with the way in right there (the email goes along)
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-2.5 text-sm text-danger">
          {state.error}{" "}
          <Link
            href={`/login?email=${encodeURIComponent(state.email.trim())}`}
            className="inline-flex min-h-11 items-center font-medium underline underline-offset-2"
          >
            Sign in with it
          </Link>
        </p>
      ) : (
        <FormError message={state?.error} />
      )}
      <SignInOptions mode={mode} apple={apple} google={google} next={next} invite={invite} shell={shell} />
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-text-2">Email</span>
        <input
          id="email"
          name="email"
          type="email"
          // "webauthn" lets the browser offer saved passkeys right in this field.
          autoComplete={mode === "login" ? "username webauthn" : "email"}
          required
          defaultValue={state?.email ?? email}
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-text-2">Password</span>
        {mode === "signup" ? (
          <NewPasswordField id="password" name="password" required minLength={10} maxLength={200} className={input} />
        ) : (
          <input id="password" name="password" type="password" autoComplete="current-password" required className={input} />
        )}
      </label>
      {mode === "login" && (
        <Link href="/forgot-password" className="-mt-1 self-end py-2 text-sm font-medium text-accent">
          Forgot password?
        </Link>
      )}
      <input ref={tzRef} type="hidden" name="timezone" defaultValue="UTC" />
      {mode === "signup" && (
        <p className="text-xs text-muted">
          By creating an account, you agree to the{" "}
          <Link href="/terms" className="underline underline-offset-2 hover:text-text">
            Terms of Use
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="underline underline-offset-2 hover:text-text">
            Privacy Policy
          </Link>
          .
        </p>
      )}
      {next && <input type="hidden" name="next" value={next} />}
      {invite && <input type="hidden" name="invite" value={invite} />}
      <SkyButton type="submit" loading={pending} skyling={mode === "login" ? "star" : "dawn"} className="mt-2 w-full justify-between pl-6">
        {mode === "login" ? "Sign in" : "Create account"}
      </SkyButton>
      <p className="mt-2 text-center text-sm text-muted">
        {mode === "login" ? "New here? " : "Already have an account? "}
        <Link href={mode === "login" ? "/signup" : "/login"} className="inline-flex min-h-11 items-center font-medium text-accent">
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
