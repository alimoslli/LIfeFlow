"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import type { HqRole } from "@/server/db/schema";
import { isHqRole } from "@/server/hq/team";
import { ANSWERS, LAYER, RULES, SENT } from "@/server/hq/wording";
import { ROOM_TITLE } from "@/hq/ui/people";
import { headOf } from "@/hq/ui/roster";
import { HqError, decideApproval } from "@/server/services/hq";
import { postOwnerMessage, recipientsOf } from "@/server/services/hq-room";
import { setTrust } from "@/server/services/hq-layer";
import { openAiStaff, staffReply } from "@/server/services/hq-staff";
import { wakeFor, wakeRoleFor } from "@/server/services/hq-wake";
import { pause, resume, setBudget, type PauseTarget } from "@/server/services/hq-rules";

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
 * plus the COO's for the record; nobody picked is everyone. Saved as his message. Then, for what he says to everyone in
 * the room, the Chief of Staff answers within seconds (services/hq-staff.ts; his yes, 2026-11-30): after his own bubble
 * is saved and the page is on its way back, never holding it up, and never for a private line or picked heads.
 */
export async function sayAction(fd: FormData) {
  const admin = await requireAdmin();
  const raw = text(fd, "chat", 20) || "room";
  // Only the room or a real head, and only HQ's own screen to come back to.
  const chat = raw === "room" || isHqRole(raw) ? raw : null;
  const to = fd.getAll("to").map((v) => String(v).slice(0, 20));
  await done(
    chat && chat !== "room" ? `/hq/team?desk=${headOf(chat).key}` : "/hq",
    async () => {
      if (!chat) throw new HqError("Pick the room or one of the team.");
      const clientId = text(fd, "clientId", 80) || null;
      const replyTo = text(fd, "replyTo", 64) || null;
      const picked = chat === "room" ? recipientsOf(to) : null;
      const { message, replayed } = await postOwnerMessage(getDb(), admin, {
        chat,
        text: String(fd.get("text") ?? ""),
        clientId,
        replyTo,
        to: chat === "room" ? to : null,
      });
      if (!replayed)
        after(async () => {
          let handled = false;
          try {
            // The Chief of Staff answers what he says to everyone in the room; a small thing ends there.
            if (chat === "room" && !picked) {
              const r = await staffReply(getDb(), message.id, openAiStaff({ userId: admin.id, door: "hq_room" }));
              handled = r.posted && !r.to;
            }
          } catch (e) {
            // No instant answer this time; the team still finds his words in its inbox. Never the error's own text.
            console.error("[hq-staff] no answer", e instanceof Error ? e.name : typeof e);
          }
          // Anything that still needs a person on the team (work handed over, a private line, picked heads, or no
          // instant answer) wakes the COO's chat now, when the owner has set that up. It never throws.
          if (!handled) await wakeFor(getDb(), message.id, wakeRoleFor(chat));
        });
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
  if (t?.scope === "agent") return `/hq/team?desk=${headOf(t.role).key}`;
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

/** How much one head tells him, from its sheet: everything important, or only questions and the result. Recorded in the admin log. */
export async function trustAction(fd: FormData) {
  const admin = await requireAdmin();
  const role = text(fd, "role", 20);
  await done(
    isHqRole(role) ? `/hq/team?desk=${headOf(role).key}` : "/hq",
    async () => {
      const trust = await setTrust(getDb(), admin, role, text(fd, "trust", 20));
      return LAYER.trustSaved(ROOM_TITLE[role as HqRole], trust === "quiet");
    },
    "",
    "ruled",
  );
}
