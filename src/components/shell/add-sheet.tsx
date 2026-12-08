"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { createEventAction } from "@/app/(app)/calendar/actions";
import { EventForm } from "@/app/(app)/calendar/event-dialog";
import { createTransactionAction, createRecurringAction } from "@/app/(app)/finances/actions";
import { BillForm } from "@/app/(app)/finances/bills/bill-row";
import { TransactionForm } from "@/app/(app)/finances/forms";
import { MilestoneForm, MoneyGoalForm, PersonalGoalForm } from "@/app/(app)/goals/new-goal-forms";
import { createAssignmentAction, createCourseAction } from "@/app/(app)/school/actions";
import { AssignmentForm, CourseForm } from "@/app/(app)/school/forms";
import { setAiConsentAction } from "@/app/(app)/settings/actions";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { PixelName } from "@/components/pixel/art";
import { PinCard } from "@/components/screen/pin-card";
import { cheerSkylings } from "@/components/skylings/night";
import { SkylingIcon } from "@/components/skylings/sprite";
import { SkyButton } from "@/components/skylings/sky-button";
import { FormError } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toaster";
import { celebrate } from "@/components/motion/burst";
import { cn } from "@/lib/utils";
import type { Proposal } from "@/lib/screen-pin";
import { ADD_OPEN, type AddKind, type AddOpen } from "./add-slot";
import { useShell } from "./app-shell";

/** Everything that can be put on the sky by hand. To-dos and shifts use the quick-add forms (offline-safe); the rest open in this sheet. */
type Hand = "todo" | "event" | "goal" | "spend" | "bill" | "course" | "assignment" | "shift" | "milestone";
type Step = "menu" | "photo" | Hand;

const BASE: Hand[] = ["todo", "event", "goal", "spend", "bill", "course", "assignment", "shift", "milestone"];
const HAND: Record<Hand, { label: string; icon: PixelName; title: string }> = {
  todo: { label: "To-do", icon: "todo", title: "Add a to-do" },
  event: { label: "Event", icon: "pin", title: "New event" },
  goal: { label: "Goal", icon: "goal", title: "Add a goal" },
  spend: { label: "Spend", icon: "money", title: "Add a transaction" },
  bill: { label: "Bill", icon: "bill", title: "Add a bill" },
  course: { label: "Class", icon: "class", title: "Add a course" },
  assignment: { label: "Assignment", icon: "exam", title: "Add an assignment" },
  shift: { label: "Shift", icon: "shift", title: "Add a shift" },
  milestone: { label: "Milestone", icon: "star", title: "Add a milestone" },
};
/** The page's own kind goes first (owner's pictures v6-8, v7-1); the rest keep their order. */
const FIRST: Record<AddKind, Hand | null> = {
  today: null,
  todo: "todo",
  event: "event",
  goal: "goal",
  bill: "bill",
  spend: "spend",
  school: "course",
  shift: "shift",
};

export function orderedKinds(kind: AddKind | null, opts: { milestonesFirst?: boolean; locked?: boolean } = {}): Hand[] {
  const first = opts.milestonesFirst && kind === "goal" ? "milestone" : kind ? FIRST[kind] : null;
  const rest = BASE.filter((k) => k !== first);
  const all = first ? [first, ...rest] : rest;
  // money kinds wait behind the Money lock, as the pages do
  return opts.locked ? all.filter((k) => k !== "spend" && k !== "bill") : all;
}

type Ctx = {
  today: string;
  locked: boolean;
  accounts: { id: string; name: string }[];
  allAccounts: { id: string; name: string }[];
  courses: { id: string; name: string; code: string | null }[];
  categories: { id: string; name: string; parentId: string | null }[];
};

const PLAN_GOAL = "Help me set a goal. Ask me one question at a time about what I want to reach, then create it.";
const TELL_STORY =
  "I want to tell you about milestones in my life. Ask me one short question at a time about things I've done (school, work, moves, trips, achievements), and add each one to my milestones with the year.";

