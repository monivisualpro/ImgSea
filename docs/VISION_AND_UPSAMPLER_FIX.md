# Vision chat + prompt upsampler fix

## Root causes
**Vision.** `--mmproj` was already passed, but:
1. `chat.complete()` reused any running llama-server of the same model id. A server started earlier WITHOUT the picture reader (model added/changed later, or an older load) was never restarted, so the picture reached a text-only server. Now a message with a picture restarts it with the reader (`load()` -> `ensure()` compares the full signature incl. mmproj).
2. Qwen-VL / Qwen3.5 got llama-server's default (small) image token budget. Now `--image-min-tokens 1024` is added with `--mmproj` (setting `chatImageMinTokens`, 0 = off). If an old llama-server rejects the flag it is started again without it.
3. If the server really has no reader, the engine now says so in plain words instead of failing silently. The Prompt tab shows an amber note when the loaded server lacks the reader (`vision-restart-note`).
4. Debug: `llama.debugInfo()` gives the exact spawned command line and the mmproj/mtmd lines of the log; set `IMGSEA_DEBUG=1` to print the command on start.

**Prompt upsampler.** `prompt_upsampler` was not in the allow-list (`unknown kind`), so the whole manifest was rejected. It is now an *external* kind (`EXTERNAL_KINDS` in catalog.cjs): valid in a manifest, never a sd-cli flag, never downloaded with the model, never makes the model "incomplete" or un-adoptable, absent from the download options. Vision chat is separate: nothing in the chat engine reads it. Prompt writing/expansion in the Prompt tab already uses the chat model (llama-server); there is no runner for the safetensors upsampler in this app.

## Files changed
electron/llamaServer.cjs, electron/chat.cjs, electron/config.cjs, electron/catalog.cjs, electron/modelStore.cjs, electron/adopt.cjs, src/pages/PromptPage.tsx, src/types/studio.ts, tests/vision-chat.test.cjs (new), tests/chat-agent.test.mjs, package.json.

## Manual test in ImgSea
1. Put `parts-flux-3-image-klein-int8.json` in `<models folder>/catalog.d`, restart ImgSea. Models tab: the model is listed, no "unknown kind" warning. (The 6.7 GB upsampler is not downloaded.)
2. Prompt tab > pick Qwen3.5-9B-Q4_K_M ("Sees pictures"). Attach a picture, ask "describe this picture". Expect a real description. If the engine was loaded before, a short restart happens first.
3. Start the app with `IMGSEA_DEBUG=1` (or run `npm run dev`) and check the console line `[llama-server] start: ... --mmproj ... --image-min-tokens 1024`.
4. Ask for a prompt: the chat model (llama-server) writes it. The upsampler safetensors is not used.
