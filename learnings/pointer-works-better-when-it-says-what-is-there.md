---
title: A pointer works better when it says what the source holds
status: adopted
checked: 2026-12-22
tags: [agents, instructions, evals]
---

Agents used a component kit in 3 of 3 runs when their instructions listed its pieces, against 3 of 6
when the instructions only named the kit.

Fresh Claude Code sessions were asked for a confirm dialog and a toast in one app. With no pointer at
all, the one run built its own. The counts are small, so read this as a likely direction.

When an instruction points at a library or a document, list the main things found there. Run trials
like these in a clean copy of the repo: an uncommitted edit shows up in `git diff` and tells the agent
what is being tested.
