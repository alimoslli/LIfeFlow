import { eq } from "drizzle-orm";
import { moneyLocked } from "@/server/auth/money-lock";
import { MONEY_LOCKED_LINE } from "@/server/auth/money-writes";
import { formatDateStr, monthStart } from "@/lib/dates";
import { jarvisMessages, tasks, type ProactiveAction, type UserPreferences } from "../../db/schema";
import type { UserScope } from "../../db/with-user";
import { getDb } from "../../db/client";
import { updatePreferences } from "../accounts";
import { createEvent, deleteEvent } from "../calendar";
import { ServiceError } from "../errors";
import { contributeToGoal, deleteContribution } from "../finance/goals";
import { createMemory, deleteMemory } from "../memory";
import { budgetStatus, limitRoom, setMonthLimit } from "../finance/planning";
import { createTask, deleteTask, updateTask } from "../tasks";
import { promiseReply, PROMISE_CHOICES } from "@/lib/promise-voice";
import { batchChoices, decodeBatch, overdueAnswer } from "@/lib/overdue-check";
import { answerOverdue, STALE_CARD, undoOverdue } from "../overdue-check";
import { movePromise, promiseStats, resolvePromise } from "../promises";
import { getMessage, jarvisSettings, toneOf, tomorrowMorning } from "./engine";
import { questionByKey } from "./questions";

export type Response = "do" | "snooze" | "dismiss" | "mute" | "up" | "down" | "undo" | "answer";
type User = { id: string; timezone: string; preferences?: UserPreferences };

const usd = (c: number) => `$${(c / 100).toFixed(c % 100 ? 2 : 0)}`;
/** Actions that touch money: "Do it" on the card (which states the exact amount) is the confirmation. */
export const isMoneyAction = (a: ProactiveAction | null) => a?.type === "shift_budget" || a?.type === "contribute_goal";

/** Carries out a message's action. Returns what changed and how to undo it. */
export async function performAction(
  scope: UserScope,
  tz: string,
  a: ProactiveAction,
  today: string,
): Promise<{ text: string; undo?: Record<string, unknown>; href?: string }> {
  switch (a.type) {
    case "shift_budget": {
      // a card from another month never edits that month (QA, 2026-12-04)
      if (monthStart(a.month) !== monthStart(today)) throw new ServiceError("That was about last month. Ask your skyling to look at this month's limits.");
      const budgets = await budgetStatus(scope, a.month);
      const from = budgets.find((b) => b.categoryId === a.fromCategoryId);
      const to = budgets.find((b) => b.categoryId === a.toCategoryId);
      if (!from || !to) throw new ServiceError("Those limits changed since this message. Ask your skyling to adjust them.");
      // the room is worked out again now, by the same rule the card used, never trusted from the card
      const room = await limitRoom(scope, from, today);
      if (room < a.cents) throw new ServiceError(`${from.categoryName} doesn't have ${usd(a.cents)} to spare any more (about ${usd(Math.max(0, room))}).`);
      // this month only: the standing limits carry on as they were (docs/backlog/2026-12-04-skyling-budgets.md)
      await setMonthLimit(scope, { month: a.month, categoryId: from.categoryId, limitCents: from.limitCents - a.cents });
      await setMonthLimit(scope, { month: a.month, categoryId: to.categoryId, limitCents: to.limitCents + a.cents });
      return {
        text: `Moved ${usd(a.cents)} from ${from.categoryName} (now ${usd(from.limitCents - a.cents)}) to ${to.categoryName} (now ${usd(to.limitCents + a.cents)}).`,
        undo: {
          budgets: [
            { categoryId: from.categoryId, limitCents: from.limitCents },
            { categoryId: to.categoryId, limitCents: to.limitCents },
          ],
          month: a.month,
        },
      };
    }
    case "block_time": {
      const ev = await createEvent(scope, tz, { title: a.title, date: a.date, startTime: a.start, endTime: a.end, kind: "study" });
      return { text: `Blocked ${formatDateStr(a.date, "EEE, MMM d")} ${a.start} to ${a.end} for "${a.title}".`, undo: { eventId: ev.id } };
    }
    case "create_task": {
      const t = await createTask(scope, tz, { title: a.title, dueDate: a.dueDate ?? today, reminder: "at_time" });
      return { text: `Added the to-do "${a.title}"${a.dueDate ? ` for ${formatDateStr(a.dueDate, "EEE, MMM d")}` : ""}.`, undo: { taskId: t.id } };
    }
    case "move_tasks": {
      const before = await scope.tx.select({ id: tasks.id, dueAt: tasks.dueAt, dueAllDay: tasks.dueAllDay }).from(tasks).where(eq(tasks.userId, scope.userId));
      const moved = before.filter((t) => a.taskIds.includes(t.id));
      for (const t of moved) await updateTask(scope, tz, t.id, { dueDate: a.to });
      return {
        text: `Moved ${moved.length} to-do${moved.length === 1 ? "" : "s"} to ${formatDateStr(a.to, "EEEE")}.`,
        undo: { tasks: moved.map((t) => ({ id: t.id, dueAt: t.dueAt?.toISOString() ?? null, dueAllDay: t.dueAllDay })) },
      };
    }
    case "contribute_goal": {
      const c = await contributeToGoal(scope, { goalId: a.goalId, amountCents: a.cents, date: today, note: "From your skyling" });
      return {
        text: `Recorded ${usd(a.cents)} toward your goal. (Skylings doesn't move money; set it aside in your bank too.)`,
        undo: { contributionId: c.contribution.id },
      };
    }
    case "open":
      return { text: "Opened.", href: a.href };
    case "ask":
      return { text: "Asked your skyling.", href: `/jarvis?ask=${encodeURIComponent(a.prompt)}` };
    case "consent":
      return { text: "Thanks. I'll learn from how you respond, and you can turn it off in Settings." };
    case "answer":
    case "promise_check":
    case "overdue_check":
      throw new ServiceError("Pick one of the answers.");
  }
}

