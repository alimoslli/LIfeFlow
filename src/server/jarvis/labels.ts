import type { ToolResultRecord } from "../db/schema";
import { PLACES } from "@/lib/places";

const LABELS: Record<string, string> = {
  get_daily_briefing: "Reviewing your day",
  list_tasks: "Checking tasks",
  create_tasks: "Creating tasks",
  update_task: "Updating task",
  get_task: "Reading task",
  tonight: "Looking at your night",
  make_promise: "Saving your promise",
  list_promises: "Checking your promises",
  resolve_promise: "Updating your promise",
  cancel_promise: "Removing your promise",
  delete_task: "Preparing to delete task",
  list_projects: "Checking projects",
  create_project: "Creating project",
  list_courses: "Checking courses",
  grade_check: "Working out your grade",
  sync_canvas: "Syncing Canvas",
  create_course: "Creating course",
  list_assignments: "Checking assignments",
  import_assignments: "Saving assignments",
  update_assignment: "Updating assignment",
  delete_assignment: "Preparing to delete assignment",
  course_materials: "Course materials",
  get_agenda: "Checking your schedule",
  life_load: "Looking at your week",
  find_free_time: "Finding free time",
  create_events: "Adding to calendar",
  update_event: "Updating event",
  delete_event: "Preparing to delete event",
  list_accounts: "Reading account balances",
  spending_summary: "Analyzing transactions",
  compare_spending: "Comparing spending",
  query_transactions: "Searching transactions",
  add_transaction: "Recording transaction",
  list_categories: "Reading categories",
  budget_status: "Checking your limits",
  set_budget: "Saving your limit",
  remove_budget: "Removing that limit",
  recurring_payments: "Reviewing bills & subscriptions",
  money_findings: "Scanning your transactions",
  transactions_to_review: "Finding transactions to check",
  categorize_transactions: "Categorizing transactions",
  check_affordability: "Checking affordability",
  investment_holdings: "Reading investments",
  list_jobs: "Checking jobs",
  add_job: "Adding job",
  list_shifts: "Checking shifts",
  set_regular_hours: "Setting your regular hours",
  set_up_schedule: "Saving your schedule",
  add_paycheck: "Recording your paycheck",
  delete_habit: "Preparing to delete the habit",
  add_account: "Adding the account",
  add_shifts: "Adding shifts",
  record_shift_hours: "Recording hours",
  update_shift: "Updating shift",
  delete_shift: "Preparing to delete shift",
  work_earnings: "Adding up your hours",
  search_notes: "Searching notes",
  get_note: "Reading note",
  save_note: "Saving note",
  delete_note: "Preparing to delete note",
  money_overview: "Checking your money",
  sync_bank_accounts: "Syncing your banks",
  cash_forecast: "Forecasting your cash",
  budget_check: "Checking your budgets",
  suggest_budgets: "Building a budget plan",
  apply_budget_plan: "Saving budgets",
  recategorize_transaction: "Recategorizing",
  edit_transaction: "Updating transaction",
  delete_transaction: "Preparing to delete transaction",
  list_goals: "Checking your goals",
  create_goal: "Creating goal",
  update_goal: "Updating goal",
  delete_goal: "Preparing to delete goal",
  contribute_to_goal: "Preparing to record savings",
  goal_tradeoff: "Comparing options",
  plan_paycheck: "Planning your paycheck",
  find_subscriptions: "Finding subscriptions",
  debt_plan: "Building a debt plan",
  update_account_details: "Preparing to update account",
  emergency_fund_plan: "Planning your emergency fund",
  investment_overview: "Reviewing investments",
  investing_projection: "Projecting growth",
  monthly_money_report: "Preparing your money report",
  money_lesson: "Finding a lesson",
  search_email: "Searching your email",
  read_email: "Reading email",
  send_email: "Preparing to send email",
  sync_google_calendar: "Syncing Google Calendar",
  add_google_calendar_event: "Preparing to add to Google Calendar",
  get_health_summary: "Checking your health data",
  log_health: "Logging it",
  save_memory: "Remembering",
  update_memory: "Updating memory",
  recall_memories: "Remembering what you told me",
  make_paper_pack: "Finding sources for your paper",
  draft_shift_swap: "Writing a swap text",
  draft_extension_email: "Writing the email",
  draft_bill_date_move: "Writing a note to move the date",
  record_practice: "Saving how practice went",
  missed_practice: "Finding what you missed",
  find_school_dates: "Looking up your school's dates",
  plan_my_week: "Planning your week",
  book_week_plan: "Booking your week",
  list_memories: "Reading memory",
  forget_memory: "Forgetting",
  integration_status: "Checking integrations",
  draft_email: "Drafting email",
  read_attachment: "Reading attachment",
  web_search: "Searching the web",
  load_tools: "Getting ready",
  list_personal_goals: "Checking your goals",
  create_personal_goal: "Adding a goal",
  update_personal_goal: "Updating a goal",
  delete_personal_goal: "Deleting a goal",
  list_milestones: "Looking at your milestones",
  add_milestone: "Adding a milestone",
  update_milestone: "Updating a milestone",
  delete_milestone: "Deleting a milestone",
  goals_today: "Checking your goals",
  log_goal_checkin: "Saving your progress",
  update_course: "Updating course",
  delete_course: "Preparing to delete course",
  update_project: "Updating project",
  delete_project: "Preparing to delete project",
  update_job: "Updating job",
  remove_job: "Preparing to remove job",
  list_habits: "Checking habits",
  create_habit: "Starting a habit",
  check_habit: "Checking off habit",
  add_bill: "Tracking bill",
  update_bill: "Updating bill",
  delete_bill: "Preparing to stop tracking bill",
};

