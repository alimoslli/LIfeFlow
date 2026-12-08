import Link from "next/link";
import { cookies } from "next/headers";
import { NotFoundBack } from "./not-found-back";

/**
 * Any page that isn't there, in the app's own look (the owner's audit, 2026-12-08: a bare "Not found" and a blue underlined link were
 * dead ends inside the iPhone app): the round pixel-arrow back button, the way on in the sun button, no blue underline.
 */
export default async function NotFound() {
  const signedIn = (await cookies()).has("bf_session");
  return (
    <div className="mx-auto min-h-dvh max-w-md px-5 pt-[max(1rem,var(--lf-inset-top,0px))]">
      <div className="flex h-12 items-center">
        <NotFoundBack fallback="/" />
      </div>
      <div className="mt-16 text-center">
        <p className="font-display text-6xl font-medium text-accent">404</p>
        <h1 className="mt-2 text-lg font-medium">We couldn&apos;t find that page</h1>
        <p className="mt-1 text-sm text-muted">It may have been deleted, or it belongs to a different account.</p>
        <Link href="/" className="lf-sb lf-sb-sun lf-sb-sm mt-6 inline-flex">
          {signedIn ? "Go to Today" : "Back to the start"}
        </Link>
      </div>
    </div>
  );
}
