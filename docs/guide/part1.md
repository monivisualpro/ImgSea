---
title: "Local AI Image Studio — User Guide"
subtitle: "What you can make, which values to use, and what every button does"
author: "Developed by Moni Visual Pro"
---

# 1. Read this first

**ImgSea | Local AI Image Studio** is a desktop program that makes pictures, posters and thumbnails with AI **on your own computer**. Your prompts and pictures are not sent to any server. After the one-time downloads (the image engine and the models you choose) it works without internet.

It has five main areas, the tabs along the top:

| Tab | What it is for |
|---|---|
| **Prompt** | A chat with a local language model that writes prompts for your image model. It knows each model's prompting advice (skills), can look at pictures you attach, and can send the finished prompt to Create, the Thumbnail Designer or Edit, or draw it right there. See chapter 9A. |
| **Create** | A second row of tabs: **Text to Image** (make pictures from a description), **Image to Image** (change a picture you already have), **Thumbnail Designer** (YouTube thumbnail, poster, social post or print page: an AI background plus sharp, editable text on top) and **Batch Prompt** (many pictures from a list). |
| **Edit** | A layered picture editor with a classic layout: layers, masks, brushes, selections, filters, type, vector paths and AI tools. |
| **Gallery** | Everything you have made, with search, favourites, preview and re-use. |
| **Settings** | A second row of tabs: **Models** (download, switch and delete the AI models, plus the small helper models used by the editor), **Environment** (engine, memory mode, storage, updates) and **About** (who made the app, the version and links). |

On the right of the top bar are two small icon buttons: **Free VRAM** (unloads the image model and the chat model, only when nothing is being drawn) and **Unload all models** (also stops a drawing or upscale in progress). Models load again by themselves when you next need them.

> **How sure is this guide?** Values such as steps, guidance and sizes come from the model data inside the app. System requirements are the minimums and recommendations stored in that same data. They were **not benchmarked on every PC**; where a figure is an estimate the guide says so.

# 2. What you can achieve

| You want… | Do this | Typical result |
|---|---|---|
| A picture from an idea | Create → Text to Image | One to four images, 20 s to a few minutes each depending on your graphics card. |
| A YouTube thumbnail with a big headline | Thumbnail Designer → format *YouTube thumbnail* | 1280×720 JPG under 2 MB, text spelled exactly as you typed. |
| A poster in English, Hindi or Urdu | Thumbnail Designer, **Sharp text** mode | The picture is made by the AI, the letters are drawn by the app, so spelling is always right. |
| 20 pictures or 20 posters from one list | Create → Batch Prompt | A numbered folder of images and a grid you can click through. |
| Change the style or content of a photo | Create → Image to Image → *Restyle* or *Edit by instruction* | A new picture based on yours. |
| Remove something or fill a gap | Image to Image → *Change an area* / editor *Generative Fill* | Only the painted area is redrawn. |
| Make a picture bigger | Upscale (in the picture viewer, or AI → Upscale in the editor) | 2×–8× using a local upscaler. |
| Print-ready A4/A5/A3/Letter | Thumbnail Designer → *Print* formats + bleed and crop marks | PDF with bleed, or a CMYK TIFF (bundled FOGRA39L Coated profile or your own .icc). |
| Cut a person out | Editor → *Remove Background* | Cut-out as a layer mask you can touch up. |
| Draw by hand with a pressure pen | Editor → Brush tools, **Edit → Preferences → Pen & Tablet** | Strokes that get thicker or darker as you press harder. |

# 3. System requirements

The program itself is an Electron desktop application. The numbers below come from the app's own hardware data and its build settings.

## 3.1 Operating system

| System | Status |
|---|---|
| **Windows 10/11, 64-bit** | A setup `.exe` (`ImgSea-Windows-x64-Setup-v<version>.exe`) and a portable `.zip` (`ImgSea-Windows-x64-Portable-v<version>.zip`, unzip and run) are built. The image engine has CPU, **NVIDIA CUDA 12**, **Vulkan** (NVIDIA / AMD / Intel) and **AMD ROCm** builds. This is the main target. |
| **macOS** (Apple silicon and Intel) | Packaging is configured (dmg / zip). The pinned image engine includes an **Apple silicon (arm64, Metal)** build only; Intel Macs have no matching engine in the pinned list. |
| **Linux x86-64** | AppImage / tar.gz configured. Engine builds: CPU, Vulkan, ROCm. |

macOS and Linux builds have not been tested on real machines for this guide; Windows is the main target.

## 3.2 Memory, graphics card and disk

Every model lists a minimum and a recommended amount of graphics memory (VRAM) and a minimum of system memory (RAM). With less VRAM the engine moves parts of the model to RAM or disk, which is slower. With no graphics card it runs on the CPU, **much** slower.

| If your graphics card has… | Good choices |
|---|---|
| **4–6 GB** VRAM | Stable Diffusion XL; FLUX.2 klein 4B in the Q4 download; Z-Image Turbo in Q3/Q4. |
| **8–12 GB** | FLUX.2 klein 4B, Z-Image, Ovis-Image 7B (Q4), MOSS-Image (Q4/Q5). |
| **16–24 GB** | The above at higher quality; Qwen-Image Edit 2511. |
| **No graphics card** | Works, but slowly. Prefer FLUX.2 klein 4B (Q4) or Z-Image Turbo. |

**System RAM:** 12 GB minimum for most models, 16 GB for FLUX.1 schnell, Ovis-Image, Chroma and MOSS-Image, **32 GB for Qwen-Image Edit 2511**.

**Disk space:** the sizes in Appendix A show each model's download. A model needs its main file, a VAE and a text encoder, so plan for the totals in that table, plus about 0.2 GB for the editor helpers and room for the pictures you make. Keep documents in the editor to about 4096 px on the longest side for smooth work; each layer is a full bitmap held in memory.

**Internet:** needed only to install the engine and to download models and the optional editor helpers. Slow Hugging Face? Set the `HF_ENDPOINT` environment variable to a mirror before starting. Some repositories need a free Hugging Face token (Settings → Downloads).

**Screen:** designed for 1366×768 and larger. The window is resizable.

**Pen tablet:** any pen that Windows (Windows Ink), macOS or Linux exposes to apps as a pen with pressure: Wacom, Huion, XP-Pen, Surface Pen, Apple Pencil on supported systems. See chapter 10.

## 3.3 Starting the program

From the project folder: `npm install --legacy-peer-deps`, then `npm run build`, then start it with `npm run electron:dev` (Windows: double-click **START-WINDOWS.bat**). To make an installer on Windows run **build-windows-exe.bat**.

# 4. First ten minutes

1. **Settings → Environment → Image engine → Install engine.** A small one-time download. The right build for your PC is picked for you and checked with a SHA-256 fingerprint.
2. **Settings → Models → pick a model → Download.** A good first choice is **FLUX.2 [klein] 4B** (fast, sharp, also edits pictures). The download is resumable: if the program closes, it continues where it stopped. A model counts as installed only when every file is complete.
3. **Create → Text to Image.** Write what you want, press **Generate** (or Ctrl+Enter).
4. Click the picture to open the viewer: arrows move through pictures, **Esc** closes.

If you run out of memory: **Settings → Environment → Performance & memory → Low memory (slower)**, or download a smaller version (Q4) of the model.

# 5. Which values should I use?

The app already fills in the right numbers when you pick a model. Use **Reset to this model's recommended settings** whenever you are unsure.

## 5.1 Per model

