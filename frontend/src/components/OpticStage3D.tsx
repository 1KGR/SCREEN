import React, { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import { Camera, Plus, Trash2 } from "lucide-react";

export type FocalLengthMm = 24 | 35 | 50 | 85;
export type AspectMask = "16:9" | "1.85:1" | "2.39:1";
export type ShotSize = "WS" | "MS" | "MCU" | "CU" | "OTS";

export interface CapturedShotCard {
  id: string;
  sceneNumber: string;
  shotNumber: string;
  shotSize: ShotSize;
  lensMm: FocalLengthMm;
  aspect: AspectMask;
  note: string;
  thumbnailDataUrl: string;
}

interface OpticStage3DProps {
  sceneNumber?: string;
  sceneSlugline?: string;
  onSaveShotList?: (shots: CapturedShotCard[]) => void;
}

// Super 35mm vertical sensor height ≈ 18.66mm -> exact vertical FOV in degrees
function focalLengthToFov(focalMm: FocalLengthMm): number {
  const sensorHeightMm = 18.66;
  return (2 * Math.atan(sensorHeightMm / (2 * focalMm)) * 180) / Math.PI;
}

const CameraRigSync: React.FC<{ focalMm: FocalLengthMm }> = ({ focalMm }) => {
  const { camera } = useThree();
  React.useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = focalLengthToFov(focalMm);
      camera.updateProjectionMatrix();
    }
  }, [camera, focalMm]);
  return null;
};

