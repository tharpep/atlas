import { Note } from "@/components/system/note";

const MAX_CHARS = 160;

export function fallbackLine(type: string): string {
  const line = `The ${type || "unnamed"} widget is not in the catalog, or its data does not fit.`;
  return line.length > MAX_CHARS ? `${line.slice(0, MAX_CHARS - 1)}…` : line;
}

export function FallbackCard({ type }: { type: string }) {
  return (
    <Note tone="warn" lead="Can't show this.">
      {fallbackLine(type)}
    </Note>
  );
}
