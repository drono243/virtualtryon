const video = document.querySelector("#camera");
const resultImage = document.querySelector("#aiResult");
const prompt = document.querySelector("#prompt");
const promptTitle = document.querySelector("#promptTitle");
const promptText = document.querySelector("#promptText");
const statusLabel = document.querySelector("#status");
const hint = document.querySelector("#hint");
const viewToggle = document.querySelector("#viewToggle");
let cameraStream = null;
let garmentFile = null;
let resultUrl = null;
let showingResult = false;
let rendering = false;

function setStatus(text) { statusLabel.textContent = text; }

async function checkLocalAI() {
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const response = await fetch("/api/status", { cache: "no-store" });
      const state = await response.json();
      if (response.ok && state.ready) {
        setStatus("Local AI ready");
        promptText.textContent = "Choose a garment, then start the local AI preview";
        return true;
      }
      if (response.status === 503 && attempt < 7) {
        setStatus("Starting local AI...");
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      setStatus("Install local AI first");
      promptText.textContent = state.detail || "Run Install Local AI.bat once to set up the free model (about 2 GB of weights).";
      return false;
    } catch {
      if (attempt < 7) {
        setStatus("Starting local AI...");
        await new Promise(resolve => setTimeout(resolve, 1000));
        continue;
      }
      setStatus("Local AI server is off");
      promptText.textContent = "Run Install Local AI.bat once, then Start Live Try-On.bat.";
      return false;
    }
  }
  return false;
}

function capturePortraitFrame() {
  const sourceWidth = video.videoWidth;
  const sourceHeight = video.videoHeight;
  if (!sourceWidth || !sourceHeight) return Promise.reject(new Error("Camera is not ready yet."));
  const targetAspect = 576 / 768;
  let cropWidth = sourceWidth;
  let cropHeight = sourceHeight;
  if (sourceWidth / sourceHeight > targetAspect) cropWidth = sourceHeight * targetAspect;
  else cropHeight = sourceWidth / targetAspect;
  const sx = (sourceWidth - cropWidth) / 2;
  const sy = (sourceHeight - cropHeight) / 2;
  const frame = document.createElement("canvas");
  frame.width = 576;
  frame.height = 768;
  const context = frame.getContext("2d");
  context.translate(frame.width, 0);
  context.scale(-1, 1);
  context.drawImage(video, sx, sy, cropWidth, cropHeight, 0, 0, frame.width, frame.height);
  return new Promise((resolve, reject) => frame.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not capture the camera frame.")), "image/jpeg", .92));
}

function setPreviewMode(useResult) {
  showingResult = useResult;
  video.classList.toggle("view-hidden", useResult && !!resultImage.src);
  resultImage.classList.toggle("visible", useResult && !!resultImage.src);
  viewToggle.hidden = !cameraStream || !resultImage.src;
  viewToggle.textContent = useResult ? "Show live camera" : "Show AI preview";
}

async function renderNextFrame() {
  if (!cameraStream || rendering) return;
  if (!garmentFile) {
    setStatus("Choose a garment image first");
    promptText.textContent = "Drop a clothing image into the panel, then start again.";
    stopCamera();
    return;
  }
  rendering = true;
  const startedAt = performance.now();
  setStatus("AI is rendering locally…");
  hint.textContent = "Generating a new AI try-on from the live camera. This can take a while.";
  hint.classList.add("visible");
  try {
    const frameBlob = await capturePortraitFrame();
    const form = new FormData();
    form.append("person_frame", frameBlob, "camera-frame.jpg");
    form.append("garment_image", garmentFile, garmentFile.name);
    form.append("category", document.querySelector("#category").value);
    form.append("garment_photo_type", document.querySelector("#photoType").value);
    form.append("num_timesteps", "20");
    const response = await fetch("/api/tryon", { method: "POST", body: form });
    if (!response.ok) {
      let detail = await response.text();
      try { detail = JSON.parse(detail).detail || detail; } catch { /* Keep the server message as-is. */ }
      throw new Error(detail || `Local model returned ${response.status}.`);
    }
    const blob = await response.blob();
    const wasFirstResult = !resultImage.classList.contains("ready");
    const nextUrl = URL.createObjectURL(blob);
    await new Promise((resolve, reject) => {
      resultImage.onload = resolve;
      resultImage.onerror = () => reject(new Error("The local model returned an unreadable image."));
      resultImage.src = nextUrl;
    });
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    resultUrl = nextUrl;
    resultImage.classList.add("ready");
    hint.classList.remove("visible");
    if (showingResult || wasFirstResult) setPreviewMode(true);
    const elapsed = Math.max(1, Math.round((performance.now() - startedAt) / 1000));
    setStatus(`AI preview updated · ${elapsed}s`);
  } catch (error) {
    console.error(error);
    hint.textContent = error.message.includes("OutOfMemory") || error.message.includes("out of memory")
      ? "The model ran out of GPU memory. Close other GPU-heavy apps and retry at a smaller camera window."
      : `Try-on failed: ${error.message}`;
    hint.classList.add("visible", "error-hint");
    setStatus("AI render failed");
  } finally {
    rendering = false;
  }
  if (cameraStream) setTimeout(renderNextFrame, 350);
}

async function startCamera() {
  if (!garmentFile) {
    setStatus("Choose a garment image first");
    promptText.textContent = "Use the browse or drop area to add a store clothing photo.";
    return;
  }
  if (!await checkLocalAI()) return;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 720 } }, audio: false });
    video.srcObject = cameraStream;
    await video.play();
    prompt.classList.add("hidden");
    hint.classList.remove("error-hint");
    hint.textContent = "Your live camera is on. First AI result may take longer while the model starts.";
    hint.classList.add("visible");
    showingResult = false;
    setPreviewMode(false);
    renderNextFrame();
  } catch (error) {
    console.error(error);
    setStatus("Camera could not start");
    promptTitle.textContent = "Camera access needed";
    promptText.textContent = "Allow camera access in the browser, then try again.";
    prompt.classList.remove("hidden");
  }
}

function stopCamera() {
  if (cameraStream) cameraStream.getTracks().forEach(track => track.stop());
  cameraStream = null;
  video.srcObject = null;
  video.classList.remove("view-hidden");
  resultImage.classList.remove("visible");
  prompt.classList.remove("hidden");
  hint.classList.remove("visible", "error-hint");
  viewToggle.hidden = true;
  rendering = false;
  setStatus("Camera is off");
}

document.querySelector("#start").addEventListener("click", startCamera);
document.querySelector("#stop").addEventListener("click", stopCamera);
viewToggle.addEventListener("click", () => setPreviewMode(!showingResult));
window.addEventListener("garment-selected", event => {
  garmentFile = event.detail.file;
  setStatus("Garment ready · local AI preview");
  if (cameraStream && !rendering) renderNextFrame();
});
window.addEventListener("keydown", event => { if (event.key === "Escape") stopCamera(); });
window.addEventListener("beforeunload", stopCamera);
checkLocalAI();

