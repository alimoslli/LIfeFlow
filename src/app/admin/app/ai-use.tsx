import Link from "next/link";
import { getDb } from "@/server/db/client";
import { safe, usage, voiceModels } from "@/server/services/admin";
import { Card } from "@/components/ui/surface";
import { Failed } from "../format";
import { Head } from "../head";
import { PageSection } from "../ui";

const minutes = (secs: number) => `${Math.round(secs / 60)} min`;

/** Who is using the assistant this month, against the testing limits. Moved here from the old overview. */
export async function AiUseSection() {
  const use = await safe("usage", () => usage(getDb()));
  const models = await safe("voice-models", () => voiceModels(getDb()));
  return (
    <PageSection id="ai-use" title="AI use" sub={use.ok && use.data.testing ? "Testing limits are on (paid plans are off)." : undefined}>
      <Card className="p-5">
        <Head title="This month" />
        {use.ok ? (
          <>
            {use.data.testing && (
              <p className="mt-2 text-sm text-text-2">
                Each person: {use.data.limits.messagesPerDay} messages a day ({use.data.limits.messagesPerMonth} a month, at most $
                {use.data.limits.assistantDollarsPerMonth} of AI) and {use.data.limits.voiceMinutesPerDay} minutes of talking a day (
                {use.data.limits.voiceMinutesPerMonth} a month, one call up to {use.data.limits.voiceCallMinutes} min). Your account isn&apos;t limited.
              </p>
            )}
            <p className="mt-2 text-sm text-text-2" data-testid="ai-pricing">
              {use.data.pricing.dollarsCounting
                ? "Dollar limits and the company ceilings count only work that has a price set. No price is set for: "
                : "No prices are set, so the dollar limits and the company ceilings aren't counting yet. Work is held to the counted limits only. No price is set for: "}
              {use.data.pricing.unpriced.join(", ")}.
            </p>
            <p className="mt-2 text-sm text-text-2">
              {use.data.messagesToday} messages and {minutes(use.data.voiceSecondsToday)} of talking today.
            </p>
            {use.data.people.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No AI use yet this month.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border border-t border-border">
                {use.data.people.slice(0, 8).map((p) => (
                  <li key={p.userId}>
                    <Link href={`/admin/users/${p.userId}`} className="flex min-h-11 items-center justify-between gap-3 py-3">
                      <span className="min-w-0 truncate text-[0.9375rem]">{p.email ?? "Deleted account"}</span>
                      <span className="tabular shrink-0 text-sm text-text-2">
                        {Math.min(p.messagesMonth, use.data.limits.messagesPerMonth)} msgs ·{" "}
                        {minutes(Math.min(p.voiceSecondsMonth, use.data.limits.voiceMinutesPerMonth * 60))} talking
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="mt-3 text-sm text-danger">{Failed()}</p>
        )}
      </Card>
      <Card className="mt-4 p-5" data-testid="voice-models">
        <Head title="Live voice by model, last 7 days" />
        {!models.ok ? (
          <p className="mt-3 text-sm text-danger">{Failed()}</p>
        ) : models.data.length === 0 ? (
          <p className="mt-3 text-sm text-muted">No calls yet.</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {models.data.map((m) => (
              <li key={m.model} className="text-sm" data-model={m.model}>
                <p className="break-all font-medium">{m.model}</p>
                <p className="tabular text-text-2">
                  {m.calls} calls · {m.talkMinutes} min talk · {m.failed} ended on an error
                </p>
                <p className="tabular text-text-2">
                  {m.costDollars == null ? "Not measured" : `$${m.costDollars.toFixed(2)}${m.allPriced ? "" : " (priced calls only)"}`}
                  {" · "}
                  {m.perMinute == null ? "Not measured per minute" : `$${m.perMinute.toFixed(3)} a talk minute`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </PageSection>
  );
}
