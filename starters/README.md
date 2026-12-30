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
| Pure libs | `color-lib` (hex and HSL helpers, behind `color-picker`) and `data-table-lib` (stable sort and filter, behind `data-table`), `json-schema-lib` (one schema that gives a TypeScript type and checks a value) and `widget-data-lib` (the data contract behind `widgets`) |
| `widgets` | `Widget` draws key figures, a line, bars, a list or a table from one of four kinds of data. See below. |
| System patterns | `chip`, `empty-state`, `error-boundary`, `facts`, `fold`, `list`, `note`, `page`, `segmented`, `status-pill`, and `tone` for the state colours |
| Hooks | `use-visible-poll`, `use-is-mobile` |
| `theme` | `ThemeProvider` and `ThemeToggle`, stored under the `theme` key |

`gallery/` is a Vite app that demos every item from the item sources, in light and dark. Run it with
`pnpm install && pnpm dev` in that folder. `scripts/fresh-install.sh` adds every item to a fresh
Vite app and builds it, as CI does. `scripts/serve-registry.mjs` builds the registry from these
files and serves it on localhost, so an app can run `ATLAS_REGISTRY=http://127.0.0.1:8765 pnpm kit`
against the files in a pull request.

### Widgets

`<Widget label="Sales by day" data={data} />` draws whatever an API returned. `data.kind` picks the
drawing, and `as="table"` shows any kind as a table.

| `kind` | Drawn as | Must have |
|---|---|---|
| `stats` | Key figures | `stats`, each with a `label` and `value` |
| `series` | A line | `points`, oldest first, each with a `label` and `value` |
| `categories` | Bars | `items`, each with a `label` and `value` |
| `records` | A list | `columns`, and `rows` with a `title` and one cell for each column |

- Send amounts as numbers with a `unit`. The widgets write "$18,420" and "42 GB", and a table never
  shortens 1,234,567 to 1.2M. Send years and order numbers as text.
- Send a figure's `before` and name its `period`. The widget works out "Up 9% from Nov 1–28".
- Give a record a `description` and a `value` for the list. A list shows the cells when it has neither.
- `readWidgetData` takes `null` as a missing optional field, though a plain JSON Schema tool will not.
  As a `value` it means nobody knows the figure. As a `before` it says "No figure for Nov 1–28", so
  leave `before` out when there is nothing to compare.
- Send `empty` to choose the words for no data.
- Data that does not fit shows a message on screen. The console names the first broken field.
- `WIDGET_DATA` in `src/lib/widget-data.ts` holds the four JSON Schemas, with the optional fields.
  `readWidgetData` checks them, plus what a schema cannot say, such as one cell for each column.
- The caller draws the heading, the border, and the loading and failed-request states.

The app starter's `widgets` answer is separate. It is a small catalog for widgets an app writes itself.

## service/

A Copier template for a FastAPI and Postgres service. See its README.

## app/

A Copier template for a Vite, React 19 and Tailwind 4 app on the kit: a typed API client, the
frontend gate, a Kit page, and opt-in phone shell, Tauri, widgets, charts and graph. See its README.
