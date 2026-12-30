import { findProblem, type FromSchema, type JsonSchema } from "@/lib/json-schema";

const text = { type: "string" } as const;
const number = { type: "number" } as const;
const unit = {
  type: "string",
  description: 'What the numbers count. "$", "€", "£" and "%" are drawn in place; anything else follows the number, such as "GB".',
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
            value: { type: ["number", "string"] },
            unit,
            before: { type: "number", description: "The same figure for the earlier period. The change is worked out from it." },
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
        items: { type: "object", properties: { label: text, value: number }, required: ["label", "value"] },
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
        items: { type: "object", properties: { label: text, value: number }, required: ["label", "value"] },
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
            id: text,
            title: text,
            description: text,
            value: { type: "string", description: "The one fact a list shows beside the title." },
            state: {
              type: "object",
              properties: { label: text, tone: { enum: ["neutral", "accent", "ok", "warn", "err"] } },
              required: ["label", "tone"],
            },
            cells: { type: "array", items: { type: ["string", "number", "null"] }, description: "One for each column, in the same order." },
          },
          required: ["id", "title", "cells"],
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

export function readWidgetData(value: unknown): ReadData {
  const kind = typeof value === "object" && value !== null && "kind" in value ? value.kind : undefined;
  if (typeof kind !== "string" || !Object.hasOwn(WIDGET_DATA, kind))
    return { data: null, problem: `data.kind should be one of ${Object.keys(WIDGET_DATA).join(", ")}` };
  const problem = findProblem(WIDGET_DATA[kind as WidgetKind], value);
  return problem ? { data: null, problem } : { data: value as WidgetData, problem: null };
}

const CURRENCIES: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP" };

function decimals(size: number, money: boolean): Intl.NumberFormatOptions {
  if (money && size > 0 && size < 0.01) return { minimumFractionDigits: 2, maximumFractionDigits: 4 };
  if (money) return { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return { maximumFractionDigits: size < 1 ? 3 : size < 100 ? 1 : 0 };
}

export function formatValue(value: number, unit = "", compactFrom = 1_000_000): string {
  const currency = CURRENCIES[unit];
  const size = Math.abs(value);
  const whole = Number.isInteger(value) || (currency !== undefined && size >= 1000);
  const digits: Intl.NumberFormatOptions =
    size >= compactFrom
      ? { notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }
      : whole
        ? { maximumFractionDigits: 0 }
        : decimals(size, currency !== undefined);
  const number = new Intl.NumberFormat("en-US", { ...(currency && { style: "currency", currency }), ...digits }).format(value);
  if (currency || !unit) return number;
  return unit === "%" ? `${number}%` : `${number} ${unit}`;
}

function moveSize(move: number, before: number, unit?: string): string {
  if (unit === "%") return formatValue(move, move === 1 ? "point" : "points");
  if (before === 0) return formatValue(move, unit);
  const percent = Math.round((move / before) * 100);
  return percent === 0 ? "less than 1%" : `${formatValue(percent)}%`;
}

export interface Change {
  text: string;
  worse: boolean;
}

export function changeOf(stat: WidgetDataOf<"stats">["stats"][number], period?: string): Change | null {
  if (!period || typeof stat.value !== "number") return null;
  if (stat.before === undefined) return { text: `No figure for ${period}`, worse: false };
  const move = stat.value - stat.before;
  if (move === 0) return { text: `Same as ${period}`, worse: false };
  const up = move > 0;
  const worse = stat.better !== undefined && up !== (stat.better === "up");
  return { text: `${up ? "Up" : "Down"} ${moveSize(Math.abs(move), Math.abs(stat.before), stat.unit)} from ${period}`, worse };
}
