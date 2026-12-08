"""Empirical scene matching, Scriptation note transfer, collate pages, and unlocked restore."""

from __future__ import annotations

import re
import sqlite3
from difflib import SequenceMatcher

from app.db import revision_color_for_version
from app.services.screenplay_parser import ParsedScene, parse_screenplay


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"[A-Za-z0-9\u0B80-\u0BFF]+", text.lower()))


def _scene_similarity(old_scene: sqlite3.Row, new_scene: ParsedScene, total_old: int, total_new: int) -> float:
    """
    Score similarity between an existing scene and a parsed new scene.
    Avoids naive scene-number matching (since inserted scenes renumber everything after them).
    """
    old_h = old_scene["heading"].strip().lower()
    new_h = new_scene.heading.strip().lower()
    heading_sim = SequenceMatcher(None, old_h, new_h).ratio()

    old_b = old_scene["body_text"].strip()
    new_b = new_scene.body_text.strip()

    old_toks = _tokens(old_b)
    new_toks = _tokens(new_b)
    if old_toks or new_toks:
        jaccard = len(old_toks & new_toks) / max(1, len(old_toks | new_toks))
    else:
        jaccard = 1.0 if old_h == new_h else 0.0

    seq_sim = SequenceMatcher(None, old_b[:1500], new_b[:1500]).ratio() if (old_b or new_b) else heading_sim
    body_sim = 0.55 * jaccard + 0.45 * seq_sim

    # Light positional affinity tie-breaker so identical-heading scenes stay aligned
    rel_old = old_scene["scene_index"] / max(1, total_old)
    rel_new = new_scene.scene_index / max(1, total_new)
    pos_score = max(0.0, 1.0 - abs(rel_old - rel_new))

    return 0.40 * heading_sim + 0.50 * body_sim + 0.10 * pos_score


def match_scenes(
    old_scenes: list[sqlite3.Row],
    new_scenes: list[ParsedScene],
    threshold: float = 0.58,
) -> tuple[dict[int, int], list[sqlite3.Row]]:
    """
    Greedy 1-to-1 optimal assignment above threshold.
    Returns (old_scene_id -> new_scene_index, unmatched_old_scenes).
    """
    candidates: list[tuple[float, int, int]] = []
    for old in old_scenes:
        for new in new_scenes:
            score = _scene_similarity(old, new, len(old_scenes), len(new_scenes))
            if score >= threshold:
                candidates.append((score, int(old["id"]), int(new.scene_index)))

    candidates.sort(key=lambda item: item[0], reverse=True)
    used_old: set[int] = set()
    used_new: set[int] = set()
    mapping: dict[int, int] = {}

    for _score, old_id, new_idx in candidates:
        if old_id in used_old or new_idx in used_new:
            continue
        used_old.add(old_id)
        used_new.add(new_idx)
        mapping[old_id] = new_idx

    unmatched = [old for old in old_scenes if int(old["id"]) not in used_old]
    return mapping, unmatched


def _anchor_exists(anchor_text: str, scene_body: str) -> bool:
    if not anchor_text.strip():
        return True
    norm_anchor = " ".join(anchor_text.split()).lower()
    norm_body = " ".join(scene_body.split()).lower()
    return norm_anchor in norm_body


def _ensure_default_layers(conn: sqlite3.Connection, project_id: int) -> None:
    existing = conn.execute(
        "SELECT COUNT(*) AS c FROM annotation_layers WHERE project_id = ?",
        (project_id,),
    ).fetchone()["c"]
    if existing == 0:
        defaults = [
            ("Director", "director", "#f59e0b"),
            ("Cinematographer (DP)", "dp", "#38bdf8"),
            ("Production / Art", "production", "#34d399"),
            ("Personal Notes", "personal", "#f472b6"),
        ]
        conn.executemany(
            "INSERT INTO annotation_layers (project_id, name, role, color_hex, is_visible) VALUES (?, ?, ?, ?, 1)",
            [(project_id, name, role, color) for name, role, color in defaults],
        )


