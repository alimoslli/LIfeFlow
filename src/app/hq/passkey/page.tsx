import { requireAdmin } from "@/server/auth/require-admin";
import { AddHqPasskey } from "./add-hq-passkey";

export const dynamic = "force-dynamic";

/**
 * The owner's first visit to Headquarters after the domain move (docs/backlog/2026-12-07-rename-and-domain-move.md, stage 2):
 * he came in through the hand-off, so this adds the passkey for the new ID on this address. Owner only (requireAdmin, like every
 * HQ page); on the app address and the website /hq does not exist.
 */
export default async function HqPasskeyPage() {
  await requireAdmin();
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-semibold">Add Face ID for Headquarters</h1>
      <p className="text-sm opacity-80">
        A passkey made for the old address does not work here. Add one for this address, then use Add to Home Screen to keep Headquarters on your phone. Already
        did? Skip.
      </p>
      <AddHqPasskey />
    </div>
  );
}
