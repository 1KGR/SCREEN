import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { computeDofClient, SENSOR_PRESETS } from "../lib/optics";
import type { CameraConfig, LightingConfig, SceneItem, ShotCard, StageObject } from "../lib/types";
import { DofOpticalBench } from "./DofOpticalBench";

const RealOpticLightingStage = lazy(() =>
  import("./RealOpticLightingStage").then((m) => ({ default: m.RealOpticLightingStage })),
);

const Playground3D = lazy(() => import("./Playground3D"));
const OpticStage3D = lazy(() => import("./OpticStage3D"));
const CameraMarkPrevisStudio = lazy(() => import("./CameraMarkPrevisStudio"));

export interface AiDpPreset {
  sensor_key: string;
  focal_length_mm: number;
  aperture_f: number;
  subject_distance_m: number;
  lighting_preset: "three_point" | "golden_hour" | "noir" | "neon";
  kelvin: number;
  aspect: "2.39:1" | "1.85:1" | "16:9";
  rationale: string;
}

interface Props {
  projectId: number;
  versionId: number;
  scenes: SceneItem[];
  selectedSceneId: number | null;
  onSelectScene: (id: number) => void;
  initialShotPreset: ShotCard | null;
  aiDpPreset?: AiDpPreset | null;
  geminiKey?: string;
  onRefresh: () => Promise<void>;
  onSetLock: boolean;
  isCurrentVersion: boolean;
}

const DEFAULT_OBJECTS: StageObject[] = [
  { id: "actor-1", kind: "actor", label: "Actor A", position: [0, 0, 0], rotation: [0, 0, 0], color: "#f59e0b" },
  { id: "actor-2", kind: "actor", label: "Actor B", position: [1.5, 0, -1.2], rotation: [0, -0.5, 0], color: "#38bdf8" },
  { id: "prop-1", kind: "table", label: "Table", position: [0.8, 0, -0.6], rotation: [0, 0, 0], color: "#a16207" },
];

const DEFAULT_LIGHTS: LightingConfig = {
  preset: "three_point",
  keyIntensity: 2.2,
  fillIntensity: 0.9,
  rimIntensity: 1.5,
  kelvin: 5200,
};

const DEFAULT_CAMERA: CameraConfig = {
  sensor_key: "alexa35",
  focal_length_mm: 35,
  aperture_f: 2.8,
  subject_distance_m: 3.5,
  height_m: 1.55,
  pitch_deg: -2,
  position: [0, 1.55, 3.8],
  target: [0.4, 1.3, -0.5],
  aspect: "2.39:1",
};

