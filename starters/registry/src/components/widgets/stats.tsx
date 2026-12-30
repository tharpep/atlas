import { TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import { changeOf, formatValue, type WidgetDataOf } from "@/lib/widget-data";

const KEEP_TOGETHER = "\u2060–\u2060";

export function Stats({ stats, period }: Pick<WidgetDataOf<"stats">, "stats" | "period">) {
  return (
    <dl className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-4 px-3 py-3 md:px-4">
      {stats.map((stat, index) => {
        const change = changeOf(stat, period);
        return (
          <div key={index} className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-meta text-ink-2">{stat.label}</dt>
            <dd className="text-heading font-medium [overflow-wrap:anywhere] text-ink tabular-nums">{formatValue(stat.value, stat.unit)}</dd>
            {change && (
              <dd className={cn("text-caption", change.worse ? "text-err" : "text-muted-foreground")}>
                {change.worse && (
                  <>
                    <TriangleAlert className="mr-1 inline size-3 align-[-0.125em]" aria-hidden="true" />
                    <span className="sr-only">Worse: </span>
                  </>
                )}
                {change.text.replaceAll("–", KEEP_TOGETHER)}
              </dd>
            )}
          </div>
        );
      })}
    </dl>
  );
}
