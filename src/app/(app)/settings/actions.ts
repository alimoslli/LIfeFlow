"use server";
import { assistantProfile, nameAtStart } from "@/lib/assistant";
import { rateLimit } from "@/server/rate-limit";
import { sendFeedback } from "@/server/services/feedback";
import { and, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AGE_LINE } from "@/lib/birthday";
import { settingsDoors } from "./doors-data";
import { formObject, mutate, type ActionState } from "@/server/actions";
import { endSession, requireUser } from "@/server/auth/current-user";
import { revokeRememberedDevices } from "@/server/auth/remembered-devices";
import { SESSION_COOKIE } from "@/server/auth/sessions";
import { getDb } from "@/server/db/client";
import { sessions } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { revokeWidgetKeyById, revokeWidgetKeys } from "@/server/services/widget-keys";
import {
  AuthError,
  changePassword,
  deleteAccount,
  typedDelete,
  setCompanion,
  updateAssistant,
  updatePreferences,
  updateProfile,
} from "@/server/services/accounts";
import { ServiceError } from "@/server/services/errors";
import { decideMemorySuggestion } from "@/server/jarvis/memory-decisions";
import { createMemory, deleteMemory, editMemory, MEMORY_CATEGORIES, setMemoryStatus } from "@/server/services/memory";
import { notificationPrefs, notificationPrefsSchema, removeSubscriptionById } from "@/server/services/push";
import { setVoiceTry } from "@/server/services/voice-model";
import { setJarvis } from "@/server/services/proactive/respond";
import { createHash } from "node:crypto";

const asService = async (fn: () => Promise<void>) => {
  try {
    await fn();
  } catch (e) {
    if (e instanceof AuthError) throw new ServiceError(e.message);
    throw e;
  }
};

export async function updateProfileAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  const r = await mutate("profile.update", async (_s, u) => {
    await updateProfile(getDb(), u.id, {
      name: f.name ?? "",
      timezone: f.timezone ?? "UTC",
      studyTime: f.studyTime as "morning",
      weekStartsOn: f.weekStartsOn as unknown as 0,
      jarvisTone: f.jarvisTone as "balanced",
      lifeStage: f.lifeStage as "both",
      // the field is on the form: empty means remove it
      birthDate: fd.has("birthDate") ? (f.birthDate ?? "") : undefined,
    });
    return "Saved";
  });
  // under 13 locks the account (owner, 2026-11-10): straight to the lock screen
  if (r && !r.ok && r.error === AGE_LINE) redirect("/welcome");
  return r;
}

export async function changePasswordAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  return mutate("auth.password_changed", async (_s, u) => {
    await asService(() => changePassword(getDb(), u.id, current, next));
    // Sign out every other session.
    const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
    await getDb()
      .delete(sessions)
      .where(and(eq(sessions.userId, u.id), ne(sessions.id, createHash("sha256").update(token).digest("hex"))));
    await revokeRememberedDevices(getDb(), u.id);
    return "Password changed. Other devices were signed out.";
  });
}

export async function signOutOthersAction(): Promise<ActionState> {
  return mutate("auth.sessions_revoked", async (_s, u) => {
    const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
    await getDb()
      .delete(sessions)
      .where(and(eq(sessions.userId, u.id), ne(sessions.id, createHash("sha256").update(token).digest("hex"))));
    await revokeRememberedDevices(getDb(), u.id);
    await withUser(u.id, (sc) => revokeWidgetKeys(sc));
    return "Signed out of all other sessions.";
  });
}

export async function forgetDevicesAction(): Promise<ActionState> {
  return mutate("auth.devices_forgotten", async (_s, u) => {
    await revokeRememberedDevices(getDb(), u.id);
    return "Forgot all remembered phones and computers. Next sign-in asks for a code.";
  });
}

export async function deleteAccountAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireUser({ account: true });
  if (!typedDelete(fd.get("confirm"))) return { ok: false, error: "Type DELETE to confirm.", at: Date.now() };
  try {
    await deleteAccount(getDb(), user.id, String(fd.get("password") ?? ""));
  } catch (e) {
    return { ok: false, error: e instanceof AuthError ? e.message : "Could not delete the account.", at: Date.now() };
  }
  await endSession();
  redirect("/signup");
}

const memoryCategory = (v: string | undefined) =>
  (MEMORY_CATEGORIES as readonly string[]).includes(v ?? "") ? (v as (typeof MEMORY_CATEGORIES)[number]) : undefined;

export async function addMemoryAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  return mutate("memory.create", async (s, u) => {
    const r = await createMemory(
      s,
      { content: f.content ?? "", category: memoryCategory(f.category) ?? "preference", expiresAt: f.expiresAt ? new Date(f.expiresAt) : null },
      "user",
    );
    return r.duplicate ? `${nameAtStart(assistantProfile(u.preferences, u.timezone).name)} already remembers that.` : "Saved";
  });
}

export async function updateMemoryAction(id: string, _p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  return mutate("memory.update", async (s) => {
    await editMemory(s, id, { content: f.content, category: memoryCategory(f.category), expiresAt: f.expiresAt ? new Date(f.expiresAt) : null });
    return "Saved";
  });
}

export async function archiveMemoryAction(id: string, status: "active" | "archived"): Promise<ActionState> {
  return mutate("memory.status", async (s) => {
    await setMemoryStatus(s, id, status);
  });
}

export async function decideMemoryAction(id: string, decision: "keep" | "dismiss"): Promise<ActionState> {
  return mutate(`memory.suggestion.${decision}`, async (s) => {
    await decideMemorySuggestion(s, id, decision);
  });
}

