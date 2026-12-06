/**
 * The add control's place in the top bar (owner, 2026-12-06): a 44 px slot immediately left of search, shown only on pages
 * where adding is the point. The button and the sheet it opens are the add-control builder's: they render INSIDE this slot
 * (replace the body of `AddSlot`, which reads `kind` to put that page's own kind first). Until then the slot holds its
 * place and draws nothing.
 */
export type AddKind = "todo" | "event" | "goal" | "bill" | "money";

/** The pages that get the slot: To-dos, Calendar, Goals, Bills, Money. Never Today, the skyling's page or Settings. */
export function addKindFor(pathname: string): AddKind | null {
  if (pathname === "/money") return "money";
  if (pathname === "/tasks") return "todo";
  if (pathname === "/plan" || pathname === "/calendar" || pathname.startsWith("/calendar/")) return "event";
  if (pathname === "/goals") return "goal";
  if (pathname === "/finances/bills") return "bill";
  return null;
}

export function AddSlot({ kind }: { kind: AddKind }) {
  return <span data-add-slot={kind} className="block h-11 w-11 shrink-0" />;
}
