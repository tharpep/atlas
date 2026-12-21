import { describe, expect, it } from "vitest";

import { autoLayout } from "./autoLayout";

type Box = { x: number; y: number; w: number; h: number };

function entries<T>(map: unknown): Array<[string, T]> {
  if (map instanceof Map) return [...map.entries()] as Array<[string, T]>;
  return Object.entries(map as Record<string, T>);
}

function get<T>(map: unknown, key: string): T | undefined {
  if (map instanceof Map) return map.get(key) as T | undefined;
  return (map as Record<string, T>)[key];
}

function node(id: string) {
  return { id, label: id };
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

const ids = ["a", "b", "c", "d", "e", "f"];
const forkJoinNodes = ids.map(node);
const forkJoinEdges = [
  { from: "a", to: "b" },
  { from: "a", to: "c" },
  { from: "a", to: "d" },
  { from: "b", to: "e" },
  { from: "c", to: "e" },
  { from: "d", to: "e" },
  { from: "e", to: "f" },
];

describe("autoLayout", () => {
  it("gives every node a box with positive width and height", () => {
    const { boxes } = autoLayout({ nodes: forkJoinNodes, edges: forkJoinEdges });
    for (const id of ids) {
      const box = get<Box>(boxes, id);
      expect(box, `box for ${id}`).toBeDefined();
      expect(box!.w).toBeGreaterThan(0);
      expect(box!.h).toBeGreaterThan(0);
    }
    expect(entries(boxes)).toHaveLength(ids.length);
  });

  it("lays out left to right: the target of an edge has a greater x", () => {
    const { boxes } = autoLayout({ nodes: forkJoinNodes, edges: forkJoinEdges });
    for (const { from, to } of forkJoinEdges) {
      expect(get<Box>(boxes, to)!.x, `${from}->${to}`).toBeGreaterThan(get<Box>(boxes, from)!.x);
    }
  });

  it("lays out a chain left to right", () => {
    const { boxes } = autoLayout({
      nodes: ["a", "b", "c"].map(node),
      edges: [
        { from: "a", to: "b" },
        { from: "b", to: "c" },
      ],
    });
    const x = (id: string) => get<Box>(boxes, id)!.x;
    expect(x("b")).toBeGreaterThan(x("a"));
    expect(x("c")).toBeGreaterThan(x("b"));
  });

  it("keys paths as from->to, each starting with M", () => {
    const { paths } = autoLayout({ nodes: forkJoinNodes, edges: forkJoinEdges });
    const keys = entries<string>(paths).map(([key]) => key);
    expect(keys.sort()).toEqual(forkJoinEdges.map(({ from, to }) => `${from}->${to}`).sort());
    for (const [key, d] of entries<string>(paths)) {
      expect(typeof d, key).toBe("string");
      expect(d.startsWith("M"), key).toBe(true);
    }
  });

  it("drops an edge whose end is not a node, and invents no box for it", () => {
    const { boxes, paths } = autoLayout({
      nodes: ["a", "b"].map(node),
      edges: [
        { from: "a", to: "b" },
        { from: "a", to: "ghost" },
        { from: "phantom", to: "b" },
      ],
    });
    const pathKeys = entries(paths).map(([key]) => key);
    expect(pathKeys).toEqual(["a->b"]);
    const boxKeys = entries(boxes).map(([key]) => key).sort();
    expect(boxKeys).toEqual(["a", "b"]);
    expect(get(boxes, "ghost")).toBeUndefined();
    expect(get(boxes, "phantom")).toBeUndefined();
  });

  it("gives an empty graph zero size and empty maps", () => {
    const { boxes, paths, width, height } = autoLayout({ nodes: [], edges: [] });
    expect(width).toBe(0);
    expect(height).toBe(0);
    expect(entries(boxes)).toHaveLength(0);
    expect(entries(paths)).toHaveLength(0);
  });

  it("reports a size that is positive for a non-empty graph", () => {
    const { width, height } = autoLayout({ nodes: forkJoinNodes, edges: forkJoinEdges });
    expect(width).toBeGreaterThan(0);
    expect(height).toBeGreaterThan(0);
  });

  it("keeps boxes from overlapping in a graph with a fork and a join", () => {
    const { boxes } = autoLayout({ nodes: forkJoinNodes, edges: forkJoinEdges });
    const all = ids.map((id) => [id, get<Box>(boxes, id)!] as const);
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        const [idA, a] = all[i];
        const [idB, b] = all[j];
        expect(overlaps(a, b), `${idA} overlaps ${idB}`).toBe(false);
      }
    }
  });
});
