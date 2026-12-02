import { redirect } from "next/navigation";

/** The wheel and the timeline were two windows; they are one box now (an older copy of the app that still asks for this page gets it). */
export default function DesktopTimelineMoved() {
  redirect("/desktop/box");
}
