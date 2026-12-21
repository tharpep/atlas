# App starter

A Copier template for a web app: Vite, React 19, TypeScript and Tailwind 4 on the Pryce UI kit.
Copier owns the scaffold and shadcn owns the kit. Kit files are not template files, so `copier update` leaves them alone, except `src/index.css`: the kit rewrites it and an update merges template edits into your copy. After an update that turns a piece on, run `pnpm install`, then `pnpm kit <item>` for the item it adds. Only `charts` adds one (`chart`).

```sh
pip install "copier>=9,<10"
copier copy gh:tharpep/atlas ./my-app   # pick "app"
cd my-app
pnpm install
pnpm kit
pnpm dev
```

Always copy from `gh:tharpep/atlas`, never from a local checkout. `.copier-answers.yml` records
the template's source as `_src_path`, and a local path would be published with the project.

Pass `--defaults` to take every default, or `-d name=value` to set an answer (`-d starter=app`
skips the first question). Copier reads `copier.yml` only at the template root, so the questions
live in the repository root's `copier.yml`, and `_subdirectory` points at
`starters/<starter>/template`.

## The core

- Vite, React 19, TypeScript, Tailwind 4 and vitest on happy-dom.
- `src/api/client.ts`: `createClient({ baseUrl, getKey?, headers? })` returns typed `get`, `post`,
  `put`, `patch` and `del`. Non-2xx throws `ApiError` with the status and body. `src/api/index.ts`
  exports the app's client, on `VITE_API_URL` and else `api_base_url`.
- An app shell on the kit's `page` pattern, a `Home` page that polls the API with `useVisiblePoll`,
  and a `Kit` page that shows the installed kit items in light and dark.
- The frontend gate: `eslint.config.js` and `frontend-gate.json` reject off-scale type sizes,
  `text-muted` for text and raw form elements. `src/components/ui`, `system` and `theme` come from the kit and are not linted; hooks and `src/lib/utils.ts` are.
- `components.json` and `pnpm kit`, which runs `shadcn add` for the kit items the app uses.

## The kit

`pnpm kit` adds `pryce-base`, `utils`, `tone`, `badge`, `button`, `card`, `input`, `switch`, `empty-state`,
`error-boundary`, `facts`, `list`, `note`, `page`, `status-pill`, `theme`, `use-is-mobile` and
`use-visible-poll`, plus `chart` when `charts` is on. It reads `tharpep/atlas`. Set
`ATLAS_REGISTRY` to a URL to read the items from there; CI serves the pull request's own registry
files with `starters/registry/scripts/serve-registry.mjs`. Items are pinned to the template commit
(`#<sha>`, from `_copier_conf.vcs_ref_hash`), and only the listed items are pinned: their
`registryDependencies` resolve against `main`. A copy from a local or dirty template has a commit
GitHub does not know, so `pnpm kit` fails with a hint; set `ATLAS_REF=main` or `ATLAS_REGISTRY`.
`kit.mjs` runs the `bin` that shadcn's `package.json` names. `pnpm kit <item>` adds just those items, pinned the same way, and no arguments adds them all. A re-run skips kit files that match the registry. If one differs, shadcn stops at its overwrite prompt, though it may already have changed `package.json` and `src/index.css`. Whenever shadcn reports a file that already exists, `pnpm kit` exits 1 and names any expected files that are missing; restore the file, or set `ATLAS_KIT_OVERWRITE=1` to overwrite every file in that run. Options such as `--overwrite` are rejected. Commit the kit files; the generated CI does not run `pnpm kit`.

## Questions

| Answer | Default | Used for |
|---|---|---|
| `project_name` | `example-app` | Package name, title, manifest and the Tauri identifier. |
| `api_base_url` | `http://localhost:8000` | The API client's base URL when `VITE_API_URL` is unset. |
| `pwa` | no | A phone shell (bottom bar on `phone:`, side rail on `desk:`), `manifest.webmanifest`, an icon, theme-color meta and safe-area insets. No service worker. |
| `tauri` | no | `src-tauri/` (Tauri v2, `csp: null`), `@tauri-apps/api`, `@tauri-apps/cli` and `isTauri()`. It needs Rust. |
| `widgets` | no | `defineWidget`, `createCatalog`, `WidgetRenderer`, a fallback card and one example widget. |
| `charts` | no | `recharts` and `TrendChart`, on the kit's tokens, with an example on the Kit page. |
| `graph` | no | `@dagrejs/dagre`, `autoLayout` (left to right) and `GraphView`, an SVG view. |

## Tauri

The icons in `src-tauri/icons` are placeholders so the project builds. Run
`pnpm tauri icon public/icon.svg` to replace them. The bundle identifier is
`com.example.<project_name>`; change it in `tauri.conf.json` before you ship. The same file sets
`csp: null`, so the webview has no content security policy until you add one.

## Template sources

Sources sit in `template/`. Variables use `[[ name ]]` and blocks use `{% if %}`. Files and
folders for a piece carry the condition in their name, such as `{% if graph %}graph{% endif %}`,
and Copier skips a path whose name renders empty. Tests sit next to their sources.
