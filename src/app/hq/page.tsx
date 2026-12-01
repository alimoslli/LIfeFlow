import { requireAdmin } from "@/server/auth/require-admin";
import { HqScreen, type HqSearch } from "./screen";

export const metadata = { title: "Headquarters" };

/** Headquarters, page one: running the business (what needs him, what's moving, the meeting room). */
export default async function Hq({ searchParams }: { searchParams: HqSearch }) {
  await requireAdmin();
  return <HqScreen searchParams={searchParams} page="home" />;
}
