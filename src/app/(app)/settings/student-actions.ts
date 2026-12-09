"use server";
import { formObject, mutate, type ActionState } from "@/server/actions";
import { confirmStudentCode, sendStudentCode } from "@/server/services/student-email";

// A refusal is returned after the save, never thrown inside it: a wrong try must still count.
// No screen yet (the picture needs the owner's yes). Names are the contract: student.sendCode and student.confirm.
export async function sendStudentCodeAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let error: string | undefined;
  const res = await mutate("student.sendCode", async (s) => {
    const r = await sendStudentCode(s, formObject(fd).email ?? "");
    if (r.ok) return { message: "We sent a code to your school email." };
    const why = {
      not_school: "Use your school email address (it ends in .edu or similar).",
      unavailable: "Email isn't available yet.",
      too_many: "Too many codes. Try again in an hour.",
      already: "Your school email is already confirmed.",
      failed: "We couldn't send the code. Try again.",
    }[r.reason];
    error = why;
    return {};
  });
  return error ? { ok: false, error, at: Date.now() } : res;
}

export async function confirmStudentCodeAction(_p: ActionState, fd: FormData): Promise<ActionState> {
  let error: string | undefined;
  const res = await mutate("student.confirm", async (s) => {
    const r = await confirmStudentCode(s, formObject(fd).code ?? "");
    if (r.ok) return { message: "School email confirmed." };
    const why = {
      wrong: "That code isn't right.",
      expired: "That code ran out. Ask for a new one.",
      none: "There's no code waiting. Ask for a new one.",
      locked: "Too many tries. Ask for a new code.",
      too_many: "Too many tries today. Try again tomorrow.",
    }[r.reason];
    error = why;
    return {};
  });
  return error ? { ok: false, error, at: Date.now() } : res;
}
