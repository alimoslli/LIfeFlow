import { createHash } from "node:crypto";

/**
 * Which account the iPhone app is signed in as, said without saying who: a short hash of the user id (never the email). The app keeps
 * it next to what it holds for that account (the Apple Health key, the widget's line, the notification choice); when the signed-in
 * account is a different one, or none, it forgets all of it (ios NativeAccountPlugin.swift).
 */
export const nativeAccountId = (userId: string) => createHash("sha256").update(`skylings-app-account:${userId}`).digest("hex").slice(0, 24);
