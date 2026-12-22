import { useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, OrbitControls, TransformControls } from "@react-three/drei";
import { useTranslation } from "react-i18next";
import { Camera, Columns2, Eye, Play, Plus, Save, Square, Sun } from "lucide-react";
import * as THREE from "three";
import { computeDofClient, SENSOR_PRESETS } from "../lib/optics";
import type { CameraConfig, LightingConfig, StageObject } from "../lib/types";

interface Props {
  objects: StageObject[];
  lights: LightingConfig;
  camera: CameraConfig;
  disabled: boolean;
  onObjectsChange: (next: StageObject[]) => void;
  onLightsChange: (next: LightingConfig) => void;
  onCameraChange: (patch: Partial<CameraConfig>) => void;
  onSaveLayout: () => Promise<void>;
  onSaveAsShot: () => Promise<void>;
}

const LIGHTING_PRESETS: Record<LightingConfig["preset"], Omit<LightingConfig, "preset">> = {
  three_point: { keyIntensity: 2.2, fillIntensity: 0.9, rimIntensity: 1.5, kelvin: 5200 },
  golden_hour: { keyIntensity: 2.8, fillIntensity: 0.7, rimIntensity: 2.1, kelvin: 3200 },
  noir: { keyIntensity: 3.1, fillIntensity: 0.2, rimIntensity: 2.4, kelvin: 4500 },
  neon: { keyIntensity: 1.8, fillIntensity: 1.2, rimIntensity: 2.6, kelvin: 6500 },
};

function kelvinToHex(kelvin: number): string {
  if (kelvin <= 3400) return "#ffb36b";
  if (kelvin <= 4600) return "#ffdcb8";
  if (kelvin <= 5600) return "#fff6eb";
  return "#b7d8ff";
}

function ViewfinderSync({
  active,
  cameraConfig,
  overrideFocalMm,
}: {
  active: boolean;
  cameraConfig: CameraConfig;
  overrideFocalMm?: number;
}) {
  const { camera, invalidate } = useThree();
  const sensor = SENSOR_PRESETS[cameraConfig.sensor_key] ?? SENSOR_PRESETS.alexa35;
  const sensorHeightMm =
    cameraConfig.sensor_key === "custom"
      ? Math.max(2, Math.min(100, cameraConfig.custom_height_mm ?? 16))
      : sensor.height_mm;
  const focal = overrideFocalMm ?? cameraConfig.focal_length_mm;

  useEffect(() => {
    if (!active) return;
    const persp = camera as THREE.PerspectiveCamera;
    const fovV = 2 * (Math.atan(sensorHeightMm / (2 * focal)) * (180 / Math.PI));
    persp.fov = Math.max(8, Math.min(110, fovV));
    persp.position.set(cameraConfig.position[0], cameraConfig.height_m, cameraConfig.position[2]);

    const pitchRad = (cameraConfig.pitch_deg * Math.PI) / 180;
    const lookZ = cameraConfig.position[2] - cameraConfig.subject_distance_m;
    const lookY = cameraConfig.height_m + Math.tan(pitchRad) * cameraConfig.subject_distance_m;
    persp.lookAt(cameraConfig.target[0], lookY, lookZ);
    persp.updateProjectionMatrix();
    invalidate();
  }, [active, camera, cameraConfig, focal, sensorHeightMm, invalidate]);

  return null;
}

