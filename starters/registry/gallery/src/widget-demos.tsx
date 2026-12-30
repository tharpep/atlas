import { useState } from "react";

import { Segmented } from "@/components/system/segmented";
import { Widget } from "@/components/widgets/widget";
import { findProblem, type JsonSchema } from "@/lib/json-schema";
import { formatValue, WIDGET_DATA, WIDGETS, type WidgetData, type WidgetKind, type WidgetName } from "@/lib/widget-data";

const FIGURES: WidgetData = {
  kind: "stats",
  period: "Nov 1–28",
  stats: [
    { label: "Sales", value: 18420, unit: "$", before: 16940, better: "up" },
    { label: "Orders", value: 1204, before: 1147, better: "up" },
    { label: "Average order", value: 15.3, unit: "$", before: 14.77, better: "up" },
    { label: "Refunds", value: 9, before: 6, better: "down" },
  ],
};
const DAYS: WidgetData = {
  kind: "series",
  unit: "$",
  by: "Day",
  measure: "Sales",
  points: [610, 540, 560, 590, 640, 820, 870, 630, 555, 600, 610, 665, 850, 905].map((value, day) => ({ label: `Dec ${day + 1}`, value })),
};
const PRODUCTS: WidgetData = {
  kind: "categories",
  unit: "$",
  by: "Product",
  measure: "Sales",
  items: [
    { label: "Espresso drinks", value: 7310 },
    { label: "Beans", value: 4960 },
    { label: "Food", value: 3240 },
    { label: "Equipment", value: 1890 },
    { label: "Gift cards", value: 1020 },
    { label: "Workshops", value: 310 },
  ],
};
const STOCK: WidgetData = {
  kind: "records",
  by: "Item",
  columns: [{ label: "Left", end: true }, { label: "Used a week", end: true }, { label: "Lasts", end: true }],
  rows: [
    { title: "Oat milk", description: "9 cartons left", value: "2 days left", state: { label: "Order now", tone: "err" }, cells: ["9 cartons", "24 cartons", "2 days"] },
    { title: "House espresso beans", description: "14 kg left", value: "6 days left", state: { label: "Order soon", tone: "warn" }, cells: ["14 kg", "15 kg", "6 days"] },
    { title: "Paper cups, 12 oz", description: "900 cups left", value: "9 days left", cells: ["900 cups", "640 cups", "9 days"] },
  ],
};

const EXAMPLES: Record<WidgetKind, { label: string; data: WidgetData }> = {
  stats: { label: "Sales and orders", data: FIGURES },
  series: { label: "Sales by day", data: DAYS },
  categories: { label: "Sales by product", data: PRODUCTS },
  records: { label: "Running low", data: STOCK },
};
const KINDS = Object.keys(EXAMPLES) as WidgetKind[];
const WORDS: Record<WidgetName, string> = { stats: "Figures", line: "Line", bars: "Bars", list: "List", table: "Table" };

const PANEL = "overflow-hidden rounded-lg border border-line";

function Example({ kind }: { kind: WidgetKind }) {
  const { label, data } = EXAMPLES[kind];
  const [as, setAs] = useState<WidgetName>(WIDGETS[kind][0]);
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-body font-medium text-ink">{label}</h3>
        <Segmented options={WIDGETS[kind].map((widget) => ({ value: widget, label: WORDS[widget] }))} value={as} onChange={setAs} label={`Show ${label} as`} />
      </div>
      <div className={PANEL}>
        <Widget label={label} data={data} as={as} />
      </div>
    </section>
  );
}

export function WidgetsDemo() {
  return (
    <div className="flex flex-col gap-5">
      {KINDS.map((kind) => (
        <Example key={kind} kind={kind} />
      ))}
      <div className={PANEL}>
        <Widget label="Running low" data={{ ...STOCK, rows: [], empty: "Nothing is running low." }} />
      </div>
      <div className={PANEL}>
        <Widget label="Running low" data={{ kind: "records", rows: "none" }} />
      </div>
    </div>
  );
}

const PET = {
  type: "object",
  properties: { name: { type: "string" }, size: { enum: ["small", "large"] } },
  required: ["name"],
} as const satisfies JsonSchema;

export function JsonSchemaLibDemo() {
  const values = [{ name: "Miso", size: "small" }, { size: "small" }, { name: "Miso", size: "huge" }];
  return (
    <div className="flex flex-col gap-1 font-mono text-meta">
      {values.map((value) => (
        <span key={JSON.stringify(value)} className="text-ink">
          {JSON.stringify(value)} <span className="text-ink-2">{findProblem(PET, value) ?? "fits"}</span>
        </span>
      ))}
    </div>
  );
}

export function WidgetDataLibDemo() {
  const numbers: [number, string?][] = [[18420, "$"], [15.3, "$"], [3_084_830, "$"], [42, "GB"], [97.4, "%"]];
  return (
    <div className="flex flex-col gap-2 text-meta">
      {KINDS.map((kind) => (
        <span key={kind} className="text-ink">
          <span className="font-mono">{kind}</span> <span className="text-ink-2">{WIDGET_DATA[kind].description} Drawn as {WIDGETS[kind].join(" or ")}.</span>
        </span>
      ))}
      <span className="font-mono text-ink-2 tabular-nums">{numbers.map(([value, unit]) => formatValue(value, unit)).join(", ")}</span>
    </div>
  );
}
