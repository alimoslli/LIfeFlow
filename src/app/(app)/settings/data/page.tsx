import type { Metadata } from "next";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { hasApplePro } from "@/server/billing";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { hideMoneyLabels, MONEY_TRASH_KINDS } from "@/server/auth/money-writes";
import { listTrash } from "@/server/services/trash";
import { DeletedSection } from "./deleted-section";
import { getDb } from "@/server/db/client";
import { accountHasPassword, appleAccessNotRevocable } from "@/server/services/accounts";
import { deleteAccountAction } from "../actions";
import { SettingsHeader } from "../settings-header";
import { PixelIcon } from "@/components/pixel/pixel-icon";

export const metadata: Metadata = { title: "Privacy and your data" };

export default async function DataSettings() {
  const user = await requireUser({ account: true });
  const withPassword = await accountHasPassword(getDb(), user.id);
  const applePro = hasApplePro(user);
  const appleLeft = await appleAccessNotRevocable(getDb(), user.id);
  // Recently deleted lives here now (it was its own page; owner's page map 2026-11-10).
  const trash = await withCurrentUser(async (s, u) => ({ items: await listTrash(s), tz: u.timezone }), { account: true });
  // while Money is locked a deleted spend or money goal shows no name (restoring one needs an unlock anyway)
  if (trash.items.some((i) => MONEY_TRASH_KINDS.has(i.kind)) && (await moneyLocked(user))) trash.items = hideMoneyLabels(trash.items);
  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="Privacy and your data" />
      <Card className="p-5">
        <h2 className="font-medium">Export your data</h2>
        <p className="mt-1 text-sm text-text-2">A copy of everything Skylings keeps about you.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="/api/export" className="lf-sb lf-sb-sun lf-sb-sm">
            <PixelIcon name="download" className="h-4 w-4" /> Download my data
          </a>
          <a href="/api/export?format=transactions.csv" className="lf-sb lf-sb-app lf-sb-sm">
            Transactions (CSV)
          </a>
        </div>
      </Card>
      <DeletedSection items={trash.items} tz={trash.tz} />
      <Card className="p-5">
        <h2 className="font-medium">Your privacy</h2>
        <p className="mt-1 text-sm text-text-2">
          Your data is private to you, encrypted where it matters, and never used to train shared models. Read the{" "}
          <a href="/privacy" className="text-accent underline underline-offset-2">
            Privacy Policy
          </a>{" "}
          and{" "}
          <a href="/terms" className="text-accent underline underline-offset-2">
            Terms
          </a>
          .
        </p>
      </Card>
      <Card className="border-danger/30 p-5">
        <h2 className="font-medium text-danger">Delete account</h2>
        <p className="mt-1 text-sm text-text-2">
          Deletes your account and everything in it, except a one-way fingerprint of your email address, kept so the same address can&apos;t earn a second
          invite credit. This can&apos;t be undone.
        </p>
        {appleLeft && (
          <p className="mt-2 text-sm text-text-2" data-testid="apple-remove-line">
            You signed in with Apple, so also remove Skylings in your Apple ID settings (Sign in with Apple).
          </p>
        )}
        {applePro && (
          <p className="mt-2 text-sm text-text-2" data-testid="apple-subscription-line">
            Your subscription is through Apple. Cancel it in your Apple ID settings, or Apple keeps charging you.
          </p>
        )}
        <ActionForm action={deleteAccountAction} className="mt-4 max-w-sm">
          {withPassword && (
            <Field label="Password" htmlFor="del-pw">
              <Input id="del-pw" name="password" type="password" required autoComplete="current-password" />
            </Field>
          )}
          <Field label='Type "DELETE" to confirm' htmlFor="del-c">
            <Input id="del-c" name="confirm" required />
          </Field>
          <SubmitButton variant="danger" className="self-start">
            Delete my account
          </SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
