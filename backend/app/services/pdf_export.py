"""Industry-standard Screenplay & 6-Part Bound Script PDF generator (Courier layout, colored revision paper, watermark)."""

from __future__ import annotations

import re
from pathlib import Path
from fpdf import FPDF
from fpdf.enums import XPos, YPos

_TAMIL_FONT_PATH = Path(__file__).resolve().parents[1] / "fonts" / "NotoSansTamil-Regular.ttf"

PAPER_COLOR_MAP: dict[str, tuple[str, tuple[int, int, int], str]] = {
    "white": ("White (First Draft)", (255, 255, 255), "Original Shooting / First Draft"),
    "nolan_red": ("Nolan Red (Anti-Leak)", (236, 128, 128), "Anti-photocopy & leak-deterrent red stock (Christopher Nolan style)"),
    "blue": ("Blue Revision", (221, 235, 247), "1st Studio Production Revision"),
    "pink": ("Pink Revision", (252, 228, 236), "2nd Studio Production Revision"),
    "yellow": ("Yellow Revision", (255, 249, 196), "3rd Studio Production Revision"),
    "green": ("Green Revision", (220, 237, 200), "4th Studio Production Revision"),
    "goldenrod": ("Goldenrod Revision", (255, 224, 130), "5th Studio Production Revision"),
    "buff": ("Buff Revision", (245, 232, 199), "6th Studio Production Revision"),
    "salmon": ("Salmon Revision", (255, 204, 188), "7th Studio Production Revision"),
    "cherry": ("Cherry Revision", (248, 187, 208), "8th Studio Production Revision"),
    "tan": ("Tan Revision", (239, 224, 198), "9th Studio Production Revision"),
}


def _safe_latin1(text: str) -> str:
    """Ensure built-in Courier font never crashes on non-Latin-1 glyphs."""
    return text.encode("latin-1", errors="replace").decode("latin-1")


def _safe_script_text(text: str, tamil_enabled: bool) -> str:
    """Preserve Latin-1 + Tamil Unicode when NotoSansTamil is loaded; strip unsupported glyphs."""
    if not tamil_enabled:
        return _safe_latin1(text)
    out = []
    for ch in text:
        code = ord(ch)
        if code <= 0xFF or (0x0B80 <= code <= 0x0BFF):
            out.append(ch)
        else:
            out.append(" ")
    return "".join(out)


class _ScreenplayPDF(FPDF):
    def __init__(self, watermark: str = "", paper_color: str = "white") -> None:
        super().__init__(orientation="P", unit="in", format="Letter")
        self.watermark_text = watermark.strip()
        color_key = (paper_color or "white").strip().lower().replace("-", "_")
        label, rgb, reason = PAPER_COLOR_MAP.get(color_key, PAPER_COLOR_MAP["white"])
        self.paper_label = label
        self.paper_rgb = rgb
        self.paper_reason = reason
        self.tamil_enabled = False
        if _TAMIL_FONT_PATH.exists():
            self.add_font("NotoTamil", "", str(_TAMIL_FONT_PATH))
            self.set_fallback_fonts(["NotoTamil"])
            self.tamil_enabled = True
        self.set_margins(1.5, 1.0, 1.0)
        self.set_auto_page_break(auto=True, margin=1.0)

    def header(self) -> None:
        # 1. Paint Colored Revision Paper background
        if self.paper_rgb != (255, 255, 255):
            self.set_fill_color(*self.paper_rgb)
            self.rect(0, 0, 8.5, 11.0, style="F")

        # 2. Page number (top-right, omitted on Page 1)
        if self.page_no() > 1:
            self.set_font("Courier", "", 10)
            self.set_text_color(45, 45, 45)
            self.set_xy(6.8, 0.5)
            self.cell(0.7, 0.25, f"{self.page_no()}.", align="R")

        # 3. Diagonal crew/anti-leak watermark
        if self.watermark_text:
            self.set_font("Helvetica", "B", 34)
            wm_rgb = (175, 85, 85) if self.paper_rgb == (236, 128, 128) else (200, 200, 200)
            self.set_text_color(*wm_rgb)
            with self.rotation(angle=38, x=4.25, y=5.5):
                self.set_xy(1.0, 5.2)
                self.cell(6.5, 0.8, _safe_latin1(self.watermark_text.upper()), align="C")
        self.set_text_color(18, 18, 18)


