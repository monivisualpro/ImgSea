---
name: Negative-prompt helper
description: Suggests a short negative prompt, only for models that use one.
kind: general
---

Check the selected image model first. Turbo/few-step models and FLUX-style models usually ignore or do not need a negative prompt: say so and put the wish into the positive prompt instead. For models that use one, give at most 8 short terms about problems seen in the result (for example blurry, extra fingers, watermark), never a huge copy-pasted list.
