# Atlas

One repo that maps everything I look up to build the next thing: my own tools, other people's
work, starting points and what I learned. Agents read a small generated index before they build.

## The four parts

| Part | Folder | The rule |
|---|---|---|
| Catalog | `catalog/` | One entry per tool I built. It links to the docs, which stay in the tool's own repo. |
| References | `references/<topic>/` | One entry per outside source, with what to take from it. The folder is the entry's first topic. |
| Starters | `starters/` | Templates I copy to begin a project, then update with copier or shadcn: the Pryce UI kit as a shadcn registry, `service`, a FastAPI and Postgres homelab service, and `app`, a Vite and React web app on the kit. |
| Learnings | `learnings/` | Findings that hold beyond one project, one Markdown file each, with `status: trying`, `adopted` or `rejected`. |

Entry shapes live in `schemas/`.

## Starters

The Pryce UI kit is a shadcn registry. In an app that has run `shadcn init`, add any item:

```sh
npx shadcn@latest add tharpep/atlas/pryce-base
npx shadcn@latest add tharpep/atlas/button tharpep/atlas/list
```

Every item pulls in `pryce-base`, so none needs adding first. Adding an item re-applies
`pryce-base`'s token values in `:root` and `.dark`, which resets any edit to those tokens. Keep your
own values in a separate `:root` rule after them; a re-add leaves that rule alone. `#<sha>` on an
item pins only that item, since its dependencies are unpinned and resolve to the default branch.
`starters/README.md` lists the items.

## Rules

- **No inbox.** Raw capture goes elsewhere. An entry lands here once it is worth finding again.
- **Entries are data.** `index.json` and `llms.txt` are generated from them and never edited by
  hand. `index.json` lists `kind`, `id`, `title`, `summary`, `path` and `tags` for each active
  entry, one entry per line. `tags` is a reference's `topics` and any other entry's `tags`.
  `llms.txt` lists `id: summary`, without the summary's final period, under a `catalog` or topic
  heading, and under `learnings` the id alone, which states the finding. `llms.txt` leaves out
  references marked `bookmark` or `skip`, which `index.json` still lists, and its header says so.
  The summary is the catalog entry's `summary`, or the first sentence of a reference's `take` or of a
  learning's first paragraph. A topic heading's entries are at `references/<topic>/<id>.yml`. The
  file stays under 8192 bytes, so it shortens summaries only when the entries no longer fit.
- **A learning earns its place by generalising.** A note about one project stays in that project.
- **Only my own stack.** Entries come from what I build and use on my own time. Nothing measured
  on, or written about, an employer's code, accounts or tools.
- **A rejected idea stays**, with its reason, so it is not re-derived later.

## Commands

```sh
pip install -e ".[dev]"
atlas index   # write index.json and llms.txt from the entries
atlas check   # validate entries, ids, dates and that the index is current
```

`atlas check` exits 1 with one line per problem. CI runs `ruff check`, `pytest -q` and
`atlas check` on pull requests and on pushes to `main`.

## Sweep

`atlas sweep` keeps the catalog current without hand tending. It reports:

- **stale**: entries whose `checked` date is over 180 days old, except retired ones;
- **dead-link**: every catalog `repo` and reference `url`, except retired entries and superseded
  references. A link is dead when it fails to connect or answers 404, 410 or a 5xx, and only after
  a second attempt two seconds later. Bot blocks (401, 403, 429, Cloudflare 520-527, 999) pass;
- **no-entry**: public, unarchived, non-fork repos pushed in the last 60 days with no catalog
  entry, minus the repos listed in `exempt.yml` (`- {repo: name, reason: why}`);
- **behind-starter**: projects whose `.copier-answers.yml` points at Atlas and lag behind changes
  to their starter or `copier.yml`, or whose `_commit` Atlas cannot resolve;
- **kit-drift**: a kit component whose twin in an app differs. The apps are the `used_by` list in
  `catalog/pryce-registry.yml`. Whole-line comments, blank lines, indentation and file-name style
  don't count, and neither does a component the app lacks. `kit-accepted.yml` lists differences to
  keep, each with a reason and the id of the exact diff, so a later change to it is reported again.

```sh
atlas sweep [--offline] [--today YYYY-MM-DD]
```

`--offline` runs only the stale check. The online checks call the GitHub API; set `GITHUB_TOKEN` to
lift the anonymous rate limit. `kit-drift` downloads each app's source without the token. The sweep
sees only public repos, and only the newest 100 of them (it warns on stderr at the cap), so private
repos and their adopters never show up. The report is Markdown on stdout, and the command exits 1
when there are findings. It exits 2 when GitHub or the network fails, an app in `used_by` cannot be
downloaded or shares no file with the kit, or `exempt.yml` or `kit-accepted.yml` is malformed,
after printing what it found so far; a repo whose answers file cannot be read is skipped with a
note on stderr. The `Sweep` workflow runs it every Monday at 13:00 UTC and on demand, writes the
report and notes to the run's summary, and goes red when there is anything to look at.

## Service starter

`starters/service/` is a Copier template for a new FastAPI and Postgres homelab service. It
generates the app factory, settings, asyncpg pool, migration runner, API-key auth, `/health`, CI,
tests and the deploy workflow with rollback, and four opt-in pieces. Its README lists every
question.

```sh
copier copy gh:tharpep/atlas ./my-service   # pick "service"
cd my-service && copier update              # later, to take template changes
```

## App starter

`starters/app/` is a Copier template for a new web app: Vite, React 19, TypeScript and Tailwind 4,
with the kit, a typed API client, the frontend gate and a Kit page. Five opt-in pieces: a phone
shell, Tauri, a widget catalog, charts and a graph. The kit lands through `pnpm kit` after the
copy, so `copier update` never touches it. Its README lists every question.

```sh
copier copy gh:tharpep/atlas ./my-app   # pick "app"
cd my-app && pnpm install && pnpm kit && pnpm dev
```
