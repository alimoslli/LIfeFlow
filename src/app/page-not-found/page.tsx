import { notFound } from "next/navigation";

/**
 * Where the iPhone app's proxy sends an address that doesn't exist there (/admin, /hq, /settings/mac; proxy.ts `shellRoute`). A
 * rewrite's own status doesn't survive to the response, so this page answers with a real 404 and the app's not-found page.
 */
export default function PageNotFound() {
  notFound();
}
