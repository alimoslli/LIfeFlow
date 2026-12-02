"use server";
import { mutate, type ActionState } from "@/server/actions";
import { pinToSky, undoPin } from "@/server/services/screen-pin";

/**
 * "Put them on my sky" (sees-your-screen, owner 2026-12-02): saves only what the person kept from what was read off a circled part of
 * their screen, through the same services a told schedule uses (screen-pin.ts). `undo` carries the ids this save added as JSON, for
 * `undoPinAction`; the card reads it, nothing else does.
 */
export async function savePinAction(kept: unknown): Promise<ActionState> {
  return mutate("screen.pin", async (s, u) => {
    const r = await pinToSky(s, u.timezone || "UTC", kept as Parameters<typeof pinToSky>[2]);
    return { message: r.message, undo: JSON.stringify(r.undo) };
  });
}

/** Takes back exactly what `savePinAction` added (the token it returned). */
export async function undoPinAction(token: unknown): Promise<ActionState> {
  return mutate("screen.pin_undo", async (s) => {
    const parsed = typeof token === "string" ? safeJson(token) : token;
    return (await undoPin(s, parsed)).message;
  });
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
