import { after, NextResponse } from "next/server";
import { z } from "zod";
import { HQ_ROLES } from "@/server/db/schema";
import { getDb } from "@/server/db/client";
import { errorResponse, HttpError } from "@/server/http";
import { authenticateHq, hasHqKeyShape, isLiveOnly, readLimitedBody } from "@/server/hq/request";
import {
  recordSessionSync,
  createApproval,
  createMission,
  HqError,
  importSeed,
  linkApprovalMission,
  reviseApproval,
  recordAgentActivity,
  recordBrief,
  recordCheckin,
  normalizeSessionId,
  updateMission,
  type HqActor,
} from "@/server/services/hq";
import { addDuetNote, clearGoal, finishDuetNote, setGoal } from "@/server/services/hq-home";
import { recordAiCheck, recordReading, recordStoreItem } from "@/server/services/hq-growth";
import { createContent, recordMetrics, updateContent } from "@/server/services/hq-marketing";
import { holdRoomMessage, postAgentMessage, releaseRoomMessage, RoomForbidden, roomSender } from "@/server/services/hq-room";
import { hqWhatsappConfig, relayToWhatsapp, type HqWhatsappConfig } from "@/server/services/hq-whatsapp";
import type { RoomMessage } from "@/server/services/hq-room";
import { ACKS, ROOM, RULES } from "@/server/hq/wording";
import { HqOverBudget, pauseForKey, pausedMessage, recordBreach, releaseSpend, reserveSpend, settleSpend } from "@/server/services/hq-rules";

export const dynamic = "force-dynamic";

const role = z.enum(HQ_ROLES);
const body = z.discriminatedUnion("type", [
  z.object({ type: z.literal("checkin") }).passthrough(),
  z.object({ type: z.literal("mission"), id: z.string().optional() }).passthrough(),
  z.object({ type: z.literal("approval") }).passthrough(),
  z.object({
    type: z.literal("activity"),
    role,
    text: z.string(),
    kind: z.enum(["note", "decision"]).optional(),
    link: z.string().nullish(),
    sessionId: z.string().nullish(),
  }),
  z.object({ type: z.literal("brief"), body: z.string(), needsYou: z.number().nullish(), sessionId: z.string().nullish() }),
  z.object({ type: z.literal("import"), seed: z.unknown() }),
  z.object({ type: z.literal("sessions"), sessions: z.array(z.unknown()).max(100, "Too many chats in one sync (max 100).") }),
  z.object({ type: z.literal("content"), id: z.string().optional() }).passthrough(),
  // The Growth page (2026-12-07): the App Store lead's listing status, numbers read from Search Console or App Store Connect, and the monthly AI check.
  z.object({ type: z.literal("growth"), kind: z.enum(["store", "reading", "ai_check"]) }).passthrough(),
  z.object({ type: z.literal("metrics"), rows: z.array(z.unknown()).max(200, "Too many readings in one call (max 200).") }),
  // Headquarters room messages (Track 1 step 1): the sender comes from the key, never from the body.
  z.object({ type: z.literal("say") }).passthrough(),
  z.object({ type: z.literal("room"), action: z.enum(["hold", "release"]), id: z.string().max(64), reason: z.string().max(400).optional() }),
  // HQ's Home (2026-12-01): this week's goal and the notes Duet passed on, written by the COO.
  z.object({
    type: z.literal("goal"),
    action: z.enum(["set", "clear"]),
    title: z.string().max(200).optional(),
    target: z.number().optional(),
    done: z.number().optional(),
    nextStep: z.string().max(400).nullish(),
  }),
  z.object({
    type: z.literal("note"),
    action: z.enum(["add", "done"]),
    said: z.string().max(1000).optional(),
    source: z.string().max(20).optional(),
    status: z.string().max(20).optional(),
    id: z.string().max(64).optional(),
  }),
  // A head's spend (rulebook step 5): set aside before a paid step, then settled with what it cost or released.
  z.object({
    type: z.literal("spend"),
    action: z.enum(["reserve", "settle", "release"]),
    key: z.string().max(80),
    cents: z.number().int().min(0).max(10_000_000).optional(),
    note: z.string().max(200).nullish(),
    ttlSeconds: z.number().int().min(60).max(86_400).optional(),
    sessionId: z.string().nullish(),
  }),
]);

/**
 * What a paused head may still send: a check-in (live pings too), the hourly chat sync, "Sure, holding." in the room, and
 * settling or releasing a hold it already set aside (a paid step that already ran is recorded at what it really cost,
 * never left to run out at the held amount; nothing new can be set aside).
 */
function allowedWhilePaused(b: Record<string, unknown> & { type: string }) {
  if (b.type === "checkin" || b.type === "sessions") return true;
  if (b.type === "spend" && (b.action === "settle" || b.action === "release")) return true;
  return b.type === "say" && typeof b.text === "string" && b.text.trim() === ACKS.holding && !b.rewrite && (b.chat == null || b.chat === "room");
}

