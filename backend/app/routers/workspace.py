"""Annotation layers, Scriptation annotations, Shot Cards, 3D Playground layouts, and Optical DoF."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.db import get_connection
from app.schemas import (
    AnnotationCreate,
    AnnotationUpdate,
    DofComputeRequest,
    FacingPageUpdate,
    LayerCreate,
    LayerMergeRequest,
    LayerUpdate,
    PlaygroundLayoutUpdate,
    ShotCardCreate,
    ShotCardUpdate,
)
from app.services.optics import SENSOR_PRESETS, compute_dof

router = APIRouter(tags=["workspace"])


def _ensure_current_unlocked_scene(conn, scene_id: int) -> None:
    row = conn.execute(
        """
        SELECT s.id, s.is_locked, v.is_current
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


# --- Annotation Layers ---


@router.get("/api/projects/{project_id}/layers")
def list_layers(project_id: int) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM annotation_layers WHERE project_id = ? ORDER BY sort_order, id",
            (project_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/projects/{project_id}/layers", status_code=201)
def create_layer(project_id: int, payload: LayerCreate) -> dict:
    with get_connection() as conn:
        max_order = conn.execute(
            "SELECT COALESCE(MAX(sort_order), 0) AS m FROM annotation_layers WHERE project_id = ?",
            (project_id,),
        ).fetchone()["m"]
        cur = conn.execute(
            "INSERT INTO annotation_layers (project_id, name, role, color_hex, is_visible, sort_order) VALUES (?, ?, ?, ?, 1, ?)",
            (project_id, payload.name.strip(), payload.role, payload.color_hex, int(max_order) + 1),
        )
        row = conn.execute("SELECT * FROM annotation_layers WHERE id = ?", (cur.lastrowid,)).fetchone()
        return dict(row)


@router.patch("/api/layers/{layer_id}")
def update_layer(layer_id: int, payload: LayerUpdate) -> dict:
    with get_connection() as conn:
        row = conn.execute("SELECT * FROM annotation_layers WHERE id = ?", (layer_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Layer not found")
        fields = payload.model_dump(exclude_unset=True)
        if "is_visible" in fields:
            fields["is_visible"] = 1 if fields["is_visible"] else 0
        if fields:
            sets = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(f"UPDATE annotation_layers SET {sets} WHERE id = ?", (*fields.values(), layer_id))
        updated = conn.execute("SELECT * FROM annotation_layers WHERE id = ?", (layer_id,)).fetchone()
        return dict(updated)


@router.post("/api/projects/{project_id}/layers/merge")
def merge_layers(project_id: int, payload: LayerMergeRequest) -> dict:
    if payload.source_layer_id == payload.target_layer_id:
        raise HTTPException(status_code=400, detail="Source and target layers must differ")
    with get_connection() as conn:
        src = conn.execute(
            "SELECT * FROM annotation_layers WHERE id = ? AND project_id = ?",
            (payload.source_layer_id, project_id),
        ).fetchone()
        tgt = conn.execute(
            "SELECT * FROM annotation_layers WHERE id = ? AND project_id = ?",
            (payload.target_layer_id, project_id),
        ).fetchone()
        if not src or not tgt:
            raise HTTPException(status_code=404, detail="Layer not found")
        conn.execute(
            "UPDATE annotations SET layer_id = ?, color_hex = ? WHERE layer_id = ?",
            (payload.target_layer_id, tgt["color_hex"], payload.source_layer_id),
        )
        conn.execute("DELETE FROM annotation_layers WHERE id = ?", (payload.source_layer_id,))
        return {"merged_into": payload.target_layer_id}


# --- Annotations (Notes, Highlights, Tramlines, Pen, Deleted Archive) ---


@router.get("/api/versions/{version_id}/annotations")
def list_annotations(version_id: int) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT a.*, l.name AS layer_name, l.role AS layer_role, l.color_hex AS layer_color
            FROM annotations a
            JOIN annotation_layers l ON l.id = a.layer_id
            WHERE a.version_id = ?
            ORDER BY a.id DESC
            """,
            (version_id,),
        ).fetchall()
        return [dict(r) for r in rows]


@router.post("/api/annotations", status_code=201)
def create_annotation(payload: AnnotationCreate) -> dict:
    with get_connection() as conn:
        _ensure_current_unlocked_scene(conn, payload.scene_id)
        sc = conn.execute("SELECT heading FROM scenes WHERE id = ?", (payload.scene_id,)).fetchone()
        cur = conn.execute(
            """
            INSERT INTO annotations
                (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading,
                 line_start, line_end, note_text, color_hex, lining_label, pen_strokes_json, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
            """,
            (
                payload.version_id,
                payload.scene_id,
                payload.layer_id,
                payload.kind,
                payload.anchor_text,
                sc["heading"] if sc else "",
                payload.line_start,
                payload.line_end,
                payload.note_text,
                payload.color_hex,
                payload.lining_label,
                payload.pen_strokes_json,
            ),
        )
        row = conn.execute(
            """
            SELECT a.*, l.name AS layer_name, l.role AS layer_role, l.color_hex AS layer_color
            FROM annotations a
            JOIN annotation_layers l ON l.id = a.layer_id
            WHERE a.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        return dict(row)


@router.patch("/api/annotations/{annotation_id}")
def update_annotation(annotation_id: int, payload: AnnotationUpdate) -> dict:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM annotations WHERE id = ?", (annotation_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Annotation not found")
        ver = conn.execute(
            "SELECT is_current FROM screenplay_versions WHERE id = ?",
            (existing["version_id"],),
        ).fetchone()
        if ver and not ver["is_current"]:
            raise HTTPException(status_code=409, detail="Past screenplay versions are read-only")

        conn.execute(
            """
            UPDATE annotations
            SET note_text = COALESCE(?, note_text),
                color_hex = COALESCE(?, color_hex),
                lining_label = COALESCE(?, lining_label),
                status = COALESCE(?, status),
                scene_id = COALESCE(?, scene_id),
                updated_at = datetime('now')
            WHERE id = ?
            """,
            (
                payload.note_text,
                payload.color_hex,
                payload.lining_label,
                payload.status,
                payload.scene_id,
                annotation_id,
            ),
        )
        row = conn.execute(
            """
            SELECT a.*, l.name AS layer_name, l.role AS layer_role, l.color_hex AS layer_color
            FROM annotations a
            JOIN annotation_layers l ON l.id = a.layer_id
            WHERE a.id = ?
            """,
            (annotation_id,),
        ).fetchone()
        return dict(row)


@router.delete("/api/annotations/{annotation_id}")
def archive_or_delete_annotation(annotation_id: int, permanent: bool = False) -> dict:
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM annotations WHERE id = ?", (annotation_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Annotation not found")
        if permanent or existing["status"] == "deleted_archive":
            conn.execute("DELETE FROM annotations WHERE id = ?", (annotation_id,))
            return {"deleted": True}
        conn.execute(
            "UPDATE annotations SET status = 'deleted_archive', updated_at = datetime('now') WHERE id = ?",
            (annotation_id,),
        )
        return {"archived": True}


# --- Shot Cards & Shot List ---


@router.get("/api/versions/{version_id}/shots")
def list_shots(version_id: int) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT sc.*, s.scene_number, s.heading AS scene_heading, s.is_locked AS scene_locked
            FROM shot_cards sc
            JOIN scenes s ON s.id = sc.scene_id
            WHERE sc.version_id = ?
            ORDER BY s.scene_index, sc.sort_order, sc.id
            """,
            (version_id,),
        ).fetchall()
        result = []
        for r in rows:
            d = dict(r)
            d["optics"] = compute_dof(
                d["sensor_preset"], d["focal_length_mm"], d["aperture_f"], d["subject_distance_m"]
            )
            result.append(d)
        return result


@router.post("/api/shots", status_code=201)
def create_shot(payload: ShotCardCreate) -> dict:
    with get_connection() as conn:
        _ensure_current_unlocked_scene(conn, payload.scene_id)
        sc_row = conn.execute("SELECT is_locked FROM scenes WHERE id = ?", (payload.scene_id,)).fetchone()
        if sc_row and sc_row["is_locked"]:
            raise HTTPException(status_code=409, detail="Scene is Director Locked; unlock before editing shots")

        cur = conn.execute(
            """
            INSERT INTO shot_cards
                (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body,
                 sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description,
                 notes, sketch_data_url, camera_state_json)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.version_id,
                payload.scene_id,
                payload.shot_number,
                payload.shot_size,
                payload.angle,
                payload.movement,
                payload.camera_body,
                payload.sensor_preset,
                payload.focal_length_mm,
                payload.aperture_f,
                payload.subject_distance_m,
                payload.description,
                payload.notes,
                payload.sketch_data_url,
                payload.camera_state_json,
            ),
        )
        row = conn.execute(
            """
            SELECT sc.*, s.scene_number, s.heading AS scene_heading, s.is_locked AS scene_locked
            FROM shot_cards sc
            JOIN scenes s ON s.id = sc.scene_id
            WHERE sc.id = ?
            """,
            (cur.lastrowid,),
        ).fetchone()
        d = dict(row)
        d["optics"] = compute_dof(d["sensor_preset"], d["focal_length_mm"], d["aperture_f"], d["subject_distance_m"])
        return d


