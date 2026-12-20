"""Screenplay parser (Fountain / plain text) and Story-to-Screenplay draft assist."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass

from docx import Document
from pypdf import PdfReader
import xml.etree.ElementTree as ET


def extract_text_from_fdx_bytes(fdx_bytes: bytes) -> str:
    """Parse Final Draft (.fdx) XML into clean Fountain screenplay text."""
    try:
        root = ET.fromstring(fdx_bytes)
    except Exception:
        return fdx_bytes.decode("utf-8", errors="replace")
    lines: list[str] = []
    for para in root.findall(".//Content/Paragraph"):
        ptype = (para.attrib.get("Type") or "").strip()
        txt = "".join(t.text or "" for t in para.findall(".//Text")).strip()
        if not txt:
            continue
        if ptype == "Scene Heading":
            lines.append(f"\n{txt.upper()}")
        elif ptype == "Character":
            lines.append(f"\n{txt.upper()}")
        elif ptype == "Transition":
            lines.append(f"\n{txt.upper()}\n")
        else:
            lines.append(txt)
    return "\n".join(lines).strip()


def export_screenplay_to_fdx(raw_text: str) -> bytes:
    """Export Fountain screenplay text to Final Draft (.fdx) XML bytes."""
    root = ET.Element("FinalDraft", DocumentType="Script", Template="No", Version="5")
    content = ET.SubElement(root, "Content")
    in_dialogue = False
    for raw_ln in raw_text.splitlines():
        s = raw_ln.strip()
        if not s:
            in_dialogue = False
            continue
        is_heading = bool(re.match(r"^(?:[0-9]+[A-Za-z]?\s+)?(?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\b", s, re.IGNORECASE))
        is_trans = s.isupper() and s.endswith("TO:")
        is_char = not is_heading and not is_trans and not in_dialogue and len(s) <= 34 and s == s.upper() and any(c.isalpha() for c in s)
        if is_heading:
            ptype = "Scene Heading"
            in_dialogue = False
        elif is_trans:
            ptype = "Transition"
            in_dialogue = False
        elif is_char:
            ptype = "Character"
            in_dialogue = True
        elif in_dialogue and s.startswith("(") and s.endswith(")"):
            ptype = "Parenthetical"
        elif in_dialogue:
            ptype = "Dialogue"
        else:
            ptype = "Action"
            in_dialogue = False
        p = ET.SubElement(content, "Paragraph", Type=ptype)
        t = ET.SubElement(p, "Text")
        t.text = s
    xml_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    return xml_bytes


def _ocr_pdf_bytes_windows(pdf_bytes: bytes, max_pages: int = 200) -> str:
    """Offline Windows WinRT OCR fallback for scanned/image-only PDFs using pypdfium2 + Windows.Media.Ocr."""
    import subprocess
    import sys
    import tempfile

    if sys.platform != "win32":
        return ""
    try:
        import pypdfium2 as pdfium
    except Exception:
        return ""

    try:
        doc = pdfium.PdfDocument(io.BytesIO(pdf_bytes))
    except Exception:
        return ""

    page_count = min(len(doc), max_pages)
    if page_count <= 0:
        return ""

    ps_code = r"""