function StageScene({
  objects,
  lights,
  cameraConfig,
  viewfinder,
  selectedId,
  onSelectId,
  onMoveObject,
  overrideFocalMm,
}: {
  objects: StageObject[];
  lights: LightingConfig;
  cameraConfig: CameraConfig;
  viewfinder: boolean;
  selectedId: string | null;
  onSelectId: (id: string | null) => void;
  onMoveObject: (id: string, pos: [number, number, number]) => void;
  overrideFocalMm?: number;
}) {
  const { invalidate } = useThree();
  const keyColor = kelvinToHex(lights.kelvin);
  const rimColor = lights.preset === "neon" ? "#FDB833" : "#D4D4D8";
  const objRefs = useRef<Record<string, THREE.Group | null>>({});

  return (
    <>
      <color attach="background" args={[lights.preset === "noir" ? "#050506" : "#0A0A0A"]} />
      <ambientLight intensity={lights.fillIntensity * 0.45} />
      <directionalLight
        position={[4, 6, 3]}
        intensity={lights.keyIntensity}
        color={keyColor}
        castShadow
      />
      <directionalLight position={[-4, 3, -3]} intensity={lights.rimIntensity} color={rimColor} />

      <Grid args={[18, 18]} cellSize={1} sectionSize={3} fadeDistance={22} cellColor="#1F1F23" sectionColor="#2C2C2E" />

      <ViewfinderSync active={viewfinder} cameraConfig={cameraConfig} overrideFocalMm={overrideFocalMm} />

      {!viewfinder && <OrbitControls makeDefault enableDamping={false} onChange={() => invalidate()} />}

      {/* Virtual Camera Marker & Live 3D DoF Sharp Zone on Floor (visible in Director Orbit mode) */}
      {!viewfinder && (() => {
        const stageDof = computeDofClient(
          cameraConfig.sensor_key,
          overrideFocalMm ?? cameraConfig.focal_length_mm,
          cameraConfig.aperture_f,
          cameraConfig.subject_distance_m,
          cameraConfig.custom_width_mm,
          cameraConfig.custom_height_mm,
        );
        const camZ = cameraConfig.position[2];
        const nearZ = camZ - stageDof.near_limit_m;
        const farZ = camZ - (stageDof.far_limit_m ?? 18);
        const bandDepth = Math.max(0.15, nearZ - farZ);
        const bandCenterZ = (nearZ + farZ) / 2;
        const focusPlaneZ = camZ - cameraConfig.subject_distance_m;
        return (
          <>
            <group position={[cameraConfig.position[0], cameraConfig.height_m, camZ]}>
              <mesh>
                <boxGeometry args={[0.35, 0.24, 0.45]} />
                <meshStandardMaterial color="#FDB833" />
              </mesh>
              <mesh position={[0, 0, -0.3]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.09, 0.11, 0.22, 16]} />
                <meshStandardMaterial color="#D4D4D8" />
              </mesh>
            </group>
            <mesh position={[cameraConfig.position[0], 0.02, bandCenterZ]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[6, bandDepth]} />
              <meshBasicMaterial color="#FDB833" transparent opacity={0.16} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[cameraConfig.position[0], 0.03, focusPlaneZ]} rotation={[-Math.PI / 2, 0, 0]}>
              <planeGeometry args={[6.2, 0.08]} />
              <meshBasicMaterial color="#FDB833" side={THREE.DoubleSide} />
            </mesh>
          </>
        );
      })()}

      {objects.map((obj) => {
        const isSelected = obj.id === selectedId && !viewfinder;
        return (
          <group key={obj.id}>
            <group
              ref={(el) => {
                objRefs.current[obj.id] = el;
              }}
              position={obj.position}
              rotation={obj.rotation}
              onClick={(e) => {
                e.stopPropagation();
                onSelectId(obj.id);
              }}
            >
              {obj.kind === "actor" ? (
                <group>
                  <mesh position={[0, 0.75, 0]}>
                    <capsuleGeometry args={[0.24, 0.9, 8, 16]} />
                    <meshStandardMaterial color={obj.color} />
                  </mesh>
                  <mesh position={[0, 1.58, 0]}>
                    <sphereGeometry args={[0.17, 16, 16]} />
                    <meshStandardMaterial color={obj.color} />
                  </mesh>
                </group>
              ) : (
                <mesh position={[0, 0.4, 0]}>
                  <boxGeometry args={[1.2, 0.8, 0.75]} />
                  <meshStandardMaterial color={obj.color} />
                </mesh>
              )}
            </group>
            {isSelected && objRefs.current[obj.id] && (
              <TransformControls
                object={objRefs.current[obj.id]!}
                mode="translate"
                onMouseUp={() => {
                  const g = objRefs.current[obj.id];
                  if (g) {
                    onMoveObject(obj.id, [
                      Number(g.position.x.toFixed(2)),
                      Number(Math.max(0, g.position.y).toFixed(2)),
                      Number(g.position.z.toFixed(2)),
                    ]);
                    invalidate();
                  }
                }}
              />
            )}
          </group>
        );
      })}
    </>
  );
}

