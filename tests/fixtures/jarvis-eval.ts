/**
 * The Jarvis eval: real student questions, the fewest tool calls that answer each
 * one, and the answer we want back. tests/integration/jarvis-eval.test.ts seeds the
 * student below and checks that every question routes to the right skill, that the
 * skill allows the planned tools, that the plan fits the budget, and that the tool
 * results really contain the facts the answer quotes.
 *
 * To add a question: add an entry, run `npx vitest run tests/integration/jarvis-eval.test.ts`
 * (EVAL_PRINT=1 prints the tool results), then write the answer from those results only.
 *
 * The student: Monday Nov 2, 2026, 10 AM in New York. BIO 110 (MWF 10:00-10:50) with
 * Exam 2 on Thursday; ENG 102 with an essay draft due Wednesday; barista shifts at
 * Campus Coffee ($15/hr); six months of a messy real-looking bank feed; an emergency
 * fund goal; one to-do due today.
 */

/**
 * Person-to-person lines added on top of the bank feed, written the way real banks do (the owner's real miss:
 * "when was the last time I Zelled Omar Mousselli?" found nothing). Kept before September so month totals and
 * the 8-week averages in the other questions do not move. "OMARKET" must never match "Omar".
 */
export const EVAL_P2P = [
  { date: "2026-07-18", amountCents: -4000, description: "ZELLE TO MOUSSELLI OMAR 48213", merchantName: "Zelle" },
  { date: "2026-06-09", amountCents: -2500, description: "Zelle payment to OMAR M Conf# x7k2", merchantName: null },
  { date: "2026-07-30", amountCents: -900, description: "OMARKET 4412 ATLANTA GA", merchantName: "Omarket" },
  { date: "2026-06-21", amountCents: -1800, description: "ZELLE TO DANA REYES 77120", merchantName: "Zelle" },
];

export const EVAL_NOW = new Date("2026-11-02T15:00:00Z");

export type EvalCase = {
  id: string;
  question: string;
  /** Another clock for this question (default `EVAL_NOW`), and extra records to seed first (`seedTonightNight`). */
  now?: Date;
  seed?: "tonight-night";
  /** Asked by voice: every tool of the plan must be one a call is given (`VOICE_TOOLS`). */
  voice?: boolean;
  /** The skill the router must pick first ("none": no skill, the core tools answer it). */
  skill: string;
  /** The minimal tool plan, in order. */
  plan: { tool: string; args: Record<string, unknown> }[];
  /** Most tool calls a good answer needs. */
  budget: number;
  /** Text that must appear in the tool results (the facts the answer quotes). */
  facts: string[];
  /** The answer we want: short, real numbers only, one clear next step. */
  answer: string;
};