export async function deleteMemoryAction(id: string): Promise<ActionState> {
  return mutate("memory.delete", async (s) => {
    await deleteMemory(s, id);
  });
}

export async function setCompanionAction(key: string): Promise<ActionState> {
  return mutate("assistant.companion", async (_s, u) => {
    const c = await setCompanion(getDb(), u.id, key);
    return key === "sky" ? "Your skyling changes with the sky now." : `${c.name} it is.`;
  });
}

export async function updateAssistantAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const f = formObject(fd);
  const on = (k: string) => fd.get(k) === "on";
  return mutate("assistant.updated", async (_s, u) => {
    await updateAssistant(
      getDb(),
      u.id,
      {
        name: f.name ?? "",
        style: (f.style ?? "friend") as "friend",
        notes: f.notes,
        voice: (f.voice ?? "marin") as "marin",
      },
      {
        frequency: (f.frequency ?? "normal") as "normal",
        quietStart: f.quietStart || "22:00",
        quietEnd: f.quietEnd || "07:00",
        topics: {
          money: on("topic_money"),
          school: on("topic_school"),
          work: on("topic_work"),
          health: on("topic_health"),
          habits: on("topic_habits"),
        },
        autonomy: { tasks: on("auto_tasks"), calendar: on("auto_calendar") },
        learning: on("learning"),
        pushLimit: Number(f.pushLimit ?? 3),
      },
      f.answerLength as "balanced" | undefined,
    );
    return "Saved. That's how I'll sound from now on.";
  });
}

export async function setMemorySuggestionsAction(enabled: boolean): Promise<ActionState> {
  return mutate("memory.suggestions_setting", async (_s, u) => {
    await updatePreferences(getDb(), u.id, { memorySuggestions: enabled });
  });
}

export async function saveNotificationPrefsAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  const on = (k: string) => fd.get(k) === "on";
  return mutate(
    "notifications.preferences",
    async (_s, u) => {
      const notifications = notificationPrefsSchema.parse({ ...notificationPrefs(u.preferences), reminders: on("reminders"), stars: on("stars") });
      await updatePreferences(getDb(), u.id, { notifications });
      return "Notification settings saved.";
    },
    { revalidate: ["/settings/notifications"] },
  );
}

/** Settings > Notifications > "Widget on this phone": that phone's widget key stops working (its widget shows "Open Skylings"). */
export async function removeWidgetAction(id: string): Promise<ActionState> {
  return mutate(
    "widget.key_removed",
    async (s) => {
      await revokeWidgetKeyById(s, id);
      return "Widget removed from that phone.";
    },
    { revalidate: ["/settings/notifications"] },
  );
}

export async function removeDeviceAction(id: string): Promise<ActionState> {
  return mutate(
    "notifications.device_removed",
    async (s) => {
      await removeSubscriptionById(s, id);
      return "Device removed. It won't get notifications.";
    },
    { revalidate: ["/settings/notifications"] },
  );
}

/** What Jarvis knows: learning on/off, bring back a muted kind, forget what was learned. */
export async function setJarvisLearningAction(on: boolean): Promise<ActionState> {
  return mutate("jarvis.learning", async (_s, u) => {
    await setJarvis(u, { learning: on });
    const n = nameAtStart(assistantProfile(u.preferences, u.timezone).name);
    return on ? `${n} will learn from your responses.` : `Learning is off. ${n} treats every message the same.`;
  });
}

/** "Lighter voice (test)": admin accounts only; the service refuses anyone else. */
export async function setVoiceTryAction(on: boolean): Promise<ActionState> {
  return mutate("jarvis.voice_try", async (_s, u) => {
    await setVoiceTry(getDb(), u, on);
    return on ? "Calls use the lighter voice." : "Calls use the usual voice.";
  });
}

export async function unmuteKindAction(kind: string): Promise<ActionState> {
  return mutate("jarvis.unmute", async (_s, u) => {
    await setJarvis(u, { mutedKinds: (u.preferences?.jarvis?.mutedKinds ?? []).filter((k) => k !== kind) });
    return "Brought back.";
  });
}

export async function resetLearningAction(): Promise<ActionState> {
  return mutate("jarvis.learning_reset", async (_s, u) => {
    await setJarvis(u, { learningResetAt: new Date().toISOString(), mutedKinds: [] });
    return `${nameAtStart(assistantProfile(u.preferences, u.timezone).name)} forgot what it learned from your responses.`;
  });
}

/** Allow (or stop) sending the user's data to the AI provider for Jarvis (App Store 5.1.2(i)). */
export async function setAiConsentAction(on: boolean): Promise<ActionState> {
  return mutate("ai.consent", async (_s, u) => {
    await updatePreferences(getDb(), u.id, { aiConsentAt: on ? new Date().toISOString() : null });
    const n = nameAtStart(assistantProfile(u.preferences, u.timezone).name);
    return on ? `${n} can use AI now.` : `${n}'s AI is off. Nothing is sent to OpenAI.`;
  });
}

export async function sendFeedbackAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  return mutate("feedback.sent", async (s, u) => {
    if (!(await rateLimit(getDb(), `feedback:${u.id}`, 10, 3600)).allowed) throw new ServiceError("That's a lot of feedback at once. Try again in a bit.");
    await sendFeedback(s, { name: u.name, email: u.email }, { kind: String(fd.get("kind") ?? "other") as "other", message: String(fd.get("message") ?? "") });
    return "Thanks! We read every message.";
  });
}

/** The doors for the Settings sheet (read only; the same list the page shows). */
export async function settingsDoorsAction() {
  return settingsDoors();
}
