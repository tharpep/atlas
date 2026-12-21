import { describe, expect, it } from "vitest";
import { filterRows, sortRows } from "@/lib/data-table";

interface Row {
  id: number;
  name: string | null | undefined;
  qty: number | null | undefined;
  when: Date | null | undefined;
  group: string;
}

function row(id: number, patch: Partial<Row> = {}): Row {
  return { id, name: `n${id}`, qty: id, when: new Date(2024, 0, id), group: "g", ...patch };
}

function ids(rows: Row[]): number[] {
  return rows.map((r) => r.id);
}

describe("sortRows", () => {
  it("returns a new array and leaves the input untouched", () => {
    const input = [row(3), row(1), row(2)];
    const before = [...input];
    const out = sortRows(input, "qty", "asc");
    expect(out).not.toBe(input);
    expect(input).toEqual(before);
    expect(ids(input)).toEqual([3, 1, 2]);
    expect(ids(out)).toEqual([1, 2, 3]);
  });

  it("returns a new array even when the input is empty or already sorted", () => {
    const empty: Row[] = [];
    expect(sortRows(empty, "qty", "asc")).not.toBe(empty);
    expect(sortRows(empty, "qty", "asc")).toEqual([]);
    const sorted = [row(1), row(2)];
    expect(sortRows(sorted, "qty", "asc")).not.toBe(sorted);
  });

  it("sorts numbers numerically, not as text", () => {
    const rows = [row(1, { qty: 10 }), row(2, { qty: 9 }), row(3, { qty: 100 }), row(4, { qty: -5 })];
    expect(ids(sortRows(rows, "qty", "asc"))).toEqual([4, 2, 1, 3]);
    expect(ids(sortRows(rows, "qty", "desc"))).toEqual([3, 1, 2, 4]);
  });

  it("sorts strings with natural numeric order", () => {
    const rows = [
      row(1, { name: "item 10" }),
      row(2, { name: "item 2" }),
      row(3, { name: "item 1" }),
    ];
    expect(ids(sortRows(rows, "name", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortRows(rows, "name", "desc"))).toEqual([1, 2, 3]);
  });

  it("sorts strings ignoring case, so apple sits beside Apple", () => {
    const rows = [
      row(1, { name: "banana" }),
      row(2, { name: "Apple" }),
      row(3, { name: "cherry" }),
      row(4, { name: "apple" }),
    ];
    const out = sortRows(rows, "name", "asc");
    const names = out.map((r) => r.name);
    expect(names.slice(0, 2).map((n) => n?.toLowerCase())).toEqual(["apple", "apple"]);
    expect(names.slice(2)).toEqual(["banana", "cherry"]);
  });

  it("treats apple and Apple as equal, so their input order holds", () => {
    const rows = [row(1, { name: "apple" }), row(2, { name: "Apple" })];
    expect(ids(sortRows(rows, "name", "asc"))).toEqual([1, 2]);
    expect(ids(sortRows(rows, "name", "desc"))).toEqual([1, 2]);
  });

  it("sorts Date values by time", () => {
    const rows = [
      row(1, { when: new Date("2024-03-01T00:00:00Z") }),
      row(2, { when: new Date("2023-12-31T23:59:59Z") }),
      row(3, { when: new Date("2024-02-01T00:00:00Z") }),
    ];
    expect(ids(sortRows(rows, "when", "asc"))).toEqual([2, 3, 1]);
    expect(ids(sortRows(rows, "when", "desc"))).toEqual([1, 3, 2]);
  });

  it("is stable for equal keys in both directions", () => {
    const rows = [
      row(1, { group: "b" }),
      row(2, { group: "a" }),
      row(3, { group: "b" }),
      row(4, { group: "a" }),
      row(5, { group: "b" }),
    ];
    expect(ids(sortRows(rows, "group", "asc"))).toEqual([2, 4, 1, 3, 5]);
    expect(ids(sortRows(rows, "group", "desc"))).toEqual([1, 3, 5, 2, 4]);
  });

  it("is stable over a larger input", () => {
    const rows = Array.from({ length: 200 }, (_, i) => row(i, { qty: i % 3 }));
    const out = sortRows(rows, "qty", "asc");
    for (let i = 1; i < out.length; i++) {
      const a = out[i - 1];
      const b = out[i];
      if (a.qty === b.qty) expect(a.id).toBeLessThan(b.id);
    }
  });

  it("puts null and undefined last when ascending", () => {
    const rows = [
      row(1, { qty: null }),
      row(2, { qty: 5 }),
      row(3, { qty: undefined }),
      row(4, { qty: 1 }),
    ];
    expect(ids(sortRows(rows, "qty", "asc"))).toEqual([4, 2, 1, 3]);
  });

  it("puts null and undefined last when descending", () => {
    const rows = [
      row(1, { qty: null }),
      row(2, { qty: 5 }),
      row(3, { qty: undefined }),
      row(4, { qty: 1 }),
    ];
    expect(ids(sortRows(rows, "qty", "desc"))).toEqual([2, 4, 1, 3]);
  });

  it("puts empty values last for strings and dates too", () => {
    const names = [row(1, { name: null }), row(2, { name: "b" }), row(3, { name: "a" })];
    expect(ids(sortRows(names, "name", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortRows(names, "name", "desc"))).toEqual([2, 3, 1]);
    const dates = [row(1, { when: undefined }), row(2), row(3, { when: new Date(2020, 0, 1) })];
    expect(ids(sortRows(dates, "when", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortRows(dates, "when", "desc"))).toEqual([2, 3, 1]);
  });

  it("puts NaN and invalid dates last together with null and undefined", () => {
    const rows = [
      row(1, { qty: Number.NaN }),
      row(2, { qty: 5 }),
      row(3, { qty: null }),
      row(4, { qty: 1 }),
      row(5, { qty: undefined }),
    ];
    for (const dir of ["asc", "desc"] as const) {
      const out = ids(sortRows(rows, "qty", dir));
      expect(out.slice(0, 2)).toEqual(dir === "asc" ? [4, 2] : [2, 4]);
      expect(out.slice(2).sort()).toEqual([1, 3, 5]);
    }
    const dates = [
      row(1, { when: new Date(Number.NaN) }),
      row(2, { when: new Date(2024, 5, 1) }),
      row(3, { when: null }),
      row(4, { when: new Date(2020, 5, 1) }),
    ];
    for (const dir of ["asc", "desc"] as const) {
      const out = ids(sortRows(dates, "when", dir));
      expect(out.slice(0, 2)).toEqual(dir === "asc" ? [4, 2] : [2, 4]);
      expect(out.slice(2).sort()).toEqual([1, 3]);
    }
  });

  it("gives the same order when sorted twice", () => {
    const rows = [
      row(1, { qty: Number.NaN }),
      row(2, { qty: 5 }),
      row(3, { qty: null }),
      row(4, { qty: Number.NaN }),
      row(5, { qty: 5 }),
      row(6, { qty: undefined }),
      row(7, { qty: 1 }),
    ];
    for (const dir of ["asc", "desc"] as const) {
      const once = sortRows(rows, "qty", dir);
      expect(ids(sortRows(once, "qty", dir))).toEqual(ids(once));
      expect(ids(sortRows(rows, "qty", dir))).toEqual(ids(once));
    }
    const dates = [
      row(1, { when: new Date(Number.NaN) }),
      row(2, { when: new Date(Number.NaN) }),
      row(3, { when: null }),
      row(4),
    ];
    for (const dir of ["asc", "desc"] as const) {
      const once = sortRows(dates, "when", dir);
      expect(ids(sortRows(once, "when", dir))).toEqual(ids(once));
    }
  });

  it("keeps all-empty rows in input order", () => {
    const rows = [row(1, { qty: null }), row(2, { qty: undefined }), row(3, { qty: null })];
    expect(ids(sortRows(rows, "qty", "asc"))).toEqual([1, 2, 3]);
    expect(ids(sortRows(rows, "qty", "desc"))).toEqual([1, 2, 3]);
  });

  it("keeps zero as a value, not an empty", () => {
    const rows = [row(1, { qty: null }), row(2, { qty: 0 }), row(3, { qty: -1 })];
    expect(ids(sortRows(rows, "qty", "asc"))).toEqual([3, 2, 1]);
    expect(ids(sortRows(rows, "qty", "desc"))).toEqual([2, 3, 1]);
  });

  it("keeps the empty string as a value, not an empty", () => {
    const rows = [row(1, { name: null }), row(2, { name: "" }), row(3, { name: "a" })];
    expect(ids(sortRows(rows, "name", "asc"))).toEqual([2, 3, 1]);
  });
});

describe("filterRows", () => {
  const rows: Row[] = [
    row(1, { name: "Alpha", group: "red" }),
    row(2, { name: "beta", group: "blue" }),
    row(3, { name: "ALPHABET", group: "green" }),
    row(4, { name: null, qty: 1234, group: "alpha-ish" }),
  ];

  it("matches a substring case-insensitively", () => {
    expect(ids(filterRows(rows, "alpha", ["name"]))).toEqual([1, 3]);
    expect(ids(filterRows(rows, "ALPHA", ["name"]))).toEqual([1, 3]);
    expect(ids(filterRows(rows, "ph", ["name"]))).toEqual([1, 3]);
  });

  it("matches on any of the listed keys", () => {
    expect(ids(filterRows(rows, "alpha", ["name", "group"]))).toEqual([1, 3, 4]);
    expect(ids(filterRows(rows, "blue", ["name", "group"]))).toEqual([2]);
  });

  it("does not search keys that are not listed", () => {
    expect(filterRows(rows, "red", ["name"])).toEqual([]);
    expect(ids(filterRows(rows, "alpha", ["group"]))).toEqual([4]);
  });

  it("matches numbers on their string form", () => {
    expect(ids(filterRows(rows, "1234", ["qty"]))).toEqual([4]);
    expect(ids(filterRows(rows, "23", ["qty"]))).toEqual([4]);
    expect(ids(filterRows(rows, "3", ["qty"]))).toEqual([3, 4]);
  });

  it("matches the number zero", () => {
    const zero = [row(1, { qty: 0 }), row(2, { qty: 5 })];
    expect(ids(filterRows(zero, "0", ["qty"]))).toEqual([1]);
  });

  it("trims the query", () => {
    expect(ids(filterRows(rows, "  beta  ", ["name"]))).toEqual([2]);
  });

  it("returns every row for a blank or whitespace-only query", () => {
    expect(filterRows(rows, "", ["name"])).toEqual(rows);
    expect(filterRows(rows, "   ", ["name"])).toEqual(rows);
    expect(filterRows(rows, "\t\n ", ["name"])).toEqual(rows);
  });

  it("returns every row for a blank query even with no keys", () => {
    expect(filterRows(rows, "", [])).toEqual(rows);
  });

  it("returns nothing for a query that matches nothing", () => {
    expect(filterRows(rows, "zzz", ["name", "group", "qty"])).toEqual([]);
  });

  it("does not choke on null and undefined values", () => {
    expect(ids(filterRows(rows, "null", ["name"]))).toEqual([]);
    expect(ids(filterRows(rows, "undefined", ["name"]))).toEqual([]);
  });

  it("keeps matching rows in their input order", () => {
    const shuffled = [rows[2], rows[0], rows[3]];
    expect(ids(filterRows(shuffled, "alpha", ["name", "group"]))).toEqual([3, 1, 4]);
  });

  it("never matches object values that are not dates", () => {
    interface Boxed {
      id: number;
      meta: object;
      list: number[];
    }
    const boxed: Boxed[] = [
      { id: 1, meta: { a: 1 }, list: [1, 2] },
      { id: 2, meta: {}, list: [] },
    ];
    expect(filterRows(boxed, "object", ["meta"])).toEqual([]);
    expect(filterRows(boxed, "obj", ["meta"])).toEqual([]);
    expect(filterRows(boxed, "1", ["list"])).toEqual([]);
    expect(filterRows(boxed, "1,2", ["list"])).toEqual([]);
  });

  it("matches dates on their ISO date", () => {
    const dated = [
      row(1, { when: new Date("2024-03-05T12:00:00Z") }),
      row(2, { when: new Date("2023-11-20T12:00:00Z") }),
      row(3, { when: null }),
    ];
    expect(ids(filterRows(dated, "2024-03-05", ["when"]))).toEqual([1]);
    expect(ids(filterRows(dated, "2024-03", ["when"]))).toEqual([1]);
    expect(ids(filterRows(dated, "2023", ["when"]))).toEqual([2]);
    expect(ids(filterRows(dated, "2024-03-06", ["when"]))).toEqual([]);
  });

  it("matches without regard to accents", () => {
    const words = [
      row(1, { name: "Caf\u00e9" }),
      row(2, { name: "cafe" }),
      row(3, { name: "Zo\u00eb" }),
      row(4, { name: "plain" }),
    ];
    expect(ids(filterRows(words, "cafe", ["name"]))).toEqual([1, 2]);
    expect(ids(filterRows(words, "caf\u00e9", ["name"]))).toEqual([1, 2]);
    expect(ids(filterRows(words, "CAF\u00c9", ["name"]))).toEqual([1, 2]);
    expect(ids(filterRows(words, "zoe", ["name"]))).toEqual([3]);
    expect(ids(filterRows(words, "e", ["name"]))).toEqual([1, 2, 3]);
    expect(ids(filterRows(words, "\u00e9", ["name"]))).toEqual([1, 2, 3]);
  });

  it("leaves the input untouched and returns a new array", () => {
    const input = [...rows];
    const out = filterRows(input, "", ["name"]);
    expect(out).not.toBe(input);
    expect(input).toEqual(rows);
    const narrowed = filterRows(input, "alpha", ["name"]);
    expect(narrowed).not.toBe(input);
    expect(input).toHaveLength(rows.length);
    expect(input).toEqual(rows);
  });
});
