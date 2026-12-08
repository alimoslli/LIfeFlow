import "dotenv/config";
import { Pool } from "pg";
import { runMigrations } from "../scripts/migrate";
import { acquireTestDbLock } from "./db-lock";

/** Locks the test database for this run, migrates it and wipes all rows. The returned function releases the lock. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required for tests");
  if (url === process.env.DATABASE_URL) throw new Error("TEST_DATABASE_URL must differ from DATABASE_URL");
  const lock = await acquireTestDbLock(url, "TEST_DATABASE_URL");
  try {
    await runMigrations(url);
    const pool = new Pool({ connectionString: url });
    try {
      await pool.query("TRUNCATE users, rate_limit_buckets, ai_budgets RESTART IDENTITY CASCADE");
    } finally {
      await pool.end();
    }
  } catch (e) {
    await lock.release();
    throw e;
  }
  return () => lock.release();
}
