/**
 * The words on the star that pops up when a goal passes a milestone. The percent is the goal's own (the same
 * `percent` its card shows), never the milestone it just passed (a goal at 69% passed 50%, and says 69%).
 */
export function goalCelebrationTag(name: string, percent: number): string {
  return `${name}: ${Math.max(0, Math.min(100, Math.round(percent)))}%`;
}

/** Where the star plays: low on the screen, clear of the hero's title and "saved" line at the top of Goals. */
export function lowSpot(width: number, height: number): { x: number; y: number } {
  return { x: width / 2, y: Math.max(height * 0.72, height - 170) };
}
