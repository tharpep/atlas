import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const CHIP_TONE = {
  neutral: "text-ink-2",
  warn: "text-warn hover:text-warn",
};

interface ChipProps {
  tone?: keyof typeof CHIP_TONE;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}

/** A short tappable fact above a list, such as "2 to check". It is 32px tall; on phones its tap area reaches 44px. */
export function Chip({ tone = "neutral", onClick, children, className }: ChipProps) {
  return (
    <Button
      variant="ghost"
      onClick={onClick}
      className={cn(
        "relative h-8 shrink-0 bg-raised px-2.5 text-meta font-normal before:absolute before:inset-x-0 before:-inset-y-1.5 desk:before:hidden",
        CHIP_TONE[tone],
        className
      )}
    >
      {children}
    </Button>
  );
}
