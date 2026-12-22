---
title: An enforced schema beats asking for JSON
status: adopted
checked: 2026-11-30
tags: [llm-apis, structured-output]
---

Claude Haiku 5.5 returned unreadable JSON in 6 of 168 replies under two of the four prompts that asked
for it, and in 0 of 84 once a JSON schema was enforced.

The task was a one-shot classifier over 28 short made-up notes, three passes per prompt version, with
thinking off. The schema run used the later prompt, with the schema set in `output_config.format`.
The other two prompts, earlier and shorter, had no failures, so asking can work; it is not dependable. The
schema raised input from about 650 to about 960 tokens a call. Long inputs and other models are
untested.

Use an enforced schema for a short classifier or extractor whose reply is read by code.
