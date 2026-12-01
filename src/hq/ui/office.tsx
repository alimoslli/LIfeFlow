"use client";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { celebrate } from "@/components/motion/burst";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { deskPic } from "./people";

/** One desk as the office draws it: all of it from HQ's records (hq-office.ts) and the roster. */
export type DeskView = {
  key: string;
  pic: string;
  title: string;
  name: string;
  /** Their colour: their team's lit dots. */
  fill: string;
  /** False for an empty seat (the CFO, until one is hired): it has no chat. */
  hired: boolean;
  working: boolean;
  /** What they're doing now; off, what they're on or did last (owner, 2026-11-29). */
  line: string;
  /** Off only: when they next run, or that they run when he messages them. */
  next: string | null;
  /** How many on their team, and how many of their chats are busy right now. */
  team: number;
  lit: number;
  /** Missions they finished today: a new one plays a small cheer on the desk. */
  done: number;
};

/**
 * The office (ONE-SCREEN.md): the owner's desk at the head, the COO's beside it, the eight heads below in two columns.
 * A working desk is its working picture with a soft warm glow; an off desk is its off picture, dimmed. A tap opens that
 * person as a sheet over the screen (the address carries it, so Close and Back return to the same place).
 */
export function Office({ you, coo, heads }: { you: { line: string }; coo: DeskView; heads: DeskView[] }) {
  const done = useRef<Map<string, number> | null>(null);
  // A finished task cheers on that desk, once, when it happens while he's looking (never on the first paint).
  useEffect(() => {
    const now = new Map([coo, ...heads].map((d) => [d.key, d.done]));
    const before = done.current;
    done.current = now;
    if (!before) return;
    for (const [key, n] of now) {
      if (n <= (before.get(key) ?? n)) continue;
      const el = document.querySelector(`[data-desk="${key}"]`);
      celebrate(el?.getBoundingClientRect() ?? null, "small", "Done");
    }
  }, [coo, heads]);
  return (
    <div className="hq-office" data-testid="office">
      <div className="hq-office-head">
        <div className="hq-desk" data-working="" data-you="">
          <DeskPicture pic="you" working title="You" />
          <span className="hq-desk-title">You</span>
          <span className="hq-desk-line">{you.line}</span>
        </div>
        <DeskLink desk={coo} />
      </div>
      <ul className="hq-office-floor" aria-label="The heads">
        {heads.map((d) => (
          <li key={d.key}>
            <DeskLink desk={d} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function DeskPicture({ pic, working, title }: { pic: string; working: boolean; title: string }) {
  return (
    <span className="hq-desk-pic">
      <span className="hq-desk-glow" aria-hidden />
      <Image src={deskPic(pic, working)} alt={`${title}'s desk`} width={640} height={640} sizes="(min-width: 1024px) 12rem, 45vw" className="hq-desk-img" />
    </span>
  );
}

function DeskLink({ desk }: { desk: DeskView }) {
  // Duet works in the Claude app: a picture and one line, nothing to open and no controls (owner, 2026-12-01).
  if (desk.key === "staff")
    return (
      <div data-desk={desk.key} className="hq-desk" data-testid={`desk-${desk.key}`} data-static="">
        <DeskPicture pic={desk.pic} working={false} title={desk.title} />
        <span className="hq-desk-title">{desk.title}</span>
        <span className="hq-desk-line">{desk.line}</span>
      </div>
    );
  return (
    <Link
      data-desk={desk.key}
      href={`/hq/team?desk=${desk.key}`}
      scroll={false}
      className="hq-desk"
      data-working={desk.working ? "" : undefined}
      data-testid={`desk-${desk.key}`}
      aria-label={`${desk.title}, ${desk.working ? "working" : "off"}: ${desk.line}${desk.next ? `. ${desk.next}` : ""}`}
    >
      <DeskPicture pic={desk.pic} working={desk.working} title={desk.title} />
      <span className="hq-desk-title" aria-hidden>
        {desk.title}
      </span>
      <TypedLine text={desk.line} className="hq-desk-line" />
      {desk.next && (
        <span className="hq-desk-next" aria-hidden>
          {desk.next}
        </span>
      )}
      {desk.team > 0 && <TeamDots team={desk.team} lit={desk.lit} fill={desk.fill} />}
    </Link>
  );
}

/** Their team as small dots, lit in their colour for each of their chats busy right now. */
export function TeamDots({ team, lit, fill }: { team: number; lit: number; fill: string }) {
  return (
    <span className="hq-dots" aria-hidden>
      {Array.from({ length: team }, (_, i) => (
        <span key={i} className="hq-dot" data-on={i < lit ? "" : undefined} style={i < lit ? { background: fill } : undefined} />
      ))}
    </span>
  );
}

/**
 * A line that types itself in when it changes while he's looking (ONE-SCREEN.md motion). The first paint is plain, the
 * words are always in the page (each letter only fades in), and reduced motion shows them at once.
 */
export function TypedLine({ text, className }: { text: string; className?: string }) {
  const [first] = useState(text);
  const animate = text !== first && typeof window !== "undefined" && !prefersReducedMotion();
  if (!animate)
    return (
      <span className={className} aria-hidden>
        {text}
      </span>
    );
  return (
    <span key={text} className={`${className ?? ""} hq-typed`} aria-hidden>
      {[...text].map((ch, i) => (
        <span key={i} style={{ animationDelay: `${Math.min(i, 80) * 22}ms` }}>
          {ch}
        </span>
      ))}
    </span>
  );
}
