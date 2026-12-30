import { useState } from "react";

import { ListRow } from "@/components/system/list";
import { formatValue, type WidgetDataOf } from "@/lib/widget-data";
import { More, shownFirst, StateWord } from "./parts";

type Records = WidgetDataOf<"records">;

const SHOWN = 5;
const FIGURE = "block max-w-40 text-right [overflow-wrap:anywhere] whitespace-normal desk:max-w-72";

function cellsLine(row: Records["rows"][number], columns: Records["columns"]): string {
  return columns.map((column, index) => `${column.label} ${formatValue(row.cells[index], column.unit, { exact: true })}`).join(", ");
}

export function Rows({ columns, rows }: Pick<Records, "columns" | "rows">) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : shownFirst(rows, SHOWN);
  return (
    <>
      <div className="flex flex-col divide-y divide-line">
        {shown.map((row, index) => (
          <ListRow
            key={index}
            flush
            wrap
            title={row.title}
            description={row.description}
            detail={row.description || row.value ? undefined : cellsLine(row, columns)}
            value={row.value && <span className={FIGURE}>{row.value}</span>}
            meta={
              row.state && (
                <span className={FIGURE}>
                  <StateWord state={row.state} />
                </span>
              )
            }
          />
        ))}
      </div>
      <More count={rows.length - shown.length} onClick={() => setAll(true)} />
    </>
  );
}
