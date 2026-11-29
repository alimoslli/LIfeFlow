"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import { ANSWERS } from "@/server/hq/wording";
import { HqError, decideApproval } from "@/server/services/hq";
import { postOwnerMessage } from "@/server/services/hq-room";

/*
 * Headquarters' own actions (owner, 2026-11-29; Track 1 step 2). Each one checks the owner first (a layout is never
 * enough), records through the services, and comes back to the page it came from with what really happened.
 */

const enc = encodeURIComponent;
const text = (fd: FormData, name: string, max = 200) =>
  String(fd.get(name) ?? "")
    .trim()
    .slice(0, max);
/** Only HQ's own pages, never an address from the form. */
const backTo = (fd: FormData) => (text(fd, "back", 40) === "/hq/room" ? "/hq/room" : "/hq");

async function done(back: string, fn: () => Promise<string>, hash = "") {
  let q: string;
  try {
    q = `done=${enc(await fn())}`;
  } catch (e) {
    if (!(e instanceof HqError)) throw e;
    q = `error=${enc(e.message)}`;
  }
  revalidatePath("/hq", "layout");
  revalidatePath("/admin", "layout");
  redirect(`${back}?${q}${hash}`);
}

/** His answer to a card, in his words: "Go for it", "Not yet" or "Change something" (which needs what to change). */
export async function answerCardAction(fd: FormData) {
  const admin = await requireAdmin();
  const answer = text(fd, "answer");
  await done(backTo(fd), async () => {
    const decision = answer === "yes" ? "approved" : answer === "no" ? "declined" : answer === "change" ? "changes" : null;
    if (!decision) throw new HqError("Pick one of the three answers.");
    await decideApproval(getDb(), admin, text(fd, "id", 64), decision, text(fd, "note", 1000) || null);
    return `You said: ${decision === "approved" ? ANSWERS.yes : decision === "declined" ? ANSWERS.no : ANSWERS.change}.`;
  });
}

/** His own words to the room, typed or dictated. Saved as his message; nothing is sent anywhere else from here. */
export async function sayAction(fd: FormData) {
  const admin = await requireAdmin();
  await done(
    "/hq/room",
    async () => {
      const clientId = text(fd, "clientId", 80) || null;
      await postOwnerMessage(getDb(), admin, { chat: "room", text: String(fd.get("text") ?? ""), clientId });
      return "Sent to the room.";
    },
    "#latest",
  );
}
