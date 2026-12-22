import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Crosshair,
  Film,
  Grid,
  Lightbulb,
  Sparkles,
  Sun,
} from 'lucide-react';
import { SENSOR_PRESETS } from '../lib/optics';
import type { CameraConfig, LightingConfig } from '../lib/types';

interface CameraPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  crop: number;
}

const FULL_FRAME_DIAG = Math.hypot(36, 24);
const CAMERAS: CameraPreset[] = Object.values(SENSOR_PRESETS)
  .filter((s) => s.key !== 'custom')
  .map((s) => ({
    id: s.key,
    label: s.label,
    widthMm: s.width_mm,
    heightMm: s.height_mm,
    crop: Number((FULL_FRAME_DIAG / Math.hypot(s.width_mm, s.height_mm)).toFixed(2)),
  }));

const LIGHTING_SCENES = [
  { id: 'midday', label: 'Midday Sun', ev: 15, kelvin: 5600, bg: 'from-[#1e293b] via-[#334155] to-[#0f172a]', lightColor: '#FEF3C7' },
  { id: 'golden', label: 'Golden Hour', ev: 12, kelvin: 3800, bg: 'from-[#3b1c08] via-[#6b2f10] to-[#14100d]', lightColor: '#FDBA74' },
  { id: 'blue', label: 'Blue Hour', ev: 9, kelvin: 7500, bg: 'from-[#0f172a] via-[#1e293b] to-[#05070c]', lightColor: '#93C5FD' },
  { id: 'night-lights', label: 'Night – String Lights', ev: 6, kelvin: 3200, bg: 'from-[#050507] via-[#111216] to-[#050506]', lightColor: '#FDB833' },
  { id: 'wedding', label: 'Mandapam / Hall', ev: 8, kelvin: 3500, bg: 'from-[#281507] via-[#3c1e0c] to-[#120b05]', lightColor: '#FDE047' },
  { id: 'noir-stage', label: 'Black Void (Studio)', ev: 5, kelvin: 4800, bg: 'from-[#050506] via-[#0c0c0e] to-[#030304]', lightColor: '#FDB833' },
];

const ASPECT_RATIOS = [
  { id: '2.39:1', label: '2.39:1', ratio: 2.39, cameraAspect: '2.39:1' as const },
  { id: '1.85:1', label: '1.85:1', ratio: 1.85, cameraAspect: '1.85:1' as const },
  { id: '16:9', label: '16:9', ratio: 16 / 9, cameraAspect: '16:9' as const },
  { id: '4:3', label: '4:3', ratio: 4 / 3, cameraAspect: null },
  { id: '9:16', label: '9:16', ratio: 9 / 16, cameraAspect: null },
];

const ND_FILTERS = [
  { label: 'None', stops: 0 },
  { label: 'ND2 (1st)', stops: 1 },
  { label: 'ND4 (2st)', stops: 2 },
  { label: 'ND8 (3st)', stops: 3 },
  { label: 'ND16 (4st)', stops: 4 },
  { label: 'ND32 (5st)', stops: 5 },
  { label: 'ND64 (6st)', stops: 6 },
  { label: 'ND1000 (10st)', stops: 10 },
];

const GEL_COLORS = [
  { name: 'Cinema Gold', hex: '#FDB833' },
  { name: 'Daylight', hex: '#F5F5F7' },
  { name: 'Noir Red', hex: '#FF453A' },
  { name: 'Studio Silver', hex: '#D4D4D8' },
  { name: 'Neon Magenta', hex: '#E879F9' },
  { name: 'Moon Blue', hex: '#60A5FA' },
];

const LIGHTING_PRESETS = [
  {
    id: 'noir',
    label: 'Chiaroscuro Noir',
    keyAngle: -65,
    keyIntensity: 90,
    keyColor: '#F5F5F7',
    fillIntensity: 10,
    rimIntensity: 85,
    rimColor: '#FF453A',
    sceneId: 'noir-stage',
  },
  {
    id: 'rembrandt',
    label: 'Rembrandt Drama',
    keyAngle: -45,
    keyIntensity: 85,
    keyColor: '#FDB833',
    fillIntensity: 25,
    rimIntensity: 55,
    rimColor: '#F5F5F7',
    sceneId: 'night-lights',
  },
  {
    id: 'split-horror',
    label: 'Split Horror',
    keyAngle: 85,
    keyIntensity: 95,
    keyColor: '#FF453A',
    fillIntensity: 5,
    rimIntensity: 70,
    rimColor: '#D4D4D8',
    sceneId: 'noir-stage',
  },
  {
    id: 'teal-orange',
    label: 'Warm & Cool',
    keyAngle: -40,
    keyIntensity: 85,
    keyColor: '#FDB833',
    fillIntensity: 35,
    rimIntensity: 90,
    rimColor: '#60A5FA',
    sceneId: 'blue',
  },
  {
    id: 'silhouette',
    label: 'Silhouette Rim',
    keyAngle: 0,
    keyIntensity: 5,
    keyColor: '#F5F5F7',
    fillIntensity: 0,
    rimIntensity: 100,
    rimColor: '#FDB833',
    sceneId: 'noir-stage',
  },
];

