---
title: An enforced schema beats asking for JSON
status: adopted
checked: 2026-11-30
tags: [llm-apis, structured-output]
---

Asking for JSON in the prompt can fail a few times in a hundred; an enforced schema did not fail once.

Claude Haiku 5.5 returned unreadable JSON in 3 of 84 replies under each of two prompt versions, and in
none of 84 with a schema enforced through `output_config.format`. Two shorter, earlier prompts had no
failures either, so a prompt that works today can start failing as it grows.

Measured on a one-shot classifier over 28 short made-up notes, three passes each way, with thinking
off. The schema raised input from about 650 to about 960 tokens a call. Long inputs and other models
are untested.

Use an enforced schema for any one-shot classifier or extractor.
