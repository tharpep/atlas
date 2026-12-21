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
| 23 UI primitives | `badge`, `button`, `card`, `chart`, `checkbox`, `collapsible`, `color-picker`, `confirm-dialog`, `data-table`, `dialog`, `dropdown-menu`, `field`, `input`, `label`, `select`, `separator`, `sheet`, `slider`, `switch`, `table`, `textarea`, `toast`, `tooltip` |
| Pure libs | `color-lib` (hex and HSL helpers, behind `color-picker`) and `data-table-lib` (stable sort and filter, behind `data-table`) |
| System patterns | `chip`, `empty-state`, `error-boundary`, `facts`, `fold`, `list`, `note`, `page`, `segmented`, `status-pill`, and `tone` for the state colours |
| Hooks | `use-visible-poll`, `use-is-mobile` |
| `theme` | `ThemeProvider` and `ThemeToggle`, stored under the `theme` key |

`gallery/` is a Vite app that demos every item from the item sources, in light and dark. Run it with
`pnpm install && pnpm dev` in that folder. `scripts/fresh-install.sh` adds every item to a fresh
Vite app and builds it, as CI does. `scripts/serve-registry.mjs` builds the registry from these
files and serves it on localhost, so an app can run `ATLAS_REGISTRY=http://127.0.0.1:8765 pnpm kit`
against the files in a pull request.

## service/

A Copier template for a FastAPI and Postgres service. See its README.

## app/

A Copier template for a Vite, React 19 and Tailwind 4 app on the kit: a typed API client, the
frontend gate, a Kit page, and opt-in phone shell, Tauri, widgets, charts and graph. See its README.