export const EVAL: EvalCase[] = [
  {
    id: "today",
    question: "What do I need to get done today?",
    skill: "daily-planner",
    plan: [{ tool: "get_daily_briefing", args: {} }],
    budget: 1,
    facts: ["2026-11-02 10:50", "2026-11-02 16:00", "Return library books", "2026-11-04 23:59", "2026-11-05 10:00"],
    answer:
      "You're in BIO 110 until 10:50, then work at Campus Coffee 4 to 9 PM. One to-do: return the library books. Coming up: your ENG 102 essay draft is due Wednesday at 11:59 PM and BIO 110 Exam 2 is Thursday at 10 AM. Use the 10:50 to 4 gap for the essay draft, and drop the books off on your way to work.",
  },
  {
    id: "afford",
    question: "Can I afford to spend $60 this weekend?",
    skill: "purchase-advisor",
    plan: [{ tool: "check_affordability", args: { amount: 60, byDate: "2026-11-08" } }],
    budget: 1,
    facts: [
      '"verdict":"no"',
      '"availableNow":842.17',
      '"name":"Rent Campus Edge Apts"',
      '"amount":118.4',
      '"averageDailySpending":30.62',
      '"availableAfter":-514.92',
    ],
    answer:
      "Not this weekend. You have $842.17 in checking, but rent ($950) usually comes out around the 1st and I don't see it yet. Progressive ($118.40) is due Thursday, plus a few small subscriptions. With your usual $30.62 a day (what you send people by Zelle and Venmo counts too), you'd be about $515 short by Sunday, even before the $60. Check that rent went through, and wait until your next paycheck lands.",
  },
  {
    id: "spending",
    question: "Where did my money go last month?",
    skill: "budget-coach",
    plan: [{ tool: "spending_summary", args: { from: "2026-10-01", to: "2026-10-31" } }],
    budget: 1,
    facts: [
      '"netSpending":2328.26',
      '"income":1304.13',
      '"name":"Housing"',
      '"amount":1052.73',
      '"name":"Starbucks","amount":88.85,"count":14',
      '"name":"Fees & Interest"',
    ],
    answer:
      "In October you spent $2,328.26 and $1,304.13 came in, so you ran $1,024.13 short. The big pieces: Housing $1,052.73 (rent $950, Georgia Power $102.73), Shopping $398.55 (mostly Amazon, $299.20 over 6 orders), Food & Dining $351.57 (Kroger $262.72, Starbucks $88.85 over 14 visits) and Bills & Subscriptions $209.51. You also paid $38 in bank fees. Halving Amazon and Starbucks would save about $194 a month.",
  },
  {
    id: "subscriptions",
    question: "What subscriptions am I paying for?",
    skill: "subscription-hunter",
    plan: [{ tool: "find_subscriptions", args: {} }],
    budget: 1,
    facts: [
      '"subscriptionsYearly":1301.16',
      // the monthly total and the count come from the tool (2026-11-27), so the answer's "8 subscriptions, $108.43 a month" is quoted, not added up
      '"subscriptionsMonthly":108.43',
      '"subscriptionCount":8',
      '"group":"Video streaming","names":["Netflix","Disney+","Hulu"],"yearly":401.64',
      '"name":"Hulu"',
      '"tracked":false',
    ],
    answer:
      "8 subscriptions, $108.43 a month ($1,301.16 a year): Planet Fitness $24.99, OpenAI $20, Netflix $15.49, Amazon Prime $14.99, Spotify $11.99, Disney+ $9.99, Hulu $7.99 and Apple $2.99. Netflix, Disney+ and Hulu do the same job ($401.64 a year together), so dropping one or two is the easiest win. Spotify, Prime and Hulu have offered student plans, worth checking. Your bills are separate: rent $950, Progressive $118.40, Georgia Power about $102.73 (it varies) and T-Mobile $68.12. I found all of these in your bank history. Want me to track them?",
  },
  {
    id: "due",
    question: "What's due this week?",
    skill: "study-coach",
    plan: [{ tool: "list_assignments", args: { view: "week" } }],
    budget: 1,
    facts: ['"title":"Argument essay draft"', "2026-11-04 23:59", '"title":"Exam 2"', "2026-11-05 10:00"],
    answer:
      "Two things: your ENG 102 Argument essay draft is due Wednesday at 11:59 PM, and BIO 110 Exam 2 is Thursday at 10 AM. Want me to block study time for the exam?",
  },
  {
    id: "work",
    question: "How many hours am I working this week and how much will I make?",
    skill: "shift-manager",
    plan: [{ tool: "work_earnings", args: { from: "2026-11-02", to: "2026-11-08" } }],
    budget: 1,
    facts: ['"shiftCount":3', '"paidHours":15.5'],
    answer:
      "15.5 paid hours over 3 shifts at Campus Coffee (the unpaid break on Saturday is already taken out). I can't predict what you'll make from hours, because pay changes with taxes, tips and pay periods; once your paycheck lands, it'll show what you actually got.",
  },
  {
    id: "hardest",
    question: "Which day this week is going to be the hardest?",
    skill: "smart-scheduler",
    plan: [{ tool: "life_load", args: {} }],
    budget: 1,
    facts: [
      '"label":"Today","level":"heavy","hours":8.5',
      '"label":"Wednesday","level":"heavy","hours":7.2',
      '"label":"Tomorrow","level":"light","hours":3.2',
      // the summary speaks in the day's own figure and names the nearest light day (2026-11-27; it used to say "about 9 hours")
      "Today is the fullest day at 8.5 hours. The nearest light day is Tomorrow (3.2 hours).",
    ],
    answer:
      "Today (8.5 hours): BIO 110 this morning, about 1.6 hours of Exam 2 prep, and work 4 to 9 PM. Wednesday is close behind (7.2 hours) with work 5 to 10 PM. Tomorrow is light (3.2 hours), so that's the day to get ahead on Exam 2 and the essay.",
  },
  {
    id: "todo",
    question: "Add a to-do to email my advisor by Friday",
    skill: "reminders-follow-up",
    plan: [{ tool: "create_tasks", args: { tasks: [{ title: "Email my advisor", dueDate: "2026-11-06" }] } }],
    budget: 1,
    facts: ['"title":"Email my advisor"', '"due":"2026-11-06"'],
    answer: "Added: Email my advisor, due Friday, Nov 6. It's in your to-dos.",
  },
  {
    id: "goal",
    question: "Am I on track for my savings goal?",
    skill: "savings-goals",
    plan: [{ tool: "list_goals", args: {} }],
    budget: 1,
    facts: ['"saved":350', '"target":1000', '"monthlyNeeded":335.36', '"onTrack":false', '"monthlyPace":0'],
    answer:
      "Not yet. Your emergency fund is at $350 of $1,000 (35%), with $650 to go by Dec 31. That's about $335.36 a month, and nothing has gone in recently. Want me to set up a weekly amount so you hit it?",
  },
  {
    id: "study",
    question: "Find me 2 hours to study for my BIO exam before Thursday",
    skill: "study-coach",
    plan: [
      { tool: "find_free_time", args: { from: "2026-11-02", to: "2026-11-04", minMinutes: 120 } },
      {
        tool: "create_events",
        args: { events: [{ title: "Study for BIO 110 Exam 2", date: "2026-11-03", startTime: "15:00", endTime: "17:00", kind: "study" }] },
      },
    ],
    budget: 2,
    facts: ['"start":"14:15","end":"22:00"', '"start":"2026-11-03 15:00","end":"2026-11-03 17:00"', '"conflicts":[]'],
    answer: "Booked: Study for BIO 110 Exam 2, Tuesday 3 to 5 PM. Tuesday afternoon is wide open and it's two days before the exam. It's on your calendar.",
  },
  {
    id: "zelle",
    question: "When was the last time I Zelled Omar Mousselli?",
    skill: "budget-coach",
    plan: [{ tool: "query_transactions", args: { search: "Omar Mousselli", limit: 5 } }],
    budget: 1,
    facts: [
      '"matchType":"exact"',
      '"date":"2026-07-18"',
      '"description":"ZELLE TO MOUSSELLI OMAR 48213"',
      '"date":"2026-06-09"',
      "Zelle payment to OMAR M Conf# x7k2",
    ],
    answer: "The last time was July 18: $40 to Omar Mousselli by Zelle. Before that, $25 on June 9. Want me to list everything you've sent him?",
  },
  {
    id: "catchup",
    question: "I'm behind, help me catch up this week",
    skill: "smart-scheduler",
    plan: [
      { tool: "get_agenda", args: { from: "2026-11-02", to: "2026-11-06" } },
      { tool: "find_free_time", args: { from: "2026-11-02", to: "2026-11-04", minMinutes: 60 } },
    ],
    budget: 2,
    facts: ['"title":"Argument essay draft"', "2026-11-04 23:59", '"title":"Exam 2"', "2026-11-05 10:00", '"start":"10:50","end":"16:00"'],
    // Target shape (about 35 words, no schedule, no headings): the next step with a real time, then one offer to book it.
    answer:
      "Start with the ENG 102 essay draft in your open time from 10:50 to 4 today, it's due Wednesday night. Then BIO 110 Exam 2 prep before Thursday at 10. Want me to block both around your shifts?",
  },
  {
    // The owner's real miss (2026-12-02, Mac 0.2.1): by voice it talked too long, didn't know his spending, and said "let me look at the screen".
    // Money is answered from the records (one spending_summary), in two sentences, never from the screen.
    id: "voice-spending",
    voice: true,
    question: "Where's my money going? I've been spending too much. Just look at how much I spent last month, you know this information.",
    skill: "budget-coach",
    plan: [{ tool: "spending_summary", args: { from: "2026-10-01", to: "2026-10-31" } }],
    budget: 1,
    facts: ['"netSpending":2328.26', '"income":1304.13', '"name":"Housing"', '"amount":1052.73'],
    answer:
      "In October you spent $2,328.26 and $1,304.13 came in. Housing was the biggest piece at $1,052.73. Want me to look at what you could trim from shopping and food?",
  },
  {
    // The owner's real miss (2026-12-02): "What's this exam?" was read off the screen, then "I have to study for it" added another exam.
    // The exam is already on the sky (BIO 110 Exam 2): the study block is saved linked to it, and no second exam appears.
    id: "study-screen-exam",
    voice: true,
    question: "I have to study for this exam, find me two hours on Wednesday afternoon",
    skill: "study-coach",
    plan: [
      {
        tool: "create_events",
        args: { events: [{ title: "Study for BIO 110 Exam 2", date: "2026-11-04", startTime: "14:00", endTime: "16:00", kind: "study" }] },
      },
    ],
    budget: 1,
    facts: ['"forThis":{"kind":"assignment"', '"title":"Exam 2"', '"day":"2026-11-05"', '"conflicts":[]'],
    answer:
      "Booked: Study for BIO 110 Exam 2, Wednesday 2 to 4 PM, linked to the Exam 2 that's already on your sky for Thursday at 10. I didn't add the exam again.",
  },
  {
    // Language "Aleppo (Halabi)" (owner, 2026-12-02; automatic since 2026-12-03, routed by the person's own message): the same facts as "today",
    // answered entirely in Halabi. The answer is the engineer's best attempt, FOR THE OWNER'S REVIEW (a native speaker); not a measured model answer.
    id: "today-halabi",
    voice: true,
    question: "شو لازم خلّص اليوم؟",
    skill: "none",
    plan: [{ tool: "get_daily_briefing", args: {} }],
    budget: 1,
    facts: ["2026-11-02 10:50", "2026-11-02 16:00", "Return library books", "2026-11-04 23:59", "2026-11-05 10:00"],
    answer:
      "عندك BIO 110 للساعة 10:50، وبعدين دوام بـ Campus Coffee من الساعة 4 للـ 9 بالليل. وفي شغلة وحدة بس: ترجّع كتب المكتبة. ولسا عندك مسوّدة مقالة ENG 102 لازم تسلّمها يوم الأربعاء الساعة 11:59 بالليل، وامتحان BIO 110 نهار الخميس الساعة 10. استغل الوقت بين 10:50 والـ 4 للمسوّدة، وارجع الكتب بطريقك ع الشغل. يلا، شو رأيك أحجزلك الوقت؟",
  },
  {
    // Language "Egyptian" (owner, 2026-12-03): the same facts as "today-halabi", asked and answered in Egyptian. The answer is the engineer's best
    // attempt, FOR THE OWNER'S REVIEW; not a measured model answer.
    id: "today-egyptian",
    voice: true,
    question: "إيه اللي لازم أخلصه النهارده؟",
    skill: "none",
    plan: [{ tool: "get_daily_briefing", args: {} }],
    budget: 1,
    facts: ["2026-11-02 10:50", "2026-11-02 16:00", "Return library books", "2026-11-04 23:59", "2026-11-05 10:00"],
    answer:
      "عندك BIO 110 الساعة 10:50، وبعدها شيفت في Campus Coffee من 4 لحد 9 بالليل. وفيه حاجة واحدة بس: ترجّع كتب المكتبة. ولسه عندك مسودة مقالة ENG 102 لازم تسلّمها يوم الأربع الساعة 11:59 بالليل، وامتحان BIO 110 يوم الخميس الساعة 10. استغل الوقت بين 10:50 و4 للمسودة، وارجع الكتب وإنت رايح الشغل. يلا، تحب أحجزلك الوقت؟",
  },
  {
    // Personality (owner, 2026-12-02: "very mature, very formal, very strict ... I want him to joke, make fun, and be my friend"): the same facts,
    // answered like a playful friend who still gives the one next step. No joke about the exam's stakes or grades; the tease is about the day.
    id: "thursday-playful",
    question: "What's Thursday looking like?",
    skill: "none",
    plan: [{ tool: "get_agenda", args: { from: "2026-11-05", to: "2026-11-05" } }],
    budget: 1,
    facts: ['"title":"Exam 2"', "2026-11-05 10:00"],
    answer:
      "Thursday is basically Exam 2 at 10 AM and not much else, so it's a one-main-character kind of day. Tonight and Wednesday are the real prep time. Want me to block two hours Wednesday afternoon so Thursday morning is just you showing up?",
  },
  // Keep last: it seeds an extra evening onto the shared student, which the questions above must not see.
  {
    // The owner's real miss (2026-12-02): 9:38 PM, the answer said "60 minutes left before 11" and "22 minutes are already in your study block",
    // treated a calendar block as fact and pushed a presentation day as homework. Phrases come from the tool, never from the model's sums.
    id: "tonight-night",
    question: "hey what can i do tonight",
    skill: "none",
    now: new Date("2026-11-03T02:38:00Z"),
    seed: "tonight-night",
    plan: [{ tool: "tonight", args: {} }],
    budget: 1,
    facts: [
      "1 hour 22 minutes until 11 PM",
      "Anthropology study 9:30 to 10:00 PM is only a plan on the calendar",
      "Best move: Reading quiz 6 due today 11:30 PM, 1 hour 52 minutes from now",
      "ask if anything is left before suggesting it",
    ],
    // One move and why; the study block is a plan, the presentation entry is a question, the finished brief is not mentioned.
    answer:
      "Best move tonight: Reading quiz 6, it's due at 11:30 PM and you have 1 hour 22 minutes until 11. You'd planned Anthropology study until 10, but that's only on the calendar, so skip it if it's not happening. Is anything still left for the Final Case Presentations, or is that just the class day?",
  },
];
