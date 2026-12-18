---
name: Qwen-Image Edit prompting
description: How to write edit instructions for Qwen-Image Edit 2511.
kind: model
families: [qwen-image-edit]
models: [qwen-image-edit-2511]
sources:
  - https://huggingface.co/Qwen/Qwen-Image-Edit-2511
verified: official card read 2026-12-08; writing tips are community practice
---

Source: the vendor's model card says very little about wording (its examples are "Turn this cat into a dog" and a left/right placement sentence). The tips below are common practice, not vendor guidance.

- Say ONE clear change per instruction, in the imperative: "Replace the red car with a blue bicycle."
- Say what must stay the same: "Keep the face, clothes and background unchanged."
- With several reference pictures, say which does what: "Put the person from image 1 next to the person from image 2."
- The card highlights better character consistency and several input pictures.
- Example settings on the card: 40 steps, true_cfg_scale 4.0, a blank negative prompt.
