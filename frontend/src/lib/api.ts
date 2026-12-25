import type {
  AnnotationItem,
  AnnotationLayer,
  BeatCard,
  BreakdownElement,
  CharacterItem,
  CompareResponse,
  FacingPageData,
  LocationItem,
  ProjectSummary,
  ProofScriptAnalysis,
  SceneItem,
  ScreenplayVersion,
  ShotCard,
} from "./types";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: string;
}

const API_ORIGIN = (
  (import.meta.env?.VITE_API_BASE_URL as string | undefined) ||
  (import.meta.env?.VITE_API_BASE as string | undefined) ||
  ""
).replace(/\/+$/, "");

function apiUrl(path: string): string {
  return path.startsWith("http") ? path : `${API_ORIGIN}${path}`;
}

export function apiWsUrl(path: string): string {
  if (API_ORIGIN) {
    const wsOrigin = API_ORIGIN.replace(/^https:/i, "wss:").replace(/^http:/i, "ws:");
    return `${wsOrigin}${path}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}${path}`;
}

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const { headers: initHeaders, ...restInit } = init ?? {};
  const token = localStorage.getItem("drscreenplay_token");
  const aiProvider = sessionStorage.getItem("drscreenplay_ai_provider") || "auto";
  const aiEndpoint = sessionStorage.getItem("drscreenplay_ai_endpoint") || "";
  const aiModel = sessionStorage.getItem("drscreenplay_ai_model") || "";
  const aiKey = sessionStorage.getItem("papercraft_gemini_key") || "";
  const res = await fetch(apiUrl(url), {
    ...restInit,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      "X-AI-Provider": aiProvider,
      ...(aiEndpoint ? { "X-AI-Endpoint": aiEndpoint } : {}),
      ...(aiModel ? { "X-AI-Model": aiModel } : {}),
      ...(aiKey ? { "X-Gemini-Key": aiKey } : {}),
      ...(initHeaders ?? {}),
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    const detail = typeof body.detail === "string" ? body.detail : JSON.stringify(body.detail || "");
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  listProjects: () => req<ProjectSummary[]>("/api/projects"),
  getProject: (id: number) => req<ProjectSummary>(`/api/projects/${id}`),
  createProject: (payload: {
    title: string;
    director: string;
    logline: string;
    language: string;
    cinema_style?: string;
    initial_screenplay: string;
  }) => req<ProjectSummary>("/api/projects", { method: "POST", body: JSON.stringify(payload) }),
  deleteProject: (id: number, confirmTitle: string) =>
    req<{ deleted: boolean }>(`/api/projects/${id}?confirm_title=${encodeURIComponent(confirmTitle)}`, {
      method: "DELETE",
    }),
  seedDemo: () => req<ProjectSummary>("/api/demo-seed", { method: "POST" }),

  listVersions: (projectId: number) => req<ScreenplayVersion[]>(`/api/projects/${projectId}/versions`),
  getVersionDetail: (projectId: number, versionId: number) =>
    req<{ version: ScreenplayVersion; scenes: SceneItem[]; characters: CharacterItem[] }>(
      `/api/projects/${projectId}/versions/${versionId}`,
    ),
  uploadVersion: (
    projectId: number,
    payload: { raw_text: string; label: string; transfer_layer_ids?: number[] | null },
  ) =>
    req<{ version: ScreenplayVersion; migration: Record<string, number> }>(
      `/api/projects/${projectId}/versions`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  uploadFile: async (projectId: number, file: File, label: string) => {
    const form = new FormData();
    form.append("file", file);
    form.append("label", label);
    const res = await fetch(apiUrl(`/api/projects/${projectId}/upload-file`), { method: "POST", body: form });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `Upload failed (${res.status})`);
    }
    return res.json() as Promise<{ version: ScreenplayVersion; migration: Record<string, number> }>;
  },
  collatePages: (projectId: number, payload: { revised_packet_text: string; label: string }) =>
    req<{ version: ScreenplayVersion; migration: Record<string, number> }>(
      `/api/projects/${projectId}/collate`,
      { method: "POST", body: JSON.stringify(payload) },
    ),
  restoreVersion: (projectId: number, versionId: number) =>
    req<{ version: ScreenplayVersion }>(`/api/projects/${projectId}/versions/${versionId}/restore`, {
      method: "POST",
    }),
  compareVersions: (projectId: number, fromId: number, toId: number) =>
    req<CompareResponse>(`/api/projects/${projectId}/compare?from_version_id=${fromId}&to_version_id=${toId}`),
  actorSides: (projectId: number, versionId: number, character: string) =>
    req<{ character: string; scene_count: number; scenes: SceneItem[] }>(
      `/api/projects/${projectId}/versions/${versionId}/actor-sides?character=${encodeURIComponent(character)}`,
    ),
  draftAssist: (prose: string, title: string) =>
    req<{ draft_text: string; engine: string }>("/api/draft-assist", {
      method: "POST",
      body: JSON.stringify({ prose, title }),
    }),

  toggleSceneLock: (sceneId: number, is_locked: boolean) =>
    req<SceneItem>(`/api/scenes/${sceneId}/lock`, { method: "PATCH", body: JSON.stringify({ is_locked }) }),

  listLayers: (projectId: number) => req<AnnotationLayer[]>(`/api/projects/${projectId}/layers`),
  createLayer: (projectId: number, payload: { name: string; role: string; color_hex: string }) =>
    req<AnnotationLayer>(`/api/projects/${projectId}/layers`, { method: "POST", body: JSON.stringify(payload) }),
  updateLayer: (
    layerId: number,
    payload: { name?: string; color_hex?: string; is_visible?: boolean; sort_order?: number },
  ) =>
    req<AnnotationLayer>(`/api/layers/${layerId}`, { method: "PATCH", body: JSON.stringify(payload) }),
  mergeLayers: (projectId: number, source_layer_id: number, target_layer_id: number) =>
    req<{ merged_into: number }>(`/api/projects/${projectId}/layers/merge`, {
      method: "POST",
      body: JSON.stringify({ source_layer_id, target_layer_id }),
    }),
  getFacingPage: (versionId: number, sceneId: number) =>
    req<FacingPageData>(`/api/versions/${versionId}/scenes/${sceneId}/facing-page`),
  saveFacingPage: (versionId: number, sceneId: number, payload: Omit<FacingPageData, "version_id" | "scene_id">) =>
    req<FacingPageData>(`/api/versions/${versionId}/scenes/${sceneId}/facing-page`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  listAnnotations: (versionId: number) => req<AnnotationItem[]>(`/api/versions/${versionId}/annotations`),
  createAnnotation: (payload: {
    version_id: number;
    scene_id: number;
    layer_id: number;
    kind: string;
    anchor_text: string;
    note_text: string;
    color_hex: string;
    lining_label?: string;
  }) => req<AnnotationItem>("/api/annotations", { method: "POST", body: JSON.stringify(payload) }),
  updateAnnotation: (id: number, payload: Record<string, unknown>) =>
    req<AnnotationItem>(`/api/annotations/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  archiveAnnotation: (id: number) => req<{ archived?: boolean }>(`/api/annotations/${id}`, { method: "DELETE" }),

  listShots: (versionId: number) => req<ShotCard[]>(`/api/versions/${versionId}/shots`),
  createShot: (payload: Partial<ShotCard> & { version_id: number; scene_id: number }) =>
    req<ShotCard>("/api/shots", { method: "POST", body: JSON.stringify(payload) }),
  deleteShot: (shotId: number) => req<{ deleted: boolean }>(`/api/shots/${shotId}`, { method: "DELETE" }),

  getPlayground: (versionId: number, sceneId: number) =>
    req<{ objects_json: string; lights_json: string; camera_json: string }>(
      `/api/versions/${versionId}/scenes/${sceneId}/playground`,
    ),
  savePlayground: (versionId: number, sceneId: number, payload: { objects_json: string; lights_json: string; camera_json: string }) =>
    req(`/api/versions/${versionId}/scenes/${sceneId}/playground`, { method: "PUT", body: JSON.stringify(payload) }),

  analyzeScript: (projectId: number, payload: { version_id?: number; roast_mode: boolean }) =>
    req<ProofScriptAnalysis>(`/api/projects/${projectId}/analyze`, { method: "POST", body: JSON.stringify(payload) }),

  listBeats: (projectId: number) => req<BeatCard[]>(`/api/projects/${projectId}/beats`),
  createBeat: (projectId: number, payload: { act_label: string; beat_type: string; title: string; summary: string; color_hex: string }) =>
    req<BeatCard>(`/api/projects/${projectId}/beats`, { method: "POST", body: JSON.stringify(payload) }),
  generateBeats: (projectId: number, payload: { logline: string; genre: string; framework?: string; replace_existing?: boolean }) =>
    req<BeatCard[]>(`/api/projects/${projectId}/beats/generate`, { method: "POST", body: JSON.stringify(payload) }),
  deleteBeat: (beatId: number) => req<{ deleted: boolean }>(`/api/beats/${beatId}`, { method: "DELETE" }),
  expandBeatScene: (payload: { title: string; summary: string; location?: string; int_ext?: string; time_of_day?: string; character_name?: string }) =>
    req<{ scene_text: string }>("/api/beats/expand-scene", { method: "POST", body: JSON.stringify(payload) }),

  listBreakdown: (versionId: number) => req<BreakdownElement[]>(`/api/versions/${versionId}/breakdown`),
  autoBreakdown: (versionId: number) => req<BreakdownElement[]>(`/api/versions/${versionId}/breakdown/auto`, { method: "POST" }),
  addBreakdown: (payload: { version_id: number; scene_id: number; category: string; name: string; notes: string; color_hex: string }) =>
    req<BreakdownElement>("/api/breakdown", { method: "POST", body: JSON.stringify(payload) }),
  deleteBreakdown: (elementId: number) => req<{ deleted: boolean }>(`/api/breakdown/${elementId}`, { method: "DELETE" }),

  aiCopilot: (
    projectId: number,
    payload: { mode: string; scene_text: string; question?: string; instruction?: string },
    geminiKey?: string,
  ) =>
    req<{
      mode: string;
      engine: string;
      reply: string;
      rewritten_text: string | null;
      rag_context?: { characters: number; locations: number; beats: number };
    }>(
      `/api/projects/${projectId}/ai-copilot`,
      {
        method: "POST",
        headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
        body: JSON.stringify(payload),
      },
    ),

  getBible: (projectId: number) =>
    req<{ characters: CharacterItem[]; locations: LocationItem[] }>(`/api/projects/${projectId}/bible`),
  updateCharacterBible: (id: number, payload: Partial<CharacterItem>) =>
    req<CharacterItem>(`/api/characters/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),
  updateLocationBible: (id: number, payload: Partial<LocationItem>) =>
    req<LocationItem>(`/api/locations/${id}`, { method: "PATCH", body: JSON.stringify(payload) }),

  createFromStory: (payload: {
    title: string;
    director: string;
    story_text: string;
    language?: string;
    target_format?: string;
    target_audience?: string;
  }) =>
    req<
      ProjectSummary & {
        engine: string;
        version_id: number;
        story_blueprint?: {
          detected_scenes: number;
          word_count: number;
          target_format: string;
          target_audience: string;
          recommended_scenes: string;
          act_split: string;
          gripping_note: string;
        };
      }
    >("/api/projects/from-story", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  analyzeStoryFile: async (
    file: File,
    enrich = false,
    cinemaStyle = "General Cinema",
  ): Promise<{
    filename: string;
    title_guess: string;
    logline_guess: string;
    is_formatted_screenplay: boolean;
    engine: string;
    enrichment_notes: string[];
    stats: {
      scenes: number;
      characters: number;
      actions: number;
      dialogues: number;
      vo_cues: number;
      montages: number;
      songs: number;
    };
    preview_text: string;
  }> => {
    const form = new FormData();
    form.append("file", file);
    form.append("enrich", String(enrich));
    form.append("cinema_style", cinemaStyle);
    const res = await fetch(apiUrl("/api/projects/analyze-story-file"), { method: "POST", body: form });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `Story analyze failed (${res.status})`);
    }
    return res.json();
  },

  createFromStoryFile: async (
    title: string,
    director: string,
    file: File,
    targetFormat = "indie_feature",
    targetAudience = "Pan-Indian / Regional Theatrical",
  ) => {
    const form = new FormData();
    form.append("title", title);
    form.append("director", director);
    form.append("target_format", targetFormat);
    form.append("target_audience", targetAudience);
    form.append("file", file);
    const res = await fetch(apiUrl("/api/projects/from-story-file"), { method: "POST", body: form });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.detail || `Story upload failed (${res.status})`);
    }
    return res.json() as Promise<
      ProjectSummary & {
        engine: string;
        version_id: number;
        story_blueprint?: {
          detected_scenes: number;
          word_count: number;
          target_format: string;
          target_audience: string;
          recommended_scenes: string;
          act_split: string;
          gripping_note: string;
        };
      }
    >;
  },

  aiDpAdvisor: (
    projectId: number,
    payload: { scene_heading: string; scene_body: string; mood_prompt: string },
    geminiKey?: string,
  ) =>
    req<{
      sensor_key: string;
      focal_length_mm: number;
      aperture_f: number;
      subject_distance_m: number;
      lighting_preset: "three_point" | "golden_hour" | "noir" | "neon";
      kelvin: number;
      aspect: "2.39:1" | "1.85:1" | "16:9";
      rationale: string;
      engine: string;
    }>(`/api/projects/${projectId}/ai-dp-advisor`, {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify(payload),
    }),

  aiGenerateShots: (versionId: number, sceneId: number) =>
    req<ShotCard[]>(`/api/versions/${versionId}/scenes/${sceneId}/ai-shots`, { method: "POST" }),
  aiAutoLine: (versionId: number, sceneId: number) =>
    req<AnnotationItem[]>(`/api/versions/${versionId}/scenes/${sceneId}/ai-line`, { method: "POST" }),
  aiEnrichBible: (projectId: number) =>
    req<{ characters: CharacterItem[]; locations: LocationItem[] }>(`/api/projects/${projectId}/ai-bible`, {
      method: "POST",
    }),

  authRegister: (payload: { name: string; email: string; password: string; role: string }) =>
    req<{ token: string; user: AuthUser }>("/api/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  authLogin: (payload: { email: string; password: string }) =>
    req<{ token: string; user: AuthUser }>("/api/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  authMe: () => req<AuthUser>("/api/auth/me"),

  getSchedule: (versionId: number) =>
    req<{
      total_days: number;
      total_eighths: number;
      total_pages_label: string;
      days: Array<{
        day_number: number;
        total_eighths: number;
        pages_label: string;
        scenes: Array<{
          id: number;
          scene_number: string;
          heading: string;
          int_ext: string;
          location: string;
          time_of_day: string;
          eighths: number;
          pages_label: string;
        }>;
      }>;
      tips: string[];
    }>(`/api/versions/${versionId}/schedule`),

  generatePitchDeck: (projectId: number, geminiKey?: string) =>
    req<{
      title: string;
      director: string;
      logline: string;
      hook: string;
      synopsis: string;
      protagonist_arc: string;
      visual_tone: string;
      budget_fit: string;
      engine: string;
    }>(`/api/projects/${projectId}/pitch-deck`, {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
    }),

  expandScene: (
    projectId: number,
    payload: { scene_number: string; scene_text: string; cinema_style?: string; language?: string },
    geminiKey?: string,
  ) =>
    req<{ scene_number: string; formatted_scene: string; engine: string }>(
      `/api/projects/${projectId}/expand-scene`,
      {
        method: "POST",
        headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
        body: JSON.stringify(payload),
      },
    ),

  voiceAudit: (projectId: number, scriptText: string) =>
    req<{
      action_pct: number;
      dialogue_pct: number;
      character_profiles: Array<{
        character: string;
        line_count: number;
        avg_words_per_line: number;
        question_pct: number;
      }>;
      warnings: string[];
    }>(`/api/projects/${projectId}/voice-audit`, {
      method: "POST",
      body: JSON.stringify({ script_text: scriptText }),
    }),

  compareStructures: (
    projectId: number,
    scriptText: string,
    geminiKey?: string,
  ) =>
    req<{
      engine: string;
      scene_count: number;
      word_count: number;
      best_fit_id: string;
      best_fit_name: string;
      verdict_summary: string;
      frameworks: Array<{
        id: string;
        name: string;
        best_for: string;
        pacing_score: number;
        emotional_payoff_score: number;
        commercial_hook_score: number;
        interval_climax_score: number;
        overall_score: number;
        pros: string[];
        cons: string[];
        mapping_tip: string;
      }>;
    }>(`/api/projects/${projectId}/compare-structures`, {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify({ script_text: scriptText }),
    }),

  runAiDirector: (
    projectId: number,
    payload: {
      command: string;
      script_text: string;
      selected_scene_number?: string;
      preserve_native_tone?: boolean;
    },
    geminiKey?: string,
  ) =>
    req<{
      intent: string;
      action: "insert_scene" | "replace_script" | "append_or_replace" | "character_added" | "beats_generated";
      engine: string;
      reply: string;
      generated_text: string | null;
      refresh_project: boolean;
    }>(`/api/projects/${projectId}/ai-director`, {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify(payload),
    }),

  runStoryForge: (
    projectId: number,
    payload: { raw_input: string; goal?: string },
    geminiKey?: string,
  ) =>
    req<{
      engine: string;
      reasoning_trace: Array<{ agent: string; role: string; findings: string[] }>;
      missing_beats: string[];
      branches: Array<{
        id: string;
        label: string;
        fountain_scene: string;
        scores: { tension: number; visual: number; subtext: number; overall: number };
      }>;
      winning_branch: {
        id: string;
        label: string;
        fountain_scene: string;
        scores: { tension: number; visual: number; subtext: number; overall: number };
      };
      pitch_package: {
        title: string;
        logline: string;
        style: string;
        detected_scenes: number;
        target_scene_target: string;
        hook: string;
        pitch_readiness_score: number;
      };
    }>(`/api/projects/${projectId}/story-forge`, {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify(payload),
    }),

  exportPdfUrl: (versionId: number, watermark = "") =>
    apiUrl(`/api/versions/${versionId}/export-pdf?watermark=${encodeURIComponent(watermark)}`),
  boundScriptPdfUrl: (
    versionId: number,
    opts: {
      paperColor: string;
      watermark?: string;
      includeTitlePage: boolean;
      includeLogline: boolean;
      includeCharacters: boolean;
      includeOneLine: boolean;
      includeTreatment: boolean;
      includeScreenplay: boolean;
    },
  ) => {
    const params = new URLSearchParams({
      paper_color: opts.paperColor,
      watermark: opts.watermark ?? "",
      title_page: String(opts.includeTitlePage),
      include_logline: String(opts.includeLogline),
      include_characters: String(opts.includeCharacters),
      include_one_line: String(opts.includeOneLine),
      include_treatment: String(opts.includeTreatment),
      include_screenplay: String(opts.includeScreenplay),
    });
    return apiUrl(`/api/versions/${versionId}/export-pdf?${params.toString()}`);
  },
  exportFdxUrl: (versionId: number) => apiUrl(`/api/versions/${versionId}/export-fdx`),
  sealCertificateUrl: (projectId: number) => apiUrl(`/api/projects/${projectId}/seal-certificate`),

  generateCinemaLab: (projectId: number) =>
    req<{
      dream_cast: Array<{ character: string; archetype: string; casting_note: string }>;
      box_office_tier: string;
      ott_platforms: string[];
      interval_block_note: string;
      ai_note: string;
      engine: string;
    }>(`/api/projects/${projectId}/cinema-lab`, { method: "POST" }),

  listAiEngines: () =>
    req<{
      providers: Array<{ id: string; label: string }>;
      ollama_reachable: boolean;
      ollama_models: string[];
    }>("/api/ai/engines"),

  testAiConnection: (payload: { provider: string; endpoint: string; model: string; api_key: string }) =>
    req<{ connected: boolean; engine: string; sample: string }>("/api/ai/test-connection", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  generateStoryMentor: (projectId: number) =>
    req<StoryMentorReport>(`/api/projects/${projectId}/story-mentor`, { method: "POST" }),

  verifySeal: (query: string) =>
    req<{ verified: boolean; message?: string; certificate?: { cert_code: string; title: string; author: string; sha256_hash: string; created_at: string } }>(
      "/api/verify-seal",
      { method: "POST", body: JSON.stringify({ query }) },
    ),

  runStoryLab: (payload: { tool: string; text: string; industry: string }) =>
    req<{ tool: string; industry: string; headline: string; score: number; bullets: string[]; ai_narrative: string; engine: string }>(
      "/api/lab/run",
      { method: "POST", body: JSON.stringify(payload) },
    ),

  listSampleReports: () =>
    req<Array<{ slug: string; title: string; subtitle: string; tier: string; craft_score: number; market_score: number; logline: string; report: StoryMentorReport }>>(
      "/api/sample-reports",
    ),

  getReportBundle: (projectId: number) =>
    req<DualReportBundle>(`/api/projects/${projectId}/report-bundle`),

  reportPdfUrl: (projectId: number, kind: "creator" | "producer") =>
    apiUrl(`/api/projects/${projectId}/report-pdf?kind=${kind}`),

  coWriteOptions: (
    projectId: number,
    payload: { weak_area: string; finding: string; user_idea: string; scene_text: string },
  ) =>
    req<{
      examples: string[];
      options: Array<{ id: string; title: string; angle: string; rewritten_scene: string }>;
      engine: string;
    }>(`/api/projects/${projectId}/co-write-options`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWritingStats: () =>
    req<{
      today_words: number;
      daily_goal: number;
      current_streak: number;
      week_words: number;
      all_time_words: number;
      heatmap: Array<{ date: string; words: number }>;
    }>("/api/writing/stats"),

  logWritingWords: (payload: { words_delta?: number; words_total?: number }) =>
    req<{
      today_words: number;
      daily_goal: number;
      current_streak: number;
      week_words: number;
      all_time_words: number;
      heatmap: Array<{ date: string; words: number }>;
    }>("/api/writing/log", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getStoryBible: (projectId: number) =>
    req<{
      project_id: number;
      title: string;
      logline: string;
      synopsis: string;
      writers_notes: string;
      updated_at: string;
      characters: Array<{ id: number; name: string; description: string; arc_summary: string; color_hex: string }>;
      locations: Array<{ id: number; name: string; int_ext: string; lighting_notes: string; palette_hex: string }>;
    }>(`/api/projects/${projectId}/bible`),

  saveStoryBible: (projectId: number, payload: { logline: string; synopsis: string; writers_notes: string }) =>
    req<{
      project_id: number;
      title: string;
      logline: string;
      synopsis: string;
      writers_notes: string;
      updated_at: string;
      characters: Array<{ id: number; name: string; description: string; arc_summary: string; color_hex: string }>;
      locations: Array<{ id: number; name: string; int_ext: string; lighting_notes: string; palette_hex: string }>;
    }>(`/api/projects/${projectId}/bible`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getAiEngineStatus: () =>
    req<{
      active_engine: string;
      ollama_available: boolean;
      ollama_models: string[];
      gemini_configured: boolean;
      vllm_configured: boolean;
      setup_command: string;
      training_script: string;
    }>("/api/ai/engine-status"),

  testAiEngine: (payload: { prompt?: string; provider?: string; endpoint?: string; model?: string }) =>
    req<{ engine: string; latency_ms: number; sample_output: string }>("/api/ai/engine-test", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  callSheetPdfUrl: (projectId: number) => apiUrl(`/api/projects/${projectId}/call-sheet-pdf`),
  productionBinderZipUrl: (projectId: number) => apiUrl(`/api/projects/${projectId}/production-binder.zip`),

  reorderBeats: (projectId: number, beatIds: number[]) =>
    req<BeatCard[]>(`/api/projects/${projectId}/beats/reorder`, {
      method: "POST",
      body: JSON.stringify({ beat_ids: beatIds }),
    }),

  convertBeatsToScript: (projectId: number) =>
    req<{ raw_text: string; scenes_count: number }>(`/api/projects/${projectId}/beats/to-script`, {
      method: "POST",
    }),

  createPitchShareLink: (projectId: number) =>
    req<{ token: string; share_path: string }>(`/api/projects/${projectId}/share-link`, {
      method: "POST",
    }),

  getSharedPitch: (token: string) =>
    req<{
      token: string;
      shared_at: string;
      project: { id: number; title: string; director: string; logline: string; language: string };
      version: { version_number: number; revision_color: string };
      synopsis: string;
      producer_pitch: DualReportBundle["producer_pitch"];
      creator_score: number;
      script_preview: string;
    }>(`/api/share/${encodeURIComponent(token)}`),

  getWriterMemory: () =>
    req<{
      user_id: number;
      preferred_genres: string;
      visual_style: string;
      dialogue_tone: string;
      custom_rules: string;
    }>("/api/writer-memory"),

  saveWriterMemory: (payload: {
    preferred_genres: string;
    visual_style: string;
    dialogue_tone: string;
    custom_rules: string;
  }) =>
    req<{
      user_id: number;
      preferred_genres: string;
      visual_style: string;
      dialogue_tone: string;
      custom_rules: string;
    }>("/api/writer-memory", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  runModelArena: (payload: { project_id?: number; scene_text: string; goal?: string }, geminiKey?: string) =>
    req<{
      memory_applied: { preferred_genres: string; visual_style: string; dialogue_tone: string };
      take_a: { label: string; engine: string; latency_ms: number; text: string };
      take_b: { label: string; engine: string; latency_ms: number; text: string };
    }>("/api/ai/arena", {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify(payload),
    }),

  getShootBudget: (versionId: number, tier: "indie" | "mid" | "studio" = "mid") =>
    req<{
      version_id: number;
      tier: string;
      tier_label: string;
      shoot_days: number;
      scene_count: number;
      night_scenes: number;
      ext_scenes: number;
      unique_locations: number;
      total_inr: number;
      total_usd: number;
      line_items: Array<{ category: string; amount_inr: number; notes: string }>;
      tips: string[];
    }>(`/api/versions/${versionId}/budget-estimate?tier=${encodeURIComponent(tier)}`),

  listCinemaVault: () =>
    req<Array<{ id: number; user_id: number; title: string; style_tag: string; notes: string; created_at: string }>>(
      "/api/cinema-vault",
    ),

  addCinemaVault: (payload: { title: string; style_tag: string; notes: string }) =>
    req<{ id: number; user_id: number; title: string; style_tag: string; notes: string; created_at: string }>(
      "/api/cinema-vault",
      { method: "POST", body: JSON.stringify(payload) },
    ),

  deleteCinemaVault: (itemId: number) =>
    req<{ deleted: boolean; id: number }>(`/api/cinema-vault/${itemId}`, { method: "DELETE" }),

  getPetSettings: () =>
    req<{ user_id: number; persona: string; custom_prompt: string; hidden: boolean }>("/api/pet/settings"),

  savePetSettings: (payload: { persona: string; custom_prompt: string; hidden: boolean }) =>
    req<{ user_id: number; persona: string; custom_prompt: string; hidden: boolean }>("/api/pet/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  auditLiveCraft: (payload: { stage: string; scene_text: string; project_id?: number | null }) =>
    req<{
      issues: Array<{
        id: string;
        title: string;
        line_preview: string;
        why_it_matters: string;
        film_fact: string;
        prompt_question: string;
      }>;
      stage_tip: string;
      stage_fact: string;
    }>("/api/pet/audit-live", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  petCoach: (
    payload: {
      stage: string;
      persona: string;
      custom_prompt: string;
      project_id?: number | null;
      scene_text: string;
      user_question?: string;
      user_thought?: string;
      mistake_title?: string;
      mistake_rule?: string;
    },
    geminiKey?: string,
  ) =>
    req<{ reply: string; suggested_fix: string; engine: string }>("/api/pet/coach", {
      method: "POST",
      headers: geminiKey ? { "X-Gemini-Key": geminiKey } : undefined,
      body: JSON.stringify(payload),
    }),
};

export interface DualReportBundle {
  creator_report: {
    title: string;
    version_label: string;
    craft_score: number;
    structure_match: { framework: string; match_pct: number; why: string; how_to_elevate: string[] };
    critic_verdict: { headline: string; verdict_stars: string; review_body: string };
    strengths: Array<{ area: string; detail: string }>;
    weak_spots_and_fixes: Array<{ area: string; finding: string; how_to_fix: string }>;
    add_on_suggestions: string[];
  };
  producer_pitch: {
    movie_name: string;
    director_writer: string;
    version_label: string;
    logline: string;
    synopsis: string;
    story_flow: string[];
    basic_treatment: string;
    market_viability: {
      market_score: number;
      tier: string;
      box_office_tier: string;
      ott_platforms: string[];
      comparables: Array<{ title: string; why: string }>;
    };
    ai_endorsement: {
      what_is_strong: string[];
      what_feels_fresh: string;
      audience_reach: string;
      readiness_pct: number;
    };
  };
}

export interface StoryMentorReport {
  structure_match: {
    framework: string;
    match_pct: number;
    why: string;
    how_to_elevate: string[];
  };
  craft_tier: {
    badge: string;
    craft_score: number;
    market_score: number;
    commercial_note: string;
  };
  conflict_ecosystem: {
    core_goal: string;
    ticking_clock: string;
    opposition_layers: string[];
    payoff_earned_note: string;
  };
  pacing_curve: Array<{ scene_number: string; heading: string; tension: number; note: string }>;
  strengths: Array<{ area: string; detail: string }>;
  needs_work: Array<{ area: string; finding: string; how_to_fix: string }>;
  beat_coaching: Array<{ beat: string; current_scene: string; status: string; lesson: string }>;
  critic_report: {
    headline: string;
    verdict_stars: string;
    theme_note: string;
    audience_hook: string;
    visual_potential: string;
    review_body: string;
    engine: string;
  };
  action_plan: string[];
  radar_9?: Array<{ axis: string; score: number }>;
  craft_breakdown?: Array<{ metric: string; score: number; band: string; advice: string }>;
  market_breakdown?: Array<{ metric: string; score: number; band: string; advice: string }>;
  conflict_curve?: Array<{ scene_number: string; value: number }>;
  arc_curve?: Array<{ scene_number: string; value: number }>;
  emotional_curve?: Array<{ scene_number: string; value: number }>;
  emotion_tags?: string[];
  scene_audit?: Array<{ pg: number; scene: string; purpose: string; tension: number; pacing_badge: string; verdict: string }>;
  beat_sheet_15?: Array<{ beat: string; scene: string; timing: string; present: boolean; quality: number }>;
  act_structure?: Array<{ act: string; range: string; summary: string; turning_point: string }>;
  character_profiles?: Array<{ name: string; role: string; score: number; want: string; need: string; flaw: string }>;
  presence_matrix?: Array<{ character: string; act1_pct: number; act2_pct: number; act3_pct: number }>;
  dialogue_metrics?: {
    subtext_score: number;
    voice_score: number;
    density: string;
    split: { dialogue: number; action: number; description: number };
    notable_lines: string[];
    lines_to_fix: string[];
  };
  radar_5?: Array<{ axis: string; score: number }>;
  investment?: { franchise: number; international: number; readiness: number; strong_markets: string[]; risk_note: string };
  comparables?: Array<{ title: string; why: string }>;
  cinema_dna?: Array<{ director: string; weight: string; note: string }>;
  full_verdict?: string;
}
