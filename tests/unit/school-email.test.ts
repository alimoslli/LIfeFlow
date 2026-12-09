import { describe, expect, it } from "vitest";
import { isSchoolEmail, schoolDomain } from "@/server/services/student-email";

describe("isSchoolEmail", () => {
  it.each(["a@asu.edu", "a@mail.cs.ucla.edu", "A@MIT.EDU", "a@ox.ac.uk", "a@unimelb.edu.au", "a@u-tokyo.ac.jp", "a@uni.edu.eg"])("accepts %s", (a) =>
    expect(isSchoolEmail(a)).toBe(true),
  );
  it.each([
    "a@gmail.com",
    "a@yahoo.com",
    "a@outlook.com",
    "a@edu.com",
    "a@school.edu.evil.com",
    "a@edu",
    "a@.edu",
    "asu.edu",
    "a b@asu.edu",
    "a@ac.uk.com",
    "",
    "a@icloud.com",
  ])("rejects %s", (a) => expect(isSchoolEmail(a)).toBe(false));
  it("keeps only the lower-case domain", () => expect(schoolDomain(" A@Mail.ASU.edu ")).toBe("mail.asu.edu"));
});
