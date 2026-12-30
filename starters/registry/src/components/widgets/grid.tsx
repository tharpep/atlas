import { useState } from "react";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useIsMobile } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";
import { formatValue, type WidgetData, type WidgetDataOf } from "@/lib/widget-data";
import { More, shownFirst, StateWord } from "./parts";

type GridData = Pick<WidgetDataOf<"records">, "columns" | "rows" | "by">;
type Column = GridData["columns"][number];
type Cell = GridData["rows"][number]["cells"][number];

const SHOWN = 8;

function cellText(cell: Cell | undefined, column: Column): string {
  if (cell === undefined || cell === null || cell === "") return "–";
  return typeof cell === "number" ? formatValue(cell, column.unit) : cell;
}

function PhoneRow({ row, columns }: { row: GridData["rows"][number]; columns: Column[] }) {
  const last = columns.length - 1;
  return (
    <div className="flex flex-col gap-1 px-3 py-2.5">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-body font-medium [overflow-wrap:anywhere] text-ink">{row.title}</span>
        {last >= 0 && (
          <span className="max-w-1/2 shrink-0 text-right text-body text-ink tabular-nums">
            <span className="text-meta text-muted-foreground">{columns[last].label}</span> {cellText(row.cells[last], columns[last])}
          </span>
        )}
      </span>
      {row.state && <StateWord state={row.state} />}
      {last > 0 && (
        <dl className="flex flex-wrap gap-x-4 gap-y-0.5 text-meta">
          {columns.slice(0, last).map((column, index) => (
            <div key={index} className="flex gap-1.5">
              <dt className="shrink-0 text-muted-foreground">{column.label}</dt>
              <dd className="text-ink tabular-nums">{cellText(row.cells[index], column)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export function Grid({ by = "Name", columns, rows }: GridData) {
  const phone = useIsMobile();
  const [all, setAll] = useState(false);
  const shown = all ? rows : shownFirst(rows, SHOWN);
  const more = <More count={rows.length - shown.length} onClick={() => setAll(true)} />;

  if (phone && columns.length > 1)
    return (
      <>
        <div className="flex flex-col divide-y divide-line">
          {shown.map((row) => (
            <PhoneRow key={row.id} row={row} columns={columns} />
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
            <TableHead className="pl-3 md:pl-4">{by}</TableHead>
            {columns.map((column, index) => (
              <TableHead key={index} className={cn("last:pr-3 md:last:pr-4", toEnd[index] && "text-right")}>
                {column.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row) => (
            <TableRow key={row.id}>
              <TableCell className="min-w-32 pl-3 [overflow-wrap:anywhere] whitespace-normal md:pl-4">
                <span className="flex flex-wrap items-baseline gap-x-3">
                  {row.title}
                  {row.state && <StateWord state={row.state} />}
                </span>
              </TableCell>
              {columns.map((column, index) => (
                <TableCell key={index} className={cn("last:pr-3 md:last:pr-4", toEnd[index] && "text-right tabular-nums")}>
                  {cellText(row.cells[index], column)}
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
  if (data.kind === "stats")
    return {
      by: "Figure",
      columns: [...(data.period ? [{ label: data.period, end: true }] : []), { label: "Amount", end: true }],
      rows: data.stats.map((stat, index) => ({
        id: String(index),
        title: stat.label,
        cells: [...(data.period ? [stat.before ?? null] : []), stat.value].map((value) => (typeof value === "number" ? formatValue(value, stat.unit) : value)),
      })),
    };
  const items = data.kind === "series" ? [...data.points].reverse() : data.items;
  return {
    by: data.by ?? (data.kind === "series" ? "When" : "Name"),
    columns: [{ label: data.measure ?? "Amount", unit: data.unit }],
    rows: items.map((item, index) => ({ id: String(index), title: item.label, cells: [item.value] })),
  };
}