const SHUTTERS = [24, 48, 50, 100, 125, 250, 500, 1000, 2000, 4000];
const ISOS = [100, 200, 400, 800, 1600, 3200, 6400, 12800];

interface Props {
  camera?: CameraConfig;
  disabled?: boolean;
  onChange?: (patch: Partial<CameraConfig>) => void;
  onLightsChange?: (patch: Partial<LightingConfig>) => void;
  onSaveToShotCard?: (summary: string) => void;
}

export const CinemaOpticLightingStudio: React.FC<Props> = ({
  camera,
  disabled = false,
  onChange,
  onLightsChange,
  onSaveToShotCard,
}) => {
  // 1. Optics State (synced with OpticStage live camera when provided)
  const [localCameraId, setLocalCameraId] = useState('alexa35');
  const [unit, setUnit] = useState<'metric' | 'imperial'>('metric');
  const [localFocalMm, setLocalFocalMm] = useState(50);
  const [localAperture, setLocalAperture] = useState(2.0);
  const [localDistanceM, setLocalDistanceM] = useState(2.2);

  // 2. Exposure State
  const [mode, setMode] = useState<'video' | 'photo'>('video');
  const [exposureMode, setExposureMode] = useState<'M' | 'A'>('M');
  const [lightingId, setLightingId] = useState('noir-stage');
  const [shutterDenom, setShutterDenom] = useState(48);
  const [iso, setIso] = useState(800);
  const [ndStops, setNdStops] = useState(0);
  const [profile, setProfile] = useState<'Rec.709' | 'Log'>('Rec.709');
  const [wbKelvin, setWbKelvin] = useState(4800);

  // 3. Framing & 3-Point Lighting Rig
  const [localAspectId, setLocalAspectId] = useState('2.39:1');
  const [anamorphic, setAnamorphic] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [keyAngle, setKeyAngle] = useState(-55);
  const [keyIntensity, setKeyIntensity] = useState(88);
  const [keyColor, setKeyColor] = useState('#FDB833');
  const [fillIntensity, setFillIntensity] = useState(18);
  const [rimIntensity, setRimIntensity] = useState(80);
  const [rimColor, setRimColor] = useState('#FF453A');
  const [copied, setCopied] = useState(false);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const cameraId = camera?.sensor_key && SENSOR_PRESETS[camera.sensor_key] ? camera.sensor_key : localCameraId;
  const focalMm = camera?.focal_length_mm ?? localFocalMm;
  const aperture = camera?.aperture_f ?? localAperture;
  const distanceM = camera?.subject_distance_m ?? localDistanceM;
  const aspectId = localAspectId;

  const setCameraId = (val: string) => {
    setLocalCameraId(val);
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
  const setDistanceM = (val: number) => {
    setLocalDistanceM(val);
    onChange?.({ subject_distance_m: val });
  };
  const setAspectId = (id: string) => {
    setLocalAspectId(id);
    const match = ASPECT_RATIOS.find((a) => a.id === id);
    if (match?.cameraAspect) onChange?.({ aspect: match.cameraAspect });
  };

  const cam = CAMERAS.find((c) => c.id === cameraId) ?? CAMERAS[1] ?? CAMERAS[0];
  const scene = LIGHTING_SCENES.find((l) => l.id === lightingId) ?? LIGHTING_SCENES[3];
  const aspect = ASPECT_RATIOS.find((a) => a.id === aspectId) ?? ASPECT_RATIOS[0];

  const applyPreset = (p: (typeof LIGHTING_PRESETS)[number]) => {
    setKeyAngle(p.keyAngle);
    setKeyIntensity(p.keyIntensity);
    setKeyColor(p.keyColor);
    setFillIntensity(p.fillIntensity);
    setRimIntensity(p.rimIntensity);
    setRimColor(p.rimColor);
    setLightingId(p.sceneId);
    const mappedPreset: LightingConfig['preset'] =
      p.id === 'noir' || p.id === 'split-horror' || p.id === 'silhouette'
        ? 'noir'
        : p.id === 'rembrandt'
        ? 'golden_hour'
        : p.id === 'teal-orange'
        ? 'neon'
        : 'three_point';
    onLightsChange?.({
      preset: mappedPreset,
      keyIntensity: Number(((p.keyIntensity / 100) * 3.5).toFixed(2)),
      fillIntensity: Number(((p.fillIntensity / 100) * 2.0).toFixed(2)),
      rimIntensity: Number(((p.rimIntensity / 100) * 3.0).toFixed(2)),
      kelvin: wbKelvin,
    });
  };

  const fmtDist = (m: number) => {
    if (m === Infinity) return '∞';
    if (unit === 'imperial') {
      const totalIn = m * 39.3701;
      return `${Math.floor(totalIn / 12)}' ${Math.round(totalIn % 12)}"`;
    }
    return m < 10 ? `${Math.round(m * 100)} cm` : `${m.toFixed(2)} m`;
  };

  // Thin-lens + Airy Disk Diffraction + EV Math
  const calc = useMemo(() => {
    const diagMm = Math.hypot(cam.widthMm, cam.heightMm);
    const cocMm = diagMm / 1500;
    const f = focalMm;
    const N = aperture;
    const sMm = Math.max(300, distanceM * 1000);

    const hyperfocalMm = f + (f * f) / (N * cocMm);
    const nearMm = (hyperfocalMm * sMm) / (hyperfocalMm + (sMm - f));
    const farMm =
      sMm >= hyperfocalMm ? Infinity : (hyperfocalMm * sMm) / Math.max(1, hyperfocalMm - (sMm - f));

    const vFovDeg = (2 * Math.atan(cam.heightMm / (2 * f)) * 180) / Math.PI;
    const diffractionLimitFStop = cocMm / 0.001342;
    const isDiffractionLimited = N > diffractionLimitFStop;

    const blurAt = (extraMm: number) => {
      const bgMm = sMm + extraMm;
      const circleMm = (f * f * extraMm) / Math.max(1, N * sMm * Math.max(1, bgMm - f));
      return Math.min(28, Math.max(0, Number((circleMm * 16).toFixed(1))));
    };

    const cameraEv = Math.log2((N * N) / (1 / shutterDenom)) - Math.log2(iso / 100) + ndStops;
    const evDelta = exposureMode === 'A' ? 0 : Number((scene.ev - cameraEv).toFixed(1));

    return {
      equiv35mm: Math.round(f * cam.crop),
      hyperfocalM: hyperfocalMm / 1000,
      nearM: nearMm / 1000,
      farM: farMm === Infinity ? Infinity : farMm / 1000,
      totalDofM: farMm === Infinity ? Infinity : (farMm - nearMm) / 1000,
      vFovDeg: Number(vFovDeg.toFixed(1)),
      diffractionLimitFStop: Number(diffractionLimitFStop.toFixed(1)),
      isDiffractionLimited,
      lightsBlurPx: blurAt(2000),
      treesBlurPx: blurAt(4500),
      evDelta,
    };
  }, [cam, focalMm, aperture, distanceM, shutterDenom, iso, ndStops, scene.ev, exposureMode]);

  const MAX_M = 10;
  const toX = (m: number) => 70 + (Math.min(MAX_M, Math.max(0, m)) / MAX_M) * 560;
  const onDragPointer = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r) return;
    const sx = ((clientX - r.left) / r.width) * 680;
    const m = ((sx - 70) / 560) * MAX_M;
    setDistanceM(Number(Math.min(MAX_M, Math.max(0.4, m)).toFixed(2)));
  };

  // Exposure + WB + Log CSS filters
  const kelvinShift = wbKelvin - scene.kelvin;
  const tintColor =
    kelvinShift > 400
      ? `rgba(251, 146, 60, ${Math.min(0.28, kelvinShift / 10000)})`
      : kelvinShift < -400
      ? `rgba(96, 165, 250, ${Math.min(0.28, Math.abs(kelvinShift) / 10000)})`
      : 'transparent';

  const brightness = Math.max(0.25, Math.min(2.1, 1 + calc.evDelta * 0.14));
  const contrast = profile === 'Log' ? 0.72 : 1.08;
  const saturate = profile === 'Log' ? 0.62 : 1.08;

  // Dynamic 3-Point Lighting Gradient on Subject
  const keyPosPct = 50 + (keyAngle / 90) * 45;
  const keyAlpha = Math.round((keyIntensity / 100) * 255)
    .toString(16)
    .padStart(2, '0');
  const fillShade = Math.round(14 + (fillIntensity / 100) * 42);
  const subjectSurfaceBg = `radial-gradient(circle at ${keyPosPct}% 38%, ${keyColor}${keyAlpha} 0%, rgb(${fillShade},${fillShade + 4},${fillShade + 8}) 68%, #050506 100%)`;
  const rimShadow = `0 0 ${Math.round(rimIntensity * 0.24)}px ${rimColor}, inset 0 2px ${Math.round(
    rimIntensity * 0.15
  )}px ${rimColor}`;

  const handleSaveShot = () => {
    const spec = `${cam.label} | ${focalMm}mm f/${aperture} (${aspect.label}${
      anamorphic ? ' Anamorphic' : ''
    }) | 1/${shutterDenom}s ISO ${iso} ND-${ndStops} WB ${wbKelvin}K | Key ${keyAngle}° (${keyIntensity}% ${keyColor}) · Fill ${fillIntensity}% · Rim ${rimIntensity}% (${rimColor})`;
    navigator.clipboard?.writeText(spec);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    onSaveToShotCard?.(spec);
  };

  return (
    <div className="rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] p-5 text-[#F5F5F7] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-3">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#D4D4D8]">
            OpticStage · DoF, Exposure &amp; 3-Point Lighting Preview
          </p>
          <h2 className="mt-0.5 text-base font-semibold text-[#F5F5F7]">
            {focalMm}mm f/{aperture} · {fmtDist(distanceM)} · {aspect.label}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {calc.isDiffractionLimited && (
            <span className="inline-flex items-center gap-1 rounded border border-[#FF453A]/50 bg-[#FF453A]/10 px-2 py-1 font-hud text-[10px] text-[#FF453A]">
              <AlertTriangle className="h-3 w-3" /> Diffraction &gt; f/{calc.diffractionLimitFStop}
            </span>
          )}
          <button
            type="button"
            onClick={() => setDistanceM(Number(Math.min(MAX_M, calc.hyperfocalM).toFixed(2)))}
            className="inline-flex items-center gap-1 rounded border border-[#2C2C2E] bg-[#161618] px-2.5 py-1.5 font-hud text-[10px] text-[#FDB833]"
          >
            <Crosshair className="h-3 w-3" /> Hyperfocal
          </button>
          <button
            type="button"
            onClick={() => setUnit(unit === 'metric' ? 'imperial' : 'metric')}
            className="rounded border border-[#2C2C2E] bg-[#161618] px-2.5 py-1.5 font-hud text-[10px] uppercase text-[#A1A1AA]"
          >
            {unit}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={handleSaveShot}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0A] transition hover:brightness-110 disabled:opacity-45"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Saved to Shot Card' : 'Save Shot Spec'}
          </button>
        </div>
      </header>

      {/* Row 1: Live Lit Monitor Preview (Left) + 3-Point Lighting Rig Controls (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LIVE MONITOR */}
        <section className="apple-rim lg:col-span-7 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 font-hud text-[10px]">
            <span className="text-[#FDB833]">
              1/{shutterDenom} · F{aperture} · ISO {iso} · {wbKelvin}K ·{' '}
              {calc.evDelta >= 0 ? `+${calc.evDelta}` : calc.evDelta} EV
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {ASPECT_RATIOS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAspectId(a.id)}
                  className={`rounded border px-1.5 py-0.5 transition ${
                    aspectId === a.id
                      ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]'
                      : 'border-[#2C2C2E] text-[#A1A1AA]'
                  }`}
                >
                  {a.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAnamorphic((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 transition ${
                  anamorphic ? 'border-[#FDB833] text-[#FDB833]' : 'border-[#2C2C2E] text-[#A1A1AA]'
                }`}
              >
                <Sparkles className="h-2.5 w-2.5" /> Ana
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`rounded border p-1 transition ${
                  showGrid ? 'border-[#FDB833] text-[#FDB833]' : 'border-[#2C2C2E] text-[#A1A1AA]'
                }`}
              >
                <Grid className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Aspect-Ratio Letterboxed Cinema Frame */}
          <div className="flex h-[270px] items-center justify-center rounded-lg border border-[#2C2C2E] bg-black p-2 overflow-hidden">
            <div
              style={{
                aspectRatio: `${aspect.ratio}`,
                maxHeight: '100%',
                maxWidth: '100%',
                filter: `brightness(${brightness}) contrast(${contrast}) saturate(${saturate})`,
              }}
              className={`relative h-full overflow-hidden border border-[#FDB833]/35 bg-gradient-to-b ${scene.bg}`}
            >
              {/* Key Light Spill on Background */}
              <div
                style={{
                  background: `radial-gradient(circle at ${keyPosPct}% 20%, ${keyColor}33 0%, transparent 65%)`,
                }}
                className="pointer-events-none absolute inset-0"
              />

              {/* Background Trees (~4.5m) */}
              <div
                style={{ filter: `blur(${calc.treesBlurPx}px)` }}
                className="absolute inset-x-0 bottom-0 flex justify-around opacity-60 transition-all"
              >
                {[70, 105, 85, 115, 80].map((h, i) => (
                  <div key={i} style={{ height: h }} className="w-16 rounded-t-full bg-[#0A0C0B]" />
                ))}
              </div>

              {/* Background String Lights (~2m) */}
              <div
                style={{ filter: `blur(${calc.lightsBlurPx}px)` }}
                className="absolute inset-0 transition-all"
              >
                {[12, 26, 42, 58, 74, 88].map((left, i) => (
                  <span
                    key={i}
                    style={{
                      left: `${left}%`,
                      top: `${20 + (i % 3) * 12}%`,
                      backgroundColor: scene.lightColor,
                      boxShadow: `0 0 18px ${scene.lightColor}`,
                      transform: anamorphic ? 'scaleX(0.55) scaleY(1.35)' : 'none',
                    }}
                    className="absolute h-4 w-4 rounded-full"
                  />
                ))}
              </div>

              {/* WB Tint */}
              <div style={{ backgroundColor: tintColor }} className="pointer-events-none absolute inset-0" />

              {/* Rule of Thirds */}
              {showGrid && (
                <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                  {Array.from({ length: 9 }).map((_, idx) => (
                    <div key={idx} className="border border-white/10" />
                  ))}
                </div>
              )}

              {/* Lit Subject (Receives Real Key Angle, Fill Shadow & Rim Backlight) */}
              <div
                style={{
                  transform: `translate(-50%, 0) scale(${Math.max(
                    0.55,
                    Math.min(1.85, focalMm / (distanceM * 22))
                  )})`,
                }}
                className="absolute bottom-2 left-1/2 flex flex-col items-center transition-transform duration-150"
              >
                <div
                  style={{ background: subjectSurfaceBg, boxShadow: rimShadow }}
                  className="h-14 w-14 rounded-full border border-white/10"
                />
                <div
                  style={{ background: subjectSurfaceBg, boxShadow: rimShadow }}
                  className="mt-1 h-28 w-28 rounded-t-[2.2rem] border-t border-white/10"
                />
              </div>
            </div>
          </div>

          {/* 4 DoF Telemetry Pills */}
          <div className="grid grid-cols-4 gap-2 font-hud text-[11px]">
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">NEAR</div>
              <div className="font-bold text-[#F5F5F7]">{fmtDist(calc.nearM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">FAR</div>
              <div className="font-bold text-[#F5F5F7]">{fmtDist(calc.farM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">TOTAL DOF</div>
              <div className="font-bold text-[#FDB833]">{fmtDist(calc.totalDofM)}</div>
            </div>
            <div className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2.5 py-1.5">
              <div className="text-[9px] text-[#A1A1AA]">HYPERFOCAL</div>
              <div className="font-bold text-[#D4D4D8]">{fmtDist(calc.hyperfocalM)}</div>
            </div>
          </div>
        </section>

        {/* 3-POINT LIGHTING RIG */}
        <section className="apple-rim lg:col-span-5 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-[#2C2C2E] pb-2">
            <span className="inline-flex items-center gap-1.5 font-hud text-[10px] uppercase text-[#FDB833]">
              <Lightbulb className="h-3.5 w-3.5" /> 3-Point Cinema Lighting Rig
            </span>
          </div>

          {/* Quick Lighting Presets */}
          <div className="flex flex-wrap gap-1.5">
            {LIGHTING_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p)}
                className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1 font-hud text-[10px] text-[#D4D4D8] transition hover:border-[#FDB833] hover:text-[#F5F5F7]"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Key Light Angle & Intensity */}
          <div className="space-y-2 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
            <div className="flex justify-between font-hud text-[10px]">
              <span className="text-[#A1A1AA]">KEY ANGLE ({keyAngle}°)</span>
              <span className="text-[#FDB833]">INTENSITY {keyIntensity}%</span>
            </div>
            <input
              type="range"
              min={-90}
              max={90}
              value={keyAngle}
              onChange={(e) => setKeyAngle(Number(e.target.value))}
              className="w-full accent-[#FDB833]"
            />
            <input
              type="range"
              min={0}
              max={100}
              value={keyIntensity}
              onChange={(e) => {
                const v = Number(e.target.value);
                setKeyIntensity(v);
                onLightsChange?.({ keyIntensity: Number(((v / 100) * 3.5).toFixed(2)) });
              }}
              className="w-full accent-[#FDB833]"
            />
            <div className="flex items-center gap-1.5 pt-1">
              <span className="font-hud text-[9px] text-[#A1A1AA]">KEY GEL:</span>
              {GEL_COLORS.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  title={g.name}
                  onClick={() => setKeyColor(g.hex)}
                  style={{ backgroundColor: g.hex }}
                  className={`h-4 w-4 rounded-full border transition ${
                    keyColor === g.hex ? 'border-white scale-110' : 'border-black/50'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Fill & Rim Backlight */}
          <div className="grid grid-cols-2 gap-2.5 rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3">
            <label className="space-y-1">
              <span className="font-hud text-[10px] text-[#A1A1AA]">FILL / SHADOW ({fillIntensity}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={fillIntensity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setFillIntensity(v);
                  onLightsChange?.({ fillIntensity: Number(((v / 100) * 2.0).toFixed(2)) });
                }}
                className="w-full accent-[#D4D4D8]"
              />
            </label>
            <label className="space-y-1">
              <span className="font-hud text-[10px] text-[#A1A1AA]">RIM / BACK ({rimIntensity}%)</span>
              <input
                type="range"
                min={0}
                max={100}
                value={rimIntensity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setRimIntensity(v);
                  onLightsChange?.({ rimIntensity: Number(((v / 100) * 3.0).toFixed(2)) });
                }}
                className="w-full accent-[#FF453A]"
              />
            </label>
            <div className="col-span-2 flex items-center gap-1.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">RIM GEL:</span>
              {GEL_COLORS.map((g) => (
                <button
                  key={g.name}
                  type="button"
                  title={g.name}
                  onClick={() => setRimColor(g.hex)}
                  style={{ backgroundColor: g.hex }}
                  className={`h-4 w-4 rounded-full border transition ${
                    rimColor === g.hex ? 'border-white scale-110' : 'border-black/50'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: Side-Profile Optical Bench + Camera/Exposure Deck */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="apple-rim lg:col-span-6 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4">
          <div className="mb-2 flex justify-between font-hud text-[10px] text-[#A1A1AA]">
            <span>SIDE-PROFILE OPTICAL BENCH (DRAG SUBJECT)</span>
            <span className="text-[#FDB833]">35MM EQ: {calc.equiv35mm}MM</span>
          </div>
          <svg
            ref={svgRef}
            viewBox="0 0 680 185"
            onPointerMove={(e) => dragging && onDragPointer(e.clientX)}
            onPointerUp={() => setDragging(false)}
            onPointerLeave={() => setDragging(false)}
            className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] select-none touch-none"
          >
            {[0, 2, 4, 6, 8, 10].map((m) => (
              <g key={m}>
                <line x1={toX(m)} y1="14" x2={toX(m)} y2="160" stroke="#1F1F23" strokeDasharray="3 4" />
                <text x={toX(m)} y="176" textAnchor="middle" fill="#71717A" fontSize="10" fontFamily="monospace">
                  {unit === 'imperial' ? `${Math.round(m * 3.28)}ft` : `${m}m`}
                </text>
              </g>
            ))}
            <rect x="20" y="76" width="34" height="24" rx="4" fill="#1C1C1E" stroke="#FDB833" />
            <rect x="54" y="82" width="12" height="12" rx="2" fill="#FDB833" />
            <polygon
              points={`66,88 630,${Math.max(14, 88 - calc.vFovDeg * 1.2)} 630,${Math.min(162, 88 + calc.vFovDeg * 1.2)}`}
              fill="rgba(212,212,216,0.06)"
              stroke="#D4D4D8"
              strokeOpacity="0.35"
            />
            <rect
              x={toX(calc.nearM)}
              y="22"
              width={Math.max(4, (calc.farM === Infinity ? 630 : toX(calc.farM)) - toX(calc.nearM))}
              height="134"
              fill="rgba(253,184,51,0.14)"
              stroke="#FDB833"
              strokeOpacity="0.7"
            />
            <g
              transform={`translate(${toX(distanceM)}, 0)`}
              onPointerDown={(e) => {
                e.stopPropagation();
                setDragging(true);
              }}
              className="cursor-ew-resize"
            >
              <line x1="0" y1="20" x2="0" y2="158" stroke="#FDB833" strokeWidth="2" />
              <circle cx="0" cy="68" r="8" fill="#FDB833" />
              <rect x="-7" y="79" width="14" height="36" rx="5" fill="#FDB833" />
            </g>
          </svg>
        </section>

        {/* Camera & Exposure Deck */}
        <section className="apple-rim lg:col-span-6 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2C2E] pb-2">
            <span className="inline-flex items-center gap-1.5 font-hud text-[10px] uppercase text-[#D4D4D8]">
              <Sun className="h-3.5 w-3.5 text-[#FDB833]" /> Camera &amp; Exposure
            </span>
            <div className="flex gap-1.5 font-hud text-[10px]">
              <button
                type="button"
                onClick={() => setMode(mode === 'video' ? 'photo' : 'video')}
                className="inline-flex items-center gap-1 rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-0.5 text-[#F5F5F7]"
              >
                {mode === 'video' ? <Film className="h-3 w-3" /> : <Camera className="h-3 w-3" />}
                {mode.toUpperCase()}
              </button>
              <button
                type="button"
                onClick={() => setExposureMode(exposureMode === 'M' ? 'A' : 'M')}
                className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-0.5 text-[#FDB833]"
              >
                {exposureMode === 'M' ? 'Manual (M)' : 'Auto (A)'}
              </button>
              <button
                type="button"
                onClick={() => setProfile(profile === 'Rec.709' ? 'Log' : 'Rec.709')}
                className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-0.5 text-[#D4D4D8]"
              >
                {profile}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <select
              value={cameraId}
              onChange={(e) => setCameraId(e.target.value)}
              className="col-span-2 rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 text-[11px] text-[#F5F5F7]"
            >
              {CAMERAS.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <select
              value={lightingId}
              onChange={(e) => setLightingId(e.target.value)}
              className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 text-[11px] text-[#F5F5F7]"
            >
              {LIGHTING_SCENES.map((l) => (
                <option key={l.id} value={l.id}>{l.label}</option>
              ))}
            </select>

            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">FOCAL {focalMm}mm</span>
              <input type="range" min={14} max={200} value={focalMm} onChange={(e) => setFocalMm(Number(e.target.value))} className="w-full accent-[#FDB833]" />
            </label>
            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">APERTURE f/{aperture}</span>
              <input type="range" min={1.2} max={22} step={0.2} value={aperture} onChange={(e) => setAperture(Number(e.target.value))} className="w-full accent-[#D4D4D8]" />
            </label>
            <label className="space-y-0.5">
              <span className="font-hud text-[9px] text-[#A1A1AA]">WB {wbKelvin}K</span>
              <input
                type="range"
                min={2500}
                max={9000}
                step={100}
                value={wbKelvin}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setWbKelvin(v);
                  onLightsChange?.({ kelvin: v });
                }}
                className="w-full accent-[#FDB833]"
              />
            </label>

            <select value={shutterDenom} onChange={(e) => setShutterDenom(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {SHUTTERS.map((s) => <option key={s} value={s}>1/{s}s</option>)}
            </select>
            <select value={iso} onChange={(e) => setIso(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {ISOS.map((v) => <option key={v} value={v}>ISO {v}</option>)}
            </select>
            <select value={ndStops} onChange={(e) => setNdStops(Number(e.target.value))} className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1.5 font-hud text-[11px] text-[#F5F5F7]">
              {ND_FILTERS.map((nd) => <option key={nd.label} value={nd.stops}>{nd.label}</option>)}
            </select>
          </div>
        </section>
      </div>
    </div>
  );
};
