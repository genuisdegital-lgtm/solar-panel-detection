"""PDF + annotated image: pure functions."""

import io

import pytest
from PIL import Image
from pypdf import PdfReader

from app.reports import annotate
from app.reports.annotate import annotate_image
from app.reports.errors import ReportError
from app.reports.pdf import MAX_ROWS, build_pdf, clean, summarize


def det(i, name="crack", label="Fissure", defect=True, conf=0.88, bbox=(10, 20, 300, 200), cid=4):
    return {"index": i, "class_id": cid, "class_name": name, "label_fr": label,
            "confidence": conf, "bbox": list(bbox), "is_defect": defect}


def data(**over):
    base = {"inspection_id": "11111111-2222-3333-4444-555555555555", "organization_name": "Solaire SA",
            "panel_label": "Toit nord", "operator_name": "Marie Dupont", "model_version": "yolov8s-v1",
            "completed_at": "2026-12-21T12:36:22Z", "blur_score": 3431.1, "quality_warnings": [],
            "detections": [det(1)], "low_reliability": set()}
    base.update(over)
    return base


def text_of(pdf: bytes) -> str:
    return "\n".join(p.extract_text() for p in PdfReader(io.BytesIO(pdf)).pages)


def jpeg(w=800, h=600, color=(200, 200, 200), exif_orientation=None) -> bytes:
    img = Image.new("RGB", (w, h), color)
    buf = io.BytesIO()
    if exif_orientation:
        exif = Image.Exif()
        exif[0x0112] = exif_orientation
        img.save(buf, "JPEG", exif=exif)
    else:
        img.save(buf, "JPEG")
    return buf.getvalue()


# ------------------------------------------------------------------ PDF
def test_pdf_is_valid_and_in_french():
    pdf = build_pdf(data(), None, None)
    assert pdf.startswith(b"%PDF-")
    t = text_of(pdf)
    for expected in ("Rapport d'inspection photovoltaïque", "Solaire SA", "Toit nord", "Marie Dupont",
                     "yolov8s-v1", "Fissure", "88 %", "1 défaut détecté"):
        assert expected in t, expected


def test_verdict_plural_and_none():
    assert "2 défauts détectés" in text_of(build_pdf(data(detections=[det(1), det(2)]), None, None))
    clean_only = data(detections=[det(1, "clean", "Panneau propre", defect=False, cid=1)])
    assert "Aucun défaut détecté" in text_of(build_pdf(clean_only, None, None))
    assert "Aucune détection" in text_of(build_pdf(data(detections=[]), None, None))


def test_missing_optional_fields_do_not_crash():
    d = data(panel_label=None, operator_name=None, model_version=None, completed_at=None, blur_score=None)
    t = text_of(build_pdf(d, None, None))
    assert "Non renseigné" in t and "Image non disponible" in t


def test_markup_in_user_text_is_shown_as_text_never_interpreted():
    evil = "<img src='http://evil.test/x.png'/><b>gras</b> & <font color=red>x</font>"
    t = text_of(build_pdf(data(organization_name=evil, panel_label=evil, operator_name=evil), None, None))
    assert "<img src='http://evil.test/x.png'/>" in t and "<b>gras</b>" in t


def test_class_labels_are_escaped_too():
    t = text_of(build_pdf(data(detections=[det(1, label="<u>x</u>")]), None, None))
    assert "<u>x</u>" in t


def test_characters_outside_windows_1252_become_question_marks():
    assert clean("Société عربي 😀 Œuvre") == "Société ???? ? Œuvre"
    t = text_of(build_pdf(data(organization_name="عربي"), None, None))
    assert "????" in t


def test_control_characters_are_removed_and_length_is_capped():
    assert clean("a\x00b\x1bc\nd") == "abcd"
    assert len(clean("x" * 5000)) == 200


def test_many_detections_are_truncated_with_a_note():
    d = data(detections=[det(i) for i in range(1, MAX_ROWS + 51)])
    pdf = build_pdf(d, None, None)
    assert "50 autres détections non listées" in text_of(pdf)
    assert len(PdfReader(io.BytesIO(pdf)).pages) >= 2  # table continues on the next page


def test_low_reliability_classes_get_a_footnote():
    d = data(detections=[det(1, "bird_drop", "Fiente d'oiseau", cid=0)], low_reliability={"bird_drop"})
    t = text_of(build_pdf(d, None, None))
    assert "Fiente d'oiseau (*)" in t and "fiabilité limitée" in t
    assert "fiabilité limitée" not in text_of(build_pdf(data(), None, None))


def test_quality_warnings_are_listed_in_french():
    t = text_of(build_pdf(data(quality_warnings=["OVER_EXPOSED", "SOMETHING_NEW"]), None, None))
    assert "Image surexposée" in t and "SOMETHING_NEW" not in t


def test_unknown_label_falls_back_to_the_class_name():
    t = text_of(build_pdf(data(detections=[det(1, "mystery", None)]), None, None))
    assert "mystery" in t


