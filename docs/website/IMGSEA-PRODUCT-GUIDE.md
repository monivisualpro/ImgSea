# ImgSea | Local AI Image Studio

## <span style="color: #2774FC;">Make posters and thumbnails with real text, on your own computer</span>

ImgSea is a private desktop app for Windows, macOS and Linux. It draws pictures with local AI models, adds sharp, correctly spelled text for posters and YouTube thumbnails, and has a layered editor for finishing touches. Your prompts and pictures stay on your computer.

![ImgSea Prompt tab with chat, picture cards and gallery](https://drive.google.com/uc?export=view&id=1-6HDrEEQGRY7diA_jGa9OEvsOmBDOxgi)

:::download
text: Windows Installer (.exe)
url: https://github.com/monivisualpro/ImgSea/releases/download/v0.0.0/ImgSea-Local.AI.Image.Studio.v0.0.0.exe
style: capsule
color: #2774fc
textColor: #ffffff
icon: download
size: large
align: center
:::
:::download
text: macOS Apple Silicon (.dmg)
url: https://github.com/monivisualpro/ImgSea/releases/download/v0.0.0/ImgSea-Local.AI.Image.Studio.macOS-arm64.v0.0.0.dmg
style: capsule
color: #2774fc
icon: download
:::
:::download
text: macOS Intel (.dmg)
url: https://github.com/monivisualpro/ImgSea/releases/download/v0.0.0/ImgSea-Local.AI.Image.Studio.macOS-x64.v0.0.0.dmg
style: capsule
color: #2774fc
icon: download
:::
:::download
text: Linux AppImage (.AppImage)
url: https://github.com/monivisualpro/ImgSea/releases/download/v0.0.0/ImgSea-Local.AI.Image.Studio.Linux-x86_64.v0.0.0.AppImage
style: capsule
color: #16a34a
icon: terminal
:::
:::download
text: All releases and checksums
url: https://github.com/monivisualpro/ImgSea/releases/latest
style: outline
color: #2774fc
icon: package
target: blank
download: false
:::
:::download
text: User Guide (.pdf)
url: https://github.com/monivisualpro/ImgSea/raw/main/docs/SOFTWARE_GUIDE.pdf
style: outline
color: #ff073a
icon: file
:::

> **Note:** The installers are not code-signed yet. Windows SmartScreen or macOS Gatekeeper may warn the first time you open them. Compare the file with `SHA256SUMS.txt` on the release page if you want to be sure.

## <span style="color: #2774FC;">Key Features</span>

| Feature | What it does |
|---|---|
| Text to Image | Write a prompt, choose a model, shape and size, and generate. |
| Image to Image | Restyle, edit by instruction, change one area, or expand a picture. |
| Thumbnail Designer | Templates, a drawn background, then editable text layers in English, Hindi, Urdu and Arabic. |
| Edit tab | Layers, masks, history and AI tools such as Remove Background and Inpainting. |
| Prompt tab | A local chat model writes and improves prompts, reads your pictures and can draw for you. |
| Gallery | Every picture with its prompt and settings, ready to reuse, edit, upscale or add text to. |
| Models | See size and licence first, then download. Use models you already have. |
| Memory buttons | Two icons in the top bar free the graphics-card memory or unload all models. |
| Works offline | No account. Downloading a model or engine needs the internet once. |

## <span style="color: #2774FC;">System Requirements</span>

- Windows 10/11 (64-bit), macOS, or Linux (x86_64).
- A graphics card with **8 GB or more of VRAM** is recommended for the larger models. Smaller models and the CPU path work, but slowly.
- Free disk space: models are large (several GB each). The Models page shows the size before you download.

## <span style="color: #2774FC;">Getting Started</span>

### <span style="color: #FFB020;">Step 1. Install and open the app</span>

Run the installer (Windows), open the `.dmg` and drag ImgSea to Applications (macOS), or make the `.AppImage` executable and run it (Linux).

### <span style="color: #FFB020;">Step 2. Install the image engine</span>

Go to **Settings > Environment**. Press **Check my setup** to see your graphics card, driver and free space. In **Image engine**, install the build that matches your computer (NVIDIA CUDA, Vulkan or CPU). It is one small download. No Python is needed.

![Environment page with updates, health check and engines](https://drive.google.com/uc?export=view&id=1scQSb_mqAMf1IMO9aPuIETKEoQQsHhPj)

### <span style="color: #FFB020;">Step 3. Download a model</span>

Open **Settings > Models**. Each card shows the size, tags and licence, including whether commercial use is allowed. **FLUX.2 [klein] 4B** is a good first choice. Press **Download**; downloads resume if they stop. If a model says it needs permission, add a free Hugging Face token in **Environment**.

![Models page with downloadable model cards](https://drive.google.com/uc?export=view&id=1z0qEedpwtlK41lY_1XAXd12ove2WOOnK)

> **Already have models?** Press **Find models I already have** and pick the folder. ImgSea adds them without copying. **Build a model from parts** joins a separate diffusion model, VAE and text encoder.

## <span style="color: #2774FC;">Tutorial: Your First Picture</span>

### <span style="color: #FFB020;">Text to Image</span>

1. Open **Create > Text to Image**.
2. Choose your model.
3. Describe the picture in **Prompt**. Say who or what is in it, the place, the light and the mood.
4. Pick a shape (for example 1:1, 16:9 or 9:16) and a size.
5. Press **Generate**. Your pictures appear in the **Recent** strip. Click one to enlarge it.

![Create tab, Text to Image](https://drive.google.com/uc?export=view&id=1F4FUNQBfbYKAblnYmsss3PiTgA2csh6k)

Use **Negative prompt** for things you do not want, **LoRA add-ons** for styles or characters, and **Prompt history** to bring back an earlier prompt.

### <span style="color: #FFB020;">Image to Image</span>

Open **Create > Image to Image**, add a picture and pick a mode: **Restyle**, **Edit by instruction**, **Change an area** or **Expand picture**. Describe the change in plain words, such as "make it night". Some models take up to three pictures at once; call them "image 1", "image 2" and so on in your instruction. Use **Before | After** to compare.

![Create tab, Image to Image with 3D camera angle](https://drive.google.com/uc?export=view&id=14I0rJhlSlLe-QZrALd6p-CgWMB33XsNp)

> **Tip:** the **3D camera angle** panel uses a Multiple Angles LoRA. If you do not have the file yet, press **Download** in the panel. Choose a direction, height and distance, then Generate.

## <span style="color: #2774FC;">Tutorial: Thumbnails and Posters with Text</span>

### <span style="color: #FFB020;">Step 1. Design the picture</span>

Open **Create > Thumbnail Designer**. Choose a **Template** or a **Format** (for example YouTube thumbnail 1920x1080), describe the scene, and pick a **Look**. Add a person or reference photo if you want the same face. Choose how the text is made:

| Option | Best for |
|---|---|
| Sharp text (recommended) | The app draws your words on top of the picture, so they are always crisp and spelled right. Works for any language. |
| Let the AI draw it | The model draws short English words inside the picture. It can misspell, so use **Check spelling in the picture (OCR)**. |

Press **Generate background**.

![Thumbnail Designer, design step](https://drive.google.com/uc?export=view&id=14kedhF5Ie4luXsMo-S7WjJzNgOG_2A8n)

### <span style="color: #FFB020;">Step 2. Add the text</span>

Switch to **2 - Text**. Add **Title**, **Subtitle**, **Badge** or **Footer** layers, then type. Wrap words in `*stars*` to colour them with the accent colour. Pick fonts and colours from the **Brand kit**, and add your logo. ImgSea detects the script and direction, so Hindi, Urdu and Arabic are drawn correctly. When you are happy, use **Save to gallery**, **Export PNG**, **Export JPG** or **Upscale**.

![Thumbnail Designer, text step with an Urdu title](https://drive.google.com/uc?export=view&id=1DUjUgNQijWsg_PI_HFy_CjL8EOd5_Pa3)

## <span style="color: #2774FC;">Tutorial: Prompt Tab (Chat)</span>

The **Prompt** tab is a chat with a local language model. Describe an idea, or drop in a picture, and it writes a full prompt for your image model. Each answer is a card with buttons: **Generate here**, **Draw again**, **Open in Create**, **Thumbnail Designer**, **Edit**, **Copy** and **Save prompt**.

- Use **Plan** to approve each step, or **Agent** to let it work on its own.
- Type `/` in the message box for attachments, skills and gallery pictures.
- Drag a picture from the gallery panel on the right into the box to ask for changes to it.
- Quick chips such as **Shorter**, **More detail** and **Add title text** rewrite the last prompt.

Install the chat engine once in **Environment > Chat engine**, and download a chat model in **Settings > Models**.

![Prompt tab](https://drive.google.com/uc?export=view&id=1-6HDrEEQGRY7diA_jGa9OEvsOmBDOxgi)

## <span style="color: #2774FC;">Tutorial: Gallery and Picture Viewer</span>

Click any picture to open the viewer. It shows the prompt, the model, steps, seed and time, and offers these actions:

| Button | Result |
|---|---|
| Reuse settings | Load the same prompt and settings in Create. |
| Edit this image | Change the picture with an instruction. |
| Add text (poster / thumbnail) | Open it in the Thumbnail Designer. |
| Open in Editor | Open it with layers, masks and AI tools. |
| Generate depth map, Create mask | Make a depth map or a cut-out mask. |
| Upscale (2x to 8x) | Make it larger and sharper. |
| Regional prompts, Make seamless tile | Different prompts per area, or a tile that repeats. |
| Copy prompt, Favourite, Save as, Show in folder, Delete | Everyday actions. |

![Picture viewer with actions](https://drive.google.com/uc?export=view&id=1Sz6qmhizOlmx4THQ1y57A4YbaUIb977E)

## <span style="color: #2774FC;">Tutorial: Edit Tab</span>

The **Edit** tab is a layered editor. Use the tools on the left, layers and history on the right, and your gallery at the bottom. Open **AI Tools** for:

- **Remove Background:** cuts out the subject as a layer mask, so nothing is destroyed.
- **Object Selection:** click to select an object.
- **Inpainting:** paint over an area, then **Remove it** or **Change it**.
- **Outpainting** and **New Background / Image Layer**.

Press **Export** when you are done.

![Edit tab with layers and AI Tools](https://drive.google.com/uc?export=view&id=1ozosAkltzrsVse_MMlap6cedVt8DQD1P)

## <span style="color: #2774FC;">Settings: Models, Environment, About</span>

The last top tab is **Settings**. It has three sections: **Models** (download and manage models), **Environment** (engine, health check, storage, updates) and **About** (the app version, who made it and useful links).

## <span style="color: #2774FC;">Updates</span>

In **Settings > Environment > Updates**, ImgSea can check quietly when it starts, at most every 12 hours. If a newer version exists, an **Update** button appears at the top. Nothing downloads or installs on its own: you read what is new, then choose **Download Update**. You can also press **Check for updates** at any time, or skip a version.

## <span style="color: #2774FC;">Troubleshooting</span>

| Problem | What to try |
|---|---|
| Windows or macOS shows a warning | The installers are not code-signed yet. Choose **More info > Run anyway** (Windows) or right-click > Open (macOS). |
| Generating is very slow | Use a smaller model or size, or install the CUDA or Vulkan engine in **Environment**. |
| A download needs permission | Add a free Hugging Face token in **Environment**. |
| Not sure what is wrong | Press **Check my setup** in **Environment**. It only reads, and changes nothing. |

> **Licences:** the app's own code is MIT. AI models are not included, and each keeps its own licence. The Models page shows it before you download, so check whether commercial use is allowed.

Developed by **Moni Visual Pro**.
