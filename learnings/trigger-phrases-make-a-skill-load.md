---
title: Naming the trigger phrases makes a skill load
status: adopted
checked: 2026-12-18
tags: [agents, skills, evals]
---

Skills loaded when they should, and stayed out when they should not, in 60 of 60 eval runs once each
`when_to_use` named the situations and phrases that should trigger it.

Run with `claude plugin eval` on Claude Code 2.1.336, 20 cases with three runs each, and no extra
line in the instruction file. A long live session with many other plugins loaded is untested.

Put what the skill does in `description` and the words a user would say in `when_to_use`. Write
cases for when it should stay out as well.
