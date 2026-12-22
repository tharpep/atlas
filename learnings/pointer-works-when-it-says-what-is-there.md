---
title: A pointer works better when it says what the source holds
status: adopted
checked: 2026-12-22
tags: [agents, instructions, evals]
---

Agents used a component kit far more often once their instructions listed what it holds, not only
where it is.

Fresh Claude Code sessions were asked for a confirm dialog and a toast. The kit was used in 0 of 1
runs with no pointer, 3 of 6 when the pointer only named the kit, and 3 of 3 when it listed the
pieces. The numbers are small, and it was one task in one app.

Trial sessions like these need a clean copy of the repo. An uncommitted edit shows up in `git diff`
and tells the agent what is being tested.
