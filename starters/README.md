# starters/

Templates I copy to start a new project.

## registry/

The Pryce UI kit as a [shadcn GitHub registry](https://ui.shadcn.com/docs/registry/github). The root
`registry.json` includes `starters/registry/registry.json`, which declares each item. Sources sit
under `starters/registry/src/` in the layout they land in.

| Items | What they carry |
|---|---|
| `pryce-base` | OKLCH tokens in light and dark, the five UI type sizes, fonts, `phone` and `desk` variants, z-index scale, `--tap-min`, reduced motion |
| `utils` | `cn` with the type scale taught to tailwind-merge |
| 18 UI primitives | `badge`, `button`, `card`, `chart`, `checkbox`, `collapsible`, `dialog`, `dropdown-menu`, `field`, `input`, `label`, `select`, `separator`, `sheet`, `switch`, `table`, `textarea`, `tooltip` |
| System patterns | `chip`, `empty-state`, `facts`, `fold`, `list`, `note`, `page`, `segmented`, `status-pill`, and `tone` for the state colours |
| Hooks | `use-visible-poll`, `use-is-mobile` |
| `theme` | `ThemeProvider` and `ThemeToggle`, stored under the `theme` key |

`gallery/` is a Vite app that demos every item from the item sources, in light and dark. Run it with
`pnpm install && pnpm dev` in that folder. `scripts/fresh-install.sh` adds every item to a fresh
Vite app and builds it, as CI does.

`muted` is the muted text colour here (`text-muted`), which is the console's meaning. Use
`bg-raised` or `bg-surface` for a quiet background.
