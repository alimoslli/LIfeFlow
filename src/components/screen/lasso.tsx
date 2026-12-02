"use client";
import { useEffect, useRef } from "react";
import { loopBounds, type Point } from "@/lib/screen";

/**
 * The cloud lasso (sees-your-screen, owner 2026-12-02): press and drag around a part of the picture or the screen; on letting go the loop
 * closes itself. A sun-coloured line with an ink edge and a little cloud at the pen, drawn only while the pointer moves (no loop runs when it
 * is idle). Mouse, trackpad and finger. Points are in this element's own pixels. A click or a loop with no area is "cancel", never a read.
 */
const SUN = "#f5b83d";
const INK = "rgba(24,28,48,0.9)";
const STEP = 3;

function cloud(ctx: CanvasRenderingContext2D, x: number, y: number) {
  // three puffs and a flat base, drawn in code like the skylings' clouds
  ctx.beginPath();
  ctx.arc(x - 7, y - 11, 5, 0, Math.PI * 2);
  ctx.arc(x, y - 15, 7, 0, Math.PI * 2);
  ctx.arc(x + 8, y - 10, 5, 0, Math.PI * 2);
  ctx.rect(x - 11, y - 11, 22, 6);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

export function Lasso({ onLoop, onCancel, className, hint }: { onLoop: (points: Point[]) => void; onCancel: () => void; className?: string; hint?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const pts = useRef<Point[]>([]);
  const drawing = useRef(false);
  const frame = useRef(0);

  const size = () => {
    const el = box.current;
    const c = canvas.current;
    if (!el || !c) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(el.clientWidth * dpr);
    c.height = Math.round(el.clientHeight * dpr);
    c.getContext("2d")?.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  useEffect(() => {
    size();
    window.addEventListener("resize", size);
    return () => {
      window.removeEventListener("resize", size);
      cancelAnimationFrame(frame.current);
    };
  }, []);
  // Esc cancels (the Mac app also takes the key itself while a look is open)
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel]);

  const paint = () => {
    frame.current = 0;
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    ctx.clearRect(0, 0, c.width, c.height);
    const p = pts.current;
    if (p.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(p[0].x, p[0].y);
    for (const q of p.slice(1)) ctx.lineTo(q.x, q.y);
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = SUN;
    ctx.stroke();
    const last = p[p.length - 1];
    cloud(ctx, last.x, last.y);
  };
  const local = (e: React.PointerEvent): Point => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  return (
    <div
      ref={box}
      role="application"
      aria-label={hint ?? "Draw a loop around what you want read"}
      data-testid="lasso"
      className={className ?? "fixed inset-0 z-50"}
      style={{ cursor: "crosshair", touchAction: "none", pointerEvents: "auto" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        drawing.current = true;
        pts.current = [local(e)];
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        const p = local(e);
        const last = pts.current[pts.current.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < STEP) return;
        pts.current.push(p);
        if (!frame.current) frame.current = requestAnimationFrame(paint);
      }}
      onPointerUp={() => {
        if (!drawing.current) return;
        drawing.current = false;
        const points = pts.current;
        pts.current = [];
        cancelAnimationFrame(frame.current);
        frame.current = 0;
        canvas.current?.getContext("2d")?.clearRect(0, 0, canvas.current.width, canvas.current.height);
        if (loopBounds(points)) onLoop(points);
        else onCancel();
      }}
      onPointerCancel={() => {
        drawing.current = false;
        pts.current = [];
        onCancel();
      }}
    >
      <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
    </div>
  );
}