/** A batch card with only the things still to answer, its buttons rebuilt to match (names come from the card's facts). */
function batchAction(
  m: { action: ProactiveAction | null; facts: Record<string, unknown> },
  items: { origin: "task" | "assignment"; id: string; due?: string }[],
): ProactiveAction {
  const a = m.action as Extract<ProactiveAction, { type: "overdue_check" }>;
  const names = new Map(((m.facts.items as { id: string; title: string }[] | undefined) ?? []).map((i) => [i.id, i.title]));
  return { ...a, items, choices: batchChoices(items.map((i) => names.get(i.id) ?? "it")) };
}

async function undoAction(scope: UserScope, undo: Record<string, unknown>, tz: string) {
  if (Array.isArray(undo.budgets))
    for (const b of undo.budgets as { categoryId: string; limitCents: number }[]) await setMonthLimit(scope, { month: String(undo.month), ...b });
  if (Array.isArray(undo.items) && !(await undoOverdue(scope, tz, undo))) throw new ServiceError("I couldn't bring that back: it is no longer in the trash.");
  if (typeof undo.eventId === "string") await deleteEvent(scope, undo.eventId);
  if (typeof undo.taskId === "string") await deleteTask(scope, undo.taskId);
  if (typeof undo.contributionId === "string") await deleteContribution(scope, undo.contributionId);
  if (typeof undo.memoryId === "string") await deleteMemory(scope, undo.memoryId).catch(() => undefined);
  if (Array.isArray(undo.tasks))
    for (const t of undo.tasks as { id: string; dueAt: string | null; dueAllDay: boolean }[])
      await scope.tx
        .update(tasks)
        .set({ dueAt: t.dueAt ? new Date(t.dueAt) : null, dueAllDay: t.dueAllDay })
        .where(eq(tasks.id, t.id));
}

