"""Draw the detection boxes on the original photo (for the PDF).

Boxes from the AI engine are in pixels of the image AS THE ENGINE SAW IT
(EXIF rotation applied, like OpenCV does). So the photo is rotated the same way
here, and boxes are rescaled if the photo is decoded at another size.
"""

import io

from PIL import Image, ImageDraw, ImageFont, ImageOps

from app.reports.errors import ReportError

MAX_PIXELS = 120_000_000  # refuse "decompression bombs"
OUT_MAX_SIDE = 1600
# Colours of the known defect classes (yolov8s-v1: 0 bird_drop, 2 dust, 3 cover, 4 crack);
# any other defect class cycles through the fallback list. Non-defects are green.
DEFECT_COLORS = {4: (214, 40, 40), 0: (230, 120, 0), 2: (170, 30, 130), 3: (0, 90, 180)}
FALLBACK_COLORS = [(214, 40, 40), (230, 120, 0), (170, 30, 130), (0, 90, 180), (120, 60, 20)]
OK_COLOR = (30, 140, 60)


def box_color(class_id: int, is_defect: bool) -> tuple[int, int, int]:
    if not is_defect:
        return OK_COLOR
    return DEFECT_COLORS.get(class_id) or FALLBACK_COLORS[class_id % len(FALLBACK_COLORS)]


def annotate_image(path: str, boxes: list[dict], ref_size: tuple[int, int] | None) -> tuple[bytes, tuple[int, int]]:
    """boxes: [{"index": 1, "bbox": [x1,y1,x2,y2], "class_id": 4, "is_defect": True}]
    ref_size: (width, height) the boxes refer to (None = same as the photo).
    Returns (JPEG bytes, (width, height))."""
    try:
        with Image.open(path) as img:
            if img.width * img.height > MAX_PIXELS:
                raise ReportError("INVALID_IMAGE", "The image is too large to include in a report.")
            if img.format == "JPEG":
                img.draft("RGB", (OUT_MAX_SIDE * 2, OUT_MAX_SIDE * 2))  # fast decode of big photos
            img = ImageOps.exif_transpose(img).convert("RGB")
    except ReportError:
        raise
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        raise ReportError("INVALID_IMAGE", "The original image could not be read.") from exc

    # Scale boxes from the engine's coordinate space to this decoded image.
    ref_w, ref_h = ref_size if ref_size and all(ref_size) else img.size
    sx, sy = img.width / ref_w, img.height / ref_h

    # Final size (never upscale).
    k = min(1.0, OUT_MAX_SIDE / max(img.size))
    out = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k)))) if k < 1 else img
    fx, fy = sx * out.width / img.width, sy * out.height / img.height

    draw = ImageDraw.Draw(out)
    thick = max(2, round(max(out.size) / 400))
    font = ImageFont.load_default(size=max(14, round(max(out.size) / 55)))
    for b in boxes:
        x1, y1, x2, y2 = b["bbox"]
        x1, x2 = x1 * fx, x2 * fx
        y1, y2 = y1 * fy, y2 * fy
        color = box_color(b["class_id"], b["is_defect"])
        draw.rectangle([x1, y1, x2, y2], outline=color, width=thick)
        label = str(b["index"])
        tb = draw.textbbox((0, 0), label, font=font)
        tw, th = tb[2] - tb[0] + 8, tb[3] - tb[1] + 6
        ly = y1 - th if y1 - th >= 0 else y1  # label above the box when there is room
        draw.rectangle([x1, ly, x1 + tw, ly + th], fill=color)
        draw.text((x1 + 4, ly + 2 - tb[1]), label, fill=(255, 255, 255), font=font)

    buf = io.BytesIO()
    out.save(buf, format="JPEG", quality=85, optimize=True)
    return buf.getvalue(), out.size
