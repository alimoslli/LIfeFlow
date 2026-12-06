import { AssistantName } from "@/components/assistant-name";
import type { Metadata } from "next";
import Link from "next/link";
import { ActionButton, ActionForm } from "@/components/action-form";
import { PixelIcon, pixel, type IconLike } from "@/components/pixel/pixel-icon";
import { SubmitButton } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Card } from "@/components/ui/surface";
import { GoalClimb, GoalLine, type ClimbGoal } from "@/components/goals/climb";
import { HorizonHead } from "@/components/money/horizon";
import { SegmentedNav } from "@/components/ui/segmented-nav";
import { SkylingIcon } from "@/components/skylings/sprite";
import { formatDateStr, todayIn } from "@/lib/dates";
import { formatCents } from "@/lib/money";
import { cn } from "@/lib/utils";
import { requireUser, withCurrentUser } from "@/server/auth/current-user";
import { moneyLocked } from "@/server/auth/money-lock";
import { series } from "@/server/db/series";
import { MILESTONE_CATEGORIES, type MilestoneCategory } from "@/server/db/schema";
import { listAccounts } from "@/server/services/finance/accounts";
import { goalsWithPlans } from "@/server/services/finance/goals";
import { recentCheckins } from "@/server/services/goal-checkins";
import { listHabits } from "@/server/services/habits";
import { lifeTimeline, whenLabel, type TimelineItem } from "@/server/services/milestones";
import { listPersonalGoals } from "@/server/services/personal-goals";
import { AskJarvisButton, CelebrateGoal } from "../money/money-client";
import { checkHabitAction } from "../habits/actions";
import { HabitsSection } from "../habits/habits-section";
import { createMilestoneAction, deleteMilestoneAction, updateMilestoneAction } from "../milestones/actions";
import { closestAim } from "./closest";
import { shareOf } from "@/lib/goal-climb";
import "@/components/goals/goals.css";
import { AddSheet, GoalSheet } from "./goal-sheet";
import { MoneyGoalCard, NewMoneyGoal } from "./money-goal-card";
import { NewPersonalGoal, PersonalGoals } from "./personal-goals";

export const metadata: Metadata = { title: "Goals" };

const whole = (c: number) => formatCents(c).replace(/\.\d\d$/, "");

const VIEWS = [
  { key: "aiming", href: "/goals", label: "Aiming for" },
  { key: "done", href: "/goals?view=done", label: "Done" },
];

// our pixel pictures for each kind of moment
const CATEGORY: Record<MilestoneCategory, { label: string; icon: IconLike }> = {
  school: { label: "School", icon: pixel("class") },
  work: { label: "Work", icon: pixel("shift") },
  money: { label: "Money", icon: pixel("money") },
  health: { label: "Health", icon: pixel("health") },
  travel: { label: "Travel", icon: pixel("pin") },
  family: { label: "Family", icon: pixel("person") },
  personal: { label: "Personal", icon: pixel("star") },
};

const TELL_STORY =
  "I want to tell you about milestones in my life. Ask me one short question at a time about things I've done (school, work, moves, trips, achievements), and add each one to my milestones with the year.";
const PLAN_GOAL = "Help me set a goal. Ask me one question at a time about what I want to reach, then create it.";

