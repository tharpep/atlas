import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

type Rgb = [number, number, number];
type Block = Record<string, string>;

const AA_BODY_TEXT = 4.5;
const registry = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../registry.json"), "utf8"));
const base: Record<string, Block> = registry.items.find((i: { name: string }) => i.name === "pryce-base").css;

function linearRgb(oklch: string): Rgb {
  const [L, C, H] = oklch.slice(6, -1).trim().split(/\s+/).map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channels: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return channels.map((v) => Math.min(1, Math.max(0, v))) as Rgb;
}

const encode = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

function tinted(top: Rgb, under: Rgb, alpha: number): Rgb {
  return top.map((v, i) => decode(alpha * encode(v) + (1 - alpha) * encode(under[i]))) as Rgb;
}

function contrast(one: Rgb, two: Rgb): number {
  const luminance = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const [low, high] = [luminance(one), luminance(two)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe.each([
  ["light", ":root"],
  ["dark", ".dark"],
])("status text in %s", (_theme, selector) => {
  const token = (name: string) => linearRgb(base[selector][`--${name}`]);
  const grounds = ["bg", "surface", "raised"].map(token);

  it.each(["ok", "warn", "err", "primary", "muted-foreground"])("%s reads on every background", (name) => {
    for (const ground of grounds) expect(contrast(token(name), ground)).toBeGreaterThanOrEqual(AA_BODY_TEXT);
  });

  it.each(["ok", "warn", "err"])("%s reads on its own 10%% tint", (name) => {
    for (const ground of grounds) {
      expect(contrast(token(name), tinted(token(name), ground, 0.1))).toBeGreaterThanOrEqual(AA_BODY_TEXT);
    }
  });

  it("destructive controls read on their strongest tint, on the page, a card and a dialog's footer", () => {
    const ui = path.resolve(import.meta.dirname, "../../src/components/ui");
    const tints = readdirSync(ui).flatMap((file) =>
      [...readFileSync(path.join(ui, file), "utf8").matchAll(/bg-destructive\/(\d+)/g)].map((m) => Number(m[1]) / 100),
    );
    const [bg, surface, raised] = grounds;
    expect(tints.length).toBeGreaterThan(0);
    for (const ground of [bg, surface, tinted(raised, surface, 0.5)]) {
      expect(contrast(token("err"), tinted(token("err"), ground, Math.max(...tints)))).toBeGreaterThanOrEqual(AA_BODY_TEXT);
    }
  });
});
