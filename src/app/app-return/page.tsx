import type { Metadata } from "next";

export const metadata: Metadata = { title: "Back to Skylings", robots: { index: false } };

/**
 * The system browser sheet ends here after Google's sign-in. The app's own sign-in session intercepts this address and takes the code
 * (docs/ios-build.md); in an ordinary browser nothing happens with it, which is why the code means nothing without the app's verifier.
 */
export default async function AppReturnPage({ searchParams }: { searchParams: Promise<{ code?: string; error?: string }> }) {
  const { code, error } = await searchParams;
  const ok = typeof code === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(code);
  const message =
    error === "two-step"
      ? "This account uses two-step sign-in. Sign in with your email and password or a passkey instead."
      : error === "link"
        ? "That email already has an account. Sign in with your password first, then link Google in Settings."
        : ok
          ? "You can close this window and go back to the app."
          : "Close this window and try again.";
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-[1.5rem] font-medium">{ok ? "Signed in" : "Sign in didn't finish"}</h1>
      <p className="text-sm text-text-2">{message}</p>
    </main>
  );
}
