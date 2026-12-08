/**
 * What may appear on the iPhone home screen. A home screen is seen by whoever stands next to the phone, so the widget names a thing only
 * when its title is plainly ordinary. A title that carries money (a sign, an amount, bill, rent, pay, owe ...) or health (medicine, doctor,
 * therapy ...) is said generically, and with the Money lock on every title is, whatever it says (owner's rule: nothing private on a lock
 * or home screen). Pure, so it is easy to test; the widget's server side (services/widget-next.ts) applies it before the line is made.
 */

/** Arabic-Indic and Persian digits read as ordinary digits, so an amount can't hide in them. */
const plainDigits = (t: string) => t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** Folds look-alikes and invisible characters the way the memory checks do (NFKC, zero-width and bidi marks removed). */
const fold = (t: string) =>
  plainDigits(t.normalize("NFKC"))
    // eslint-disable-next-line no-misleading-character-class
    .replace(/[​-‏‪-‮⁠-⁤﻿]/g, "")
    .toLowerCase();

const MONEY = [
  /[$€£¥₹₩₪₺₽₦฿¢]/, // any currency sign
  /\b\d[\d,.]*\s?(dollars?|bucks?|usd|eur|euros?|cad|gbp|pounds?|quid|pesos?|k)\b/,
  /\b(dollars?|bucks?|usd|euros?|pounds?|quid|pesos?)\b/,
  /\b(bills?|rent(s|ed)?|pay(s|ing|ment|ments|check|checks|roll|day)?|paid|owe[sd]?|owing|debts?|loans?|mortgage|tuition|salary|wages?|income|invoice|tax(es)?|budget\w*|savings?|cash|venmo|zelle|paypal|insurance|copay|co-pay|landlord|lease|overdraft|fees?|deposit|refund|subscription|allowance|stipend|credit|debit)\b/,
  /\b\d{1,3}(,\d{3})+\b|\b\d+\.\d{2}\b/, // a figure with thousands or cents
  // other languages' money words (Arabic, Spanish, French, German)
  /(دولار|دينار|ريال|درهم|ليرة|جنيه|يورو|شيكل|إيجار|ايجار|راتب|فاتورة|قسط|ديون|قرض|مصاري|فلوس|مبلغ|ضريبة|دفع|ندفع|يدفع|تدفع|بدفع)/,
  /\b(dinero|alquiler|renta|factura|sueldo|deuda|pagar|loyer|facture|miete|rechnung|gehalt|geld)\b/,
];

const HEALTH = [
  /\b(health|medical|medic(ine|ation)s?|meds?|pills?|prescri\w*|pharmac\w*|doctors?|dr\.?|nurse|dentist|dental|orthodont\w*|optometr\w*|physio\w*|therap\w*|counsel\w*|psych\w*|clinic|hospital|surgery|checkup|check-up|appointment|diagnos\w*|vaccin\w*|injection|blood|lab results?|scan|mri|x-?ray|pregnan\w*|period|rehab\w*|detox|rx|refill|urgent care|birth control|std|sti|therapist|parenthood|abortion|lawyer|attorney|court|probation|aa meeting|recovery|dialysis|chemo\w*|insulin|asthma|diabet\w*|allerg\w*|adhd|anxi\w*|depress\w*|panic|trauma|ptsd|cancer|sick|illness|injur\w*)\b/,
  /\b(ultrasound|sonogram|ob-?gyn|gyn\w*|obstetric\w*|midwife|fertility|ivf|hiv|plan b|morning[- ]after|contracepti\w*|iud|pap smear|mammogram|colonoscopy|biopsy|results?)\b/,
  /\b(zoloft|lexapro|prozac|xanax|adderall|ritalin|vyvanse|klonopin|ativan|valium|sertraline|fluoxetine|lithium|ssri|antidepress\w*|antibiotic\w*|opioid\w*|suboxone|methadone|narcan|naloxone|vape|weed|cannabis|marijuana)\b/,
  /\b(eating disorder|disorder|bulimi\w*|anorexi\w*|self[- ]harm|suicid\w*|bipolar|schizo\w*|ocd|autis\w*|sober\w*|sobriety|addict\w*|alcoholi\w*|na meeting|a\.?a\.? ?meeting|support group|12[- ]step|overdose|grief|abuse\w*|assault\w*|harass\w*|stalk\w*)\b/,
  /\b(parole|probation|bail|bond|hearing|arraign\w*|lawsuit|subpoena|warrant|custody|divorce|mediation|immigration|visa|asylum|deportation|citizenship|green card|daca|ice|police|arrest\w*|jail|prison|felony|misdemeanor|dui|restraining order|evict\w*|collections?|bankruptcy)\b/,
  /\b(grindr|tinder|hinge|bumble|feeld|onlyfans|dating|date with|hookup|breakup|break up|ex[- ]?(boyfriend|girlfriend)|boyfriend|girlfriend|crush|gay|lesbian|trans|queer|lgbt\w*|coming out|pride|church|mosque|synagogue|prayer|pray|religio\w*|bible|quran|torah|therapist|snap|medicaid|medicare|welfare|food stamps|wic|ebt|unemployment|payday|loan shark)\b/,
  /(مرض|دواء|علاج|طبيب|دكتور|عيادة|مستشفى|معالج|صحة)/,
  /\b(medicina|medicamento|médico|medico|dentista|terapia|consulta médica|médecin|ordonnance|arzt|zahnarzt)\b/,
];

/** True when this title may be said on a home screen as it is. An empty or missing title is not "plain": there is nothing to say. */
export function plainTitle(title: string | null | undefined): boolean {
  if (!title || !title.trim()) return false;
  const t = fold(title);
  return !MONEY.some((re) => re.test(t)) && !HEALTH.some((re) => re.test(t));
}

