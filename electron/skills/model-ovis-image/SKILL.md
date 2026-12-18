---
name: Ovis-Image prompting
description: Prompting notes for Ovis-Image 7B (text-focused model).
kind: model
families: [ovis-image]
models: [ovis-image-7b]
sources:
  - https://huggingface.co/AIDC-AI/Ovis-Image-7B
verified: official, read 2026-12-08
---

Source: the vendor's model card (my summary).

- The model is built for rendering text. The card's example puts the text inside double quotes after the word text, for example: text "OVIS-IMAGE".
- The example prompt is one long descriptive sentence: medium, colours, materials, lighting, ending with quality words such as "4k detail".
- Card example settings: guidance 5.0, 50 steps, size 1024. Its negative prompt is empty; do not add a long negative list.
- The card gives no other text tips. Keep printed text short and ask for one text block per area.
