"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import { isHqRole } from "@/server/hq/team";
import { ANSWERS, RULES, SENT, STANDING } from "@/server/hq/wording";
import { ROOM_TITLE } from "@/hq/ui/people";
import { headOf } from "@/hq/ui/roster";
import { HqError, decideApproval } from "@/server/services/hq";
import { postOwnerMessage, recipientsOf } from "@/server/services/hq-room";
import { pause, resume, setBudget, type PauseTarget } from "@/server/services/hq-rules";
import { editStandingYes, endStandingYes, grantStandingYes, pullBackStandingYes } from "@/server/services/hq-standing-yes";

/*
 * Headquarters' own actions (owner, 2026-11-29; Track 1 step 2). Each one checks the owner first (a layout is never
 * enough), records through the services, and comes back to the page it came from with what really happened.
 */

const enc = encodeURIComponent;
const text = (fd: FormData, name: string, max = 200) =>
  String(fd.get(name) ?? "")
    .trim()
    .slice(0, max);
async function done(back: string, fn: () => Promise<string>, hash = "", param = "done") {
  let q: string;
  try {
    q = `${param}=${enc(await fn())}`;
  } catch (e) {
    if (!(e instanceof HqError)) throw e;
    q = `error=${enc(e.message)}`;
  }
  revalidatePath("/hq", "layout");
  revalidatePath("/admin", "layout");
  redirect(`${back}${back.includes("?") ? "&" : "?"}${q}${hash}`);
}

/** His answer to a card, in his words: "Go for it", "Not yet" or "Change something" (which needs what to change). */
export async function answerCardAction(fd: FormData) {
  const admin = await requireAdmin();
  const answer = text(fd, "answer");
  await done("/hq", async () => {
    const decision = answer === "yes" ? "approved" : answer === "no" ? "declined" : answer === "change" ? "changes" : null;
    if (!decision) throw new HqError("Pick one of the three answers.");
    await decideApproval(getDb(), admin, text(fd, "id", 64), decision, text(fd, "note", 1000) || null);
    return `You said: ${decision === "approved" ? ANSWERS.yes : decision === "declined" ? ANSWERS.no : ANSWERS.change}.`;
  });
}

/**
 * His own words, typed or dictated, to the room or one head's private line (Track 1 step 3), optionally answering one of
 * the team's messages. In the room the To: row picks who hears it (Track 1 step 4): only those heads' inboxes carry it,
 * plus the COO's for the record; nobody picked is everyone. Saved as his message; nothing else is sent from here, and no
 * AI is called.
 */
export async function sayAction(fd: FormData) {
  const admin = await requireAdmin();
  const raw = text(fd, "chat", 20) || "room";
  // Only the room or a real head, and only HQ's own screen to come back to.
  const chat = raw === "room" || isHqRole(raw) ? raw : null;
  const to = fd.getAll("to").map((v) => String(v).slice(0, 20));
  await done(
    chat && chat !== "room" ? `/hq?desk=${headOf(chat).key}` : "/hq",
    async () => {
      if (!chat) throw new HqError("Pick the room or one of the team.");
      const clientId = text(fd, "clientId", 80) || null;
      const replyTo = text(fd, "replyTo", 64) || null;
      const picked = chat === "room" ? recipientsOf(to) : null;
      await postOwnerMessage(getDb(), admin, { chat, text: String(fd.get("text") ?? ""), clientId, replyTo, to: chat === "room" ? to : null });
      if (chat !== "room") return SENT.privately(ROOM_TITLE[chat]);
      return picked ? SENT.picked(picked.map((r) => ROOM_TITLE[r])) : SENT.room;
    },
    chat === "room" ? "#latest" : "",
  );
}

/** Who a pause or resume is for: "everyone", or one head's role. Anything else is refused. */
function targetOf(fd: FormData): PauseTarget | null {
  const who = text(fd, "who", 20);
  if (who === "everyone") return { scope: "company" };
  return isHqRole(who) ? { scope: "agent", role: who } : null;
}
/** Only HQ's own pages to come back to. */
const backTo = (fd: FormData, t: PauseTarget | null) => {
  if (t?.scope === "agent") return `/hq?desk=${headOf(t.role).key}`;
  return text(fd, "back", 40) === "settings" ? "/admin/hq/settings" : "/hq";
};

/**
 * "Hold on, <title>" or "Pause everything" (RULEBOOK 9): one tap, recorded with who and when. That head's writes to HQ
 * are refused from its next call; it can still read its inbox and check in, so nothing it has is lost.
 */