/** A button on a Jarvis message. Every response is kept; it's how Jarvis learns what helps. */
export async function respondToMessage(scope: UserScope, user: User, id: string, response: Response, today: string, value?: string) {
  const m = await getMessage(scope, id, { lock: response === "do" || response === "undo" || response === "answer" });
  if (!m) throw new ServiceError("That message is gone.", "not_found");
  // a budget shift or a goal contribution, or taking one back, is a money write: refused while Money is locked (auth/money-writes.ts)
  if ((response === "do" || response === "undo") && isMoneyAction(m.action) && (await moneyLocked(user)))
    throw new ServiceError(MONEY_LOCKED_LINE, "forbidden");
  const set = (patch: Partial<typeof jarvisMessages.$inferInsert>) => scope.tx.update(jarvisMessages).set(patch).where(eq(jarvisMessages.id, id));
  switch (response) {
    case "do": {
      if (m.status === "done") return { text: m.result?.text ?? "Already done." };
      if (!m.action) {
        await set({ status: "done", actedAt: new Date() });
        return { text: "Got it." };
      }
      const r = await performAction(scope, user.timezone, m.action, today);
      if (m.action.type === "consent") await setJarvis(user, { learning: true });
      await set({ status: "done", actedAt: new Date(), result: { text: r.text, undo: r.undo } });
      return r;
    }
    case "undo": {
      const batchOpen = m.action?.type === "overdue_check" && !!m.action.batch && m.status === "new";
      if ((m.status !== "done" && !batchOpen) || !m.result?.undo || m.result.undone) throw new ServiceError("There's nothing to undo here.");
      await undoAction(scope, m.result.undo, user.timezone);
      const readd = m.result.undo.readd as { ref: { origin: "task" | "assignment"; id: string; due?: string }; at: number } | undefined;
      if (m.action?.type === "overdue_check" && m.action.batch && readd) {
        // the thing comes back onto the card, ready to be answered again
        const items = [...m.action.items];
        items.splice(Math.min(readd.at, items.length), 0, readd.ref);
        await set({ status: "new", action: batchAction(m, items), result: null });
        return { text: "Undone." };
      }
      await set({ status: "dismissed", result: { ...m.result, undone: true, text: `Undone: ${m.result.text}` } });
      return { text: "Undone." };
    }
    case "answer": {
      if (m.action?.type === "promise_check") {
        if (m.status === "done") return { text: m.result?.text ?? "Already answered." };
        if (!value || !m.action.choices.includes(value)) throw new ServiceError("Pick one of the answers.");
        const outcome = value === PROMISE_CHOICES.kept ? "kept" : value === PROMISE_CHOICES.moved ? "moved" : "broken";
        const now = new Date();
        let text: string;
        if (outcome === "moved") {
          await movePromise(scope, m.action.promiseId, user.timezone, now);
          text = promiseReply("moved", toneOf(user.preferences), { text: String(m.facts.text ?? ""), brokenRecent: 0, keptWeek: 0 }, m.dedupeKey.length);
        } else {
          const r = await resolvePromise(scope, m.action.promiseId, outcome, "you", now);
          const stats = await promiseStats(scope, now);
          // Already settled (for example by finishing the linked to-do): say so, don't flip it.
          text = r.changed
            ? promiseReply(outcome, toneOf(user.preferences), { text: r.promise.text, ...stats }, m.dedupeKey.length)
            : `That one is already ${r.promise.status}.`;
        }
        await set({ status: "done", actedAt: now, result: { text } });
        return { text };
      }
      if (m.action?.type === "overdue_check") {
        if (m.status === "done") return { text: m.result?.text ?? "Already answered." };
        if (m.status === "dismissed" || m.status === "muted") return { text: STALE_CARD };
        if (!value || !m.action.choices.includes(value)) throw new ServiceError("Pick one of the answers.");
        if (m.action.batch) {
          // one tap names one thing and one answer; the rest stay on the card
          const dec = decodeBatch(m.action.choices, value);
          const ref = dec && m.action.items[dec.index];
          if (!dec || !ref) throw new ServiceError("Pick one of the answers.");
          const r = await answerOverdue(scope, user.timezone, [ref], dec.answer, new Date());
          const left = m.action.items.filter((_, i) => i !== dec.index);
          await set({
            status: left.length ? "new" : "done",
            actedAt: new Date(),
            action: batchAction(m, left),
            result: { text: r.text, undo: r.undo ? { ...r.undo, readd: { ref, at: dec.index } } : undefined },
          });
          return r;
        }
        const r = await answerOverdue(scope, user.timezone, m.action.items, value, new Date());
        // "Not yet" on a handed-in email only closes the question; nothing was changed
        await set({ status: overdueAnswer(value)?.kind === "none" ? "dismissed" : "done", actedAt: new Date(), result: { text: r.text, undo: r.undo } });
        return r;
      }
      const q = m.action?.type === "answer" ? questionByKey(m.action.key) : undefined;
      const choices = m.action?.type === "answer" ? m.action.choices : [];
      if (!q || !value || !choices.includes(value)) throw new ServiceError("Pick one of the answers.");
      if (m.status === "done") return { text: m.result?.text ?? "Already answered." };
      const content = q.memory(value);
      const { memory, duplicate } = await createMemory(scope, { content, category: q.category }, "user");
      const text = `Saved to what I know about you: "${content}"`;
      await set({ status: "done", actedAt: new Date(), result: { text, undo: duplicate ? undefined : { memoryId: memory.id } } });
      return { text };
    }
    case "snooze":
      await set({ status: "snoozed", snoozedUntil: tomorrowMorning(user.timezone) });
      return { text: "I'll bring it back tomorrow morning." };
    case "dismiss":
      await set({ status: "dismissed" });
      if (m.kind === "consent") await setJarvis(user, { learning: false });
      return { text: "Okay, not now." };
    case "mute": {
      const muted = new Set(jarvisSettings(user.preferences).mutedKinds);
      muted.add(m.kind);
      await setJarvis(user, { mutedKinds: [...muted] });
      await set({ status: "muted" });
      return { text: "I won't suggest this again. You can bring it back in Settings, What your skyling knows." };
    }
    case "up":
    case "down":
      await set({ rating: response === "up" ? 1 : -1 });
      return { text: response === "up" ? "Thanks, more like this." : "Thanks, I'll adjust." };
  }
}

export async function setJarvis(user: User, patch: Partial<NonNullable<UserPreferences["jarvis"]>>) {
  await updatePreferences(getDb(), user.id, { jarvis: { ...user.preferences?.jarvis, ...patch } });
  user.preferences = { ...user.preferences, jarvis: { ...user.preferences?.jarvis, ...patch } };
}
