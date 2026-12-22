---
title: Trigger phrases are enough to load a skill
status: adopted
checked: 2026-12-18
tags: [agents, skills, evals]
---

A skill whose `when_to_use` lists the situations and phrases that call for it loaded at the right
moment in every eval run, with no extra line in the instruction file.

Four skills, 20 cases, three runs each: 60 of 60 runs did the right thing, staying out included. Run
with `claude plugin eval` on Claude Code 2.1.336. There was no run without the phrases to compare
with, and a long live session with many other plugins loaded is untested.

Put what the skill does in `description` and the words a user would say in `when_to_use`. Write cases
for when it should stay out as well. Add an instruction-file line only when a case fails without it.
