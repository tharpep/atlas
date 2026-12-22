---
title: shadcn add --yes still prompts before overwriting
status: adopted
checked: 2026-12-21
tags: [shadcn, cli]
---

`shadcn add --yes` still stops at a per-file overwrite prompt when a file already exists. With stdin
closed it exits 0 having written nothing.

Seen while scripting a kit's install into an app that already held changed copies of its files. Adding
`--overwrite` skips the prompt and replaces every file. Other shadcn versions are untested.

A script that wraps the command should compare the files afterwards and not trust the exit code.
