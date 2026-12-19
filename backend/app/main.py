"""Dr.Screenplay FastAPI application entrypoint."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import get_connection, init_db
from app.routers import auth, projects, studio_plus, versions, workspace, writer_ai
from app.services.version_migration import create_version_with_migration


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Dr.Screenplay Cinema Studio API", version="2.0.0", lifespan=lifespan)

import os

_RAW_ORIGINS = os.environ.get("ALLOWED_ORIGINS", "").strip()
_ALLOWED_ORIGINS = (
    [o.strip() for o in _RAW_ORIGINS.split(",") if o.strip()]
    if _RAW_ORIGINS
    else ["http://localhost:5174", "http://127.0.0.1:5174", "http://localhost:8000", "http://127.0.0.1:8000"]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(projects.router)
app.include_router(versions.router)
app.include_router(workspace.router)
app.include_router(writer_ai.router)
app.include_router(studio_plus.router)


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "dr-screenplay"}


DEMO_SCREENPLAY = """1 INT. MONSOON TEA STALL - NIGHT
Rain hammers the tin awning. A single warm tungsten bulb swings over a wet wooden counter.

ARJUN
You checked the train timetable twice, Maya. It isn't coming.

MAYA
(quietly, staring at the tracks)
Then we walk before the last ferry leaves.

2 EXT. HARBOR PIER - NIGHT
Fog rolls across the water. Distant sodium lamps reflect off dark ripples.

ARJUN
Hold the lantern low. Keep out of the lighthouse sweep.

MAYA
Look — the boatman is already untying the rope.

3 INT. FERRY CABIN - DAWN
First pale blue light filters through salt-crusted portholes. Both sit in silence, exhausted.

MAYA
We made it across.
"""


@app.post("/api/demo-seed", status_code=201)
def seed_demo_project() -> dict:
    """Create a sample cinema project with pre-populated annotations, shots, and 3D blocking."""
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO projects (title, director, logline, language)
            VALUES (?, ?, ?, ?)
            """,
            (
                "Monsoon Ferry (Sample Feature)",
                "K. R. Arjun",
                "Two strangers race a coastal storm to catch the final harbor ferry.",
                "en",
            ),
        )
        project_id = int(cur.lastrowid)
        created = create_version_with_migration(
            conn,
            project_id,
            DEMO_SCREENPLAY,
            label="Director Shooting Draft",
            source_filename="monsoon_ferry_v1.fountain",
        )
        version_id = int(created["version"]["id"])

        scenes = conn.execute(
            "SELECT * FROM scenes WHERE version_id = ? ORDER BY scene_index",
            (version_id,),
        ).fetchall()
        layers = conn.execute(
            "SELECT * FROM annotation_layers WHERE project_id = ? ORDER BY id",
            (project_id,),
        ).fetchall()
        director_layer = next((l for l in layers if l["role"] == "director"), layers[0])
        dp_layer = next((l for l in layers if l["role"] == "dp"), layers[0])

        if scenes:
            s1 = scenes[0]
            conn.execute(
                """
                INSERT INTO annotations (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading, note_text, color_hex, lining_label, status)
                VALUES (?, ?, ?, 'lining', ?, ?, ?, '#38bdf8', '1A — Master Two-Shot', 'active')
                """,
                (
                    version_id,
                    s1["id"],
                    dp_layer["id"],
                    "A single warm tungsten bulb swings over a wet wooden counter.",
                    s1["heading"],
                    "Use 35mm @ T2.0 for shallow background rain bokeh; practical tungsten key.",
                ),
            )
            conn.execute(
                """
                INSERT INTO annotations (version_id, scene_id, layer_id, kind, anchor_text, original_scene_heading, note_text, color_hex, status)
                VALUES (?, ?, ?, 'note', ?, ?, ?, '#f59e0b', 'active')
                """,
                (
                    version_id,
                    s1["id"],
                    director_layer["id"],
                    "Then we walk before the last ferry leaves.",
                    s1["heading"],
                    "Hold beat for 2 seconds before Maya speaks — let rain carry the tension.",
                ),
            )
            conn.execute(
                """
                INSERT INTO shot_cards (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body, sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description, notes)
                VALUES (?, ?, '1A', 'WS', 'Low Angle', 'Slow Push-In', 'ARRI Alexa 35', 'alexa35', 35.0, 2.0, 3.2, 'Wide rain-soaked tea stall master establishing Arjun & Maya', 'Practical warm bulb key + cool rain backlight')
                """,
                (version_id, s1["id"]),
            )
            conn.execute(
                """
                INSERT INTO shot_cards (version_id, scene_id, shot_number, shot_size, angle, movement, camera_body, sensor_preset, focal_length_mm, aperture_f, subject_distance_m, description, notes)
                VALUES (?, ?, '1B', 'CU', 'Eye Level', 'Handheld', 'ARRI Alexa 35', 'alexa35', 85.0, 1.8, 1.8, 'Tight close-up on Maya watching the empty train tracks', 'Shallow DoF isolates rain streaks on glass')
                """,
                (version_id, s1["id"]),
            )

        proj = conn.execute("SELECT * FROM projects WHERE id = ?", (project_id,)).fetchone()
        return dict(proj)


from pathlib import Path as _Path
from fastapi.staticfiles import StaticFiles as _StaticFiles

_DIST_DIR = _Path(__file__).resolve().parents[2] / "frontend" / "dist"
if _DIST_DIR.exists():
    app.mount("/", _StaticFiles(directory=str(_DIST_DIR), html=True), name="spa")
