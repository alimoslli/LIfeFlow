import { Client } from "pg";

/** Fixed key, taken per database (advisory locks never cross databases). Every test run, vitest or e2e, takes the same one. */
export const TEST_DB_LOCK_KEY = 7_426_190_351;

export type TestDbLock = { release: () => Promise<void> };

function dbName(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, "")) || url;
  } catch {
    return "the test database";
  }
}

/**
 * Takes the run's session-level advisory lock on its own connection, which stays open for the whole run and is not part of any
 * pool. The lock dies with the connection, so a crashed run leaves nothing behind. If another run holds it, fails at once.
 */
export async function acquireTestDbLock(url: string, envName: "TEST_DATABASE_URL" | "E2E_DATABASE_URL"): Promise<TestDbLock> {
  const client = new Client({ connectionString: url });
  client.on("error", () => {}); // a dropped connection just frees the lock
  await client.connect();
  let granted = false;
  try {
    const res = await client.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [TEST_DB_LOCK_KEY]);
    granted = res.rows[0]?.ok === true;
  } catch (e) {
    await client.end().catch(() => {});
    throw e;
  }
  if (!granted) {
    await client.end().catch(() => {});
    const message = `Another test run is using ${dbName(url)}. Give this run its own ${envName} (a database of its own), then try again.`;
    // Vitest's startup-error printer can fail on a globalSetup error and say only "No test files found", so say it plainly first.
    console.error(`\n${message}\n`);
    throw new Error(message);
  }
  let released = false;
  return {
    release: async () => {
      if (released) return;
      released = true;
      try {
        await client.query("SELECT pg_advisory_unlock($1)", [TEST_DB_LOCK_KEY]);
      } finally {
        await client.end().catch(() => {});
      }
    },
  };
}