@router.patch("/api/shots/{shot_id}")
def update_shot(shot_id: int, payload: ShotCardUpdate) -> dict:
    with get_connection() as conn:
        existing = conn.execute(
            """
            SELECT sc.*, s.is_locked, v.is_current
            FROM shot_cards sc
            JOIN scenes s ON s.id = sc.scene_id
            JOIN screenplay_versions v ON v.id = sc.version_id
            WHERE sc.id = ?
            """,
            (shot_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Shot card not found")
        if not existing["is_current"]:
            raise HTTPException(status_code=409, detail="Past screenplay versions are read-only")
        if existing["is_locked"]:
            raise HTTPException(status_code=409, detail="Scene is Director Locked; unlock before editing shots")

        fields = payload.model_dump(exclude_unset=True)
        if fields:
            assignments = ", ".join(f"{k} = ?" for k in fields)
            conn.execute(f"UPDATE shot_cards SET {assignments} WHERE id = ?", (*fields.values(), shot_id))

        row = conn.execute(
            """
            SELECT sc.*, s.scene_number, s.heading AS scene_heading, s.is_locked AS scene_locked
            FROM shot_cards sc
            JOIN scenes s ON s.id = sc.scene_id
            WHERE sc.id = ?
            """,
            (shot_id,),
        ).fetchone()
        d = dict(row)
        d["optics"] = compute_dof(d["sensor_preset"], d["focal_length_mm"], d["aperture_f"], d["subject_distance_m"])
        return d


@router.delete("/api/shots/{shot_id}")
def delete_shot(shot_id: int) -> dict:
    with get_connection() as conn:
        existing = conn.execute(
            """
            SELECT sc.id, s.is_locked, v.is_current
            FROM shot_cards sc
            JOIN scenes s ON s.id = sc.scene_id
            JOIN screenplay_versions v ON v.id = sc.version_id
            WHERE sc.id = ?
            """,
            (shot_id,),
        ).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Shot card not found")
        if not existing["is_current"] or existing["is_locked"]:
            raise HTTPException(status_code=409, detail="Scene is locked or read-only")
        conn.execute("DELETE FROM shot_cards WHERE id = ?", (shot_id,))
        return {"deleted": True}


# --- 3D Playground Layout & Optical DoF ---


@router.get("/api/versions/{version_id}/scenes/{scene_id}/playground")
def get_playground_layout(version_id: int, scene_id: int) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM playground_layouts WHERE version_id = ? AND scene_id = ?",
            (version_id, scene_id),
        ).fetchone()
        if row:
            return dict(row)
        return {
            "version_id": version_id,
            "scene_id": scene_id,
            "objects_json": '[{"id":"actor-1","kind":"actor","label":"Actor A","position":[0,0,0],"rotation":[0,0,0],"color":"#f59e0b"},{"id":"actor-2","kind":"actor","label":"Actor B","position":[1.8,0,-1.4],"rotation":[0,-0.6,0],"color":"#38bdf8"},{"id":"prop-1","kind":"table","label":"Cafe Table","position":[0.9,0,-0.7],"rotation":[0,0,0],"color":"#a16207"}]',
            "lights_json": '{"preset":"three_point","keyIntensity":2.2,"fillIntensity":0.8,"rimIntensity":1.4,"kelvin":4800}',
            "camera_json": '{"sensor_key":"alexa35","focal_length_mm":35,"aperture_f":2.8,"subject_distance_m":3.5,"height_m":1.55,"pitch_deg":-2,"position":[0,1.55,4.2],"target":[0.5,1.3,-0.5],"aspect":"2.39:1"}',
        }


@router.put("/api/versions/{version_id}/scenes/{scene_id}/playground")
def save_playground_layout(version_id: int, scene_id: int, payload: PlaygroundLayoutUpdate) -> dict:
    with get_connection() as conn:
        _ensure_current_unlocked_scene(conn, scene_id)
        sc_row = conn.execute("SELECT is_locked FROM scenes WHERE id = ?", (scene_id,)).fetchone()
        if sc_row and sc_row["is_locked"]:
            raise HTTPException(status_code=409, detail="Scene is Director Locked; unlock before modifying 3D blocking")

        conn.execute(
            """
            INSERT INTO playground_layouts (version_id, scene_id, objects_json, lights_json, camera_json)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(version_id, scene_id) DO UPDATE SET
                objects_json = excluded.objects_json,
                lights_json = excluded.lights_json,
                camera_json = excluded.camera_json,
                updated_at = datetime('now')
            """,
            (version_id, scene_id, payload.objects_json, payload.lights_json, payload.camera_json),
        )
        row = conn.execute(
            "SELECT * FROM playground_layouts WHERE version_id = ? AND scene_id = ?",
            (version_id, scene_id),
        ).fetchone()
        return dict(row)


@router.get("/api/optics/presets")
def list_sensor_presets() -> list[dict]:
    return [
        {
            "key": s.key,
            "label": s.label,
            "camera_body": s.camera_body,
            "width_mm": s.width_mm,
            "height_mm": s.height_mm,
        }
        for s in SENSOR_PRESETS.values()
    ]


@router.get("/api/versions/{version_id}/scenes/{scene_id}/facing-page")
def get_facing_page(version_id: int, scene_id: int) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM facing_pages WHERE version_id = ? AND scene_id = ?",
            (version_id, scene_id),
        ).fetchone()
        if row:
            return dict(row)
        return {
            "version_id": version_id,
            "scene_id": scene_id,
            "template_type": "storyboard",
            "notes_text": "",
            "drawing_json": "[]",
            "continuity_json": "[]",
        }


