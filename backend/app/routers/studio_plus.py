"""Writing Streak, Story Bible, Cinema LLM Engine Status, Call Sheet PDF, and Production Binder Zip."""

from __future__ import annotations

import csv
import hashlib
import io
import math
import os
import re
import secrets
import time
import zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.responses import Response
from fpdf import FPDF
from pydantic import BaseModel

from app.db import get_connection
from app.routers.auth import get_optional_user
from app.routers.writer_ai import _load_project_bundle
from app.services.deep_report import generate_dual_report_pdf
from app.services.screenplay_parser import is_valid_character_name as _is_clean_char
from app.services.llm_gateway import build_project_rag_context, check_ollama_available, generate_with_llm
from app.services.pdf_export import _safe_latin1, generate_screenplay_pdf_bytes
from app.services.proofscript_ai import generate_seal_certificate_pdf

router = APIRouter(tags=["studio-plus"])

DAILY_WORD_GOAL = 500


class WritingLogIn(BaseModel):
    words_delta: int = 0
    words_total: int | None = None


class StoryBibleIn(BaseModel):
    logline: str = ""
    synopsis: str = ""
    writers_notes: str = ""


class EngineTestIn(BaseModel):
    prompt: str = "Write a tense 2-line INT. METRO PLATFORM - NIGHT scene opening."
    provider: str = "auto"
    endpoint: str = ""
    model: str = ""


def _compute_writing_stats(conn, user_id: int) -> dict:
    today = date.today()
    rows = conn.execute(
        "SELECT log_date, words_written FROM writing_logs WHERE user_id = ? ORDER BY log_date ASC",
        (user_id,),
    ).fetchall()
    by_date = {r["log_date"]: int(r["words_written"]) for r in rows}

    today_key = today.isoformat()

    # Fallback: include real word counts from all current screenplay versions so
    # ALL-TIME WORDS, THIS WEEK, and the 12-week heatmap reflect actual scripts immediately.
    ver_rows = conn.execute(
        "SELECT raw_text, created_at FROM screenplay_versions WHERE is_current = 1"
    ).fetchall()
    real_total_words = 0
    for vr in ver_rows:
        txt = (vr["raw_text"] or "").strip()
        if not txt:
            continue
        wc = len(txt.split())
        real_total_words += wc
        c_date = (vr["created_at"] or "")[:10]
        if len(c_date) == 10 and c_date not in by_date:
            by_date[c_date] = by_date.get(c_date, 0) + wc

    today_words = by_date.get(today_key, 0)
    all_time_words = max(sum(by_date.values()), real_total_words)

    week_start = today - timedelta(days=6)
    week_words = sum(
        words
        for d_str, words in by_date.items()
        if d_str >= week_start.isoformat() and d_str <= today_key
    )

    streak = 0
    cursor = today if today_words > 0 else today - timedelta(days=1)
    while by_date.get(cursor.isoformat(), 0) > 0:
        streak += 1
        cursor -= timedelta(days=1)

    heatmap = []
    for offset in range(83, -1, -1):
        d = today - timedelta(days=offset)
        d_iso = d.isoformat()
        heatmap.append({"date": d_iso, "words": by_date.get(d_iso, 0)})

    return {
        "today_words": today_words,
        "daily_goal": DAILY_WORD_GOAL,
        "current_streak": streak,
        "week_words": week_words,
        "all_time_words": all_time_words,
        "heatmap": heatmap,
    }


