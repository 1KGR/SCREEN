"""SQLite database initialization, schema, and connection helpers."""

from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_DB_PATH = Path(__file__).resolve().parents[1] / "data" / "papercraft.db"

REVISION_COLORS = [
    "White",
    "Blue",
    "Pink",
    "Yellow",
    "Green",
    "Goldenrod",
    "Buff",
    "Salmon",
    "Cherry",
]


def get_db_path() -> Path:
    env_path = os.environ.get("PAPERCRAFT_DB_PATH")
    return Path(env_path) if env_path else DEFAULT_DB_PATH


def revision_color_for_version(version_number: int) -> str:
    """Return industry-standard cycling revision color for a 1-based version number."""
    idx = max(0, version_number - 1) % len(REVISION_COLORS)
    return REVISION_COLORS[idx]


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    db_path = get_db_path()
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(db_path), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Writer / Director',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    director TEXT NOT NULL DEFAULT '',
    logline TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT 'en',
    cinema_style TEXT NOT NULL DEFAULT 'General Cinema',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS screenplay_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    revision_color TEXT NOT NULL DEFAULT 'White',
    raw_text TEXT NOT NULL,
    source_filename TEXT NOT NULL DEFAULT 'screenplay.fountain',
    pdf_path TEXT NOT NULL DEFAULT '',
    is_current INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(project_id, version_number)
);

CREATE TABLE IF NOT EXISTS scenes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_index INTEGER NOT NULL,
    scene_number TEXT NOT NULL,
    heading TEXT NOT NULL,
    int_ext TEXT NOT NULL DEFAULT 'INT',
    location TEXT NOT NULL DEFAULT '',
    time_of_day TEXT NOT NULL DEFAULT 'DAY',
    body_text TEXT NOT NULL DEFAULT '',
    is_locked INTEGER NOT NULL DEFAULT 0,
    locked_at TEXT,
    content_hash TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS characters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    wardrobe_notes TEXT NOT NULL DEFAULT '',
    arc_summary TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#f59e0b',
    UNIQUE(project_id, name)
);

CREATE TABLE IF NOT EXISTS locations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    int_ext TEXT NOT NULL DEFAULT 'INT',
    description TEXT NOT NULL DEFAULT '',
    lighting_notes TEXT NOT NULL DEFAULT '',
    palette_hex TEXT NOT NULL DEFAULT '#38bdf8',
    UNIQUE(project_id, name)
);

CREATE TABLE IF NOT EXISTS annotation_layers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'director',
    color_hex TEXT NOT NULL DEFAULT '#f59e0b',
    is_visible INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS annotations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_id INTEGER REFERENCES scenes(id) ON DELETE CASCADE,
    layer_id INTEGER NOT NULL REFERENCES annotation_layers(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'note',
    anchor_text TEXT NOT NULL DEFAULT '',
    original_scene_heading TEXT NOT NULL DEFAULT '',
    line_start INTEGER NOT NULL DEFAULT 0,
    line_end INTEGER NOT NULL DEFAULT 0,
    note_text TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#fbbf24',
    lining_label TEXT NOT NULL DEFAULT '',
    pen_strokes_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    source_annotation_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS shot_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    shot_number TEXT NOT NULL,
    shot_size TEXT NOT NULL DEFAULT 'MS',
    angle TEXT NOT NULL DEFAULT 'Eye Level',
    movement TEXT NOT NULL DEFAULT 'Static',
    camera_body TEXT NOT NULL DEFAULT 'ARRI Alexa 35',
    sensor_preset TEXT NOT NULL DEFAULT 'alexa35',
    focal_length_mm REAL NOT NULL DEFAULT 35.0,
    aperture_f REAL NOT NULL DEFAULT 2.8,
    subject_distance_m REAL NOT NULL DEFAULT 3.0,
    description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    sketch_data_url TEXT NOT NULL DEFAULT '',
    camera_state_json TEXT NOT NULL DEFAULT '{}',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS playground_layouts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    objects_json TEXT NOT NULL DEFAULT '[]',
    lights_json TEXT NOT NULL DEFAULT '[]',
    camera_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(version_id, scene_id)
);

CREATE TABLE IF NOT EXISTS facing_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    template_type TEXT NOT NULL DEFAULT 'storyboard',
    notes_text TEXT NOT NULL DEFAULT '',
    drawing_json TEXT NOT NULL DEFAULT '[]',
    continuity_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(version_id, scene_id)
);

CREATE TABLE IF NOT EXISTS beat_cards (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    act_label TEXT NOT NULL DEFAULT 'Act I',
    beat_type TEXT NOT NULL DEFAULT 'Story Beat',
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#f59e0b',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS breakdown_elements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    category TEXT NOT NULL DEFAULT 'Props',
    name TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    color_hex TEXT NOT NULL DEFAULT '#a855f7',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS seal_certificates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cert_code TEXT NOT NULL UNIQUE,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    version_id INTEGER NOT NULL REFERENCES screenplay_versions(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    sha256_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS writing_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL DEFAULT 0,
    log_date TEXT NOT NULL,
    words_written INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(user_id, log_date)
);

CREATE TABLE IF NOT EXISTS story_bibles (
    project_id INTEGER PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
    logline TEXT NOT NULL DEFAULT '',
    synopsis TEXT NOT NULL DEFAULT '',
    writers_notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pitch_shares (
    token TEXT PRIMARY KEY,
    project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS writer_memory (
    user_id INTEGER PRIMARY KEY,
    preferred_genres TEXT NOT NULL DEFAULT 'Thriller, Drama',
    visual_style TEXT NOT NULL DEFAULT 'Naturalistic, anamorphic, motivated practical lighting',
    dialogue_tone TEXT NOT NULL DEFAULT 'Subtext-rich, crisp, zero exposition dumps',
    custom_rules TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cinema_vault (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    style_tag TEXT NOT NULL DEFAULT 'General Cinema',
    notes TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS pet_settings (
    user_id INTEGER PRIMARY KEY,
    persona TEXT NOT NULL DEFAULT 'nerd_mentor',
    custom_prompt TEXT NOT NULL DEFAULT '',
    hidden INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(SCHEMA_SQL)
        layer_cols = [r["name"] for r in conn.execute("PRAGMA table_info(annotation_layers)").fetchall()]
        if "sort_order" not in layer_cols:
            conn.execute("ALTER TABLE annotation_layers ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0")
        ver_cols = [r["name"] for r in conn.execute("PRAGMA table_info(screenplay_versions)").fetchall()]
        if "pdf_path" not in ver_cols:
            conn.execute("ALTER TABLE screenplay_versions ADD COLUMN pdf_path TEXT NOT NULL DEFAULT ''")
        char_cols = [r["name"] for r in conn.execute("PRAGMA table_info(characters)").fetchall()]
        if "wardrobe_notes" not in char_cols:
            conn.execute("ALTER TABLE characters ADD COLUMN wardrobe_notes TEXT NOT NULL DEFAULT ''")
        if "arc_summary" not in char_cols:
            conn.execute("ALTER TABLE characters ADD COLUMN arc_summary TEXT NOT NULL DEFAULT ''")
        proj_cols = [r["name"] for r in conn.execute("PRAGMA table_info(projects)").fetchall()]
        if "user_id" not in proj_cols:
            conn.execute("ALTER TABLE projects ADD COLUMN user_id INTEGER")
        if "cinema_style" not in proj_cols:
            conn.execute("ALTER TABLE projects ADD COLUMN cinema_style TEXT NOT NULL DEFAULT 'General Cinema'")
