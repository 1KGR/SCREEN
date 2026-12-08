"""Project Hub CRUD and cascade-safe deletion routes."""

from __future__ import annotations

import shutil
from pathlib import Path

from fastapi import APIRouter, HTTPException

from app.db import get_connection
from app.schemas import ProjectCreate
from app.services.version_migration import create_version_with_migration

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("")
def list_projects() -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                p.*,
                (SELECT COUNT(*) FROM screenplay_versions v WHERE v.project_id = p.id) AS version_count,
                (SELECT v.revision_color FROM screenplay_versions v WHERE v.project_id = p.id AND v.is_current = 1 LIMIT 1) AS current_color,
                (SELECT v.version_number FROM screenplay_versions v WHERE v.project_id = p.id AND v.is_current = 1 LIMIT 1) AS current_version,
                (SELECT COUNT(*) FROM scenes s JOIN screenplay_versions v ON v.id = s.version_id WHERE v.project_id = p.id AND v.is_current = 1) AS scene_count,
                (SELECT COUNT(*) FROM scenes s JOIN screenplay_versions v ON v.id = s.version_id WHERE v.project_id = p.id AND v.is_current = 1 AND s.is_locked = 1) AS locked_count
            FROM projects p
            ORDER BY p.updated_at DESC, p.id DESC
            """
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("", status_code=201)
def create_project(payload: ProjectCreate) -> dict:
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (title, director, logline, language)
            VALUES (?, ?, ?, ?)
            """,
            (payload.title.strip(), payload.director.strip(), payload.logline.strip(), payload.language),
        )
        project_id = int(cur.lastrowid)

        if payload.initial_screenplay.strip():
            create_version_with_migration(
                conn,
                project_id,
                payload.initial_screenplay,
                label="Initial Draft",
                source_filename="initial_draft.fountain",
            )
        else:
            # Ensure default annotation layers exist even for an empty project
            from app.services.version_migration import _ensure_default_layers
            _ensure_default_layers(conn, project_id)

        row = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return dict(row)


@router.get("/{project_id}")
def get_project(project_id: int) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")

        counts = {
            "versions": conn.execute("SELECT COUNT(*) FROM screenplay_versions WHERE project_id = ?", (project_id,)).fetchone()[0],
            "scenes": conn.execute(
                "SELECT COUNT(*) FROM scenes s JOIN screenplay_versions v ON v.id = s.version_id WHERE v.project_id = ?",
                (project_id,),
            ).fetchone()[0],
            "annotations": conn.execute(
                "SELECT COUNT(*) FROM annotations a JOIN screenplay_versions v ON v.id = a.version_id WHERE v.project_id = ?",
                (project_id,),
            ).fetchone()[0],
            "shot_cards": conn.execute(
                "SELECT COUNT(*) FROM shot_cards sc JOIN screenplay_versions v ON v.id = sc.version_id WHERE v.project_id = ?",
                (project_id,),
            ).fetchone()[0],
            "layouts": conn.execute(
                "SELECT COUNT(*) FROM playground_layouts pl JOIN screenplay_versions v ON v.id = pl.version_id WHERE v.project_id = ?",
                (project_id,),
            ).fetchone()[0],
            "characters": conn.execute("SELECT COUNT(*) FROM characters WHERE project_id = ?", (project_id,)).fetchone()[0],
        }
        return {**dict(proj), "counts": counts}


@router.delete("/{project_id}")
def delete_project(project_id: int, confirm_title: str | None = None) -> dict:
    with get_connection() as conn:
        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        if not proj:
            raise HTTPException(status_code=404, detail="Project not found")
        if confirm_title is not None and confirm_title.strip() != proj["title"].strip():
            raise HTTPException(status_code=400, detail="Project title confirmation mismatch")
        conn.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        upload_dir = Path(__file__).resolve().parents[2] / "uploads" / f"project_{project_id}"
        if upload_dir.exists():
            shutil.rmtree(upload_dir, ignore_errors=True)
        return {"deleted": True, "project_id": project_id}
