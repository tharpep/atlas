---
title: One fixed tool list shares the prompt cache
status: adopted
checked: 2026-12-04
tags: [llm-apis, prompt-caching]
---

When every conversation sends the same tool list, a new conversation reads the cached prompt on its
very first call.

With 131 tools on Claude Sonnet 5.5, the first conversation wrote 30,819 tokens to the cache. A
different one three seconds later read 30,702 on its first call and wrote 107. Before that, each
conversation picked its own tools and none could share. Three conversations inside 15 seconds; the
first call after the cache expires still pays for the write.

Keep the tool list and its order fixed. Tools sent in full are part of the cached prefix, so any
change to them starts the cache over.
