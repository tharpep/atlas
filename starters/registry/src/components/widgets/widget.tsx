import { useEffect } from "react";

import { readWidgetData, WIDGETS, type WidgetData, type WidgetName } from "@/lib/widget-data";
import { Bars } from "./bars";
import { Grid, toGrid } from "./grid";
import { Line } from "./line";
import { Empty } from "./parts";
import { Rows } from "./rows";
import { Stats } from "./stats";

export interface WidgetProps {
  label: string;
  data: unknown;
  as?: WidgetName;
}

function isEmpty(data: WidgetData): boolean {
  switch (data.kind) {
    case "stats":
      return data.stats.length === 0;
    case "series":
      return data.points.length === 0;
    case "categories":
      return data.items.length === 0;
    case "records":
      return data.rows.length === 0;
  }
}

function usual(data: WidgetData, label: string) {
  switch (data.kind) {
    case "stats":
      return <Stats stats={data.stats} period={data.period} />;
    case "series":
      return <Line points={data.points} unit={data.unit} label={label} />;
    case "categories":
      return <Bars items={data.items} unit={data.unit} />;
    case "records":
      return <Rows rows={data.rows} />;
  }
}

export function Widget({ label, data: value, as }: WidgetProps) {
  const { data, problem } = readWidgetData(value);

  useEffect(() => {
    if (problem) console.error(`Widget "${label}": ${problem}`);
  }, [label, problem]);

  if (!data)
    return (
      <p role="alert" className="px-3 py-3 text-body font-medium text-err md:px-4">
        {label} can't be shown. Its data is not in the expected form.
      </p>
    );
  if (isEmpty(data)) return <Empty>{data.empty ?? "Nothing to show."}</Empty>;

  const allowed: readonly WidgetName[] = WIDGETS[data.kind];
  if (as === "table" && allowed.includes(as)) return <Grid {...toGrid(data)} />;
  return usual(data, label);
}
