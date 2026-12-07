import "dotenv/config";
import { vi } from "vitest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString("base64");

// A real scrypt hash (N=2^17, ~128 MB) takes a few hundred ms and far more on a loaded machine, and the suites make dozens of
// users per test. Hash each password once per test file and hand the same real hash back: verifyPassword still does the full
// real work, only the repeated salt+hash of one made-up password is shared. (The hashing's own test still gets a genuine hash.)
vi.mock("@/server/auth/password", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/auth/password")>();
  const cache = new Map<string, Promise<string>>();
  return {
    ...real,
    hashPassword: (password: string) => {
      let hit = cache.get(password);
      if (!hit) cache.set(password, (hit = real.hashPassword(password)));
      return hit;
    },
  };
});
