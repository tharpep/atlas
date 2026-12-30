import { useState } from "react";

import { cn } from "@/lib/utils";
import { formatValue, type WidgetDataOf } from "@/lib/widget-data";
import { More } from "./parts";

const SHOWN = 5;

export function Bars({ items, unit }: Pick<WidgetDataOf<"categories">, "items" | "unit">) {
  const [all, setAll] = useState(false);
  const longest = Math.max(...items.map((item) => Math.abs(item.value ?? 0)));
  const shown = all ? items : items.slice(0, SHOWN);
  const format = { compactFrom: longest >= 1_000_000 ? 10_000 : undefined };
  return (
    <>
      <ul className="flex flex-col gap-3 px-3 py-3 md:px-4">
        {shown.map((item, index) => (
          <li key={index} className="flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-3 text-body text-ink">
              <span className="min-w-0 [overflow-wrap:anywhere]">{item.label}</span>
              <span className="shrink-0 tabular-nums">{formatValue(item.value, unit, format)}</span>
            </span>
            <span
              className={cn("block h-2 rounded-r-sm", (item.value ?? 0) < 0 ? "bg-muted-foreground" : "bg-primary")}
              style={{ width: item.value ? `${Math.max(1, (Math.abs(item.value) / longest) * 100)}%` : 0 }}
              aria-hidden="true"
            />
          </li>
        ))}
      </ul>
      <More count={items.length - shown.length} onClick={() => setAll(true)} />
    </>
  );
}