export function OpticsAnd3DStudio({
  projectId,
  versionId,
  scenes,
  selectedSceneId,
  onSelectScene,
  initialShotPreset,
  aiDpPreset,
  geminiKey,
  onRefresh,
  onSetLock,
  isCurrentVersion,
}: Props) {
  const activeScene = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0] ?? null;
  const [stageView, setStageView] = useState<"bench" | "previs" | "markstage">("bench");
  const [objects, setObjects] = useState<StageObject[]>(DEFAULT_OBJECTS);
  const [lights, setLights] = useState<LightingConfig>(() =>
    aiDpPreset
      ? { ...DEFAULT_LIGHTS, preset: aiDpPreset.lighting_preset, kelvin: aiDpPreset.kelvin }
      : DEFAULT_LIGHTS,
  );
  const [camera, setCamera] = useState<CameraConfig>(() =>
    aiDpPreset
      ? {
          ...DEFAULT_CAMERA,
          sensor_key: aiDpPreset.sensor_key,
          focal_length_mm: aiDpPreset.focal_length_mm,
          aperture_f: aiDpPreset.aperture_f,
          subject_distance_m: aiDpPreset.subject_distance_m,
          aspect: aiDpPreset.aspect,
        }
      : DEFAULT_CAMERA,
  );
  const [statusMsg, setStatusMsg] = useState(() => aiDpPreset?.rationale ?? "");
  const [dpMood, setDpMood] = useState("");
  const activeAiPresetRef = useRef<AiDpPreset | null>(aiDpPreset ?? null);
  const lastSceneIdRef = useRef<number | null>(activeScene?.id ?? null);

  useEffect(() => {
    if (!aiDpPreset) return;
    activeAiPresetRef.current = aiDpPreset;
    setCamera((prev) => ({
      ...prev,
      sensor_key: aiDpPreset.sensor_key,
      focal_length_mm: aiDpPreset.focal_length_mm,
      aperture_f: aiDpPreset.aperture_f,
      subject_distance_m: aiDpPreset.subject_distance_m,
      aspect: aiDpPreset.aspect,
    }));
    setLights((prev) => ({
      ...prev,
      preset: aiDpPreset.lighting_preset,
      kelvin: aiDpPreset.kelvin,
    }));
    setStatusMsg(aiDpPreset.rationale);
  }, [aiDpPreset]);

  useEffect(() => {
    if (!activeScene) return;
    if (lastSceneIdRef.current !== null && lastSceneIdRef.current !== activeScene.id) {
      activeAiPresetRef.current = null;
    }
    lastSceneIdRef.current = activeScene.id;

    let cancelled = false;
    api
      .getPlayground(versionId, activeScene.id)
      .then((res) => {
        if (cancelled) return;
        try {
          const parsedObjs = JSON.parse(res.objects_json);
          if (Array.isArray(parsedObjs) && parsedObjs.length) setObjects(parsedObjs);
          if (!activeAiPresetRef.current) {
            const parsedLights = JSON.parse(res.lights_json);
            if (parsedLights?.preset) setLights({ ...DEFAULT_LIGHTS, ...parsedLights });
            const parsedCam = JSON.parse(res.camera_json);
            if (parsedCam?.sensor_key) setCamera({ ...DEFAULT_CAMERA, ...parsedCam });
          }
        } catch {
          // Keep defaults if malformed
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [versionId, activeScene?.id]);

  useEffect(() => {
    if (!initialShotPreset) return;
    setCamera((prev) => ({
      ...prev,
      sensor_key: initialShotPreset.sensor_preset || prev.sensor_key,
      focal_length_mm: initialShotPreset.focal_length_mm || prev.focal_length_mm,
      aperture_f: initialShotPreset.aperture_f || prev.aperture_f,
      subject_distance_m: initialShotPreset.subject_distance_m || prev.subject_distance_m,
    }));
  }, [initialShotPreset]);

  const metrics = useMemo(
    () =>
      computeDofClient(
        camera.sensor_key,
        camera.focal_length_mm,
        camera.aperture_f,
        camera.subject_distance_m,
        camera.custom_width_mm,
        camera.custom_height_mm,
      ),
    [
      camera.sensor_key,
      camera.focal_length_mm,
      camera.aperture_f,
      camera.subject_distance_m,
      camera.custom_width_mm,
      camera.custom_height_mm,
    ],
  );

  const disabled = onSetLock || !isCurrentVersion || Boolean(activeScene?.is_locked);

  async function handleSaveLayout() {
    if (!activeScene || disabled) return;
    await api.savePlayground(versionId, activeScene.id, {
      objects_json: JSON.stringify(objects),
      lights_json: JSON.stringify(lights),
      camera_json: JSON.stringify(camera),
    });
    setStatusMsg("Saved 3D blocking & lens configuration.");
    setTimeout(() => setStatusMsg(""), 3000);
  }

  async function handleSaveAsShot() {
    if (!activeScene || disabled) return;
    const sensor = SENSOR_PRESETS[camera.sensor_key] ?? SENSOR_PRESETS.alexa35;
    await api.createShot({
      version_id: versionId,
      scene_id: activeScene.id,
      shot_number: `${activeScene.scene_number}-${Math.floor(Math.random() * 90 + 10)}`,
      shot_size: camera.focal_length_mm >= 75 ? "CU" : camera.focal_length_mm >= 45 ? "MS" : "WS",
      camera_body: sensor.camera_body,
      sensor_preset: sensor.key,
      focal_length_mm: camera.focal_length_mm,
      aperture_f: camera.aperture_f,
      subject_distance_m: camera.subject_distance_m,
      description: `${camera.focal_length_mm}mm @ f/${camera.aperture_f} (${lights.preset.replace("_", " ")})`,
      camera_state_json: JSON.stringify(camera),
    });
    await handleSaveLayout();
    await onRefresh();
    setStatusMsg("Saved optical preset as a new Shot Card.");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["bench", "OpticStage & Lab"],
              ["previs", "Pre-Vis Camera Stage (3D)"],
              ["markstage", "MarkStage & LensLab"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStageView(id)}
              className={`rounded-lg border px-3 py-1 text-xs font-semibold transition ${
                stageView === id
                  ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                  : "border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[var(--text-xs)]">
          <span className="font-semibold text-[var(--text-secondary)]">Active Scene:</span>
          <select
            value={activeScene?.id ?? ""}
            onChange={(e) => onSelectScene(Number(e.target.value))}
            className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1"
          >
            {scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {sc.scene_number}. {sc.heading} {sc.is_locked ? "(Locked)" : ""}
              </option>
            ))}
          </select>
          <input
            value={dpMood}
            onChange={(e) => setDpMood(e.target.value)}
            placeholder="AI DP mood (e.g. noir rain, golden hour)..."
            className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1"
          />
          <button
            type="button"
            onClick={async () => {
              const rec = await api.aiDpAdvisor(
                projectId,
                {
                  scene_heading: activeScene?.heading ?? "",
                  scene_body: activeScene?.body_text ?? "",
                  mood_prompt: dpMood,
                },
                geminiKey || undefined,
              );
              setCamera((prev) => ({
                ...prev,
                sensor_key: rec.sensor_key,
                focal_length_mm: rec.focal_length_mm,
                aperture_f: rec.aperture_f,
                subject_distance_m: rec.subject_distance_m,
                aspect: rec.aspect,
              }));
              setLights((prev) => ({ ...prev, preset: rec.lighting_preset, kelvin: rec.kelvin }));
              setStatusMsg(rec.rationale);
            }}
            className="pc-btn-primary inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI DP Suggest
          </button>
        </div>
        {statusMsg && <span className="text-[var(--text-xs)] font-medium text-emerald-300">{statusMsg}</span>}
      </div>

      {stageView === "markstage" ? (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-[var(--text-sm)] text-[var(--text-muted)]">
              Loading MarkStage &amp; LensLab...
            </div>
          }
        >
          <CameraMarkPrevisStudio />
        </Suspense>
      ) : stageView === "previs" ? (
        <Suspense
          fallback={
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-[var(--text-sm)] text-[var(--text-muted)]">
              Loading Pre-Vis Camera Stage...
            </div>
          }
        >
          <OpticStage3D
            sceneNumber={String(activeScene?.scene_number ?? "1")}
            sceneSlugline={activeScene?.heading ?? "EXT. LOCATION - DAY"}
          />
        </Suspense>
      ) : (
        <>
          <Suspense
            fallback={
              <div className="rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] p-10 text-center text-xs text-[#A1A1AA]">
                Loading Real 3D Optical &amp; Lighting Viewfinder...
              </div>
            }
          >
            <RealOpticLightingStage
              camera={camera}
              disabled={disabled}
              onChange={(patch) => setCamera((prev) => ({ ...prev, ...patch }))}
              onLightsChange={(patch) => setLights((prev) => ({ ...prev, ...patch }))}
              onSaveToShotCard={(summary) => {
                setStatusMsg(`Copied & synced: ${summary}`);
                void handleSaveAsShot();
              }}
            />
          </Suspense>

          <details className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            <summary className="cursor-pointer select-none px-4 py-2.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
              Show Classic Optical Bench &amp; Quick Presets
            </summary>
            <div className="border-t border-[var(--border-subtle)] p-2">
              <DofOpticalBench
                camera={camera}
                metrics={metrics}
                onChange={(patch) => setCamera((prev) => ({ ...prev, ...patch }))}
              />
            </div>
          </details>

          <Suspense
            fallback={
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-[var(--text-sm)] text-[var(--text-muted)]">
                Loading 3D Cinema Stage...
              </div>
            }
          >
            <Playground3D
              objects={objects}
              lights={lights}
              camera={camera}
              disabled={disabled}
              onObjectsChange={setObjects}
              onLightsChange={setLights}
              onCameraChange={(patch) => setCamera((prev) => ({ ...prev, ...patch }))}
              onSaveLayout={handleSaveLayout}
              onSaveAsShot={handleSaveAsShot}
            />
          </Suspense>
        </>
      )}
    </div>
  );
}
