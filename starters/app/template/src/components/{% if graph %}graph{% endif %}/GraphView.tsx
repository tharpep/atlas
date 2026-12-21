import { useId, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";
import { autoLayout } from "./autoLayout";
import type { GraphData } from "./types";

interface GraphViewProps {
  graph: GraphData;
  label: string;
  selected?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}

export function GraphView({ graph, label, selected, onSelect, className }: GraphViewProps) {
  const arrow = useId();
  const { boxes, paths, width, height } = autoLayout(graph);
  return (
    <div className={cn("overflow-x-auto", className)}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={label}>
        <defs>
          <marker id={arrow} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M2 1L8 5L2 9" fill="none" className="stroke-ink-2" strokeWidth="1.5" strokeLinecap="round" />
          </marker>
        </defs>
        {[...paths].map(([key, d]) => (
          <path key={key} d={d} fill="none" className="stroke-ink-2" strokeWidth="1" markerEnd={`url(#${arrow})`} />
        ))}
        {graph.nodes.map((node) => {
          const box = boxes.get(node.id);
          if (!box) return null;
          const active = selected === node.id;
          return (
            <g
              key={node.id}
              aria-label={node.label}
              {...(onSelect && {
                role: "button",
                tabIndex: 0,
                "aria-pressed": active,
                onClick: () => onSelect(node.id),
                onKeyDown: (e: KeyboardEvent<SVGGElement>) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelect(node.id);
                  }
                },
              })}
              className={cn("outline-none focus-visible:[&>rect]:stroke-primary", onSelect && "cursor-pointer")}
            >
              <rect
                x={box.x}
                y={box.y}
                width={box.w}
                height={box.h}
                rx={8}
                className={cn("fill-surface stroke-line", active && "stroke-primary")}
                strokeWidth={active ? 1.5 : 1}
              />
              <text
                x={box.x + box.w / 2}
                y={box.y + box.h / 2}
                textAnchor="middle"
                dominantBaseline="central"
                className="fill-ink text-meta"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
