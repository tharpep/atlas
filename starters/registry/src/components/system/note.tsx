import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

const NOTE_TONE = {
  neutral: { box: "border-line", lead: "text-ink" },
  warn: { box: "border-dashed border-warn", lead: "text-warn" },
  err: { box: "border-err", lead: "text-err" },
};

interface NoteProps {
  tone?: keyof typeof NOTE_TONE;
  /** The first words, in the tone's color: what is wrong or what this is. */
  lead?: string;
  /** Pass "alert" only for something that just went wrong; a standing note stays quiet for screen readers. */
  role?: "note" | "alert" | "status";
  children: ReactNode;
  className?: string;
}

/** A short bordered note above or inside a view: something is stale, missing or failed. */
export function Note({ tone = "neutral", lead, role = "note", children, className }: NoteProps) {
  return (
    <div role={role} className={cn("rounded-lg border px-3 py-2.5 text-meta text-ink-2", NOTE_TONE[tone].box, className)}>
      {lead && <b className={cn("font-medium", NOTE_TONE[tone].lead)}>{lead}</b>} {children}
    </div>
  );
}
