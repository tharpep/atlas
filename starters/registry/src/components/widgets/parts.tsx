import { useEffect, useRef, useState, type ReactNode } from "react";

import { ListMore } from "@/components/system/list";
import { toneDot, toneText, type Tone } from "@/components/system/tone";
import { cn } from "@/lib/utils";

interface State {
  label: string;
  tone: Tone;
}

export function StateWord({ state }: { state: State }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-caption", toneText[state.tone])}>
      <span className={cn("size-1.5 shrink-0 rounded-full", toneDot[state.tone])} aria-hidden="true" />
      {state.label}
    </span>
  );
}

export function More({ count, onClick }: { count: number; onClick: () => void }) {
  const [opened, setOpened] = useState(false);
  const end = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (opened) end.current?.focus({ preventScroll: true });
  }, [opened]);

  if (opened)
    return (
      <p ref={end} tabIndex={-1} className="sr-only">
        All shown
      </p>
    );
  if (count <= 0) return null;
  return (
    <div className="border-t border-line phone:[&_button]:min-h-[var(--tap-min)]">
      <ListMore
        flush
        count={count}
        onClick={() => {
          setOpened(true);
          onClick();
        }}
      />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-3 py-4 text-body text-ink-2 md:px-4">{children}</p>;
}

const needsAttention = (state?: State | null) => state?.tone === "warn" || state?.tone === "err";

export function shownFirst<T extends { state?: State | null }>(rows: T[], usual: number): T[] {
  const lastFlagged = rows.reduce((last, row, index) => (needsAttention(row.state) ? index + 1 : last), 0);
  return rows.slice(0, Math.max(usual, lastFlagged));
}
