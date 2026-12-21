const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function isHex(s: string): boolean {
  return HEX.test(s);
}

export function normalizeHex(s: string): string | null {
  const text = s.trim();
  const withHash = text.startsWith("#") ? text : `#${text}`;
  if (!isHex(withHash)) return null;
  const digits = withHash.slice(1).toLowerCase();
  const full = digits.length === 3 ? [...digits].map((c) => c + c).join("") : digits;
  return `#${full}`;
}

export function hexToHsl(hex: string): Hsl {
  const normal = normalizeHex(hex);
  if (!normal) return { h: 0, s: 0, l: 0 };
  const r = parseInt(normal.slice(1, 3), 16) / 255;
  const g = parseInt(normal.slice(3, 5), 16) / 255;
  const b = parseInt(normal.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { h: 0, s: 0, l: Math.round(l * 100) };
  const s = delta / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / delta) % 6;
  else if (max === g) h = (b - r) / delta + 2;
  else h = (r - g) / delta + 4;
  return { h: Math.round((h * 60 + 360) % 360) % 360, s: Math.round(s * 100), l: Math.round(l * 100) };
}

function finite(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

export function hslToHex({ h, s, l }: Hsl): string {
  const sat = Math.min(100, Math.max(0, finite(s))) / 100;
  const light = Math.min(100, Math.max(0, finite(l))) / 100;
  const hue = ((finite(h) % 360) + 360) % 360;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number) => {
    const k = (n + hue / 30) % 12;
    const value = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