param([string]$Dir)
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Await($op, $t) { $asTaskGeneric.MakeGenericMethod($t).Invoke($null, @($op)).GetAwaiter().GetResult() }
$eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
if (-not $eng) { exit 0 }
Get-ChildItem -Path $Dir -Filter '*.png' | Sort-Object Name | ForEach-Object {
  $f = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($_.FullName)) ([Windows.Storage.StorageFile])
  $s = Await ($f.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $d = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($s)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp = Await ($d.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $res = Await ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
  Write-Output "===PAGE==="
  $res.Lines | ForEach-Object { Write-Output $_.Text }
}
"""
    with tempfile.TemporaryDirectory() as tmpdir:
        for i in range(page_count):
            try:
                img = doc[i].render(scale=1.5).to_pil()
                img.save(os.path.join(tmpdir, f"p_{i:04d}.png"))
            except Exception:
                continue
        ps_path = os.path.join(tmpdir, "run_ocr.ps1")
        with open(ps_path, "w", encoding="utf-8") as f:
            f.write(ps_code)
        try:
            out = subprocess.check_output(
                ["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps_path, "-Dir", tmpdir],
                text=True,
                timeout=240,
                errors="replace",
            )
        except Exception:
            return ""

    pages = [p.strip() for p in out.split("===PAGE===") if p.strip()]
    return "\n\n".join(pages).strip()


def _strip_repeated_pdf_headers(pages_text: list[str]) -> list[str]:
    """Remove running page headers/footers (e.g. 'Written by: ...' or page numbers) repeated across pages."""
    if len(pages_text) < 3:
        return pages_text

    from collections import Counter

    def _norm_key(line: str) -> str:
        s = re.sub(r"\d+", "#", line.strip().lower())
        s = re.sub(r"[^a-z#: ]+", "", s).strip()
        return s[:22]

    edge_counts: Counter[str] = Counter()
    for p in pages_text:
        lines = [ln.strip() for ln in p.splitlines() if ln.strip()]
        candidates = lines[:2] + lines[-2:]
        seen_on_page: set[str] = set()
        for c in candidates:
            if len(c) <= 75:
                k = _norm_key(c)
                if len(k) >= 6 and k not in seen_on_page:
                    seen_on_page.add(k)
                    edge_counts[k] += 1

    repeated_keys = {k for k, cnt in edge_counts.items() if cnt >= max(3, len(pages_text) // 4)}
    cleaned_pages: list[str] = []
    for p in pages_text:
        out_lines: list[str] = []
        raw_lines = p.splitlines()
        for idx, ln in enumerate(raw_lines):
            st = ln.strip()
            if not st:
                out_lines.append("")
                continue
            is_edge = idx < 3 or idx >= len(raw_lines) - 3
            if is_edge and re.fullmatch(r"(?:page\s*)?\d{1,4}\.?", st, re.IGNORECASE):
                continue
            if len(st) <= 75 and _norm_key(st) in repeated_keys:
                continue
            out_lines.append(ln)
        cleaned = "\n".join(out_lines).strip()
        if cleaned:
            cleaned_pages.append(cleaned)
    return cleaned_pages


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """Extract clean page-by-page text from an uploaded screenplay PDF (with automatic offline OCR fallback for scanned PDFs)."""
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages_text: list[str] = []
    for page in reader.pages:
        txt = page.extract_text() or ""
        if txt.strip():
            pages_text.append(txt.strip())
    if pages_text:
        pages_text = _strip_repeated_pdf_headers(pages_text)
        return "\n\n".join(pages_text).strip()
    ocr_text = _ocr_pdf_bytes_windows(pdf_bytes)
    if not ocr_text:
        return ""
    ocr_pages = [p.strip() for p in ocr_text.split("\n\n") if p.strip()]
    ocr_pages = _strip_repeated_pdf_headers(ocr_pages)
    return "\n\n".join(ocr_pages).strip()


def extract_text_from_docx_bytes(docx_bytes: bytes) -> str:
    """Extract clean paragraph and table text from an uploaded .docx story or script."""
    doc = Document(io.BytesIO(docx_bytes))
    parts: list[str] = []
    for p in doc.paragraphs:
        if p.text.strip():
            parts.append(p.text.strip())
    for table in doc.tables:
        for row in table.rows:
            row_vals = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_vals:
                parts.append(" | ".join(row_vals))
    return "\n\n".join(parts).strip()

SCENE_HEADING_RE = re.compile(
    r"^\s*(?:(?:SCENE|SC)\s*\.?\s*)?(?:(?P<num>[0-9]+[A-Za-z]?)\s*[.\-:]?\s+)?"
    r"(?P<ie>INT\.?/EXT\.?|EXT\.?\s*/\s*INT\.?|I/E\.?|INT\.?|EXT\.?|MONTAGE)"
    r"\s*(?P<rest>.*?)(?:\s*#(?P<fnum>[0-9A-Za-z.-]+)#)?\s*$",
    re.IGNORECASE,
)

TRANSITION_RE = re.compile(
    r"^\s*(?:WE\s+)?(FADE\s+(?:IN|OUT|TO)|CUT\s+TO|DISSOLVE\s+TO|SMASH\s+CUT|MATCH\s+CUT|IRIS\s+(?:IN|OUT)|BLACK\s*\.{0,3}|THE\s+END|CONTINUED).*$",
    re.IGNORECASE,
)

NON_CHARACTER_WORDS = {
    "INT", "EXT", "I/E", "SCENE", "SC", "DAY", "NIGHT", "MORNING", "EVENING",
    "DUSK", "DAWN", "CONTINUOUS", "MONTAGE", "FLASHBACK", "INTERCUT",
    "TREATMENT", "TITLE", "LOGLINE", "SYNOPSIS", "OPENING", "IDEA", "RECOGNIZES",
    "FADE", "CUT", "DISSOLVE", "SMASH", "MATCH", "BLACK", "END", "CONTINUED",
    "OMITTED", "ANGLE", "CLOSE", "WIDE", "INSERT", "BACK", "LATER", "SUPER",
}


def is_valid_character_name(raw_name: str) -> bool:
    """Return True if raw_name looks like a real screenplay character rather than a heading/transition/meta cue."""
    name = (raw_name or "").strip()
    if not name or len(name) < 2 or len(name) > 32:
        return False
    if not any(ch.isalpha() for ch in name):
        return False
    if name.startswith("(") or name.startswith("#") or name.endswith(":"):
        return False
    if SCENE_HEADING_RE.match(name) or TRANSITION_RE.match(name):
        return False
    if re.match(r"^(?:SC|SCENE|\d+)\b", name, re.IGNORECASE):
        return False
    if re.search(r"\b(?:INT\.?|EXT\.?|I/E\.?|OPENING\s+IDEA|STILL\s+TO\s+WRITE|WE\s+FADE|WE\s+CUT|FADE\s+OUT|FADE\s+IN|SMASH\s+CUT|MATCH\s+CUT)\b", name, re.IGNORECASE):
        return False
    if name.endswith(".") and not re.search(r"\b(?:MR|MRS|MS|DR|ST|JR|SR|PROF)\.$", name, re.IGNORECASE):
        return False
    tokens = [t.strip(".,-").upper() for t in name.split() if t.strip(".,-")]
    if tokens and all(t in NON_CHARACTER_WORDS for t in tokens):
        return False
    if len(tokens) == 1 and tokens[0] in NON_CHARACTER_WORDS:
        return False
    if any(t in {"TREATMENT", "LOGLINE", "SYNOPSIS", "MONTAGE", "FLASHBACK", "EVENING", "MORNING", "NIGHT"} for t in tokens):
        return False
    return True


def is_already_formatted_screenplay(raw_text: str) -> bool:
    """Detect if pasted/uploaded text is already a formatted Fountain/WGA screenplay."""
    if not raw_text or len(raw_text.strip()) < 120:
        return False
    heading_hits = 0
    for ln in raw_text.splitlines():
        if SCENE_HEADING_RE.match(ln):
            heading_hits += 1
            if heading_hits >= 4:
                return True
    return False

CHARACTER_CUE_RE = re.compile(r"^[A-Z][A-Z0-9\s\.\-\'\/\(\)]{1,38}$")


@dataclass
class ParsedScene:
    scene_index: int
    scene_number: str
    heading: str
    int_ext: str
    location: str
    time_of_day: str
    body_text: str
    content_hash: str


@dataclass
class ParsedScreenplay:
    scenes: list[ParsedScene]
    characters: list[str]


def _normalize_hash(text: str) -> str:
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()[:16]


def _split_location_and_time(rest: str) -> tuple[str, str]:
    parts = [p.strip() for p in re.split(r"\s+-\s+|\s+—\s+|\s+–\s+", rest) if p.strip()]
    if len(parts) >= 2:
        return " - ".join(parts[:-1]), parts[-1].upper()
    return rest.strip(), "DAY"


def parse_screenplay(raw_text: str) -> ParsedScreenplay:
    """Parse raw Fountain/plain-text screenplay into structured scenes and character cues."""
    lines = raw_text.replace("\r\n", "\n").split("\n")
    scenes: list[ParsedScene] = []
    characters_seen: dict[str, None] = {}

    current_heading = ""
    current_ie = "INT"
    current_location = ""
    current_time = "DAY"
    current_num = ""
    current_body: list[str] = []
    preamble: list[str] = []

    def flush_scene() -> None:
        nonlocal current_heading, current_body, current_num
        if not current_heading:
            return
        idx = len(scenes)
        num = current_num or str(idx + 1)
        body = "\n".join(current_body).strip()
        scenes.append(
            ParsedScene(
                scene_index=idx,
                scene_number=num,
                heading=current_heading.strip(),
                int_ext=current_ie,
                location=current_location,
                time_of_day=current_time,
                body_text=body,
                content_hash=_normalize_hash(f"{current_heading}\n{body}"),
            )
        )
        current_heading = ""
        current_num = ""
        current_body = []

    for i, line in enumerate(lines):
        match = SCENE_HEADING_RE.match(line)
        if match:
            flush_scene()
            ie_raw = match.group("ie").upper().rstrip(".")
            current_ie = "INT/EXT" if ("/" in ie_raw or "I/E" in ie_raw) else ie_raw
            current_num = (match.group("num") or match.group("fnum") or "").strip()
            rest = match.group("rest").strip()
            # Strip trailing shooting-script scene numbers like "... - NIGHT     1" or "... - NIGHT   42A"
            rest = re.sub(r"\s{2,}[0-9]+[A-Za-z]?\s*$", "", rest).strip()
            if current_num and re.search(rf"\s+{re.escape(current_num)}\s*$", rest, re.IGNORECASE):
                rest = re.sub(rf"\s+{re.escape(current_num)}\s*$", "", rest, flags=re.IGNORECASE).strip()
            current_location, current_time = _split_location_and_time(rest)
            current_heading = f"{current_ie}. {rest}"
            continue

        if current_heading:
            current_body.append(line)
        else:
            preamble.append(line)

        stripped = line.strip()
        if (
            stripped
            and CHARACTER_CUE_RE.match(stripped)
            and i + 1 < len(lines)
            and lines[i + 1].strip()
        ):
            clean_char = re.sub(r"\s*\(.*?\)\s*", "", stripped).strip()
            if is_valid_character_name(clean_char):
                characters_seen.setdefault(clean_char, None)

    flush_scene()

    if not scenes and raw_text.strip():
        body = raw_text.strip()
        scenes.append(
            ParsedScene(
                scene_index=0,
                scene_number="1",
                heading="INT. UNSPECIFIED LOCATION - DAY",
                int_ext="INT",
                location="UNSPECIFIED LOCATION",
                time_of_day="DAY",
                body_text=body,
                content_hash=_normalize_hash(body),
            )
        )

    return ParsedScreenplay(scenes=scenes, characters=list(characters_seen.keys()))


def extract_treatment_scenes(prose: str) -> list[dict]:
    """
    Parse a multi-scene treatment (numbered scenes, 'Scene N:', 'SC N', INT./EXT. headings,
    or paragraph beats) into an ordered One-Line Order scene list without dropping any scenes.
    """
    text = prose.strip()
    if not text:
        return []

    # 1. Split on explicit scene markers: "Scene 1:", "SC 1 -", "1.", "INT. ..."
    lines = text.splitlines()
    marker_re = re.compile(
        r"^\s*(?:(?:SCENE|SC)\s*#?\s*(\d+[A-Za-z]?)\s*[:.\-–]?\s*(.*)|"
        r"(\d{1,3})\s*[\.\)]\s+(.+)|"
        r"((?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\s+.+))$",
        re.IGNORECASE,
    )

    chunks: list[dict] = []
    cur_num: str | None = None
    cur_heading: str | None = None
    cur_lines: list[str] = []

    def _flush():
        nonlocal cur_num, cur_heading, cur_lines
        body = "\n".join(cur_lines).strip()
        if not body and not cur_heading:
            return
        idx = len(chunks) + 1
        summary_line = (cur_heading or (body.splitlines()[0] if body else f"Scene {idx}")).strip()
        chunks.append(
            {
                "scene_number": cur_num or str(idx),
                "raw_heading": cur_heading or "",
                "one_line": summary_line[:160],
                "treatment_text": body or summary_line,
            }
        )
        cur_num = None
        cur_heading = None
        cur_lines = []

    matched_markers = 0
    for ln in lines:
        m = marker_re.match(ln)
        if m:
            matched_markers += 1
            if cur_lines or cur_heading:
                _flush()
            if m.group(1):
                cur_num = m.group(1)
                cur_heading = m.group(2).strip()
            elif m.group(3):
                cur_num = m.group(3)
                cur_heading = m.group(4).strip()
            else:
                cur_num = str(len(chunks) + 1)
                cur_heading = m.group(5).strip()
            if cur_heading:
                cur_lines.append(cur_heading)
        else:
            if ln.strip() or cur_lines:
                cur_lines.append(ln)

    _flush()

    if matched_markers >= 2 and chunks:
        return chunks

    # Fallback: split by double newlines (paragraph-per-scene treatment), skipping meta lines
    meta_re = re.compile(r"^(?:title|author|director|written\s+by|logline|synopsis|opening\s+idea)\s*:", re.IGNORECASE)
    paras = [
        p.strip()
        for p in re.split(r"\n\s*\n+", text)
        if p.strip() and not (len(p.splitlines()) == 1 and meta_re.match(p.strip()))
    ]
    if not paras:
        paras = [p.strip() for p in re.split(r"\n\s*\n+", text) if p.strip()]
    return [
        {
            "scene_number": str(i + 1),
            "raw_heading": "",
            "one_line": p.splitlines()[0].strip()[:160],
            "treatment_text": p,
        }
        for i, p in enumerate(paras)
    ]


def _infer_slugline(text: str, idx: int) -> str:
    heading_match = SCENE_HEADING_RE.match(text.splitlines()[0].strip()) if text.strip() else None
    if heading_match:
        return text.splitlines()[0].strip().upper()
    lower = text.lower()
    is_ext = any(w in lower for w in ("street", "rain", "road", "outside", "garden", "beach", "roof", "forest", "harbour", "தெரு", "மழை", "வெளியே"))
    is_night = any(w in lower for w in ("night", "dark", "midnight", "moon", "lamp", "dawn", "இரவு", "இருள்"))
    ie = "EXT" if is_ext else "INT"
    tod = "NIGHT" if is_night else "DAY"
    words = re.sub(r"[^\w\s\u0B80-\u0BFF]", "", text.splitlines()[0] if text.strip() else "").split()
    loc_hint = " ".join(words[:4]).upper() if words else f"LOCATION {idx}"
    return f"{ie}. {loc_hint} - {tod}"


def enforce_wga_fountain_format(raw_text: str) -> str:
    """
    Post-process any LLM or local screenplay output to strictly enforce Film Riot / WGA Fountain rules:
    - Strip markdown code fences, bold/heading symbols (``` / ### / **)
    - Normalize 'SC 1. EXT. ...' or 'Scene 2:' to clean 'INT./EXT. LOCATION - DAY/NIGHT'
    - Convert inline 'Speaker: "line"' or 'Speaker "..." nu sollitu / says "..."' into proper ALL-CAPS CHARACTER + Dialogue
    - Guarantee blank lines before Scene Headings and Character cues
    """
    cleaned = re.sub(r"```[a-zA-Z]*\n?", "", raw_text)
    cleaned = cleaned.replace("```", "").replace("**", "")
    out: list[str] = []
    in_dialogue = False

    for raw_ln in cleaned.splitlines():
        ln = re.sub(r"^#{1,4}\s*", "", raw_ln).strip()
        if not ln:
            if out and out[-1] != "":
                out.append("")
            in_dialogue = False
            continue

        # Normalize "SC 1. EXT. KOVIL..." / "SCENE 2: INT. BAR..." -> "EXT. KOVIL..."
        sc_prefix = re.match(
            r"^(?:SCENE|SC)\s*\.?\s*\d+[A-Za-z]?\s*[:.\-–]?\s*((?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\b.+)$",
            ln,
            re.IGNORECASE,
        )
        if sc_prefix:
            ln = sc_prefix.group(1).strip()

        if SCENE_HEADING_RE.match(ln):
            if out and out[-1] != "":
                out.append("")
            out.append(ln.upper())
            out.append("")
            in_dialogue = False
            continue

        # Inline colon dialogue: "Oru relative: "Enna pa?"" or "ARJUN: Leave now."
        colon_dia = re.match(
            r'^([A-Za-z\u0B80-\u0BFF][A-Za-z0-9\s\.\-\u0B80-\u0BFF]{1,26})\s*:\s*["“]?(.+?)["”]?$',
            ln,
        )
        if colon_dia and not ln.lower().startswith(("title:", "credit:", "author:", "source:", "draft date:", "contact:", "revision:", "copyright:", "notes:")):
            speaker = re.sub(r"^(?:ORU|AN|A)\s+", "", colon_dia.group(1).strip(), flags=re.IGNORECASE).upper()
            spoken = colon_dia.group(2).strip().strip('"“”')
            if out and out[-1] != "":
                out.append("")
            out.extend([speaker, spoken, ""])
            in_dialogue = False
            continue

        # Embedded quote dialogue (EN + Tanglish/Tamil): 'Nikitha Pattunu "positeengala?" nu sollitu'
        quote_dia = re.search(
            r'([A-Za-z\u0B80-\u0BFF]{2,20})\s+(?:[^"“]{0,24})?["“](.+?)["”]\s*(?:nu\s+sollitu|nu\s+ketta|says|asks|whispers|replies|shouts|என்றார்|கேட்டார்)?',
            ln,
            re.IGNORECASE,
        )
        if quote_dia and len(quote_dia.group(2).strip()) >= 2:
            speaker = quote_dia.group(1).strip().upper()
            spoken = quote_dia.group(2).strip()
            before = ln[: quote_dia.start()].strip()
            after = ln[quote_dia.end() :].strip()
            if before:
                out.extend([before, ""])
            elif out and out[-1] != "":
                out.append("")
            out.extend([speaker, spoken, ""])
            if after:
                out.extend([after, ""])
            in_dialogue = False
            continue

        # Standard ALL-CAPS Character Cue
        is_trans = TRANSITION_RE.match(ln) is not None
        is_char = not is_trans and not in_dialogue and len(ln) <= 34 and ln == ln.upper() and any(c.isalpha() for c in ln) and not ln.startswith("(")
        if is_char:
            if out and out[-1] != "":
                out.append("")
            out.append(ln)
            in_dialogue = True
            continue

        out.append(ln)

    return "\n".join(out).strip()


def _local_scene_to_fountain(scene_item: dict, idx: int) -> str:
    """Format a single treatment scene deterministically with proper character-wise Fountain cues."""
    body = scene_item["treatment_text"].strip()
    slug = _infer_slugline(scene_item.get("raw_heading") or body, idx)
    cleaned_body = "\n".join(
        ln for ln in body.splitlines()
        if ln.strip().upper() != slug
    )
    return enforce_wga_fountain_format(f"{slug}\n\n{cleaned_body}")


def expand_single_scene_with_ai(
    scene_text: str,
    scene_number: str = "1",
    cinema_style: str = "General Cinema",
    language: str = "en",
    gemini_key: str = "",
    rag_context: str = "",
) -> tuple[str, str]:
    """Expand a single treatment beat/scene into character-wise Fountain screenplay format."""
    from app.services.llm_gateway import STYLE_FEW_SHOT_EXAMPLES, generate_with_llm

    example = STYLE_FEW_SHOT_EXAMPLES.get(cinema_style, STYLE_FEW_SHOT_EXAMPLES["Thriller"])
    prompt = (
        f"Convert Scene {scene_number} from this treatment into a complete, shooting-ready Fountain screenplay scene.\n"
        f"Style: {cinema_style} | Language Mode: {language}\n"
        "Rules:\n"
        "1. Start with a proper INT./EXT. LOCATION - DAY/NIGHT heading.\n"
        "2. Write crisp visual camera-ready action lines (no camera jargon).\n"
        "3. Format EVERY spoken line with ALL-CAPS CHARACTER NAME on its own line, optional (parenthetical), and distinct character dialogue.\n"
        "4. Preserve every plot event from the treatment.\n\n"
        f"REFERENCE FORMAT EXAMPLE:\n{example}\n\n"
        f"TREATMENT FOR SCENE {scene_number}:\n{scene_text.strip()}"
    )
    ai_out, engine = generate_with_llm(prompt, api_key=gemini_key, rag_context=rag_context)
    if ai_out:
        return enforce_wga_fountain_format(ai_out) + "\n", engine
    return _local_scene_to_fountain({"treatment_text": scene_text, "raw_heading": ""}, int(scene_number) if scene_number.isdigit() else 1) + "\n", "local_formatter"


def _local_prose_to_screenplay(prose: str, title: str | None = None) -> str:
    """Deterministic offline Story-to-Screenplay formatter preserving ALL detected scenes."""
    scenes = extract_treatment_scenes(prose)
    if not scenes:
        return ""
    out: list[str] = []
    if title:
        out.append(f"Title: {title.strip()}\n")
    for idx, sc in enumerate(scenes, start=1):
        out.append(_local_scene_to_fountain(sc, idx))
        out.append("")
    return "\n".join(out).strip() + "\n"


def prose_to_screenplay(
    prose: str,
    title: str | None = None,
    cinema_style: str = "General Cinema",
    language: str = "en",
    api_key: str = "",
) -> tuple[str, str]:
    """
    Convert multi-scene treatment/prose (including 34+ scenes) into a Fountain draft screenplay.
    Chunks scenes in batches so Gemini/Ollama/Odysseus never truncate later scenes, and falls back
    cleanly to deterministic scene-by-scene formatting.
    """
    from app.services.llm_gateway import STYLE_FEW_SHOT_EXAMPLES, generate_with_llm

    # Fast path: if the input is ALREADY a formatted Fountain/WGA screenplay (e.g. a real feature script like Whiplash),
    # preserve its original scenes & dialogue intact instead of rewriting through the LLM and timing out.
    if is_already_formatted_screenplay(prose):
        header = f"Title: {title.strip()}\n\n" if title and not re.match(r"^\s*title\s*:", prose, re.IGNORECASE) else ""
        cleaned_lines: list[str] = []
        for ln in prose.replace("\r\n", "\n").splitlines():
            ln_clean = re.sub(
                r"^(?:Written\s+by\s*:[^0-9\n]{1,60}?)\s+(?=(?:SC(?:ENE)?\s*\.?\s*)?\d{1,3}\s*\.\s*(?:INT|EXT|I/E))",
                "",
                ln,
                flags=re.I,
            )
            m = SCENE_HEADING_RE.match(ln_clean)
            if m and not (m.group("rest").strip()[:1].islower() and m.group("ie").upper().startswith("INT")):
                ie_raw = m.group("ie").upper().rstrip(".")
                ie = "INT/EXT" if ("/" in ie_raw or "I/E" in ie_raw) else ie_raw
                num = (m.group("num") or m.group("fnum") or "").strip()
                rest = re.sub(r"\s{2,}[0-9]+[A-Za-z]?\s*$", "", m.group("rest").strip()).strip()
                if num and re.search(rf"\s+{re.escape(num)}\s*$", rest, re.IGNORECASE):
                    rest = re.sub(rf"\s+{re.escape(num)}\s*$", "", rest, flags=re.IGNORECASE).strip()
                cleaned_lines.append(f"{ie}. {rest}")
            else:
                cleaned_lines.append(ln)
        return (header + "\n".join(cleaned_lines)).strip() + "\n", "imported_fountain"

    scenes = extract_treatment_scenes(prose)
    if not scenes:
        return "", "local_formatter"

    batch_size = 5
    formatted_chunks: list[str] = []
    used_engine = "local_formatter"

    if title:
        formatted_chunks.append(f"Title: {title.strip()}\n")

    for start in range(0, len(scenes), batch_size):
        batch = scenes[start : start + batch_size]
        batch_text = "\n\n".join(
            f"SCENE {sc['scene_number']}:\n{sc['treatment_text']}" for sc in batch
        )
        prompt = (
            f"Convert ALL {len(batch)} scenes below into properly formatted Fountain screenplay scenes.\n"
            f"Cinema Style: {cinema_style} | Language Mode: {language}\n"
            "Rules:\n"
            "- Output EVERY scene in order (do not merge or skip scenes).\n"
            "- Start each scene with INT./EXT. [ORIGINAL LOCATION] - DAY/NIGHT.\n"
            "- Format dialogue strictly with ALL-CAPS CHARACTER NAME on its own line, optional (parenthetical), and distinct character-wise dialogue.\n"
            "- Keep original language (English, Tamil Unicode, or Tanglish).\n"
            "- ONLY use characters, locations, and events from the source scenes below. NEVER invent or copy unrelated names.\n\n"
            f"{batch_text}"
        )
        ai_out, engine = generate_with_llm(prompt, api_key=api_key)
        if ai_out:
            # Guard against small-model hallucination/example leakage
            leaked_markers = ("ABANDONED SIGNAL ROOM", "KABIR", "HARBOUR DOCKYARD")
            upper_out = ai_out.upper()
            upper_src = batch_text.upper()
            if any(m in upper_out and m not in upper_src for m in leaked_markers):
                ai_out = ""
        if ai_out:
            formatted_chunks.append(enforce_wga_fountain_format(ai_out))
            used_engine = engine
        else:
            for offset, sc in enumerate(batch):
                formatted_chunks.append(_local_scene_to_fountain(sc, start + offset + 1))

    return "\n\n".join(formatted_chunks).strip() + "\n", used_engine
