"""Routes for ProofScript AI Analyzer, Beat Board / Bound Creator, Live Screenplay Writer, and Breakdown Stripboard."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi import APIRouter, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.db import get_connection
from app.services.deep_report import (
    build_dual_report_bundle,
    build_story_blueprint,
    enrich_20_section_report,
    generate_co_write_options,
    generate_dual_report_pdf,
    get_sample_showcase_reports,
    run_story_lab_tool,
)
from app.services.llm_gateway import build_project_rag_context, check_ollama_available, generate_with_llm
from app.services.proofscript_ai import (
    analyze_screenplay,
    auto_extract_breakdown,
    build_shooting_schedule,
    expand_beat_to_scene,
    generate_beats_from_concept,
    generate_cinema_lab,
    generate_pitch_deck,
    generate_seal_certificate_pdf,
    generate_story_mentor_report,
    recommend_dp_optics,
    run_ai_copilot,
    suggest_scene_shots,
)
from app.services.screenplay_parser import (
    expand_single_scene_with_ai,
    extract_text_from_docx_bytes,
    extract_text_from_fdx_bytes,
    extract_text_from_pdf_bytes,
    extract_treatment_scenes,
    prose_to_screenplay,
)
from app.services.story_reasoner import run_story_forge_reasoning
from app.services.ai_director import run_ai_director_command
from app.services.structure_comparator import compare_story_structures
from app.services.version_migration import create_version_with_migration

router = APIRouter(tags=["writer-ai"])


class AnalyzeRequest(BaseModel):
    version_id: int | None = None
    roast_mode: bool = False


class BeatCreate(BaseModel):
    act_label: str = "Act I"
    beat_type: str = "Story Beat"
    title: str = Field(..., min_length=1)
    summary: str = ""
    color_hex: str = "#f59e0b"


class BeatGenerateRequest(BaseModel):
    logline: str = Field(..., min_length=1)
    genre: str = "Drama Thriller"
    framework: str = "3_act"
    replace_existing: bool = False


class BeatExpandRequest(BaseModel):
    title: str
    summary: str
    location: str = "STUDIO"
    int_ext: str = "INT"
    time_of_day: str = "NIGHT"
    character_name: str = "ARJUN"


class BreakdownCreate(BaseModel):
    version_id: int
    scene_id: int
    category: str = "Props"
    name: str = Field(..., min_length=1)
    notes: str = ""
    color_hex: str = "#a855f7"


class CopilotRequest(BaseModel):
    mode: str = "rewrite_subtext"
    scene_text: str = ""
    question: str = ""
    instruction: str = ""


class CharacterBibleUpdate(BaseModel):
    description: str | None = None
    notes: str | None = None
    wardrobe_notes: str | None = None
    arc_summary: str | None = None
    color_hex: str | None = None


class LocationBibleUpdate(BaseModel):
    description: str | None = None
    lighting_notes: str | None = None
    palette_hex: str | None = None


@router.post("/api/projects/{project_id}/analyze")
def run_proofscript_analysis(project_id: int, payload: AnalyzeRequest) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = (
            conn.execute(
                "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
                (payload.version_id, project_id),
            ).fetchone()
            if payload.version_id
            else conn.execute(
                "SELECT * FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
                (project_id,),
            ).fetchone()
        )
        if not ver:
            raise HTTPException(status_code=404, detail="No screenplay version found")
        scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (ver["id"],),
            ).fetchall()
        ]
        from app.services.screenplay_parser import is_valid_character_name
        chars = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM characters WHERE project_id = ? ORDER BY name",
                (project_id,),
            ).fetchall()
            if is_valid_character_name(r["name"])
        ]
        return {
            "version_id": ver["id"],
            "version_number": ver["version_number"],
            "revision_color": ver["revision_color"],
            **analyze_screenplay(ver["raw_text"], scenes, chars, roast_mode=payload.roast_mode),
        }


@router.get("/api/projects/{project_id}/beats")
def list_beats(project_id: int) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM beat_cards WHERE project_id = ? ORDER BY sort_order, id",
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/projects/{project_id}/beats", status_code=201)
def create_beat(project_id: int, payload: BeatCreate) -> dict:
    with get_connection() as conn:
        max_order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), 0) AS m FROM beat_cards WHERE project_id = ?",
            (project_id,),
        ).fetchone()["m"]
        cur = conn.execute(
            """
            INSERT INTO beat_cards (project_id, act_label, beat_type, title, summary, color_hex, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (project_id, payload.act_label, payload.beat_type, payload.title, payload.summary, payload.color_hex, int(max_order) + 1),
        )
        row = conn.execute("SELECT * FROM beat_cards WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


@router.post("/api/projects/{project_id}/beats/generate", status_code=201)
def generate_beats(project_id: int, payload: BeatGenerateRequest) -> list[dict]:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        if payload.replace_existing:
            conn.execute("DELETE FROM beat_cards WHERE project_id = ?", (project_id,))
        generated = generate_beats_from_concept(payload.logline, payload.genre, framework=payload.framework)
        max_order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), 0) AS m FROM beat_cards WHERE project_id = ?",
            (project_id,),
        ).fetchone()["m"]
        for i, b in enumerate(generated):
            conn.execute(
                """
                INSERT INTO beat_cards (project_id, act_label, beat_type, title, summary, color_hex, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (project_id, b["act_label"], b["beat_type"], b["title"], b["summary"], b["color_hex"], int(max_order) + i + 1),
            )
        rows = conn.execute(
            "SELECT * FROM beat_cards WHERE project_id = ? ORDER BY sort_order, id",
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.delete("/api/beats/{beat_id}")
def delete_beat(beat_id: int) -> dict:
    with get_connection() as conn:
        conn.execute("DELETE FROM beat_cards WHERE id = ?", (beat_id,))
        return {"deleted": True}


@router.post("/api/beats/expand-scene")
def expand_beat_scene(payload: BeatExpandRequest) -> dict:
    scene_text = expand_beat_to_scene(
        payload.title,
        payload.summary,
        location=payload.location,
        int_ext=payload.int_ext,
        time_of_day=payload.time_of_day,
        character_name=payload.character_name,
    )
    return {"scene_text": scene_text}


@router.get("/api/versions/{version_id}/breakdown")
def list_breakdown(version_id: int) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT b.*, s.scene_number, s.heading AS scene_heading
            FROM breakdown_elements b
            JOIN scenes s ON s.id = b.scene_id
            WHERE b.version_id = ?
            ORDER BY s.scene_index, b.category, b.id
            """,
            (version_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/versions/{version_id}/breakdown/auto")
def auto_breakdown(version_id: int) -> list[dict]:
    with get_connection() as conn:
        scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (version_id,),
            ).fetchall()
        ]
        if not scenes:
            raise HTTPException(status_code=404, detail="No scenes found for version")
        extracted = auto_extract_breakdown(scenes)
        for item in extracted:
            exists = conn.execute(
                "SELECT id FROM breakdown_elements WHERE version_id = ? AND scene_id = ? AND category = ? AND name = ?",
                (version_id, item["scene_id"], item["category"], item["name"]),
            ).fetchone()
            if not exists:
                conn.execute(
                    """
                    INSERT INTO breakdown_elements (version_id, scene_id, category, name, notes, color_hex)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (version_id, item["scene_id"], item["category"], item["name"], item["notes"], item["color_hex"]),
                )
        rows = conn.execute(
            """
            SELECT b.*, s.scene_number, s.heading AS scene_heading
            FROM breakdown_elements b
            JOIN scenes s ON s.id = b.scene_id
            WHERE b.version_id = ?
            ORDER BY s.scene_index, b.category, b.id
            """,
            (version_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/breakdown", status_code=201)
def add_breakdown_element(payload: BreakdownCreate) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO breakdown_elements (version_id, scene_id, category, name, notes, color_hex)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (payload.version_id, payload.scene_id, payload.category, payload.name, payload.notes, payload.color_hex),
        )
        row = conn.execute(
            """
            SELECT b.*, s.scene_number, s.heading AS scene_heading
            FROM breakdown_elements b
            JOIN scenes s ON s.id = b.scene_id
            WHERE b.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


@router.delete("/api/breakdown/{element_id}")
def delete_breakdown_element(element_id: int) -> dict:
    with get_connection() as conn:
        conn.execute("DELETE FROM breakdown_elements WHERE id = ?", (element_id,))
        return {"deleted": True}


@router.post("/api/projects/{project_id}/ai-copilot")
def ai_copilot(
    project_id: int,
    payload: CopilotRequest,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        scene_text = payload.scene_text
        if not scene_text.strip():
            ver = conn.execute(
                "SELECT raw_text FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
                (project_id,),
            ).fetchone()
            scene_text = ver["raw_text"] if ver else ""
        rag_ctx, rag_summary = build_project_rag_context(conn, project_id)
        res = run_ai_copilot(
            payload.mode,
            scene_text,
            question=payload.question,
            instruction=payload.instruction,
            override_key=x_gemini_key,
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            rag_context=rag_ctx,
        )
        res["rag_context"] = rag_summary
        return res


@router.get("/api/ai/engines")
def list_ai_engines() -> dict:
    ollama_models = check_ollama_available()
    return {
        "providers": [
            {"id": "auto", "label": "Auto (Gemini / Local Ollama / Built-in)"},
            {"id": "ollama", "label": "Self-Hosted Ollama LLM (Private)"},
            {"id": "openai_compat", "label": "OpenAI-Compatible / vLLM / RunPod"},
            {"id": "gemini", "label": "Google Gemini 2.5 Flash"},
        ],
        "ollama_reachable": len(ollama_models) > 0,
        "ollama_models": ollama_models,
    }


class LlmTestRequest(BaseModel):
    provider: str = "auto"
    endpoint: str = ""
    model: str = ""
    api_key: str = ""


@router.post("/api/ai/test-connection")
def test_llm_connection(payload: LlmTestRequest) -> dict:
    reply, engine = generate_with_llm(
        "Reply in 1 short sentence confirming Dr.Screenplay LLM connection is ready.",
        provider=payload.provider,
        endpoint=payload.endpoint,
        model=payload.model,
        api_key=payload.api_key,
    )
    return {
        "connected": reply is not None,
        "engine": engine,
        "sample": reply or "Using built-in deterministic Dr.Screenplay cinema engine.",
    }


@router.get("/api/projects/{project_id}/bible")
def get_visual_bible(project_id: int) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        from app.services.screenplay_parser import is_valid_character_name
        chars = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM characters WHERE project_id = ? ORDER BY name",
                (project_id,),
            ).fetchall()
            if is_valid_character_name(r["name"])
        ]
        locs = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM locations WHERE project_id = ? ORDER BY name",
                (project_id,),
            ).fetchall()
        ]
        return {"characters": chars, "locations": locs}


