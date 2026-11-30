"use server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/server/auth/require-admin";
import { getDb } from "@/server/db/client";
import { HqError } from "@/server/hq/validate";
import { TELL } from "@/server/hq/wording";
import { MAX_PREVIEW_BYTES } from "@/server/services/hq-files";
import { tellTheTeam } from "@/server/services/hq-tell";

export type TellAnswer = { ok: boolean; text: string };

/**
 * "Tell the team" (HQ Track 1 step 7): owner only. requireAdmin comes first, so anyone else gets the same 404 as a page
 * that doesn't exist and nothing is read or saved. The rest is the service's (services/hq-tell.ts).
 */
export async function tellTeamAction(fd: FormData): Promise<TellAnswer> {
  const admin = await requireAdmin();
  const num = (k: string) => Math.round(Number(fd.get(k)) || 0);
  const file = fd.get("picture");
  try {
    let picture: { bytes: Uint8Array; type: string | null } | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_PREVIEW_BYTES) throw new HqError(TELL.badPicture);
      picture = { bytes: new Uint8Array(await file.arrayBuffer()), type: file.type || null };
    }
    const r = await tellTheTeam(
      getDb(),
      admin,
      {
        path: String(fd.get("path") ?? "/"),
        width: num("width"),
        height: num("height"),
        theme: fd.get("theme") === "dark" ? "dark" : "light",
        words: String(fd.get("words") ?? "").slice(0, 4000),
      },
      picture,
    );
    revalidatePath("/hq", "layout");
    return { ok: true, text: r.head === "cto" ? TELL.sent("CTO") : r.head === "cfo" ? TELL.sent("COO, for the CFO") : TELL.sentCoo };
  } catch (e) {
    if (e instanceof HqError) return { ok: false, text: /words/i.test(e.message) && /required/i.test(e.message) ? TELL.needWords : e.message };
    throw e;
  }
}
