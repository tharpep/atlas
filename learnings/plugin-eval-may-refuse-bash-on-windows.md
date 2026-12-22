---
title: Plugin evals may refuse Bash on Windows
status: adopted
checked: 2026-12-22
tags: [claude-code, plugins, evals, windows]
---

On one Windows 11 PC, every `claude plugin eval` run that was granted Bash stopped within about a second,
before the agent started.

The error was "a PATH directory could not be examined for keychain credential helpers (EPERM), so the
Bash sandbox cannot exclude them", in 6 of 6 runs on Claude Code 2.1.355. Without Bash, a slash command
with `!` shell lines at the top is refused before it loads, and 4 of 6 runs never saw its instructions.
In a copy of the plugin with those lines replaced by their output, 18 of 18 runs passed. Other machines,
WSL, Linux and macOS are untested, and so is which PATH folder causes it.

To test a command that runs shell when it loads, copy the plugin, replace those lines with sample
output, and run the evals on the copy.
