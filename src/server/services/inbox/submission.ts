import { and, eq, ne } from "drizzle-orm";
import { composeMessage } from "@/lib/jarvis-voice";
import { SUBMISSION_CHOICES } from "@/lib/overdue-check";
import { normalizeText } from "@/lib/utils";
import { assignments, courses, jarvisMessages } from "../../db/schema";
import type { UserScope } from "../../db/with-user";

/**
 * A real source for "did you hand it in": the school's own "received" email (Canvas "Submission Received", Gradescope
 * "Successfully submitted"). Called only for mail whose sender passed SPF/DKIM (`senderAuthenticated`) and whose address is the
 * school tool's own domain. It never ticks anything: it only asks, and only when exactly ONE open assignment matches by class
 * and title. The words shown come from our own assignment row, never from the email, so email text can't write the card.
 */
const SOURCES = [
  { name: "Canvas", hosts: ["notifications.instructure.com", "instructure.com"], subject: /^\s*Submission Received:\s*(.{3,300})$/i },
  {
    name: "Gradescope",
    hosts: ["gradescope.com", "mail.gradescope.com", "notifications.gradescope.com"],
    subject: /^\s*Successfully submitted\s+(.{3,300})$/i,
  },
] as const;

// The school tools' own sending hosts, exact matches only (no other subdomains). This list is from memory: check it against real
// Canvas and Gradescope emails before relying on it; a host missing here only means no question is asked.
const fromDomain = (address: string, hosts: readonly string[]) => hosts.includes(address.toLowerCase().split("@")[1] ?? "");

/** "<title>, <class>" (Canvas) or "<title> for <class>" (Gradescope), every way the words could split. */
export function parseSubmission(address: string, subject: string): { from: string; splits: { title: string; course: string }[] } | null {
  for (const s of SOURCES) {
    if (!fromDomain(address, s.hosts)) continue;
    const rest = subject.match(s.subject)?.[1]?.trim();
    if (!rest) return null;
    const splits: { title: string; course: string }[] = [];
    const sep = s.name === "Canvas" ? /,/g : /\s(?:for|in|to)\s/gi;
    for (const m of rest.matchAll(sep)) {
      const title = rest.slice(0, m.index).trim();
      const course = rest.slice(m.index! + m[0].length).trim();
      if (title && course) splits.push({ title, course });
    }
    return { from: s.name, splits };
  }
  return null;
}

const sameCourse = (wanted: string, c: { code: string | null; name: string }) => {
  const w = normalizeText(wanted);
  if (w.length < 3) return false;
  return [c.code, c.name, [c.code, c.name].filter(Boolean).join(" ")].some((x) => {
    const n = x ? normalizeText(x) : "";
    return n.length >= 3 && (n === w || (Math.min(n.length, w.length) >= 4 && (n.includes(w) || w.includes(n))));
  });
};

/** Asks "Tick it?" when exactly one open assignment matches. Zero or two or more: says nothing. Returns whether it asked. */
export async function askAboutSubmission(scope: UserScope, tz: string, address: string, subject: string): Promise<boolean> {
  const parsed = parseSubmission(address, subject);
  if (!parsed || !parsed.splits.length) return false;
  const open = await scope.tx
    .select({ id: assignments.id, title: assignments.title, code: courses.code, name: courses.name })
    .from(assignments)
    .innerJoin(courses, eq(courses.id, assignments.courseId))
    .where(and(eq(assignments.userId, scope.userId), ne(assignments.status, "done")));
  const hits = new Map<string, (typeof open)[number]>();
  for (const sp of parsed.splits) for (const a of open) if (normalizeText(a.title) === normalizeText(sp.title) && sameCourse(sp.course, a)) hits.set(a.id, a);
  if (hits.size !== 1) return false;
  const a = [...hits.values()][0];
  const course = a.code || a.name;
  const facts = { title: a.title, course, from: parsed.from, items: [{ origin: "assignment", id: a.id, title: a.title, course }] };
  const { title, body } = composeMessage("submission_seen", facts, "friend", { brief: true });
  const [row] = await scope.tx
    .insert(jarvisMessages)
    .values({
      userId: scope.userId,
      kind: "submission_seen",
      topic: "school",
      dedupeKey: `submission:${a.id}`,
      title,
      body,
      facts,
      action: { type: "overdue_check", label: "Answer", items: [{ origin: "assignment", id: a.id }], choices: SUBMISSION_CHOICES },
      priority: 70,
      slot: "email",
    })
    .onConflictDoNothing()
    .returning({ id: jarvisMessages.id });
  void tz;
  return !!row;
}
