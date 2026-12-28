# Prompt tab redesign plan (v43 proposal)

Written 2026-12-26 after the owner said the Prompt tab "is not fun". Nothing in this plan is built yet.

## Sources
Read: Google "4 tips for using Nano Banana" page; Adobe Firefly help page "Edit images" (a table of contents only, so it names features but does not explain them); Hugging Face guide "Performant local mixture-of-experts CPU inference with GPU acceleration in llama.cpp".
Not readable from here: OpenAI's ChatGPT image help pages (fetch failed). ChatGPT points below are from general knowledge and are marked (unverified).

## What the others do (verified)
- **Nano Banana (Gemini):** plain-language edits ("replace the sofa", "change the sign text"); changes one detail and leaves the rest alone; remembers earlier pictures in the conversation so you build step by step; merges up to 3 input pictures; keeps the same person/animal across outfit, pose, light and angle; one-photo templates ("Pro headshots", "80s mall shoot" gives 6 pictures).
- **Adobe Firefly:** a model picker (Firefly plus partner models), content type and aspect ratio, reference picture for composition, reference pictures for style, saved styles, generative fill / remove / expand, remove background, variations, upscale, text editing inside pictures, lighting adjust.
- **ChatGPT (unverified):** one chat, the picture appears big inside the conversation, you follow up in words, a library of earlier pictures, style starters.

## What the pattern is
1. The picture is the star. It appears large in the conversation, not as small thumbnails inside a form.
2. Next step is a sentence, not a form: "make the sky stormy". The previous picture is the default input.
3. Few buttons. Strong defaults. Starters when the box is empty.
4. Fast first feedback.

## Where the Prompt tab differs (from reading the code, not from owner testing)
- Each answer is a **prompt card** (editable fields, 10 buttons: Open in Create, Thumbnail Designer, Edit, Copy, Save, Compare, Download all, Vary x2, Draw again) with 1-4 small thumbnails at the bottom. It looks like a tool panel, not a result.
- Default is **Ask first**: message, then wait for the card, then press Generate. That is 2 steps and 2 waits before any picture.
- Two models in turn (chat model writes, image model draws): loading and swapping memory is slow unless both fit.
- Empty state is an empty box.
- Editing a result needs the card or another tab.

## Proposed phases (each ends with tests, docs and a zip)
**Phase 1: picture-first conversation (biggest effect).**
- Result becomes a large picture message (fit to width, click for the viewer). The prompt card collapses into a "Prompt used" line that expands to edit.
- Action row under the picture, icons with hover names: Change (focus the box with the picture attached), Vary, Upscale, Use as reference, Compare, Download, More (Open in Create / Thumbnail Designer / Edit / Copy / Save).
- Typing under a picture edits **that picture** by default (chip "Editing picture 3", click x to start fresh).
- Agent mode defaults to Automatic for new installs (still one click to Ask first).

**Phase 2: edit by pointing.**
- In the viewer: brush over an area, type what to put there (uses the existing inpaint path from Create). Needs a model with inpaint/edit; the button explains when the chosen model cannot.
- Numbered reference chips ("Image 1, Image 2, Image 3") so the text can say "put the logo from image 2 on the shirt in image 1". Offered only for models that accept several reference pictures (checked per model, not assumed).

**Phase 3: starters on the empty screen.**
- 8-12 tiles: Thumbnail, Poster with text, Product shot, Restore an old photo, Change outfit/background, Logo, Character sheet, Sticker. Each fills the box, picks the shape and, when needed, asks for a picture. Tiles that need an edit-capable model are greyed with the reason.
- Your own saved prompts and styles appear as tiles too.

**Phase 4: speed and feel.**
- Show the chat model's prompt as it streams (already streams) and start the image model loading **while** the chat model is still writing, when memory allows.
- "Both models in memory" switch, suggested automatically when the Resources window shows enough VRAM.
- Quick path: Shift+Enter sends the words straight to the image model with no chat model.
- Progress shows model name (done), step and time left (done) and, if the engine supports it, a live preview (not verified, so not promised).

**Phase 5 (later): history strip.** A scrollable strip of all pictures from this chat for quick re-use as reference. Not a full board like Firefly Boards.

Not planned: character/identity lock as a feature of its own and style transfer with a strength slider, because the engine path is not verified here (see v31 notes).

## MoE (mixture-of-experts) models
- **Image models:** none of the app's image models are MoE; they run in stable-diffusion.cpp. MoE image models are not supported.
- **Chat models:** llama.cpp runs MoE GGUF files (for example Qwen3-30B-A3B). The built-in list has only dense Qwen3 4B/8B and Qwen3-VL 4B/8B; a MoE file can be added with "locate any GGUF".
- **Gap:** the app starts llama-server with `-ngl` (layers on GPU) only. For MoE, llama.cpp has `--cpu-moe` and `--n-cpu-moe N`, which keep the expert weights on the CPU and the small attention part on the GPU. That is how a 30B MoE can run on a 8-16 GB card at usable speed. The app does not pass them, and the GPU memory limit counts whole layers, which is a rough guess for MoE.
- **Proposed small task (M1):** read the GGUF for an expert count; when present, add `--n-cpu-moe` so that the layers still fit in the chosen GPU memory limit; show "MoE model: experts on CPU, needs about N GB RAM" in the model card; add one MoE entry (Apache-2.0 Qwen3-30B-A3B, after checking its licence page) to the list. Needs a real MoE model and GPU to confirm speed; only the argument building can be unit tested here.

## Status (2026-12-27)
Built: Phase 1 (large picture, icon action row, prompt folds away, Automatic default for new installs), Phase 2 (Change an area dialog using Create's region fill; numbered Image 1/2/3 with the reference helper, limit follows the model's maxRefs), Phase 3 (12 starter tiles), M1 (GGUF expert_count detection, `--n-cpu-moe`, MoE badge, Qwen3-30B-A3B Q4_K_M entry from lmstudio-community/Qwen3-30B-A3B-GGUF).
Not built: Phase 4 (speed: overlap model loading, both-in-memory switch, Shift+Enter quick path) and Phase 5 (history strip).
Unverified: the MoE split uses an estimate (12% non-expert weights) and was never run on a real MoE model or GPU; the exact GGUF file name for the 30B-A3B download was not checked on Hugging Face (only the repo page); the area edit and tiles were tested against mocks, not a real image engine.
