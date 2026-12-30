import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Widget, type WidgetProps } from "@/components/widgets/widget";
import type { WidgetDataOf } from "@/lib/widget-data";

type Row = WidgetDataOf<"records">["rows"][number];

const row = (id: number, tone?: "ok" | "err"): Row => ({ id: String(id), title: `Row ${id}`, cells: [id], ...(tone && { state: { label: tone, tone } }) });
const records = (rows: Row[]) => ({ kind: "records", columns: [{ label: "Left", unit: "GB" }], rows });

let host: HTMLElement;
let root: Root;

function draw(props: Omit<WidgetProps, "label">) {
  act(() => root.render(<Widget label="Stock" {...props} />));
  return host.textContent ?? "";
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Widget", () => {
  it("says what is wrong on screen and where in the console", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(draw({ data: { kind: "records", columns: [] } })).toBe("Stock can't be shown. Its data is not in the expected form.");
    expect(host.querySelector("[role=alert]")).not.toBeNull();
    expect(log).toHaveBeenCalledWith('Widget "Stock": data.rows is missing');
  });

  it("shows the source's own words when there is nothing", () => {
    expect(draw({ data: { ...records([]), empty: "Nothing is low." } })).toBe("Nothing is low.");
    expect(draw({ data: records([]) })).toBe("Nothing to show.");
  });

  it("draws the usual widget when asked for one that can't show the data", () => {
    expect(draw({ data: { kind: "stats", stats: [{ label: "Free", value: 42, unit: "GB" }] }, as: "bars" })).toBe("Free42 GB");
  });

  it("draws bars for zero and negative values without breaking their widths", () => {
    draw({ data: { kind: "categories", items: [{ label: "A", value: 0 }, { label: "B", value: 0 }] } });
    expect([...host.querySelectorAll<HTMLElement>("li > [aria-hidden]")].map((bar) => bar.style.width)).toEqual(["0px", "0px"]);
    draw({ data: { kind: "categories", items: [{ label: "A", value: -10 }, { label: "B", value: 5 }] } });
    expect([...host.querySelectorAll<HTMLElement>("li > [aria-hidden]")].map((bar) => bar.style.width)).toEqual(["100%", "50%"]);
  });
});

describe("a long list", () => {
  it("folds after five and opens on a tap", () => {
    expect(draw({ data: records(Array.from({ length: 9 }, (_, i) => row(i))) })).toContain("4 more");
    act(() => host.querySelector("button")!.click());
    expect(host.textContent).toContain("Row 8");
    expect(host.textContent).not.toContain("more");
  });

  it("never folds a row that needs attention, and folds one that is fine", () => {
    const rows = Array.from({ length: 9 }, (_, i) => row(i, i === 6 ? "err" : i === 8 ? "ok" : undefined));
    const text = draw({ data: records(rows) });
    expect(text).toContain("Row 6");
    expect(text).toContain("2 more");
  });
});

describe("a table", () => {
  const cells = () => [...host.querySelectorAll("tbody tr")].map((line) => [...line.children].map((cell) => cell.textContent));

  it("puts the newest day first and names the columns", () => {
    draw({ as: "table", data: { kind: "series", unit: "$", by: "Day", measure: "Sales", points: [{ label: "Mon", value: 1 }, { label: "Tue", value: 2 }] } });
    expect([...host.querySelectorAll("th")].map((head) => head.textContent)).toEqual(["Day", "Sales"]);
    expect(cells()).toEqual([["Tue", "$2"], ["Mon", "$1"]]);
  });

  it("shows both periods of a figure", () => {
    draw({ as: "table", data: { kind: "stats", period: "Nov", stats: [{ label: "Sales", value: 20, unit: "$", before: 10 }, { label: "State", value: "Open" }] } });
    expect(cells()).toEqual([["Sales", "$10", "$20"], ["State", "–", "Open"]]);
  });

  it("marks a missing cell", () => {
    draw({ as: "table", data: records([row(1), { ...row(2), cells: [] }, { ...row(3), cells: [null] }]) });
    expect(cells()).toEqual([["Row 1", "1 GB"], ["Row 2", "–"], ["Row 3", "–"]]);
  });
});