@router.patch("/api/characters/{character_id}")
def update_character_bible(character_id: int, payload: CharacterBibleUpdate) -> dict:
    with get_connection() as conn:
        fields = payload.model_dump(exclude_unset=True)
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(f"UPDATE characters SET {sets} WHERE id = ?", (*fields.values(), character_id))
        row = conn.execute("SELECT * FROM characters WHERE id = ?", (character_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Character not found")
        return dict(row)


@router.patch("/api/locations/{location_id}")
def update_location_bible(location_id: int, payload: LocationBibleUpdate) -> dict:
    with get_connection() as conn:
        fields = payload.model_dump(exclude_unset=True)
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(f"UPDATE locations SET {sets} WHERE id = ?", (*fields.values(), location_id))
        row = conn.execute("SELECT * FROM locations WHERE id = ?", (location_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Location not found")
        return dict(row)


class DpAdvisorRequest(BaseModel):
    scene_heading: str = ""
    scene_body: str = ""
    mood_prompt: str = ""


class FromStoryRequest(BaseModel):
    title: str = Field(..., min_length=1)
    director: str = ""
    story_text: str = Field(..., min_length=1)
    language: str = "en"
    target_format: str = "indie_feature"
    target_audience: str = "Pan-Indian / Regional Theatrical"
    cinema_style: str = "General Cinema"


@router.post("/api/projects/from-story", status_code=201)
def create_project_from_story(
    payload: FromStoryRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    """Turn written/pasted story prose or 34-scene treatment (EN, Tamil, or Tanglish) into a full Project + Screenplay + Beats + Breakdown + Blueprint."""
    screenplay_text, engine = prose_to_screenplay(
        payload.story_text,
        title=payload.title,
        cinema_style=payload.cinema_style,
        language=payload.language,
        api_key=x_gemini_key or "",
    )
    extracted = extract_treatment_scenes(payload.story_text)
    clean_logline_lines = [
        ln.strip()
        for ln in payload.story_text.splitlines()
        if ln.strip()
        and not ln.strip().lower().startswith(("script of ", "note:", "note ", "parts highlighted", "written by", "directed by", "title:"))
    ]
    auto_logline = (
        (clean_logline_lines[0][:160] if clean_logline_lines else "")
        or (extracted[0]["one_line"][:160] if extracted else "")
        or payload.story_text.strip()[:160]
    )
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO projects (title, director, logline, language, cinema_style) VALUES (?, ?, ?, ?, ?)",
            (payload.title.strip(), payload.director.strip(), auto_logline, payload.language, payload.cinema_style),
        )
        project_id = int(cur.lastrowid)
        created = create_version_with_migration(
            conn,
            project_id,
            screenplay_text,
            label="AI Story-to-Screenplay v1",
            source_filename="ai_story_draft.fountain",
        )
        ver_id = int(created["version"]["id"])
        if len(extracted) >= 3:
            beats = [
                {
                    "act_label": "Act I" if i < len(extracted) * 0.28 else ("Act II" if i < len(extracted) * 0.75 else "Act III"),
                    "beat_type": f"Scene {sc['scene_number']}",
                    "title": sc["one_line"][:90],
                    "summary": sc["treatment_text"][:260],
                    "color_hex": "#E5A93B",
                }
                for i, sc in enumerate(extracted)
            ]
        else:
            beats = generate_beats_from_concept(payload.story_text[:240])
        for i, b in enumerate(beats):
            conn.execute(
                "INSERT INTO beat_cards (project_id, act_label, beat_type, title, summary, color_hex, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (project_id, b["act_label"], b["beat_type"], b["title"], b["summary"], b["color_hex"], i + 1),
            )
        scenes = [dict(r) for r in conn.execute("SELECT * FROM scenes WHERE version_id = ?", (ver_id,)).fetchall()]
        for item in auto_extract_breakdown(scenes):
            conn.execute(
                "INSERT INTO breakdown_elements (version_id, scene_id, category, name, notes, color_hex) VALUES (?, ?, ?, ?, ?, ?)",
                (ver_id, item["scene_id"], item["category"], item["name"], item["notes"], item["color_hex"]),
            )
        blueprint = build_story_blueprint(
            scenes,
            payload.story_text,
            target_format=payload.target_format,
            target_audience=payload.target_audience,
        )
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return {**dict(proj), "engine": engine, "version_id": ver_id, "story_blueprint": blueprint}


@router.post("/api/projects/analyze-story-file")
async def analyze_story_file_endpoint(
    file: UploadFile = File(...),
    enrich: bool = Form(False),
    cinema_style: str = Form("General Cinema"),
) -> dict:
    """Read an uploaded .pdf/.docx/.txt/.md script or treatment, detect Action/Dialogue/V.O./Montage/Song cues, and return a confirmation preview."""
    raw = await file.read()
    lower_name = (file.filename or "").lower()
    is_pdf = lower_name.endswith(".pdf") or raw[:4] == b"%PDF"
    is_docx = lower_name.endswith(".docx")
    if is_pdf:
        text = extract_text_from_pdf_bytes(raw)
    elif is_docx:
        text = extract_text_from_docx_bytes(raw)
    else:
        text = raw.decode("utf-8", errors="replace")
    if not text.strip():
        raise HTTPException(
            status_code=400,
            detail="Could not extract selectable text from this file.",
        )

    from app.services.screenplay_parser import (
        SCENE_HEADING_RE,
        is_already_formatted_screenplay,
        is_valid_character_name,
        parse_screenplay,
    )

    is_formatted = is_already_formatted_screenplay(text)
    formatted_text, engine = prose_to_screenplay(
        text,
        title=Path(file.filename or "UNTITLED").stem.replace("_", " ").upper(),
        cinema_style=cinema_style,
    )

    if enrich:
        upper_all = formatted_text.upper()
        enrichment_notes: list[str] = []
        lines = formatted_text.splitlines()
        has_vo = "(V.O.)" in upper_all or "(O.S.)" in upper_all
        has_montage = "MONTAGE" in upper_all or "SERIES OF SHOTS" in upper_all
        has_song = any(k in upper_all for k in ("SONG", "BGM", "MUSIC CUE", "♪"))

        # Insert clean cinema cue suggestions at natural scene boundaries if missing
        out_lines: list[str] = []
        scene_seen = 0
        for ln in lines:
            out_lines.append(ln)
            if SCENE_HEADING_RE.match(ln):
                scene_seen += 1
                if scene_seen == 1 and not has_vo:
                    out_lines.append("")
                    out_lines.append("NARRATOR (V.O.)")
                    out_lines.append("(reflective)")
                    out_lines.append("Every frame begins with what we choose not to say.")
                    enrichment_notes.append("Added opening V.O. cue")
                    has_vo = True
                elif scene_seen == 2 and not has_montage:
                    out_lines.append("")
                    out_lines.append("MONTAGE - PASSAGE OF TIME")
                    out_lines.append("- Quick visual cuts establish rhythm, props, and character routine.")
                    enrichment_notes.append("Added Montage sequence beat")
                    has_montage = True
                elif scene_seen == 3 and not has_song:
                    out_lines.append("")
                    out_lines.append("SONG / MUSIC PLACEMENT: Motivated background theme underscores the emotional turn.")
                    enrichment_notes.append("Added Song / Music placement cue")
                    has_song = True
        formatted_text = "\n".join(out_lines)
    else:
        enrichment_notes = []

    parsed_sp = parse_screenplay(formatted_text)
    scene_count = len(parsed_sp.scenes)
    action_count = 0
    dialogue_count = 0
    in_dial = False
    for ln in formatted_text.splitlines():
        st = ln.strip()
        if not st:
            in_dial = False
            continue
        if SCENE_HEADING_RE.match(st):
            in_dial = False
            continue
        if st == st.upper() and is_valid_character_name(st):
            in_dial = True
            continue
        if in_dial and st.startswith("(") and st.endswith(")"):
            continue
        if in_dial:
            dialogue_count += 1
        else:
            action_count += 1

    upper_fmt = formatted_text.upper()
    vo_count = len(re.findall(r"\((?:V\.O\.|O\.S\.)\)", upper_fmt))
    montage_count = len(re.findall(r"\b(?:MONTAGE|SERIES OF SHOTS)\b", upper_fmt))
    song_count = len(re.findall(r"\b(?:SONG|MUSIC PLACEMENT|BGM\d*|♪)\b", upper_fmt))

    clean_logline_lines = [
        ln.strip()
        for ln in text.splitlines()
        if ln.strip()
        and not ln.strip().lower().startswith(
            ("script of ", "note:", "note ", "parts highlighted", "written by", "directed by", "title:")
        )
    ]

    return {
        "filename": file.filename or "uploaded_script",
        "title_guess": Path(file.filename or "UNTITLED").stem.replace("_", " ").upper(),
        "logline_guess": (clean_logline_lines[0][:160] if clean_logline_lines else ""),
        "is_formatted_screenplay": is_formatted,
        "engine": engine,
        "enrichment_notes": enrichment_notes,
        "stats": {
            "scenes": scene_count,
            "characters": len(parsed_sp.characters),
            "actions": action_count,
            "dialogues": dialogue_count,
            "vo_cues": vo_count,
            "montages": montage_count,
            "songs": song_count,
        },
        "preview_text": formatted_text,
    }


@router.post("/api/projects/from-story-file", status_code=201)
async def create_project_from_story_file(
    title: str = Form(...),
    director: str = Form(""),
    target_format: str = Form("indie_feature"),
    target_audience: str = Form("Pan-Indian / Regional Theatrical"),
    file: UploadFile = File(...),
) -> dict:
    """Upload a story/treatment .txt, .docx, or .pdf file and auto-build Project + Screenplay + Beats + Breakdown + Blueprint."""
    raw = await file.read()
    lower_name = (file.filename or "").lower()
    is_pdf = lower_name.endswith(".pdf") or raw[:4] == b"%PDF"
    is_docx = lower_name.endswith(".docx")
    if is_pdf:
        text = extract_text_from_pdf_bytes(raw)
    elif is_docx:
        text = extract_text_from_docx_bytes(raw)
    else:
        text = raw.decode("utf-8", errors="replace")
    if not text.strip():
        msg = (
            "Could not extract selectable text from this PDF (scanned/image-based PDFs need OCR, or paste text / upload .txt or .docx)."
            if is_pdf
            else "Uploaded story file is empty"
        )
        raise HTTPException(status_code=400, detail=msg)
    return create_project_from_story(
        FromStoryRequest(
            title=title,
            director=director,
            story_text=text,
            target_format=target_format,
            target_audience=target_audience,
        ),
        x_gemini_key=None,
    )


@router.post("/api/projects/{project_id}/ai-dp-advisor")
def ai_dp_advisor(
    project_id: int,
    payload: DpAdvisorRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    return recommend_dp_optics(
        payload.scene_heading,
        payload.scene_body,
        mood_prompt=payload.mood_prompt,
        override_key=x_gemini_key,
    )


@router.post("/api/versions/{version_id}/scenes/{scene_id}/ai-shots", status_code=201)
def ai_generate_shots(version_id: int, scene_id: int) -> list[dict]:
    with get_connection() as conn:
        sc = conn.execute(
            "SELECT s.*, v.is_current FROM scenes s JOIN screenplay_versions v ON v.id = s.version_id WHERE s.id = ? AND s.version_id = ?",
            (scene_id, version_id),
        ).fetchone()
        if not sc:
            raise HTTPException(status_code=404, detail="Scene not found")
        if not sc["is_current"] or sc["is_locked"]:
            raise HTTPException(status_code=409, detail="Scene is Director Locked or read-only")
        planned = suggest_scene_shots(sc["scene_number"], sc["heading"], sc["body_text"])
        created = []
        for idx, sh in enumerate(planned):
            cur = conn.execute(
                """
                INSERT INTO shot_cards
                    (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body,
                     sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description, notes, sort_order)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    version_id,
                    scene_id,
                    sh["shot_number"],
                    sh["shot_size"],
                    sh["angle"],
                    sh["movement"],
                    sh["camera_body"],
                    sh["sensor_preset"],
                    sh["focal_length_mm"],
                    sh["aperture_f"],
                    sh["subject_distance_m"],
                    sh["description"],
                    sh["notes"],
                    idx,
                ),
            )
            created.append(dict(conn.execute("SELECT * FROM shot_cards WHERE id = ?", (cur.lastrowid,)).fetchone()))
        return created


@router.post("/api/versions/{version_id}/scenes/{scene_id}/ai-line", status_code=201)
def ai_auto_line(version_id: int, scene_id: int) -> list[dict]:
    with get_connection() as conn:
        sc = conn.execute(
            "SELECT s.*, v.project_id, v.is_current FROM scenes s JOIN screenplay_versions v ON v.id = s.version_id WHERE s.id = ? AND s.version_id = ?",
            (scene_id, version_id),
        ).fetchone()
        if not sc:
            raise HTTPException(status_code=404, detail="Scene not found")
        if not sc["is_current"]:
            raise HTTPException(status_code=409, detail="Past versions are read-only")
        layer = conn.execute(
            "SELECT * FROM annotation_layers WHERE project_id = ? AND role IN ('dp', 'director') ORDER BY id LIMIT 1",
            (sc["project_id"],),
        ).fetchone()
        if not layer:
            raise HTTPException(status_code=400, detail="No annotation layer found")
        lines = [
            (f"{sc['scene_number']}A Master", "#38bdf8", "AI Master Wide coverage"),
            (f"{sc['scene_number']}B OTS", "#f59e0b", "AI Over-Shoulder coverage"),
            (f"{sc['scene_number']}C CU (Off)", "#f472b6", "AI Close-Up / Off-camera reaction"),
        ]
        body_lines = [ln.strip() for ln in sc["body_text"].splitlines() if ln.strip()]
        anchor = body_lines[0] if body_lines else ""
        out = []
        for label, color, note in lines:
            cur = conn.execute(
                """
                INSERT INTO annotations
                    (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading, note_text, color_hex, lining_label, status)
                VALUES (?, ?, ?, 'lining', ?, ?, ?, ?, ?, 'active')
                """,
                (version_id, scene_id, layer["id"], anchor, sc["heading"], note, color, label),
            )
            out.append(dict(conn.execute("SELECT * FROM annotations WHERE id = ?", (cur.lastrowid,)).fetchone()))
        return out


@router.post("/api/projects/{project_id}/ai-bible")
def ai_enrich_bible(project_id: int) -> dict:
    with get_connection() as conn:
        chars = conn.execute("SELECT * FROM characters WHERE project_id = ?", (project_id,)).fetchall()
        locs = conn.execute("SELECT * FROM locations WHERE project_id = ?", (project_id,)).fetchall()
        for c in chars:
            if not c["description"]:
                conn.execute(
                    """
                    UPDATE characters
                    SET description = ?, wardrobe_notes = ?, arc_summary = ?
                    WHERE id = ?
                    """,
                    (
                        f"AI Profile: Key dramatic voice driving scene momentum ({c['name']}).",
                        "Textured utilitarian wardrobe suited to location weather & night continuity.",
                        "Starts guarded under external pressure; forced into decisive action by climax.",
                        c["id"],
                    ),
                )
        for loc in locs:
            if not loc["lighting_notes"]:
                conn.execute(
                    """
                    UPDATE locations
                    SET description = ?, lighting_notes = ?
                    WHERE id = ?
                    """,
                    (
                        f"AI Set Brief: {loc['int_ext']} architectural space for {loc['name']}.",
                        "Warm practical tungsten key (3200K) balanced against cool ambient fill (5200K).",
                        loc["id"],
                    ),
                )
        chars_out = [
            dict(r)
            for r in conn.execute("SELECT * FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()
        ]
        locs_out = [
            dict(r)
            for r in conn.execute("SELECT * FROM locations WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()
        ]
        return {"characters": chars_out, "locations": locs_out}


@router.get("/api/versions/{version_id}/schedule")
def get_shooting_schedule(version_id: int) -> dict:
    with get_connection() as conn:
        ver = conn.execute("SELECT id FROM screenplay_versions WHERE id = ?", (version_id,)).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="Version not found")
        scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (version_id,),
            ).fetchall()
        ]
        return build_shooting_schedule(scenes)


@router.post("/api/projects/{project_id}/pitch-deck")
def build_pitch_deck(project_id: int, x_gemini_key: str | None = Header(default=None)) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
            (project_id,),
        ).fetchone()
        scenes = (
            [dict(r) for r in conn.execute("SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index", (ver["id"],)).fetchall()]
            if ver
            else []
        )
        chars = [dict(r) for r in conn.execute("SELECT * FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()]
        return generate_pitch_deck(dict(proj), scenes, chars, override_key=x_gemini_key)


@router.post("/api/projects/{project_id}/story-mentor")
def story_mentor_report(
    project_id: int,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, raw_text FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
            (project_id,),
        ).fetchone()
        raw_text = ver["raw_text"] if ver else ""
        scenes = (
            [dict(r) for r in conn.execute("SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index", (ver["id"],)).fetchall()]
            if ver
            else []
        )
        chars = [dict(r) for r in conn.execute("SELECT * FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()]
        rag_ctx, _ = build_project_rag_context(conn, project_id)
        base = generate_story_mentor_report(
            raw_text,
            scenes,
            chars,
            dict(proj),
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            api_key=x_gemini_key or "",
            rag_context=rag_ctx,
        )
        return enrich_20_section_report(base, raw_text, scenes, chars, dict(proj))


@router.post("/api/projects/{project_id}/cinema-lab")
def cinema_lab_report(
    project_id: int,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, raw_text FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
            (project_id,),
        ).fetchone()
        raw_text = ver["raw_text"] if ver else ""
        scenes = (
            [dict(r) for r in conn.execute("SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index", (ver["id"],)).fetchall()]
            if ver
            else []
        )
        chars = [dict(r) for r in conn.execute("SELECT * FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()]
        rag_ctx, _ = build_project_rag_context(conn, project_id)
        return generate_cinema_lab(
            raw_text,
            scenes,
            chars,
            dict(proj),
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            api_key=x_gemini_key or "",
            rag_context=rag_ctx,
        )


@router.get("/api/projects/{project_id}/seal-certificate")
def download_seal_certificate(project_id: int) -> Response:
    import hashlib
    from datetime import datetime, timezone

    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, version_number, revision_color, raw_text FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
            (project_id,),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="No draft version found")
        sha = hashlib.sha256(ver["raw_text"].encode("utf-8")).hexdigest()
        existing = conn.execute(
            "SELECT cert_code, created_at FROM seal_certificates WHERE project_id = ? AND sha256_hash = ?",
            (project_id, sha),
        ).fetchone()
        if existing:
            cert_code = existing["cert_code"]
            ts = existing["created_at"] + " UTC"
        else:
            cert_code = f"DS-2026-{sha[:6].upper()}"
            ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
            conn.execute(
                """
                INSERT OR IGNORE INTO seal_certificates (cert_code, project_id, version_id, title, author, sha256_hash)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (cert_code, project_id, ver["id"], proj["title"], proj["director"] or "Creator", sha),
            )
        pdf_bytes = generate_seal_certificate_pdf(
            title=f"{proj['title']} [{cert_code}]",
            director=proj["director"],
            version_number=ver["version_number"],
            revision_color=ver["revision_color"],
            sha256_hash=sha,
            timestamp_utc=ts,
        )
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={
                "Content-Disposition": f'attachment; filename="dr_screenplay_seal_{cert_code}.pdf"',
                "X-Seal-Code": cert_code,
            },
        )


class VerifySealRequest(BaseModel):
    query: str = Field(..., min_length=3)


@router.post("/api/verify-seal")
def verify_seal(payload: VerifySealRequest) -> dict:
    q = payload.query.strip()
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM seal_certificates WHERE UPPER(cert_code) = UPPER(?) OR LOWER(sha256_hash) = LOWER(?)",
            (q, q),
        ).fetchone()
        if not row:
            return {"verified": False, "message": "No matching Dr.Screenplay Seal Certificate found for that ID or SHA-256 hash."}
        return {"verified": True, "certificate": dict(row)}


class StoryLabRequest(BaseModel):
    tool: str = "roast"
    text: str = Field(..., min_length=1)
    industry: str = "Tamil"


@router.post("/api/lab/run")
def run_story_lab(
    payload: StoryLabRequest,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    return run_story_lab_tool(
        payload.tool,
        payload.text,
        payload.industry,
        provider=x_ai_provider,
        endpoint=x_ai_endpoint,
        model=x_ai_model,
        api_key=x_gemini_key or "",
    )


@router.get("/api/sample-reports")
def list_sample_reports() -> list[dict]:
    return get_sample_showcase_reports()


def _load_project_bundle(
    conn,
    project_id: int,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
) -> dict:
    proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not proj:
        raise HTTPException(status_code=404, detail="Project not found")
    ver = conn.execute(
        "SELECT * FROM screenplay_versions WHERE project_id = ? AND is_current = 1 LIMIT 1",
        (project_id,),
    ).fetchone()
    ver_dict = dict(ver) if ver else {"id": 0, "version_number": 1, "revision_color": "White", "raw_text": ""}
    scenes = (
        [dict(r) for r in conn.execute("SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index", (ver_dict["id"],)).fetchall()]
        if ver
        else []
    )
    chars = [dict(r) for r in conn.execute("SELECT * FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()]
    rag_ctx, _ = build_project_rag_context(conn, project_id)
    return build_dual_report_bundle(
        dict(proj),
        ver_dict,
        scenes,
        chars,
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        rag_context=rag_ctx,
    )


@router.get("/api/projects/{project_id}/report-bundle")
def get_dual_report_bundle(
    project_id: int,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    with get_connection() as conn:
        return _load_project_bundle(
            conn,
            project_id,
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            api_key=x_gemini_key or "",
        )


@router.get("/api/projects/{project_id}/report-pdf")
def download_dual_report_pdf(project_id: int, kind: str = "creator") -> Response:
    clean_kind = "producer" if kind.strip().lower() == "producer" else "creator"
    with get_connection() as conn:
        bundle = _load_project_bundle(conn, project_id)
        pdf_bytes = generate_dual_report_pdf(clean_kind, bundle)
        fname = f"dr_screenplay_{clean_kind}_report_p{project_id}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{fname}"'},
        )


class ExpandSceneRequest(BaseModel):
    scene_number: str = "1"
    scene_text: str = Field(..., min_length=1)
    cinema_style: str = "General Cinema"
    language: str = "en"


@router.post("/api/projects/{project_id}/expand-scene")
def expand_single_scene(
    project_id: int,
    payload: ExpandSceneRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    """Expand a single treatment scene into character-wise Fountain screenplay format."""
    with get_connection() as conn:
        proj = conn.execute("SELECT id, cinema_style, language FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        rag_ctx, _ = build_project_rag_context(conn, project_id)
        style = payload.cinema_style or (proj["cinema_style"] if "cinema_style" in proj.keys() else "General Cinema")
        lang = payload.language or (proj["language"] if "language" in proj.keys() else "en")
        formatted, engine = expand_single_scene_with_ai(
            payload.scene_text,
            scene_number=payload.scene_number,
            cinema_style=style,
            language=lang,
            gemini_key=x_gemini_key or "",
            rag_context=rag_ctx,
        )
        return {"scene_number": payload.scene_number, "formatted_scene": formatted, "engine": engine}


class VoiceAuditRequest(BaseModel):
    script_text: str = Field(..., min_length=1)


@router.post("/api/projects/{project_id}/voice-audit")
def audit_character_voices(project_id: int, payload: VoiceAuditRequest) -> dict:
    """Character Voice Consistency Guard & Dialogue Meter (checks distinctness + action/dialogue split)."""
    import re as _re

    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

    lines = payload.script_text.splitlines()
    char_lines: dict[str, list[str]] = {}
    action_words = 0
    dialogue_words = 0
    current_char: str | None = None

    for raw in lines:
        s = raw.strip()
        if not s:
            current_char = None
            continue
        is_heading = bool(_re.match(r"^(?:[0-9]+[A-Za-z]?\s+)?(?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\b", s, _re.IGNORECASE))
        is_trans = s.isupper() and s.endswith("TO:")
        is_char = not is_heading and not is_trans and not current_char and len(s) <= 36 and s == s.upper() and any(c.isalpha() for c in s)
        if is_heading or is_trans:
            current_char = None
        elif is_char:
            current_char = _re.sub(r"\s*\(.*?\)\s*", "", s).strip()
            char_lines.setdefault(current_char, [])
        elif current_char:
            if not (s.startswith("(") and s.endswith(")")):
                char_lines[current_char].append(s)
                dialogue_words += len(s.split())
        else:
            action_words += len(s.split())

    profiles = []
    for name, dl in sorted(char_lines.items(), key=lambda kv: len(kv[1]), reverse=True):
        if not dl:
            continue
        avg_words = round(sum(len(x.split()) for x in dl) / len(dl), 1)
        q_ratio = round(sum(1 for x in dl if "?" in x) / len(dl) * 100)
        profiles.append({
            "character": name,
            "line_count": len(dl),
            "avg_words_per_line": avg_words,
            "question_pct": q_ratio,
        })

    warnings: list[str] = []
    for i in range(len(profiles)):
        for j in range(i + 1, len(profiles)):
            p1, p2 = profiles[i], profiles[j]
            if abs(p1["avg_words_per_line"] - p2["avg_words_per_line"]) <= 1.2 and p1["line_count"] >= 3 and p2["line_count"] >= 3:
                warnings.append(
                    f"{p1['character']} ({p1['avg_words_per_line']}w/line) & {p2['character']} ({p2['avg_words_per_line']}w/line) have very similar cadence — vary sentence rhythm or subtext."
                )

    total_words = max(1, action_words + dialogue_words)
    return {
        "action_pct": round(action_words / total_words * 100),
        "dialogue_pct": round(dialogue_words / total_words * 100),
        "character_profiles": profiles[:12],
        "warnings": warnings[:5],
    }


@router.post("/api/ai/extract-file")
async def extract_ai_chat_file(file: UploadFile = File(...)) -> dict:
    """Extract clean text from .txt, .md, .fountain, .fdx, .docx, or .pdf for the AI Workspace."""
    raw = await file.read()
    name = (file.filename or "upload.txt").lower()
    if name.endswith(".pdf") or raw[:4] == b"%PDF":
        text = extract_text_from_pdf_bytes(raw)
    elif name.endswith(".docx"):
        text = extract_text_from_docx_bytes(raw)
    elif name.endswith(".fdx"):
        text = extract_text_from_fdx_bytes(raw)
    else:
        text = raw.decode("utf-8", errors="replace")
    return {"filename": file.filename or "upload.txt", "text": text.strip()}


class CompareStructuresRequest(BaseModel):
    script_text: str = ""


@router.post("/api/projects/{project_id}/compare-structures")
def compare_project_structures(
    project_id: int,
    payload: CompareStructuresRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    """Compare and score the script across Save the Cat, 3-Act, Hero's Journey, and Non-Linear/Tamil Interval."""
    with get_connection() as conn:
        try:
            return compare_story_structures(
                conn,
                project_id,
                payload.script_text,
                gemini_key=x_gemini_key or "",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


class AiDirectorRequest(BaseModel):
    command: str = Field(..., min_length=1)
    script_text: str = ""
    selected_scene_number: str = ""
    preserve_native_tone: bool = True


@router.post("/api/projects/{project_id}/ai-director")
def ai_director_execute(
    project_id: int,
    payload: AiDirectorRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    """Execute natural-language AI Director commands directly on the script or project."""
    with get_connection() as conn:
        try:
            return run_ai_director_command(
                conn,
                project_id,
                payload.command,
                script_text=payload.script_text,
                selected_scene_number=payload.selected_scene_number,
                preserve_native_tone=payload.preserve_native_tone,
                gemini_key=x_gemini_key or "",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


class StoryForgeRequest(BaseModel):
    raw_input: str = Field(..., min_length=1)
    goal: str = "Develop undeveloped story/treatment into a complete, ready-to-pitch screenplay"


@router.post("/api/projects/{project_id}/story-forge")
def story_forge_reasoning(
    project_id: int,
    payload: StoryForgeRequest,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    """Run the 4-Agent Tree-of-Thought Story Reasoning Loop (Architect -> Dramatist -> Script Doctor -> Pitch Producer)."""
    with get_connection() as conn:
        try:
            return run_story_forge_reasoning(
                conn,
                project_id,
                payload.raw_input,
                goal=payload.goal,
                gemini_key=x_gemini_key or "",
            )
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


class CoWriteOptionsRequest(BaseModel):
    weak_area: str = ""
    finding: str = ""
    user_idea: str = ""
    scene_text: str = ""


@router.post("/api/projects/{project_id}/co-write-options")
def co_write_options(
    project_id: int,
    payload: CoWriteOptionsRequest,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        rag_ctx, _ = build_project_rag_context(conn, project_id)
        return generate_co_write_options(
            payload.weak_area,
            payload.finding,
            payload.user_idea,
            payload.scene_text,
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            api_key=x_gemini_key or "",
            rag_context=rag_ctx,
        )
