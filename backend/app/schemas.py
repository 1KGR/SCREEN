"""Pydantic request/response schemas for PaperCraft v2 API."""

from __future__ import annotations

from pydantic import BaseModel, Field


class ProjectCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    director: str = ""
    logline: str = ""
    language: str = "en"
    cinema_style: str = "General Cinema"
    initial_screenplay: str = ""


class VersionCreate(BaseModel):
    raw_text: str = Field(..., min_length=1)
    label: str = ""
    source_filename: str = "screenplay.fountain"
    transfer_layer_ids: list[int] | None = None


class CollateRequest(BaseModel):
    revised_packet_text: str = Field(..., min_length=1)
    label: str = "Collated Revision"


class DraftAssistRequest(BaseModel):
    prose: str = Field(..., min_length=1)
    title: str = ""


class SceneLockUpdate(BaseModel):
    is_locked: bool


class LayerCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    role: str = "custom"
    color_hex: str = "#38bdf8"


class LayerUpdate(BaseModel):
    name: str | None = None
    color_hex: str | None = None
    is_visible: bool | None = None
    sort_order: int | None = None


class LayerMergeRequest(BaseModel):
    source_layer_id: int
    target_layer_id: int


class FacingPageUpdate(BaseModel):
    template_type: str = "storyboard"
    notes_text: str = ""
    drawing_json: str = "[]"
    continuity_json: str = "[]"


class AnnotationCreate(BaseModel):
    version_id: int
    scene_id: int
    layer_id: int
    kind: str = "note"  # note | highlight | lining | pen
    anchor_text: str = ""
    line_start: int = 0
    line_end: int = 0
    note_text: str = ""
    color_hex: str = "#fbbf24"
    lining_label: str = ""
    pen_strokes_json: str = "[]"


class AnnotationUpdate(BaseModel):
    note_text: str | None = None
    color_hex: str | None = None
    lining_label: str | None = None
    status: str | None = None
    scene_id: int | None = None


class ShotCardCreate(BaseModel):
    version_id: int
    scene_id: int
    shot_number: str = "1A"
    shot_size: str = "MS"
    angle: str = "Eye Level"
    movement: str = "Static"
    camera_body: str = "ARRI Alexa 35"
    sensor_preset: str = "alexa35"
    focal_length_mm: float = 35.0
    aperture_f: float = 2.8
    subject_distance_m: float = 3.0
    description: str = ""
    notes: str = ""
    sketch_data_url: str = ""
    camera_state_json: str = "{}"


class ShotCardUpdate(BaseModel):
    shot_number: str | None = None
    shot_size: str | None = None
    angle: str | None = None
    movement: str | None = None
    camera_body: str | None = None
    sensor_preset: str | None = None
    focal_length_mm: float | None = None
    aperture_f: float | None = None
    subject_distance_m: float | None = None
    description: str | None = None
    notes: str | None = None
    sketch_data_url: str | None = None
    camera_state_json: str | None = None


class PlaygroundLayoutUpdate(BaseModel):
    objects_json: str = "[]"
    lights_json: str = "[]"
    camera_json: str = "{}"


class DofComputeRequest(BaseModel):
    sensor_key: str = "alexa35"
    focal_length_mm: float = 35.0
    aperture_f: float = 2.8
    subject_distance_m: float = 3.0
    custom_width_mm: float | None = None
    custom_height_mm: float | None = None
