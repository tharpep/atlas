---
title: Give a research job a search limit
status: adopted
checked: 2026-12-08
tags: [agents, research, prompts]
---

An agent told to check facts on the web spent all 20 of its allowed tool calls searching and ended
with no answer.

The same question with the known facts included and "use at most 4 web searches, then answer" made
three searches and returned a full verdict in about 90 s. One run each with Gemini 4 Hydrogen at its
highest effort; other models are untested.

State the search limit in the prompt, below the hard cap, and hand over the facts you already have.