export default function Playground3D({
  objects,
  lights,
  camera,
  disabled,
  onObjectsChange,
  onLightsChange,
  onCameraChange,
  onSaveLayout,
  onSaveAsShot,
}: Props) {
  const { t } = useTranslation();
  const [viewfinder, setViewfinder] = useState(true);
  const [compareSplit, setCompareSplit] = useState(false);
  const [sceneDemo, setSceneDemo] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Scene Demo: animated smooth dolly push-in & arc pan across blocked scene
  useEffect(() => {
    if (!sceneDemo) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = ((now - start) / 4000) % 1;
      const angle = t * Math.PI * 2;
      const x = Number((Math.sin(angle) * 1.4).toFixed(2));
      const z = Number((3.8 - Math.cos(angle) * 0.9).toFixed(2));
      onCameraChange({ position: [x, camera.height_m, z] });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sceneDemo, camera.height_m]);

  function addObject(kind: "actor" | "table") {
    if (disabled) return;
    const idx = objects.length + 1;
    onObjectsChange([
      ...objects,
      {
        id: `${kind}-${Date.now()}`,
        kind,
        label: kind === "actor" ? `Actor ${idx}` : `Prop ${idx}`,
        position: [idx % 3 - 1, 0, -1],
        rotation: [0, 0, 0],
        color: kind === "actor" ? "#34d399" : "#94a3b8",
      },
    ]);
  }

  function applyLightingPreset(preset: LightingConfig["preset"]) {
    onLightsChange({ preset, ...LIGHTING_PRESETS[preset] });
  }

  const aspectMaskHeight = camera.aspect === "2.39:1" ? "14%" : camera.aspect === "1.85:1" ? "6%" : "0%";

  return (
    <div className="space-y-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewfinder((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[var(--text-xs)] font-semibold ${
              viewfinder ? "pc-btn-primary" : "border border-[var(--border-strong)]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {viewfinder ? t("optics.viewfinderToggle") : t("optics.orbitToggle")}
          </button>
          <button
            type="button"
            onClick={() => setCompareSplit((c) => !c)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[var(--text-xs)] font-semibold ${
              compareSplit ? "pc-btn-primary" : "border border-[var(--border-strong)]"
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {t("optics.compareToggle")}
          </button>
          <button
            type="button"
            onClick={() => {
              setViewfinder(true);
              setSceneDemo((d) => !d);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[var(--text-xs)] font-semibold ${
              sceneDemo ? "pc-btn-danger" : "border border-[var(--border-strong)]"
            }`}
          >
            {sceneDemo ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3.5 w-3.5 text-emerald-400" />}
            {sceneDemo ? t("optics.stopDemo") : t("optics.sceneDemo")}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => addObject("actor")}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-[var(--text-xs)] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("optics.addActor")}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => addObject("table")}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-[var(--text-xs)] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("optics.addProp")}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled || saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSaveLayout();
              } finally {
                setSaving(false);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-[var(--text-xs)] font-semibold disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" />
            {t("optics.saveLayout")}
          </button>
          <button
            type="button"
            disabled={disabled || saving}
            onClick={async () => {
              setSaving(true);
              try {
                await onSaveAsShot();
              } finally {
                setSaving(false);
              }
            }}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[var(--text-xs)] disabled:opacity-40"
          >
            <Camera className="h-3.5 w-3.5" />
            {t("optics.saveAsShot")}
          </button>
        </div>
      </div>

      {/* 3D Canvas (Single or 35mm vs 85mm Split Comparison) */}
      <div className={`grid gap-3 ${compareSplit ? "md:grid-cols-2" : "grid-cols-1"}`}>
        {(compareSplit ? [35, 85] : [camera.focal_length_mm]).map((focalVal, idx) => {
          const focalDof = computeDofClient(
            camera.sensor_key,
            focalVal,
            camera.aperture_f,
            camera.subject_distance_m,
            camera.custom_width_mm,
            camera.custom_height_mm,
          );
          return (
            <div
              key={`${idx}-${focalVal}`}
              className="relative h-80 overflow-hidden rounded-xl border border-[var(--border-strong)] bg-black"
            >
              <Canvas
                frameloop="demand"
                dpr={[1, 1.5]}
                camera={{ position: [4, 3.2, 6], fov: 45 }}
                aria-label={t("optics.stageAria")}
                onPointerMissed={() => setSelectedId(null)}
              >
                <StageScene
                  objects={objects}
                  lights={lights}
                  cameraConfig={camera}
                  viewfinder={compareSplit ? true : viewfinder}
                  selectedId={selectedId}
                  onSelectId={setSelectedId}
                  overrideFocalMm={focalVal}
                  onMoveObject={(id, pos) =>
                    onObjectsChange(objects.map((o) => (o.id === id ? { ...o, position: pos } : o)))
                  }
                />
              </Canvas>

              {/* Cinema Aspect Frame Lines & OpticLab-Matched Viewfinder HUD */}
              {(viewfinder || compareSplit) && (
                <>
                  {aspectMaskHeight !== "0%" && (
                    <>
                      <div className="pointer-events-none absolute inset-x-0 top-0 bg-black/85" style={{ height: aspectMaskHeight }} />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/85" style={{ height: aspectMaskHeight }} />
                    </>
                  )}
                  <div
                    className="pointer-events-none absolute inset-x-0 grid grid-cols-3 grid-rows-3 border-y border-[#FDB833]/35"
                    style={{ top: aspectMaskHeight, bottom: aspectMaskHeight }}
                  >
                    {Array.from({ length: 9 }).map((_, gridIdx) => (
                      <div key={gridIdx} className="border border-white/10" />
                    ))}
                  </div>
                </>
              )}

              <div className="pointer-events-none absolute left-3 top-2 rounded border border-[#2C2C2E] bg-[#0A0A0A]/80 px-2.5 py-1 font-mono text-[10px] font-medium text-[#F5F5F7]">
                <span className="text-[#FDB833]">{focalVal}mm</span> · f/{camera.aperture_f} · {camera.aspect} · FOV {focalDof.fov_horizontal_deg}° · Sharp {focalDof.near_limit_m}m–{focalDof.far_limit_m ?? "∞"}m
              </div>
            </div>
          );
        })}
      </div>

      {/* Camera Height / Pitch / Aspect & 3D Lighting Lab */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[var(--text-xs)]">
          <div className="flex items-center justify-between font-semibold">
            <span>{t("optics.cameraHeight")}</span>
            <span>{camera.height_m.toFixed(2)}m</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={3.5}
            step={0.05}
            value={camera.height_m}
            onChange={(e) => onCameraChange({ height_m: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />

          <div className="flex items-center justify-between font-semibold">
            <span>{t("optics.cameraPitch")}</span>
            <span>{camera.pitch_deg}°</span>
          </div>
          <input
            type="range"
            min={-25}
            max={25}
            step={1}
            value={camera.pitch_deg}
            onChange={(e) => onCameraChange({ pitch_deg: Number(e.target.value) })}
            className="w-full accent-amber-500"
          />

          <div className="flex items-center justify-between pt-1">
            <span className="font-semibold">{t("optics.aspectRatio")}</span>
            <div className="flex gap-1.5">
              {(["2.39:1", "1.85:1", "16:9"] as const).map((ar) => (
                <button
                  key={ar}
                  type="button"
                  onClick={() => onCameraChange({ aspect: ar })}
                  className={`rounded px-2 py-0.5 ${
                    camera.aspect === ar ? "pc-btn-primary" : "border border-[var(--border-strong)]"
                  }`}
                >
                  {ar}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[var(--text-xs)]">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Sun className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              {t("optics.lightingPreset")}
            </span>
            <div className="flex flex-wrap gap-1">
              {(["three_point", "golden_hour", "noir", "neon"] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => applyLightingPreset(preset)}
                  className={`rounded px-2 py-0.5 capitalize ${
                    lights.preset === preset ? "pc-btn-primary" : "border border-[var(--border-strong)]"
                  }`}
                >
                  {preset.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label>
              <span className="flex justify-between">
                <span>{t("optics.keyIntensity")}</span>
                <span>{lights.keyIntensity.toFixed(1)}</span>
              </span>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={lights.keyIntensity}
                onChange={(e) => onLightsChange({ ...lights, keyIntensity: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </label>
            <label>
              <span className="flex justify-between">
                <span>{t("optics.kelvin")}</span>
                <span>{lights.kelvin}K</span>
              </span>
              <input
                type="range"
                min={2700}
                max={6500}
                step={100}
                value={lights.kelvin}
                onChange={(e) => onLightsChange({ ...lights, kelvin: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
