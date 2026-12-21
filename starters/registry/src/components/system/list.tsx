import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** A titled group of rows in one bordered panel (e.g. one day of Activity). */
export function ListSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      {title && <h2 className="px-0.5 text-meta text-muted-foreground">{title}</h2>}
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
        {children}
      </div>
    </section>
  );
}

/** The head above a section: its name and how many items it holds. */
export function SectionHead({ title, count, className }: { title: string; count?: number; className?: string }) {
  return (
    <div className={cn("flex items-baseline gap-2 px-0.5", className)}>
      <h2 className="text-body font-medium text-ink">{title}</h2>
      {count !== undefined && <span className="font-mono text-meta text-muted-foreground">{count}</span>}
    </div>
  );
}

interface ListRowProps {
  title: ReactNode;
  description?: ReactNode;
  /** Facts under the description that must never be clamped away, such as tags or a progress bar. */
  detail?: ReactNode;
  /** Icon (or dot) on the left; color it with a tone class. */
  leading?: ReactNode;
  /** Its own column from md up. Phones don't show it, so repeat it in `meta` if they need it. */
  time?: string;
  /** The row's main figure, right-aligned at body size above `meta`. */
  value?: ReactNode;
  /** Right-aligned facts: duration, cost, counts. */
  meta?: ReactNode;
  /** A control on the right. It stays outside the row's own click target, so a button can sit in a clickable row. */
  action?: ReactNode;
  /** Drops the leading column, for a section whose rows carry no icon. */
  flush?: boolean;
  /** Lets a long title wrap instead of truncating. */
  wrap?: boolean;
  onClick?: () => void;
  /** Set when the row opens details under itself; drives aria-expanded. */
  expanded?: boolean;
  current?: boolean;
}

const ROW_COLUMNS = {
  leading: "grid-cols-[1.25rem_minmax(0,1fr)_auto]",
  leadingTime: "md:grid-cols-[4.5rem_1.25rem_minmax(0,1fr)_auto]",
  flush: "grid-cols-[minmax(0,1fr)_auto]",
  flushTime: "md:grid-cols-[4.5rem_minmax(0,1fr)_auto]",
};

export function ListRow({
  title,
  description,
  detail,
  leading,
  time,
  value,
  meta,
  action,
  flush,
  wrap,
  onClick,
  expanded,
  current,
}: ListRowProps) {
  const className = cn(
    "grid w-full items-start gap-x-3 px-3 py-2.5 text-left md:px-4",
    flush ? ROW_COLUMNS.flush : ROW_COLUMNS.leading,
    time && (flush ? ROW_COLUMNS.flushTime : ROW_COLUMNS.leadingTime),
    onClick && "transition-colors hover:bg-raised/60 focus-visible:-outline-offset-2"
  );
  const titleClass = cn("text-body font-medium text-ink", !wrap && "truncate");
  const stretched = Boolean(onClick && action);
  const hasValue = value !== undefined && value !== null;
  const figures = (hasValue || meta) && (
    <span className="flex flex-col items-end gap-0.5 pt-px text-caption whitespace-nowrap text-muted-foreground tabular-nums">
      {hasValue && <span className="text-body text-ink">{value}</span>}
      {meta}
    </span>
  );
  const body = (
    <>
      {time && <span className="hidden pt-px text-meta text-muted-foreground tabular-nums md:block">{time}</span>}
      {!flush && <span className="flex h-5 items-center [&_svg]:size-4">{leading}</span>}
      <span className="flex min-w-0 flex-col gap-0.5">
        {stretched ? (
          <button
            type="button"
            onClick={onClick}
            aria-expanded={expanded}
            className={cn(
              titleClass,
              "text-left outline-none after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
            )}
          >
            {title}
          </button>
        ) : (
          <span className={titleClass}>{title}</span>
        )}
        {description && <span className="line-clamp-2 text-meta text-ink-2">{description}</span>}
        {detail && <span className="text-meta text-ink-2">{detail}</span>}
      </span>
      {action ? (
        <span className="flex items-start gap-2">
          {figures}
          <span className="relative z-10 flex min-h-5 items-center">{action}</span>
        </span>
      ) : (
        figures || <span />
      )}
    </>
  );
  if (stretched) return <div className={cn(className, "relative")}>{body}</div>;
  return onClick ? (
    <button type="button" onClick={onClick} aria-expanded={expanded} aria-current={current ? "true" : undefined} className={className}>
      {body}
    </button>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** The last row of a list that shows only its first few: "4 more". */
export function ListMore({ count, onClick, flush }: { count: number; onClick: () => void; flush?: boolean }) {
  return <ListRow flush={flush} title={<span className="font-normal text-ink-2">{count} more</span>} onClick={onClick} />;
}
