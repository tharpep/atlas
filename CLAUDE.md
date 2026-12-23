# Atlas

A public repo: a catalog of my tools, references to outside work, starters and learnings. You
work here to add or fix entries.

## Where things go

- `catalog/<id>.yml`: a tool I built. Link its docs; never copy them here.
- `references/<topic>/<id>.yml`: one outside source. The folder is its first topic.
- `learnings/<id>.md`: a finding that would change what someone does in a different project. Its
  name states the finding, because `llms.txt` shows only the name. For a rejected idea the name says
  it failed, such as `x-does-not-help`, and for a finding on weak evidence it says `may`. Frontmatter, then the finding in
  one sentence, what it was measured on, what is untested, and what to do.
- `starters/`: templates. `registry.json` and `starters/registry/` are the shadcn registry; add an item there with its demo in `gallery/src/demos.tsx`. `starters/<name>/` holds a copier starter's README and `template/`; the root `copier.yml` serves them all, `service` first.
- `exempt.yml`: repos `atlas sweep` should not flag for a missing entry, each with a reason.
- `kit-accepted.yml`: differences between the kit and an app that `atlas sweep` should not report,
  each with a reason. Prefer matching the two files.
- `schemas/`: each kind's shape. Change one only with the entries it affects.
- No inbox: raw notes and unreviewed links go elsewhere.
- `llms.txt`: one `id: summary` line per active entry, or just the id for a learning, except `bookmark` and `skip` references, grouped under `catalog`, `learnings` or a reference topic. Paths: `catalog/<id>.yml`, `learnings/<id>.md`, and `references/<topic>/<id>.yml` under any other heading. Under 8192 bytes; keep summaries to one short sentence.

## Before committing

Run `python -m atlas.cli index`, then `python -m atlas.cli check`, then `ruff check .` and
`python -m pytest -q`, all from the root you are editing: the bare `atlas` command writes to the
checkout it was installed from. Never hand-edit
`index.json` or `llms.txt`; regenerate and commit them.

## Public repo

No private repo names, LAN addresses, hostnames, tailnet names, container ids, personal paths,
credentials or employer detail, in entries, branch names, commits or PR text. Generalise the lesson or leave the entry out. Nothing measured
on, or written about, work done for an employer belongs here, however generalised.
Commits: Conventional Commits (feat, fix, docs, chore), imperative, no trailers.
