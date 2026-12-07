import { COLOR, type PixelName } from "@/components/pixel/art";
import { cn } from "@/lib/utils";

/** A pixel icon not yet earned: its outline and a faint fill only, in the page's own ink (the star of a to-do still to do). */
export function DimPixel({ name, className }: { name: PixelName; className?: string }) {
  const rows = COLOR[name as keyof typeof COLOR] as readonly string[];
  let ink = "";
  let fill = "";
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = row[x];
      if (c === ".") continue;
      const cell = `M${x} ${y}h1v1h-1z`;
      if (c === "k") ink += cell;
      else fill += cell;
    }
  });
  return (
    <svg viewBox="0 0 16 16" className={cn("lf-pixel shrink-0", className)} shapeRendering="crispEdges" aria-hidden="true">
      <path d={fill} fill="var(--td-dim-fill)" />
      <path d={ink} fill="var(--td-dim-ink)" />
    </svg>
  );
}
