import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "pg";
import { acquireTestDbLock } from "../db-lock";

const base = process.env.TEST_DATABASE_URL!;
const scratch = `${new URL(base).pathname.slice(1)}_locktest`;
const scratchUrl = (() => {
  const u = new URL(base);
  u.pathname = `/${scratch}`;
  return u.toString();
})();

async function admin<T>(run: (c: Client) => Promise<T>): Promise<T> {
  const c = new Client({ connectionString: base });
  await c.connect();
  try {
    return await run(c);
  } finally {
    await c.end();
  }
}

describe("test database lock", () => {
  beforeAll(async () => {
    await admin(async (c) => {
      await c.query(`DROP DATABASE IF EXISTS ${scratch}`);
      await c.query(`CREATE DATABASE ${scratch}`);
    });
  });
  afterAll(async () => {
    await admin((c) => c.query(`DROP DATABASE IF EXISTS ${scratch} WITH (FORCE)`));
  });

  it("refuses a second run on the database this run already holds", async () => {
    await expect(acquireTestDbLock(base, "TEST_DATABASE_URL")).rejects.toThrow(/Another test run is using .*Give this run its own TEST_DATABASE_URL/);
  });

  it("refuses a second acquire, and grants again after release", async () => {
    const first = await acquireTestDbLock(scratchUrl, "TEST_DATABASE_URL");
    await expect(acquireTestDbLock(scratchUrl, "TEST_DATABASE_URL")).rejects.toThrow(`Another test run is using ${scratch}.`);
    await first.release();
    await first.release(); // safe twice
    const again = await acquireTestDbLock(scratchUrl, "TEST_DATABASE_URL");
    await again.release();
  });
});
