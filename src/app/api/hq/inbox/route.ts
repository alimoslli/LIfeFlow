import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { isHqRole } from "@/server/hq/team";
import { errorResponse, HttpError } from "@/server/http";
import { authenticateHq } from "@/server/hq/request";
import { agentInbox, getMission, normalizeSessionId } from "@/server/services/hq";
import { listHeldMessages, ownerMessagesFor } from "@/server/services/hq-room";
import { ROOM } from "@/server/hq/wording";
import { pauseForKey, pausedMessage } from "@/server/services/hq-rules";
import { rulesFor } from "@/server/services/hq-owner-rules";

export const dynamic = "force-dynamic";

/** What a chat should pick up: its open missions, the owner's decisions and his words in the room or its private line. Authenticated by an HQ key (public route in proxy.ts). */
export async function GET(req: Request) {
  try {
    const key = await authenticateHq(req);
    const params = new URL(req.url).searchParams;
    // One desk task by id (`scripts/hq.ts desk <id>`, ADR 0030), however long the open list is.
    const mission = params.get("mission");
    if (mission !== null) {
      if (!/^[0-9a-f-]{36}$/i.test(mission)) throw new HttpError(400, "mission must be a mission id.");
      const m = await getMission(getDb(), mission);
      const open = !!m && !!m.deskPrompt && m.status !== "done" && m.status !== "dropped";
      // The owner's rules for the task's head go into its first prompt (Track 1 step 8).
      return NextResponse.json({ missions: open ? [m] : [], rules: m && open ? await rulesFor(getDb(), m.role) : [] });
    }
    const role = params.get("role");
    if (role && !isHqRole(role)) throw new HttpError(400, "Unknown role.");
    const sinceRaw = params.get("since");
    const since = sinceRaw ? new Date(sinceRaw) : undefined;
    if (since && Number.isNaN(since.getTime())) throw new HttpError(400, "since must be a date.");
    // Which chat is asking (the CLI sends its own). Checked for shape only: it never picks whose private line is read.
    const sessionRaw = params.get("session");
    let session: string | null = null;
    if (sessionRaw) {
      try {
        session = normalizeSessionId(sessionRaw);
      } catch {
        throw new HttpError(400, "session must be a chat id (it looks like session_01ABC...).");
      }
    }
    // The owner's standing rules (Track 1 step 8), scoped to who is asking: a key tied to a head reads everyone's and its
    // own; a shared key reads the head its chat is mapped to by the owner (never a head it names itself), else everyone's.
    const { pause, shared, head } = await pauseForKey(getDb(), key, session);
    const rules = await rulesFor(getDb(), key.role ?? head);
    // Just the rules (`scripts/hq.ts rules`): reading them never marks the owner's messages as seen.
    if (params.get("only") === "rules") return NextResponse.json({ rules });
    const r = await agentInbox(getDb(), { role: role && isHqRole(role) ? role : undefined, since });
    // The owner's words (Track 1 step 3): the room, plus the asking head's own private line, only with a key tied to that
    // head. A shared key names its chat itself (`session`), so it could name another head's: it reads the room only.
    const messages = await ownerMessagesFor(getDb(), key.role ?? null);
    // Room messages held by the voice check go to the COO only, and only with the COO's own key (never a shared one).
    const held =
      key.role === "assistant"
        ? (await listHeldMessages(getDb())).map((m) => ({
            id: m.id,
            chat: m.chat,
            from: m.from,
            body: m.body,
            reasons: m.heldReasons,
            note: m.heldNote,
            createdAt: m.createdAt,
          }))
        : undefined;
    // Reading always works while paused (RULEBOOK 9.3: the state is kept); the inbox says so first.
    return NextResponse.json({
      paused: pause ? { scope: pause.scope, since: pause.createdAt, note: pausedMessage(pause, shared) } : null,
      rules,
      missions: r.missions,
      decisions: r.decisions,
      revisions: r.revisions,
      needsRewrite: r.needsRewrite,
      approvedWithoutMission: r.approvedWithoutMission,
      approvedContent: r.approvedContent,
      controls: r.controls,
      chats: r.chats,
      messages,
      ...(held ? { held, heldNote: ROOM.saySimpler } : {}),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
