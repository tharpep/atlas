---
title: Remotion's web export silently drops some CSS
status: adopted
checked: 2026-11-30
tags: [remotion, css, export]
---

Remotion's in-browser export drops some CSS without an error, so a preview can look right and the
exported image wrong.

| Survives | Dropped silently | Stops the export |
|---|---|---|
| `filter`, `mix-blend-mode`, linear and centred radial gradients | Conic and off-centre radial gradients | An SVG data URL as `mask-image` |
| `clip-path` shapes, PNG data URL masks, `text-shadow`, canvas | Repeated `background-image` data URLs, `backdrop-filter`, `background-blend-mode` | A URL mask without `mask-size: 100% 100%`, `mask-position: 0% 0%` and `no-repeat` |
| Linear `mask-image` fades, inline SVG | Radial `mask-image`, `inset(... round ...)`, `box-decoration-break: clone` | |

Check the exported image, not the preview, whenever a style is not in the first column.

Tested with `@remotion/web-renderer` 4.0.541, stills only, in headless Chromium on Windows, one run.
Video and a real Safari are untested. The renderer applies `filter` through canvas `ctx.filter`,
which WebKit does not support, so bake photo filters into the pixels for Safari.
