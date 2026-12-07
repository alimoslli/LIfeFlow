/**
 * Adds the ten "getting found" moves as HQ missions and the App Store listing record for HQ's Growth page (2026-12-07).
 * Safe to run again and again: a move already there (found by its marker, in any status) is left alone, and an existing store
 * record is never overwritten. Runs after migrations on a production deploy; a failure here never fails the deploy.
 * Usage: npx tsx scripts/seed-growth.ts   (uses DATABASE_URL)
 */
import "dotenv/config";
import { closeDb, getDb } from "../src/server/db/client";
import { seedGrowth } from "../src/server/services/hq-growth";

seedGrowth(getDb())
  .then((r) => console.log(`Growth: ${r.addedMoves} move(s) added, store record ${r.addedStore ? "created" : "already there"}.`))
  .catch((e) => {
    console.error("Growth seed failed (not fatal):", e instanceof Error ? e.message : e);
  })
  .finally(closeDb);
