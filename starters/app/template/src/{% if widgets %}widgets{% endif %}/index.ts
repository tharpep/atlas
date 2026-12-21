import { createCatalog } from "./catalog";
import { statWidget } from "./stat";

export const catalog = createCatalog([statWidget]);

export { createCatalog, defineWidget } from "./catalog";
export type { Catalog, WidgetDef } from "./catalog";
export { FallbackCard } from "./FallbackCard";
export { WidgetRenderer } from "./WidgetRenderer";
