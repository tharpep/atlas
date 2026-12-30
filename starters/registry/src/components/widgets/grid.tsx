import { useState } from "react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";
import { formatValue, type WidgetData, type WidgetDataOf } from "@/lib/widget-data";
import { More, shownFirst, StateWord } from "./parts";

type GridData = Pick<WidgetDataOf<"records">, "columns" | "rows" | "by">;
type Column = GridData["columns"][number];

const SHOWN = 8;
const EXACT = { exact: true };

function PhoneRow({ row, columns }: { row: GridData["rows"][number]; columns: Column[] }) {
  const last = columns.length - 1;
  return (
    <div className="flex flex-col gap-1 px-3 py-2.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-body font-medium [overflow-wrap:anywhere] text-ink">{row.title}</span>
        {last >= 0 && (
          <span className="max-w-1/2 shrink-0 text-right text-body text-ink tabular-nums">
            <span className="text-meta text-muted-foreground">{columns[last].label}</span> {formatValue(row.cells[last], columns[last].unit, EXACT)}
          </span>
        )}
      </span>
      {row.state && <StateWord state={row.state} />}
      {last > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-meta">
          {columns.slice(0, last).map((column, index) => (
            <div key={index} className="flex gap-1.5">
              <dt className="shrink-0 text-muted-foreground">{column.label}</dt>
              <dd className="text-ink tabular-nums">{formatValue(row.cells[index], column.unit, EXACT)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function Grid({ by, columns, rows }: GridData) {
  const phone = useIsMobile();
  const [all, setAll] = useState(false);
  const shown = all ? rows : shownFirst(rows, SHOWN);
  const more = <More count={rows.length - shown.length} onClick={() => setAll(true)} />;

  if (phone && columns.length > 1)
    return (
      <>
        <div className="flex flex-col divide-y divide-line">
          {shown.map((row, index) => (
            <PhoneRow key={index} row={row} columns={columns} />
          ))}
        </div>
        {more}
      </>
    );

  const toEnd = columns.map((column, index) => column.end || rows.some((row) => typeof row.cells[index] === "number"));
  return (
    <>
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="pl-3 md:pl-4">{by ?? "Name"}</TableHead>
            {columns.map((column, index) => (
              <TableHead key={index} className={cn("last:pr-3 md:last:pr-4", toEnd[index] && "text-right")}>
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row, index) => (
            <TableRow key={index}>
              <TableCell className="min-w-32 pl-3 [overflow-wrap:anywhere] whitespace-normal md:pl-4">
                <span className="flex flex-wrap items-baseline gap-x-3">
                  {row.title}
                  {row.state && <StateWord state={row.state} />}
                </span>
              </TableCell>
              {columns.map((column, cell) => (
                <TableCell key={cell} className={cn("last:pr-3 md:last:pr-4", toEnd[cell] && "text-right tabular-nums")}>
                  {formatValue(row.cells[cell], column.unit, EXACT)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {more}
    </>
  );
}

export function toGrid(data: WidgetData): GridData {
  if (data.kind === "records") return data;
  if (data.kind === "stats") {
    const compared = data.period || data.stats.some((stat) => typeof stat.before === "number");
    return {
      by: "Figure",
      columns: [...(compared ? [{ label: data.period || "Before", end: true }] : []), { label: "Amount", end: true }],
      rows: data.stats.map((stat) => ({
        title: stat.label,
        cells: [...(compared ? [stat.before ?? null] : []), stat.value].map((value) => formatValue(value, stat.unit, EXACT)),
      })),
    };
  }
  const items = data.kind === "series" ? [...data.points].reverse() : data.items;
  return {
    by: data.by ?? (data.kind === "series" ? "When" : "Name"),
    columns: [{ label: data.measure ?? "Amount", unit: data.unit }],
    rows: items.map((item) => ({ title: item.label, cells: [item.value] })),
  };
}
