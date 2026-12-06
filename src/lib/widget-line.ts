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
  /\b(bills?|rent(s|ed)?|pay(s|ing|ment|ments|check|checks|roll|day)?|paid|owe[sd]?|owing|debts?|loans?|mortgage|tuition|salary|wages?|income|invoice|tax(es)?|budget\w*|savings?|cash|venmo|zelle|paypal|insurance|overdraft|fees?|deposit|refund|subscription|allowance|stipend|credit|debit)\b/,
  /\b\d{1,3}(,\d{3})+\b|\b\d+\.\d{2}\b/, // a figure with thousands or cents
  // other languages' money words (Arabic, Spanish, French, German)
  /(دولار|دينار|ريال|درهم|ليرة|جنيه|يورو|شيكل|إيجار|ايجار|راتب|فاتورة|قسط|ديون|قرض|مصاري|فلوس|مبلغ|ضريبة|دفع|ندفع|يدفع|تدفع|بدفع)/,
  /\b(dinero|alquiler|renta|factura|sueldo|deuda|pagar|loyer|facture|miete|rechnung|gehalt|geld)\b/,
];

const HEALTH = [
  /\b(health|medical|medic(ine|ation)s?|meds?|pills?|prescri\w*|pharmac\w*|doctors?|dr\.?|nurse|dentist|dental|orthodont\w*|optometr\w*|physio\w*|therap\w*|counsel\w*|psych\w*|clinic|hospital|surgery|checkup|check-up|appointment|diagnos\w*|vaccin\w*|injection|blood|lab results?|scan|mri|x-?ray|pregnan\w*|period|rehab\w*|detox|dialysis|chemo\w*|insulin|asthma|diabet\w*|allerg\w*|adhd|anxi\w*|depress\w*|panic|trauma|ptsd|cancer|sick|illness|injur\w*)\b/,
  /(مرض|دواء|علاج|طبيب|دكتور|عيادة|مستشفى|معالج|صحة)/,
  /\b(medicina|medicamento|médico|medico|dentista|terapia|consulta médica|médecin|ordonnance|arzt|zahnarzt)\b/,
];

/** True when this title may be said on a home screen as it is. An empty or missing title is not "plain": there is nothing to say. */
export function plainTitle(title: string | null | undefined): boolean {
  if (!title || !title.trim()) return false;
  const t = fold(title);
  return !MONEY.some((re) => re.test(t)) && !HEALTH.some((re) => re.test(t));
}

/** The words for a thing whose title is not said: its kind only. */
export function genericTitle(origin: "event" | "shift" | "assignment" | "task", kind?: string | null): string {
  if (origin === "shift") return "Work · Work"; // read by the note as "Work shift"
  if (origin === "assignment") return "Assignment";
  if (origin === "task") return "To-do";
  return kind === "class" ? "Class" : "Something";
}

/**
 * The title and course to put in the line: the real ones only when the Money lock is off and both are plain; otherwise the generic words.
 * (A course code or name rides before an assignment's title, so it is held to the same rule.)
 */
export function widgetWords(
  item: { origin: "event" | "shift" | "assignment" | "task"; kind?: string | null; title: string; subtitle?: string | null },
  moneyLock: boolean,
): { title: string; subtitle: string | null } {
  const shown = !moneyLock && plainTitle(item.title) && (!item.subtitle || plainTitle(item.subtitle));
  return shown ? { title: item.title, subtitle: item.subtitle ?? null } : { title: genericTitle(item.origin, item.kind), subtitle: null };
}
