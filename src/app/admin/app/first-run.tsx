import { Card } from "@/components/ui/surface";
import { getDb } from "@/server/db/client";
import { safe } from "@/server/services/admin";
import { firstRunStats } from "@/server/services/first-run-timing";
import { Failed } from "../format";
import { Head } from "../head";
import { PageSection, Tile } from "../ui";

const STEP_WORDS: Record<string, string> = {
  meet: "Meeting the skylings",
  about: "About you",
  connect: "Picking a connection",
  landed: "The proof line",
  curious: "The curious questions",
  ask: "Answering them",
  you: "Name and week",
  read: "Before reading the sky",
  learn: "Reading the sky",
  idea: "The first thing done",
  notify: "The notifications ask",
};

const secs = (n: number | null) => (n == null ? "–" : n < 60 ? `${n}s` : `${Math.floor(n / 60)}m ${String(n % 60).padStart(2, "0")}s`);

/** How fast the first run is, in numbers only (first-run spec B7): seconds to the proof line, and where people stop. */
export async function FirstRunSection() {
  const r = await safe("first-run", () => firstRunStats(getDb()));
  return (
    <PageSection
      id="first-run"
      title="First run"
      sub="Seconds from the first Today load to the proof line (target: under 90), and where people stop. Numbers only."
    >
      {r.ok ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Tile
              label="Median to the proof"
              value={secs(r.data.medianSecs)}
              sub={r.data.proofs ? `${r.data.proofs} of ${r.data.started} got there` : "Nobody yet"}
            />
            <Tile label="Slowest tenth" value={secs(r.data.p90Secs)} />
            <Tile label="Within 90 seconds" value={r.data.within90 == null ? "–" : `${r.data.within90}%`} />
            <Tile label="Finished setup" value={r.data.finished} sub={r.data.started ? `of ${r.data.started} who started` : undefined} />
          </div>
          <Card className="p-5">
            <Head title="Where people stop" subtitle="Still in setup an hour after it opened, by the last step they reached." />
            {r.data.stoppedAt.length === 0 ? (
              <p className="mt-3 text-sm text-muted">Nobody is stuck right now.</p>
            ) : (
              <ul className="mt-2 divide-y divide-border">
                {r.data.stoppedAt.map((s) => (
                  <li key={s.step} className="flex min-h-11 items-center justify-between gap-3 py-3">
                    <span className="text-[0.9375rem]">{STEP_WORDS[s.step] ?? s.step}</span>
                    <span className="tabular text-sm font-medium">{s.n}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      ) : (
        <Card className="p-5">
          <p className="text-sm text-danger">{Failed()}</p>
        </Card>
      )}
    </PageSection>
  );
}
