import { cookies } from "next/headers";
import { Badge } from "@/components/ui/surface";
import { SubmitButton } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Empty, Section } from "@/components/hq/cards";
import { ClearOnce } from "@/components/hq/copy-open";
import { ControlsForm, DelegationsForm } from "@/components/hq/marketing";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import { EMPLOYEES, employee, USAGE_PLAN } from "@/server/hq/team";
import { CONTROLS, KEY_ROLE, RULES } from "@/server/hq/wording";
import { budgets, listConsequences, pauseState, spendThisMonth, type SpendTotals } from "@/server/services/hq-rules";
import { budgetAction, pauseAction, resumeAction } from "@/app/hq/actions";
import type { Chat } from "@/server/hq/types";
import { listChats, listHqKeys } from "@/server/services/hq";
import { getControls } from "@/server/services/hq-marketing";
import { safe } from "@/server/services/admin";
import { Failed, adminTz, fmt } from "../../format";
import { AdminTitle, Notice } from "../../ui";
import { createConnectorAction, createKeyAction, importSeedAction, revokeConnectorAction, removeChatAction, revokeKeyAction, saveChatAction } from "../actions";
import { NEW_CONNECTOR_COOKIE, NEW_KEY_COOKIE } from "../shared";
import { connectorStatus, connectorUrl } from "@/server/services/hq-connector";

const RoleSelect = ({ id, value }: { id: string; value: string | null }) => (
  <Select id={id} name="role" defaultValue={value ?? ""}>
    <option value="">No one yet</option>
    {EMPLOYEES.filter((e) => e.ownChat).map((e) => (
      <option key={e.role} value={e.role}>
        {e.title}
      </option>
    ))}
  </Select>
);

function ChatForm({ chat }: { chat: Chat }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3.5">
      <form action={saveChatAction} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="id" value={chat.id} />
        <Field label="Title" htmlFor={`c-title-${chat.id}`}>
          <Input id={`c-title-${chat.id}`} name="title" defaultValue={chat.title} maxLength={120} required />
        </Field>
        <Field label="Belongs to" htmlFor={`c-role-${chat.id}`}>
          <RoleSelect id={`c-role-${chat.id}`} value={chat.role} />
        </Field>
        <Field label="Branch" htmlFor={`c-branch-${chat.id}`}>
          <Input id={`c-branch-${chat.id}`} name="branch" defaultValue={chat.branch ?? ""} maxLength={160} />
        </Field>
        <label className="flex min-h-11 items-center gap-2.5 text-sm text-text-2 sm:self-end">
          <input type="checkbox" name="isPrimary" defaultChecked={chat.isPrimary} className="h-5 w-5 accent-[var(--accent)]" />
          Their main chat
        </label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <SubmitButton size="sm" pendingText="Saving…">
            Save chat
          </SubmitButton>
          <span className="min-w-0 truncate text-xs text-muted">Session {chat.id}</span>
        </div>
      </form>
      <form action={removeChatAction} className="mt-1">
        <input type="hidden" name="id" value={chat.id} />
        <SubmitButton variant="ghost" size="sm" pendingText="Removing…">
          Remove from HQ
        </SubmitButton>
      </form>
    </div>
  );
}

const dollars = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** A head's month in one line: what it spent (and set aside), against its budget if it has one. */
const spendLine = (spent: SpendTotals | undefined, cap: number | undefined) =>
  `${spent ? `${dollars(spent.usedCents + spent.heldCents)} this month` : "Nothing spent this month"}${cap != null ? ` of ${dollars(cap)}` : " · no limit"}`;