/**
 * The add sheet (owner's pictures v6-8a, 8c, v7-1; approved 2026-12-06): "Bring it in", from the add control in the top bar. Up top the
 * ways the skyling finds things for you (your school, calendar, bank, a photo, an email, telling it), then "Or add it by hand" with the
 * page's own kind first. Everything it saves goes through the existing forms and actions; what lands is said by the skyling with a real Undo.
 */
export function AddSheet() {
  const { openJarvis, assistantName, aiConsent } = useShell();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("menu");
  const [page, setPage] = useState<AddKind | null>(null);
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [failed, setFailed] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [milestonesFirst, setMilestonesFirst] = useState(false);
  const who = assistantName;

  const load = useCallback(async () => {
    setFailed(false);
    const r = await fetch("/api/quick-add?full=1").catch(() => null);
    if (!r?.ok) return setFailed(true);
    setCtx((await r.json()) as Ctx);
  }, []);

  useEffect(() => {
    const on = (e: Event) => {
      const kind = ((e as CustomEvent<AddOpen>).detail?.kind ?? null) as AddKind | null;
      const q = new URLSearchParams(window.location.search);
      const d = q.get("date");
      setPage(kind);
      setDate(d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
      setMilestonesFirst(window.location.pathname === "/goals" && q.get("view") === "done");
      setStep("menu");
      setOpen(true);
      void load();
    };
    window.addEventListener(ADD_OPEN, on);
    return () => window.removeEventListener(ADD_OPEN, on);
  }, [load]);

  const close = () => setOpen(false);
  const kinds = orderedKinds(page, { milestonesFirst, locked: ctx?.locked });
  const pick = (k: Hand) => {
    // a to-do and a shift keep their own forms (they work offline); the sheet hands over to them
    if (k === "todo" || k === "shift") {
      close();
      window.dispatchEvent(new CustomEvent("lf:quick-add", { detail: k }));
      return;
    }
    setStep(k);
  };
  const go = () => close();

  const title = step === "menu" ? "Bring it in" : step === "photo" ? "A picture of your schedule" : HAND[step].title;
  const needsData = step !== "menu" && step !== "photo" && step !== "todo" && step !== "shift" && step !== "goal" && step !== "milestone";

  return (
    <Sheet open={open} onClose={close} title={title}>
      {step !== "menu" && (
        <button
          type="button"
          onClick={() => setStep("menu")}
          className="tap -ml-2 mb-1 flex items-center gap-1.5 text-sm font-medium text-text-2"
          data-testid="add-back"
        >
          <PixelIcon name="back" className="h-4 w-4" /> Back
        </button>
      )}

      {step === "menu" && (
        <div className="flex flex-col gap-5" data-testid="add-menu">
          <p className="-mt-1 text-[0.9375rem] text-text-2">{who} finds it. You check it before it lands.</p>
          <ul className="grid grid-cols-1 gap-x-3 gap-y-1 min-[380px]:grid-cols-2 [&>li]:min-w-0">
            <Way icon="school" name="Your school" line="A Canvas link" href="/settings/integrations" onGo={go} />
            <Way icon="calendar" name="Your calendar" line="Google or Outlook" href="/settings/integrations" onGo={go} />
            <Way icon="card" name="Your bank" line="Spending, bills, pay" href="/finances/accounts" onGo={go} />
            <Way icon="note" name="A photo" line="A class or work schedule" onPick={() => setStep("photo")} />
            <Way icon="mail" name="An email" line={`Forward it to ${who}`} href="/inbox" onGo={go} />
            <Way
              custom={<SkylingIcon className="h-8 w-8" />}
              name={`Tell ${who}`}
              line="Type it or say it"
              onPick={() => {
                close();
                openJarvis();
              }}
            />
          </ul>
          <div>
            <h3 className="font-display text-xl font-medium">Or add it by hand</h3>
            <ul className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1 min-[400px]:grid-cols-4" data-testid="add-hand">
              {kinds.map((k) => (
                <li key={k}>
                  <button
                    type="button"
                    data-add-kind={k}
                    onClick={() => pick(k)}
                    className="lf-add-kind tap flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-2xl px-1 py-2 text-[0.8125rem] font-medium"
                  >
                    <PixelIcon name={HAND[k].icon} className="h-8 w-8" />
                    <span className="max-w-full truncate">{HAND[k].label}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {step === "photo" && <PhotoStep who={who} aiOn={aiConsent} ctx={ctx} close={close} />}

      {step === "goal" && (
        <div className="flex flex-col gap-4 pt-1">
          <PersonalGoalForm onSuccess={close} />
          {ctx && !ctx.locked && (
            <details className="group">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-accent">A money goal instead</summary>
              <div className="pt-2">
                <MoneyGoalForm accounts={ctx.allAccounts} onSuccess={close} />
              </div>
            </details>
          )}
          <button
            type="button"
            className="lf-sb lf-sb-app lf-sb-sm self-start"
            onClick={() => {
              close();
              openJarvis(PLAN_GOAL);
            }}
          >
            <SkylingIcon className="h-5 w-5" /> Plan a goal with {who}
          </button>
        </div>
      )}

      {step === "milestone" && (
        <div className="flex flex-col gap-4 pt-1">
          <MilestoneForm onSuccess={close} />
          <button
            type="button"
            className="lf-sb lf-sb-app lf-sb-sm self-start"
            onClick={() => {
              close();
              openJarvis(TELL_STORY);
            }}
          >
            <SkylingIcon className="h-5 w-5" /> Tell {who} your story
          </button>
        </div>
      )}

      {needsData && !ctx && (
        <div className="py-4">
          {failed ? (
            <>
              <FormError message="This needs a connection. Check yours and try again." />
              <button type="button" onClick={() => void load()} className="lf-sb lf-sb-app lf-sb-sm mt-3">
                Try again
              </button>
            </>
          ) : (
            <p role="status" className="text-sm text-text-2">
              One moment…
            </p>
          )}
        </div>
      )}

      {ctx && step === "event" && <EventForm action={createEventAction} defaultDate={date ?? ctx.today} courses={ctx.courses} onSuccess={close} />}
      {ctx && step === "bill" && <BillForm action={createRecurringAction} today={ctx.today} onSuccess={close} />}
      {ctx &&
        step === "spend" &&
        (ctx.accounts.length === 0 ? (
          <p className="py-4 text-sm text-text-2">Connect a bank or add an account on Money, Accounts first.</p>
        ) : (
          <TransactionForm action={createTransactionAction} accounts={ctx.accounts} categories={ctx.categories} today={ctx.today} onSuccess={close} />
        ))}
      {ctx && step === "course" && <CourseForm action={createCourseAction} onSuccess={close} />}
      {ctx &&
        step === "assignment" &&
        (ctx.courses.length === 0 ? (
          <div className="flex flex-col items-start gap-3 py-4">
            <p className="text-sm text-text-2">An assignment belongs to a class. Add the class first.</p>
            <button type="button" onClick={() => setStep("course")} className="lf-sb lf-sb-sun lf-sb-sm">
              Add a class
            </button>
          </div>
        ) : (
          <AssignmentForm action={createAssignmentAction} courses={ctx.courses} onSuccess={close} />
        ))}
    </Sheet>
  );
}

/** One way of bringing something in: a link to where it is connected, or a step in this sheet. No box, just the picture and two lines. */
function Way({
  icon,
  custom,
  name,
  line,
  href,
  onGo,
  onPick,
}: {
  icon?: PixelName;
  custom?: React.ReactNode;
  name: string;
  line: string;
  href?: string;
  onGo?: () => void;
  onPick?: () => void;
}) {
  const body = (
    <>
      {custom ?? <PixelIcon name={icon!} className="h-8 w-8" />}
      <span className="min-w-0">
        <span className="block truncate text-[0.9375rem] font-semibold">{name}</span>
        <span className="block truncate text-[0.8125rem] text-text-2">{line}</span>
      </span>
    </>
  );
  const cls = "lf-add-kind tap flex min-h-14 w-full items-center gap-3 rounded-2xl px-1 py-2 text-left";
  return (
    <li>
      {href ? (
        <Link href={href} onClick={onGo} className={cls}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onPick} className={cls}>
          {body}
        </button>
      )}
    </li>
  );
}

/**
 * A picture of a class or work schedule, read by the skyling and checked by the person before anything is added; then the same
 * card the screen reader uses, whose save lands as the skyling's own words with a real Undo.
 */
function PhotoStep({ who, aiOn, ctx, close }: { who: string; aiOn: boolean; ctx: Ctx | null; close: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"idle" | "reading" | "card" | "empty">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const read = async (file: File | undefined) => {
    if (!file) return;
    setState("reading");
    setProblem(null);
    try {
      if (!aiOn) {
        const c = await setAiConsentAction(true);
        if (!c?.ok) throw new Error(c?.error || "Couldn't read that just now. Try again.");
      }
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/setup/schedule", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as { proposal?: Proposal; error?: string } | null;
      if (!res.ok || !data?.proposal) throw new Error(data?.error || "Couldn't read that just now. Try again.");
      const found = data.proposal.classes.length || data.proposal.jobs.length || (data.proposal.deadlines?.length ?? 0);
      setProposal(data.proposal);
      setState(found ? "card" : "empty");
    } catch (e) {
      setProblem(e instanceof Error && e.message ? e.message : "Couldn't read that just now. Try again.");
      setState("idle");
    } finally {
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="flex flex-col gap-3 pt-1">
      <input
        ref={input}
        type="file"
        accept="image/*,application/pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="add-photo-file"
        onChange={(e) => void read(e.target.files?.[0])}
      />
      {state === "card" && proposal && ctx ? (
        <PinCard
          proposal={proposal}
          today={ctx.today}
          onClose={close}
          cheer={() => {
            cheerSkylings();
            celebrate(null, "small", "On your sky");
          }}
          onLanded={(message, undo) => {
            const said = message.startsWith("Added ") ? `I added ${message.slice(6)}` : message;
            toast(said, {
              by: "skyling",
              action: {
                label: "Undo",
                run: async () => {
                  const ok = await undo();
                  toast(ok ? "Took that back." : "Couldn't take that back.", { tone: ok ? "success" : "danger", by: "skyling" });
                },
              },
            });
          }}
          className="w-full max-h-none rounded-none bg-transparent p-0 shadow-none ring-0"
        />
      ) : (
        <>
          <p className="text-sm text-text-2">
            A screenshot or photo of your class schedule or your work schedule. {who} reads the times and you check them before anything is added. The picture
            isn&apos;t kept.
          </p>
          {!aiOn && (
            <p className="text-xs text-muted">
              To read it, {who} sends the picture to OpenAI, our provider, who don&apos;t use it to train their models. Choosing a picture allows this. You can
              turn it off anytime in Settings.
            </p>
          )}
          {state === "empty" && (
            <p role="status" className="text-sm text-text-2">
              {who} couldn&apos;t find classes or shifts in that picture. Try a clearer one, or one that shows the days and times.
            </p>
          )}
          {state === "reading" && (
            <p role="status" className="text-sm text-text-2">
              {who} is reading your schedule…
            </p>
          )}
          {problem && <FormError message={problem} />}
          <SkyButton onClick={() => input.current?.click()} disabled={state === "reading"} className={cn("w-full justify-between pl-6")}>
            {state === "reading" ? "Reading…" : "Choose a picture"}
          </SkyButton>
          <Link href="/inbox" onClick={close} className="tap flex items-center gap-2 text-sm font-medium text-accent">
            <PixelIcon name="mail" className="h-4 w-4" /> A bill or a receipt? Add it in the inbox
          </Link>
        </>
      )}
    </div>
  );
}
