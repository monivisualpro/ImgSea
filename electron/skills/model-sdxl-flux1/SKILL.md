---
name: SDXL and FLUX.1 schnell prompting
description: General prompting habits for Stable Diffusion XL and FLUX.1 schnell.
kind: model
families: [sdxl, flux1]
models: [sdxl-base, flux1-schnell]
sources:
verified: community practice, NOT read from a vendor page
---

I did not read a vendor page for these two. This is common community practice, so treat it as a starting point.

- SDXL: short descriptive phrases and comma-separated style words work; a short negative prompt (blurry, extra fingers, watermark) helps. Text inside pictures is unreliable.
- FLUX.1 schnell: a fast few-step model; natural sentences work best, and it does not use a negative prompt. Short text in quotes sometimes works; check the result.
- If a result is wrong, change one thing at a time (subject, light or style) and try again.
