---
title: Treat an empty model reply as a failure
status: adopted
checked: 2026-11-17
tags: [llm-apis, reasoning-models]
---

A reasoning model can spend its whole token budget thinking and return nothing, which code then reads
as "nothing found".

A classifier read chat messages and called a tool when one was an insult. On both insults it was sent,
the call ended with `finish_reason: length`, 599 of 600 tokens spent on hidden reasoning and no tool
call. The empty result was cached as a real answer. One session with MiniMax M3.1 Flash; other models
and larger budgets are untested.

Check `finish_reason`, count an empty reply as an error, and give a reasoning model room beyond the
answer it has to write.