const STREAK_UNIT = { daily: "days", weekly: "weeks", weekends: "weekends", payday: "paydays" } as const;

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ view?: string; imported?: string }> }) {
  const { view, imported } = await searchParams;
  const done = view === "done";
  // Personal goals and habits are always here; only money goals wait for the Money lock.
  const locked = await moneyLocked(await requireUser());
  const d = await withCurrentUser(async (s, u) => {
    const today = todayIn(u.timezone);
    if (done) {
      const items = await lifeTimeline(s, { includeMoney: !locked, tz: u.timezone });
      const personal = await listPersonalGoals(s);
      const [money, checkins] = await series(
        async () => (locked ? [] : await goalsWithPlans(s, today)),
        async () =>
          recentCheckins(
            s,
            personal.map((g) => g.id),
            1,
          ),
      );
      return { today, tz: u.timezone, items, personal, money, accounts: [], checkins, habits: [] };
    }
    const personal = await listPersonalGoals(s);
    const [money, accounts, habits] = await series(
      async () => (locked ? [] : await goalsWithPlans(s, today)),
      async () => (locked ? [] : await listAccounts(s, { types: ["depository", "investment", "cash"] })),
      async () => listHabits(s, today),
    );
    const checkins = await recentCheckins(s, [...personal.map((g) => g.id), ...money.map((g) => g.id)], 1);
    return { today, tz: u.timezone, items: [] as TimelineItem[], personal, money, accounts, checkins, habits };
  });
  const year = Number(d.today.slice(0, 4));

  const add = done ? (
    <AddSheet label="Milestone" title="Add a milestone">
      <Card className="p-5">
        <ActionForm action={createMilestoneAction} cheer={{ size: "big", label: "Milestone!" }} className="flex flex-col gap-3">
          <Field label="What happened" htmlFor="ms-title">
            <Input id="ms-title" name="title" required maxLength={200} placeholder="Graduated from high school" />
          </Field>
          <div className="flex gap-3">
            <Field label="When" htmlFor="ms-when" className="flex-1">
              <Input id="ms-when" name="when" maxLength={40} placeholder="2022 or May 2022" />
            </Field>
            <Field label="Kind" htmlFor="ms-cat" className="flex-1">
              <Select id="ms-cat" name="category" defaultValue="personal">
                {MILESTONE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY[c].label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <SubmitButton>Add milestone</SubmitButton>
        </ActionForm>
      </Card>
      <AskJarvisButton prompt={TELL_STORY}>
        <SkylingIcon className="h-5 w-5" /> Tell <AssistantName /> your story
      </AskJarvisButton>
    </AddSheet>
  ) : (
    <AddSheet label="Goal" title="Add a goal">
      <NewPersonalGoal />
      {!locked && <NewMoneyGoal accounts={d.accounts} />}
      <AskJarvisButton prompt={PLAN_GOAL}>
        <SkylingIcon className="h-5 w-5" /> Plan a goal with <AssistantName />
      </AskJarvisButton>
    </AddSheet>
  );

  return (
    <div className="ms-page mx-auto max-w-[640px] lg:max-w-[720px]">
      {!done && d.money.find((g) => g.milestoneToCelebrate) && (
        <CelebrateGoal
          goalId={d.money.find((g) => g.milestoneToCelebrate)!.id}
          name={d.money.find((g) => g.milestoneToCelebrate)!.name}
          percent={d.money.find((g) => g.milestoneToCelebrate)!.milestoneToCelebrate!}
          shown={d.money.find((g) => g.milestoneToCelebrate)!.percent}
        />
      )}
      <h1 className="sr-only font-display text-[2.375rem] leading-tight font-medium tracking-tight lg:not-sr-only lg:mb-2">Goals</h1>
      {/* the add control is coming to the top bar (owner's pictures); until it ships the page keeps its own, quietly */}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <SegmentedNav label="Goals" items={VIEWS} active={done ? "done" : "aiming"} />
        </div>
        <div className="flex min-h-[3.25rem] items-center" data-testid="goals-add">
          {add}
        </div>
      </div>

      {done ? <DoneView d={d} year={year} imported={imported} /> : <AimingView d={d} locked={locked} />}
    </div>
  );
}

type Data = {
  today: string;
  tz: string;
  items: TimelineItem[];
  personal: Awaited<ReturnType<typeof listPersonalGoals>>;
  money: Awaited<ReturnType<typeof goalsWithPlans>>;
  accounts: Awaited<ReturnType<typeof listAccounts>>;
  checkins: Awaited<ReturnType<typeof recentCheckins>>;
  habits: Awaited<ReturnType<typeof listHabits>>;
};

function AimingView({ d, locked }: { d: Data; locked: boolean }) {
  const openPersonal = d.personal.filter((g) => !g.doneAt);
  const activeMoney = d.money.filter((g) => g.status === "active");

  // every goal, as the page draws it: its real progress, its words, and its details for the sheet
  const goals: (ClimbGoal & { fraction: number | null; date: string | null })[] = [
    ...openPersonal.map((g) => {
      const share = shareOf(g.progress, g.target);
      const unit = g.unit ? ` ${g.unit}` : "";
      return {
        key: g.id,
        name: g.title,
        share,
        fraction: share,
        date: g.targetDate,
        flagWord: g.target != null ? `${g.target}${unit}` : g.targetDate ? formatDateStr(g.targetDate, "MMM d") : "Goal",
        said: g.target != null ? `${g.progress} of ${g.target}${unit}.` : g.targetDate ? `By ${formatDateStr(g.targetDate, "MMMM d")}.` : "Not done yet.",
        left: g.target != null ? `${Math.max(0, g.target - g.progress)} to go.` : undefined,
        aside: g.target != null ? `${g.progress} of ${g.target}${unit}` : g.targetDate ? `by ${formatDateStr(g.targetDate, "MMM d")}` : "not done yet",
        sheet: <PersonalGoals goals={[g]} checkins={d.checkins} />,
      };
    }),
    ...activeMoney.map((g) => {
      const share = shareOf(g.savedCents, g.targetCents);
      return {
        key: g.id,
        name: g.name,
        share,
        fraction: g.percent / 100,
        date: g.targetDate,
        flagWord: whole(g.targetCents),
        said: `${whole(g.savedCents)} of ${whole(g.targetCents)} saved.`,
        left: `${whole(Math.max(0, g.targetCents - g.savedCents))} to go.`,
        aside: `${whole(g.savedCents)} of ${whole(g.targetCents)}`,
        sheet: <MoneyGoalCard g={g} />,
      };
    }),
  ];
  const closest = closestAim(goals.map((g) => ({ key: g.key, fraction: g.fraction, date: g.date })));
  const lead = closest ? goals.find((g) => g.key === closest.key)! : null;
  const others = goals.filter((g) => g !== lead);
  // seven goals still fit one screen: the climb is shorter and each line is tighter
  const tight = others.length > 3;
  const habits = d.habits.filter((h) => h.active);

  return (
    <>
      {lead ? (
        <GoalClimb goal={lead} height={tight ? 196 : 236} />
      ) : (
        <section aria-label="Closest goal" className="mt-6">
          <p className="font-display text-[1.75rem] leading-tight font-medium">What are you aiming for?</p>
          <p className="mt-2 text-[0.9375rem] text-text-2">Run a 5K, read 12 books, save for a trip. Add a goal and your skyling starts walking to it.</p>
        </section>
      )}

      {(others.length > 0 || locked) && (
        <section aria-label="Also on the way" className="animate-rise">
          <HorizonHead title="Also on the way" aside={others.length > 0 ? others.length : undefined} />
          {others.length > 0 && (
            <ul className="mt-2">
              {others.map((g) => (
                <GoalLine key={g.key} goal={g} tight={tight} />
              ))}
            </ul>
          )}
          {locked && (
            <div className="mt-2 flex min-h-14 items-center gap-3.5">
              <PixelIcon name="lock" className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="text-[0.9375rem] font-semibold">Money goals</p>
                <p className="text-[0.8125rem] text-text-2">Behind your Money lock</p>
              </div>
              <Link href="/money" className="lf-sb lf-sb-app lf-sb-xs">
                Unlock
              </Link>
            </div>
          )}
          {goals.length > 0 && (
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-text-2">
              Tap a goal and its skyling stands on it. Reach the flag and it becomes a sun on its cloud.
            </p>
          )}
        </section>
      )}

      <section aria-label="Habits" className="mb-4">
        <HorizonHead title="Every day" aside={habits.length > 0 ? habits.length : undefined} />
        <ul className="mt-1">
          {habits.map((h) => (
            <li key={h.id} className="ms-row">
              <PixelIcon name="flame" className={cn("h-8 w-8", !h.current && "opacity-40 grayscale")} />
              <span className="min-w-0 flex-1">
                <span className="ms-n line-clamp-2 break-words">{h.title}</span>
                <span className="ms-d">{h.current > 0 ? `${h.current} ${STREAK_UNIT[h.cadence]} in a row` : "Start today"}</span>
              </span>
              <ActionButton
                action={checkHabitAction.bind(null, h.id, !h.doneThisPeriod)}
                title={h.doneThisPeriod ? `Uncheck ${h.title}` : `Done: ${h.title}`}
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2",
                  h.doneThisPeriod ? "border-accent bg-accent text-accent-text" : "border-border-strong text-transparent",
                )}
              >
                <PixelIcon name="check" className="h-5 w-5" />
              </ActionButton>
            </li>
          ))}
          <li>
            <GoalSheet title="Habits" className="ms-row w-full" trigger={<HabitsDoor empty={habits.length === 0} />}>
              <HabitsSection />
            </GoalSheet>
          </li>
        </ul>
      </section>
    </>
  );
}