def _sync_characters(conn: sqlite3.Connection, project_id: int, names: list[str]) -> None:
    palette = ["#f59e0b", "#38bdf8", "#a78bfa", "#34d399", "#fb7185", "#facc15"]
    for idx, name in enumerate(names):
        conn.execute(
            """
            INSERT OR IGNORE INTO characters (project_id, name, color_hex)
            VALUES (?, ?, ?)
            """,
            (project_id, name, palette[idx % len(palette)]),
        )


def _sync_locations(conn: sqlite3.Connection, project_id: int, scenes: list[ParsedScene]) -> None:
    palette = ["#38bdf8", "#f59e0b", "#34d399", "#a78bfa", "#fb7185"]
    seen: set[str] = set()
    for idx, sc in enumerate(scenes):
        loc = sc.location.strip().upper()
        if not loc or loc in seen:
            continue
        seen.add(loc)
        conn.execute(
            """
            INSERT OR IGNORE INTO locations (project_id, name, int_ext, palette_hex)
            VALUES (?, ?, ?, ?)
            """,
            (project_id, loc, sc.int_ext, palette[idx % len(palette)]),
        )


def create_version_with_migration(
    conn: sqlite3.Connection,
    project_id: int,
    raw_text: str,
    label: str = "",
    source_filename: str = "screenplay.fountain",
    transfer_layer_ids: list[int] | None = None,
    pdf_path: str = "",
) -> dict:
    """
    Create a new numbered ScreenplayVersion, mark it current, parse scenes,
    and migrate annotations (with changed/deleted tracking), shot cards, and Playground layouts.
    """
    _ensure_default_layers(conn, project_id)
    parsed = parse_screenplay(raw_text)
    _sync_characters(conn, project_id, parsed.characters)
    _sync_locations(conn, project_id, parsed.scenes)

    prev_version = conn.execute(
        """
        SELECT * FROM screenplay_versions
        WHERE project_id = ?
        ORDER BY is_current DESC, version_number DESC
        LIMIT 1
        """,
        (project_id,),
    ).fetchone()

    max_num_row = conn.execute(
        "SELECT COALESCE(MAX(version_number), 0) AS m FROM screenplay_versions WHERE project_id = ?",
        (project_id,),
    ).fetchone()
    next_num = int(max_num_row["m"]) + 1
    rev_color = revision_color_for_version(next_num)

    conn.execute("UPDATE screenplay_versions SET is_current = 0 WHERE project_id = ?", (project_id,))
    cur = conn.execute(
        """
        INSERT INTO screenplay_versions
            (project_id, version_number, label, revision_color, raw_text, source_filename, pdf_path, is_current)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (
            project_id,
            next_num,
            label or f"Draft v{next_num}",
            rev_color,
            raw_text,
            source_filename,
            pdf_path,
        ),
    )
    new_version_id = int(cur.lastrowid)

    new_scene_rows: dict[int, tuple[int, ParsedScene]] = {}
    for ps in parsed.scenes:
        sc_cur = conn.execute(
            """
            INSERT INTO scenes
                (version_id, scene_index, scene_number, heading, int_ext, location, time_of_day, body_text, is_locked, content_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                new_version_id,
                ps.scene_index,
                ps.scene_number,
                ps.heading,
                ps.int_ext,
                ps.location,
                ps.time_of_day,
                ps.body_text,
                ps.content_hash,
            ),
        )
        new_scene_rows[ps.scene_index] = (int(sc_cur.lastrowid), ps)

    migration_summary = {
        "matched_scenes": 0,
        "unmatched_old_scenes": 0,
        "annotations_transferred": 0,
        "annotations_changed": 0,
        "annotations_archived": 0,
        "shot_cards_migrated": 0,
        "layouts_migrated": 0,
    }

    if prev_version:
        old_version_id = int(prev_version["id"])
        old_scenes = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (old_version_id,),
        ).fetchall()
        mapping, unmatched_old = match_scenes(old_scenes, parsed.scenes)
        migration_summary["matched_scenes"] = len(mapping)
        migration_summary["unmatched_old_scenes"] = len(unmatched_old)

        # Carry over annotations for matched scenes
        for old_scene_id, new_idx in mapping.items():
            new_scene_id, new_ps = new_scene_rows[new_idx]
            old_scene_heading = next(
                (s["heading"] for s in old_scenes if int(s["id"]) == old_scene_id), ""
            )

            ann_query = "SELECT * FROM annotations WHERE version_id = ? AND scene_id = ? AND status != 'deleted_archive'"
            anns = conn.execute(ann_query, (old_version_id, old_scene_id)).fetchall()
            for ann in anns:
                if transfer_layer_ids is not None and int(ann["layer_id"]) not in transfer_layer_ids:
                    continue
                status = "active" if _anchor_exists(ann["anchor_text"], new_ps.body_text) else "changed"
                if status == "changed":
                    migration_summary["annotations_changed"] += 1
                else:
                    migration_summary["annotations_transferred"] += 1
                conn.execute(
                    """
                    INSERT INTO annotations
                        (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading,
                         line_start, line_end, note_text, color_hex, lining_label, pen_strokes_json,
                         status, source_annotation_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        new_version_id,
                        new_scene_id,
                        ann["layer_id"],
                        ann["kind"],
                        ann["anchor_text"],
                        ann["original_scene_heading"] or old_scene_heading,
                        ann["line_start"],
                        ann["line_end"],
                        ann["note_text"],
                        ann["color_hex"],
                        ann["lining_label"],
                        ann["pen_strokes_json"],
                        status,
                        ann["id"],
                    ),
                )

            # Deep-copy shot cards independently for the new version
            shots = conn.execute(
                "SELECT * FROM shot_cards WHERE version_id = ? AND scene_id = ? ORDER BY sort_order, id",
                (old_version_id, old_scene_id),
            ).fetchall()
            for sh in shots:
                conn.execute(
                    """
                    INSERT INTO shot_cards
                        (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body,
                         sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description,
                         notes, sketch_data_url, camera_state_json, sort_order)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        new_version_id,
                        new_scene_id,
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
                        sh["sketch_data_url"],
                        sh["camera_state_json"],
                        sh["sort_order"],
                    ),
                )
                migration_summary["shot_cards_migrated"] += 1

            # Deep-copy Playground 3D layout
            layout = conn.execute(
                "SELECT * FROM playground_layouts WHERE version_id = ? AND scene_id = ?",
                (old_version_id, old_scene_id),
            ).fetchone()
            if layout:
                conn.execute(
                    """
                    INSERT INTO playground_layouts (version_id, scene_id, objects_json, lights_json, camera_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        new_version_id,
                        new_scene_id,
                        layout["objects_json"],
                        layout["lights_json"],
                        layout["camera_json"],
                    ),
                )
                migration_summary["layouts_migrated"] += 1

            # Deep-copy Facing Page (Scriptation opposite-page notes/storyboard/continuity)
            fp = conn.execute(
                "SELECT * FROM facing_pages WHERE version_id = ? AND scene_id = ?",
                (old_version_id, old_scene_id),
            ).fetchone()
            if fp:
                conn.execute(
                    """
                    INSERT INTO facing_pages (version_id, scene_id, template_type, notes_text, drawing_json, continuity_json)
                    VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        new_version_id,
                        new_scene_id,
                        fp["template_type"],
                        fp["notes_text"],
                        fp["drawing_json"],
                        fp["continuity_json"],
                    ),
                )

        # Archive annotations from deleted/unmatched scenes + preserve previous deleted archive
        for old_scene in unmatched_old:
            anns = conn.execute(
                "SELECT * FROM annotations WHERE version_id = ? AND scene_id = ? AND status != 'deleted_archive'",
                (old_version_id, old_scene["id"]),
            ).fetchall()
            for ann in anns:
                if transfer_layer_ids is not None and int(ann["layer_id"]) not in transfer_layer_ids:
                    continue
                conn.execute(
                    """
                    INSERT INTO annotations
                        (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading,
                         line_start, line_end, note_text, color_hex, lining_label, pen_strokes_json,
                         status, source_annotation_id)
                    VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'deleted_archive', ?)
                    """,
                    (
                        new_version_id,
                        ann["layer_id"],
                        ann["kind"],
                        ann["anchor_text"],
                        ann["original_scene_heading"] or old_scene["heading"],
                        ann["line_start"],
                        ann["line_end"],
                        ann["note_text"],
                        ann["color_hex"],
                        ann["lining_label"],
                        ann["pen_strokes_json"],
                        ann["id"],
                    ),
                )
                migration_summary["annotations_archived"] += 1

    conn.execute("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", (project_id,))
    version_row = conn.execute("SELECT * FROM screenplay_versions WHERE id = ?", (new_version_id,)).fetchone()
    return {"version": dict(version_row), "migration": migration_summary}


