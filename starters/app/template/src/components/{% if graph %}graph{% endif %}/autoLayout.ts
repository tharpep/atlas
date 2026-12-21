import dagre from "@dagrejs/dagre";

import type { Box, GraphData, GraphEdge, GraphPlacement } from "./types";

const NODE_H = 44;
const NODE_MIN_W = 96;
const CHAR_W = 7;
const PAD_X = 28;

export function edgeKey(edge: GraphEdge): string {
  return `${edge.from}->${edge.to}`;
}

function nodeWidth(label: string): number {
  return Math.max(NODE_MIN_W, label.length * CHAR_W + PAD_X);
}

function smooth(points: { x: number; y: number }[]): string {
  const [first, ...rest] = points;
  const last = rest.pop();
  if (!first || !last) return "";
  let d = `M${first.x} ${first.y}`;
  rest.forEach((p, i) => {
    const next = rest[i + 1] ?? last;
    d += ` Q${p.x} ${p.y} ${(p.x + next.x) / 2} ${(p.y + next.y) / 2}`;
  });
  return `${d} L${last.x} ${last.y}`;
}

export function autoLayout(graph: GraphData): GraphPlacement {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const edges = graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
  if (ids.size === 0) return { boxes: new Map(), paths: new Map(), width: 0, height: 0 };

  const g = new dagre.graphlib.Graph();
  g.setGraph({ rankdir: "LR", nodesep: 14, ranksep: 48, marginx: 4, marginy: 4 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const node of graph.nodes) g.setNode(node.id, { width: nodeWidth(node.label), height: NODE_H });
  for (const edge of edges) g.setEdge(edge.from, edge.to);
  dagre.layout(g);

  const boxes = new Map<string, Box>(
    graph.nodes.map((node) => {
      const { x, y, width, height } = g.node(node.id);
      return [node.id, { x: x - width / 2, y: y - height / 2, w: width, h: height }];
    })
  );
  const paths = new Map(edges.map((edge) => [edgeKey(edge), smooth(g.edge(edge.from, edge.to).points ?? [])]));
  const { width = 0, height = 0 } = g.graph();
  return { boxes, paths, width, height };
}