function HabitsDoor({ empty }: { empty: boolean }) {
  return (
    <>
      <PixelIcon name="plus" className="h-6 w-6 shrink-0" />
      <span className="text-[0.9375rem] font-semibold">{empty ? "Start a habit" : "Add or manage habits"}</span>
    </>
  );
}

function groupLabel(i: TimelineItem, year: number) {
  if (!i.date) return "No date";
  const [y, m] = i.date.split("-").map(Number);
  if (i.precision === "year") return String(y);
  const month = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  return y === year ? month : `${month} ${y}`;
}

function DoneView({ d, year, imported }: { d: Data; year: number; imported?: string }) {
  const thisYear = d.items.filter((i) => i.date?.startsWith(String(year))).length;
  const groups: { label: string; items: TimelineItem[] }[] = [];
  for (const i of d.items) {
    const label = groupLabel(i, year);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(i);
    else groups.push({ label, items: [i] });
  }
  const [facts, ms, goals] = (imported ?? "").split(".").map(Number);

  return (
    <>
      {imported && (
        <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success" role="status">
          Imported{" "}
          {[facts ? `${facts} about you` : "", ms ? `${ms} milestone${ms === 1 ? "" : "s"}` : "", goals ? `${goals} goal${goals === 1 ? "" : "s"}` : ""]
            .filter(Boolean)
            .join(", ")}
          .
        </p>
      )}
      <section className="animate-rise mt-6" aria-label={`Done in ${year}`}>
        <p className="text-[0.9375rem] leading-snug">
          <b className="tabular">{thisYear}</b> done in {year}. Every goal you reach rises here as a sun and shines on your skyling&apos;s cloud.
        </p>
      </section>

      {d.items.length === 0 && (
        <section className="mt-4" aria-label="Your story">
          <p className="font-display text-[1.375rem] leading-snug font-medium">Your story starts here</p>
          <p className="mt-1 text-[0.9375rem] text-text-2">
            Add the things you&apos;ve done: graduating, a first job, moving out, a race you finished. Every goal you reach lands here too.
          </p>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <HorizonHead title={g.label} aside={g.items.length > 1 ? g.items.length : undefined} />
          <ol className="gl-suns">
            {g.items.map((i) => {
              const C =
                i.kind === "milestone" ? CATEGORY[i.category] : { label: "Goal reached", icon: i.kind === "money_goal" ? pixel("target") : pixel("goal") };
              const day = i.date && i.precision === "day" ? formatDateStr(i.date, "MMM d") : null;
              const personal = i.kind === "goal" ? d.personal.find((p) => p.id === i.id) : undefined;
              const money = i.kind === "money_goal" ? d.money.find((m) => m.id === i.id) : undefined;
              return (
                <li key={`${i.kind}-${i.id}`}>
                  <GoalSheet
                    title={i.title}
                    className="gl-sun w-full"
                    trigger={
                      <>
                        <span className="gl-sun-water" aria-hidden />
                        <span className="gl-sun-line" aria-hidden />
                        <PixelIcon name="today" className="gl-sun-art" />
                        <span className="gl-sun-mirror" aria-hidden>
                          <PixelIcon name="today" />
                        </span>
                        <span className="gl-sun-words">
                          <b>{i.title}</b>
                          <span>{[day ?? (i.date && i.precision !== "day" ? whenLabel(i) : null), C.label].filter(Boolean).join(" · ")}</span>
                        </span>
                      </>
                    }
                  >
                    {i.kind === "milestone" ? (
                      <ActionForm action={updateMilestoneAction.bind(null, i.id)} reset={false} showSuccess className="flex flex-col gap-3">
                        <Field label="What happened" htmlFor={`ms-t-${i.id}`}>
                          <Input id={`ms-t-${i.id}`} name="title" defaultValue={i.title} required maxLength={200} />
                        </Field>
                        <div className="flex gap-3">
                          <Field label="When" htmlFor={`ms-w-${i.id}`} className="flex-1">
                            <Input
                              id={`ms-w-${i.id}`}
                              name="when"
                              defaultValue={i.date ? (i.precision === "day" ? i.date : (whenLabel(i) ?? "")) : ""}
                              placeholder="2022 or May 2022"
                            />
                          </Field>
                          <Field label="Kind" htmlFor={`ms-c-${i.id}`} className="flex-1">
                            <Select id={`ms-c-${i.id}`} name="category" defaultValue={i.category}>
                              {MILESTONE_CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                  {CATEGORY[c].label}
                                </option>
                              ))}
                            </Select>
                          </Field>
                        </div>
                        <Field label="Note (optional)" htmlFor={`ms-n-${i.id}`}>
                          <Input id={`ms-n-${i.id}`} name="note" defaultValue={i.note ?? ""} maxLength={500} />
                        </Field>
                        <SubmitButton size="sm" className="self-end">
                          Save
                        </SubmitButton>
                        <ActionButton
                          action={deleteMilestoneAction.bind(null, i.id)}
                          confirm={`Delete "${i.title}"?`}
                          title={`Delete ${i.title}`}
                          className="flex items-center gap-1 self-start rounded-full px-3 py-1.5 text-sm text-danger hover:bg-danger-soft"
                        >
                          <PixelIcon name="trash" className="h-4 w-4" /> Delete
                        </ActionButton>
                      </ActionForm>
                    ) : personal ? (
                      <PersonalGoals goals={[personal]} checkins={d.checkins} />
                    ) : money ? (
                      <MoneyGoalCard g={money} />
                    ) : (
                      <p className="text-sm text-text-2">Goal reached.</p>
                    )}
                  </GoalSheet>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      <Link href="/jarvis/memory/import" className="ms-row mb-4">
        <PixelIcon name="download" className="h-8 w-8" />
        <span className="min-w-0 flex-1">
          <span className="ms-n">Import from ChatGPT or another AI</span>
          <span className="ms-d">Bring your story, milestones and goals in one paste.</span>
        </span>
      </Link>
    </>
  );
}
