import { notFound } from "next/navigation";
import { withCurrentUser } from "@/server/auth/current-user";
import { widgetDayForUser } from "@/server/services/widget-day";
import { FACES, SIZES, clockDataFromDay, minutesFromToday, type Face, type Size } from "@/lib/widget-frames";
import { todayIn } from "@/lib/dates";
import { WidgetFramePicture } from "./picture";

export const dynamic = "force-dynamic";

/** /widget-frame?face=wheel|line&size=small|medium|large&at=<ISO>: exactly one frame, the same plain day the widget's words come from. */
export default async function WidgetFramePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const face = one(q.face) as Face;
  const size = one(q.size) as Size;
  const at = new Date(one(q.at));
  if (!FACES.includes(face) || !SIZES.includes(size) || Number.isNaN(at.getTime())) notFound();
  const { day, companion } = await withCurrentUser(async (s, u) => ({ day: await widgetDayForUser(s), companion: u.preferences?.companion ?? null }));
  const minute = minutesFromToday(at, day.tz, todayIn(day.tz, new Date(day.asOf)));
  return (
    <WidgetFramePicture
      clock={clockDataFromDay(day)}
      companion={companion ?? day.skyling.key}
      face={face}
      size={size}
      minute={Math.max(0, Math.min(1439, minute))}
    />
  );
}
