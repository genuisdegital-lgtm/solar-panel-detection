"""Build the inspection report PDF (French) with ReportLab.

SECURITY: ReportLab Paragraphs parse a mini-HTML. Every value that comes from a user
or the database (organization name, panel name, class names...) is ESCAPED first,
otherwise a name like "<img src='http://...'>" would make the server fetch that URL.
The built-in fonts only cover Windows-1252: other characters become "?".
"""

import io
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Image, KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

MAX_ROWS = 200  # detections listed in the table (the rest is summarised)
LOW_RELIABILITY_MAP50 = 0.5

WARNINGS_FR = {
    "IMAGE_TOO_BLURRY": "Image floue",
    "LOW_RESOLUTION": "Résolution insuffisante",
    "OVER_EXPOSED": "Image surexposée",
    "UNDER_EXPOSED": "Image sous-exposée",
    "PANEL_NOT_FOUND": "Panneau non trouvé",
    "BAD_PERSPECTIVE": "Perspective inadaptée",
}

BLUE = colors.HexColor("#1f3a5f")
GREY = colors.HexColor("#5b6573")
LIGHT = colors.HexColor("#eef2f7")
RED = colors.HexColor("#b42318")
GREEN = colors.HexColor("#1b7f3b")


def clean(text, limit: int = 200) -> str:
    """User text -> safe for a Paragraph (escaped, Windows-1252 only, no control chars)."""
    s = "" if text is None else str(text)
    s = "".join(ch for ch in s if ch >= " " and ch != "\x7f")[:limit]
    s = s.encode("cp1252", errors="replace").decode("cp1252")
    return escape(s)


def _styles():
    base = getSampleStyleSheet()
    return {
        "title": ParagraphStyle("t", parent=base["Title"], fontName="Helvetica-Bold", fontSize=20,
                                textColor=BLUE, alignment=0, spaceAfter=2),
        "sub": ParagraphStyle("s", parent=base["Normal"], fontSize=10, textColor=GREY, spaceAfter=10),
        "h2": ParagraphStyle("h2", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=12.5,
                             textColor=BLUE, spaceBefore=10, spaceAfter=4),
        "body": ParagraphStyle("b", parent=base["Normal"], fontSize=9.5, leading=13),
        "small": ParagraphStyle("sm", parent=base["Normal"], fontSize=8, leading=10.5, textColor=GREY),
        "cell": ParagraphStyle("c", parent=base["Normal"], fontSize=9, leading=11),
        "cellb": ParagraphStyle("cb", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=9, leading=11),
        "verdict": ParagraphStyle("v", parent=base["Normal"], fontName="Helvetica-Bold", fontSize=13,
                                  alignment=TA_CENTER, textColor=colors.white, leading=17),
    }


def _fmt_dt(value) -> str:
    if not value:
        return "—"
    if isinstance(value, str):
        value = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return value.astimezone(timezone.utc).strftime("%d/%m/%Y %H:%M UTC")


def summarize(data: dict) -> dict:
    """Numbers shown in the report, also stored in inspection_reports.summary."""
    dets = data["detections"]
    by_class: dict[str, int] = {}
    for d in dets:
        by_class[d["class_name"]] = by_class.get(d["class_name"], 0) + 1
    return {
        "detection_count": len(dets),
        "defect_count": sum(1 for d in dets if d["is_defect"]),
        "by_class": by_class,
        "model_version": data.get("model_version"),
    }


