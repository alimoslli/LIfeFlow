import { redirect } from "next/navigation";
import { PLACES } from "@/lib/places";

/** Moved: what the skyling knows is part of its one page (one hop, straight to the final place). */
export default function OldMemorySettings() {
  redirect(PLACES.memory.href);
}
