import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PHONE_QUERY } from "@/hooks/use-is-mobile";
import { cn } from "@/lib/utils";
import { demos } from "./demos";
import { undemonstrated } from "./gallery";

interface RegistryItem {
  name: string;
  css?: Record<string, Record<string, unknown>>;
  cssVars?: { theme?: Record<string, string> };
}

interface Registry {
  include?: string[];
  items?: RegistryItem[];
}

const repoRoot = path.resolve(import.meta.dirname, "../../../..");

function readItems(file: string): RegistryItem[] {
  const registry: Registry = JSON.parse(readFileSync(file, "utf8"));
  const nested = (registry.include ?? []).flatMap((rel) =>
    readItems(path.resolve(path.dirname(file), rel)),
  );
  return [...(registry.items ?? []), ...nested];
}

function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function blockBody(css: string, opener: string): string {
  const start = css.indexOf(`${opener} {`);
  if (start === -1) throw new Error(`no "${opener}" block in index.css`);
  const end = css.indexOf("}", start);
  return css.slice(start, end + 1);
}

const items = readItems(path.join(repoRoot, "registry.json"));
const base = items.find((item) => item.name === "pryce-base");
if (!base) throw new Error("pryce-base is missing from the registry");

const galleryCss = squash(readFileSync(path.join(import.meta.dirname, "index.css"), "utf8"));
const shortQuery = PHONE_QUERY.split(", ")[1];

describe("gallery", () => {
  it("has a demo for every registry item", () => {
    expect(Object.keys(demos).sort()).toEqual(items.map((item) => item.name).sort());
    expect(undemonstrated).toEqual([]);
  });

  it("defines phone as PHONE_QUERY", () => {
    expect(base.css?.["@custom-variant phone"]).toEqual({
      [`@media ${PHONE_QUERY}`]: { "@slot": {} },
    });
  });

  it("defines desk as the complement of PHONE_QUERY", () => {
    expect(base.css?.["@custom-variant desk"]).toEqual({
      "@media (min-width: 640px)": {
        [`@media not all and ${shortQuery}`]: { "@slot": {} },
      },
    });
  });

  it("declares every pryce-base token with the same value", () => {
    const wanted = [
      { opener: "@theme inline", vars: base.cssVars?.theme ?? {}, prefix: "--" },
      { opener: ":root", vars: base.css?.[":root"] ?? {}, prefix: "" },
      { opener: ".dark", vars: base.css?.[".dark"] ?? {}, prefix: "" },
    ];
    const missing: string[] = [];
    for (const { opener, vars, prefix } of wanted) {
      const body = blockBody(galleryCss, opener);
      for (const [key, value] of Object.entries(vars)) {
        const declaration = squash(`${prefix}${key}: ${String(value)};`);
        if (!body.includes(declaration)) missing.push(`${opener} ${declaration}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe("cn", () => {
  it("keeps the custom type scale apart from colours", () => {
    expect(cn("text-meta", "text-muted")).toBe("text-meta text-muted");
  });

  it("lets a later size replace an earlier one", () => {
    expect(cn("text-meta", "text-body")).toBe("text-body");
  });
});
