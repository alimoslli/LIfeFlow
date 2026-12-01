import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { isHqRole } from "@/server/hq/team";
import { errorResponse, HttpError } from "@/server/http";
import { authenticateHq } from "@/server/hq/request";
import { agentInbox, getMission, normalizeSessionId } from "@/server/services/hq";
import { CONNECTOR_NOTES_NOTE, connectorNotesForCoo } from "@/server/services/hq-connector";
import { headMessagesFor, listHeldMessages, ownerMessagesFor, roomSender } from "@/server/services/hq-room";
import { ROOM } from "@/server/hq/wording";
import { PROTOCOL } from "@/server/hq/layer";
import { trustOf } from "@/server/services/hq-layer";
import { pauseForKey, pausedMessage } from "@/server/services/hq-rules";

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
      return NextResponse.json({ missions: open ? [m] : [] });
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
    const r = await agentInbox(getDb(), { role: role && isHqRole(role) ? role : undefined, since });
    // The owner's words (Track 1 step 3): the room, plus the asking head's own private line, only with a key tied to that
    // head. A shared key names its chat itself (`session`), so it could name another head's: it reads the room only.
    // A key the owner let speak for its chat (migration 0085) is that chat's head here too.
    const me = await roomSender(getDb(), key, session);
    const messages = await ownerMessagesFor(getDb(), me);
    // Hand-offs and blockers other heads addressed to this head (shown once).
    const fromHeads = await headMessagesFor(getDb(), me);
    // The layer (LAYER.md): the standing instructions ride with his words, and the head's own trust setting, only for a key
    // tied to a head (never a shared key, and never the `role` the request names).
    const trust = me ? await trustOf(getDb(), me) : null;
    // Room messages held by the voice check go to the COO only, and only with the COO's own key (never a shared one).
    const held =
      me === "assistant"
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
    // Duet's notes left through the HQ connector, for the COO's own key only (never a shared one, never another head).
    const duet = me === "assistant" ? await connectorNotesForCoo(getDb()) : null;
    // Reading always works while paused (RULEBOOK 9.3: the state is kept); the inbox says so first.
    const { pause, shared } = await pauseForKey(getDb(), key, session);
    return NextResponse.json({
      paused: pause ? { scope: pause.scope, since: pause.createdAt, note: pausedMessage(pause, shared) } : null,
      missions: r.missions,
      decisions: r.decisions,
      revisions: r.revisions,
      needsRewrite: r.needsRewrite,
      approvedWithoutMission: r.approvedWithoutMission,
      approvedContent: r.approvedContent,
      controls: r.controls,
      chats: r.chats,
      messages,
      fromHeads,
      protocol: me && messages.length > 0 ? PROTOCOL : null,
      trust,
      ...(held ? { held, heldNote: ROOM.saySimpler } : {}),
      ...(duet?.length ? { duetNotes: duet, duetNotesNote: CONNECTOR_NOTES_NOTE } : {}),
    });
  } catch (e) {
    return errorResponse(e);
  }
}
