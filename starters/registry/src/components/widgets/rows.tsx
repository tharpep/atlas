import { useState } from "react";

import { ListRow } from "@/components/system/list";
import type { WidgetDataOf } from "@/lib/widget-data";
import { More, shownFirst, StateWord } from "./parts";

const SHOWN = 5;

export function Rows({ rows }: Pick<WidgetDataOf<"records">, "rows">) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : shownFirst(rows, SHOWN);
  return (
    <>
      <div className="flex flex-col divide-y divide-line">
        {shown.map((row) => (
          <ListRow
            key={row.id}
            flush
            wrap
            title={row.title}
            description={row.description}
            value={row.value}
            meta={row.state && <StateWord state={row.state} />}
          />
        ))}
      </div>
      <More count={rows.length - shown.length} onClick={() => setAll(true)} />
    </>
  );
}
