import registry from "../../registry.json";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { demos } from "./demos";

interface Item {
  name: string;
  type: string;
  description: string;
}

const items: Item[] = registry.items;

export const undemonstrated = items.filter((item) => !(item.name in demos)).map((item) => item.name);

export function Gallery() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6 md:px-8">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="font-display text-heading text-ink">Pryce registry</h1>
          <p className="text-meta text-ink-2">
            {items.length} items. Add one with <span className="font-mono">npx shadcn@latest add tharpep/atlas/&lt;item&gt;</span>.
          </p>
        </div>
        <div className="ml-auto">
          <ThemeToggle orientation="horizontal" />
        </div>
      </header>
      {undemonstrated.length > 0 && (
        <p role="alert" className="rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-meta text-ink">
          No demo for: <span className="font-mono">{undemonstrated.join(", ")}</span>. Add one in src/demos.tsx.
        </p>
      )}
      {items
        .filter((item) => item.name in demos)
        .map((item) => (
          <section key={item.name} id={item.name} className="flex flex-col gap-1.5">
            <h2 className="flex flex-wrap items-baseline gap-x-2 px-0.5">
              <span className="font-mono text-meta text-ink">{item.name}</span>
              <span className="font-mono text-caption text-muted-foreground">{item.type}</span>
            </h2>
            <p className="px-0.5 text-meta text-ink-2">{item.description}</p>
            <div className="rounded-lg border border-line bg-surface p-4">{demos[item.name]()}</div>
          </section>
        ))}
    </div>
  );
}