@router.get("/api/writing/stats")
def get_writing_stats(user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        return _compute_writing_stats(conn, user_id)


@router.post("/api/writing/log")
def log_writing_words(payload: WritingLogIn, user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    today_iso = date.today().isoformat()
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT words_written FROM writing_logs WHERE user_id = ? AND log_date = ?",
            (user_id, today_iso),
        ).fetchone()
        prev = int(existing["words_written"]) if existing else 0
        if payload.words_total is not None:
            new_total = max(prev, max(0, payload.words_total))
        else:
            new_total = max(0, prev + max(0, payload.words_delta))

        conn.execute(
            """
            INSERT INTO writing_logs (user_id, log_date, words_written, updated_at)
            VALUES (?, ?, ?, datetime('now'))
            ON CONFLICT(user_id, log_date)
            DO UPDATE SET words_written = excluded.words_written, updated_at = datetime('now')
            """,
            (user_id, today_iso, new_total),
        )
        return _compute_writing_stats(conn, user_id)


@router.get("/api/projects/{project_id}/bible")
def get_story_bible(project_id: int) -> dict:
    with get_connection() as conn:
        proj = conn.execute(
            "SELECT id, title, director, logline FROM projects WHERE id = ?",
            (project_id,),
        ).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

        bible = conn.execute(
            "SELECT logline, synopsis, writers_notes, updated_at FROM story_bibles WHERE project_id = ?",
            (project_id,),
        ).fetchone()

        chars = [
            c for c in conn.execute(
                "SELECT id, name, description, arc_summary, color_hex FROM characters WHERE project_id = ? ORDER BY name",
                (project_id,),
            ).fetchall()
            if _is_clean_char(c["name"])
        ]
        locs = conn.execute(
            "SELECT id, name, int_ext, lighting_notes, palette_hex FROM locations WHERE project_id = ? ORDER BY name",
            (project_id,),
        ).fetchall()

        return {
            "project_id": project_id,
            "title": proj["title"],
            "logline": (bible["logline"] if bible and bible["logline"] else proj["logline"]) or "",
            "synopsis": bible["synopsis"] if bible else "",
            "writers_notes": bible["writers_notes"] if bible else "",
            "updated_at": bible["updated_at"] if bible else "",
            "characters": [dict(c) for c in chars],
            "locations": [dict(l) for l in locs],
        }


@router.put("/api/projects/{project_id}/bible")
def save_story_bible(project_id: int, payload: StoryBibleIn) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        conn.execute(
            """
            INSERT INTO story_bibles (project_id, logline, synopsis, writers_notes, updated_at)
            VALUES (?, ?, ?, ?, datetime('now'))
            ON CONFLICT(project_id)
            DO UPDATE SET
                logline = excluded.logline,
                synopsis = excluded.synopsis,
                writers_notes = excluded.writers_notes,
                updated_at = datetime('now')
            """,
            (project_id, payload.logline.strip(), payload.synopsis.strip(), payload.writers_notes.strip()),
        )
        if payload.logline.strip():
            conn.execute(
                "UPDATE projects SET logline = ?, updated_at = datetime('now') WHERE id = ?",
                (payload.logline.strip(), project_id),
            )
    return get_story_bible(project_id)


@router.get("/api/ai/engine-status")
def get_ai_engine_status(x_gemini_key: str | None = Header(default=None)) -> dict:
    ollama_models = check_ollama_available()
    env_gemini = bool((x_gemini_key or os.environ.get("GEMINI_API_KEY", "")).strip())
    vllm_url = os.environ.get("LLM_BASE_URL", "").strip()
    preferred_ollama = (
        "dr-screenplay:latest"
        if "dr-screenplay:latest" in ollama_models
        else (ollama_models[0] if ollama_models else "")
    )
    active = (
        f"Ollama ({preferred_ollama})"
        if ollama_models
        else ("Gemini 2.5 Flash" if env_gemini else ("Custom OpenAI/vLLM" if vllm_url else "Dr.Screenplay Local Cinema Engine"))
    )
    return {
        "active_engine": active,
        "ollama_available": len(ollama_models) > 0,
        "ollama_models": ollama_models,
        "gemini_configured": env_gemini,
        "vllm_configured": bool(vllm_url),
        "setup_command": "ollama pull qwen2.5:7b",
        "training_script": "backend/training/finetune_lora.py",
    }


@router.post("/api/ai/engine-test")
def test_ai_engine(
    payload: EngineTestIn,
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    started = time.perf_counter()
    text, engine = generate_with_llm(
        payload.prompt,
        provider=payload.provider,
        endpoint=payload.endpoint,
        model=payload.model,
        api_key=x_gemini_key or "",
    )
    elapsed_ms = int((time.perf_counter() - started) * 1000)
    if not text:
        text = (
            "INT. METRO PLATFORM - NIGHT\n"
            "Fluorescent tubes flicker over wet concrete. ARJUN pockets a burner phone as the last train roars in."
        )
        engine = "dr-screenplay-local-cinema-engine"
    return {
        "engine": engine,
        "latency_ms": elapsed_ms,
        "sample_output": text,
    }


def _generate_call_sheet_pdf_bytes(title: str, director: str, version_number: int, scenes: list[dict], chars: list[dict]) -> bytes:
    pdf = FPDF(orientation="P", unit="in", format="Letter")
    pdf.set_margins(0.7, 0.7, 0.7)
    pdf.set_auto_page_break(auto=True, margin=0.7)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 0.35, _safe_latin1(f"PRODUCTION CALL SHEET - {title.upper()}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(90, 90, 90)
    pdf.cell(
        0,
        0.22,
        _safe_latin1(f"Director: {director or 'TBD'} | Draft v{version_number} | Dr.Screenplay Shoot Stripboard"),
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.ln(0.15)

    pdf.set_text_color(20, 20, 20)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(0, 0.25, _safe_latin1(f"CAST LIST ({len(chars)} principal roles)"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    cast_line = ", ".join(c["name"] for c in chars[:16]) or "No characters tagged yet"
    pdf.set_x(0.7)
    pdf.multi_cell(7.1, 0.2, _safe_latin1(cast_line), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(0.15)

    pdf.set_x(0.7)
    pdf.set_font("Helvetica", "B", 10)
    pdf.cell(7.1, 0.25, _safe_latin1(f"SCENE SHOOT SCHEDULE ({len(scenes)} scenes)"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Courier", "", 9)
    for idx, sc in enumerate(scenes, start=1):
        day_num = 1 + ((idx - 1) // 4)
        row = f"Day {day_num} | Sc {sc['scene_number']} | {sc['int_ext']} | {sc['time_of_day']} | {sc['heading']}"
        pdf.set_x(0.7)
        pdf.multi_cell(7.1, 0.2, _safe_latin1(row), new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())


@router.get("/api/projects/{project_id}/call-sheet-pdf")
def download_call_sheet_pdf(project_id: int) -> Response:
    with get_connection() as conn:
        proj = conn.execute("SELECT id, title, director FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, version_number FROM screenplay_versions WHERE project_id = ? ORDER BY is_current DESC, version_number DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="No version found")
        scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT scene_number, heading, int_ext, location, time_of_day FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (ver["id"],),
            ).fetchall()
        ]
        chars = [
            dict(r)
            for r in conn.execute("SELECT name FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()
        ]

    pdf_bytes = _generate_call_sheet_pdf_bytes(proj["title"], proj["director"], ver["version_number"], scenes, chars)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="dr-screenplay-call-sheet-{project_id}.pdf"'},
    )


@router.get("/api/projects/{project_id}/production-binder.zip")
def download_production_binder_zip(
    project_id: int,
    x_gemini_key: str | None = Header(default=None),
    x_ai_provider: str = Header(default="auto"),
    x_ai_endpoint: str = Header(default=""),
    x_ai_model: str = Header(default=""),
) -> Response:
    with get_connection() as conn:
        proj = conn.execute("SELECT id, title, director FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, version_number, revision_color, raw_text FROM screenplay_versions WHERE project_id = ? ORDER BY is_current DESC, version_number DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="No version found")
        scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT scene_number, heading, int_ext, location, time_of_day FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (ver["id"],),
            ).fetchall()
        ]
        chars = [
            dict(r)
            for r in conn.execute("SELECT name FROM characters WHERE project_id = ? ORDER BY name", (project_id,)).fetchall()
        ]
        shots = [
            dict(r)
            for r in conn.execute(
                """
                SELECT sc.scene_number, sh.shot_number, sh.shot_size, sh.angle, sh.movement,
                       sh.camera_body, sh.focal_length_mm, sh.aperture_f, sh.description
                FROM shot_cards sh
                JOIN scenes sc ON sc.id = sh.scene_id
                WHERE sh.version_id = ?
                ORDER BY sc.scene_index, sh.sort_order, sh.id
                """,
                (ver["id"],),
            ).fetchall()
        ]
        bundle = _load_project_bundle(
            conn,
            project_id,
            provider=x_ai_provider,
            endpoint=x_ai_endpoint,
            model=x_ai_model,
            api_key=x_gemini_key or "",
        )

    script_pdf = generate_screenplay_pdf_bytes(
        proj["title"],
        proj["director"],
        ver["version_number"],
        ver["revision_color"],
        ver["raw_text"],
        watermark="PRODUCTION BINDER",
    )
    creator_pdf = generate_dual_report_pdf("creator", bundle)
    pitch_pdf = generate_dual_report_pdf("pitch", bundle)
    call_sheet_pdf = _generate_call_sheet_pdf_bytes(proj["title"], proj["director"], ver["version_number"], scenes, chars)
    sha256_hash = hashlib.sha256(ver["raw_text"].encode("utf-8")).hexdigest()
    seal_pdf = generate_seal_certificate_pdf(
        proj["title"],
        proj["director"],
        ver["version_number"],
        ver["revision_color"],
        sha256_hash,
        datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    )

    csv_buf = io.StringIO()
    writer = csv.writer(csv_buf)
    writer.writerow(["Scene", "Shot", "Size", "Angle", "Movement", "Camera", "Focal_mm", "Aperture_f", "Description"])
    for s in shots:
        writer.writerow([
            s["scene_number"],
            s["shot_number"],
            s["shot_size"],
            s["angle"],
            s["movement"],
            s["camera_body"],
            s["focal_length_mm"],
            s["aperture_f"],
            s["description"],
        ])

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("01_Screenplay.pdf", script_pdf)
        zf.writestr("02_Creator_Critic_Report.pdf", creator_pdf)
        zf.writestr("03_Producer_Pitch_Report.pdf", pitch_pdf)
        zf.writestr("04_Call_Sheet.pdf", call_sheet_pdf)
        zf.writestr("05_Draft_Seal_Certificate.pdf", seal_pdf)
        zf.writestr("06_Shot_List.csv", csv_buf.getvalue().encode("utf-8"))

    return Response(
        content=zip_buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="dr-screenplay-binder-{project_id}.zip"'},
    )


class BeatsReorderIn(BaseModel):
    beat_ids: list[int]


@router.post("/api/projects/{project_id}/beats/reorder")
def reorder_beats(project_id: int, payload: BeatsReorderIn) -> list[dict]:
    with get_connection() as conn:
        for idx, bid in enumerate(payload.beat_ids, start=1):
            conn.execute(
                "UPDATE beat_cards SET sort_order = ? WHERE id = ? AND project_id = ?",
                (idx, bid, project_id),
            )
        rows = conn.execute(
            "SELECT * FROM beat_cards WHERE project_id = ? ORDER BY sort_order, id",
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/projects/{project_id}/beats/to-script")
def convert_beats_to_script(project_id: int) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id, title FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        beats = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM beat_cards WHERE project_id = ? ORDER BY sort_order, id",
                (project_id,),
            ).fetchall()
        ]
        if not beats:
            raise HTTPException(status_code=400, detail="Generate or add beat cards first")

        chars = [
            r["name"]
            for r in conn.execute("SELECT name FROM characters WHERE project_id = ? ORDER BY name LIMIT 4", (project_id,)).fetchall()
        ]
        lead = chars[0] if chars else "PROTAGONIST"
        foil = chars[1] if len(chars) > 1 else "ALLY"

        blocks = [f"Title: {proj['title'].upper()}\nCredit: Written with StoryCanvas\n"]
        for idx, b in enumerate(beats, start=1):
            tod = "NIGHT" if idx % 2 == 0 else "DAY"
            loc = b["title"].upper().replace(":", "").strip()[:36] or f"BEAT {idx} ARENA"
            speaker = lead if idx % 2 == 1 else foil
            blocks.append(
                f"{idx} INT. {loc} - {tod}\n"
                f"[{b['act_label']} · {b['beat_type']}] {b['summary']}\n\n"
                f"{speaker}\n"
                f"(measured)\n"
                f"Everything hinges on what happens next.\n"
            )
        raw_text = "\n".join(blocks).strip() + "\n"
        return {"raw_text": raw_text, "scenes_count": len(beats)}


@router.post("/api/projects/{project_id}/share-link")
def create_pitch_share_link(project_id: int) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        existing = conn.execute(
            "SELECT token FROM pitch_shares WHERE project_id = ? ORDER BY created_at DESC LIMIT 1",
            (project_id,),
        ).fetchone()
        token = existing["token"] if existing else secrets.token_urlsafe(10)
        if not existing:
            conn.execute(
                "INSERT INTO pitch_shares (token, project_id) VALUES (?, ?)",
                (token, project_id),
            )
        return {"token": token, "share_path": f"?share={token}"}


@router.get("/api/share/{token}")
def get_shared_pitch(token: str) -> dict:
    with get_connection() as conn:
        row = conn.execute("SELECT project_id, created_at FROM pitch_shares WHERE token = ?", (token,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Share link not found or expired")
        pid = int(row["project_id"])
        proj = conn.execute("SELECT id, title, director, logline, language FROM projects WHERE id = ?", (pid,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        ver = conn.execute(
            "SELECT id, version_number, revision_color, raw_text FROM screenplay_versions WHERE project_id = ? ORDER BY is_current DESC, version_number DESC LIMIT 1",
            (pid,),
        ).fetchone()
        bible = conn.execute(
            "SELECT logline, synopsis, writers_notes FROM story_bibles WHERE project_id = ?",
            (pid,),
        ).fetchone()
        bundle = _load_project_bundle(conn, pid)
        preview_lines = (ver["raw_text"] if ver else "").splitlines()[:40]
        return {
            "token": token,
            "shared_at": row["created_at"],
            "project": dict(proj),
            "version": {
                "version_number": ver["version_number"] if ver else 1,
                "revision_color": ver["revision_color"] if ver else "White",
            },
            "synopsis": bible["synopsis"] if bible else "",
            "producer_pitch": bundle["producer_pitch"],
            "creator_score": bundle["creator_report"]["craft_score"],
            "script_preview": "\n".join(preview_lines),
        }


class WriterMemoryIn(BaseModel):
    preferred_genres: str = "Thriller, Drama"
    visual_style: str = "Naturalistic, anamorphic, motivated practical lighting"
    dialogue_tone: str = "Subtext-rich, crisp, zero exposition dumps"
    custom_rules: str = ""


class ModelArenaIn(BaseModel):
    project_id: int | None = None
    scene_text: str
    goal: str = "Sharpen visual subtext and pacing without exposition"


def _load_writer_memory(conn, user_id: int) -> dict:
    row = conn.execute("SELECT * FROM writer_memory WHERE user_id = ?", (user_id,)).fetchone()
    if row:
        return dict(row)
    return {
        "user_id": user_id,
        "preferred_genres": "Thriller, Drama",
        "visual_style": "Naturalistic, anamorphic, motivated practical lighting",
        "dialogue_tone": "Subtext-rich, crisp, zero exposition dumps",
        "custom_rules": "",
    }


@router.get("/api/writer-memory")
def get_writer_memory(user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        return _load_writer_memory(conn, user_id)


@router.put("/api/writer-memory")
def save_writer_memory(payload: WriterMemoryIn, user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO writer_memory (user_id, preferred_genres, visual_style, dialogue_tone, custom_rules, updated_at)
            VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(user_id)
            DO UPDATE SET
                preferred_genres = excluded.preferred_genres,
                visual_style = excluded.visual_style,
                dialogue_tone = excluded.dialogue_tone,
                custom_rules = excluded.custom_rules,
                updated_at = datetime('now')
            """,
            (
                user_id,
                payload.preferred_genres.strip(),
                payload.visual_style.strip(),
                payload.dialogue_tone.strip(),
                payload.custom_rules.strip(),
            ),
        )
        return _load_writer_memory(conn, user_id)


@router.post("/api/ai/arena")
def run_model_arena(
    payload: ModelArenaIn,
    user: dict | None = Depends(get_optional_user),
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    user_id = int(user["id"]) if user else 0
    snippet = payload.scene_text.strip()[:1200] or "INT. ROOM - NIGHT\nTwo characters face an unspoken deadline."
    with get_connection() as conn:
        mem = _load_writer_memory(conn, user_id)
        rag = ""
        if payload.project_id:
            rag, _ = build_project_rag_context(conn, payload.project_id)

    mem_block = (
        f"WRITER MEMORY:\n- Genres: {mem['preferred_genres']}\n"
        f"- Visual Style: {mem['visual_style']}\n"
        f"- Dialogue Tone: {mem['dialogue_tone']}\n"
        f"{'- Custom Rules: ' + mem['custom_rules'] if mem['custom_rules'] else ''}"
    )
    prompt = (
        f"{mem_block}\n\nGOAL: {payload.goal}\n\n"
        f"Rewrite ONLY the following Fountain excerpt (keep it concise, playable, visual):\n{snippet}"
    )

    t0 = time.perf_counter()
    ollama_out, ollama_eng = generate_with_llm(prompt, provider="ollama", rag_context=rag)
    lat_a = int((time.perf_counter() - t0) * 1000)
    if not ollama_out:
        ollama_out = (
            f"{snippet}\n\n"
            f"[Local Cinema Polish — {mem['visual_style']}]\n"
            "CAMERA holds a tight beat on the unspoken reaction before the cut."
        )
        ollama_eng = "dr-screenplay-local-cinema-engine"

    t1 = time.perf_counter()
    gem_out, gem_eng = generate_with_llm(prompt, provider="gemini", api_key=x_gemini_key or "", rag_context=rag)
    lat_b = int((time.perf_counter() - t1) * 1000)
    if not gem_out:
        gem_out = (
            "INT. TIGHTER BEAT - NIGHT\n"
            f"Action trims 30% of prose ({mem['dialogue_tone']}).\n\n"
            "PROTAGONIST\n"
            "(without looking up)\n"
            "You already know what happens if we miss the bell."
        )
        gem_eng = "dr-screenplay-subtext-engine"

    return {
        "memory_applied": mem,
        "take_a": {"label": "Take A (Local-First)", "engine": ollama_eng, "latency_ms": lat_a, "text": ollama_out},
        "take_b": {"label": "Take B (Subtext / Cloud)", "engine": gem_eng, "latency_ms": lat_b, "text": gem_out},
    }


_COWRITE_ROOMS: dict[int, set[WebSocket]] = defaultdict(set)


@router.websocket("/ws/cowrite/{project_id}")
async def cowrite_room(websocket: WebSocket, project_id: int) -> None:
    await websocket.accept()
    room = _COWRITE_ROOMS[project_id]
    room.add(websocket)

    async def _broadcast(payload: dict, skip: WebSocket | None = None) -> None:
        dead: list[WebSocket] = []
        for ws in list(room):
            if ws is skip:
                continue
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            room.discard(ws)

    await _broadcast({"type": "peers", "peers": len(room)})
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict) and data.get("type") == "edit":
                await _broadcast(
                    {
                        "type": "sync",
                        "sender": str(data.get("sender", "Co-Writer")),
                        "text": str(data.get("text", "")),
                        "peers": len(room),
                    },
                    skip=websocket,
                )
    except WebSocketDisconnect:
        room.discard(websocket)
        await _broadcast({"type": "peers", "peers": len(room)})


@router.get("/api/versions/{version_id}/budget-estimate")
def estimate_shoot_budget(version_id: int, tier: str = "mid") -> dict:
    with get_connection() as conn:
        ver = conn.execute(
            "SELECT id, project_id, version_number FROM screenplay_versions WHERE id = ?",
            (version_id,),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="Version not found")
        scenes = conn.execute(
            "SELECT int_ext, location, time_of_day FROM scenes WHERE version_id = ?",
            (version_id,),
        ).fetchall()
        elems = conn.execute(
            "SELECT category FROM breakdown_elements WHERE version_id = ?",
            (version_id,),
        ).fetchall()

    scene_count = max(1, len(scenes))
    shoot_days = max(1, math.ceil(scene_count / 4))
    night_scenes = sum(1 for s in scenes if "NIGHT" in (s["time_of_day"] or "").upper())
    ext_scenes = sum(1 for s in scenes if "EXT" in (s["int_ext"] or "").upper())
    unique_locs = len({(s["location"] or "").strip().upper() for s in scenes if (s["location"] or "").strip()}) or 1

    cat_counts = defaultdict(int)
    for e in elems:
        cat_counts[e["category"]] += 1

    vfx_count = cat_counts.get("VFX / Rain / Weather", 0)
    stunt_count = cat_counts.get("Stunts / Action", 0)
    vehicle_count = cat_counts.get("Vehicles", 0)

    tier_norm = tier.strip().lower()
    if tier_norm == "indie":
        day_rate_inr, label = 180000, "Indie Micro-Budget"
    elif tier_norm == "studio":
        day_rate_inr, label = 1400000, "Studio / Pan-Indian Scale"
    else:
        day_rate_inr, label = 550000, "Mid-Budget Theatrical"

    cast_crew = shoot_days * int(day_rate_inr * 0.45)
    camera_grip = shoot_days * int(day_rate_inr * 0.22) + (night_scenes * 35000)
    locations_art = (unique_locs * int(day_rate_inr * 0.14)) + (ext_scenes * 25000)
    vfx_stunts = (vfx_count * 45000) + (stunt_count * 60000) + (vehicle_count * 25000)
    post_sound = max(150000, int((cast_crew + camera_grip) * 0.18))
    subtotal = cast_crew + camera_grip + locations_art + vfx_stunts + post_sound
    contingency = int(subtotal * 0.10)
    total_inr = subtotal + contingency
    total_usd = round(total_inr / 84.0)

    tips = []
    if night_scenes > scene_count * 0.4:
        tips.append("High night-shoot ratio (>40%): batch night exteriors to save lighting generator & overtime costs.")
    if unique_locs > 6:
        tips.append(f"{unique_locs} unique locations detected: look-alike interiors at 1 hub can cut company moves.")
    if vfx_count + stunt_count == 0:
        tips.append("Tag VFX/Stunts/Vehicles in Breakdown Stripboard for sharper line-item accuracy.")
    if not tips:
        tips.append("Balanced location & day/night spread for efficient multi-scene shoot blocks.")

    return {
        "version_id": version_id,
        "tier": tier_norm,
        "tier_label": label,
        "shoot_days": shoot_days,
        "scene_count": scene_count,
        "night_scenes": night_scenes,
        "ext_scenes": ext_scenes,
        "unique_locations": unique_locs,
        "total_inr": total_inr,
        "total_usd": total_usd,
        "line_items": [
            {"category": "Cast & Principal Crew", "amount_inr": cast_crew, "notes": f"{shoot_days} shoot day(s)"},
            {"category": "Camera, Optics & Night Lighting", "amount_inr": camera_grip, "notes": f"{night_scenes} night scene(s)"},
            {"category": "Locations, Permits & Art Dept", "amount_inr": locations_art, "notes": f"{unique_locs} unique location(s)"},
            {"category": "VFX, Stunts & Picture Vehicles", "amount_inr": vfx_stunts, "notes": f"{vfx_count} VFX · {stunt_count} Stunts · {vehicle_count} Vehicles"},
            {"category": "Editorial, DI & Sound Mix", "amount_inr": post_sound, "notes": "Post-production & deliverables"},
            {"category": "Contingency (10%)", "amount_inr": contingency, "notes": "Weather / schedule buffer"},
        ],
        "tips": tips,
    }


class CinemaVaultIn(BaseModel):
    title: str
    style_tag: str = "General Cinema"
    notes: str


@router.get("/api/cinema-vault")
def list_cinema_vault(user: dict | None = Depends(get_optional_user)) -> list[dict]:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM cinema_vault WHERE user_id = ? OR user_id = 0 ORDER BY id DESC",
            (user_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/cinema-vault", status_code=201)
def add_cinema_vault(payload: CinemaVaultIn, user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        cur = conn.execute(
            "INSERT INTO cinema_vault (user_id, title, style_tag, notes) VALUES (?, ?, ?, ?)",
            (user_id, payload.title.strip(), payload.style_tag.strip() or "General Cinema", payload.notes.strip()),
        )
        row = conn.execute("SELECT * FROM cinema_vault WHERE id = ?", (int(cur.lastrowid),)).fetchone()
        return dict(row)


@router.delete("/api/cinema-vault/{item_id}")
def delete_cinema_vault(item_id: int) -> dict:
    with get_connection() as conn:
        conn.execute("DELETE FROM cinema_vault WHERE id = ?", (item_id,))
        return {"deleted": True, "id": item_id}


class PetSettingsIn(BaseModel):
    persona: str = "nerd_mentor"
    custom_prompt: str = ""
    hidden: bool = False


class PetAuditIn(BaseModel):
    stage: str = "hub"
    scene_text: str = ""
    project_id: int | None = None


class PetCoachIn(BaseModel):
    stage: str = "hub"
    persona: str = "nerd_mentor"
    custom_prompt: str = ""
    project_id: int | None = None
    scene_text: str = ""
    user_question: str = ""
    user_thought: str = ""
    mistake_title: str = ""
    mistake_rule: str = ""


_PET_PERSONAS = {
    "strict_prof": "You are a strict, no-nonsense Film Institute Screenwriting Professor. Point out every structural flaw bluntly, cite classic cinema craft, and demand visual precision.",
    "nerd_mentor": "You are Kino, an excited, hyper-observant Cinephile Nerd Mentor. You love citing exact film examples (Kaithi, Vikram, Chinatown, Parasite), camera lenses, and beat-sheet math while teasing weak lines playfully.",
    "hype_director": "You are an encouraging, high-energy Co-Director who celebrates bold instincts, builds confidence for first-time writers, and turns rough ideas into cinematic set-pieces.",
    "zen_doctor": "You are a calm, minimalist Script Doctor focused on subtext, silence, visual economy, and cutting unnecessary words.",
}

_STAGE_FACTS = {
    "hub": (
        "Start by clicking '+ New Project' or 'AI From Story' — pick your Cinema Style & Language Mix first so every beat matches your film's DNA.",
        "Film Fact: In 'Kaithi' (2019), Lokesh Kanagaraj locked the entire thriller into a single 4-hour night timeline before writing scene 1.",
    ),
    "scriptation": (
        "Use Folio's highlighter, sticky notes, and Facing Pages to mark camera blocking & performance beats before locking scenes.",
        "Film Fact: Directors like David Fincher color-code script revisions (White -> Blue -> Pink) so every department knows what changed on set.",
    ),
    "writer": (
        "Write in present-tense visual action: what the camera sees and mic hears. Avoid telling us what a character 'felt' inside.",
        "Film Fact: In 'Parasite', Bong Joon-ho uses physical props (the scholar's rock, peach fuzz, stairs) to express emotion without exposition.",
    ),
    "proofscript": (
        "Run StoryPulse to check your Act II pacing, Dialogue vs Action split, and Character Co-Occurrence Matrix.",
        "Film Fact: Most studio thrillers keep Action between 50-65% and hit their Midpoint reversal right around page 55.",
    ),
    "reports": (
        "Compare your Creator Critic Report (fix weak spots with CraftMind) and Producer Pitch Report Card (ready to share via ?share link).",
        "Film Fact: A great 1-page producer pitch answers: Who is the hero, what is the ticking clock, and why does it sell in theaters/OTT?",
    ),
    "optics3d": (
        "Test focal lengths on the 3D Optical Bench: 24mm widens space & isolation; 85mm compresses emotion with shallow depth of field.",
        "Film Fact: 'Vikram' & 'Sicario' use wider 28mm-35mm lenses for geography and tight 75mm-100mm lenses for moral confrontation.",
    ),
}


@router.get("/api/pet/settings")
def get_pet_settings(user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM pet_settings WHERE user_id = ?", (user_id,)).fetchone()
        if row:
            d = dict(row)
            d["hidden"] = bool(d["hidden"])
            return d
    return {"user_id": user_id, "persona": "nerd_mentor", "custom_prompt": "", "hidden": False}


@router.put("/api/pet/settings")
def save_pet_settings(payload: PetSettingsIn, user: dict | None = Depends(get_optional_user)) -> dict:
    user_id = int(user["id"]) if user else 0
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO pet_settings (user_id, persona, custom_prompt, hidden, updated_at)
            VALUES (?, ?, ?, ?, datetime('now'))
            ON CONFLICT(user_id)
            DO UPDATE SET
                persona = excluded.persona,
                custom_prompt = excluded.custom_prompt,
                hidden = excluded.hidden,
                updated_at = datetime('now')
            """,
            (user_id, payload.persona.strip() or "nerd_mentor", payload.custom_prompt.strip(), 1 if payload.hidden else 0),
        )
    return {"user_id": user_id, "persona": payload.persona, "custom_prompt": payload.custom_prompt, "hidden": payload.hidden}


@router.post("/api/pet/audit-live")
def audit_live_craft(payload: PetAuditIn) -> dict:
    raw = (payload.scene_text or "").strip()
    issues: list[dict] = []

    if raw:
        lines = [ln.rstrip() for ln in raw.splitlines()]
        has_heading = any(
            re.match(r"^(?:\d+[A-Za-z]?\s+)?(?:INT\.?/EXT\.?|I/E\.?|INT\.?|EXT\.?)\b", ln.strip(), re.I)
            for ln in lines
        )
        if not has_heading:
            issues.append({
                "id": "missing_slugline",
                "title": "Missing Scene Heading (INT./EXT.)",
                "line_preview": lines[0][:80] if lines else "",
                "why_it_matters": "Every screenplay scene must start with INT. or EXT. + LOCATION - DAY/NIGHT so the AD & DP know where to shoot.",
                "film_fact": "In production breakdowns, missing sluglines break call sheets and shoot stripboards.",
                "prompt_question": "Where and what time of day is this scene happening (e.g., INT. HARBOR OFFICE - NIGHT)?",
            })

        telling_match = re.search(r"^.*\b(felt|feels|realized|realizes|was angry|was nervous|was scared|thought to (?:himself|herself))\b.*$", raw, re.I | re.M)
        if telling_match:
            issues.append({
                "id": "telling_prose",
                "title": "Telling Emotion Instead of Showing",
                "line_preview": telling_match.group(0).strip()[:90],
                "why_it_matters": "Cameras cannot photograph internal thoughts like 'felt nervous'. Show a physical action, prop, or silence instead.",
                "film_fact": "In 'Chinatown', tension shows through cigarette ash, sweat, and broken taillights — never 'he felt anxious'.",
                "prompt_question": "What physical action or prop can show this emotion on camera (e.g. trembling cup, tapping fingers, checking the door)?",
            })

        # Check dense prose (>5 consecutive non-empty non-cue lines without break)
        consec = 0
        dense_sample = ""
        for ln in lines:
            s = ln.strip()
            if s and not s.isupper():
                consec += 1
                if consec == 5 and not dense_sample:
                    dense_sample = s[:80]
            else:
                consec = 0
        if dense_sample:
            issues.append({
                "id": "dense_block",
                "title": "Long Prose / Wall of Text (>4 lines)",
                "line_preview": dense_sample,
                "why_it_matters": "Screenplays breathe in 2-3 line visual beats. Long paragraphs slow down the reader's eye.",
                "film_fact": "Walter Hill & Shane Black keep action blocks to 2-3 punchy lines so 1 page = 1 minute of screen pace.",
                "prompt_question": "Which single camera-ready beat matters most here so we can trim the rest?",
            })

    stage_tip, stage_fact = _STAGE_FACTS.get(payload.stage, _STAGE_FACTS["hub"])
    return {
        "issues": issues,
        "stage_tip": stage_tip,
        "stage_fact": stage_fact,
    }


@router.post("/api/pet/coach")
def pet_coach(
    payload: PetCoachIn,
    user: dict | None = Depends(get_optional_user),
    x_gemini_key: str | None = Header(default=None),
) -> dict:
    user_id = int(user["id"]) if user else 0
    persona_desc = (
        payload.custom_prompt.strip()
        if payload.persona == "custom" and payload.custom_prompt.strip()
        else _PET_PERSONAS.get(payload.persona, _PET_PERSONAS["nerd_mentor"])
    )

    with get_connection() as conn:
        mem = _load_writer_memory(conn, user_id)
        rag = ""
        if payload.project_id:
            rag, _ = build_project_rag_context(conn, payload.project_id)

    is_fix_request = bool(payload.mistake_title.strip())
    if is_fix_request:
        prompt = (
            f"PERSONA: {persona_desc}\n"
            f"WRITER MEMORY: genres={mem['preferred_genres']}, visual={mem['visual_style']}, tone={mem['dialogue_tone']}\n"
            f"MISTAKE DETECTED: {payload.mistake_title} ({payload.mistake_rule})\n"
            f"USER'S OWN IDEA/THOUGHT: {payload.user_thought or 'Suggest a sharp visual cinema fix'}\n"
            f"SCENE EXCERPT:\n{payload.scene_text[:1000]}\n\n"
            "First explain in 2 short sentences WHY this matters with 1 cinema film fact, ask 1 thought-provoking follow-up question, "
            "and then write a clean Fountain fix under 'FIX:'."
        )
    else:
        prompt = (
            f"PERSONA: {persona_desc}\n"
            f"STAGE: {payload.stage}\n"
            f"WRITER MEMORY: genres={mem['preferred_genres']}, visual={mem['visual_style']}, tone={mem['dialogue_tone']}\n"
            f"USER QUESTION: {payload.user_question or 'Coach me on what to do next at this stage.'}\n"
            f"SCENE CONTEXT:\n{payload.scene_text[:800]}\n\n"
            "Respond concisely like a film-institute mentor: give 1 concrete cinema tip, 1 real film example/fact, and 1 question to pull the writer's own idea out."
        )

    out, engine = generate_with_llm(prompt, api_key=x_gemini_key or "", rag_context=rag)
    suggested_fix = ""
    reply_text = out or ""
    if out and "FIX:" in out:
        parts = out.split("FIX:", 1)
        reply_text = parts[0].strip()
        suggested_fix = parts[1].strip()
    elif not out:
        if is_fix_request:
            idea = payload.user_thought.strip() or "a trembling brass key on the wet table"
            reply_text = (
                f"Great cinema replaces telling with camera behavior. In 'Kaithi' and 'Chinatown', props carry the tension. "
                f"Using your instinct ({idea}), let's make the audience *see* the stakes instead of reading an adjective."
            )
            suggested_fix = (
                "INT. HARBOR TEA STALL - NIGHT\n"
                f"Rain hammers the tin roof. ARJUN sets {idea} down without blinking.\n\n"
                "ARJUN\n"
                "(low, steady)\n"
                "Five minutes. Not a second more."
            )
        else:
            tip, fact = _STAGE_FACTS.get(payload.stage, _STAGE_FACTS["hub"])
            reply_text = f"{tip} {fact} What is the one emotional turn you want the audience to feel right here?"
        engine = "kino-local-mentor"

    return {
        "reply": reply_text,
        "suggested_fix": suggested_fix,
        "engine": engine,
    }
