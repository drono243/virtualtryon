(() => {
  const input = document.querySelector("#garmentFile");
  const dropZone = document.querySelector("#dropZone");
  const preview = document.querySelector("#garmentPreview");
  const name = document.querySelector("#garmentName");
  const detail = document.querySelector("#garmentDetail");
  let currentUrl = null;

  function median(values) {
    values.sort((a, b) => a - b);
    return values[Math.floor(values.length / 2)];
  }

  function cleanAndCrop(source) {
    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(source.naturalWidth, source.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(source.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const { width, height } = canvas;
    const frame = context.getImageData(0, 0, width, height);
    const pixels = frame.data;

    // Estimate the studio backdrop from a sampling around the image edges.
    const reds = [], greens = [], blues = [];
    const stride = Math.max(1, Math.floor(Math.min(width, height) / 120));
    for (let x = 0; x < width; x += stride) {
      for (const y of [0, height - 1]) {
        const i = (y * width + x) * 4;
        if (pixels[i + 3] > 20) { reds.push(pixels[i]); greens.push(pixels[i + 1]); blues.push(pixels[i + 2]); }
      }
    }
    for (let y = stride; y < height - 1; y += stride) {
      for (const x of [0, width - 1]) {
        const i = (y * width + x) * 4;
        if (pixels[i + 3] > 20) { reds.push(pixels[i]); greens.push(pixels[i + 1]); blues.push(pixels[i + 2]); }
      }
    }
    const background = [median(reds), median(greens), median(blues)];
    const tolerance = 68;
    let matchingEdges = 0;
    for (let i = 0; i < reds.length; i++) {
      const dr = reds[i] - background[0], dg = greens[i] - background[1], db = blues[i] - background[2];
      if (Math.hypot(dr, dg, db) <= tolerance) matchingEdges++;
    }
    const uniformBackdrop = reds.length > 0 && matchingEdges / reds.length > .42;

    if (uniformBackdrop) {
      const count = width * height;
      const visited = new Uint8Array(count);
      const queue = new Int32Array(count);
      let head = 0, tail = 0;
      const enqueue = index => {
        if (index < 0 || index >= count || visited[index]) return;
        visited[index] = 1;
        queue[tail++] = index;
      };
      for (let x = 0; x < width; x++) { enqueue(x); enqueue((height - 1) * width + x); }
      for (let y = 1; y < height - 1; y++) { enqueue(y * width); enqueue(y * width + width - 1); }
      while (head < tail) {
        const pixel = queue[head++];
        const i = pixel * 4;
        const distance = Math.hypot(pixels[i] - background[0], pixels[i + 1] - background[1], pixels[i + 2] - background[2]);
        if (distance > tolerance || pixels[i + 3] === 0) continue;
        // Fade the antialiased edge of the backdrop while preserving enclosed garment details.
        pixels[i + 3] = distance < 38 ? 0 : Math.min(pixels[i + 3], Math.round((distance - 38) / (tolerance - 38) * 255));
        const x = pixel % width;
        if (x > 0) enqueue(pixel - 1);
        if (x < width - 1) enqueue(pixel + 1);
        if (pixel >= width) enqueue(pixel - width);
        if (pixel + width < count) enqueue(pixel + width);
      }
      context.putImageData(frame, 0, 0);
    }

    // Trim empty margins so the clothing itself fills the live overlay.
    const cleaned = context.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (cleaned[(y * width + x) * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return { image: source, removed: false };
    const padding = Math.round(Math.min(width, height) * .015);
    minX = Math.max(0, minX - padding); minY = Math.max(0, minY - padding);
    maxX = Math.min(width - 1, maxX + padding); maxY = Math.min(height - 1, maxY + padding);
    const crop = document.createElement("canvas");
    crop.width = maxX - minX + 1; crop.height = maxY - minY + 1;
    crop.getContext("2d").drawImage(canvas, minX, minY, crop.width, crop.height, 0, 0, crop.width, crop.height);
    const result = new Image();
    result.src = crop.toDataURL("image/png");
    return { image: result, removed: uniformBackdrop };
  }

  function chooseFile(file) {
    if (!file) return;
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (!allowed.includes(file.type)) {
      detail.textContent = "Please choose a PNG, WebP, or SVG image";
      return;
    }
    detail.textContent = "Preparing garment cutout…";
    const url = URL.createObjectURL(file);
    const source = new Image();
    source.onload = () => {
      try {
        const result = cleanAndCrop(source);
        const ready = () => {
          if (currentUrl) URL.revokeObjectURL(currentUrl);
          currentUrl = url;
          const label = file.name.replace(/\.[^.]+$/, "");
          name.textContent = label || "Your garment";
          detail.textContent = result.removed ? "Background cleaned · ready for live try-on" : "Selected · ready for live try-on";
          preview.replaceChildren(result.image);
          result.image.alt = label || "Selected garment";
          result.image.className = "garment-thumb";
          window.dispatchEvent(new CustomEvent("garment-selected", { detail: { file, image: result.image } }));
        };
        if (result.image.complete && result.image.naturalWidth) ready();
        else { result.image.onload = ready; result.image.onerror = () => { detail.textContent = "Could not process that image. Try a PNG or WebP."; URL.revokeObjectURL(url); }; }
      } catch (error) {
        console.error(error);
        detail.textContent = "Could not process that image. Try a smaller PNG or WebP.";
        URL.revokeObjectURL(url);
      }
    };
    source.onerror = () => { detail.textContent = "Could not read that image. Try another file."; URL.revokeObjectURL(url); };
    source.src = url;
  }

  input.addEventListener("change", event => {
    chooseFile(event.target.files?.[0]);
    input.value = "";
  });
  for (const eventName of ["dragenter", "dragover"]) {
    dropZone.addEventListener(eventName, event => {
      event.preventDefault();
      dropZone.classList.add("drag-active");
    });
  }
  for (const eventName of ["dragleave", "drop"]) {
    dropZone.addEventListener(eventName, event => {
      event.preventDefault();
      dropZone.classList.remove("drag-active");
    });
  }
  dropZone.addEventListener("drop", event => chooseFile(event.dataTransfer?.files?.[0]));
})();