def restore_version_unlocked(conn: sqlite3.Connection, project_id: int, source_version_id: int) -> dict:
    """
    Restore an older version by creating a NEW linear version at head.
    Per Director Lock rule, all restored scenes return UNLOCKED (is_locked = 0)
    so the director must explicitly review and re-lock in the new context.
    """
    src = conn.execute(
        "SELECT * FROM screenplay_versions WHERE id = ? AND project_id = ?",
        (source_version_id, project_id),
    ).fetchone()
    if not src:
        raise ValueError("Source version not found")

    max_num_row = conn.execute(
        "SELECT COALESCE(MAX(version_number), 0) AS m FROM screenplay_versions WHERE project_id = ?",
        (project_id,),
    ).fetchone()
    next_num = int(max_num_row["m"]) + 1
    rev_color = revision_color_for_version(next_num)

    conn.execute("UPDATE screenplay_versions SET is_current = 0 WHERE project_id = ?", (project_id,))
    cur = conn.execute(
        """
        INSERT INTO screenplay_versions
            (project_id, version_number, label, revision_color, raw_text, source_filename, pdf_path, is_current)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        """,
        (
            project_id,
            next_num,
            f"Restored from v{src['version_number']}",
            rev_color,
            src["raw_text"],
            src["source_filename"],
            src["pdf_path"],
        ),
    )
    new_version_id = int(cur.lastrowid)

    src_scenes = conn.execute(
        "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
        (source_version_id,),
    ).fetchall()

    scene_id_map: dict[int, int] = {}
    for sc in src_scenes:
        sc_cur = conn.execute(
            """
            INSERT INTO scenes
                (version_id, scene_index, scene_number, heading, int_ext, location, time_of_day,
                 body_text, is_locked, locked_at, content_hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)
            """,
            (
                new_version_id,
                sc["scene_index"],
                sc["scene_number"],
                sc["heading"],
                sc["int_ext"],
                sc["location"],
                sc["time_of_day"],
                sc["body_text"],
                sc["content_hash"],
            ),
        )
        scene_id_map[int(sc["id"])] = int(sc_cur.lastrowid)

    # Copy source version's own annotations, shots, and layouts cleanly without double-migrating
    for ann in conn.execute("SELECT * FROM annotations WHERE version_id = ?", (source_version_id,)).fetchall():
        mapped_scene = scene_id_map.get(int(ann["scene_id"])) if ann["scene_id"] is not None else None
        conn.execute(
            """
            INSERT INTO annotations
                (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading,
                 line_start, line_end, note_text, color_hex, lining_label, pen_strokes_json,
                 status, source_annotation_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_version_id,
                mapped_scene,
                ann["layer_id"],
                ann["kind"],
                ann["anchor_text"],
                ann["original_scene_heading"],
                ann["line_start"],
                ann["line_end"],
                ann["note_text"],
                ann["color_hex"],
                ann["lining_label"],
                ann["pen_strokes_json"],
                ann["status"],
                ann["id"],
            ),
        )

    for sh in conn.execute("SELECT * FROM shot_cards WHERE version_id = ?", (source_version_id,)).fetchall():
        mapped_scene = scene_id_map.get(int(sh["scene_id"]))
        if mapped_scene is None:
            continue
        conn.execute(
            """
            INSERT INTO shot_cards
                (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body,
                 sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description,
                 notes, sketch_data_url, camera_state_json, sort_order)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_version_id,
                mapped_scene,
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
                sh["sketch_data_url"],
                sh["camera_state_json"],
                sh["sort_order"],
            ),
        )

    for lay in conn.execute("SELECT * FROM playground_layouts WHERE version_id = ?", (source_version_id,)).fetchall():
        mapped_scene = scene_id_map.get(int(lay["scene_id"]))
        if mapped_scene is None:
            continue
        conn.execute(
            """
            INSERT INTO playground_layouts (version_id, scene_id, objects_json, lights_json, camera_json)
            VALUES (?, ?, ?, ?, ?)
            """,
            (
                new_version_id,
                mapped_scene,
                lay["objects_json"],
                lay["lights_json"],
                lay["camera_json"],
            ),
        )

    for fp in conn.execute("SELECT * FROM facing_pages WHERE version_id = ?", (source_version_id,)).fetchall():
        mapped_scene = scene_id_map.get(int(fp["scene_id"]))
        if mapped_scene is None:
            continue
        conn.execute(
            """
            INSERT INTO facing_pages (version_id, scene_id, template_type, notes_text, drawing_json, continuity_json)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                new_version_id,
                mapped_scene,
                fp["template_type"],
                fp["notes_text"],
                fp["drawing_json"],
                fp["continuity_json"],
            ),
        )

    conn.execute("UPDATE projects SET updated_at = datetime('now') WHERE id = ?", (project_id,))
    version_row = conn.execute("SELECT * FROM screenplay_versions WHERE id = ?", (new_version_id,)).fetchone()
    return dict(version_row)


def collate_revision_pages(
    conn: sqlite3.Connection,
    project_id: int,
    revised_packet_text: str,
    label: str = "Collated Revision",
) -> dict:
    """
    Scriptation-style Collate Pages: splice revised scenes / A-pages into the current
    master screenplay, preserving untouched scenes and transferring annotations forward.
    """
    current = conn.execute(
        """
        SELECT * FROM screenplay_versions
        WHERE project_id = ?
        ORDER BY is_current DESC, version_number DESC
        LIMIT 1
        """,
        (project_id,),
    ).fetchone()
    if not current:
        return create_version_with_migration(
            conn, project_id, revised_packet_text, label=label, source_filename="collated_revision.fountain"
        )

    current_scenes = conn.execute(
        "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
        (current["id"],),
    ).fetchall()
    packet_parsed = parse_screenplay(revised_packet_text)
    if not packet_parsed.scenes:
        raise ValueError("No valid scenes detected in revision packet")

    # Replace matching scenes by heading/number or append new A-page scenes
    merged_chunks: list[str] = []
    replaced_indices: set[int] = set()
    used_packet: set[int] = set()

    for old_sc in current_scenes:
        replacement = None
        for p_idx, p_sc in enumerate(packet_parsed.scenes):
            if p_idx in used_packet:
                continue
            same_num = old_sc["scene_number"].lower() == p_sc.scene_number.lower()
            same_head = old_sc["heading"].strip().lower() == p_sc.heading.strip().lower()
            if same_num or same_head:
                replacement = p_sc
                used_packet.add(p_idx)
                replaced_indices.add(int(old_sc["scene_index"]))
                break

        if replacement is not None:
            merged_chunks.append(f"{replacement.scene_number} {replacement.heading}\n{replacement.body_text}".strip())
        else:
            merged_chunks.append(f"{old_sc['scene_number']} {old_sc['heading']}\n{old_sc['body_text']}".strip())

    for p_idx, p_sc in enumerate(packet_parsed.scenes):
        if p_idx not in used_packet:
            merged_chunks.append(f"{p_sc.scene_number} {p_sc.heading}\n{p_sc.body_text}".strip())

    combined_text = "\n\n".join(merged_chunks) + "\n"
    return create_version_with_migration(
        conn,
        project_id,
        combined_text,
        label=label,
        source_filename="collated_revision.fountain",
    )
