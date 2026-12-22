---
title: Give a research job a search limit
status: adopted
checked: 2026-12-08
tags: [agents, research, prompts]
---

A research agent that spent all 20 of its tool calls searching and never answered did answer once it
was told to use at most four searches and given the known facts.

The first prompt invited it to check facts on the web. The second added the limit and the facts
together, so which one helped more is unknown. It made three searches and returned a full verdict in
about 90 s. One run each with Gemini 4 Hydrogen at its highest effort; other models are untested.

State the search limit in the prompt, below the hard cap, and hand over the facts you already have.
