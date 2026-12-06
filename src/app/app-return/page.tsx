import type { Metadata } from "next";
import { appSchemeUrl } from "@/server/auth/app-connect";
import { AppReturn } from "./app-return";

export const metadata: Metadata = { title: "Back to LifeFlow", robots: { index: false } };

/** The system browser sheet ends here after Google's sign-in and hands the one-time code to the app (docs/ios-build.md). */
export default async function AppReturnPage({ searchParams }: { searchParams: Promise<{ code?: string; error?: string }> }) {
  const { code, error } = await searchParams;
  const valid = typeof code === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(code);
  const message =
    error === "two-step"
      ? "This account uses two-step sign-in. Sign in with your email and password or a passkey instead."
      : error === "link"
        ? "That email already has a LifeFlow account. Sign in with your password first, then link Google in Settings."
        : null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      {valid ? (
        <AppReturn url={appSchemeUrl(code)} />
      ) : (
        <>
          <h1 className="font-display text-[1.5rem] font-medium">Sign in didn&apos;t finish</h1>
          <p className="text-sm text-text-2">{message ?? "Close this window and try again."}</p>
        </>
      )}
    </main>
  );
}
