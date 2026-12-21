import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

interface FoldProps {
  title: string;
  /** Shown beside the title while folded and open: a count or a total. */
  summary?: ReactNode;
  defaultOpen?: boolean;
  /** Controlled state: pass both, for a page that remembers or sets its folds together. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
  className?: string;
}

/** A secondary section that folds down to its title and a count or total. */
export function Fold({ title, summary, defaultOpen, open, onOpenChange, children, className }: FoldProps) {
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      open={open}
      onOpenChange={onOpenChange}
      className={cn("flex flex-col overflow-hidden rounded-lg border border-line bg-surface", className)}
    >
      <CollapsibleTrigger className="group flex min-h-11 w-full items-center gap-2 px-3 text-left transition-colors hover:bg-raised/60 focus-visible:-outline-offset-2 desk:min-h-10 md:px-4">
        <span className="text-body font-medium text-ink">{title}</span>
        {summary !== undefined && <span className="font-mono text-meta text-muted-foreground">{summary}</span>}
        <ChevronDown
          className="ml-auto size-4 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
          aria-hidden="true"
        />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t border-line px-3 py-2 md:px-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}
