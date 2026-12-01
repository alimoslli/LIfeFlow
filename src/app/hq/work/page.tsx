import { requireAdmin } from "@/server/auth/require-admin";
import { toOneScreen } from "@/hq/ui/redirect";

/** The old Work tab: HQ is one screen now, so this lands on /hq (owner only). */
export default async function OldWork({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  return toOneScreen(searchParams, { work: "1" });
}
