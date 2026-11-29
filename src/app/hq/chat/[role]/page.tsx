import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/require-admin";
import { isHqRole } from "@/server/hq/team";
import { headOf } from "@/hq/ui/roster";
import { toOneScreen } from "@/hq/ui/redirect";

/** A head's old private-line page: the chat lives in their sheet on /hq now (owner only; an unknown head is a 404). */
export default async function OldPrivateLine({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const { role } = await params;
  if (!isHqRole(role)) notFound();
  return toOneScreen(searchParams, { desk: headOf(role).key });
}
