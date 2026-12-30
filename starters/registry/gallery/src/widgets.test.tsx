import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Widget, type WidgetProps } from "@/components/widgets/widget";
import type { WidgetDataOf } from "@/lib/widget-data";

type Row = WidgetDataOf<"records">["rows"][number];

const row = (id: number, tone?: "ok" | "err"): Row => ({ title: `Row ${id}`, cells: [id], ...(tone && { state: { label: tone, tone } }) });
const records = (rows: Row[]) => ({ kind: "records", columns: [{ label: "Left", unit: "GB" }], rows });

let host: HTMLElement;
let root: Root;

function draw(props: Omit<WidgetProps, "label">) {
  act(() => root.render(<Widget label="Stock" {...props} />));
  return host.textContent ?? "";
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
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

describe("figures", () => {
  it("marks a worse figure with a word and a colour, and a better one with neither", () => {
    const stat = (value: number) => ({ kind: "stats", period: "Nov", stats: [{ label: "Refunds", value, before: 6, better: "down" }] });
    expect(draw({ data: stat(9) })).toBe("Refunds9Worse: Up 50% from Nov");
    expect(host.querySelector(".text-err")).not.toBeNull();
    expect(draw({ data: stat(3) })).toBe("Refunds3Down 50% from Nov");
    expect(host.querySelector(".text-err")).toBeNull();
  });
});

describe("a line", () => {
  it("is described in words, past any gap", () => {
    draw({ data: { kind: "series", unit: "$", points: [["Mon", 5], ["Tue", 2], ["Wed", 9], ["Thu", 7], ["Fri", null]].map(([label, value]) => ({ label, value })) } });
    expect(host.querySelector("figure")?.getAttribute("aria-label")).toBe("Stock. Lowest $2, Tue. Highest $9, Wed. Latest $7, Thu.");
  });

  it("leaves a gap for an unknown point and marks one that stands alone", () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(200);
    draw({ data: { kind: "series", points: [1, 2, null, 3, null, 4, 5].map((value, day) => ({ label: String(day), value })) } });
    expect(host.querySelectorAll(".recharts-area-dots circle")).toHaveLength(1);
    expect(host.querySelector(".recharts-area-curve")?.getAttribute("d")?.match(/M/g)).toHaveLength(3);
  });

  it("says so when no point is known", () => {
    expect(draw({ data: { kind: "series", points: [{ label: "Mon", value: null }] } })).toBe("Nothing to show.");
  });
});

describe("a list", () => {
  it("shows the cells only when a row has no words of its own", () => {
    const data = (extra: Partial<Row>) => ({ kind: "records", columns: [{ label: "Left" }, { label: "Size", unit: "GB" }], rows: [{ title: "Disk", cells: [9, 2], ...extra }] });
    expect(draw({ data: data({}) })).toBe("DiskLeft 9, Size 2 GB");
    expect(draw({ data: data({ value: "Low" }) })).toBe("DiskLow");
    expect(draw({ data: data({ description: "Fine" }) })).toBe("DiskFine");
  });
});

describe("a long list", () => {
  it("folds after five and opens on a tap", () => {
    expect(draw({ data: records(Array.from({ length: 9 }, (_, i) => row(i))) })).toContain("4 more");
    act(() => host.querySelector("button")!.click());
    expect(host.textContent).toContain("Row 8");
    expect(host.textContent).not.toContain("more");
    expect(document.activeElement?.textContent).toBe("All shown");
  });

  it("folds bars after five, short amounts included", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ label: `Bar ${i}`, value: i ? 12_400 : 1_240_000 }));
    const text = draw({ data: { kind: "categories", unit: "$", items } });
    expect(text).toContain("2 more");
    expect(text).toContain("$12.4K");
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

  it("shows exact amounts for categories, lined up on the right", () => {
    draw({ as: "table", data: { kind: "categories", unit: "$", items: [{ label: "Beans", value: 1234567.5 }, { label: "Food", value: null }] } });
    expect(cells()).toEqual([["Beans", "$1,234,567.50"], ["Food", "–"]]);
    expect([...host.querySelectorAll("tr > :last-child")].every((cell) => cell.classList.contains("text-right"))).toBe(true);
  });

  it("leads with the last column on a phone", () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: true, media: query, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
    const text = draw({ as: "table", data: { kind: "records", columns: [{ label: "Left", unit: "GB" }, { label: "Lasts" }], rows: [{ title: "Disk", cells: [9, "2 days"] }] } });
    expect(host.querySelector("table")).toBeNull();
    expect(text).toBe("DiskLasts 2 daysLeft9 GB");
  });

  it("shows both periods of a figure", () => {
    draw({ as: "table", data: { kind: "stats", period: "Nov", stats: [{ label: "Sales", value: 20, unit: "$", before: 10 }, { label: "State", value: "Open" }] } });
    expect(cells()).toEqual([["Sales", "$10", "$20"], ["State", "–", "Open"]]);
  });

  it("shows the earlier figures when their period has no name", () => {
    draw({ as: "table", data: { kind: "stats", stats: [{ label: "Sales", value: 20, before: 10 }] } });
    expect([...host.querySelectorAll("th")].map((head) => head.textContent)).toEqual(["Figure", "Before", "Amount"]);
    expect(cells()).toEqual([["Sales", "10", "20"]]);
  });

  it("marks a missing cell", () => {
    draw({ as: "table", data: records([row(1), { ...row(2), cells: [null] }]) });
    expect(cells()).toEqual([["Row 1", "1 GB"], ["Row 2", "–"]]);
  });
});
