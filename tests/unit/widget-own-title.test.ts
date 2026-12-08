import { describe, expect, it } from "vitest";
import { ownTitle } from "@/lib/widget-line";

describe("a to-do's or event's own title (owner's yes, 2026-12-07)", () => {
  it.each(["Email Prof. Lee", "Study group", "Call mom", "Check in with advisor", "Lab report draft"])("%s is said as it is", (t) =>
    expect(ownTitle(t, false)).toBe(t),
  );
  it.each([
    "Pay rent $1200",
    "Pick up my meds",
    "Dentist appointment",
    "Study group at Bob's house",
    "Dinner @ Luigi's",
    "Meet at the library",
    "Move to 12 Maple Street",
    "Room 204 review",
    "Ultrasound",
    "OB-GYN",
    "HIV test",
    "Plan B",
    "Zoloft",
    "Pick up Adderall",
    "Eating disorder group",
    "NA meeting",
    "Sober group",
    "Call parole officer",
    "Bail hearing",
    "Immigration hearing",
    "Divorce mediation",
    "Grindr",
    "Tinder date with Alex",
    "Text Jamie about the test results",
    "Collections call",
    "SNAP renewal",
    "Meet Sam 5th & Main",
    "Pregnancy test",
    "Rehab",
    "Lexapro refill",
    "Mom's surgery",
    "",
    "   ",
  ])("%s is never said", (t) => expect(ownTitle(t, false)).toBeNull());
  it("is never said with the Money lock on", () => expect(ownTitle("Email Prof. Lee", true)).toBeNull());
  it("is cut to 40 characters", () => expect(ownTitle("Write the long summary of the week's reading ".repeat(2), false)!.length).toBeLessThanOrEqual(40));
});
