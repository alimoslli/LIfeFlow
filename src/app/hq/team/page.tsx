import { requireAdmin } from "@/server/auth/require-admin";
import { HqScreen, type HqSearch } from "../screen";

export const metadata = { title: "Team" };

/** Headquarters, page two: the team at their desks, with each person's chat and controls a tap away. */
export default async function HqTeam({ searchParams }: { searchParams: HqSearch }) {
  await requireAdmin();
  return <HqScreen searchParams={searchParams} page="team" />;
}
