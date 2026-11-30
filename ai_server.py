import io
import logging
import os
import threading
import time
from pathlib import Path

import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("local-tryon")
ROOT = Path(__file__).resolve().parent
WEIGHTS = Path(os.environ.get("TRYON_WEIGHTS_DIR", ROOT / "models"))
PIPELINE = None
PIPELINE_LOCK = threading.Lock()
INFERENCE_LOCK = threading.Lock()
app = FastAPI(title="Local AI Try-On", docs_url=None, redoc_url=None)


def load_pipeline():
    global PIPELINE
    if PIPELINE is not None:
        return PIPELINE
    with PIPELINE_LOCK:
        if PIPELINE is not None:
            return PIPELINE
        from fashn_vton import TryOnPipeline

        log.info("Loading the local try-on model and CPU pose helpers")
        # Keep pose and parsing helpers on CPU, reserving the laptop GPU for garment generation.
        pipeline = TryOnPipeline(weights_dir=str(WEIGHTS), device="cpu")
        if torch.cuda.is_available():
            device = torch.device("cuda")
            dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
            pipeline.tryon_model.to(device=device, dtype=dtype).eval()
            pipeline.device = device
            pipeline.inference_dtype = dtype
            torch.cuda.empty_cache()
            log.info("Try-on model running on %s with %s; pose helpers stay on CPU", torch.cuda.get_device_name(0), dtype)
        else:
            log.warning("CUDA is unavailable; inference will run on CPU and be very slow")
        PIPELINE = pipeline
        return PIPELINE


def read_image(upload: UploadFile) -> Image.Image:
    raw = upload.file.read()
    if not raw or len(raw) > 15 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Choose an image smaller than 15 MB.")
    try:
        image = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail="That file is not a readable image.") from exc
    if image.width < 128 or image.height < 128:
        raise HTTPException(status_code=400, detail="Use a larger clothing or camera image.")
    return image


@app.get("/api/status")
def status():
    expected = [WEIGHTS / "model.safetensors", WEIGHTS / "dwpose" / "yolox_l.onnx", WEIGHTS / "dwpose" / "dw-ll_ucoco_384.onnx"]
    missing = [str(item.name if item.parent == WEIGHTS else item.relative_to(WEIGHTS)) for item in expected if not item.exists()]
    return {
        "ready": not missing,
        "missing": missing,
        "gpu": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU",
        "model_loaded": PIPELINE is not None,
        "local_only": True,
    }


@app.post("/api/tryon")
def tryon(
    person_frame: UploadFile = File(...),
    garment_image: UploadFile = File(...),
    category: str = Form("tops"),
    garment_photo_type: str = Form("flat-lay"),
    num_timesteps: int = Form(20),
):
    if category not in {"tops", "bottoms", "one-pieces"}:
        raise HTTPException(status_code=400, detail="Choose a supported clothing type.")
    if garment_photo_type not in {"flat-lay", "model"}:
        raise HTTPException(status_code=400, detail="Choose whether the product image is flat or worn by a model.")
    if not 8 <= num_timesteps <= 30:
        raise HTTPException(status_code=400, detail="Render quality setting is out of range.")

    person = read_image(person_frame)
    garment = read_image(garment_image)
    started = time.perf_counter()
    try:
        with INFERENCE_LOCK:
            pipeline = load_pipeline()
            with torch.inference_mode():
                result = pipeline(
                    person_image=person,
                    garment_image=garment,
                    category=category,
                    garment_photo_type=garment_photo_type,
                    num_timesteps=num_timesteps,
                    segmentation_free=True,
                )
        output = io.BytesIO()
        result.images[0].save(output, format="PNG")
        elapsed = time.perf_counter() - started
        log.info("Rendered local AI try-on in %.1fs", elapsed)
        return Response(
            content=output.getvalue(),
            media_type="image/png",
            headers={"Cache-Control": "no-store", "X-Render-Seconds": f"{elapsed:.1f}"},
        )
    except torch.cuda.OutOfMemoryError as exc:
        torch.cuda.empty_cache()
        log.exception("GPU ran out of memory during local try-on")
        raise HTTPException(status_code=507, detail="The laptop GPU ran out of memory. Close other GPU-heavy apps and retry.") from exc
    except HTTPException:
        raise
    except Exception as exc:
        log.exception("Local try-on failed")
        message = str(exc)
        if "out of memory" in message.lower():
            raise HTTPException(status_code=507, detail="The laptop ran out of memory during AI generation.") from exc
        raise HTTPException(status_code=500, detail=f"Local AI render failed: {message[:240]}") from exc


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8766, log_level="info")

