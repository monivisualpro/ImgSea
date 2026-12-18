# ImgSea | Local AI Image Studio

A private desktop app (Windows, macOS, Linux) that makes **posters and YouTube thumbnails with real, correctly spelled text**, and edits pictures in a classic editor. Everything runs on your own computer: prompts and images never leave it.

Developed by **Moni Visual Pro**. Built with Electron, React 19, TypeScript, Vite and Tailwind 4. Image generation uses [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp), so no Python or ComfyUI is needed.

## What it does
- **Create:** text to image, image to image, edit by instruction, style and structure references, LoRA add-ons, prompt history, queue.
- **Thumbnail Designer:** templates (YouTube, Instagram, print sizes), live text layers in English, Hindi, Urdu and Arabic drawn by the app, print PDF with bleed and a colour-managed CMYK TIFF, OCR spelling check.
- **Edit tab:** layers, masks, smart objects, 100+ filters, type engine, pen pressure for graphics tablets, dockable and detachable panels, nested classic menus, AI object selection, fill, upscale.
- **Prompt (chat):** a local chat model (llama.cpp + Qwen or any .gguf) writes prompts for your image model, reads attached pictures, uses bundled per-model prompting skills and your own skills folders, and can draw or hand the result to Create, Thumbnail Designer or Edit. Ask-first or automatic. Click pictures to enlarge, drag them back into the chat to ask for changes, collapsible gallery, picture-shape menu, progress percentage, style chips, saved prompts, drag-and-drop skill import. See chapter 9A of [`docs/SOFTWARE_GUIDE.md`](docs/SOFTWARE_GUIDE.md).
- **Batch Prompt:** many prompts at once, shown as a grid; click a picture to preview it.
- **Gallery and Models:** search, reuse settings, download models with their licences shown.

## Screens and guide
The full **User Guide** (what each button does, which values to use, system requirements) is in [`docs/SOFTWARE_GUIDE.pdf`](docs/SOFTWARE_GUIDE.pdf) and [`docs/SOFTWARE_GUIDE.md`](docs/SOFTWARE_GUIDE.md). The older long README is [`docs/DETAILED_README.md`](docs/DETAILED_README.md). Editor limitations and unavailable features are listed in the detailed README and the "Implementing and not planned" sections of the user guide.

## Run from source
Needs Node.js 20 or newer.
```bash
npm install --legacy-peer-deps
npm run electron:dev        # Windows: START-WINDOWS.bat
```
First start: **Settings → Install engine**, then **Models → Download** a model (FLUX.2 [klein] 4B is a good first choice), then **Create**.

## Build installers
```bash
npm run build
npm run electron:build      # Windows installer, into output/windows
./build-all.sh              # macOS or Linux
```
Or use GitHub: **Actions → Build installers → Run workflow** builds Windows, macOS and Linux. For the first release, push tag `v1.0.0`; later releases can use `npm version patch` (for example, `v1.0.1`) to update the version, commit and tag together. See [`docs/RELEASING.md`](docs/RELEASING.md) for the short release steps and website manifest update. Installers are unsigned (Windows SmartScreen and macOS Gatekeeper will warn).

## Tests
```bash
npm run lint
npm test            # stops at the first failing file; run files one by one: node tests/x.test.mjs
```
Browser tests are in `tests/browser/` (Playwright, see its README). One engine test needs a recent system C library.

## Hardware (short)
A GPU with 8 GB or more of VRAM is recommended for the larger models; smaller models and the CPU path work but are slow. Exact numbers per model are in the User Guide and the Models page and are the app's own estimates, not benchmarks.

## Licences
- The application's own code: MIT, see [`LICENSE`](LICENSE) (free to use, copy, modify and share, including commercially).
- Third-party components, fonts, profiles and models: [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) and [`NOTICES.md`](NOTICES.md).
- AI models are **not** included in this repository. Each model keeps its own licence (some restrict certain uses); the Models page shows it before you download. You are responsible for following it.
