<div align="center">

# Mirror

### See it on you.

**A free, local AI fitting-room preview from your webcam and a clothing photo.**

No subscription. No paid API. Your camera frames and garment image stay on your laptop.

<img src="assets/screenshots/01-first-ai-preview.jpg" alt="Mirror showing an AI try-on preview" width="900">

<br>

![Windows](https://img.shields.io/badge/Windows-10%20%2F%2011-0078D4?logo=windows&logoColor=white)
![Local AI](https://img.shields.io/badge/AI-local-9BCB54)
![GPU](https://img.shields.io/badge/NVIDIA-RTX%204050-76B900?logo=nvidia&logoColor=white)
![Cost](https://img.shields.io/badge/price-free-2E8B57)

</div>

---

## What it does

Mirror takes a frame from your webcam and uses the open-source **FASHN VTON 1.5** model to generate a new image of you wearing the selected clothing. It runs on your laptop, using your NVIDIA GPU when available.

This is an AI-rendered preview, not a clothing sticker or a continuous cloth simulation. It refreshes after each render finishes, so movement appears with a delay. On the tested RTX 4050 laptop, a render took about **40–120 seconds per frame**, and some took longer. Results can be imperfect: clothing shape, pattern, drape, body edges, or details may be changed or inaccurate. Treat it as a slow visual preview, not an exact fit or sizing tool.

> **GitHub hosts the source code, not the live fitting room.** The app needs a local Python server and a compatible GPU, so GitHub Pages cannot run the try-on model. Clone or download this repository and launch it on your Windows laptop.

## Screenshots

### AI-generated try-on

The model redraws the camera frame with the selected clothing. Use **Show live camera** to compare with your camera view.

<p align="center">
  <img src="assets/screenshots/01-first-ai-preview.jpg" alt="AI-generated clothing preview from the webcam" width="900">
</p>

### Live camera view

The camera view remains available while the AI generates the next frame.

<p align="center">
  <img src="assets/screenshots/02-live-camera.jpg" alt="Live camera view in Mirror" width="900">
</p>

### Full app layout

Choose a garment image, clothing category, and the type of product photo.

<p align="center">
  <img src="assets/screenshots/03-ai-preview-full-window.jpg" alt="Mirror app with clothing controls and AI preview" width="900">
</p>

### Local GPU render log

The session log confirms generation on the NVIDIA RTX 4050 Laptop GPU and shows example render times.

<p align="center">
  <img src="assets/screenshots/04-render-speed-evidence.jpg" alt="Local AI model running on the RTX 4050 with render timings" width="900">
</p>

## Getting started on Windows

### Laptop requirements

- Windows 10 or 11
- NVIDIA GPU recommended; this project was tried on an RTX 4050 Laptop GPU with 6 GB of VRAM and 16 GB of system memory
- [Node.js 20 or newer](https://nodejs.org/)
- Several gigabytes of free disk space; **10 GB free is a comfortable allowance** for the Python environment, GPU libraries, model weights, and caches
- Internet for the one-time setup and model download

### 1. Get the project

Download this repository from GitHub and extract it, or clone it with Git. Keep the project in a folder you can find again.

If Node.js is not installed, install the LTS version from [nodejs.org](https://nodejs.org/) before continuing.

### 2. Install the local AI model

Double-click **`Install Local AI.bat`** and wait for the setup-complete message. The installer can install Python 3.12 through Windows Package Manager if it is missing.

**Budget about one hour for the first setup.** It installs PyTorch with NVIDIA support, then downloads the try-on model and helper models. The main model is about 2 GB, with additional packages and model files on top. A slower or unstable internet connection can make setup take longer. Keep the installer window open until it says setup is complete.

The weights are downloaded from Hugging Face. After setup, try-on generation runs locally. Your camera frames and selected clothing photos are not uploaded.

### 3. Start Mirror

Double-click **`Start Live Try-On.bat`**. It starts the local server and opens Mirror in your browser. Leave the terminal window open while you use the app; press **Ctrl+C** in that window to stop it.

### 4. Try on a garment

1. Click **browse files** or drag a clothing image into the clothing box. PNG, JPG, and WebP are supported.
2. Choose the clothing type: **Top / jacket**, **Pants / skirt**, or **Dress / one-piece**.
3. Set **Product image shows** to **Garment only** for a flat-lay/store cutout, or **A person wearing it** for a model photo.
4. Click **Start local AI try-on** and allow camera access in the browser.
5. Stand in good light and show the body area you want to preview. Wait for the first AI result; it takes longer while the model loads.
6. Use **Show live camera** and **Show AI preview** to switch views. Click **Turn off camera** or press **Esc** when finished.

For pants or a dress, the camera needs to see your lower body. A close-up webcam framing cannot produce a useful full-body preview.

## Troubleshooting

| Issue | Try this |
| --- | --- |
| The app says local AI is missing | Run `Install Local AI.bat` and wait for the success message, then restart the launcher. |
| Camera does not start | Allow camera access for the local page in your browser and check Windows camera privacy settings. |
| File picker does not open | Use **browse files** or drop the image directly on the clothing box. Open the app using `Start Live Try-On.bat`, not by opening `index.html` directly. |
| Preview takes a long time | This model generates a new image for each update. Close GPU-heavy apps and wait for the current render to finish. |
| GPU out-of-memory error | Close games, video editors, and other GPU-heavy apps, then try again. |
| Port is already in use | Close any other Mirror launcher window and start it again. |

## Built with

- [FASHN VTON 1.5](https://github.com/fashn-AI/fashn-vton-1.5) for virtual try-on (Apache-2.0; see that project for third-party component licenses)
- Python, PyTorch, FastAPI, and ONNX Runtime for local model inference
- HTML, CSS, JavaScript, and a small Node.js localhost server for the interface

The try-on preview is for visual exploration only. It does not guarantee garment fit, color accuracy, or sizing.

