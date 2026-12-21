import { describe, expect, it } from "vitest";
import { hexToHsl, hslToHex, isHex, normalizeHex } from "@/lib/color";

type Rgb = [number, number, number];

function toRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

const spread: string[] = Array.from({ length: 50 }, (_, i) =>
  toHex([(i * 53 + 7) % 256, (i * 97 + 31) % 256, (i * 193 + 101) % 256]),
);

const lattice: string[] = Array.from({ length: 50 }, (_, i) =>
  hslToHex({ h: (i * 37) % 361, s: (i * 17 + 5) % 101, l: (i * 29 + 3) % 101 }),
);

function worstChannelError(a: string, b: string): number {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  return Math.max(Math.abs(r1 - r2), Math.abs(g1 - g2), Math.abs(b1 - b2));
}

describe("isHex", () => {
  it.each(["#fff", "#FFF", "#abc", "#a1B2c3", "#ffffff", "#FFFFFF", "#000000", "#123456"])(
    "accepts %s",
    (value) => {
      expect(isHex(value)).toBe(true);
    },
  );

  it.each([
    "#rgba",
    "#abcd",
    "#rrggbbaa",
    "#ffffffff",
    "#ff",
    "#fffff",
    "#fffffff",
    "rgb",
    "rgb(0,0,0)",
    "fff",
    "ffffff",
    "",
    "#",
    "#ggg",
    "#gggggg",
    "# fff",
    "#ff ff ff",
    " #fff",
    "#fff ",
    "#ff f",
  ])("rejects %j", (value) => {
    expect(isHex(value)).toBe(false);
  });
});

describe("normalizeHex", () => {
  it("expands three digits and lowercases", () => {
    expect(normalizeHex("#ABC")).toBe("#aabbcc");
    expect(normalizeHex("#abc")).toBe("#aabbcc");
    expect(normalizeHex("#f0a")).toBe("#ff00aa");
  });

  it("lowercases six digits", () => {
    expect(normalizeHex("#AABBCC")).toBe("#aabbcc");
    expect(normalizeHex("#123ABC")).toBe("#123abc");
    expect(normalizeHex("#abcdef")).toBe("#abcdef");
  });

  it("accepts a missing hash", () => {
    expect(normalizeHex("ABC")).toBe("#aabbcc");
    expect(normalizeHex("AABBCC")).toBe("#aabbcc");
    expect(normalizeHex("ff0000")).toBe("#ff0000");
  });

  it.each(["", "#", "#ggg", "gg", "#abcd", "#abcde", "#aabbccdd", "rgb", "#ff ff ff", "xyz123"])(
    "returns null for %j",
    (value) => {
      expect(normalizeHex(value)).toBeNull();
    },
  );
});

describe("hexToHsl", () => {
  it("maps red", () => {
    expect(hexToHsl("#ff0000")).toEqual({ h: 0, s: 100, l: 50 });
  });

  it("maps green and blue hues", () => {
    expect(hexToHsl("#00ff00")).toMatchObject({ h: 120, s: 100, l: 50 });
    expect(hexToHsl("#0000ff")).toMatchObject({ h: 240, s: 100, l: 50 });
  });

  it("maps white and black with no saturation", () => {
    expect(hexToHsl("#ffffff")).toMatchObject({ s: 0, l: 100 });
    expect(hexToHsl("#000000")).toMatchObject({ s: 0, l: 0 });
  });

  it("maps mid grey to s 0 and l 50 within one", () => {
    const { s, l } = hexToHsl("#808080");
    expect(s).toBe(0);
    expect(Math.abs(l - 50)).toBeLessThanOrEqual(1);
  });

  it("returns integers inside the documented ranges", () => {
    for (const hex of spread) {
      const { h, s, l } = hexToHsl(hex);
      for (const v of [h, s, l]) expect(Number.isInteger(v)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(360);
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
      expect(l).toBeGreaterThanOrEqual(0);
      expect(l).toBeLessThanOrEqual(100);
    }
  });
});

describe("hslToHex", () => {
  it("maps the known points back to hex", () => {
    expect(hslToHex({ h: 0, s: 100, l: 50 })).toBe("#ff0000");
    expect(hslToHex({ h: 120, s: 100, l: 50 })).toBe("#00ff00");
    expect(hslToHex({ h: 240, s: 100, l: 50 })).toBe("#0000ff");
    expect(hslToHex({ h: 0, s: 0, l: 100 })).toBe("#ffffff");
    expect(hslToHex({ h: 0, s: 0, l: 0 })).toBe("#000000");
  });

  it("maps mid grey to within one per channel of #808080", () => {
    const [r, g, b] = toRgb(hslToHex({ h: 0, s: 0, l: 50 }));
    for (const c of [r, g, b]) expect(Math.abs(c - 128)).toBeLessThanOrEqual(1);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });

  it("returns lowercase #rrggbb", () => {
    for (const hex of spread) {
      expect(hslToHex(hexToHsl(hex))).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe("round trip", () => {
  it("covers about fifty distinct colours in each spread", () => {
    expect(spread).toHaveLength(50);
    expect(new Set(spread).size).toBeGreaterThanOrEqual(45);
    expect(lattice).toHaveLength(50);
    expect(new Set(lattice).size).toBeGreaterThanOrEqual(45);
  });

  it("lands within one per RGB channel for colours an integer HSL can hold", () => {
    const misses: string[] = [];
    for (const hex of lattice) {
      const back = hslToHex(hexToHsl(hex));
      if (worstChannelError(hex, back) > 1) {
        misses.push(`${hex} -> ${JSON.stringify(hexToHsl(hex))} -> ${back}`);
      }
    }
    expect(misses).toEqual([]);
  });

  it("stays within the rounding cost of integer HSL for arbitrary colours", () => {
    const misses: string[] = [];
    for (const hex of spread) {
      const back = hslToHex(hexToHsl(hex));
      if (worstChannelError(hex, back) > 3) {
        misses.push(`${hex} -> ${JSON.stringify(hexToHsl(hex))} -> ${back}`);
      }
    }
    expect(misses).toEqual([]);
  });

  it("keeps the primaries, secondaries and greys within one", () => {
    const fixed = ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#ffffff", "#000000", "#808080"];
    for (const hex of fixed) {
      expect(worstChannelError(hex, hslToHex(hexToHsl(hex)))).toBeLessThanOrEqual(1);
    }
  });
});
