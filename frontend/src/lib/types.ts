export interface ProjectSummary {
  id: number;
  title: string;
  director: string;
  logline: string;
  language: string;
  cinema_style?: string;
  created_at: string;
  updated_at: string;
  version_count: number;
  current_color: string | null;
  current_version: number | null;
  scene_count: number;
  locked_count: number;
  counts?: {
    versions: number;
    scenes: number;
    annotations: number;
    shot_cards: number;
    layouts: number;
    characters: number;
  };
}

export interface ScreenplayVersion {
  id: number;
  project_id: number;
  version_number: number;
  label: string;
  revision_color: string;
  raw_text: string;
  source_filename: string;
  pdf_path?: string;
  is_current: number;
  created_at: string;
  scene_count?: number;
  locked_count?: number;
  annotation_count?: number;
  shot_count?: number;
}

export interface SceneItem {
  id: number;
  version_id: number;
  scene_index: number;
  scene_number: string;
  heading: string;
  int_ext: string;
  location: string;
  time_of_day: string;
  body_text: string;
  is_locked: number;
  locked_at: string | null;
  content_hash: string;
}

export interface CharacterItem {
  id: number;
  project_id: number;
  name: string;
  description: string;
  notes: string;
  wardrobe_notes?: string;
  arc_summary?: string;
  color_hex: string;
}

export interface LocationItem {
  id: number;
  project_id: number;
  name: string;
  int_ext: string;
  description: string;
  lighting_notes: string;
  palette_hex: string;
}

export interface AnnotationLayer {
  id: number;
  project_id: number;
  name: string;
  role: string;
  color_hex: string;
  is_visible: number;
  sort_order?: number;
}

export interface FacingPageData {
  version_id: number;
  scene_id: number;
  template_type: "storyboard" | "overhead" | "continuity" | "blank";
  notes_text: string;
  drawing_json: string;
  continuity_json: string;
}

export interface AnnotationItem {
  id: number;
  version_id: number;
  scene_id: number | null;
  layer_id: number;
  layer_name: string;
  layer_role: string;
  layer_color: string;
  kind: "note" | "highlight" | "lining" | "pen";
  anchor_text: string;
  original_scene_heading: string;
  line_start: number;
  line_end: number;
  note_text: string;
  color_hex: string;
  lining_label: string;
  pen_strokes_json: string;
  status: "active" | "changed" | "deleted_archive";
  created_at: string;
}

export interface DofMetrics {
  sensor_key: string;
  sensor_label: string;
  camera_body: string;
  sensor_width_mm: number;
  sensor_height_mm: number;
  crop_factor: number;
  equiv_35mm_mm: number;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
  coc_mm: number;
  hyperfocal_m: number;
  near_limit_m: number;
  far_limit_m: number | null;
  total_dof_m: number | null;
  fov_horizontal_deg: number;
  fov_vertical_deg: number;
  airy_disk_um: number;
  diffraction_warning: boolean;
}

export interface ShotCard {
  id: number;
  version_id: number;
  scene_id: number;
  scene_number?: string;
  scene_heading?: string;
  scene_locked?: number;
  shot_number: string;
  shot_size: string;
  angle: string;
  movement: string;
  camera_body: string;
  sensor_preset: string;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
  description: string;
  notes: string;
  sketch_data_url: string;
  camera_state_json: string;
  optics?: DofMetrics;
}

export interface StageObject {
  id: string;
  kind: "actor" | "table" | "doorway" | "chair";
  label: string;
  position: [number, number, number];
  rotation: [number, number, number];
  color: string;
}

export interface LightingConfig {
  preset: "three_point" | "golden_hour" | "noir" | "neon";
  keyIntensity: number;
  fillIntensity: number;
  rimIntensity: number;
  kelvin: number;
}

export interface CameraConfig {
  sensor_key: string;
  custom_width_mm?: number;
  custom_height_mm?: number;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
  height_m: number;
  pitch_deg: number;
  position: [number, number, number];
  target: [number, number, number];
  aspect: "2.39:1" | "1.85:1" | "16:9";
}

export interface CompareResponse {
  from_version: ScreenplayVersion;
  to_version: ScreenplayVersion;
  summary: {
    unchanged: number;
    modified: number;
    added: number;
    removed: number;
  };
  scenes: Array<{
    status: "unchanged" | "modified" | "added" | "removed";
    scene_number_a: string | null;
    scene_number_b: string | null;
    heading_a: string | null;
    heading_b: string | null;
    hunks: Array<{ op: "equal" | "insert" | "delete"; line: string }>;
  }>;
}

export interface BeatCard {
  id: number;
  project_id: number;
  act_label: string;
  beat_type: string;
  title: string;
  summary: string;
  color_hex: string;
  sort_order: number;
}

export interface BreakdownElement {
  id: number;
  version_id: number;
  scene_id: number;
  scene_number?: string;
  scene_heading?: string;
  category: string;
  name: string;
  notes: string;
  color_hex: string;
}

export interface ProofScriptAnalysis {
  version_id: number;
  version_number: number;
  revision_color: string;
  metrics: {
    total_scenes: number;
    estimated_pages: number;
    estimated_runtime_min: number;
    ext_scenes: number;
    int_scenes: number;
    night_scenes: number;
    unique_locations: number;
    character_count: number;
    action_pct?: number;
    dialogue_pct?: number;
  };
  scores: {
    structure: number;
    dialogue: number;
    ott_fit: number;
    show_dont_tell?: number;
    overall: number;
  };
  budget_tier: string;
  beats: Array<{
    act: string;
    beat_name: string;
    target_pct: number;
    scene_number: string;
    scene_heading: string;
    diagnostic: string;
  }>;
  pacing_notes: string[];
  characters: Array<{
    name: string;
    scenes_count: number;
    dialogue_lines: number;
    dialogue_share_pct: number;
    voice_distinctiveness: number;
    arc_note: string;
  }>;
  roast_notes: string[];
  ai_development_note: string;
  certificate: {
    sha256: string;
    registered_utc: string;
    engine: string;
  };
}
