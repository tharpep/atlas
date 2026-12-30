import { findProblem, type FromSchema, type JsonSchema } from "@/lib/json-schema";

const text = { type: "string" } as const;
const amount = { type: ["number", "null"], description: "null when it is not known." } as const;
const unit = {
  type: "string",
  description: 'What the numbers count. "$", "€", "£" and "%" are written the usual way; anything else follows the number unchanged, such as "GB".',
} as const;
const empty = { type: "string", description: 'What to say when there is nothing, such as "Nothing is running low."' } as const;

export const WIDGET_DATA = {
  stats: {
    type: "object",
    description: "A few key figures.",
    properties: {
      kind: { enum: ["stats"] },
      stats: {
        type: "array",
        items: {
          type: "object",
          properties: {
            label: text,
            value: { type: ["number", "string", "null"], description: "A number for anything with a unit, or a short text such as \"Running\"." },
            unit,
            before: { type: ["number", "null"], description: "The same figure for the earlier period, to work out the change from. null says there is none; leave it out when there is nothing to compare." },
            better: { enum: ["up", "down"], description: "Which way is good. A move the other way is marked." },
          },
          required: ["label", "value"],
        },
      },
      period: { type: "string", description: 'The earlier period, such as "Nov 1–28".' },
      empty,
    },
    required: ["kind", "stats"],
  },
  series: {
    type: "object",
    description: "One figure over time, oldest first.",
    properties: {
      kind: { enum: ["series"] },
      points: {
        type: "array",
        items: { type: "object", properties: { label: text, value: amount }, required: ["label", "value"] },
      },
      unit,
      by: { type: "string", description: 'What each label is, such as "Day".' },
      measure: { type: "string", description: 'What each value is, such as "Sales".' },
      empty,
    },
    required: ["kind", "points"],
  },
  categories: {
    type: "object",
    description: "One figure for each named thing, largest first or in their own order.",
    properties: {
      kind: { enum: ["categories"] },
      items: {
        type: "array",
        items: { type: "object", properties: { label: text, value: amount }, required: ["label", "value"] },
      },
      unit,
      by: { type: "string", description: 'What each label is, such as "Product".' },
      measure: { type: "string", description: 'What each value is, such as "Sales".' },
      empty,
    },
    required: ["kind", "items"],
  },
  records: {
    type: "object",
    description: "Things with details, most urgent first.",
    properties: {
      kind: { enum: ["records"] },
      by: { type: "string", description: 'What each row is, such as "Item".' },
      columns: {
        type: "array",
        items: {
          type: "object",
          properties: { label: text, unit, end: { type: "boolean", description: "Aligns text to the right. Numbers always are." } },
          required: ["label"],
        },
      },
      rows: {
        type: "array",
        items: {
          type: "object",
          properties: {
            title: text,
            description: { type: "string", description: "The line under the title in a list. A table leaves it out." },
            value: { type: "string", description: "The one fact beside the title in a list. A table leaves it out." },
            state: {
              type: "object",
              properties: { label: text, tone: { enum: ["neutral", "accent", "ok", "warn", "err"] } },
              required: ["label", "tone"],
            },
            cells: { type: "array", items: { type: ["string", "number", "null"] }, description: "One for each column, in the same order. Send years and order numbers as text. A list shows them when a row has no description or value." },
          },
          required: ["title", "cells"],
        },
      },
      empty,
    },
    required: ["kind", "columns", "rows"],
  },
} as const satisfies Record<string, JsonSchema>;

export type WidgetKind = keyof typeof WIDGET_DATA;
export type WidgetDataOf<K extends WidgetKind> = FromSchema<(typeof WIDGET_DATA)[K]>;
export type WidgetData = { [K in WidgetKind]: WidgetDataOf<K> }[WidgetKind];

export const WIDGETS = {
  stats: ["stats", "table"],
  series: ["line", "table"],
  categories: ["bars", "table"],
  records: ["list", "table"],
} as const satisfies Record<WidgetKind, readonly string[]>;

export type WidgetName = (typeof WIDGETS)[WidgetKind][number];

export type ReadData = { data: WidgetData; problem: null } | { data: null; problem: string };

const isNumberAsText = (value: unknown) => typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value));

