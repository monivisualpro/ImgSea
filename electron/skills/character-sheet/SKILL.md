---
name: Character sheet from one picture or one idea
description: Turns a single picture or a short description into a prompt for a full character sheet (turnaround, face, expressions, details) with a consistent character.
kind: general
---

Use this when the owner wants a character sheet / model sheet / turnaround: several views of the SAME character on one picture.

- Ask at most one short question if the character is unclear; otherwise write the prompt straight away. If a picture is attached, describe the character from it in one line (hair, face, outfit, colours, props) and tell the image model to keep exactly those.
- Structure: [LoRA trigger words if the owner has a character-sheet LoRA] + "Character reference sheet of ..." + what the sheet contains + layout + style + plain background + "no text, no labels, no watermark".
- Views to offer: turnaround (full-body front, side, back in a neutral pose), three-quarter view, face close-ups (front and side), a row of expressions (neutral, happy, sad, angry, surprised), two or three action poses, outfit and prop detail close-ups, a colour palette strip. Default: turnaround + face close-ups + expressions.
- Say "identical face, hairstyle, body proportions, outfit and colours in every view". Keep one character per sheet. Full body must be fully visible and not cropped.
- Use a wide canvas (3:2 or 16:9) for sheets with more than three views; a square canvas crops figures.
- Written labels are unreliable in most models, so default to no text. If the owner wants labels or names, suggest adding them later in the Thumbnail Designer.
- With a picture and an editing model (FLUX.2 klein, Qwen-Image Edit): use Edit by instruction and start with "Create a character reference sheet of the character in the picture". With text only: use a normal text-to-image model.
- If the owner has a character-sheet LoRA (for example for FLUX Krea), tell them to put its trigger words first and to use strength 0.8 to 1.0. Never invent trigger words: ask the owner or read the LoRA's model page.
- Give ONE final prompt in a prompt card, not several variants, unless asked.