def _write_section_banner(pdf: _ScreenplayPDF, label: str, title: str) -> None:
    pdf.add_page()
    pdf.set_font("Courier", "B", 10)
    pdf.set_xy(1.5, 1.0)
    pdf.cell(6.0, 0.22, _safe_latin1(label.upper()), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font("Courier", "B", 15)
    pdf.set_x(1.5)
    pdf.cell(6.0, 0.32, _safe_latin1(title.upper()), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(0.15)
    pdf.set_font("Courier", "", 11)


def generate_screenplay_pdf_bytes(
    title: str,
    director: str,
    version_number: int,
    revision_color: str,
    raw_text: str,
    watermark: str = "",
    include_title_page: bool = True,
    paper_color: str = "white",
    logline: str = "",
    synopsis: str = "",
    characters: list[dict] | None = None,
    one_line_scenes: list[dict] | None = None,
    treatment_items: list[dict] | None = None,
    include_logline: bool = False,
    include_characters: bool = False,
    include_one_line: bool = False,
    include_treatment: bool = False,
    include_screenplay: bool = True,
) -> bytes:
    """
    Render a full 6-Part Bound Script PDF or standard shooting script on optional colored paper:
      1. Page 1: Title & Director + Revision Paper badge
      2. Page 2: Logline & Synopsis
      3. Character Sketches
      4. One-Line Order
      5. Treatment
      6. Formatted WGA Screenplay
    """
    pdf = _ScreenplayPDF(watermark=watermark, paper_color=paper_color)

    # 1. Page 1 — Title & Director
    if include_title_page:
        pdf.add_page()
        pdf.set_font("Courier", "B", 20)
        pdf.set_xy(1.5, 3.8)
        pdf.multi_cell(5.5, 0.36, _safe_latin1(title.upper()), align="C")
        pdf.ln(0.3)
        pdf.set_font("Courier", "", 12)
        if director.strip():
            pdf.set_x(1.5)
            pdf.cell(5.5, 0.25, _safe_latin1(f"Written & Directed by {director}"), align="C", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.ln(0.25)
        pdf.set_x(1.5)
        pdf.cell(
            5.5,
            0.25,
            _safe_latin1(f"Draft v{version_number} ({revision_color}) · {pdf.paper_label}"),
            align="C",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        pdf.set_xy(1.5, 9.5)
        pdf.set_font("Courier", "", 9)
        pdf.cell(5.5, 0.2, _safe_latin1(f"Paper Stock: {pdf.paper_label} — {pdf.paper_reason}"), align="C", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    # 2. Page 2 — Logline & Synopsis
    if include_logline and (logline.strip() or synopsis.strip()):
        _write_section_banner(pdf, "Dr.Screenplay · Bound Script Flow", "Logline & Synopsis")
        if logline.strip():
            pdf.set_font("Courier", "B", 11)
            pdf.set_x(1.5)
            pdf.cell(6.0, 0.24, "LOGLINE", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font("Courier", "", 11)
            pdf.set_x(1.5)
            pdf.multi_cell(6.0, 0.22, _safe_script_text(logline.strip(), pdf.tamil_enabled))
            pdf.ln(0.25)
        if synopsis.strip():
            pdf.set_font("Courier", "B", 11)
            pdf.set_x(1.5)
            pdf.cell(6.0, 0.24, "SYNOPSIS", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font("Courier", "", 11)
            pdf.set_x(1.5)
            pdf.multi_cell(6.0, 0.22, _safe_script_text(synopsis.strip(), pdf.tamil_enabled))

    # 3. Section 3 — Character Sketches
    if include_characters and characters:
        _write_section_banner(pdf, "WorldBook Dossier", "Character Sketches")
        for ch in characters:
            name = str(ch.get("name", "CHARACTER")).upper()
            desc = str(ch.get("description") or "").strip()
            arc = str(ch.get("arc_summary") or "").strip()
            pdf.set_font("Courier", "B", 12)
            pdf.set_x(1.5)
            pdf.cell(6.0, 0.24, _safe_script_text(name, pdf.tamil_enabled), new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            pdf.set_font("Courier", "", 10.5)
            if desc:
                pdf.set_x(1.7)
                pdf.multi_cell(5.8, 0.2, _safe_script_text(desc, pdf.tamil_enabled))
            if arc:
                pdf.set_x(1.7)
                pdf.multi_cell(5.8, 0.2, _safe_script_text(f"Arc: {arc}", pdf.tamil_enabled))
            pdf.ln(0.15)

    # 4. Section 4 — One-Line Order
    if include_one_line and one_line_scenes:
        _write_section_banner(pdf, "Scene Architecture", f"One-Line Order ({len(one_line_scenes)} Scenes)")
        for idx, sc in enumerate(one_line_scenes, start=1):
            num = sc.get("scene_number") or str(idx)
            heading = sc.get("heading") or f"SCENE {num}"
            one_line = (sc.get("body_text") or sc.get("one_line") or "").splitlines()[0].strip()[:120]
            pdf.set_font("Courier", "B", 10.5)
            pdf.set_x(1.5)
            pdf.multi_cell(6.0, 0.2, _safe_script_text(f"{num}. {heading}", pdf.tamil_enabled))
            if one_line and one_line.upper() != heading.upper():
                pdf.set_font("Courier", "", 10)
                pdf.set_x(1.8)
                pdf.multi_cell(5.7, 0.19, _safe_script_text(one_line, pdf.tamil_enabled))
            pdf.ln(0.08)

    # 5. Section 5 — Treatment
    if include_treatment and treatment_items:
        _write_section_banner(pdf, "Narrative Treatment", "Scene-by-Scene Treatment")
        for idx, b in enumerate(treatment_items, start=1):
            b_title = str(b.get("title") or f"Beat {idx}")
            b_act = str(b.get("act_label") or "")
            b_sum = str(b.get("summary") or "").strip()
            pdf.set_font("Courier", "B", 11)
            pdf.set_x(1.5)
            pdf.multi_cell(6.0, 0.22, _safe_script_text(f"[{b_act}] {b_title}", pdf.tamil_enabled))
            if b_sum:
                pdf.set_font("Courier", "", 10.5)
                pdf.set_x(1.7)
                pdf.multi_cell(5.8, 0.2, _safe_script_text(b_sum, pdf.tamil_enabled))
            pdf.ln(0.12)

    # 6. Section 6 — Full Formatted Screenplay (WGA / Final Draft Courier Margins)
    if include_screenplay:
        pdf.add_page()
        pdf.set_font("Courier", "", 12)
        in_dialogue = False

        for raw_line in raw_text.splitlines():
            line = raw_line.strip()
            if not line:
                in_dialogue = False
                pdf.ln(0.18)
                continue

            safe = _safe_script_text(line, pdf.tamil_enabled)
            has_tamil = pdf.tamil_enabled and any(0x0B80 <= ord(ch) <= 0x0BFF for ch in safe)
            if has_tamil:
                pdf.set_font("NotoTamil", "", 12)
            is_heading = bool(re.match(r"^(?:[0-9]+[A-Za-z]?\s+)?(?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\b", line, re.IGNORECASE))
            is_transition = line.isupper() and line.endswith("TO:")
            is_char = (
                not is_heading
                and not is_transition
                and not in_dialogue
                and len(line) <= 36
                and line == line.upper()
                and any(ch.isalpha() for ch in line)
            )

            if is_heading:
                in_dialogue = False
                pdf.ln(0.1)
                if not has_tamil:
                    pdf.set_font("Courier", "B", 12)
                pdf.set_x(1.5)
                pdf.multi_cell(6.0, 0.2, safe.upper())
                pdf.set_font("Courier", "", 12)
            elif is_transition:
                in_dialogue = False
                pdf.set_x(5.0)
                pdf.multi_cell(2.5, 0.2, safe, align="R")
            elif is_char:
                in_dialogue = True
                pdf.ln(0.06)
                pdf.set_x(3.7)
                pdf.multi_cell(3.0, 0.2, safe)
            elif in_dialogue and line.startswith("(") and line.endswith(")"):
                pdf.set_x(3.1)
                pdf.multi_cell(2.5, 0.19, safe)
            elif in_dialogue:
                pdf.set_x(2.5)
                pdf.multi_cell(3.5, 0.19, safe)
            else:
                in_dialogue = False
                pdf.set_x(1.5)
                pdf.multi_cell(6.0, 0.2, safe)

            if has_tamil:
                pdf.set_font("Courier", "", 12)

    return bytes(pdf.output())