| Model | Steps | Guidance (CFG) | Sampler | Negative prompt | Use it for |
|---|---|---|---|---|---|
| FLUX.2 [klein] 4B | 4 | 1.0 | euler | not used | Fast, all-round, editing. |
| FLUX.2 [klein] 4B Base | 20 | 4.0 | euler | used | More variety, LoRAs. |
| Z-Image Turbo | 8 | 1.0 | euler | not used | Photoreal, English and Chinese text. |
| Z-Image (Base) | 28 | 5.0 | euler | used | Diversity. |
| Stable Diffusion XL 1.0 | 28 | 7.0 | euler_a | used | Low VRAM, many LoRAs. |
| FLUX.1 [schnell] | 4 | 1.0 | euler | not used | Classic fast FLUX (large download). |
| Ovis-Image 7B | 50 | 5.0 | euler | used | Posters and logos with accurate English text. |
| Chroma1-HD | 40 | 3.0 | euler | used | Creative, varied; works well with LoRAs. |
| MOSS-Image SFT 5B | 30 | 3.0 | euler | used | Long prompts and words in pictures. |
| Qwen-Image Edit 2511 | 20 | 2.5 | euler | not used | Instruction-based editing. |

**Rules of thumb**

- **Steps** = how many refinement passes. *Distilled* models (klein 4B, Z-Image Turbo, schnell) are built for **4–8**; more steps do not help them. Normal models need **20–50**.
- **Guidance (CFG)** = how strictly the model follows the prompt. Distilled models use **1**. For others: 3–5 is natural, 7 is the usual SDXL value; going far above that burns colours.
- **Seed** = the dice roll. The same prompt + same seed + same settings gives the same picture. Untick *Random* and note the seed to repeat a result; change only one thing at a time.
- **Images at once** = 1–4. Four images take roughly four times as long.
- **Sampler** = how the steps are taken. Leave it on the model's default unless you are experimenting.
- **Scheduler / VAE decode** (Quality controls): leave on *default* / *tiled* unless you get seams or run out of memory.

## 5.2 Picture size

Pick a shape (1:1, 4:3, 3:2, 16:9, 3:4, 2:3, 9:16) and a base size (768, 1024, 1280). Sizes are rounded to multiples of 64 and kept between 256 and 2048.

- **1024 base** is what every model was trained for. Use it first.
- **768** for weak graphics cards or quick drafts. **1280** only with plenty of VRAM; above about 1.7 megapixels the app warns you.
- Need a very large picture? Make it at 1024 and **upscale** afterwards: it is faster and cleaner than generating huge.

## 5.3 Image to Image: Strength

*Strength* is how much the AI may change your picture.

| Strength | Effect |
|---|---|
| 0.2–0.35 | Small clean-up; layout and colours stay. |
| 0.4–0.6 | Restyle (e.g. photo → painting) while keeping the composition. |
| 0.7 (default) | Big change, same general idea. |
| 0.85–1.0 | Almost a new picture. |

For **Edit by instruction** (klein, Qwen-Image Edit) there is no strength: write the instruction ("make it night", "replace the sky with a sunset"). You can add up to four reference pictures with klein.

## 5.4 Realistic detail (refine pass)

