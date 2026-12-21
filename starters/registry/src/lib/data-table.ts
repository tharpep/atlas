export type SortDir = "asc" | "desc";

function isMissing(value: unknown): value is null | undefined {
  return value === null || value === undefined;
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

export function sortRows<T>(rows: T[], key: keyof T, dir: SortDir): T[] {
  const sign = dir === "asc" ? 1 : -1;
  return rows
    .map((row, index) => ({ row, index }))
    .sort((x, y) => {
      const a = x.row[key];
      const b = y.row[key];
      if (isMissing(a) || isMissing(b)) {
        if (isMissing(a) && isMissing(b)) return x.index - y.index;
        return isMissing(a) ? 1 : -1;
      }
      return compareValues(a, b) * sign || x.index - y.index;
    })
    .map(({ row }) => row);
}

export function filterRows<T>(rows: T[], query: string, keys: (keyof T)[]): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...rows];
  return rows.filter((row) =>
    keys.some((key) => {
      const value = row[key];
      return !isMissing(value) && String(value).toLowerCase().includes(needle);
    })
  );
}
