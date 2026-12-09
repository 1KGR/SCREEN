"""Industry-standard Screenplay PDF generator (Courier layout, title page, optional crew watermark)."""

from __future__ import annotations

import re
from pathlib import Path
from fpdf import FPDF

_TAMIL_FONT_PATH = Path(__file__).resolve().parents[1] / "fonts" / "NotoSansTamil-Regular.ttf"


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
    def __init__(self, watermark: str = "") -> None:
        super().__init__(orientation="P", unit="in", format="Letter")
        self.watermark_text = watermark.strip()
        self.tamil_enabled = False
        if _TAMIL_FONT_PATH.exists():
            self.add_font("NotoTamil", "", str(_TAMIL_FONT_PATH))
            self.set_fallback_fonts(["NotoTamil"])
            self.tamil_enabled = True
        self.set_margins(1.5, 1.0, 1.0)
        self.set_auto_page_break(auto=True, margin=1.0)

    def header(self) -> None:
        if self.page_no() > 1:
            self.set_font("Courier", "", 10)
            self.set_text_color(90, 90, 90)
            self.set_xy(6.8, 0.5)
            self.cell(0.7, 0.25, f"{self.page_no()}.", align="R")
        if self.watermark_text:
            self.set_font("Helvetica", "B", 34)
            self.set_text_color(220, 220, 220)
            with self.rotation(angle=38, x=4.25, y=5.5):
                self.set_xy(1.0, 5.2)
                self.cell(6.5, 0.8, _safe_latin1(self.watermark_text.upper()), align="C")
        self.set_text_color(20, 20, 20)


def generate_screenplay_pdf_bytes(
    title: str,
    director: str,
    version_number: int,
    revision_color: str,
    raw_text: str,
    watermark: str = "",
    include_title_page: bool = True,
) -> bytes:
    """Render Fountain/plain screenplay text to an industry-formatted PDF byte buffer."""
    pdf = _ScreenplayPDF(watermark=watermark)

    if include_title_page:
        pdf.add_page()
        pdf.set_font("Courier", "B", 18)
        pdf.set_xy(1.5, 4.0)
        pdf.multi_cell(5.5, 0.35, _safe_latin1(title.upper()), align="C")
        pdf.ln(0.3)
        pdf.set_font("Courier", "", 12)
        if director.strip():
            pdf.set_x(1.5)
            pdf.cell(5.5, 0.25, _safe_latin1(f"Written / Directed by {director}"), align="C", ln=1)
        pdf.ln(0.2)
        pdf.set_x(1.5)
        pdf.cell(
            5.5,
            0.25,
            _safe_latin1(f"Draft v{version_number} ({revision_color} Revision) · Dr.Screenplay"),
            align="C",
            ln=1,
        )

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
            pdf.set_x(3.5)
            pdf.multi_cell(3.0, 0.2, safe)
        elif in_dialogue and line.startswith("(") and line.endswith(")"):
            pdf.set_x(3.0)
            pdf.multi_cell(2.8, 0.19, safe)
        elif in_dialogue:
            pdf.set_x(2.5)
            pdf.multi_cell(3.6, 0.19, safe)
        else:
            in_dialogue = False
            pdf.set_x(1.5)
            pdf.multi_cell(6.0, 0.2, safe)

        if has_tamil:
            pdf.set_font("Courier", "", 12)

    return bytes(pdf.output())
