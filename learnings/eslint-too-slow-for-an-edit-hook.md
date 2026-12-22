---
title: ESLint is too slow for an edit hook
status: adopted
checked: 2026-11-26
tags: [eslint, hooks]
---

Linting one file with a cold ESLint took 5 to 8 s, nearly all of it start-up, which is too slow to run
after every edit.

Three runs with ESLint 10.15 and Node 22 on a Windows laptop, in a cloud-synced folder, with the
Tailwind plugin loaded. All 374 files took about 45 s. Linux, a daemon and ESLint's cache are untested.

In an edit hook, check the added lines with a small script that reads the same patterns as the
ESLint rule, and leave ESLint to the commit or CI.
