# Atlas

A public repo: a catalog of my tools, references to outside work, starters and learnings. You
work here to add or fix entries.

## Where things go

- `catalog/<id>.yml`: a tool I built. Link its docs; never copy them here.
- `references/<topic>/<id>.yml`: one outside source. The folder is its first topic.
- `learnings/<id>.md`: a finding that generalises beyond one project. Frontmatter, then prose.
- `starters/`: templates. `registry.json` and `starters/registry/` are the shadcn registry; add an item there with its demo in `gallery/src/demos.tsx`. `starters/<name>/` holds a copier starter's README and `template/`; the root `copier.yml` serves them all, `service` first.
- `exempt.yml`: repos `atlas sweep` should not flag for a missing entry, each with a reason.
- `schemas/`: each kind's shape. Change one only with the entries it affects.
- No inbox: raw notes and unreviewed links go elsewhere.
- `llms.txt`: one `id: summary` line per active entry except `bookmark` and `skip` references, grouped under `catalog`, `learnings` or a reference topic. Paths: `catalog/<id>.yml`, `learnings/<id>.md`, and `references/<topic>/<id>.yml` under any other heading. Under 8192 bytes; keep summaries to one short sentence.

## Before committing

Run `atlas index`, then `atlas check`, then `ruff check .` and `pytest -q`. Never hand-edit
`index.json` or `llms.txt`; regenerate and commit them.

## Public repo

No private repo names, LAN addresses, hostnames, tailnet names, container ids, personal paths,
credentials or employer detail. Generalise the lesson or leave the entry out. Nothing measured
on, or written about, work done for an employer belongs here, however generalised.
Commits: Conventional Commits (feat, fix, docs, chore), imperative, no trailers.