const TERM = "(?:fall|spring|summer|winter|autumn|term|semester|sem|quarter|trimester)";
const TERM_IN_BRACKETS = new RegExp(String.raw`[(\[][^)\]]*(?:${TERM}|\b(?:19|20)\d{2}\b|\bsec(?:tion)?\b)[^)\]]*[)\]]`, "gi");
const TERM_WORDS = new RegExp(String.raw`\b${TERM}\s*'?(?:19|20)?\d{2}\b|\b(?:19|20)\d{2}\s*${TERM}\b`, "gi");

/**
 * A course's own name without what the registrar added (owner, 2026-12-07): "MATH-2413-001 Calculus I (Fall 2026)" is "Calculus I".
 * The code at the front, the section, the term and a trailing section number are cut; a level at the end (I, II, III, IV, 1, 2, 3)
 * stays. Nothing left, or mostly digits, is "Class". Pure; the privacy checks (`plainTitle`) are separate and still apply.
 */
export function cleanCourseName(name: string | null | undefined): string {
  let t = (name ?? "")
    .normalize("NFKC")
    .replace(/[​-‏‪-‮⁠-⁤﻿]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  t = t.replace(TERM_IN_BRACKETS, " ").replace(TERM_WORDS, " ");
  t = t.replace(/\b(?:section|sect|sec)\.?\s*#?\s*[a-z0-9-]+\b/gi, " ");
  // the code at the front: "MATH-2413-001", "CS 101", "BIO 105L", "ECON.257"
  t = t.replace(/^\s*[A-Za-z]{2,6}[\s.-]?\d{2,4}[A-Za-z]?(?:[\s.-]+\d{1,3}[A-Za-z]?)?(?=$|[\s:–—-])/, " ");
  t = t.replace(/(?:^|\s)[-–—:|]+(?=\s|$)/g, " ");
  t = t.replace(/(?<=\S)\s+0\d{2}$|(?<=[A-Za-z])-\d{2,3}$/g, ""); // a trailing section number
  t = t
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "");
  const letters = (t.match(/\p{L}/gu) ?? []).length;
  const digits = (t.match(/\d/g) ?? []).length;
  if (!t || letters < 2 || digits > letters) return "Class";
  return t.length > 40 ? `${t.slice(0, 39).trimEnd()}…` : t;
}

/** The words for a thing whose title is not said: its kind only. */
export function genericTitle(origin: "event" | "shift" | "assignment" | "task", kind?: string | null): string {
  if (origin === "shift") return "Work · Work"; // read by the note as "Work shift"
  if (origin === "assignment") return "Assignment";
  if (origin === "task") return "To-do";
  return kind === "class" ? "Class" : "Something";
}

type WidgetItem = {
  origin: "event" | "shift" | "assignment" | "task";
  kind?: string | null;
  /** The item's own title: free text the person (or a calendar feed) typed. It is never said. */
  title: string;
  /** The linked course's name from the courses table (a class meeting's, an assignment's). */
  courseName?: string | null;
  /** The job's name from the employers table (a shift's). */
  employerName?: string | null;
};

/**
 * The words for the widget, by an allowlist: only a name the person gave to a course or a job (a record of its own, never a title typed
 * on an event, to-do or assignment) can be said, and only when it is plain by the checks above. A class meeting says its course's name,
 * a work shift its job's, an assignment its course's name and that it is due; everything else (events, to-dos, an assignment with no
 * course, anything new) and everything with the Money lock on is only its kind and its time. A denylist of private words would never be
 * complete, so the item's own title is never a candidate.
 */
/** Words that point at a place: a title that carries one is never said (a home screen is seen by others). */
const PLACE = [
  /@/,
  /\b\d{1,3}(st|nd|rd|th)\b/i, // 5th & Main
  /\S\s&\s\S/, // a corner
  /\b(at|near|inside|outside)\s+(the\s+|my\s+|a\s+)?(?!\d{1,2}(:\d{2})?\s*(am|pm)?\b)\S/i,
  /\b\d{1,5}\s+[a-z]+(\s+[a-z]+)?\s+(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|way|ct|court|pl|place)\b/i,
  /\b(apt|apartment|suite|unit|room|house|home|building|bldg|hall|campus|floor|address|downtown|airport|station)\b/i,
];

/**
 * A to-do's or event's own title, when it is plainly ordinary (owner's yes, 2026-12-07: "real names"): not money, not health (the checks
 * above), no place, never with the Money lock on, short. Otherwise null and the caller says the kind only.
 */
export function ownTitle(title: string | null | undefined, moneyLock: boolean): string | null {
  if (moneyLock || !plainTitle(title)) return null;
  const t = fold(title!);
  if (PLACE.some((re) => re.test(t))) return null;
  const clean = title!.normalize("NFKC").replace(/\s+/g, " ").trim();
  return clean.length > 40 ? `${clean.slice(0, 39).trimEnd()}\u2026` : clean;
}

export function widgetWords(item: WidgetItem, moneyLock: boolean): { title: string; subtitle: string | null } {
  const generic = { title: genericTitle(item.origin, item.kind), subtitle: null };
  if (moneyLock) return generic;
  if (item.origin === "event" && item.kind === "class" && plainTitle(item.courseName)) return { title: cleanCourseName(item.courseName), subtitle: null };
  if (item.origin === "shift" && plainTitle(item.employerName)) return { title: `Work · ${item.employerName!.trim()}`, subtitle: null };
  // "Calculus Assignment due tonight 11:59 PM": the course's name, then the plain word, never the assignment's own title
  if (item.origin === "assignment" && plainTitle(item.courseName)) return { title: "Assignment", subtitle: cleanCourseName(item.courseName) };
  return generic;
}
