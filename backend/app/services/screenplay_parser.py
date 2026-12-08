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


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """Extract clean page-by-page text from an uploaded screenplay PDF."""
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages_text: list[str] = []
    for page in reader.pages:
        txt = page.extract_text() or ""
        if txt.strip():
            pages_text.append(txt.strip())
    return "\n\n".join(pages_text).strip()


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
    r"^\s*(?:(?P<num>[0-9]+[A-Za-z]?)\s+)?"
    r"(?P<ie>INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)"
    r"\s+(?P<rest>.+?)(?:\s*#(?P<fnum>[0-9A-Za-z.-]+)#)?\s*$",
    re.IGNORECASE,
)

TRANSITION_RE = re.compile(
    r"^\s*(FADE\s+(?:IN|OUT|TO)|CUT\s+TO|DISSOLVE\s+TO|SMASH\s+CUT|MATCH\s+CUT|IRIS\s+(?:IN|OUT)).*$",
    re.IGNORECASE,
)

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
            rest = match.group("rest").strip()
            current_location, current_time = _split_location_and_time(rest)
            current_num = (match.group("num") or match.group("fnum") or "").strip()
            current_heading = f"{current_ie}. {rest}"
            continue

        if current_heading:
            current_body.append(line)
        else:
            preamble.append(line)

        stripped = line.strip()
        if (
            stripped
            and not TRANSITION_RE.match(stripped)
            and not stripped.startswith("(")
            and not stripped.startswith("#")
            and CHARACTER_CUE_RE.match(stripped)
            and i + 1 < len(lines)
            and lines[i + 1].strip()
        ):
            clean_char = re.sub(r"\s*\(.*?\)\s*", "", stripped).strip()
            if clean_char and len(clean_char) <= 32:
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


def _local_prose_to_screenplay(prose: str, title: str | None = None) -> str:
    """Deterministic offline Story-to-Screenplay formatter supporting English and Tamil prose."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", prose.strip()) if p.strip()]
    if not paragraphs:
        return ""

    out: list[str] = []
    if title:
        out.append(f"Title: {title.strip()}\n")

    for idx, para in enumerate(paragraphs, start=1):
        lower = para.lower()
        is_ext = any(w in lower for w in ("street", "rain", "road", "outside", "garden", "beach", "roof", "தெரு", "மழை", "வெளியே"))
        is_night = any(w in lower for w in ("night", "dark", "midnight", "moon", "lamp", "இரவு", "இருள்"))
        ie = "EXT" if is_ext else "INT"
        tod = "NIGHT" if is_night else "DAY"

        # Infer location hint from first few words
        words = re.sub(r"[^\w\s\u0B80-\u0BFF]", "", para).split()
        loc_hint = " ".join(words[:3]).upper() if words else f"SCENE {idx}"
        out.append(f"{ie}. {loc_hint} - {tod}")

        # Split quoted dialogue if present
        dialogue_match = re.search(r'([A-Za-z\u0B80-\u0BFF]+)\s+(?:says|asks|whispers|replies|என்றார்|கேட்டார்)[:\s]+["“](.+?)["”]', para, re.IGNORECASE)
        if dialogue_match:
            speaker = dialogue_match.group(1).upper()
            line = dialogue_match.group(2).strip()
            action = para[: dialogue_match.start()].strip()
            if action:
                out.append(action)
            out.append(f"\n{speaker}\n{line}\n")
        else:
            out.append(para + "\n")

    return "\n".join(out).strip() + "\n"


def prose_to_screenplay(prose: str, title: str | None = None) -> tuple[str, str]:
    """
    Convert story prose into a Fountain draft screenplay.
    Returns (draft_text, engine_used). Uses Gemini with transient retry & quota fast-fail
    when GEMINI_API_KEY is set, falling back cleanly to the offline structured formatter.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return _local_prose_to_screenplay(prose, title), "local_formatter"

    prompt = (
        "Convert the following story prose into a properly formatted Fountain screenplay. "
        "Preserve the original language (English or Tamil) for dialogue and action, use standard "
        "INT./EXT. LOCATION - DAY/NIGHT scene headings, uppercase character cues, and do not invent "
        "new plot events.\n\n"
        f"{prose.strip()}"
    )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")

    last_err: Exception | None = None
    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                candidates = data.get("candidates") or []
                if candidates:
                    text = candidates[0]["content"]["parts"][0]["text"]
                    return text.strip() + "\n", "gemini"
        except urllib.error.HTTPError as exc:
            last_err = exc
            # Fast-fail on quota / rate-limit errors (429) or auth errors (401/403)
            if exc.code in (400, 401, 403, 429):
                break
            # Retry transient server errors (500, 502, 503, 504) with exponential backoff
            if exc.code in (500, 502, 503, 504) and attempt < 2:
                time.sleep(0.6 * (2 ** attempt))
                continue
            break
        except Exception as exc:  # pragma: no cover - network fallback
            last_err = exc
            break

    _ = last_err
    return _local_prose_to_screenplay(prose, title), "local_fallback"
