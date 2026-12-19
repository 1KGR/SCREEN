import React, { useMemo, useRef, useState } from "react";
import {
  checkCameraContinuity,
  computeOpticalMetrics,
  type FloorActor,
  type FloorCamera,
} from "../studio/cameraMarkOpticsEngine";

const SENSORS = [
  { label: "Full Frame (36mm)", widthMm: 36 },
  { label: "Super 35 / Alexa 35 (24.9mm)", widthMm: 24.89 },
  { label: "APS-C (23.5mm)", widthMm: 23.5 },
  { label: "Micro Four Thirds (17.3mm)", widthMm: 17.3 },
];

export const CameraMarkPrevisStudio: React.FC = () => {
  const [actors, setActors] = useState<FloorActor[]>([
    { id: "a1", name: "DHARUN", x: -1.4, y: -0.4, color: "#E5A93B" },
    { id: "a2", name: "NIKITHA", x: 1.4, y: -0.4, color: "#38B2AC" },
  ]);

  const [cameras, setCameras] = useState<FloorCamera[]>([
    {
      id: "cam-a",
      label: "CAM A",
      x: -0.8,
      y: 2.6,
      targetX: 0,
      targetY: -0.4,
      focalMm: 35,
      tStop: 2.0,
      iso: 800,
      shutterDenom: 48,
      ndStops: 0,
      sensorWidthMm: 24.89,
      profile: "Rec.709",
    },
    {
      id: "cam-b",
      label: "CAM B",
      x: 1.9,
      y: 2.1,
      targetX: -1.4,
      targetY: -0.4,
      focalMm: 85,
      tStop: 1.4,
      iso: 800,
      shutterDenom: 48,
      ndStops: 0,
      sensorWidthMm: 24.89,
      profile: "Rec.709",
    },
  ]);

  const [activeCamId, setActiveCamId] = useState("cam-a");
  const [dragging, setDragging] = useState<{ kind: "actor" | "cam"; id: string } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const activeCam = cameras.find((c) => c.id === activeCamId) ?? cameras[0];
  const metrics = useMemo(() => computeOpticalMetrics(activeCam), [activeCam]);
  const continuity = useMemo(
    () => checkCameraContinuity(actors, cameras[0], cameras[1]),
    [actors, cameras]
  );

  const toSvgX = (m: number) => 250 + m * 46;
  const toSvgY = (m: number) => 175 + m * 46;
  const fromSvg = (clientX: number, clientY: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    const sx = ((clientX - r.left) / r.width) * 500;
    const sy = ((clientY - r.top) / r.height) * 350;
    return {
      x: Number(Math.max(-4.8, Math.min(4.8, (sx - 250) / 46)).toFixed(2)),
      y: Number(Math.max(-3.2, Math.min(3.2, (sy - 175) / 46)).toFixed(2)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragging) return;
    const pos = fromSvg(e.clientX, e.clientY);
    if (dragging.kind === "actor") {
      setActors((prev) => prev.map((a) => (a.id === dragging.id ? { ...a, ...pos } : a)));
    } else {
      setCameras((prev) => prev.map((c) => (c.id === dragging.id ? { ...c, ...pos } : c)));
    }
  };

  const patchActiveCam = (patch: Partial<FloorCamera>) => {
    setCameras((prev) => prev.map((c) => (c.id === activeCam.id ? { ...c, ...patch } : c)));
  };

  const conePoints = useMemo(() => {
    const cx = toSvgX(activeCam.x);
    const cy = toSvgY(activeCam.y);
    const baseAngle = Math.atan2(activeCam.targetY - activeCam.y, activeCam.targetX - activeCam.x);
    const halfFovRad = ((metrics.horizontalFovDeg / 2) * Math.PI) / 180;
    const len = 210;
    const x1 = cx + Math.cos(baseAngle - halfFovRad) * len;
    const y1 = cy + Math.sin(baseAngle - halfFovRad) * len;
    const x2 = cx + Math.cos(baseAngle + halfFovRad) * len;
    const y2 = cy + Math.sin(baseAngle + halfFovRad) * len;
    return `${cx},${cy} ${x1},${y1} ${x2},${y2}`;
  }, [activeCam, metrics.horizontalFovDeg]);

  const brightness = Math.max(0.35, Math.min(1.85, 1 + metrics.exposureEvDelta * 0.14));
  const contrast = activeCam.profile === "Log (Flat)" ? 0.72 : 1.08;
  const saturate = activeCam.profile === "Log (Flat)" ? 0.65 : 1.05;

  return (
    <div className="space-y-4 rounded-2xl border border-[#1E2530] bg-[#06080B] p-5 text-[#F2EFE9]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2530] pb-3">
        <div className="flex items-center gap-2">
          {cameras.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setActiveCamId(c.id)}
              className={`rounded-md border px-3 py-1.5 font-mono text-xs ${
                c.id === activeCam.id
                  ? "border-[#E5A93B] bg-[#E5A93B]/15 text-[#E5A93B]"
                  : "border-[#1E2530] bg-[#0C0F14] text-[#8E98A8]"
              }`}
            >
              {c.label} · {c.focalMm}mm T{c.tStop}
            </button>
          ))}
        </div>

        <div
          className={`rounded-md border px-3 py-1.5 text-xs font-medium ${
            continuity.passed180Rule && continuity.passed30Rule
              ? "border-[#38B2AC]/40 bg-[#38B2AC]/10 text-[#38B2AC]"
              : "border-[#E05A4F]/50 bg-[#E05A4F]/15 text-[#E05A4F]"
          }`}
        >
          {continuity.message}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="space-y-2 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-3 lg:col-span-6">
          <div className="flex items-center justify-between font-mono text-[11px] text-[#8E98A8]">
            <span>TOP-DOWN FLOORPLAN (DRAG ACTORS &amp; CAMERAS)</span>
            <span>
              FOV {metrics.horizontalFovDeg}° · DIST {metrics.subjectDistanceM}m
            </span>
          </div>

          <svg
            ref={svgRef}
            viewBox="0 0 500 350"
            onPointerMove={handlePointerMove}
            onPointerUp={() => setDragging(null)}
            onPointerLeave={() => setDragging(null)}
            className="w-full touch-none select-none rounded-lg border border-[#1E2530] bg-[#070A0E]"
          >
            <defs>
              <pattern id="floorGrid" width="46" height="46" patternUnits="userSpaceOnUse">
                <path d="M 46 0 L 0 0 0 46" fill="none" stroke="#161C24" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="500" height="350" fill="url(#floorGrid)" />

            {actors.length >= 2 && (
              <line
                x1={toSvgX(actors[0].x) - 180}
                y1={toSvgY(actors[0].y)}
                x2={toSvgX(actors[1].x) + 180}
                y2={toSvgY(actors[1].y)}
                stroke="#E05A4F"
                strokeWidth="1.5"
                strokeDasharray="6 5"
                opacity="0.7"
              />
            )}

            <polygon points={conePoints} fill="rgba(229,169,59,0.14)" stroke="#E5A93B" strokeWidth="1" />

            {actors.map((a) => (
              <g
                key={a.id}
                transform={`translate(${toSvgX(a.x)}, ${toSvgY(a.y)})`}
                onPointerDown={() => setDragging({ kind: "actor", id: a.id })}
                className="cursor-grab"
              >
                <circle r="13" fill={a.color} fillOpacity="0.22" stroke={a.color} strokeWidth="2" />
                <text y="-18" textAnchor="middle" fill={a.color} fontSize="10" fontFamily="monospace">
                  {a.name}
                </text>
              </g>
            ))}

            {cameras.map((c) => {
              const isSel = c.id === activeCam.id;
              return (
                <g
                  key={c.id}
                  transform={`translate(${toSvgX(c.x)}, ${toSvgY(c.y)})`}
                  onPointerDown={() => {
                    setActiveCamId(c.id);
                    setDragging({ kind: "cam", id: c.id });
                  }}
                  className="cursor-grab"
                >
                  <rect
                    x="-14"
                    y="-10"
                    width="28"
                    height="20"
                    rx="4"
                    fill={isSel ? "#E5A93B" : "#1E2530"}
                    stroke="#F2EFE9"
                    strokeWidth={isSel ? 1.5 : 0.8}
                  />
                  <text y="24" textAnchor="middle" fill="#F2EFE9" fontSize="10" fontFamily="monospace">
                    {c.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        <section className="space-y-2 rounded-xl border border-[#1E2530] bg-[#0C0F14] p-3 lg:col-span-6">
          <div className="flex items-center justify-between font-mono text-[11px] text-[#8E98A8]">
            <span>LIVE MONITOR · {activeCam.profile}</span>
            <span className="text-[#E5A93B]">
              1/{activeCam.shutterDenom} · T{activeCam.tStop} · ISO {activeCam.iso} ·{" "}
              {metrics.exposureEvDelta >= 0 ? `+${metrics.exposureEvDelta}` : metrics.exposureEvDelta} EV
            </span>
          </div>

          <div
            style={{ filter: `brightness(${brightness}) contrast(${contrast}) saturate(${saturate})` }}
            className="relative h-[250px] w-full overflow-hidden rounded-lg border border-[#1E2530] bg-gradient-to-b from-[#0C1220] via-[#131926] to-[#080B0F]"
          >
            <div
              style={{ filter: `blur(${metrics.bgBlurPx}px)` }}
              className="absolute inset-0 transition-all duration-150"
            >
              {[14, 28, 44, 62, 78, 90].map((left, idx) => (
                <span
                  key={idx}
                  style={{ left: `${left}%`, top: `${24 + (idx % 3) * 14}%` }}
                  className="absolute h-5 w-5 rounded-full bg-[#E5A93B]/80 shadow-[0_0_20px_#E5A93B]"
                />
              ))}
              <div className="absolute inset-x-0 bottom-0 h-20 bg-[#0A0E14]" />
            </div>

            <div
              style={{
                transform: `translate(-50%, 0) scale(${Math.max(
                  0.65,
                  Math.min(1.65, activeCam.focalMm / (metrics.subjectDistanceM * 16))
                )})`,
              }}
              className="absolute bottom-4 left-1/2 flex flex-col items-center transition-transform duration-150"
            >
              <div className="h-12 w-12 rounded-full border border-[#E5A93B]/60 bg-[#1E2530]" />
              <div className="mt-1 h-24 w-24 rounded-t-3xl border-t border-[#E5A93B]/40 bg-[#141A23]" />
            </div>

            <div className="absolute bottom-2 left-3 right-3 flex justify-between rounded bg-black/60 px-2.5 py-1 font-mono text-[10px] text-[#CBD5E1]">
              <span>Near: {metrics.nearLimitM}m</span>
              <span>DoF: {metrics.totalDofM === Infinity ? "∞" : `${metrics.totalDofM}m`}</span>
              <span>Far: {metrics.farLimitM === Infinity ? "∞" : `${metrics.farLimitM}m`}</span>
              <span>Bokeh: {metrics.bgBlurPx}px</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4">
            <select
              value={activeCam.sensorWidthMm}
              onChange={(e) => patchActiveCam({ sensorWidthMm: Number(e.target.value) })}
              className="col-span-2 rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 text-[11px]"
            >
              {SENSORS.map((s) => (
                <option key={s.label} value={s.widthMm}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              value={activeCam.focalMm}
              onChange={(e) => patchActiveCam({ focalMm: Number(e.target.value) })}
              className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 font-mono text-[11px]"
            >
              {[18, 24, 35, 50, 85, 100, 135].map((mm) => (
                <option key={mm} value={mm}>
                  {mm}mm
                </option>
              ))}
            </select>

            <select
              value={activeCam.tStop}
              onChange={(e) => patchActiveCam({ tStop: Number(e.target.value) })}
              className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 font-mono text-[11px]"
            >
              {[1.4, 2, 2.8, 4, 5.6, 8, 11, 16].map((t) => (
                <option key={t} value={t}>
                  T{t}
                </option>
              ))}
            </select>

            <select
              value={activeCam.iso}
              onChange={(e) => patchActiveCam({ iso: Number(e.target.value) })}
              className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 font-mono text-[11px]"
            >
              {[100, 200, 400, 800, 1600, 3200].map((iso) => (
                <option key={iso} value={iso}>
                  ISO {iso}
                </option>
              ))}
            </select>

            <select
              value={activeCam.shutterDenom}
              onChange={(e) => patchActiveCam({ shutterDenom: Number(e.target.value) })}
              className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 font-mono text-[11px]"
            >
              {[24, 48, 96, 120, 250, 500].map((s) => (
                <option key={s} value={s}>
                  1/{s}s
                </option>
              ))}
            </select>

            <select
              value={activeCam.ndStops}
              onChange={(e) => patchActiveCam({ ndStops: Number(e.target.value) })}
              className="rounded border border-[#1E2530] bg-[#06080B] px-2 py-1.5 font-mono text-[11px]"
            >
              {[0, 2, 4, 6, 8].map((nd) => (
                <option key={nd} value={nd}>
                  ND {nd === 0 ? "Off" : `-${nd} st`}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                patchActiveCam({
                  profile: activeCam.profile === "Rec.709" ? "Log (Flat)" : "Rec.709",
                })
              }
              className="rounded border border-[#38B2AC]/50 bg-[#38B2AC]/10 px-2 py-1.5 font-mono text-[11px] text-[#38B2AC]"
            >
              {activeCam.profile}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

export default CameraMarkPrevisStudio;
