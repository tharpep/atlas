export type SortDir = "asc" | "desc";

function isMissing(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "number") return Number.isNaN(value);
  return value instanceof Date && Number.isNaN(value.getTime());
}

function searchText(value: unknown): string {
  if (isMissing(value)) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object") return "";
  return String(value);
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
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
  const needle = fold(query.trim());
  if (!needle) return [...rows];
  return rows.filter((row) => keys.some((key) => fold(searchText(row[key])).includes(needle)));
}