function findMismatch(data: WidgetData): string | null {
  if (data.kind === "stats") {
    const index = data.stats.findIndex((stat) => stat.unit && typeof stat.value === "string");
    return index < 0 ? null : `data.stats[${index}].value should be a number, because it has a unit`;
  }
  if (data.kind !== "records") return null;
  for (const [index, { cells }] of data.rows.entries()) {
    if (cells.length !== data.columns.length) return `data.rows[${index}].cells has ${cells.length} for ${data.columns.length} columns`;
    const text = cells.findIndex((cell, column) => data.columns[column].unit && isNumberAsText(cell));
    if (text >= 0) return `data.rows[${index}].cells[${text}] should be a number, because its column has a unit`;
  }
  return null;
}

export function readWidgetData(value: unknown): ReadData {
  const kind = typeof value === "object" && value !== null && "kind" in value ? value.kind : undefined;
  if (typeof kind !== "string" || !Object.hasOwn(WIDGET_DATA, kind))
    return { data: null, problem: `data.kind should be one of ${Object.keys(WIDGET_DATA).join(", ")}` };
  const problem = findProblem(WIDGET_DATA[kind as WidgetKind], value);
  if (problem) return { data: null, problem };
  const data = value as WidgetData;
  const mismatch = findMismatch(data);
  return mismatch ? { data: null, problem: mismatch } : { data, problem: null };
}

const CURRENCIES = new Map([
  ["$", "USD"],
  ["€", "EUR"],
  ["£", "GBP"],
]);

interface FormatOptions {
  compactFrom?: number;
  exact?: boolean;
}

function decimals(value: number, money: boolean, exact: boolean): Intl.NumberFormatOptions {
  const size = Math.abs(value);
  if (Number.isInteger(value)) return { maximumFractionDigits: 0 };
  if (size < (money ? 0.01 : 0.001)) return { maximumSignificantDigits: 2 };
  if (money && size >= 1000 && !exact) return { maximumFractionDigits: 0 };
  if (money) return { minimumFractionDigits: 2, maximumFractionDigits: exact && size < 1 ? 4 : 2 };
  return { maximumFractionDigits: exact || size < 1 ? 3 : size < 100 ? 1 : 0 };
}

function formatNumber(value: number, unit: string, { compactFrom = 1_000_000, exact = false }: FormatOptions): string {
  const currency = CURRENCIES.get(unit);
  const compact = !exact && Math.abs(value) >= compactFrom;
  const digits: Intl.NumberFormatOptions = compact
    ? { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }
    : decimals(value, currency !== undefined, exact);
  const number = new Intl.NumberFormat("en-US", { ...(currency && { style: "currency", currency }), ...digits }).format(value);
  return currency || !unit ? number : `${number} ${unit}`;
}

function formatPercent(value: number, exact: boolean): string {
  const size = Math.abs(value);
  const nearlyAll = size > 99 && size < 100;
  const number = nearlyAll
    ? new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 }).format(Math.sign(value) * Math.min(size, exact ? 99.999 : 99.99))
    : formatNumber(value, "", { exact });
  return `${number}%`;
}

export function formatValue(value: number | string | null | undefined, unit?: string | null, options: FormatOptions = {}): string {
  if (value === null || value === undefined || value === "") return "–";
  if (typeof value === "string") return value;
  return unit === "%" ? formatPercent(value, options.exact ?? false) : formatNumber(value, unit ?? "", options);
}

function moveSize(move: number, before: number, unit?: string | null): string {
  if (unit === "%") {
    const points = formatValue(move);
    return `${points} ${points === "1" ? "point" : "points"}`;
  }
  if (before === 0) return formatValue(move, unit);
  const percent = (move / before) * 100;
  if (percent < 1) return "less than 1%";
  return percent > 99 && percent < 100 ? "more than 99%" : `${formatValue(Math.round(percent))}%`;
}

export interface Change {
  text: string;
  worse: boolean;
}

export function changeOf(stat: WidgetDataOf<"stats">["stats"][number], period?: string | null): Change | null {
  if (typeof stat.value !== "number" || stat.before === undefined) return null;
  if (stat.before === null) return period ? { text: `No figure for ${period}`, worse: false } : null;
  const move = Number((stat.value - stat.before).toFixed(9));
  if (move === 0) return { text: period ? `Same as ${period}` : "No change", worse: false };
  const up = move > 0;
  const worse = Boolean(stat.better) && up !== (stat.better === "up");
  const size = moveSize(Math.abs(move), Math.abs(stat.before), stat.unit);
  return { text: `${up ? "Up" : "Down"} ${size}${period ? ` from ${period}` : ""}`, worse };
}