def build_pdf(data: dict, image_jpeg: bytes | None, image_size: tuple[int, int] | None,
              generated_at: datetime | None = None) -> bytes:
    """data: see report_service.collect(). Returns the PDF bytes."""
    st = _styles()
    generated_at = generated_at or datetime.now(timezone.utc)
    summary = summarize(data)
    low = data.get("low_reliability", set())

    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm,
                            topMargin=16 * mm, bottomMargin=18 * mm,
                            title="Rapport d'inspection", author="Solar AI Inspection")
    story = []

    story.append(Paragraph("Rapport d'inspection photovolta&iuml;que", st["title"]))
    story.append(Paragraph("Analyse automatique par intelligence artificielle", st["sub"]))

    # ---- identification ----
    rows = [
        ("Organisation", clean(data["organization_name"])),
        ("Panneau", clean(data["panel_label"]) if data.get("panel_label") else "Non renseign&eacute;"),
        ("Inspection", clean(str(data["inspection_id"]))),
        ("Date de l'analyse", _fmt_dt(data.get("completed_at"))),
        ("Op&eacute;rateur", clean(data.get("operator_name")) if data.get("operator_name") else "—"),
        ("Mod&egrave;le IA", clean(data.get("model_version")) if data.get("model_version") else "—"),
    ]
    t = Table([[Paragraph(k, st["cellb"]), Paragraph(v, st["cell"])] for k, v in rows],
              colWidths=[38 * mm, 136 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (0, -1), LIGHT),
        ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9d1dc")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    story.append(t)
    story.append(Spacer(1, 8))

    # ---- verdict ----
    n = summary["defect_count"]
    if n == 0:
        text, bg = "Aucun d&eacute;faut d&eacute;tect&eacute;", GREEN
    else:
        text, bg = f"{n} d&eacute;faut{'s' if n > 1 else ''} d&eacute;tect&eacute;{'s' if n > 1 else ''}", RED
    v = Table([[Paragraph(text, st["verdict"])]], colWidths=[174 * mm])
    v.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), bg),
                           ("TOPPADDING", (0, 0), (-1, -1), 7), ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    story.append(v)

    # ---- annotated photo ----
    story.append(Paragraph("Photo analys&eacute;e", st["h2"]))
    if image_jpeg and image_size:
        w, h = image_size
        max_w, max_h = 174 * mm, 120 * mm
        scale = min(max_w / w, max_h / h)
        story.append(Image(io.BytesIO(image_jpeg), width=w * scale, height=h * scale))
        story.append(Paragraph("Les num&eacute;ros sur la photo correspondent &agrave; la colonne N&deg; du tableau.",
                               st["small"]))
    else:
        story.append(Paragraph("Image non disponible.", st["body"]))

    # ---- detections ----
    story.append(Paragraph("D&eacute;tections", st["h2"]))
    dets = data["detections"]
    if not dets:
        story.append(Paragraph("Aucune d&eacute;tection.", st["body"]))
    else:
        head = [Paragraph(x, st["cellb"]) for x in
                ("N&deg;", "Type", "D&eacute;faut", "Confiance", "Position (px)")]
        table_rows = [head]
        for d in dets[:MAX_ROWS]:
            label = clean(d.get("label_fr") or d["class_name"])
            if d["class_name"] in low:
                label += " (*)"
            x1, y1, x2, y2 = d["bbox"]
            table_rows.append([
                Paragraph(str(d["index"]), st["cell"]),
                Paragraph(label, st["cell"]),
                Paragraph("Oui" if d["is_defect"] else "Non", st["cell"]),
                Paragraph(f"{d['confidence'] * 100:.0f} %", st["cell"]),
                Paragraph(f"({x1}, {y1}) - ({x2}, {y2})", st["cell"]),
            ])
        dt = Table(table_rows, colWidths=[14 * mm, 62 * mm, 22 * mm, 24 * mm, 52 * mm], repeatRows=1)
        dt.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), LIGHT),
            ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9d1dc")),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")]),
        ]))
        story.append(dt)
        story.append(Spacer(1, 3))
        if len(dets) > MAX_ROWS:
            story.append(Paragraph(f"... et {len(dets) - MAX_ROWS} autres d&eacute;tections non list&eacute;es.",
                                   st["small"]))
        if low & {d["class_name"] for d in dets}:
            story.append(Paragraph(
                "(*) Type &agrave; fiabilit&eacute; limit&eacute;e : le mod&egrave;le se trompe plus souvent sur ce "
                "type (mAP50 &lt; 0,5 sur le jeu de test). &Agrave; v&eacute;rifier visuellement.", st["small"]))

    # ---- by class ----
    if summary["by_class"]:
        labels = {d["class_name"]: d.get("label_fr") or d["class_name"] for d in dets}
        rows = [[Paragraph("Type", st["cellb"]), Paragraph("Nombre", st["cellb"])]]
        for name, cnt in sorted(summary["by_class"].items(), key=lambda kv: -kv[1]):
            rows.append([Paragraph(clean(labels[name]), st["cell"]), Paragraph(str(cnt), st["cell"])])
        ct = Table(rows, colWidths=[90 * mm, 30 * mm], hAlign="LEFT")
        ct.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), LIGHT),
                                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9d1dc"))]))
        story.append(KeepTogether([Paragraph("R&eacute;partition", st["h2"]), ct]))

    # ---- quality ----
    story.append(Paragraph("Qualit&eacute; de l'image", st["h2"]))
    blur = data.get("blur_score")
    qtxt = "Image exploitable"
    if blur is not None:
        qtxt += f" (indice de nettet&eacute; : {blur:.0f})"
    warns = [WARNINGS_FR.get(w, "Avertissement") for w in data.get("quality_warnings", [])]
    if warns:
        qtxt += ". Avertissements : " + clean(", ".join(warns))
    story[-1] = KeepTogether([story[-1], Paragraph(qtxt + ".", st["body"])])

    # ---- disclaimer ----
    story.append(Spacer(1, 10))
    story.append(KeepTogether([Paragraph(
        "Ce rapport est g&eacute;n&eacute;r&eacute; automatiquement par un mod&egrave;le d'intelligence artificielle. "
        "Les r&eacute;sultats doivent &ecirc;tre v&eacute;rifi&eacute;s par un technicien qualifi&eacute; avant toute "
        "d&eacute;cision de maintenance.", st["small"])]))

    footer_text = f"G\u00e9n\u00e9r\u00e9 le {_fmt_dt(generated_at)}"

    def footer(canvas, doc_):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(GREY)
        canvas.drawString(18 * mm, 10 * mm, footer_text)
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {doc_.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()
