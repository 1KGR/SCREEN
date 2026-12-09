"""Screenplay versions, Scriptation Collate Pages, Unlocked Restore, Diff, and Actor Sides routes."""

from __future__ import annotations

import re
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, Response

from app.db import get_connection
from app.schemas import CollateRequest, DraftAssistRequest, SceneLockUpdate, VersionCreate
from app.services.diff_engine import compare_version_scenes
from app.services.pdf_export import generate_screenplay_pdf_bytes
from app.services.screenplay_parser import (
    export_screenplay_to_fdx,
    extract_text_from_docx_bytes,
    extract_text_from_fdx_bytes,
    extract_text_from_pdf_bytes,
    prose_to_screenplay,
)
from app.services.version_migration import (
    collate_revision_pages,
    create_version_with_migration,
    restore_version_unlocked,
)

router = APIRouter(tags=["versions"])


@router.get("/api/projects/{project_id}/versions")
def list_versions(project_id: int) -> list[dict]:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        rows = conn.execute(
            """
            SELECT
                v.*,
                (SELECT COUNT(*) FROM scenes s WHERE s.version_id = v.id) AS scene_count,
                (SELECT COUNT(*) FROM scenes s WHERE s.version_id = v.id AND s.is_locked = 1) AS locked_count,
                (SELECT COUNT(*) FROM annotations a WHERE a.version_id = v.id AND a.status != 'deleted_archive') AS annotation_count,
                (SELECT COUNT(*) FROM shot_cards sc WHERE sc.version_id = v.id) AS shot_count
            FROM screenplay_versions v
            WHERE v.project_id = ?
            ORDER BY v.version_number DESC
            """,
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/projects/{project_id}/versions", status_code=201)
def upload_version(project_id: int, payload: VersionCreate) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        return create_version_with_migration(
            conn,
            project_id,
            payload.raw_text,
            label=payload.label,
            source_filename=payload.source_filename,
            transfer_layer_ids=payload.transfer_layer_ids,
        )


UPLOADS_ROOT = Path(__file__).resolve().parents[2] / "uploads"


@router.post("/api/projects/{project_id}/upload-file", status_code=201)
async def upload_script_file(
    project_id: int,
    file: UploadFile = File(...),
    label: str = Form("Uploaded Script"),
) -> dict:
    raw_bytes = await file.read()
    filename = file.filename or "uploaded.fountain"
    lower_name = filename.lower()
    is_pdf = lower_name.endswith(".pdf") or raw_bytes[:4] == b"%PDF"
    is_docx = lower_name.endswith(".docx")
    is_fdx = lower_name.endswith(".fdx")

    saved_pdf_path = ""
    if is_pdf:
        text = extract_text_from_pdf_bytes(raw_bytes)
        if not text.strip():
            raise HTTPException(status_code=400, detail="Could not extract text from PDF (scanned image PDFs need OCR)")
        proj_dir = UPLOADS_ROOT / f"project_{project_id}"
        proj_dir.mkdir(parents=True, exist_ok=True)
        dest = proj_dir / f"{uuid.uuid4().hex[:12]}.pdf"
        dest.write_bytes(raw_bytes)
        saved_pdf_path = str(dest)
    elif is_docx:
        text = extract_text_from_docx_bytes(raw_bytes)
    elif is_fdx:
        text = extract_text_from_fdx_bytes(raw_bytes)
    else:
        text = raw_bytes.decode("utf-8", errors="replace")

    if not text.strip():
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            if saved_pdf_path and Path(saved_pdf_path).exists():
                Path(saved_pdf_path).unlink()
            raise HTTPException(status_code=404, detail="Project not found")
        return create_version_with_migration(
            conn,
            project_id,
            text,
            label=label,
            source_filename=filename,
            pdf_path=saved_pdf_path,
        )


@router.get("/api/versions/{version_id}/pdf")
def serve_version_pdf(version_id: int):
    with get_connection() as conn:
        ver = conn.execute("SELECT pdf_path, source_filename FROM screenplay_versions WHERE id = ?", (version_id,)).fetchone()
        if not ver or not ver["pdf_path"]:
            raise HTTPException(status_code=404, detail="No PDF attached to this version")
        pdf_file = Path(ver["pdf_path"])
        if not pdf_file.exists():
            raise HTTPException(status_code=404, detail="PDF file missing on disk")
        return FileResponse(str(pdf_file), media_type="application/pdf", filename=ver["source_filename"] or "screenplay.pdf")


@router.get("/api/versions/{version_id}/export-pdf")
def export_version_pdf(
    version_id: int,
    watermark: str = "",
    title_page: bool = True,
    paper_color: str = "white",
    include_logline: bool = False,
    include_characters: bool = False,
    include_one_line: bool = False,
    include_treatment: bool = False,
    include_screenplay: bool = True,
) -> Response:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT v.project_id, v.version_number, v.revision_color, v.raw_text, p.title, p.director, p.logline
            FROM screenplay_versions v
            JOIN projects p ON p.id = v.project_id
            WHERE v.id = ?
            """,
            (version_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Version not found")
        project_id = row["project_id"]
        characters = [
            dict(r)
            for r in conn.execute(
                "SELECT name, description, arc_summary FROM characters WHERE project_id = ? ORDER BY name",
                (project_id,),
            ).fetchall()
        ] if include_characters else []
        one_line_scenes = [
            dict(r)
            for r in conn.execute(
                "SELECT scene_number, heading, body_text FROM scenes WHERE version_id = ? ORDER BY scene_index",
                (version_id,),
            ).fetchall()
        ] if include_one_line else []
        treatment_items = [
            dict(r)
            for r in conn.execute(
                "SELECT act_label, title, summary FROM beat_cards WHERE project_id = ? ORDER BY sort_order",
                (project_id,),
            ).fetchall()
        ] if include_treatment else []

        pdf_bytes = generate_screenplay_pdf_bytes(
            title=row["title"],
            director=row["director"],
            version_number=row["version_number"],
            revision_color=row["revision_color"],
            raw_text=row["raw_text"],
            watermark=watermark,
            include_title_page=title_page,
            paper_color=paper_color,
            logline=row["logline"] or "",
            synopsis=" ".join(
                str(b.get("summary") or "") for b in treatment_items[:5]
            ).strip() if include_logline else "",
            characters=characters,
            one_line_scenes=one_line_scenes,
            treatment_items=treatment_items,
            include_logline=include_logline,
            include_characters=include_characters,
            include_one_line=include_one_line,
            include_treatment=include_treatment,
            include_screenplay=include_screenplay,
        )
        safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", row["title"]).strip("_") or "screenplay"
        suffix = f"_{paper_color}" if paper_color != "white" else ""
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_slug}_v{row["version_number"]}{suffix}.pdf"'},
        )


@router.get("/api/versions/{version_id}/export-fdx")
def export_version_fdx(version_id: int) -> Response:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT v.version_number, v.raw_text, p.title
            FROM screenplay_versions v
            JOIN projects p ON p.id = v.project_id
            WHERE v.id = ?
            """,
            (version_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Version not found")
        fdx_bytes = export_screenplay_to_fdx(row["raw_text"])
        safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", row["title"]).strip("_") or "screenplay"
        return Response(
            content=fdx_bytes,
            media_type="application/xml",
            headers={"Content-Disposition": f'attachment; filename="{safe_slug}_v{row["version_number"]}.fdx"'},
        )


@router.post("/api/projects/{project_id}/collate", status_code=201)
def collate_pages(project_id: int, payload: CollateRequest) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT id FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        try:
            return collate_revision_pages(conn, project_id, payload.revised_packet_text, label=payload.label)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/api/projects/{project_id}/versions/{version_id}/restore", status_code=201)
def restore_version(project_id: int, version_id: int) -> dict:
    with get_connection() as conn:
        try:
            restored = restore_version_unlocked(conn, project_id, version_id)
            return {"version": restored}
        except ValueError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/api/projects/{project_id}/versions/{version_id}")
def get_version_detail(project_id: int, version_id: int) -> dict:
    with get_connection() as conn:
        ver = conn.execute(
            "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
            (version_id, project_id),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="Version not found")

        scenes = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (version_id,),
        ).fetchall()
        characters = conn.execute(
            "SELECT * FROM characters WHERE project_id = ? ORDER BY name",
            (project_id,),
        ).fetchall()
        return {
            "version": dict(ver),
            "scenes": [dict(s) for s in scenes],
            "characters": [dict(c) for c in characters],
        }


@router.get("/api/projects/{project_id}/compare")
def compare_versions(project_id: int, from_version_id: int, to_version_id: int) -> dict:
    with get_connection() as conn:
        va = conn.execute(
            "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
            (from_version_id, project_id),
        ).fetchone()
        vb = conn.execute(
            "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
            (to_version_id, project_id),
        ).fetchone()
        if not va or not vb:
            raise HTTPException(status_code=404, detail="One or both versions not found")

        scenes_a = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (from_version_id,),
        ).fetchall()
        scenes_b = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (to_version_id,),
        ).fetchall()
        return {
            "from_version": dict(va),
            "to_version": dict(vb),
            **compare_version_scenes(scenes_a, scenes_b),
        }


