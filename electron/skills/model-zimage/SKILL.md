---
name: Z-Image (Turbo and Base) prompting
description: Prompting notes for Z-Image Turbo and Z-Image Base.
kind: model
families: [zimage]
models: [zimage-turbo, zimage-base]
sources:
  - https://huggingface.co/Tongyi-MAI/Z-Image-Turbo
verified: official (Turbo card), read 2026-12-08; Base notes not verified
---

Source: the vendor's model card for Z-Image-Turbo (my summary).

- Turbo is strong at readable English and Chinese text inside pictures. Put the exact words in double quotes.
- Turbo is a few-step model: its card uses guidance 0.0 and about 8-9 steps at 1024x1024. A negative prompt is not stated for Turbo, so do not rely on one; describe what you want instead of what you do not want.
- Write clear descriptive English sentences: subject, setting, light, style, then the text to print.
- Z-Image Base is described by the vendor as handling negative prompts and more steps, but I did not read its own page: treat Base advice (more steps, a short negative prompt, normal guidance) as unverified and let the user's settings decide.
- Hindi and Urdu text: the card only names English and Chinese text. Warn the user that Hindi/Urdu letters may come out wrong and suggest adding that text later with the Thumbnail Designer's text layer.
