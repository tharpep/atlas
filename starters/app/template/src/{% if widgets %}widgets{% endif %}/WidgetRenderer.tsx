import { FallbackCard } from "./FallbackCard";
import type { Catalog } from "./catalog";

export function WidgetRenderer({ catalog, type, data }: { catalog: Catalog; type: string; data: unknown }) {
  const node = catalog.resolve(type, data);
  return node === null ? <FallbackCard type={type} /> : <>{node}</>;
}
