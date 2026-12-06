import { keyedHash } from "../crypto";

/**
 * Which account the iPhone app is signed in as, said without saying who: a short keyed hash (HMAC from the server's own key, label
 * "native-app-account") of the user id, never the email, and not computable without the server's key. The app keeps it next to what it
 * holds for that account (the Apple Health key, the widget line, the notification choice); when the signed-in account is a different one,
 * or none, it forgets all of it (ios NativeAccountPlugin.swift).
 */
export const nativeAccountId = (userId: string) => keyedHash("native-app-account", userId).slice(0, 24);
