---
title: shadcn add --yes still prompts before overwriting
status: adopted
checked: 2026-12-21
tags: [shadcn, cli]
---

`shadcn add --yes` still stops at an overwrite prompt when a file exists and differs, and with stdin
closed it exits 0 without writing that component.

It may already have changed `package.json` and the CSS file by then. Seen with shadcn 4 while
scripting a kit's install into an app that held changed copies of its files. `--overwrite` skips the
prompt and replaces every file.

A script that wraps the command should compare the files afterwards and not trust the exit code.
