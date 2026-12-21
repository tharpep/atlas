export interface GraphNode {
  id: string;
  label: string;
}

export interface GraphEdge {
  from: string;
  to: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GraphPlacement {
  boxes: Map<string, Box>;
  paths: Map<string, string>;
  width: number;
  height: number;
}
