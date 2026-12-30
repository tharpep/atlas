import { describe, expect, expectTypeOf, it } from "vitest";

import { findProblem, type FromSchema, type JsonSchema } from "@/lib/json-schema";
import { changeOf, formatValue, readWidgetData, WIDGET_DATA, WIDGETS } from "@/lib/widget-data";

const PET = {
  type: "object",
  properties: {
    name: { type: "string" },
    size: { enum: ["small", "large"] },
    weights: { type: "array", items: { type: ["number", "null"] } },
  },
  required: ["name", "weights"],
} as const satisfies JsonSchema;

describe("FromSchema", () => {
  it("gives required, optional, listed and mixed types", () => {
    expectTypeOf<FromSchema<typeof PET>>().toEqualTypeOf<{ name: string; weights: (number | null)[]; size?: "small" | "large" | null }>();
  });
});

describe("findProblem", () => {
  it.each([
    [{ name: "Miso", weights: [4, null] }, null],
    [{ name: "Miso", weights: [], size: undefined, extra: 1 }, null],
    [{ name: "Miso", weights: [], size: null }, null],
    [{ weights: [] }, "data.name is missing"],
    [{ name: null, weights: [] }, "data.name should be a string"],
    [{ name: "Miso", weights: [4, "5"] }, "data.weights[1] should be a number or null"],
    [{ name: "Miso", weights: [Number.NaN] }, "data.weights[0] should be a number or null"],
    [{ name: "Miso", weights: [], size: "huge" }, "data.size should be one of small, large"],
    [{ name: "Miso", weights: {} }, "data.weights should be a list"],
    [[], "data should be an object"],
    [null, "data should be an object"],
  ])("%j: %s", (value, problem) => {
    expect(findProblem(PET, value)).toBe(problem);
  });
});

describe("readWidgetData", () => {
  it("returns data that fits its kind", () => {
    const value = { kind: "series", points: [{ label: "Mon", value: 1 }] };
    expect(readWidgetData(value)).toEqual({ data: value, problem: null });
  });

  it.each([null, undefined, "stats", {}, { kind: 1 }, { kind: "pie" }, { kind: "toString" }])("refuses %j for its kind", (value) => {
    expect(readWidgetData(value).problem).toBe("data.kind should be one of stats, series, categories, records");
  });

  it("names the broken place", () => {
    expect(readWidgetData({ kind: "records", columns: [], rows: [{ cells: [] }] }).problem).toBe("data.rows[0].title is missing");
  });

  it("accepts null for whatever an API left out", () => {
    const state = null;
    for (const value of [
      { kind: "stats", period: null, empty: null, stats: [{ label: "A", value: null, unit: null, before: null, better: null }] },
      { kind: "series", unit: null, by: null, measure: null, points: [{ label: "Mon", value: null }] },
      { kind: "categories", unit: null, items: [{ label: "A", value: null }] },
      { kind: "records", by: null, columns: [{ label: "A", unit: null, end: null }], rows: [{ title: "a", description: null, value: null, state, cells: [null] }] },
    ])
      expect(readWidgetData(value).problem).toBeNull();
  });

  it.each([
    [{ kind: "stats", stats: [{ label: "Sales", value: "18420.00", unit: "$" }] }, "data.stats[0].value should be a number, because it has a unit"],
    [{ kind: "records", columns: [{ label: "A" }, { label: "B" }], rows: [{ title: "a", cells: [1] }] }, "data.rows[0].cells has 1 for 2 columns"],
    [{ kind: "records", columns: [{ label: "A" }], rows: [{ title: "a", cells: [1, 2] }] }, "data.rows[0].cells has 2 for 1 columns"],
    [{ kind: "records", columns: [{ label: "A", unit: "$" }], rows: [{ title: "a", cells: ["9.50"] }] }, "data.rows[0].cells[0] should be a number, because its column has a unit"],
    [{ kind: "records", columns: [{ label: "A", unit: "$" }], rows: [{ title: "a", cells: ["Free"] }] }, null],
  ])("checks what a schema can't: %j", (value, problem) => {
    expect(readWidgetData(value).problem).toBe(problem);
  });

  it("lets a table draw every kind", () => {
    expect(Object.keys(WIDGETS)).toEqual(Object.keys(WIDGET_DATA));
    for (const widgets of Object.values(WIDGETS)) expect(widgets).toContain("table");
  });
});

