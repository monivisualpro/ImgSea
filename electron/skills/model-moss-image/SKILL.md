---
name: MOSS-Image prompting
description: Prompting notes for MOSS-Image SFT, including layout prompts.
kind: model
families: [moss-image]
models: [moss-image-sft]
sources:
  - https://huggingface.co/OpenMOSS-Team/MOSS-Image-SFT
verified: official, read 2026-12-08
---

Source: the vendor's model card (my summary).

- Accepts natural-language prompts, tag lists and JSON layout prompts. The card's example is an English prompt that asks for handwritten Chinese text on a note.
- Layout JSON can state the text to draw and where. Keep it for posters with several text blocks; plain sentences are fine for simple pictures.
- Card defaults: guidance 3, 50 steps, 1024x1024; sizes must be multiples of 16. Negative prompt is empty by default (optional).
- Prompts should be detailed captions: subject, setting, light, style, and any text in quotes with its position (top, centre, bottom).