export async function pauseAction(fd: FormData) {
  const admin = await requireAdmin();
  const t = targetOf(fd);
  await done(
    backTo(fd, t),
    async () => {
      if (!t) throw new HqError("Pick someone on the team, or everyone.");
      const r = await pause(getDb(), { kind: "owner", email: admin.email }, t, t.scope === "company" ? "Paused everything" : "Held by the owner");
      if (t.scope === "company") return r.already ? RULES.alreadyEveryone : RULES.everyoneHolding;
      return r.already ? RULES.alreadyHolding(ROOM_TITLE[t.role]) : RULES.holding(ROOM_TITLE[t.role]);
    },
    "",
    "ruled",
  );
}

/** "Carry on" for one head, or "Everyone carry on": one tap, recorded. */
export async function resumeAction(fd: FormData) {
  const admin = await requireAdmin();
  const t = targetOf(fd);
  await done(
    backTo(fd, t),
    async () => {
      if (!t) throw new HqError("Pick someone on the team, or everyone.");
      const ok = await resume(getDb(), { email: admin.email }, t);
      if (!ok) return RULES.notHolding;
      return t.scope === "company" ? RULES.everyoneCarriesOn : RULES.carriesOn(ROOM_TITLE[t.role]);
    },
    "",
    "ruled",
  );
}

/** A head's monthly budget in whole dollars; empty turns it off. Set only by the owner. */
export async function budgetAction(fd: FormData) {
  const admin = await requireAdmin();
  const role = text(fd, "role", 20);
  const raw = text(fd, "dollars", 12).replace(/[$,\s]/g, "");
  await done("/admin/hq/settings", async () => {
    if (!isHqRole(role)) throw new HqError("Pick someone on the team.");
    if (raw && !/^\d{1,7}$/.test(raw)) throw new HqError("A budget is a whole number of dollars, or empty for no limit.");
    const cents = raw ? Number(raw) * 100 : null;
    await setBudget(getDb(), { email: admin.email }, role, cents);
    return RULES.budgetSaved(ROOM_TITLE[role], raw ? `$${Number(raw).toLocaleString("en-US")}` : null);
  });
}

/** Whole number from a form field, or null when empty. NaN (refused by the service) when it isn't one. */
const wholeOrNull = (fd: FormData, name: string): number | null => {
  const raw = text(fd, name, 12).replace(/[$,\s]/g, "");
  if (!raw) return null;
  return /^\d{1,7}$/.test(raw) ? Number(raw) : Number.NaN;
};
const limitsOf = (fd: FormData) => {
  const dollars = wholeOrNull(fd, "dollars");
  return {
    what: text(fd, "what", 80),
    maxUses: wholeOrNull(fd, "uses"),
    maxCents: dollars == null || Number.isNaN(dollars) ? dollars : dollars * 100,
    days: wholeOrNull(fd, "days"),
  };
};

/**
 * Gives a head a standing yes for one kind of work, from their desk (Track 1 step 6). The never-list, the limits and the
 * end date are checked in the service; this only reads the form. Recorded with an admin_actions row.
 */
export async function grantStandingYesAction(fd: FormData) {
  const admin = await requireAdmin();
  const role = text(fd, "role", 20);
  await done(
    isHqRole(role) ? `/hq?desk=${headOf(role).key}` : "/hq",
    async () => {
      if (!isHqRole(role)) throw new HqError("Pick someone on the team.");
      const y = await grantStandingYes(getDb(), admin, { role, kind: text(fd, "kind", 20), ...limitsOf(fd) });
      return STANDING.given(ROOM_TITLE[role], y.what);
    },
    "",
    "ruled",
  );
}

/** Changes an open standing yes's words, limits or how long it lasts. */
export async function editStandingYesAction(fd: FormData) {
  const admin = await requireAdmin();
  const role = text(fd, "role", 20);
  await done(
    isHqRole(role) ? `/hq?desk=${headOf(role).key}` : "/hq",
    async () => {
      const y = await editStandingYes(getDb(), admin, text(fd, "id", 64), limitsOf(fd));
      return STANDING.changed(y.what);
    },
    "",
    "ruled",
  );
}

/** Ends a standing yes in one tap. */
export async function endStandingYesAction(fd: FormData) {
  const admin = await requireAdmin();
  const role = text(fd, "role", 20);
  await done(
    isHqRole(role) ? `/hq?desk=${headOf(role).key}` : "/hq",
    async () => STANDING.ended((await endStandingYes(getDb(), admin, text(fd, "id", 64))).what),
    "",
    "ruled",
  );
}

/** "Pull it back" on the room's note: ends that standing yes and turns the card it answered into a no. */
export async function pullBackAction(fd: FormData) {
  const admin = await requireAdmin();
  await done(
    "/hq",
    async () => {
      const r = await pullBackStandingYes(getDb(), admin, text(fd, "id", 64));
      return r.already ? STANDING.alreadyPulled : STANDING.pulledBack(ROOM_TITLE[r.role]);
    },
    "#latest",
  );
}
