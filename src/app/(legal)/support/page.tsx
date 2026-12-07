import type { Metadata } from "next";
import { siteUrl } from "@/lib/site-host";
import Link from "next/link";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  alternates: { canonical: "/support" },
  title: "Support",
  description: "How to reach us and how to delete your Skylings account.",
};

const SUPPORT_EMAIL = "support@skylingsapp.com";

export default function Support() {
  return (
    <>
      <h1>Support</h1>
      <p>Help with Skylings, in a few plain steps.</p>

      <h2>Reach us</h2>
      <p>
        Write to <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Tell us what happened and what you were doing, and we will answer by email.
      </p>

      <h2>Delete your account</h2>
      <p>You can do this yourself, any time, in the app:</p>
      <ol className="list-decimal pl-6">
        <li>Tap the gear at the top of the app.</li>
        <li>Open &quot;Privacy and your data&quot;.</li>
        <li>Find &quot;Delete account&quot; at the bottom.</li>
        <li>If you have a password, type it.</li>
        <li>Type DELETE in the box.</li>
        <li>Tap &quot;Delete my account&quot;.</li>
      </ol>
      <p>Can&apos;t sign in? Write to us from the email address on your account and we&apos;ll delete it for you.</p>
      <p>
        Deleting removes your account and everything in it, right away. It can&apos;t be undone. The one thing we keep is a one-way fingerprint of your email
        address, so the same address can&apos;t earn a second invite credit; it can&apos;t be turned back into your address. If you signed in with Apple, also
        remove Skylings in your Apple ID settings (Sign in with Apple).
      </p>

      <h2>Read more</h2>
      <ul>
        <li>
          <Link href="/privacy">Privacy Policy</Link>
        </li>
        <li>
          <Link href="/terms">Terms of Use</Link>
        </li>
      </ul>
    </>
  );
}
