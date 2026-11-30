import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqApprovals, hqFiles, hqMissions, hqRoomMessages } from "@/server/db/schema";
import { checkVoice } from "@/server/hq/voice-check";
import { TELL } from "@/server/hq/wording";
import { purgeUnusedPreviews } from "@/server/services/hq-files";
import { listRoomMessages } from "@/server/services/hq-room";
import { cleanPath, headForPath, pageName, tellTheTeam } from "@/server/services/hq-tell";
import { tellTeamAction } from "@/app/(app)/tell-team-action";
import { PNG } from "../hq-fixtures";

/** HQ Track 1 step 7: "Tell the team" from the real app. */

const h = vi.hoisted(() => ({ admin: false }));
vi.mock("@/server/auth/require-admin", () => ({
  requireAdmin: async () => {
    if (!h.admin) throw new Error("NEXT_HTTP_ERROR_FALLBACK;404");
    return { id: "a", email: "owner@test.local" };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

afterAll(closeDb);
const db = () => getDb();
const owner = { email: "owner@test.local" };
const base = { width: 390, height: 664, theme: "dark" as const };

beforeEach(async () => {
  h.admin = false;
  await db().delete(hqRoomMessages);
  await db().delete(hqActivity);
  await db().delete(hqApprovals);
  await db().delete(hqMissions);
  await db().delete(hqFiles);
});

describe("which head a page goes to", () => {
  it("maps Money to the CFO, Headquarters and admin to the CTO, the rest to the COO", () => {
    expect(headForPath("/money")).toBe("cfo");
    expect(headForPath("/money/bills?x=1")).toBe("cfo");
    expect(headForPath("/moneyish")).toBe("coo");
    expect(headForPath("/admin/people")).toBe("cto");
    expect(headForPath("/hq")).toBe("cto");
    expect(headForPath("/")).toBe("coo");
    expect(headForPath("/school")).toBe("coo");
  });
  it("keeps only the path, never the query string or hash", () => {
    expect(cleanPath("/money/bills?account=123&email=a@b.c#top")).toBe("/money/bills");
    expect(cleanPath("https://evil.example/money")).toBe("/");
    expect(cleanPath("//evil.example")).toBe("/");
  });
  it("names pages in plain words, and every room note passes the voice check", () => {
    for (const p of ["/", "/money", "/school/classes", "/jarvis", "/hq", "/goals", "/habits"]) {
      const name = pageName(p);
      expect(name).not.toMatch(/\//);
      for (const head of ["CFO", "CTO", "COO"]) expect(checkVoice(TELL.roomNote(head, head !== "CTO", name)).ok).toBe(true);
    }
  });
});

describe("tellTheTeam", () => {
  it("files a mission for the CTO with what went along, and a note in the room", async () => {
    const r = await tellTheTeam(
      db(),
      owner,
      { ...base, path: "/hq/room?x=secret", words: "  Make the Talk button bigger.  " },
      { bytes: PNG, type: "image/png" },
    );
    expect(r.head).toBe("cto");
    const [m] = await db().select().from(hqMissions).where(eq(hqMissions.id, r.mission.id));
    expect(m.role).toBe("developer");
    expect(m.source).toBe("owner");
    expect(m.title).toBe("Make the Talk button bigger.");
    expect(m.detail).toContain("Page: /hq/room");
    expect(m.detail).not.toContain("secret");
    expect(m.detail).toContain("Screen: 390 x 664");
    expect(m.detail).toContain("Theme: dark");
    expect(m.detail).toContain(`Screenshot: /admin/hq/files/${r.pictureId}`);
    expect(m.links).toEqual([
      { label: "The page", url: "/hq/room" },
      { label: "His screenshot", url: `/admin/hq/files/${r.pictureId}` },
    ]);
    const room = await listRoomMessages(db(), "room");
    expect(room).toHaveLength(1);
    expect(room[0]).toMatchObject({ from: "system", kind: "system", missionId: m.id, held: false });
    expect(room[0].body).toBe(TELL.roomNote("CTO", false, "Headquarters"));
  });

  it("sends Money to the COO for the CFO (the seat isn't filled yet), and anything else to the COO to route", async () => {
    const money = await tellTheTeam(db(), owner, { ...base, path: "/money", words: "The bar is confusing." });
    expect(money.head).toBe("cfo");
    expect(money.mission.role).toBe("assistant");
    expect(money.mission.detail).toContain("For: CFO");
    const today = await tellTheTeam(db(), owner, { ...base, theme: "light", path: "/", words: "Note is too long." });
    expect(today.head).toBe("coo");
    expect(today.mission.role).toBe("assistant");
    expect(today.pictureId).toBeNull();
    expect(today.mission.links).toEqual([{ label: "The page", url: "/" }]);
  });

  it("refuses empty words and a picture that isn't png, jpeg or webp, saving nothing", async () => {
    await expect(tellTheTeam(db(), owner, { ...base, path: "/", words: "   " })).rejects.toThrow(/required/);
    await expect(
      tellTheTeam(db(), owner, { ...base, path: "/", words: "Hi" }, { bytes: new TextEncoder().encode("<svg></svg>"), type: "image/svg+xml" }),
    ).rejects.toThrow(/png, jpeg or webp/);
    expect(await db().select().from(hqMissions)).toHaveLength(0);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });

  it("keeps his screenshot through the daily clean-up while the mission links to it", async () => {
    const r = await tellTheTeam(db(), owner, { ...base, path: "/school", words: "Tiles overlap." }, { bytes: PNG, type: "image/png" });
    await db().execute(sql`update hq_files set created_at = now() - interval '3 days'`);
    await purgeUnusedPreviews(db());
    expect(await db().select({ id: hqFiles.id }).from(hqFiles)).toEqual([{ id: r.pictureId }]);
  });
});

describe("tellTeamAction", () => {
  const form = (o: Record<string, string | Blob>) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(o)) fd.set(k, v);
    return fd;
  };
  it("is a 404 for anyone but the owner, and saves nothing", async () => {
    await expect(tellTeamAction(form({ path: "/money", width: "390", height: "664", theme: "light", words: "Hi" }))).rejects.toThrow(/404/);
    expect(await db().select().from(hqMissions)).toHaveLength(0);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(0);
  });
  it("sends for the owner, with his picked picture", async () => {
    h.admin = true;
    const r = await tellTeamAction(
      form({
        path: "/admin",
        width: "1280",
        height: "800",
        theme: "light",
        words: "Rail is cut off.",
        picture: new File([PNG], "s.png", { type: "image/png" }),
      }),
    );
    expect(r).toEqual({ ok: true, text: TELL.sent("CTO") });
    const [m] = await db().select().from(hqMissions);
    expect(m.role).toBe("developer");
    expect(await db().select().from(hqFiles)).toHaveLength(1);
    expect(await db().select().from(hqRoomMessages)).toHaveLength(1);
  });
  it("answers in plain words when he sent nothing", async () => {
    h.admin = true;
    expect(await tellTeamAction(form({ path: "/", width: "390", height: "664", theme: "light", words: "" }))).toEqual({ ok: false, text: TELL.needWords });
  });
});
