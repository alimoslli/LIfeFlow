"use client";
import { useSyncExternalStore } from "react";
import type { HqRoomFrom } from "@/server/db/schema";

/**
 * Which team message he is answering (v6 phone-recording: "Replying to CMO"). The feed sets it from a bubble's Reply
 * button; the Type / Talk bar shows it and sends its id with his words. One page holds one at a time.
 */
export type ReplyTarget = { id: string; from: HqRoomFrom; body: string };

let current: ReplyTarget | null = null;
const listeners = new Set<() => void>();

export function setReply(target: ReplyTarget | null) {
  current = target;
  listeners.forEach((fn) => fn());
}

export function useReply(): ReplyTarget | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => current,
    () => null,
  );
}