/** Body fields that would name a sender. Refused: who sent a room message comes from the key. */
const SENDER_FIELDS = ["from", "fromRole", "role", "author", "authorKind"];

/** Receives reports from the owner's chats (check-ins, missions, approvals, notes). Authenticated by an HQ key, so it is a public route in proxy.ts. */
/** A head's answer to one of his WhatsApp messages goes back to WhatsApp after the response; nothing is scheduled while the line is off. */
function relayLater(message: RoomMessage, config: HqWhatsappConfig | null = hqWhatsappConfig()) {
  if (config) after(() => relayToWhatsapp(getDb(), message, { config }));
}

export async function POST(req: Request) {
  try {
    if (!hasHqKeyShape(req)) throw new HttpError(401, "Invalid or revoked key.");
    const text = await readLimitedBody(req);
    let json: unknown;
    let bad = false;
    try {
      json = JSON.parse(text);
    } catch {
      bad = true;
    }
    // Live pings (ADR 0030) count in their own limit; one over it is dropped quietly (the next one says the same).
    const live = !bad && isLiveOnly(json);
    let key: Awaited<ReturnType<typeof authenticateHq>>;
    try {
      key = await authenticateHq(req, { live });
    } catch (e) {
      if (live && e instanceof HttpError && e.status === 429) return NextResponse.json({ ok: true, dropped: true });
      throw e;
    }
    if (bad) throw new HttpError(400, "Body must be JSON");
    const parsed = body.safeParse(json);
    if (!parsed.success)
      throw new HttpError(
        400,
        "Unknown or missing type (checkin, mission, approval, activity, brief, content, growth, metrics, say, room, goal, note, spend, import).",
      );
    const b = parsed.data as Record<string, unknown> & { type: string };
    let sessionId: string | null = null;
    if (typeof b.sessionId === "string" && b.sessionId) {
      try {
        sessionId = normalizeSessionId(b.sessionId);
      } catch {
        throw new HttpError(400, "That isn't a chat id (it looks like session_01ABC...).");
      }
    }
    const actor: HqActor = { kind: "agent", keyName: key.name, sessionId };
    const db = getDb();
    // Pause (RULEBOOK 9): the key's head, or for a shared key any held head (it names its chat itself, so it could leave
    // the chat out to slip past one). Held: refused before anything is written.
    if (!allowedWhilePaused(b)) {
      const { head, pause: held, shared } = await pauseForKey(db, key, sessionId);
      if (held) {
        await recordBreach(db, { role: head, rule: "paused", severity: "minor", detail: RULES.detail.paused, warnOnly: true, onceSince: held.createdAt });
        return NextResponse.json({ error: pausedMessage(held, shared), paused: true }, { status: 423 });
      }
    }
    try {
      switch (b.type) {
        case "sessions": {
          // The hourly sync of Claude's own chat list (ADR 0030 addendum).
          const r = await recordSessionSync(db, { sessions: b.sessions });
          return NextResponse.json({ ok: true, ...r });
        }
        case "checkin": {
          const { type: _t, ...rest } = b;
          await recordCheckin(db, rest as never);
          return NextResponse.json({ ok: true });
        }
        case "mission": {
          const { type: _t, id, sessionId: _s, ...rest } = b;
          if (sessionId) (rest as Record<string, unknown>).sessionId = sessionId;
          if (typeof id === "string" && id) return NextResponse.json({ ok: true, id: (await updateMission(db, actor, id, rest as never)).id });
          return NextResponse.json({ ok: true, id: (await createMission(db, actor, rest as never)).id });
        }
        case "approval": {
          const { type: _t, revise, link, sessionId: _s, ...rest } = b;
          // A new version of an ask the owner sent back with changes (`revise`: the thread id or a version's id).
          if (typeof revise === "string" && revise) {
            const a = await reviseApproval(db, actor, revise, rest as never);
            return NextResponse.json({ ok: true, id: a.id, threadId: a.threadId, version: a.version });
          }
          // After a yes: the COO links the mission that builds it (`link`: the approval id).
          if (typeof link === "string" && link) {
            const a = await linkApprovalMission(db, actor, link, String(rest.missionId ?? ""));
            return NextResponse.json({ ok: true, id: a.id });
          }
          const a = await createApproval(db, actor, rest as never);
          return NextResponse.json({ ok: true, id: a.id, threadId: a.threadId, version: a.version });
        }
        case "activity":
          await recordAgentActivity(db, actor, {
            role: b.role as never,
            text: b.text as string,
            link: (b.link as string | null) ?? null,
            sessionId,
            kind: (b.kind as "note" | "decision" | undefined) ?? "note",
          });
          return NextResponse.json({ ok: true });
        case "brief": {
          const r = await recordBrief(db, actor, { body: b.body as string, needsYou: (b.needsYou as number | null) ?? null });
          return NextResponse.json({ ok: true, id: r.id });
        }
        case "content": {
          const { type: _t, id, sessionId: _s, ...rest } = b;
          // The chat doing the work is recorded; an agent can never approve (updateContent refuses it).
          if (typeof id === "string" && id) return NextResponse.json({ ok: true, id: (await updateContent(db, actor, id, rest as never)).id });
          return NextResponse.json({ ok: true, id: (await createContent(db, actor, { ...rest, sessionId } as never)).id });
        }
        case "growth": {
          const { type: _t, kind, sessionId: _s, ...rest } = b;
          if (kind === "store") await recordStoreItem(db, rest);
          else if (kind === "reading") await recordReading(db, rest);
          else await recordAiCheck(db, rest);
          return NextResponse.json({ ok: true });
        }
        case "metrics":
          return NextResponse.json({ ok: true, ...(await recordMetrics(db, actor, b.rows as never)) });
        case "say": {
          const { type: _t, sessionId: _s, rewrite, ...say } = b;
          if (SENDER_FIELDS.some((f) => f in say)) throw new HttpError(400, ROOM.senderFromKey);
          const sender = await roomSender(db, key, sessionId);
          if (!sender) {
            await recordBreach(db, {
              role: null,
              rule: "no_head",
              severity: "minor",
              detail: RULES.detail.noHead(key.name),
              warnOnly: true,
              onceSince: new Date(Date.now() - 3_600_000),
            });
            throw new HttpError(403, ROOM.noSender);
          }
          const who = { role: sender, keyName: key.name, sessionId };
          // The COO saying a held message simpler (`rewrite`: the held message's id).
          if (typeof rewrite === "string" && rewrite) {
            const m = await releaseRoomMessage(db, { kind: "agent", ...who }, rewrite, { text: typeof say.text === "string" ? say.text : "" });
            relayLater(m);
            return NextResponse.json({ ok: true, id: m.id, held: false, note: ROOM.rewritten });
          }
          const r = await postAgentMessage(db, who, say);
          // A head answering one of his WhatsApp messages: the answer goes back there too (never throws).
          if (!r.replayed && !r.held) relayLater(r.message);
          const note = r.replayed ? ROOM.replayed : r.held ? ROOM.heldForCoo : ROOM.shown;
          return NextResponse.json({ ok: true, id: r.message.id, held: r.held, replayed: r.replayed, reasons: r.reasons, note });
        }
        case "room": {
          const sender = await roomSender(db, key, sessionId);
          if (!sender) throw new HttpError(403, ROOM.noSender);
          const by = { kind: "agent" as const, role: sender, keyName: key.name, sessionId };
          const m =
            b.action === "hold"
              ? await holdRoomMessage(db, by, b.id as string, (b.reason as string | undefined) ?? "")
              : await releaseRoomMessage(db, by, b.id as string);
          if (!m.held) relayLater(m);
          return NextResponse.json({ ok: true, id: m.id, held: m.held, note: m.held ? ROOM.heldByHand : ROOM.released });
        }
        case "goal":
        case "note": {
          // Only the COO sets the week's goal and copies Duet's notes (a note can say "you said", so no other head writes one).
          if ((await roomSender(db, key, sessionId)) !== "assistant") throw new HttpError(403, "Only the COO sets the goal and Duet's notes.");
          if (b.type === "note") {
            if (b.action === "done") {
              await finishDuetNote(db, (b.id as string) ?? "");
              return NextResponse.json({ ok: true });
            }
            return NextResponse.json({
              ok: true,
              ...(await addDuetNote(db, { said: (b.said as string) ?? "", source: (b.source as string) ?? "", status: (b.status as string) ?? "" })),
            });
          }
          if (b.action === "clear") {
            await clearGoal(db);
            return NextResponse.json({ ok: true });
          }
          return NextResponse.json({
            ok: true,
            ...(await setGoal(db, {
              title: (b.title as string) ?? "",
              target: b.target as number,
              done: (b.done as number) ?? 0,
              nextStep: (b.nextStep as string | null) ?? null,
            })),
          });
        }
        case "spend": {
          // Only a key tied to a head spends: the budget is that head's, never one a body names.
          if (!key.role) throw new HttpError(403, ROOM.noSender);
          const k = b.key as string;
          const r =
            b.action === "reserve"
              ? await reserveSpend(db, key.role, {
                  key: k,
                  cents: (b.cents as number | undefined) ?? Number.NaN,
                  note: (b.note as string | null | undefined) ?? null,
                  ttlSeconds: b.ttlSeconds as number | undefined,
                })
              : b.action === "settle"
                ? await settleSpend(db, key.role, { key: k, cents: (b.cents as number | undefined) ?? Number.NaN })
                : await releaseSpend(db, key.role, { key: k });
          return NextResponse.json({ ok: true, ...r });
        }
        default:
          return NextResponse.json({ ok: true, ...(await importSeed(db, actor, b.seed)) });
      }
    } catch (e) {
      if (e instanceof RoomForbidden) throw new HttpError(403, e.message);
      if (e instanceof HqOverBudget) return NextResponse.json({ error: e.message, overBudget: true, paused: true }, { status: 402 });
      if (e instanceof HqError) throw new HttpError(400, e.message);
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}