*Quality controls → Realistic detail* draws the picture, enlarges it, then redraws it lightly so skin, fabric and light get finer detail. Use **Enlarge ×1.25–1.5** and **Redraw strength 0.25–0.40** (the app's own hint). Higher redraw strength changes lettering and faces. It is slower and needs more memory. Ovis-Image has a *poster-text* preset with a very light second pass so quoted words stay readable.

## 5.5 Thumbnails, posters and print

| Format | Final size | Notes |
|---|---|---|
| YouTube thumbnail | 1280×720 | JPG export is kept under 2 MB automatically. |
| YouTube thumbnail Full HD | 1920×1080 | |
| YouTube channel banner | 2560×1440 | Keep text in the centre safe area (the app shows guides). |
| Poster 2:3 / 3:4 / A-series / square | 1600×2400 / 1500×2000 / 1654×2339 / 2000×2000 | |
| Print A5 / A4 / A3 / US Letter | 1748×2480 / 2480×3508 / 3508×4961 / 2550×3300 | 300 dpi with **bleed** and crop marks. Typical bleed is 3 mm. |
| Instagram post / portrait | 1080×1080 / 1080×1350 | |
| Story, Reel, TikTok | 1080×1920 | Keep text away from the top and bottom 250 px. |
| Pinterest pin, link preview | 1000×1500, 1200×630 | |
| X header, Facebook cover, LinkedIn banner | 1500×500, 1640×624, 1584×396 | |

**Text sizes that read well:** a thumbnail headline should be big enough to read on a phone, so 2–4 words, bold condensed fonts (Anton, Bebas Neue, Oswald), a thick outline or shadow, and strong contrast. Keep subtitles and footers to one short line.

# 6. Create

## 6.1 Text to Image

Left panel, top to bottom:

| Control | What it does |
|---|---|
| **Model** | The installed model to use. *Get more…* opens the Models page. |
| **Prompt** | What you want. Be concrete: subject, place, light, style, camera. *Example* inserts a sample. Prompt helpers add style and quality phrases; **history** and **favourites** keep earlier prompts; **wildcards** let one prompt expand into many (`{red|blue}` style choices and word lists). Text typed in Hindi, Urdu, Arabic and other non-Latin scripts triggers a hint, because image models spell those poorly; use the Thumbnail Designer for such text. |
| **Negative prompt** | Things to avoid. Shown only for models that use it. |
| **Style reference** | Optional pictures whose look (colours, lighting, texture) you want. Only for models that accept reference pictures. It works by prompt wording plus references, so results vary. |
| **Structure reference** | One picture whose layout to keep (a sketch, an earlier poster). The app turns it into a line drawing locally and gives the model that. |
| **Size** | Shape and base size (section 5.2). |
| **Images at once** | 1–4. |
| **Steps, Guidance, Sampler, Seed** | Section 5.1. |
| **Quality preset / Realistic detail / VAE decode / Scheduler** | Section 5.4. |
| **LoRA** | Add small style or character add-ons if your model supports them. |
| **Generate** | Starts. While one image is running you can **Add to queue**; the queue survives closing the program and restarts **paused**. |

The right side shows progress (stage, step count, time left), the result, and the last pictures. A diagnostics panel appears if generation is slow or stuck and offers fixes.

## 6.2 Image to Image

Four ways to use a picture:

- **Restyle** — keep the layout, change the look. Use *Strength* (5.3) and *Fit image to output* (cover / contain / stretch).
- **Edit by instruction** — "make it night". Needs an editing model (FLUX.2 klein, Qwen-Image Edit).
- **Change an area** — paint over a part, describe what should appear (or press *Remove painted area*). Only that area is redrawn and blended back.
- **Expand picture** — add pixels on one or all sides; the new border is drawn to match.

Change an area and Expand need an Image-to-Image model (klein, Z-Image, SDXL…). Results are saved to the gallery and can be opened in the Edit tab.

## 6.3 Batch Prompt

Make many pictures (or posters) from a list. Two modes: **Plain images** and **Posters & thumbnails**.

1. **Add prompts:** *Import file* (.txt, .csv, .docx, .pdf) or paste. One prompt per line; numbers and bullets are removed. A prompt that spans several lines is separated by a blank line. For posters use `Title | Subtitle | Picture description` per line, or a CSV/Word table with columns *prompt, title, subtitle*. PDF text can split lines, so check the cells afterwards.
2. Choose **model, size, images per prompt**, optional **Upscale every result**, and the text added to every prompt.
3. Press **Start**. Pictures are made one after another with the model kept loaded. You can pause, close the app and **Resume** later: finished ones are skipped, failed ones retried. It stops by itself after 3 failures in a row.

**The results grid.** Every prompt is a card in a grid:

- The picture (or the reason it failed, or "making…"), its number and a status badge.
- The prompt is editable right in the card (and Title / Subtitle in poster mode). Editing a finished card sets it back to *pending* so it will be made again.
- **✕** removes the card. **Add text** (plain mode) or **Edit in Design** (poster mode) opens the picture in the Thumbnail Designer.
- **Click the picture** to open the full-size viewer. **← →** step through finished pictures in batch order, **Esc** closes. Failed and pending cards are skipped.
- Above the grid: filter **All / Made / Failed**, a **Size** slider (the choice is remembered), **+ Add**, **Run everything again**, **Clear list**.

Output: the gallery, and a numbered folder `Pictures/Local AI Image Studio/Batches/<batch-name>/001_…png, 002_…`.

# 7. Thumbnail Designer

Make a picture and put real, editable text on it.

1. **Format** — pick YouTube thumbnail, poster, print page, social post or banner (section 5.5). A **Template** or **template pack** sets up a ready layout; Hindi, Urdu and English templates exist. **Look** sets the colour mood of the text.
2. **Describe the picture** and press **Generate background**. The prompt sent to the model tells it where your text will sit so that area stays calm (*Prompt sent to the model* shows exactly what was sent). Optionally drop a **photo of the person** (editing models keep face and clothes) or your own **background image**, set **Strength**, **Variations**, **Quality**, **Steps, Guidance, Sampler, Seed**.
3. **Text.** Add title, subtitle, badge, footer or free text. For each layer: content, **font**, size, alignment, colour or gradient (with angle), outline, shadow, glow, background plate (padding, radius), position (drag on the preview or use sliders), rotation, line height, letter spacing, opacity. Wrap words in `*stars*` to highlight them. **Quick looks** apply a ready style. Layers can be duplicated, deleted, moved up/down.
4. **How the text is made:** **Sharp text** (recommended) — the AI paints the picture and the app draws the letters: always spelled correctly, any language, editable. **Let the AI draw it** — asks the model to render short Latin text itself (Ovis-Image is best); non-Latin text is still drawn by the app.
5. **Brand kit:** save your colours and a **logo** (position and size) and apply them to every design and batch.
6. **Guides** show safe areas. **OCR text check** reads the finished picture to see whether the words are legible.
7. **Save to gallery** (text stays editable: open the image in the Gallery → *Edit text design*) or **Export PNG / JPG**. For print: **PDF** with bleed and crop marks, or **CMYK TIFF**. The *Print colour profile* box offers the bundled press profile **FOGRA39L Coated**, your own `.icc` file, or *No profile* (the PDF stays RGB and the TIFF uses a basic CMYK conversion).

**Fonts.** Bundled (open licence): Anton, Bebas Neue, Oswald, Montserrat, Poppins, Playfair, Cairo, Noto Naskh Urdu, Noto Nastaliq Urdu, Noto Sans Devanagari. Chinese, Japanese and Korean use fonts installed on your PC. Add your own .ttf/.otf under *Text → Your fonts*.

## 7.1 Hindi, Urdu and English

Image models cannot be trusted to spell Hindi or Urdu. So the app draws every non-Latin text layer itself with Devanagari or Nastaliq/Naskh fonts, shaped and ordered correctly (right-to-left too), even when scripts are mixed on one line. Use **Sharp text** and type the words as text layers. If your Urdu looks wrong, choose *Noto Nastaliq Urdu* or add a Nastaliq font such as Jameel Noori Nastaleeq.

# 8. Gallery

All pictures are listed newest first. **Search prompts**, **Filter by model**, mark favourites, **Select** several and **Delete**. Open a picture to see its prompt, seed and settings (they are also saved inside every PNG, so an old picture can be reopened and re-used). In the viewer: **Copy prompt**, **Save as…**, **Show in folder**, **Upscale (2×–8×)**, **Make seamless tile**, favourite, send to the Editor or the Thumbnail Designer, generate a depth map. *Load more* shows older pictures.

Upscalers are **Real-ESRGAN x4 Plus** (photos) and **Real-ESRGAN x4 Anime 6B** (illustrations), both BSD-3-Clause. They run on your PC.

# 9. Models and Settings

**Models page:** each card shows size, licence (and whether commercial use is allowed), what it is good at, and a *fit* verdict for your PC. **Download** shows the true size of each version; **Change version** picks Q4 (smallest) up to Q8 (best). **Pause**, **Delete**, **Use**. **+ Add my own model** registers any model file the engine supports. **Editor AI helpers** are the small models used by the editor (section 11.6). **Upscalers** are listed here too.

**Settings:**

| Section | What it controls |
|---|---|
| **Image engine** | Install, engine version (channel), *Use my own engine*. |
| **Chat engine (Prompt tab)** | Install the chat engine (llama.cpp), *Locate llama-server*, chat models, unload the chat model. |
| **Performance & memory** | Memory mode: *Automatic*, *Low memory (slower)*, *Fast (needs lots of VRAM)*. *Unload the model when idle* (Never / 5 min / 15 min / 1 hour) frees VRAM for games. |
| **Downloads** | Download speed limit, Hugging Face access token, connection test. |
| **Storage** | Where pictures and models are kept. |
| **This computer** | Detected processor, memory and graphics card. |
| **Advanced** | Extra engine options. |

# 9A. Prompt (the chat)

The Prompt tab is a chat window. You describe an idea; a language model running **on your computer** answers with a ready-to-use prompt written for the image model you chose. Nothing is sent to a server after the downloads.

## First-time setup

1. **Chat engine.** Press **Install chat engine** (Prompt tab, or Settings ▸ Environment ▸ *Chat engine*). It downloads the official llama.cpp build that fits your PC (NVIDIA CUDA, Vulkan for other graphics cards, Apple Metal, or CPU only) and checks that it starts. If the automatic choice does not work, pick another build in the list, or press **Locate llama-server** to use your own.
2. **Chat model.** Models ▸ **Chat models** shows every chat model as a card (ready ones first, then recommended downloads) with size, licence, hardware note and picture support. Any of these work:
   - A language model you **already downloaded** for an image model (FLUX.2 klein, Z-Image, Qwen-Image Edit) is offered automatically, so nothing is downloaded twice.
   - **Recommended downloads** (Qwen3 4B and 8B for text; Qwen3-VL 4B and 8B if you want the chat to look at pictures). All are Apache-2.0.
   - **Locate a model file** for any chat model in `.gguf` format (and its picture file, *mmproj*, if it has one).

## Using it

- Pick the **Chat model** and the **Image model** at the top. Skills written for your image model switch on by themselves.
- Type your idea and press Enter. The answer contains a **prompt card**: edit the text, then use **Generate here**, **Open in Create**, **Thumbnail Designer**, **Edit** or **Copy**.
- **Follow-ups work on the last card**: "make it darker", "shorter", "add the text 'SALE'".
- **Attach pictures** (button, drag and drop, or paste). A model marked *sees pictures* describes them and can write a new prompt in the same style. A text-only model does not see them; the picture is still kept so you can send it to **Edit** as a reference.
- **Stop** ends an answer early and keeps what was written. Chats are saved automatically; use the list on the left to search, reopen, export (Markdown) or delete them.

> **Shared files.** If a new model needs a VAE or text encoder that another installed model already has, it is reused (hard link, no second copy). The download window shows how much is reused.

## The top bar and the message box

- The top bar is **icons only**; point at an icon to see its name: chats, load / unload, free VRAM, and on the right **Skills**, **Saved prompts**, **Settings**, **Gallery**. There are no model lists in the bar any more.
- **Choose your models in the message box.** The model button on the right opens *Choose Models*: *Prompt Models* (chat) and *Image Models* in two columns. Click one, then **Save**.
- **Plan or Agent.** *Plan* is for chatting and writing prompts only (nothing is drawn; the card says *Draw it in Agent mode*). *Agent* uses both: the prompt model writes the instruction and the image model draws or edits. The button shows the prompt model in Plan and the image model in Agent. With no prompt model installed, Agent draws straight from what you type.
- The message box is one rounded box. **+** adds pictures, files or skills. Icons: shape pill, **Style**, **Palette**, **Templates**, **Keep seed** (lit when on), the **shield** (*Ask first* grey, *Automatic* cyan), then the model button, Plan | Agent and Send.
- **Type "/"** in the box for a menu: add pictures or files, add from gallery, add a skill file, switch skills on or off, saved prompts. Keep typing to filter, use the arrows and Enter, Esc closes.
- **Choose what happens to an attached picture.** Four choices appear above the box: *Edit by instruction*, *Restyle* (with a slider for how much may change), *Change an area* and *Expand picture* (the last two open Create > Image to Image because you paint or pick a side there).
- **Before | After.** On a result, in the big viewer and in *Compare last two*: slide the line, zoom with the mouse wheel, move with the middle mouse button. Both pictures always stay exactly aligned.
- **Editing a picture:** attach a picture and say what to change ("add a laptop in front of the girl"). The prompt card becomes an **Edit picture** card with a short instruction, and *Generate here* changes your picture and keeps its shape. A follow-up ("make the laptop silver") changes the last result. Use the card's **New picture / Edit picture** switch if the assistant guessed wrong. The image model must support Edit (FLUX.2 klein, Qwen-Image Edit, …); otherwise a warning is shown.

## Pictures in the chat

- **Click any picture** (a result, an attachment, or one in the gallery) to open it large: zoom with the wheel or slider, save, upscale, edit, copy its prompt. **Ask the chat to change this** puts it back in the message box.
- **Drag** a picture from a result or from the gallery into the message box, or drop files from your computer, then say what to change ("make the sky orange"). Dropping a skill file (`.skill`, `SKILL.md`, a skills folder) adds the skill instead.
- The **Gallery** button opens a strip on the right (drag its left edge to make it wider) with every generated picture (search, favourites, + to attach). While a picture is drawn it shows a **percentage, step and time left** there and in the chat, with Stop.
- The **ratio pill** next to Send picks the picture shape (8:1 to 1:8, Auto, or *Like my picture*), the size (small, standard, large) and how many pictures per prompt (x1–x4). The chat is told the shape so it composes for it.
- **Quick changes** (Shorter, More detail, Add title text, Different style, 3 variations), **Style** chips (and **+ My style** for your own), a colour **Palette**, guided **Templates**, **Keep seed**, **Save prompt** (Saved list at the top) and **Describe as a prompt** (for models that see pictures) save typing.
- Under each result: **Draw again** (new seed), **Vary (subtle / strong)** and **Enhance +detail** (image-to-image from the last picture; the image model must have image-to-image), **Compare last two** (slider), **Download all**, and a heart to favourite a picture.

## Ask first or Automatic

The shield/lightning switch at the top is the safeguard. **Ask first** (default): nothing is drawn until you press *Generate here*. **Automatic**: a finished card is drawn at once and marked "automatic". Posters and pictures to edit still need the right image model and, for edits, an attached picture; the card tells you what is missing.

## One model at a time

Like ComfyUI, only one model sits in memory. While an image is drawn the chat model is unloaded; it loads again on your next message (the first answer after that is slower). **Free VRAM** unloads both. Settings ▸ Memory lets you keep both loaded if you have plenty of graphics memory.

## Skills

Add skills by dropping a `.skill` file, a `SKILL.md` or a folder on the Skills tab (or pressing the drop zone to browse). A skill is a folder with a `SKILL.md` text file. The bundled skills are short summaries of each model's official prompting page (FLUX.2 klein, Z-Image, Ovis-Image, MOSS-Image, Qwen-Image Edit, Chroma), each showing the **source link and the date it was read**, and whether it is official or community advice (SDXL and FLUX.1 are community practice: no vendor page was read). General skills: Thumbnail brief, Poster with exact text (English, Hindi, Urdu), Extract features from a picture, Edit-instruction rewriter, Negative-prompt helper. You can **add any folder of skills** (Settings ▸ Skills ▸ *Add a skills folder*), write your own, and switch skills on or off per chat with the *Skills* button. Skills are only read as text; nothing in them is ever run.

## Batch Prompt with the chat

Create ▸ Batch Prompt ▸ **Write with chat…**: describe one idea and how many prompts (up to 100). The chat model writes them, you review and edit them, then add them to the list. Nothing is drawn until you start the batch.

## Prompt settings

Generate from chat (Ask first / Automatic), memory mode, context size, answer length, creativity, GPU layers, your standing instructions, the chat-sessions folder, and an optional own llama-server.

## Limits you should know

- Small models (4B) sometimes ignore the card format or a skill. Say "write it as a prompt card" or use the 8B model.
- Hindi and Urdu letters are often drawn wrongly by image models; the *Poster with exact text* skill tells the assistant to leave the text area empty and use the Thumbnail Designer for the letters.
- Picture reading needs a *sees pictures* model. Pictures are shrunk to 1536 px for the chat.
- This feature was tested with a stand-in chat server, not with a real model on a GPU. Speed, answer quality and the engine download should be checked on your computer.

# 10. Pen tablet and pen pressure

**What works.** In the Edit tab, a pen can control **brush size and opacity** by pressure. The program also reads **tilt**, treats the **pen's eraser end** as an eraser when the Brush is active, and uses the pen's high-rate points so fast strokes stay smooth. A mouse is never affected.

**Setup for your tablet**

1. Install the tablet's driver. **Wacom:** tick *Use Windows Ink* in the Wacom Tablet Properties. **Huion / XP-Pen:** tick *Windows Ink* in the driver. Restart the editor afterwards.
2. In the editor open **Edit → Preferences → Pen & Tablet…** (or *Pen settings and test pad…* in the Brush options).
3. Draw on the **test pad**. You should see *Device: pen*, the pressure number changing from about 0.05 to 1.00 as you press, and the line getting thicker. If it always reports **0.50**, the driver is not in Windows Ink mode and no program can read real pressure: fix the driver setting.
4. Choose a **pressure curve**: *Soft* (a light touch gives more), *Linear*, or *Firm* (needs more pressure), or set the sliders yourself. **Minimum pressure** keeps very light touches from disappearing.
5. In the tool options tick **Pen pressure controls size** and/or **opacity**. Opacity pressure *builds up where dabs overlap*, like the standard Opacity Jitter, so a slow light stroke can still look dense.

**Tools that use pressure:** Brush, Eraser, Clone Stamp, Pencil, Dodge, Burn, Sponge, Smudge, Blur, Sharpen, Mixer Brush, History and Art History Brush, Colour Replacement, Background Eraser and mask painting. **Healing, Spot Healing, Patch and Liquify do not use pressure.**

**Honest limits.** The pressure code was tested with simulated pen events, **not with a physical tablet**. Pressure that never reaches the browser layer (an old driver in mouse-emulation mode) cannot be fixed inside the app.

# 11. Edit

## 11.1 Layout

The editor follows the classic layered-editor layout:

- **Menu bar** — File, Edit, Image, Layer, Type, Select, Filter, **AI** (the app's own generative commands), View, Window and Help. The menus nest like the standard: menu → submenu → sub-submenu (for example *Layer › Smart Objects › Stack Mode*, *Type › OpenType › Stylistic Sets*). Hover or click an item with an arrow to open it; **↑ ↓** move, **→** opens a submenu, **←** goes back, **Esc** closes. Items that cannot run right now are greyed out. classic editors commands that this app does not have are **not** in the menus; they are listed, with the reason, in Edit → Search and in Appendix C.
- **Options bar** — Undo/Redo, the active tool's options, Save and Export.
- **Toolbar** (left) — grouped tools; a small triangle means a flyout with more tools in the group. Foreground and background colours are at the bottom.
- **Document tabs** — several documents open at once; each keeps its own zoom and unsaved flag.
- **Canvas** — rulers, grid, guides and a status bar.
- **Docks and panels** (right and bottom) — Layers, Channels, Paths, Masks, Info, Navigator, Histogram, AI Tools, Properties, Adjustments, Color, Swatches, Brushes, Depth Map, Clone Source, Brush Settings, Character, Paragraph, Character Styles, Paragraph Styles, Glyphs, Patterns, Shapes, Tool Presets, Gradients, Notes, Styles, Export. Open any from the **Window** menu.
- **Floating bar** — appears under a selection: type a prompt and press *Generate* (Generative Fill) or *Remove*.

## 11.2 Docking, floating and detaching panels

- **Drag** a panel's tab or title onto another dock to move it; a blue highlight shows where it will land. Drag the thin dividers to resize docks.
- **Float:** press the float button on a panel, drag it out of a dock, or choose **≡ → Float as a window**. Floating panels can be moved and resized and are kept in front when clicked.
- **Detach:** **≡ → Open in its own window** (or the window button on a floating panel) opens it as its **own operating-system window** (useful on a second monitor). It shares live state with the main window. After reloading, a detached panel returns as an in-page floating panel.
- **Collapse to icons:** *Window › Workspace › Collapse Panels to Icons* shrinks the docks to an icon strip; click an icon for a fly-out and **Esc** closes it.
- **Dock everything back:** *Window › Workspace › Dock All Floating Panels*. *Window › Workspace › Lock Workspace* prevents accidental moves. *Window › Workspace › Reset Workspace* restores the default. *New Workspace…* saves a named layout and *Delete Workspace…* removes one. *Window › Arrange* also has *Float Layers Panel* and *Open Layers Panel in Its Own Window*.

*Not included:* tab groups inside a floating window and window-to-window snapping.

## 11.3 Layers, masks and selections

- **Layer types:** image, cut-out, paint, text, shape, fill/adjustment, group and smart object. Add, duplicate, delete, rename (double-click), reorder by dragging, hide, lock, opacity, fill, blend modes, clipping, multi-select with Ctrl/Shift, right-click menu.
- **Masks** are non-destructive: show all, hide all, from selection; paint them with black/white, invert, apply or delete. Vector masks and linked masks are supported.
- **Selections:** all, none, invert, grow, shrink, feather, from path, **Select and Mask**, colour range, subject (AI). Painting is limited to the selection.
- **Layer styles, adjustment layers, smart filters, layer comps** are available from the Layer menu.

## 11.4 Tools

Appendix B lists every tool with its key. Press the letter to pick a tool; **Shift + letter** cycles through the tools in a group. Highlights:

- **Move/Transform (V)** — drag a layer, drag handles to resize, round handle to rotate; Shift keeps proportions, Alt scales from the centre.
- **Selections:** marquee (M), lasso (L), magnetic lasso, **object selection (AI)**, quick selection brush and magic wand (W).
- **Retouching:** Spot healing, Healing, Patch, Red-eye, Clone stamp with Clone Source panel, Content-aware move.
- **Painting:** Brush, Pencil, Mixer Brush (wet edges, dual brush), Eraser family, Gradient, Paint Bucket, Dodge/Burn/Sponge, Blur/Sharpen/Smudge.
- **Pen and paths (P, A):** Bézier paths, anchor tools, path selection, Paths panel with fill, stroke and make-selection.
- **Type (T):** point and paragraph type, vertical type, type on a path, area type, character and paragraph styles, OpenType features.
- **Shapes:** rectangle, ellipse, triangle, polygon, line, custom shapes.
- **Navigation:** Hand (H), Rotate view (R), Zoom (Z).

## 11.5 AI commands (the AI menu)

| Command | What it does | Needs |
|---|---|---|
| **Prompt to Edit** | Change the picture by instruction. | An editing-capable model. |
| **Generative Fill** | Paint a selection, type what should appear. | An Image-to-Image model. |
| **Generative Expand (Outpainting)** | Enlarge the canvas and fill the new area. | An Image-to-Image model. |
| **New Background / Image Layer…** | Generate a background behind a cut-out. | An Image-to-Image model. |
| **Edit with References** | Edit using up to four reference pictures. | FLUX.2 klein. |
| **Image to Image** | Restyle the active layer. | Any Image-to-Image model. |
| **Upscale (2×–8×, tiled)…** | Enlarge with Real-ESRGAN. | The upscaler (Models page). |
| **Live Painting…** | Paint and see the AI redraw as you go. | A fast model (klein, Z-Image Turbo). |
| **Remove Background** | Cut the subject out as a layer mask. | IS-Net or U²-Net helper. |
| **Select Subject** | Select the main object. | SAM helper. |
| **Blend It In…** | Match colour, blend edges and add a shadow so a cut-out sits in its new background. | None. |
| **Selection → AI Area / Clear AI Area** | Turns the current selection into the *AI area* that the AI commands redraw; *Clear AI Area* removes it. | A selection. |

**How Remove and Generative Fill work (v42).**

- **Remove it** is a *content-aware fill*: it rebuilds the selected or painted area from the pixels around it (PatchMatch), like Photoshop. It needs **no AI model** and is fast. The old object cannot come back, because no model is involved. Tick **Polish the removal with AI** if you also want a light model pass (needs the image engine).
- **Change it / Generative Fill** first clears the area the same way, so the model does not copy the old object, then paints your prompt into it at a high strength (at least 0.8). The app adds "seamlessly blended, same lighting, perspective and colour" to your words, and afterwards matches the colour and brightness of the new pixels to the pixels just outside the area, so there is no visible edge. Only the painted area changes.
- Tips: paint a little beyond the object (use **Grow mask** 8 to 16 px) so its edge and shadow are included. Describe only what should be there ("a glass of water on the table"), not what to remove. For small areas the result depends on the model; run it again for another seed.
- Limits: content-aware fill repeats textures. It cannot invent a new object, and a large hole in a complex scene may look repetitive. Use Change it with a prompt for that. These improvements are tested with a mocked engine only; real results depend on your model and are not yet verified on a GPU.

## 11.6 Editor helper models

Downloaded once from the Models page, checked by SHA-256, run on the CPU inside the app, nothing uploaded.

| Helper | Download | Used for | Licence |
|---|---|---|---|
| SAM ViT-B (quantised) | 108 MB | AI object select | Apache-2.0 |
| U²-Net-P | 4.6 MB | Fast background removal | Apache-2.0 |
| IS-Net general use | 179 MB | Best-quality background removal | Apache-2.0 |

Expect roughly 3–10 s for background removal and 10–40 s for the first AI selection on a normal CPU (estimates from the build notes, not guarantees). **Depth maps** (Depth Anything V2 Small, Apache-2.0) are supported; there is no automatic download because the ONNX file's size and checksum could not be verified, so you supply the file.

## 11.7 Saving and exporting

**Save project** writes an editable `.lasproj` (layers, masks, text, paths). **Export** to PNG, JPG, TIFF, GIF, BMP, PDF and PSD (layers, masks and type are mapped where PSD allows). **Save to gallery** puts a copy in the Gallery. **Recover unsaved work:** the editor writes a recovery copy every few minutes (File → Preferences → File Handling sets the interval); after a crash it offers to restore it.

## 11.8 Search, Help and preferences

**Edit → Search…** (**Ctrl+F**) finds any command by name, including the ones that are *not planned*, with the reason. **Help** holds Keyboard Shortcuts, the Model manager, Model licences, Diagnostics and About (the old Tool Reference, Documentation and Menu Catalogue pages were removed; this guide replaces them). Edit › Preferences holds Units & Rulers, Guides/Grid/Slices, File Handling, Pen & Tablet and more; items the app does not implement are listed as *not planned* with the reason (Appendix C).

## 11.9 Keyboard shortcuts

Shortcuts follow the common convention where the tool or command exists. Rebind any key in **Edit → Keyboard Shortcuts**. Common ones: **V** move, **M** marquee, **L** lasso, **W** selection tools, **C** crop, **B** brush, **E** eraser, **T** type, **P** pen, **H** hand, **Z** zoom, **Ctrl+Z / Ctrl+Shift+Z** undo / redo, **Ctrl+T** free transform, **Ctrl+D** deselect, **Ctrl+Enter** generate, **Space** drag to pan.

# 12. Where your files are

- Pictures: the **Gallery** (inside the app's data folder), and batches also in `Pictures/Local AI Image Studio/Batches/`.
- Models and engine: the folder shown in **Settings → Environment → Storage**.
- Editor projects: wherever you save the `.lasproj`.
- Generation settings are embedded in every PNG.

# 13. Troubleshooting

| Problem | What to do |
|---|---|
| "Not enough memory" | Settings → Environment → Memory mode → *Low memory*, or download the Q4 version, or lower the size to 768. |
| Engine will not start | Settings → Environment → reinstall with the *GPU (Vulkan)* or *CPU only* build; update the graphics driver. |
| Downloads slow or stuck | Settings → Environment → *Test connection* explains what is blocked (DNS, firewall, proxy, certificates). Try `HF_ENDPOINT`. |
| Hindi/Urdu letters wrong in a picture | Use the Thumbnail Designer with **Sharp text**. |
| Pen has no pressure | Chapter 10: enable Windows Ink and check the test pad. |
| Pictures too slow | Use a distilled model (klein 4B, Z-Image Turbo), 768 size, 1 image at a time. |
| Batch stopped | Three failures in a row stop it; read the red message on the failed card, fix it, press **Resume**. |

# 14. Rules, licences and limits

- **Licences.** Only models whose licence was checked are listed. All listed models are **Apache-2.0 or OpenRAIL++ with commercial use allowed**. The Models page shows each licence and its conditions. Non-commercial models were removed. You are responsible for what you create: do not make sexual content involving minors or realistic images of real people without consent, and follow your local law. Community models without a content filter (for example the *Uncensored* builds) exist; use them responsibly.
- **Third-party software** and its licences are listed in `NOTICES.md` and *Help → About*.
- **Not built (the program does not pretend otherwise):** video; macro recording (Actions are fixed built-in workflows); Lab and 16-bit editing; OpenEXR; WebGPU acceleration; artboards (waiting for the owner's decision); Select → Sky; the Colour Lookup table export; the full classic editors menu is mirrored, and each item that is not built is marked *not planned* with a reason in Appendix C.
- **Accessibility.** Checked with an automated tool (axe-core) on every page; not tested with real screen readers.
- **Known limits.** Detached panel windows have not been exercised in the packaged Electron app on real machines. Pen pressure was tested with simulated events only. Vendor help pages could not be read while building, so classic editors behaviour was matched from general knowledge, not from the vendor's documents. The app uses no vendor assets or names.

*Developed by Moni Visual Pro.*

## Shared model folders (v35)

Models no longer need a private copy of every file. New downloads go into folders like ComfyUI uses inside your models folder: `diffusion_models`, `checkpoints`, `vae`, `text_encoders` and `llm`. Each model keeps only a small list of the files it needs, so a VAE or text encoder that three models use is stored once. Deleting a model removes a shared file only when no other model needs it.

Models you installed earlier keep working. Open **Models** and press **Organise now** to move them into the shared folders (identical files are merged, which frees disk space). **Undo** puts everything back. Loaded models are unloaded first.

Where should the folder live? Not inside `C:\Program Files`: that folder is for the program itself, normal users cannot write to it, and updates or uninstalling can wipe it. Put models on your biggest drive, for example `D:\AI\Local AI Image Studio\models`, and choose it in Settings > Model files. `C:\ProgramData` is shared by all Windows users and works too, but it fills your system drive; the default (your user app-data folder) is fine for small setups.

## Add your own models (v36)

**Settings > Models > + Add my own model** now has a box for every part: checkpoint, or diffusion model plus VAE, text encoder, vision encoder, CLIP-L, CLIP-G, T5-XXL and a tokenizer file. Choose how the files are added:

- **Copy into the shared folders** (default): the app copies each file into `diffusion_models`, `vae`, `text_encoders` and so on. Your originals stay.
- **Move**: same, but each original is removed only after its copy is checked. Saves disk space.
- **Keep files where they are**: nothing is copied; do not move or rename the files later.

A file that is already in the shared folders is reused, so adding a second model with the same VAE costs no space. If a different file has the same name, the new one gets `__2`. There is a progress bar and a **Cancel import** button; a cancelled or failed import leaves nothing half-done. Removing an imported model deletes its files only if no other model uses them. Tokenizer files stay in the model's own folder (GGUF text encoders carry their own tokenizer, so most people leave this empty).

**Model descriptions folder.** The button next to it opens `<models>/catalog.d`. Put a `.json` file there that describes a downloadable model (same fields as the built-in list: repo, files, defaults, licence) and it appears in the list after the next refresh, no app update needed. Files with mistakes are listed on the Models page with the reasons and skipped. Built-in models cannot be replaced.

## LoRA files (v37)
LoRAs are small add-on files that change a picture's style. They work on the **Create** tab (Advanced > LoRA), up to four at once, with a strength from −1 to 2. They are not used in the Prompt tab chat.

- **Where to put them:** `<your models folder>\loras`. Use **Open loras folder** in the LoRA panel, paste your `.safetensors` files, and they appear under "Found in your loras folder" with a **Use** button.
- **Add LoRA file…** copies the file you pick into that same folder, so every LoRA lives in one place.
- A LoRA must match the model family it was trained for (an SDXL LoRA will not work on a FLUX model). If the engine rejects the request, the message says so.

## Long chats in the Prompt tab (v37)
Each chat model has a *Context size* (Prompt settings). Pictures and long histories use a lot of it. The app now trims the oldest messages and pictures to fit and tells you when it did. If you often hit the limit, raise **Context size** (for example to 16384); it needs more memory.

## Adding your own editing model, e.g. Qwen-Image Edit (v37)
In **Settings > Models > Add my own model**, tick **This model edits pictures by instruction** and set how many pictures it accepts. Image to Image then offers *Edit by instruction* for it. For Qwen-Image Edit also add its vision encoder (the mmproj file) under *Separate parts*. Models you already added: tick **Edits by instruction** on the model's card. Names containing "Qwen" automatically get the flow-shift setting the Qwen engine needs.

## One workspace folder (v37)
**Environment > Workspace folder** lets you pick one folder (for example `E:\Local AI Image Studio`) that holds `models`, `Output`, `data\chats` and `runtime` (the engines). You first see what would be copied and how big it is. **Copy my files, then switch** copies and never deletes the originals, so you can go back with **Use default folders**. Folders you set one by one under Storage still win. Engine folders switch immediately; an engine installed in the old place keeps working until you copy it.

## Engine versions and rollback (v37)
When you install a new engine build the previous one is kept. **Installed versions** (under each engine) lists them: **Use this** switches back instantly with no download, **Delete** frees the space. At most two builds are kept.

## Health check (v37)
**Environment > Health check** reads your graphics card, driver, memory, engines and free disk space and says what to fix. It changes nothing by itself. The minimum NVIDIA driver figures (527.41 on Windows, 525.60 on Linux for CUDA 12) are from NVIDIA's CUDA 12.0 release notes as I know them and have not been re-checked online.

## Add a model from a link (v39)
**Settings > Models > Add my own model > From a link.** Paste a Hugging Face page (`https://huggingface.co/owner/model`, or just `owner/model`), a GitHub repository or release page, or a direct link to a `.gguf` / `.safetensors` file, then press **Look up**.
1. The app lists the model files behind the link, with sizes, and guesses what each one is for (main model, VAE, text encoder, vision encoder, tokenizer). Change any guess in the list, and untick what you do not need. Each job can have only one file, and one file must be the main model.
2. **Add to my models** puts the model in your Models page. Nothing is downloaded yet.
3. Press **Download** on its card. Files are fetched with several connections at once, with a progress bar, speed, time left and resume, and go into the shared folders.

Notes: GitHub files stored with Git LFS show their size only when the download starts. Only the `main` version of a Hugging Face repository is downloaded. Licences are not known automatically: the model is marked "check the licence", with a button that opens its page. Your Hugging Face token (Settings) is only ever sent to Hugging Face. LoRA files are not models: put them in the loras folder.

## Plan mode: many prompts at once (v39)
Ask for a number ("write 120 prompts about lighthouses"). The answer appears as a numbered list you can search, copy (one or all), save as a `.txt`, or put into the message box. If the chat model reaches its length limit, **Keep writing** continues from the next number. Batch Prompt's "Write prompts with chat" now accepts up to 500, written 20 at a time so nothing is cut off. A larger **Context size** (Prompt settings) lets one answer hold more prompts.

## 3D camera angle (v40)
In **Create > Image to Image > Edit by instruction** a **3D camera angle** box appears. Your picture stands in a small 3D scene and a camera orbits it:

- **Drag** the scene: left/right turns the camera around your subject (direction), up/down raises or lowers it (height). The mouse **wheel** moves it closer or further away. You can also click one of the glowing dots (the eight directions F, FR, R, BR, B, BL, L, FL, or the four height stops).
- Prefer the keyboard? Click the scene, then use the **arrow keys** (direction and height) and **+ / −** (distance). Or use the three drop-down lists under the scene.
- The camera always lands on one of the **96 poses** the *Multiple Angles* LoRA was trained on (8 directions x 4 heights x 3 distances). The app writes the matching phrase, for example `<sks> front-right quarter view elevated shot close-up`, at the start of your instruction. Your own words after it are kept.
- Moving the camera switches the **Multiple Angles LoRA** on at strength 0.90 if its file is in your loras folder. If the file is missing, a **Download** card appears in the camera box: one click fetches it from Hugging Face into your loras folder (`qwen-image-edit-2511-multiple-angles-lora.safetensors` from `fal/Qwen-Image-Edit-2511-Multiple-Angles-LoRA`, Apache-2.0, about 295 MB; for FLUX, `flux-multi-angles-v2-72poses-comfy.safetensors`, about 333 MB) and switches it on. A file you renamed is still found if its name contains "multiple angles" or "multi-angles". Use the Qwen file with the **Qwen-Image-Edit-2511** model.
- **FLUX camera LoRA:** the box also supports the *FLUX.2 Multi-Angles v2* LoRA (`lovis93/Flux-2-Multi-Angles-LoRA-v2`, files `flux-multi-angles-v2-72poses-comfy.safetensors` / `...-fal.safetensors`). Use the **Camera LoRA** list: Automatic looks at the LoRA you picked, then at which camera LoRA is in your loras folder, then at the model name. FLUX has nine heights (eye-level 0 degrees up to overhead 75 degrees) instead of four. Strength 0.8 to 1.0 is recommended on its page. Its page says FLUX.2-dev as the base model (the metadata says FLUX.1-dev, so check the model page if the result looks wrong), lists 72 poses but names 8 directions x 9 heights x 3 distances (216), so some combinations may be weaker than others.
- **Swap left and right** is there because the model card does not say which side "right" means. If a result looks mirrored, tick it.
- The scene is a controller, not a preview: it does not render your picture from the new angle. The model does that when you press Generate.

## LoRAs everywhere (v40)
The **LoRA add-ons** panel is now visible in Text to Image, Image to Image (also while you **Expand** a picture or **Change an area**, for example with an outpaint LoRA) and in **Batch Prompt**. It now has **four drop-down lists** (LoRA 1 to 4). Each list shows every LoRA in your loras folder plus the files you added by hand; pick one, tick the box to use it and move the slider for its strength (-1 to 2). The same file can only be in one list. Click the **LoRA add-ons** header to collapse or expand the four lists (a collapsed LoRA stays in use, and the header lists what is on). Your choices are remembered. **Add LoRA file...** copies a file into the loras folder and puts it into the first free list.

## Batch: start from my pictures (v40)
**Batch Prompt > Plain images** has a tick box **Start from my pictures**. Tick it, choose many pictures at once, write one instruction for all (or give single pictures their own), set the strength, pick a model and LoRAs, and press Start. Each picture is redrawn image to image and keeps its shape. (Untick it for normal text-to-image batches. Posters & thumbnails stay a separate type.) Results go to the gallery and the numbered batch folder like every other batch. The pictures live in memory: after a restart the list is empty and you add them again. This batch does not use "edit by instruction".

## New name and logo (v40)
The software is now **ImgSea | Local AI Image Studio**. Your settings, models and chats are kept: the program's data folder name did not change.

## Wider side panels (v40)
Like the gallery in the Prompt tab, the left panels can now be made wider or narrower for a bigger view: the **chat list** (Prompt), **Create** (Text to Image / Image to Image), **Thumbnail Designer** and **Batch Prompt**. Drag the thin edge of the panel (it lights up blue when you point at it), or click the edge and use the left/right arrow keys (Shift for bigger steps). Double-click the edge to go back to the normal width. The width is remembered.

## Character sheets (v40)
**Create > Text to Image** and **Create > Image to Image > Edit by instruction** have a **Character sheet** box. Give one picture (Edit by instruction) or describe the character in the prompt box, choose what the sheet shows (front/side/back turnaround, three-quarter view, face close-ups, expressions, action poses, outfit details, colour palette), a style and a plain background, and press **Write the character sheet prompt**. It writes the prompt, picks a wide 3:2 canvas so nothing is cropped, and, if a LoRA with "character sheet" or "turnaround" in its file name is in your loras folder (for example your FLUX Krea character-sheet LoRA), switches it on at 0.90. If the LoRA page lists trigger words, type them in the box; they are placed first. Pressing the button again rewrites the prompt from the same idea; typing new words in the prompt box makes them the new character. Labels are off by default because most models misspell them; add names later in Thumbnail Designer.

The Prompt tab also has a bundled skill, **Character sheet from one picture or one idea**: attach a picture or describe a character in the chat and the assistant writes the sheet prompt for you.

## Removing skills (v40)
Every skill in **Prompt settings > Skills** has a **Remove** button. Skills you added are deleted. Skills that come with the app, or from a folder you linked, cannot be deleted from inside the app, so they are hidden; a line at the bottom of the list shows how many are hidden and **Restore removed skills** brings them all back.

## Chat engine: NVIDIA CUDA 12 and CUDA 13 (v40)
llama.cpp changes which NVIDIA builds it publishes. The installer now knows both "NVIDIA GPU (CUDA 12)" and "NVIDIA GPU (CUDA 13, needs a very recent driver)". With "Recommended" it tries CUDA 12, then CUDA 13, then Vulkan, then CPU, and uses the first one the newest release really contains. If you pick one by hand and the release does not have it, pick another build in the list.

## Models you already have (v41)
ImgSea marks a model as installed only when it knows where every file is. Models you downloaded yourself, or copied into the models folder, used to show a Download button anyway. Now:
- **Automatic.** Each time you open **Models**, the app looks through your models folder (and any folder you added before) for the files each catalog model needs, matched by file name, for example `flux2-vae.safetensors`, `Qwen3-4B-Q4_K_M.gguf`, `sd_xl_base_1.0.safetensors`. Models it recognises become **installed** and a message tells you which. ComfyUI-style sub-folders (`diffusion_models`, `vae`, `text_encoders`) are searched too.
- **Another folder.** Press **Find models I already have**, pick a folder (for example `D:\Downloads\models`), look at the list, press **Use them**. The folder is remembered.
- **Nothing is copied, moved or deleted.** The app only writes a small marker file into `<models>/<model name>/`. Removing such a model from the list only forgets it; your files stay. A removed model is not brought back by the automatic scan, but it is offered again if you use the button.
- **Limits.** Matching is by file name, so a renamed file is not recognised (use **+ Add my own model** for those). Loose names such as `...-Q8_0.gguf` must contain the model name. A model with an unfinished download is left alone: open its card and press Download to finish it. If you moved or renamed a file later, the model shows as incomplete again.

## Checking for updates (v41)
When a newer version exists, an **Update** button appears in the top bar. Click it to read what is new, see the file name, size and checksum, then **Download in the app** (shown when the update has a published checksum: the file is saved in your temporary folder, its SHA-256 is checked, and nothing starts until you press **Install and restart**), **Download in browser**, **View Release Notes**, or **Skip this version**. With **Download updates automatically** on (default; in **Environment > Updates**) the app downloads a newer update by itself in the background when it has a published checksum, retries after a network drop (waits of 5 s, 20 s, 1 min, 3 min), checks the SHA-256 and then shows an **Update ready** card with **Install and restart** and **Later**. It never installs or closes the app on its own; with the switch off you use the manual download button. The app asks both update servers and uses the newest answer; if they disagree about the installer checksum the in-app download is switched off and a warning is shown. On Windows the setup program starts and the app closes; on macOS the disk image opens (drag the app over the old one); on Linux the AppImage is replaced and started. The app looks quietly at start-up (at most every 12 hours, nothing happens when offline) and you can press **Check for updates** in **Environment > Updates** any time. There you can also switch the start-up check off, include pre-releases, or use your own address (**Reset** goes back to the standard one). The app never downloads or installs anything itself.

## Starting and building on macOS and Linux (v41)
Open a terminal in the project folder and run `./START-HERE.sh` to start the app (it installs what is missing the first time; Node.js 20 or newer is needed). `./build.sh` builds an installer into `output/mac` or `output/linux` (macOS on a Mac, Linux on Linux). If the window does not open on Linux, try `IMGSEA_NO_SANDBOX=1 ./START-HERE.sh`. These scripts were checked for syntax only; they were not run on a Mac or Linux desktop.

## Build a model from parts (v41)
In **Models** press **+ Build a model from parts**. The window has two steps.
1. **Parts.** Each part (Diffusion model or Checkpoint, VAE, Text encoder / LLM, Vision encoder, CLIP-L, CLIP-G, T5-XXL, Tokenizer) has its own link. Paste a Hugging Face (or GitHub / direct) link, press **Look up**, and tick the files to offer. Parts can come from different repositories. For the diffusion model you can tick several quality files, for example **Q4** and **Q8** (same repository only), and pick which one is the default. On the model's card, **Download** then lets you choose Q4 or Q8.
2. **About the model.** Name, model page link, licence name and link, **Commercial use OK / Non-commercial only / Not sure yet** (not sure is stored as non-commercial), a short description, **Edits pictures by instruction** (gives the Edit tag), steps, guidance and extra tags.

Files you already have on your computer still go through **+ Add my own model**. The licence information is what you type: the app cannot verify it, so read the model page. Whether the engine can run a model is not checked until you load it.

## Resources window, GPU memory limit, per-model steps and download by hand (v0.0.3)

**Resources window.** In the top bar, next to *Free VRAM* and *Unload all*, the pulse icon opens a small window. It shows RAM, GPU memory, CPU and disk space, plus the models loaded right now (image engine and chat engine) with the RAM and GPU memory each one uses. GPU numbers come from `nvidia-smi`, so they appear for NVIDIA cards only; on other cards the window says so instead of guessing. The window refreshes every 2 seconds while open.

**GPU memory limit.** The *GPU memory limit* slider is a budget, not a hard cap. Example: on a 16 GB card, set 14 GB and 2 GB stays free for Windows and other apps. An image model that does not fit in the budget starts in low-memory mode (offload to CPU, tiled VAE); the chat engine puts fewer layers on the GPU. A program cannot cap RAM, so RAM is only shown. *CPU threads* sets how many threads the engines use. 0 means no limit.

**Model names while generating.** The Prompt tab shows *Image model: <name>* in the progress area, and the chat model's name while it loads and thinks.

**Steps and CFG per model.** The Prompt tab uses the steps, CFG and sampler you last used for that image model in the Create tab (or the model's own defaults if you never changed them). The chat model no longer forces 40 steps on every model.

**Chat engine, download by hand.** Settings ▸ Environment ▸ *Chat engine* has an expandable section *Download by hand*. Its buttons open the newest official llama.cpp download for CUDA 12, CUDA 13, Vulkan, CPU or Metal (NVIDIA needs the extra CUDA runtime zip too). Then: press *Open folder*, extract the zips into one new folder inside it, press *Locate llama-server* and choose `llama-server(.exe)`. *Stop using my own* returns to the automatic engine.

## The new Prompt tab (v0.0.3)

**Picture first.** A finished picture appears large in the conversation. The prompt that made it folds into *Prompt used (you can edit it)*. Under the picture is a row of icons (hover for names): *Change this picture* (attaches it to the message box, then type what to change), *Change an area*, *Vary* (subtle / strong), *Enhance +detail*, *Draw again*, *Compare last two*, *Download all*, *Save prompt* and *More* (Open in Create, Thumbnail Designer, Edit, Copy prompt). New installs draw straight away (Automatic); the shield icon in the message box switches to *Ask first*.

**Change an area.** The brush icon opens the picture. Paint over the part to change, write what should be there, press *Change painted area*. Only that part is redrawn. It needs an image model that supports Image to Image; the dialog says so when the chosen model cannot.

**Several pictures.** Attached pictures are numbered *Image 1*, *Image 2*… and a helper offers ready sentences (swap, blend, place, copy the style, change the outfit). Write "image 1" and "image 2" in your message. How many pictures are used depends on the model (Qwen-Image Edit 3, FLUX.2 klein up to 10).

**Starting tiles.** On an empty chat you see 12 tiles: Thumbnail, Poster with text, Product shot, Logo, Sticker, Character sheet, Restore an old photo, Change the background, Change the outfit, Remove something, Blend two pictures, Photo to figurine. A tile fills the message box (and the shape); tiles that need a picture open the picture chooser. Tiles that edit pictures are grey, with the reason, until an editing image model is chosen.

**Mixture-of-experts chat models.** A chat model whose file is a mixture-of-experts (MoE) model shows an *MoE* badge. When it does not fit the GPU memory (or your GPU memory limit), the app keeps all layers on the GPU but leaves the experts of some layers in normal RAM (llama.cpp option `--n-cpu-moe`). You need about as much RAM as the file size (Qwen3 30B-A3B Q4_K_M: 18.6 GB file, about 24 GB RAM). The split is an estimate; if loading fails with an out-of-memory message, lower the context size in Prompt settings. MoE *image* models are not supported.
