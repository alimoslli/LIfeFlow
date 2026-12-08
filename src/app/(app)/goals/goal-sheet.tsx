"use client";
import { useState, type ReactNode } from "react";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** A tile that opens its full card in a sheet (edit, delete, log progress: one tap deeper). */
export function GoalSheet({ title, trigger, className, children }: { title: string; trigger: ReactNode; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn("min-w-0 text-left", className)}>
        {trigger}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title}>
        {children}
      </Sheet>
    </>
  );
}