/** Chats, HQ keys, the weekly usage plan and what isn't connected yet. */
export default async function HqSettings({ searchParams }: { searchParams: Promise<{ done?: string; error?: string; ruled?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const db = getDb();
  const [chats, keys, controls, rules, connector] = await Promise.all([
    safe("hq-chats", () => listChats(db)),
    safe("hq-keys", () => listHqKeys(db)),
    safe("hq-controls", () => getControls(db)),
    safe("hq-rules", async () => {
      const [p, b, s, log] = await Promise.all([pauseState(db), budgets(db), spendThisMonth(db), listConsequences(db, { limit: 10 })]);
      return { pauses: p, budgets: b, spend: s, log };
    }),
    safe("hq-connector", () => connectorStatus(db)),
  ]);
  const tz = await adminTz();
  const newKey = (await cookies()).get(NEW_KEY_COOKIE)?.value ?? null;
  const newSecret = (await cookies()).get(NEW_CONNECTOR_COOKIE)?.value ?? null;
  const newConnector = newSecret ? connectorUrl(newSecret) : null;

  return (
    <div className="flex flex-col gap-5">
      <AdminTitle title="HQ settings" sub="How the team runs, chats, keys and the weekly plan." />
      <Notice done={sp.done ?? sp.ruled} error={sp.error} />

      <Section title="Pause and budgets" sub="The rulebook, kept by the server. A paused head can still read and check in; nothing it has is lost.">
        {!rules.ok ? (
          <Empty>{Failed()}</Empty>
        ) : (
          <div className="flex flex-col gap-4">
            <form action={rules.data.pauses.company ? resumeAction : pauseAction} className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-text-2">{rules.data.pauses.company ? RULES.everyoneHoldingLine : "Everyone can work."}</p>
              <input type="hidden" name="who" value="everyone" />
              <input type="hidden" name="back" value="settings" />
              <SubmitButton variant={rules.data.pauses.company ? "primary" : "secondary"} size="sm" pendingText="Saving…">
                {rules.data.pauses.company ? CONTROLS.everyoneCarryOn : CONTROLS.pauseAll}
              </SubmitButton>
            </form>
            <ul className="lf-tiles grid gap-2">
              {EMPLOYEES.map((e) => {
                const spent = rules.data.spend[e.role];
                const cap = rules.data.budgets[e.role];
                return (
                  <li key={e.role} className="rounded-2xl bg-surface-2 p-3">
                    <form action={budgetAction} className="flex flex-wrap items-end gap-3">
                      <input type="hidden" name="role" value={e.role} />
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="text-sm font-medium text-text">
                          {e.title} {rules.data.pauses.agents[e.role] && <Badge tone="danger">{RULES.holdingLine}</Badge>}
                        </p>
                        <p className="text-xs text-muted">{spendLine(spent, cap)}</p>
                      </div>
                      <Field label="A month, in dollars" htmlFor={`b-${e.role}`} className="basis-36">
                        <Input
                          id={`b-${e.role}`}
                          name="dollars"
                          inputMode="numeric"
                          defaultValue={cap != null ? String(cap / 100) : ""}
                          placeholder="No limit"
                          maxLength={8}
                        />
                      </Field>
                      <SubmitButton variant="secondary" size="sm" pendingText="Saving…">
                        Save
                      </SubmitButton>
                    </form>
                  </li>
                );
              })}
            </ul>
            <div>
              <p className="text-sm font-medium text-text">Slips, newest first</p>
              {rules.data.log.length ? (
                <ul className="lf-tiles mt-2 grid gap-2" data-testid="hq-slips-log">
                  {rules.data.log.map((c) => (
                    <li key={c.id} className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">
                      <span className="font-medium">{c.role ? employee(c.role).title : "A shared key"}</span>: {c.detail}{" "}
                      <span className="text-xs text-muted">
                        {c.step} · {fmt(c.createdAt, tz)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No slips yet.</Empty>
              )}
            </div>
          </div>
        )}
      </Section>

      <Section title="How the team runs" sub="Read by every round before it starts.">
        {controls.ok ? <ControlsForm c={controls.data} tz={tz} /> : <Empty>{Failed()}</Empty>}
      </Section>

      <Section title="What your COO can decide" sub="Small calls it makes for you and tells you about in its brief.">
        {controls.ok ? <DelegationsForm c={controls.data} /> : <Empty>{Failed()}</Empty>}
      </Section>

      <Section title="Chats" sub="Which real Claude Code chat belongs to which employee. HQ only links to them.">
        <div className="flex flex-col gap-3">
          {!chats.ok ? (
            <Empty>{Failed()}</Empty>
          ) : chats.data.length ? (
            <>
              {chats.data.some((c) => c.role) && chats.data.filter((c) => c.role).map((c) => <ChatForm key={c.id} chat={c} />)}
              {chats.data.some((c) => !c.role) && (
                <>
                  <p className="mt-2 text-sm font-medium text-text">Not assigned yet (newest first)</p>
                  {chats.data
                    .filter((c) => !c.role)
                    .map((c) => (
                      <ChatForm key={c.id} chat={c} />
                    ))}
                </>
              )}
            </>
          ) : (
            <Empty>No chats added yet.</Empty>
          )}
        </div>
        <form action={importSeedAction} className="mt-4 flex flex-wrap items-center gap-3 border-t border-border/60 pt-4">
          <SubmitButton variant="secondary" size="sm" pendingText="Importing…">
            Import the starting list
          </SubmitButton>
          <span className="min-w-0 text-xs text-muted">Adds the real chats, missions and approvals from the handover. Safe to press twice.</span>
        </form>
        <form action={saveChatAction} className="mt-4 grid gap-3 border-t border-border/60 pt-4 sm:grid-cols-2">
          <p className="text-sm font-medium text-text sm:col-span-2">Add a chat by its session id</p>
          <Field label="Session id" htmlFor="n-id" hint="The last part of the chat's address, like session_01Abc…">
            <Input id="n-id" name="id" required maxLength={120} placeholder="session_…" autoComplete="off" />
          </Field>
          <Field label="Title" htmlFor="n-title">
            <Input id="n-title" name="title" maxLength={120} placeholder="LF Main" />
          </Field>
          <Field label="Belongs to" htmlFor="n-role">
            <RoleSelect id="n-role" value={null} />
          </Field>
          <Field label="Branch (optional)" htmlFor="n-branch">
            <Input id="n-branch" name="branch" maxLength={160} />
          </Field>
          <label className="flex min-h-11 items-center gap-2.5 text-sm text-text-2">
            <input type="checkbox" name="isPrimary" className="h-5 w-5 accent-[var(--accent)]" />
            Their main chat
          </label>
          <div className="sm:col-span-2">
            <SubmitButton pendingText="Adding…">Add chat</SubmitButton>
          </div>
        </form>
      </Section>

      <Section
        title="Connect Claude"
        sub="One private link lets Claude Duet read HQ (and leave notes for the COO). It can't approve, merge or change anything else."
      >
        {newConnector && (
          <div className="mb-4 rounded-2xl bg-accent-soft p-3.5" role="status">
            <p className="text-sm font-medium text-text">Your connector link. It is shown once: copy it now and paste it into Claude.</p>
            <p data-testid="hq-new-connector" className="mt-1.5 rounded-xl bg-surface px-3 py-2 font-mono text-[0.8125rem] break-all text-text select-all">
              {newConnector}
            </p>
            <ClearOnce url="/admin/hq/key-seen" />
          </div>
        )}
        {connector.ok && connector.data ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-2">
              Connected link made {fmt(connector.data.createdAt, tz)} ·{" "}
              {connector.data.lastUsedAt ? `last used ${fmt(connector.data.lastUsedAt, tz)}` : "never used"}
            </p>
            <div className="flex gap-2">
              <form action={createConnectorAction}>
                <SubmitButton variant="secondary" size="sm" pendingText="Replacing…">
                  Make a new link
                </SubmitButton>
              </form>
              <form action={revokeConnectorAction}>
                <SubmitButton variant="secondary" size="sm" pendingText="Revoking…">
                  Revoke
                </SubmitButton>
              </form>
            </div>
          </div>
        ) : connector.ok ? (
          <form action={createConnectorAction} className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-text-2">No link yet. Claude can&apos;t read HQ.</p>
            <SubmitButton pendingText="Creating…">Connect Claude</SubmitButton>
          </form>
        ) : (
          <Empty>{Failed()}</Empty>
        )}
      </Section>

      <Section title="HQ keys" sub="Chats use a key to report in. Keep it as a secret on the cloud environment, never in a chat.">
        {newKey && (
          <div className="mb-4 rounded-2xl bg-accent-soft p-3.5" role="status">
            <p className="text-sm font-medium text-text">Your new key. It is shown once: copy it now.</p>
            <p data-testid="hq-new-key" className="mt-1.5 rounded-xl bg-surface px-3 py-2 font-mono text-[0.8125rem] break-all text-text select-all">
              {newKey}
            </p>
            <ClearOnce url="/admin/hq/key-seen" />
          </div>
        )}
        {!keys.ok ? (
          <Empty>{Failed()}</Empty>
        ) : keys.data.length ? (
          <ul className="flex flex-col divide-y divide-border/60">
            {keys.data.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text">
                    {k.name} {k.revokedAt && <Badge tone="danger">Revoked</Badge>}
                  </p>
                  <p className="text-xs text-muted">{k.role ? `Used by ${employee(k.role).title}` : k.speaksForChat ? KEY_ROLE.byChat : KEY_ROLE.any}</p>
                  <p className="text-xs text-muted">
                    Created {fmt(k.createdAt, tz)} · {k.lastUsedAt ? `last used ${fmt(k.lastUsedAt, tz)}` : "never used"}
                  </p>
                </div>
                {!k.revokedAt && (
                  <form action={revokeKeyAction}>
                    <input type="hidden" name="id" value={k.id} />
                    <SubmitButton variant="secondary" size="sm" pendingText="Revoking…">
                      Revoke
                    </SubmitButton>
                  </form>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No keys yet.</Empty>
        )}
        <form action={createKeyAction} className="mt-4 flex flex-wrap items-end gap-3 border-t border-border/60 pt-4">
          <Field label="Key name" htmlFor="k-name" className="min-w-0 flex-1 basis-48">
            <Input id="k-name" name="name" required minLength={2} maxLength={60} placeholder="Cloud environment" />
          </Field>
          <Field label={KEY_ROLE.label} htmlFor="k-role" className="min-w-0 flex-1 basis-48">
            <Select id="k-role" name="role" defaultValue="">
              <option value="">{KEY_ROLE.any}</option>
              {EMPLOYEES.map((e) => (
                <option key={e.role} value={e.role}>
                  {e.title}
                </option>
              ))}
            </Select>
          </Field>
          <SubmitButton pendingText="Creating…">Create key</SubmitButton>
        </form>
      </Section>

      <Section title="The weekly usage plan">
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-text-2">
          <li>
            Aim to use {USAGE_PLAN.targetLow}–{USAGE_PLAN.target}% of your Claude week on automated work. Never more than {USAGE_PLAN.ceiling}%.
          </li>
          <li>
            Split: engineering and research {USAGE_PLAN.split.engineering}%, marketing {USAGE_PLAN.split.marketing}%, a reserve of {USAGE_PLAN.split.reserve}%.
          </li>
          <li>
            How it is measured: each round records your weekly usage meter at its start and end, and the difference is that round&apos;s share. The meter covers
            your whole account, including your own chats, and only updates after replies.
          </li>
          <li>It is a guide, not a hard cap: a step already running finishes. No new round starts once rounds have used {USAGE_PLAN.target}%.</li>
        </ul>
      </Section>

      <Section title="Connections">
        <p className="text-sm text-text-2">Marketing numbers come from Metricool. Connect each network there; HQ only shows what the team reports.</p>
      </Section>
    </div>
  );
}