describe("formatValue", () => {
  it.each<[number, string | undefined, string]>([
    [18420, "$", "$18,420"],
    [15.3, "$", "$15.30"],
    [1500.4, "$", "$1,500"],
    [-40, "$", "-$40"],
    [0.0042, "$", "$0.0042"],
    [3_084_830, "$", "$3.1M"],
    [2_000_000, "$", "$2M"],
    [12, "€", "€12"],
    [1204, undefined, "1,204"],
    [97.44, "%", "97.4%"],
    [0.125, "GB", "0.125 GB"],
    [812.6, "GB", "813 GB"],
    [0, "$", "$0"],
    [99.97, "%", "99.97%"],
    [99.9999, "%", "99.99%"],
    [-99.97, "%", "-99.97%"],
    [100, "%", "100%"],
    [0.0004, "GB", "0.0004 GB"],
    [5, "constructor", "5 constructor"],
  ])("%d %s is %s", (value, unit, text) => {
    expect(formatValue(value, unit)).toBe(text);
  });

  it.each<[number, string | undefined, string]>([
    [1_234_567, undefined, "1,234,567"],
    [1234.56, "$", "$1,234.56"],
    [0.0125, "$", "$0.0125"],
    [18_420 / 1204, "$", "$15.30"],
    [812.64, "GB", "812.64 GB"],
    [99.9999, "%", "99.999%"],
  ])("%d %s is exactly %s", (value, unit, text) => {
    expect(formatValue(value, unit, { exact: true })).toBe(text);
  });

  it("marks what is missing and leaves words alone", () => {
    expect([formatValue(null, "$"), formatValue(undefined), formatValue(""), formatValue("Running")]).toEqual(["–", "–", "–", "Running"]);
  });

  it("shortens from the size it is given", () => {
    expect(formatValue(12_400, "$", { compactFrom: 10_000 })).toBe("$12.4K");
  });
});

describe("changeOf", () => {
  const change = (stat: { value: number | string; before?: number | null; unit?: string; better?: "up" | "down" }, period: string | undefined = "last week") =>
    changeOf({ label: "Figure", ...stat }, period);

  it("says nothing when there is nothing to compare", () => {
    expect(change({ value: 5 })).toBeNull();
    expect(change({ value: "Running", before: 4 })).toBeNull();
    expect(changeOf({ label: "Figure", value: 5, before: null })).toBeNull();
  });

  it("leaves the period out when it has no name", () => {
    expect(changeOf({ label: "Figure", value: 5, before: 4 })?.text).toBe("Up 25%");
    expect(changeOf({ label: "Figure", value: 4, before: 4 })?.text).toBe("No change");
  });

  it.each([
    [{ value: 110, before: 100 }, "Up 10% from last week"],
    [{ value: 90, before: 100 }, "Down 10% from last week"],
    [{ value: 100, before: 100 }, "Same as last week"],
    [{ value: 100_001, before: 100_000 }, "Up less than 1% from last week"],
    [{ value: 5, before: 0, unit: "$" }, "Up $5 from last week"],
    [{ value: 97, before: 95, unit: "%" }, "Up 2 points from last week"],
    [{ value: 96, before: 95, unit: "%" }, "Up 1 point from last week"],
    [{ value: -5, before: -10 }, "Up 50% from last week"],
    [{ value: 5, before: null }, "No figure for last week"],
    [{ value: 1, before: 1000 }, "Down more than 99% from last week"],
    [{ value: 0, before: 1000 }, "Down 100% from last week"],
    [{ value: 0.3, before: 0.1 + 0.2 }, "Same as last week"],
    [{ value: 4.1, before: 3.1, unit: "%" }, "Up 1 point from last week"],
  ])("%j reads %s", (stat, text) => {
    expect(change(stat)?.text).toBe(text);
  });

  it.each([
    ["up", 90, true],
    ["up", 110, false],
    ["down", 110, true],
    ["down", 90, false],
    [undefined, 90, false],
  ] as const)("with %s as better, 100 to %d is worse: %s", (better, value, worse) => {
    expect(change({ value, before: 100, better })?.worse).toBe(worse);
  });
});
