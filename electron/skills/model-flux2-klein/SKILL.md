---
name: FLUX.2 klein prompting
description: How to write prompts for FLUX.2 klein 4B and its Base variant.
kind: model
families: [flux2]
models: [flux2-klein-4b, flux2-klein-base-4b]
sources:
  - https://docs.bfl.ai/guides/prompting_guide_flux2_klein
verified: official, read 2026-12-08
---

Source: the vendor's own prompting guide (my summary, not a copy).

- Write flowing prose, not keyword lists. Order: subject, setting, details, lighting, atmosphere.
- The model gives more weight to what comes first: lead with the main subject and the key action.
- Length: 10-30 words for a quick idea, 30-80 for most work, 80-300 for complex editorial or product shots. No filler.
- Lighting matters most: say the source, soft or harsh, direction, warm or cool, and how it touches surfaces.
- End with explicit "Style: ..." and "Mood: ..." notes for consistency between images.
- Editing with reference pictures: describe the CHANGE, not what is already there; be exact about the target state. Refer to pictures by number ("image 1", "image 2") and give each one a role ("match the style of image 2"). Avoid vague wishes like "make it better".
- The guide says nothing about text inside pictures, negative prompts or hex colours, so do not promise those. Put the exact words to print in double quotes in the prompt and keep them short; check the result.
