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
    expectTypeOf<FromSchema<typeof PET>>().toEqualTypeOf<{ name: string; weights: (number | null)[]; size?: "small" | "large" }>();
  });
});

describe("findProblem", () => {
  it.each([
    [{ name: "Miso", weights: [4, null] }, null],
    [{ name: "Miso", weights: [], size: undefined, extra: 1 }, null],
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
    expect(readWidgetData({ kind: "records", columns: [], rows: [{ id: "a", cells: [] }] }).problem).toBe("data.rows[0].title is missing");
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
  ])("%d %s is %s", (value, unit, text) => {
    expect(formatValue(value, unit)).toBe(text);
  });

  it("shortens from the size it is given", () => {
    expect(formatValue(12_400, "$", 10_000)).toBe("$12.4K");
  });
});

describe("changeOf", () => {
  const change = (stat: { value: number | string; before?: number; unit?: string; better?: "up" | "down" }, period: string | undefined = "last week") =>
    changeOf({ label: "Figure", ...stat }, period);

  it("says nothing without a period or a number", () => {
    expect(changeOf({ label: "Figure", value: 5, before: 4 })).toBeNull();
    expect(change({ value: "Running" })).toBeNull();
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
    [{ value: 5 }, "No figure for last week"],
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
