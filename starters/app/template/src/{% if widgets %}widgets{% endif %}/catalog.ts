import type { ReactNode } from "react";

export interface WidgetDef<P> {
  type: string;
  accepts: (data: unknown) => data is P;
  render: (props: P) => ReactNode;
}

export function defineWidget<P>(def: WidgetDef<P>): WidgetDef<P> {
  return def;
}

export function createCatalog(defs: WidgetDef<any>[]) {
  const byType = new Map<string, WidgetDef<unknown>>();
  for (const def of defs) {
    if (byType.has(def.type)) throw new Error(`Duplicate widget type: ${def.type}`);
    byType.set(def.type, def);
  }
  return {
    types: [...byType.keys()],
    resolve(type: string, data: unknown): ReactNode | null {
      const def = byType.get(type);
      if (!def || !def.accepts(data)) return null;
      return def.render(data);
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;
