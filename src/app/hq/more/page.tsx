import Link from "next/link";
import { requireAdmin } from "@/server/auth/require-admin";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import type { PixelName } from "@/components/pixel/art";

export const metadata = { title: "More" };

const DOORS: { href: string; label: string; line: string; icon: PixelName }[] = [
  { href: "/admin/work", label: "Work", line: "Missions, and every card you've answered.", icon: "bag" },
  { href: "/admin/hq/marketing", label: "Videos and posts", line: "What marketing is making and posting.", icon: "video" },
  { href: "/admin", label: "The office", line: "Everyone on the team and what they're doing.", icon: "person" },
  { href: "/admin/people", label: "People", line: "LifeFlow's accounts, feedback and the waitlist.", icon: "chat" },
  { href: "/admin/app", label: "The app", line: "Growth, AI use, errors and health.", icon: "health" },
  { href: "/admin/hq/settings", label: "Settings", line: "Keys, chats and what the COO may decide.", icon: "cog" },
];

/** Everything else, as doors (the app's pattern, never a settings list). Until HQ's own screens are built, they open the office. */
export default async function More() {
  await requireAdmin();
  return (
    <div className="hq-more">
      <h1 className="hq-h1">More</h1>
      <ul className="hq-doors">
        {DOORS.map((d) => (
          <li key={d.href}>
            <Link href={d.href} className="hq-card hq-door">
              <PixelIcon name={d.icon} className="h-8 w-8" />
              <span className="min-w-0">
                <span className="hq-h2 block">{d.label}</span>
                <span className="hq-small block">{d.line}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