@router.put("/api/versions/{version_id}/scenes/{scene_id}/facing-page")
def save_facing_page(version_id: int, scene_id: int, payload: FacingPageUpdate) -> dict:
    with get_connection() as conn:
        _ensure_current_unlocked_scene(conn, scene_id)
        conn.execute(
            """
            INSERT INTO facing_pages (version_id, scene_id, template_type, notes_text, drawing_json, continuity_json)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(version_id, scene_id) DO UPDATE SET
                template_type = excluded.template_type,
                notes_text = excluded.notes_text,
                drawing_json = excluded.drawing_json,
                continuity_json = excluded.continuity_json,
                updated_at = datetime('now')
            """,
            (
                version_id,
                scene_id,
                payload.template_type,
                payload.notes_text,
                payload.drawing_json,
                payload.continuity_json,
            ),
        )
        row = conn.execute(
            "SELECT * FROM facing_pages WHERE version_id = ? AND scene_id = ?",
            (version_id, scene_id),
        ).fetchone()
        return dict(row)


@router.post("/api/optics/dof")
def calculate_dof(payload: DofComputeRequest) -> dict:
    return compute_dof(
        payload.sensor_key,
        payload.focal_length_mm,
        payload.aperture_f,
        payload.subject_distance_m,
        custom_width_mm=payload.custom_width_mm,
        custom_height_mm=payload.custom_height_mm,
    )