const ActorDummy: React.FC<{
  position: [number, number, number];
  color: string;
  label: string;
}> = ({ position, color }) => (
  <group position={position}>
    <mesh position={[0, 0.9, 0]} castShadow>
      <capsuleGeometry args={[0.24, 0.85, 8, 16]} />
      <meshStandardMaterial color={color} roughness={0.45} metalness={0.15} />
    </mesh>
    <mesh position={[0, 1.65, 0]} castShadow>
      <sphereGeometry args={[0.19, 20, 20]} />
      <meshStandardMaterial color="#E6E2D8" roughness={0.5} />
    </mesh>
    <mesh position={[0, 1.65, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
      <coneGeometry args={[0.05, 0.12, 8]} />
      <meshStandardMaterial color="#FDB833" />
    </mesh>
  </group>
);

export const OpticStage3D: React.FC<OpticStage3DProps> = ({
  sceneNumber = "1",
  sceneSlugline = "EXT. KOVIL COURTYARD - NIGHT",
  onSaveShotList,
}) => {
  const [focalMm, setFocalMm] = useState<FocalLengthMm>(35);
  const [aspect, setAspect] = useState<AspectMask>("2.39:1");
  const [showThirds, setShowThirds] = useState(true);
  const [keyLightIntensity, setKeyLightIntensity] = useState(2.4);
  const [keyLightAngle, setKeyLightAngle] = useState(35);

  const [actorAX, setActorAX] = useState(-0.9);
  const [actorAZ, setActorAZ] = useState(0);
  const [actorBX, setActorBX] = useState(0.9);
  const [actorBZ, setActorBZ] = useState(-0.6);

  const [shotSize, setShotSize] = useState<ShotSize>("MCU");
  const [shotNote, setShotNote] = useState("Push in slowly on dialogue beat.");
  const [shots, setShots] = useState<CapturedShotCard[]>([]);

  const canvasWrapRef = useRef<HTMLDivElement | null>(null);

  const keyLightPos = useMemo<[number, number, number]>(() => {
    const rad = (keyLightAngle * Math.PI) / 180;
    return [Math.sin(rad) * 5, 4.2, Math.cos(rad) * 5];
  }, [keyLightAngle]);

  const captureShotCard = () => {
    const canvasEl = canvasWrapRef.current?.querySelector("canvas");
    const thumbnailDataUrl = canvasEl ? canvasEl.toDataURL("image/png") : "";
    const nextShot: CapturedShotCard = {
      id: `shot-${Date.now()}`,
      sceneNumber,
      shotNumber: `${sceneNumber}${String.fromCharCode(65 + (shots.length % 26))}`,
      shotSize,
      lensMm: focalMm,
      aspect,
      note: shotNote.trim() || "Standard coverage",
      thumbnailDataUrl,
    };
    const updated = [...shots, nextShot];
    setShots(updated);
    onSaveShotList?.(updated);
  };

  const removeShot = (id: string) => {
    const updated = shots.filter((s) => s.id !== id);
    setShots(updated);
    onSaveShotList?.(updated);
  };

  const letterboxBarHeight =
    aspect === "2.39:1" ? "14%" : aspect === "1.85:1" ? "4%" : "0%";

  return (
    <div className="space-y-5 rounded-2xl border border-[#2C2C2E] bg-[#0A0A0A] p-5 text-[#F5F5F7]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-4">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4D4D8]">
            OpticStage 3D · SC {sceneNumber}
          </p>
          <h2 className="text-base font-semibold text-[#F5F5F7]">{sceneSlugline}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border border-[#2C2C2E] bg-[#161618] p-0.5 text-xs">
            {([24, 35, 50, 85] as FocalLengthMm[]).map((mm) => (
              <button
                key={mm}
                type="button"
                onClick={() => setFocalMm(mm)}
                className={`rounded px-2.5 py-1 font-mono ${
                  focalMm === mm ? "bg-[#FDB833] font-semibold text-[#0A0A0A]" : "text-[#A1A1AA]"
                }`}
              >
                {mm}mm
              </button>
            ))}
          </div>

          <div className="flex rounded-md border border-[#2C2C2E] bg-[#161618] p-0.5 text-xs">
            {(["16:9", "1.85:1", "2.39:1"] as AspectMask[]).map((ar) => (
              <button
                key={ar}
                type="button"
                onClick={() => setAspect(ar)}
                className={`rounded px-2 py-1 font-mono ${
                  aspect === ar ? "bg-[#FDB833]/20 text-[#FDB833]" : "text-[#A1A1AA]"
                }`}
              >
                {ar}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowThirds((v) => !v)}
            className={`rounded-md border px-2.5 py-1.5 text-xs ${
              showThirds
                ? "border-[#E5A93B]/60 text-[#E5A93B]"
                : "border-[#1E2530] text-[#8E98A8]"
            }`}
          >
            3×3 Grid
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: 3D Optical Viewport */}
        <div className="space-y-3 lg:col-span-8">
          <div
            ref={canvasWrapRef}
            className="viewfinder-frame relative h-[420px] w-full overflow-hidden rounded-xl border border-[#1E2530] bg-[#080B0F]"
          >
            <Canvas
              shadows
              dpr={[1, 1.5]}
              camera={{ position: [0, 1.65, 5.2], fov: focalLengthToFov(focalMm) }}
              gl={{ preserveDrawingBuffer: true, antialias: true }}
            >
              <color attach="background" args={["#080B0F"]} />
              <CameraRigSync focalMm={focalMm} />
              <ambientLight intensity={0.28} />
              <directionalLight
                position={keyLightPos}
                intensity={keyLightIntensity}
                color="#FFE8C2"
                castShadow
              />
              <directionalLight position={[-4, 2.5, -3]} intensity={1.1} color="#D4D4D8" />

              <Grid
                args={[16, 16]}
                cellSize={1}
                cellColor="#1F1F23"
                sectionColor="#2C2C2E"
                fadeDistance={16}
              />

              <ActorDummy position={[actorAX, 0, actorAZ]} color="#FDB833" label="A" />
              <ActorDummy position={[actorBX, 0, actorBZ]} color="#D4D4D8" label="B" />

              <OrbitControls target={[0, 1.2, 0]} maxPolarAngle={Math.PI / 2 - 0.04} />
            </Canvas>

            {letterboxBarHeight !== "0%" && (
              <>
                <div
                  style={{ height: letterboxBarHeight }}
                  className="pointer-events-none absolute inset-x-0 top-0 bg-black/90 transition-all"
                />
                <div
                  style={{ height: letterboxBarHeight }}
                  className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/90 transition-all"
                />
              </>
            )}

            {showThirds && (
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/10" />
                ))}
              </div>
            )}

            <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded bg-black/70 px-2.5 py-1 font-mono text-[11px] text-[#FDB833]">
              {focalMm}mm · {aspect} · Drag to Orbit / Scroll to Dolly
            </div>
          </div>

          {/* Capture Shot Card Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2C2C2E] bg-[#161618] p-3">
            <select
              value={shotSize}
              onChange={(e) => setShotSize(e.target.value as ShotSize)}
              className="rounded-md border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5 font-mono text-xs text-[#FDB833]"
            >
              {(["WS", "MS", "MCU", "CU", "OTS"] as ShotSize[]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <input
              value={shotNote}
              onChange={(e) => setShotNote(e.target.value)}
              placeholder="Camera movement / blocking note..."
              className="min-w-[200px] flex-1 rounded-md border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-1.5 text-xs outline-none focus:border-[#FDB833]"
            />
            <button
              type="button"
              onClick={captureShotCard}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-4 py-1.5 text-xs font-semibold text-[#0A0A0A] hover:brightness-110"
            >
              <Camera className="h-3.5 w-3.5" />
              Capture Shot Card
            </button>
          </div>
        </div>

        {/* Right: Blocking Sliders & Captured Shot List */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="space-y-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4 text-xs">
            <div className="font-semibold uppercase tracking-wider text-[#E5A93B]">
              Actor &amp; Lighting Blocking
            </div>

            <div className="space-y-2">
              <label className="flex justify-between text-[#8E98A8]">
                <span>Actor A (Gold) X / Z</span>
                <span className="font-mono">
                  {actorAX.toFixed(1)}, {actorAZ.toFixed(1)}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.1}
                  value={actorAX}
                  onChange={(e) => setActorAX(Number(e.target.value))}
                />
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.1}
                  value={actorAZ}
                  onChange={(e) => setActorAZ(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex justify-between text-[#8E98A8]">
                <span>Actor B (Teal) X / Z</span>
                <span className="font-mono">
                  {actorBX.toFixed(1)}, {actorBZ.toFixed(1)}
                </span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.1}
                  value={actorBX}
                  onChange={(e) => setActorBX(Number(e.target.value))}
                />
                <input
                  type="range"
                  min={-3.5}
                  max={3.5}
                  step={0.1}
                  value={actorBZ}
                  onChange={(e) => setActorBZ(Number(e.target.value))}
                />
              </div>
            </div>

            <div className="space-y-1 border-t border-[#1E2530] pt-2">
              <label className="flex justify-between text-[#8E98A8]">
                <span>Key Light Angle ({keyLightAngle}°)</span>
                <span>Intensity {keyLightIntensity.toFixed(1)}</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={keyLightAngle}
                  onChange={(e) => setKeyLightAngle(Number(e.target.value))}
                />
                <input
                  type="range"
                  min={0.4}
                  max={5}
                  step={0.1}
                  value={keyLightIntensity}
                  onChange={(e) => setKeyLightIntensity(Number(e.target.value))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#F2EFE9]">
                Scene Shot Cards ({shots.length})
              </span>
              <Plus className="h-3.5 w-3.5 text-[#8E98A8]" />
            </div>

            {shots.length === 0 ? (
              <p className="text-xs text-[#667085]">
                Frame your shot in 3D and click Capture Shot Card to build your DoP shot list.
              </p>
            ) : (
              <div className="max-h-[260px] space-y-2 overflow-y-auto">
                {shots.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center gap-2.5 rounded-lg border border-[#1E2530] bg-[#06080B] p-2"
                  >
                    {s.thumbnailDataUrl && (
                      <img
                        src={s.thumbnailDataUrl}
                        alt={s.shotNumber}
                        className="h-12 w-20 rounded border border-[#1E2530] object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <div className="font-mono font-semibold text-[#E5A93B]">
                        {s.shotNumber} · {s.shotSize} · {s.lensMm}mm
                      </div>
                      <p className="truncate text-[11px] text-[#8E98A8]">{s.note}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeShot(s.id)}
                      className="text-[#667085] hover:text-[#E05A4F]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default OpticStage3D;