export const describeToolCall = (name: string) => LABELS[name] ?? name.replace(/_/g, " ");

/** Short factual summary of a tool result for the chat UI. */
export function describeToolResult(name: string, r: ToolResultRecord): { summary: string; viewAt?: string; sources?: { title: string; url: string }[] } {
  if (!r.ok) return { summary: r.error ?? "Failed" };
  const d = (r.data ?? {}) as Record<string, unknown>;
  const viewAt = typeof d.viewAt === "string" ? d.viewAt : undefined;
  const n = (k: string) => (Array.isArray(d[k]) ? (d[k] as unknown[]).length : 0);
  const plural = (c: number, w: string) => `${c} ${w}${c === 1 ? "" : "s"}`;
  // what was added, by name (owner, 2026-11-10: on Today the card says what was added; "Created 1 task" didn't)
  const named = (one: string, many: string) => {
    const c = n("created");
    const titles = Array.isArray(d.created)
      ? (d.created as { title?: unknown }[]).map((t) => t.title).filter((t): t is string => typeof t === "string" && !!t)
      : [];
    const head = c === 1 ? `${one} added` : `${c} ${many} added`;
    if (!titles.length) return head;
    return `${head}: ${titles.length > 2 ? `${titles.slice(0, 2).join(", ")} and ${titles.length - 2} more` : titles.join(" and ")}`;
  };
  switch (name) {
    case "web_search": {
      if (typeof d.unavailable === "string") return { summary: d.unavailable };
      const sources = Array.isArray(d.sources) ? (d.sources as { title: string; url: string }[]) : [];
      return { summary: sources.length ? `Read ${plural(sources.length, "source")}` : "No sources found", sources };
    }
    case "create_tasks": {
      // "reminder on" also lets the chat offer notifications the first time (components/jarvis/notify-ask.tsx)
      const reminders = Array.isArray(d.created) ? (d.created as { reminder?: boolean }[]).filter((t) => t.reminder).length : 0;
      return { summary: `${named("To-do", "to-dos")}${reminders ? " · reminder on" : ""}`, viewAt };
    }
    case "import_assignments": {
      const parts = [`Saved ${plural(Number(d.savedCount ?? 0), "assignment")}`];
      if (n("skippedDuplicates")) parts.push(`${n("skippedDuplicates")} already existed`);
      if (n("needsCourse")) parts.push(`${n("needsCourse")} need a course`);
      if (n("errors")) parts.push(`${n("errors")} failed`);
      return { summary: parts.join(" · "), viewAt };
    }
    case "create_events":
      return { summary: `${named("Event", "events")}${n("conflicts") ? ` · ${plural(n("conflicts"), "conflict")}` : ""}`, viewAt };
    case "add_shifts":
      return { summary: `Added ${plural(n("created"), "shift")}`, viewAt };
    case "save_memory":
    case "update_memory": {
      const summaries: Record<string, string> = {
        saved: "Saved to memory",
        updated: "Memory updated",
        proposed: "Suggested, waiting for your OK",
        already_known: "Already remembered",
        already_suggested: "Already waiting for your OK",
        previously_dismissed: "Not suggested again (you dismissed it)",
        suggestions_off: "Not saved: suggestions are off",
        too_many_pending: "Not saved: too many suggestions waiting",
        unchanged: "Nothing to change",
        approved_by_user: "Saved to memory (you approved)",
        dismissed_by_user: "Suggestion dismissed",
      };
      return { summary: summaries[String(d.status)] ?? "Done", viewAt: PLACES.memory.href };
    }
    case "forget_memory":
      return { summary: "Archived. You can restore it in Memory", viewAt: PLACES.memory.href };
    case "save_note":
      return { summary: `Note ${d.action ?? "saved"}`, viewAt };
    case "draft_email":
      return d.savedToGmail ? { summary: "Draft saved in Gmail (not sent)", viewAt } : { summary: "Draft prepared (not sent)" };
    case "search_email":
      return { summary: `Found ${plural(Number(d.count ?? 0), "email")}` };
    case "send_email":
      return { summary: d.sent ? "Sent (confirmed by Gmail)" : "Not sent" };
    case "sync_google_calendar": {
      const s = (d.synced ?? {}) as { total?: number };
      return { summary: `Synced ${plural(Number(s.total ?? 0), "event")}`, viewAt };
    }
    case "add_google_calendar_event":
      return { summary: "Added to Google Calendar", viewAt };
    default:
      return { summary: "Done", viewAt };
  }
}

/** A memory suggestion (Keep / Not now card) produced by this tool result, whether or not it's been decided since. */
export function memoryProposalOf(name: string, r: ToolResultRecord): { memoryId: string; content: string; replaces?: string } | null {
  if ((name !== "save_memory" && name !== "update_memory") || !r.ok) return null;
  const d = r.data as { status?: string; memory?: { id: string; content: string } | null; replaces?: { content: string } } | undefined;
  if (!d?.memory || !["proposed", "approved_by_user", "dismissed_by_user"].includes(d.status ?? "")) return null;
  return { memoryId: d.memory.id, content: d.memory.content, ...(d.replaces && { replaces: d.replaces.content }) };
}
