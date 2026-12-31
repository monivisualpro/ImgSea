# Prompt upsampler (FLUX.3 Klein "pup")

What it is: a Qwen3.5-9B fine-tune that rewrites a short request into the long caption the FLUX image model likes. It is a separate chat model (GGUF + its picture reader `mmproj`), not part of the image model.
Licence: the upsampler and its `system_prompts.json` are Apache-2.0 (Black Forest Labs). The file `electron/data/flux-pup-system-prompts.json` is that official file, unchanged.

## Use it
1. Models page > Chat models > add the GGUF ("Add my own file", with its `mmproj-F16.gguf`), for example `flux-3-image-klein-pup-UD-Q4_K_XL.gguf` from the Unsloth GGUF repo.
2. On its card press **Use as prompt upsampler**.
3. Create tab: switch on **Prompt upsampler**. Press Generate: the upsampler writes the long prompt, you see it (edit it if you like) and choose **Draw with this**, **Draw with my prompt** or Cancel. Nothing is drawn before that.
- Text-to-image and starting-picture jobs use the `t2i` system prompt with a `TARGET CANVAS: W:H` line. Edit jobs (Create > Edit pictures) send the reference pictures with the `i2i` system prompt and the official wording.
- Settings follow the model card: greedy, top_p 0.95, top_k 20, presence penalty 1.5 for text and 0 for edits, thinking off, up to 3584 new tokens.
- With the memory setting "one model at a time" (default) the upsampler is unloaded afterwards so the picture model gets the memory back.
- The bounding-box prompts (`t2i_bbox`, `i2i_bbox`) are in the file but not used yet.

## Limits
- The ComfyUI `.safetensors` upsampler listed in some FLUX manifests cannot be run by llama.cpp; use the GGUF.
- Not tested with the real model here (mock server only). The reader needs `mmproj` for the edit mode.
