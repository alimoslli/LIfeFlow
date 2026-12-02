/**
 * Is this the same piece of work said another way? (owner, 2026-12-02: the same exam was added twice, once read off the screen and once
 * told.) Pure words, no records: `sameWork("Calc midterm", "Calculus 101: Midterm exam")`. A study block is a different thing from the
 * exam it is for ("Study for the midterm" never matches "Midterm"), and numbers always count ("Quiz" is not "Quiz 2").
 */

const FILLER = new Set(["the", "my", "for", "a", "an", "of", "to", "on", "due", "draft", "and", "it", "this", "that", "our"]);
const STUDY = new Set(["study", "studying", "studies", "prep", "prepare", "preparing", "review", "reviewing", "revise", "revision", "practice", "cram"]);
const EXAMISH = new Set(["exam", "exams", "test", "examination"]);

const words = (t: string) =>
  t
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Whether a title is a study block, and what is left of it once the study words are taken out ("Study for Calc midterm" gives "Calc midterm"). */
export function studyWords(title: string): { study: boolean; rest: string } {
  const all = words(title);
  return { study: all.some((w) => STUDY.has(w)), rest: all.filter((w) => !STUDY.has(w)).join(" ") };
}

function keyWords(title: string, course: string[]) {
  const skip = new Set(course.flatMap(words));
  const out = new Set<string>();
  for (const w of words(title)) {
    if (FILLER.has(w) || STUDY.has(w) || skip.has(w)) continue;
    out.add(EXAMISH.has(w) ? "exam" : w === "midterms" ? "midterm" : w);
  }
  return out;
}

const isNumber = (w: string) => /^\d+$/.test(w);

/**
 * The same work: both have words once the course's own words and fillers are taken out, the numbers are the same, and the words of the
 * shorter title are all in the longer one. A study block only matches a study block.
 */
export function sameWork(a: string, b: string, courseNames: string[] = []): boolean {
  if (studyWords(a).study !== studyWords(b).study) return false;
  const x = keyWords(a, courseNames);
  const y = keyWords(b, courseNames);
  if (!x.size || !y.size) return false;
  const nx = [...x].filter(isNumber).sort().join(",");
  const ny = [...y].filter(isNumber).sort().join(",");
  if (nx !== ny) return false;
  const [short, long] = x.size <= y.size ? [x, y] : [y, x];
  return [...short].every((w) => long.has(w));
}

/** "already on your sky: Calculus midterm, Thu, Dec 3" */
export const alreadyLine = (title: string, date: string, fmt: (d: string) => string) => `already on your sky: ${title}, ${fmt(date)}`;