@router.patch("/api/scenes/{scene_id}/lock")
def toggle_scene_lock(scene_id: int, payload: SceneLockUpdate) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT s.*, v.is_current
            FROM scenes s
            JOIN screenplay_versions v ON v.id = s.version_id
            WHERE s.id = ?
            """,
            (scene_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Scene not found")
        if not row["is_current"]:
            raise HTTPException(status_code=409, detail="Past screenplay versions are read-only")

        if payload.is_locked:
            conn.execute(
                "UPDATE scenes SET is_locked = 1, locked_at = datetime('now') WHERE id = ?",
                (scene_id,),
            )
        else:
            conn.execute(
                "UPDATE scenes SET is_locked = 0, locked_at = NULL WHERE id = ?",
                (scene_id,),
            )
        updated = conn.execute("SELECT * FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        return dict(updated)


@router.get("/api/projects/{project_id}/versions/{version_id}/actor-sides")
def generate_actor_sides(project_id: int, version_id: int, character: str) -> dict:
    """Filter current or selected version to only scenes featuring a character (Scriptation Actor Sides)."""
    target = character.strip().upper()
    with get_connection() as conn:
        ver = conn.execute(
            "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
            (version_id, project_id),
        ).fetchone()
        if not ver:
            raise HTTPException(status_code=404, detail="Version not found")
        scenes = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (version_id,),
        ).fetchall()

        matched_scenes = []
        pattern = re.compile(rf"(?m)^\s*{re.escape(target)}(?:\s*\(.*?\))?\s*$", re.IGNORECASE)
        for sc in scenes:
            if pattern.search(sc["body_text"]) or target in sc["body_text"].upper():
                matched_scenes.append(dict(sc))

        return {
            "character": target,
            "version_number": ver["version_number"],
            "revision_color": ver["revision_color"],
            "scene_count": len(matched_scenes),
            "scenes": matched_scenes,
        }


@router.post("/api/draft-assist")
def story_to_screenplay_assist(payload: DraftAssistRequest) -> dict:
    draft_text, engine = prose_to_screenplay(payload.prose, title=payload.title)
    return {"draft_text": draft_text, "engine": engine}
