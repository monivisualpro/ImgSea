<div align="center">

<img src="public/icon.png" alt="ImgSea logo" width="96" />

# ImgSea | Local AI Image Studio

**Make posters and YouTube thumbnails with real, correctly spelled text, and edit pictures in a layered editor. All on your own computer.**

[![Latest release](https://img.shields.io/github/v/release/monivisualpro/ImgSea?style=flat-square&color=247bff)](https://github.com/monivisualpro/ImgSea/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/monivisualpro/ImgSea/total?style=flat-square&color=36c8ff)](https://github.com/monivisualpro/ImgSea/releases)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-247bff?style=flat-square)](LICENSE)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-111d30?style=flat-square)
![Works offline](https://img.shields.io/badge/works-offline-111d30?style=flat-square)

[MIT licence](LICENSE) · [Third-party licences](THIRD_PARTY_LICENSES.md) · [Apache-2.0 text](THIRD_PARTY_LICENSES.md#apache-license-20-full-text)

[**Download ImgSea v0.0.2**](https://github.com/monivisualpro/ImgSea/releases/tag/v0.0.2) · [Latest release](https://github.com/monivisualpro/ImgSea/releases/latest) · [All releases](https://github.com/monivisualpro/ImgSea/releases) · [User guide (PDF)](docs/SOFTWARE_GUIDE.pdf) · [User guide (Markdown)](docs/SOFTWARE_GUIDE.md)

[![ImgSea Prompt tab: chat, picture cards and the gallery side panel](docs/images/prompt-tab.jpg)](docs/images/prompt-tab.jpg)

</div>

Prompts and pictures never leave your computer. Developed by **Moni Visual Pro**. Built with Electron, React 19, TypeScript, Vite and Tailwind 4. Images are drawn by [stable-diffusion.cpp](https://github.com/leejet/stable-diffusion.cpp), so you do not need Python or ComfyUI.

## Features

| | |
|---|---|
| [![Text to Image](docs/images/create-text-to-image.jpg)](docs/images/create-text-to-image.jpg)<br>**Text to Image**<br>Choose a model, write a prompt, pick a picture shape and size, and press Generate. Negative prompt, LoRA add-ons, wildcards, a character sheet helper, prompt history and a "Recent" strip are on the same screen. | [![Image to Image](docs/images/create-image-to-image.jpg)](docs/images/create-image-to-image.jpg)<br>**Image to Image**<br>Restyle a picture, edit it by instruction ("make it night"), change one area, or expand the picture. Add up to three reference pictures on models that support it. A 3D camera-angle control uses a Multiple Angles LoRA (a Download button fetches it for you), and a Before / After switch compares the result. |
| [![Thumbnail Designer, step 1: design](docs/images/create-thumbnail-designer.jpg)](docs/images/create-thumbnail-designer.jpg)<br>**Thumbnail Designer: design**<br>Start from a template, pick a format (YouTube 1920x1080, 1280x720 and more), describe the picture, choose a look, add a person or reference photo, and let the app draw the background. You can let the model draw the words, or keep the text sharp by adding it in step 2. An OCR spelling check reads the result back. | [![Thumbnail Designer, step 2: text](docs/images/create-thumbnail-text.jpg)](docs/images/create-thumbnail-text.jpg)<br>**Thumbnail Designer: text**<br>Add title, subtitle, badge and footer layers that stay editable. Fonts and colours come from a Brand kit. The app detects the script and direction, and draws English, Hindi, Urdu and Arabic itself, so the letters are always spelled right. Export PNG or JPG, or upscale. |
| [![Edit tab](docs/images/edit-tab.jpg)](docs/images/edit-tab.jpg)<br>**Edit tab**<br>A layered editor with menus, tools, layers, masks and history. The AI Tools panel has Remove Background, Object Selection, Inpainting (remove or change a painted area), Outpainting and New Background. Your gallery is in a strip at the bottom. | [![Gallery picture viewer](docs/images/create-image-selection.jpg)](docs/images/create-image-selection.jpg)<br>**Gallery and picture viewer**<br>Open any picture to see the prompt and settings. From there you can reuse the settings, edit it, add text (poster or thumbnail), open it in the editor, make a depth map or cut-out mask, upscale 2x to 8x, add regional prompts, make a seamless tile, copy the prompt, favourite, save or delete. |
| [![Models tab](docs/images/models-tab.jpg)](docs/images/models-tab.jpg)<br>**Models**<br>Each model card shows its size, tags and licence (including whether commercial use is allowed) before you download. Filter by Installed, Fits my PC or Commercial OK. Find models you already have, build a model from parts, or add your own. | [![Environment settings](docs/images/settings-environment.jpg)](docs/images/settings-environment.jpg)<br>**Environment**<br>Update check, a read-only Health check of your graphics card and disk space, the image engine (CUDA, Vulkan or CPU) and the chat engine for the Prompt tab. Installing an engine is one small download. |

### Prompt tab (local chat)
A local chat model (llama.cpp with Qwen or any `.gguf`) writes prompts for your image model, reads pictures you attach, uses bundled per-model prompting skills and your own skills folders, and can draw the result or hand it to Create, Thumbnail Designer or Edit. Use **Plan** to approve each step, or **Agent** to let it run. Type `/` in the message box for attachments, skills and gallery pictures. The gallery panel on the right can be resized and hidden.

### Also included
- **Batch Prompt:** run many prompts at once and view them as a grid.
- **Editor extras:** smart objects, 100+ filters, a type engine, pen pressure for graphics tablets, dockable panels, print PDF with bleed and a colour-managed CMYK TIFF.
- **Updates:** a quiet check against your own update address. Nothing is downloaded or installed automatically.
- **Memory buttons:** two icons in the top bar free the graphics-card memory (**Free VRAM**) or stop and unload everything (**Unload all models**).
- **Local-first:** no account, no cloud calls for drawing. Downloading a model or an engine needs the internet once.

## Download

Get v0.0.2 from the [**release page**](https://github.com/monivisualpro/ImgSea/releases/tag/v0.0.2), or use the latest release link for newer versions. The release includes `SHA256SUMS.txt` to verify downloads.

| System | File (v0.0.2) | Notes |
|---|---|---|
| Windows 10/11 (64-bit) | [Installer `.exe`](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-Windows-x64-Setup-v0.0.2.exe) | [Portable `.zip`](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-Windows-x64-Portable-v0.0.2.zip) |
| macOS (Apple silicon) | [`.dmg` arm64](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-macOS-arm64-v0.0.2.dmg) | |
| macOS (Intel) | [`.dmg` x64](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-macOS-x64-v0.0.2.dmg) | |
| Linux (x86_64) | [`.AppImage`](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-Linux-x86_64-v0.0.2.AppImage) | [`.tar.gz` archive](https://github.com/monivisualpro/ImgSea/releases/download/v0.0.2/ImgSea-Linux-x64-v0.0.2.tar.gz) |

> Installers are **not code-signed** yet, so Windows SmartScreen and macOS Gatekeeper will warn the first time. Check the file against `SHA256SUMS.txt` if you want to be sure.

**First start:** open **Settings > Environment** and install the image engine, then **Settings > Models** and download a model (FLUX.2 [klein] 4B is a good first choice), then go to **Create**.

## Documentation
- [User guide (PDF)](docs/SOFTWARE_GUIDE.pdf) and [Markdown](docs/SOFTWARE_GUIDE.md): what each button does, values to use, system requirements.
- [Detailed README](docs/DETAILED_README.md): the long reference, with the editor's limits and unavailable features.
- [Third-party licences](THIRD_PARTY_LICENSES.md), [notices](NOTICES.md), [MIT licence](LICENSE), and [Apache-2.0 licence text](THIRD_PARTY_LICENSES.md#apache-license-20-full-text).

## Run from source
Needs Node.js 20 or newer.
```bash
npm install --legacy-peer-deps
npm run electron:dev        # Windows: START-WINDOWS.bat
```
First start: **Settings → Environment → Install engine**, then **Settings → Models → Download** a model (FLUX.2 [klein] 4B is a good first choice), then **Create**.

## Build installers
```bash
npm run build
npm run electron:build      # Windows installer, into output/windows
./build-all.sh              # macOS or Linux
```
Or use GitHub: **Actions → Build installers → Run workflow** builds Windows, macOS and Linux. Push a `v*` tag to build and publish a release; for example, `npm version patch` updates the version, commits and creates the matching tag. Installers are unsigned (Windows SmartScreen and macOS Gatekeeper will warn).

## Tests
```bash
npm run lint
npm test            # stops at the first failing file; run files one by one: node tests/x.test.mjs
```
Browser tests are in `tests/browser/` (Playwright, see its README). One engine test needs a recent system C library.

## Hardware (short)
A GPU with 8 GB or more of VRAM is recommended for the larger models; smaller models and the CPU path work but are slow. Exact numbers per model are in the User Guide and the Models page and are the app's own estimates, not benchmarks.

## Licences
- The application's own code: [MIT licence](LICENSE) (free to use, copy, modify and share, including commercially).
- Third-party components, fonts, profiles and models: [third-party licence inventory](THIRD_PARTY_LICENSES.md) and [notices](NOTICES.md).
- Apache-2.0 terms: [full text in the third-party licence inventory](THIRD_PARTY_LICENSES.md#apache-license-20-full-text); the PhotoCraft port's [Apache-2.0 licence file](licenses/PhotoCraft-LICENSE-APACHE.txt) is also included. PhotoCraft-derived code is used under MIT, as described in [NOTICES.md](NOTICES.md).
- AI models are **not** included in this repository. Each model keeps its own licence (some restrict certain uses); the Models page shows it before you download. You are responsible for following it.
