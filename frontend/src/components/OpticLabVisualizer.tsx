import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, CheckCircle2, Copy, Grid, Sparkles } from 'lucide-react';
import { SENSOR_PRESETS } from '../lib/optics';
import type { CameraConfig, DofMetrics } from '../lib/types';

interface SensorSpec {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  crop: number;
}

const FULL_FRAME_DIAG = Math.hypot(36, 24);
const SENSORS: SensorSpec[] = Object.values(SENSOR_PRESETS)
  .filter((s) => s.key !== 'custom')
  .map((s) => ({
    id: s.key,
    label: s.label,
    widthMm: s.width_mm,
    heightMm: s.height_mm,
    crop: Number((FULL_FRAME_DIAG / Math.hypot(s.width_mm, s.height_mm)).toFixed(2)),
  }));

const ASPECT_RATIOS = [
  { id: '2.39:1', label: '2.39:1 Scope', ratio: 2.39, cameraAspect: '2.39:1' as const },
  { id: '1.85:1', label: '1.85:1 Flat', ratio: 1.85, cameraAspect: '1.85:1' as const },
  { id: '16:9', label: '16:9 HD', ratio: 16 / 9, cameraAspect: '16:9' as const },
  { id: '4:3', label: '4:3 Academy', ratio: 4 / 3, cameraAspect: null },
  { id: '9:16', label: '9:16 Vertical', ratio: 9 / 16, cameraAspect: null },
];

const FOCAL_PRESETS = [18, 24, 35, 50, 85, 100, 135];
const APERTURE_PRESETS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];

interface OpticLabVisualizerProps {
  camera?: CameraConfig;
  metrics?: DofMetrics;
  disabled?: boolean;
  onChange?: (patch: Partial<CameraConfig>) => void;
  onSaveToShotCard?: (summary: string) => void;
}