def test_pdf_with_image_embeds_it():
    j = jpeg(800, 600)
    pdf = build_pdf(data(), j, (800, 600))
    reader = PdfReader(io.BytesIO(pdf))
    assert len(reader.pages[0].images) == 1


def test_summary_counts():
    s = summarize(data(detections=[det(1), det(2), det(3, "clean", "x", defect=False, cid=1)]))
    assert s["detection_count"] == 3 and s["defect_count"] == 2 and s["by_class"] == {"crack": 2, "clean": 1}


def test_disclaimer_is_always_present():
    assert "vérifiés par un technicien qualifié" in text_of(build_pdf(data(), None, None)).replace("\n", " ")


# -------------------------------------------------------- annotated image
def px(jpeg_bytes, x, y):
    return Image.open(io.BytesIO(jpeg_bytes)).convert("RGB").getpixel((x, y))


def darkest(jpeg_bytes, x, y0, y1):
    """Darkest pixel in a small vertical strip (a thin line is blended by JPEG)."""
    return min(sum(px(jpeg_bytes, x, y)) for y in range(y0, y1 + 1))


def tab_color(jpeg_bytes, x1, y1):
    """The solid label tab sits just above the box's top-left corner."""
    return px(jpeg_bytes, x1 + 1, y1 - 10)


def box(bbox, index=1, defect=True, cid=4):
    return {"index": index, "bbox": bbox, "class_id": cid, "is_defect": defect}


def test_box_is_drawn_in_the_right_place(tmp_path):
    f = tmp_path / "a.jpg"
    f.write_bytes(jpeg(800, 600, (255, 255, 255)))
    out, size = annotate_image(str(f), [box([100, 100, 400, 300])], (800, 600))
    assert size == (800, 600)
    assert darkest(out, 250, 97, 104) < 500  # the top edge is there...
    r, g, b = tab_color(out, 100, 100)
    assert r > g + 80 and r > b + 80  # ...and the tab is red (crack)
    assert min(px(out, 700, 500)) > 230  # untouched area stays white


def test_boxes_are_rescaled_when_the_reference_size_differs(tmp_path):
    f = tmp_path / "a.jpg"
    f.write_bytes(jpeg(800, 600, (255, 255, 255)))
    # coordinates given for a 400x300 version of the photo -> doubled
    out, _ = annotate_image(str(f), [box([50, 50, 200, 150])], (400, 300))
    assert darkest(out, 250, 97, 104) < 500
    r, g, b = tab_color(out, 100, 100)
    assert r > g + 80 and r > b + 80


def test_large_photos_are_shrunk(tmp_path):
    f = tmp_path / "big.jpg"
    f.write_bytes(jpeg(4000, 3000))
    out, size = annotate_image(str(f), [box([0, 0, 4000, 3000])], (4000, 3000))
    assert max(size) == 1600 and size == (1600, 1200)
    assert Image.open(io.BytesIO(out)).size == size


def test_exif_rotation_is_applied_like_the_engine_does(tmp_path):
    f = tmp_path / "rot.jpg"
    f.write_bytes(jpeg(800, 600, exif_orientation=6))  # stored landscape, displayed portrait
    _, size = annotate_image(str(f), [], None)
    assert size == (600, 800)


def test_non_defect_boxes_are_green(tmp_path):
    f = tmp_path / "a.jpg"
    f.write_bytes(jpeg(800, 600, (255, 255, 255)))
    out, _ = annotate_image(str(f), [box([100, 100, 400, 300], defect=False, cid=1)], (800, 600))
    r, g, b = tab_color(out, 100, 100)
    assert g > r + 60 and g > b + 60


def test_boxes_touching_the_border_do_not_crash(tmp_path):
    f = tmp_path / "a.jpg"
    f.write_bytes(jpeg(200, 100))
    annotate_image(str(f), [box([0, 0, 200, 100]), box([-50, -50, 300, 300], index=2)], (200, 100))


def test_corrupt_file_is_a_report_error(tmp_path):
    f = tmp_path / "bad.jpg"
    f.write_bytes(b"not an image at all")
    with pytest.raises(ReportError) as e:
        annotate_image(str(f), [], None)
    assert e.value.code == "INVALID_IMAGE" and not e.value.retryable


def test_huge_images_are_refused(tmp_path, monkeypatch):
    f = tmp_path / "a.jpg"
    f.write_bytes(jpeg(800, 600))
    monkeypatch.setattr(annotate, "MAX_PIXELS", 1000)
    with pytest.raises(ReportError) as e:
        annotate_image(str(f), [], None)
    assert e.value.code == "INVALID_IMAGE"


def test_png_input_works(tmp_path):
    f = tmp_path / "a.png"
    Image.new("RGBA", (300, 200), (255, 255, 255, 128)).save(f)
    out, size = annotate_image(str(f), [box([10, 10, 100, 100])], (300, 200))
    assert size == (300, 200) and out[:2] == b"\xff\xd8"
