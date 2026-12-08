import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isShellAgent } from "@/lib/shell-route";
import { appleConfig } from "@/server/auth/apple";
import { getSessionUser } from "@/server/auth/current-user";
import { googleSignInConfig } from "@/server/auth/google-signin";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: true } };

const ERRORS: Record<string, string> = {
  "apple-unavailable": "Sign in with Apple isn't set up on this server yet. Use your email and password.",
  "apple-expired": "That Sign in with Apple attempt expired. Please try again.",
  "apple-failed": "Sign in with Apple didn't work. Please try again, or use your email and password.",
  "google-unavailable": "Sign in with Google isn't available yet. Use your email and password.",
  "google-expired": "That Sign in with Google attempt expired. Please try again.",
  "google-failed": "Sign in with Google didn't work. Please try again, or use your email and password.",
  "google-two-step": "This account uses two-step sign-in, so Google can't sign it in here. Use your email and password or a passkey.",
  "google-link": "That email already has an account. Sign in with your email and password, then link Google in Settings.",
  "rate-limited": "Too many attempts. Please wait a few minutes and try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; link?: string; email?: string; error?: string; reset?: string }>;
}) {
  if (await getSessionUser()) redirect("/");
  const { next, link, email, error, reset } = await searchParams;
  const notice =
    link === "apple" || link === "google"
      ? {
          text: `You already have an account with this email. Sign in once to link Sign in with ${link === "apple" ? "Apple" : "Google"} to it.`,
          tone: "info" as const,
        }
      : reset
        ? { text: "Your password was changed and you were signed out everywhere. Sign in with the new password.", tone: "info" as const }
        : error && ERRORS[error]
          ? { text: ERRORS[error], tone: "danger" as const }
          : undefined;
  return (
    <AuthForm
      mode="login"
      shell={isShellAgent((await headers()).get("user-agent"))}
      next={next}
      apple={!!appleConfig()}
      google={!!googleSignInConfig()}
      notice={notice}
      // linking Apple or Google, or coming from sign-up with an email that already has an account: the email is filled in
      email={email?.slice(0, 254)}
    />
  );
}