export const OpticLabVisualizer: React.FC<OpticLabVisualizerProps> = ({
  camera,
  metrics,
  disabled = false,
  onChange,
  onSaveToShotCard,
}) => {
  const [localSensorId, setLocalSensorId] = useState('alexa35');
  const [localFocalMm, setLocalFocalMm] = useState(35);
  const [localAperture, setLocalAperture] = useState(2.0);
  const [localSubjectDistM, setLocalSubjectDistM] = useState(4.5);
  const [localAspectId, setLocalAspectId] = useState('2.39:1');
  const [anamorphic, setAnamorphic] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [copied, setCopied] = useState(false);

  const sensorId = camera?.sensor_key && SENSOR_PRESETS[camera.sensor_key] ? camera.sensor_key : localSensorId;
  const focalMm = camera?.focal_length_mm ?? localFocalMm;
  const aperture = camera?.aperture_f ?? localAperture;
  const subjectDistM = camera?.subject_distance_m ?? localSubjectDistM;
  const aspectId = localAspectId;

  const setSensorId = (val: string) => {
    setLocalSensorId(val);
    onChange?.({ sensor_key: val });
  };
  const setFocalMm = (val: number) => {
    setLocalFocalMm(val);
    onChange?.({ focal_length_mm: val });
  };
  const setAperture = (val: number) => {
    setLocalAperture(val);
    onChange?.({ aperture_f: val });
  };
  const setSubjectDistM = (val: number) => {
    setLocalSubjectDistM(val);
    onChange?.({ subject_distance_m: val });
  };
  const setAspectId = (id: string) => {
    setLocalAspectId(id);
    const match = ASPECT_RATIOS.find((a) => a.id === id);
    if (match?.cameraAspect) onChange?.({ aspect: match.cameraAspect });
  };

  const benchRef = useRef<SVGSVGElement | null>(null);
  const [draggingSubject, setDraggingSubject] = useState(false);

  const sensor = SENSORS.find((s) => s.id === sensorId) ?? SENSORS[1] ?? SENSORS[0];
  const aspect = ASPECT_RATIOS.find((a) => a.id === aspectId) ?? ASPECT_RATIOS[0];

  // Exact Optical Math (jherr DoF engine)
  const optics = useMemo(() => {
    const diagMm = Math.hypot(sensor.widthMm, sensor.heightMm);
    const cocMm = diagMm / 1500;
    const f = focalMm;
    const N = aperture;
    const sMm = Math.max(400, subjectDistM * 1000);

    const hyperfocalMm = (f * f) / (N * cocMm) + f;
    const nearMm = (hyperfocalMm * sMm) / (hyperfocalMm + (sMm - f));
    const farMm =
      sMm >= hyperfocalMm ? Infinity : (hyperfocalMm * sMm) / Math.max(1, hyperfocalMm - (sMm - f));

    const hFovDeg = (2 * Math.atan(sensor.widthMm / (2 * f)) * 180) / Math.PI;
    const equiv35mm = Math.round(f * sensor.crop);

    // Simulated background bokeh blur (background assumed 6m behind subject)
    const bgDistMm = sMm + 6000;
    const blurCircleMm =
      (f * f * Math.abs(bgDistMm - sMm)) / Math.max(1, N * sMm * Math.max(1, bgDistMm - f));
    const bokehPx = Math.min(26, Math.max(0, Number((blurCircleMm * 15).toFixed(1))));

    return {
      cocMm: Number(cocMm.toFixed(4)),
      hyperfocalM: Number((hyperfocalMm / 1000).toFixed(2)),
      nearM: Number((nearMm / 1000).toFixed(2)),
      farM: farMm === Infinity ? Infinity : Number((farMm / 1000).toFixed(2)),
      totalDofM: farMm === Infinity ? Infinity : Number(((farMm - nearMm) / 1000).toFixed(2)),
      hFovDeg: Number(hFovDeg.toFixed(1)),
      equiv35mm,
      bokehPx,
    };
  }, [sensor, focalMm, aperture, subjectDistM]);

  // SVG Side-Profile Bench Coordinates (0m to 20m mapped to x = 80..620)
  const MAX_DIST = 20;
  const distToX = (m: number) => 80 + (Math.min(MAX_DIST, Math.max(0, m)) / MAX_DIST) * 540;

  const updateDistFromPointer = (clientX: number) => {
    const rect = benchRef.current?.getBoundingClientRect();
    if (!rect) return;
    const svgX = ((clientX - rect.left) / rect.width) * 680;
    const rawM = ((svgX - 80) / 540) * MAX_DIST;
    setSubjectDistM(Number(Math.min(MAX_DIST, Math.max(0.5, rawM)).toFixed(2)));
  };

  const nearX = distToX(optics.nearM);
  const farX = optics.farM === Infinity ? 620 : distToX(optics.farM);
  const subjectX = distToX(subjectDistM);
  const hyperX = distToX(optics.hyperfocalM);

  const setupSummary = `${sensor.label} · ${focalMm}mm (35mm eq ${optics.equiv35mm}mm) · T${aperture} · Dist ${subjectDistM}m · DoF ${
    optics.totalDofM === Infinity ? '∞' : `${optics.totalDofM}m`
  } · ${aspect.label}${anamorphic ? ' Anamorphic' : ''}`;

  const handleCopy = () => {
    navigator.clipboard?.writeText(setupSummary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onSaveToShotCard?.(setupSummary);
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-5 text-[#F5F5F7] space-y-5">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-3">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#D4D4D8]">
            OpticLab · Optical Bench &amp; Frame Studio
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-[#F5F5F7]">
            {focalMm}mm T{aperture} on {sensor.label}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-hud text-[10px] tabular-nums ${
                metrics.diffraction_warning
                  ? 'border-[#FDB833]/50 bg-[#FDB833]/10 text-[#FDB833]'
                  : 'border-[#2C2C2E] bg-[#161618] text-[#D4D4D8]'
              }`}
            >
              {metrics.diffraction_warning ? (
                <AlertTriangle className="h-3.5 w-3.5 text-[#FDB833]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#D4D4D8]" />
              )}
              {metrics.diffraction_warning ? 'Diffraction Softening' : 'Sharp'} · {metrics.airy_disk_um}µm
            </span>
          )}
          <button
            type="button"
            disabled={disabled}
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition hover:brightness-110 disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Saved / Copied' : 'Save Lens to Shot Card'}
          </button>
        </div>
      </header>

      {/* Main Split: Left Side-Profile Optical Bench | Right Live Framing & Bokeh Preview */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 1. Interactive Side-Profile DoF Bench (jherr style) */}
        <section className="apple-rim lg:col-span-7 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
          <div className="flex items-center justify-between font-hud text-[10px] text-[#A1A1AA]">
            <span>SIDE-PROFILE OPTICAL BENCH (DRAG SUBJECT)</span>
            <span className="text-[#FDB833]">SUBJECT: {subjectDistM}m</span>
          </div>

          <svg
            ref={benchRef}
            viewBox="0 0 680 230"
            onPointerMove={(e) => draggingSubject && updateDistFromPointer(e.clientX)}
            onPointerUp={() => setDraggingSubject(false)}
            onPointerLeave={() => setDraggingSubject(false)}
            className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] select-none touch-none"
          >
            {/* Distance Ruler Ticks */}
            {[0, 5, 10, 15, 20].map((m) => (
              <g key={m}>
                <line
                  x1={distToX(m)}
                  y1="20"
                  x2={distToX(m)}
                  y2="195"
                  stroke="#1F1F23"
                  strokeDasharray="3 4"
                />
                <text
                  x={distToX(m)}
                  y="214"
                  textAnchor="middle"
                  fill="#71717A"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {m}m
                </text>
              </g>
            ))}

            {/* Camera Icon */}
            <rect x="26" y="96" width="38" height="28" rx="4" fill="#1C1C1E" stroke="#FDB833" />
            <rect x="64" y="103" width="12" height="14" rx="2" fill="#FDB833" />

            {/* FoV Cone */}
            <polygon
              points={`76,110 620,${Math.max(20, 110 - optics.hFovDeg * 1.1)} 620,${Math.min(
                200,
                110 + optics.hFovDeg * 1.1
              )}`}
              fill="rgba(212,212,216,0.06)"
              stroke="#D4D4D8"
              strokeOpacity="0.35"
            />

            {/* Sharp Focus Zone (Near -> Far) */}
            <rect
              x={nearX}
              y="32"
              width={Math.max(4, farX - nearX)}
              height="156"
              fill="rgba(253,184,51,0.14)"
              stroke="#FDB833"
              strokeOpacity="0.7"
              strokeWidth="1.2"
            />

            {/* Hyperfocal Marker */}
            {optics.hyperfocalM <= MAX_DIST && (
              <g>
                <line
                  x1={hyperX}
                  y1="26"
                  x2={hyperX}
                  y2="192"
                  stroke="#D4D4D8"
                  strokeDasharray="4 3"
                  strokeWidth="1.2"
                />
                <text x={hyperX} y="19" textAnchor="middle" fill="#D4D4D8" fontSize="9" fontFamily="monospace">
                  H {optics.hyperfocalM}m
                </text>
              </g>
            )}

            {/* Draggable Subject Plane */}
            <g
              transform={`translate(${subjectX}, 0)`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingSubject(true);
              }}
              className="cursor-ew-resize"
            >
              <line x1="0" y1="30" x2="0" y2="192" stroke="#FDB833" strokeWidth="2" />
              <circle cx="0" cy="84" r="9" fill="#FDB833" />
              <rect x="-8" y="96" width="16" height="44" rx="6" fill="#FDB833" />
              <rect x="-26" y="8" width="52" height="17" rx="4" fill="#FDB833" />
              <text x="0" y="20" textAnchor="middle" fill="#0A0A0A" fontSize="9" fontWeight="700" fontFamily="monospace">
                {subjectDistM}m
              </text>
            </g>
          </svg>

          {/* 4 Telemetry Readouts */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-hud text-xs">
            <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2.5">
              <div className="text-[10px] text-[#A1A1AA]">NEAR SHARP</div>
              <div className="mt-0.5 font-bold text-[#F5F5F7]">{optics.nearM}m</div>
            </div>
            <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2.5">
              <div className="text-[10px] text-[#A1A1AA]">FAR SHARP</div>
              <div className="mt-0.5 font-bold text-[#F5F5F7]">
                {optics.farM === Infinity ? '∞' : `${optics.farM}m`}
              </div>
            </div>
            <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2.5">
              <div className="text-[10px] text-[#A1A1AA]">TOTAL DOF</div>
              <div className="mt-0.5 font-bold text-[#FDB833]">
                {optics.totalDofM === Infinity ? '∞' : `${optics.totalDofM}m`}
              </div>
            </div>
            <div className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-2.5">
              <div className="text-[10px] text-[#A1A1AA]">H-FOV / 35MM EQ</div>
              <div className="mt-0.5 font-bold text-[#D4D4D8]">
                {optics.hFovDeg}° · {optics.equiv35mm}mm
              </div>
            </div>
          </div>
        </section>

        {/* 2. Live Framing & Anamorphic Bokeh Monitor (BlushTools style) */}
        <section className="apple-rim lg:col-span-5 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-hud text-[10px] text-[#A1A1AA]">
              <Camera className="h-3.5 w-3.5 text-[#FDB833]" /> LIVE FRAME · {aspect.label}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAnamorphic((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 font-hud text-[10px] transition ${
                  anamorphic
                    ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]'
                    : 'border-[#2C2C2E] text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" /> Anamorphic
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded border p-1 transition ${
                  showGrid ? 'border-[#FDB833] text-[#FDB833]' : 'border-[#2C2C2E] text-[#A1A1AA]'
                }`}
                title="Rule of Thirds"
              >
                <Grid className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Aspect-Ratio Letterboxed Viewfinder */}
          <div className="flex h-[220px] items-center justify-center rounded-lg border border-[#2C2C2E] bg-black p-2 overflow-hidden">
            <div
              style={{
                aspectRatio: `${aspect.ratio}`,
                maxHeight: '100%',
                maxWidth: '100%',
              }}
              className="relative h-full overflow-hidden border border-[#FDB833]/40 bg-gradient-to-b from-[#121215] via-[#1A1A1F] to-[#0A0A0A]"
            >
              {/* Bokeh Background Lights */}
              <div
                style={{ filter: `blur(${optics.bokehPx}px)` }}
                className="absolute inset-0 transition-all duration-150"
              >
                {[12, 26, 42, 60, 76, 88].map((left, i) => (
                  <span
                    key={i}
                    style={{
                      left: `${left}%`,
                      top: `${22 + (i % 3) * 16}%`,
                      transform: anamorphic ? 'scaleX(0.55) scaleY(1.35)' : 'none',
                    }}
                    className={`absolute h-5 w-5 rounded-full ${
                      i % 3 === 0 ? 'bg-[#F5F5F7]/70' : 'bg-[#FDB833]/80 shadow-[0_0_18px_rgba(253,184,51,0.75)]'
                    }`}
                  />
                ))}
              </div>

              {/* Rule of Thirds Grid */}
              {showGrid && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/10" />
                  ))}
                </div>
              )}

              {/* Sharp Subject Silhouette */}
              <div
                style={{
                  transform: `translate(-50%, 0) scale(${Math.max(
                    0.55,
                    Math.min(1.8, focalMm / (subjectDistM * 14))
                  )})`,
                }}
                className="absolute bottom-2 left-1/2 flex flex-col items-center transition-transform duration-150"
              >
                <div className="h-10 w-10 rounded-full border border-[#FDB833]/75 bg-[#161618]" />
                <div className="mt-1 h-20 w-20 rounded-t-3xl border-t border-[#FDB833]/55 bg-[#0F0F11]" />
              </div>
            </div>
          </div>

          {/* Aspect Ratio Pills */}
          <div className="flex flex-wrap gap-1.5">
            {ASPECT_RATIOS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAspectId(a.id)}
                className={`rounded border px-2 py-1 font-hud text-[10px] transition ${
                  aspectId === a.id
                    ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]'
                    : 'border-[#2C2C2E] bg-[#0A0A0A] text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Bottom Tactile Control Deck */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        {/* Sensor */}
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-3.5 space-y-2 text-xs">
          <div className="font-hud text-[10px] uppercase text-[#A1A1AA]">Camera Sensor</div>
          <select
            value={sensorId}
            onChange={(e) => setSensorId(e.target.value)}
            className="w-full rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-2 text-xs text-[#F5F5F7] outline-none focus:border-[#FDB833]"
          >
            {SENSORS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <div className="font-hud text-[10px] text-[#71717A]">
            CoC: {optics.cocMm}mm · Crop {sensor.crop}x
          </div>
        </div>

        {/* Focal Length */}
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-3.5 space-y-2 text-xs">
          <div className="flex justify-between font-hud text-[10px]">
            <span className="text-[#A1A1AA]">FOCAL LENGTH</span>
            <span className="text-[#FDB833]">{focalMm}mm</span>
          </div>
          <input
            type="range"
            min={14}
            max={200}
            value={focalMm}
            onChange={(e) => setFocalMm(Number(e.target.value))}
            className="w-full accent-[#FDB833]"
          />
          <div className="flex flex-wrap gap-1">
            {FOCAL_PRESETS.map((mm) => (
              <button
                key={mm}
                type="button"
                onClick={() => setFocalMm(mm)}
                className={`rounded px-1.5 py-0.5 font-hud text-[10px] transition ${
                  focalMm === mm ? 'bg-[#FDB833] text-[#0A0A0A] font-bold' : 'bg-[#0A0A0A] text-[#A1A1AA]'
                }`}
              >
                {mm}
              </button>
            ))}
          </div>
        </div>

        {/* Aperture */}
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-3.5 space-y-2 text-xs">
          <div className="flex justify-between font-hud text-[10px]">
            <span className="text-[#A1A1AA]">APERTURE (T-STOP)</span>
            <span className="text-[#F5F5F7]">T{aperture}</span>
          </div>
          <input
            type="range"
            min={1.2}
            max={22}
            step={0.2}
            value={aperture}
            onChange={(e) => setAperture(Number(e.target.value))}
            className="w-full accent-[#D4D4D8]"
          />
          <div className="flex flex-wrap gap-1">
            {APERTURE_PRESETS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setAperture(t)}
                className={`rounded px-1.5 py-0.5 font-hud text-[10px] transition ${
                  aperture === t ? 'bg-[#F5F5F7] text-[#0A0A0A] font-bold' : 'bg-[#0A0A0A] text-[#A1A1AA]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Subject Distance */}
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-3.5 space-y-2 text-xs">
          <div className="flex justify-between font-hud text-[10px]">
            <span className="text-[#A1A1AA]">SUBJECT DISTANCE</span>
            <span className="text-[#FDB833]">{subjectDistM}m</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={20}
            step={0.1}
            value={subjectDistM}
            onChange={(e) => setSubjectDistM(Number(e.target.value))}
            className="w-full accent-[#FDB833]"
          />
          <div className="font-hud text-[10px] text-[#71717A]">
            Bokeh Radius: {optics.bokehPx}px
          </div>
        </div>
      </div>
    </div>
  );
};
