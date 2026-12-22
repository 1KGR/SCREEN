import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Aperture, CheckCircle2, MoveHorizontal } from "lucide-react";
import { DOF_QUICK_PRESETS, SENSOR_PRESETS } from "../lib/optics";
import { formatDistance, type UnitSystem } from "../lib/units";
import type { CameraConfig, DofMetrics } from "../lib/types";

interface Props {
  camera: CameraConfig;
  metrics: DofMetrics;
  onChange: (patch: Partial<CameraConfig>) => void;
}

const PRIME_FOCALS = [18, 24, 35, 50, 85, 100, 135];
const T_STOPS = [1.4, 2.0, 2.8, 4.0, 5.6, 8.0, 11, 16, 22];

export function DofOpticalBench({ camera, metrics, onChange }: Props) {
  const { t } = useTranslation();
  const [unit, setUnit] = useState<UnitSystem>("metric");
  const [draggingSubject, setDraggingSubject] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const trackStartX = 88;
  const trackWidth = 490;
  const maxRangeM = Math.max(20, camera.subject_distance_m * 1.6);
  const toX = (m: number) => trackStartX + Math.min(1, Math.max(0, m / maxRangeM)) * trackWidth;

  const subX = toX(camera.subject_distance_m);
  const nearX = toX(metrics.near_limit_m);
  const farX = metrics.far_limit_m !== null ? toX(metrics.far_limit_m) : trackStartX + trackWidth;
  const hyperX = toX(metrics.hyperfocal_m);

  const halfAngleRad = (Math.min(95, Math.max(12, metrics.fov_horizontal_deg)) * Math.PI) / 360;
  const raySpanY = Math.min(100, Math.tan(halfAngleRad) * 165);

  const bgBlurStdDev =
    metrics.far_limit_m === null
      ? 0
      : Math.min(8, ((camera.focal_length_mm / 35) * (4.0 / camera.aperture_f) * 2.1));

  function updateSubjectFromPointer(clientX: number) {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const viewX = ((clientX - rect.left) / rect.width) * 660;
    const norm = Math.max(0.03, Math.min(0.98, (viewX - trackStartX) / trackWidth));
    const nextMeters = Number((norm * maxRangeM).toFixed(1));
    onChange({ subject_distance_m: Math.max(0.6, Math.min(25, nextMeters)) });
  }

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      {/* Header + Metric/Imperial Switch + Diffraction Badge */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2.5">
            <Aperture className="h-4 w-4 text-[var(--accent-amber)]" />
            <h2 className="text-[var(--text-base)] font-semibold tracking-tight">{t("optics.title")}</h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <p className="text-[#CBD5E1]">
              Quick Guide: 24mm = wide · 50mm = natural eye · 85mm = portrait · Lower T-stop = softer background
            </p>
            <div className="inline-flex flex-wrap items-center gap-1">
              {[
                { mm: 24, label: "24mm Wide" },
                { mm: 35, label: "35mm Classic" },
                { mm: 50, label: "50mm Natural" },
                { mm: 85, label: "85mm Portrait" },
              ].map((lens) => (
                <button
                  key={lens.mm}
                  type="button"
                  onClick={() => onChange({ focal_length_mm: lens.mm })}
                  className={`rounded border px-2 py-0.5 font-mono text-[10px] transition ${
                    camera.focal_length_mm === lens.mm
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-gold)]/50"
                  }`}
                >
                  {lens.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[var(--text-xs)]">
            <button
              type="button"
              onClick={() => setUnit("metric")}
              className={`rounded px-2.5 py-1 font-medium ${unit === "metric" ? "pc-btn-primary" : "text-[var(--text-muted)]"}`}
            >
              {t("optics.metric")}
            </button>
            <button
              type="button"
              onClick={() => setUnit("imperial")}
              className={`rounded px-2.5 py-1 font-medium ${unit === "imperial" ? "pc-btn-primary" : "text-[var(--text-muted)]"}`}
            >
              {t("optics.imperial")}
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[var(--text-xs)] font-medium tabular-nums ${
              metrics.diffraction_warning
                ? "border-amber-500/40 bg-amber-500/10 text-[var(--accent-amber)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
            }`}
          >
            {metrics.diffraction_warning ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5 text-[var(--accent-emerald)]" />}
            {metrics.diffraction_warning ? t("optics.diffractionWarn") : t("optics.diffractionOk")} · {metrics.airy_disk_um}µm
          </span>
        </div>
      </div>

      {/* HERO VISUAL GRAPHIC */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="rounded-md border border-[var(--border-subtle)] bg-[#101216] p-3 lg:col-span-9">
          <svg
            ref={svgRef}
            viewBox="0 0 660 230"
            role="img"
            aria-label={t("optics.diagramAria")}
            onPointerMove={(e) => {
              if (draggingSubject) updateSubjectFromPointer(e.clientX);
            }}
            onPointerUp={() => setDraggingSubject(false)}
            onPointerLeave={() => setDraggingSubject(false)}
            className="h-60 w-full select-none touch-none"
          >
            <defs>
              <filter id="bg-bokeh-blur">
                <feGaussianBlur stdDeviation={bgBlurStdDev.toFixed(2)} />
              </filter>
            </defs>

            {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
              const gx = trackStartX + frac * trackWidth;
              return (
                <g key={frac}>
                  <line x1={gx} y1={22} x2={gx} y2={195} stroke="#1e293b" strokeDasharray="3 3" />
                  <text x={gx} y={214} fill="#94a3b8" fontSize="10" textAnchor="middle">
                    {formatDistance(frac * maxRangeM, unit)}
                  </text>
                </g>
              );
            })}

            <g filter="url(#bg-bokeh-blur)" opacity={0.8}>
              <rect x={586} y={76} width={22} height={108} fill="#334155" />
              <rect x={612} y={56} width={28} height={128} fill="#475569" />
              <circle cx={596} cy={68} r={14} fill="#065f46" />
              <circle cx={632} cy={104} r={18} fill="#047857" />
              <circle cx={605} cy={52} r={5} fill="#fbbf24" />
              <circle cx={628} cy={72} r={4} fill="#38bdf8" />
            </g>

            <polygon
              points={`${trackStartX},112 ${trackStartX + trackWidth},${112 - raySpanY} ${trackStartX + trackWidth},${112 + raySpanY}`}
              fill="rgba(56, 189, 248, 0.12)"
              stroke="rgba(56, 189, 248, 0.5)"
              strokeWidth="1.2"
            />

            <rect
              x={nearX}
              y={26}
              width={Math.max(4, farX - nearX)}
              height={166}
              fill="rgba(52, 211, 153, 0.22)"
              stroke="#34d399"
              strokeWidth="1.5"
            />

            {metrics.hyperfocal_m <= maxRangeM && (
              <g>
                <line x1={hyperX} y1={24} x2={hyperX} y2={192} stroke="#a78bfa" strokeDasharray="4 3" strokeWidth="1.5" />
                <text x={hyperX} y={16} fill="#c4b5fd" fontSize="10" textAnchor="middle">
                  H {formatDistance(metrics.hyperfocal_m, unit)}
                </text>
              </g>
            )}

            <g>
              <rect x={22} y={92} width={44} height={40} rx={5} fill="#1e293b" stroke="#f59e0b" strokeWidth="1.8" />
              <rect x={30} y={84} width={18} height={8} rx={2} fill="#f59e0b" />
              <rect x={66} y={98} width={22} height={28} rx={3} fill="#475569" stroke="#cbd5e1" strokeWidth="1.2" />
              <line x1={74} y1={98} x2={74} y2={126} stroke="#94a3b8" strokeWidth="1" />
              <circle cx={42} cy={112} r={9} fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            </g>

            <line x1={trackStartX} y1={184} x2={644} y2={184} stroke="#334155" strokeWidth="2" />

            <g
              onPointerDown={(e) => {
                e.stopPropagation();
                setDraggingSubject(true);
                (e.currentTarget as SVGGElement).setPointerCapture?.(e.pointerId);
              }}
              style={{ cursor: "ew-resize" }}
            >
              <line x1={subX} y1={34} x2={subX} y2={184} stroke="#fbbf24" strokeWidth="2.5" />
              <circle cx={subX} cy={96} r={11} fill="#fbbf24" />
              <rect x={subX - 9} y={109} width={18} height={36} rx={5} fill="#fbbf24" />
              <rect x={subX - 8} y={145} width={6} height={28} rx={2} fill="#f59e0b" />
              <rect x={subX + 2} y={145} width={6} height={28} rx={2} fill="#f59e0b" />
              <rect x={subX - 42} y={4} width={84} height={18} rx={9} fill="#f59e0b" />
              <text x={subX} y={16} fill="#0b0e14" fontSize="10" textAnchor="middle" fontWeight="bold">
                ↔ {formatDistance(camera.subject_distance_m, unit)}
              </text>
            </g>

            <text x={nearX} y={188} fill="#6ee7b7" fontSize="10" textAnchor={farX - nearX < 95 ? "end" : "middle"}>
              Near {formatDistance(metrics.near_limit_m, unit)}
            </text>
            <text x={farX} y={farX - nearX < 95 ? 201 : 188} fill="#6ee7b7" fontSize="10" textAnchor={farX - nearX < 95 ? "start" : "end"}>
              Far {formatDistance(metrics.far_limit_m, unit)}
            </text>
          </svg>

          {/* Live Viewfinder Bokeh Preview (inspired by jherr/depth-of-field) */}
          <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[var(--border-subtle)] pt-3">
            <div className="relative h-28 w-56 shrink-0 overflow-hidden rounded-md border border-[#2C2C2E] bg-[#0A0A0A]">
              {/* Background city/practical bokeh lights whose blur scales live with optics */}
              <div
                className="pointer-events-none absolute inset-0 transition-all duration-150"
                style={{
                  filter: `blur(${Math.max(0.4, bgBlurStdDev * 1.45).toFixed(1)}px)`,
                  opacity: 0.9,
                }}
              >
                <div className="absolute bottom-0 left-3 h-16 w-8 bg-[#1E222A]" />
                <div className="absolute bottom-0 left-14 h-24 w-10 bg-[#272B35]" />
                <div className="absolute bottom-0 right-10 h-20 w-9 bg-[#1E222A]" />
                <div className="absolute bottom-0 right-2 h-14 w-7 bg-[#272B35]" />
                <span className="absolute left-8 top-6 h-5 w-5 rounded-full bg-[#FDB833]/80" />
                <span className="absolute left-20 top-4 h-7 w-7 rounded-full bg-[#F5F5F7]/50" />
                <span className="absolute right-12 top-7 h-6 w-6 rounded-full bg-[#FDB833]/70" />
                <span className="absolute right-5 top-11 h-4 w-4 rounded-full bg-[#FF453A]/65" />
                <span className="absolute left-12 top-14 h-3.5 w-3.5 rounded-full bg-[#F5F5F7]/45" />
              </div>

              {/* Crisp in-focus Subject silhouette */}
              <div className="relative z-10 flex h-full items-end justify-center pb-0">
                <svg viewBox="0 0 60 80" className="h-24 w-16 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                  <circle cx="30" cy="22" r="11" fill="#0F1012" stroke="#FDB833" strokeWidth="1.2" />
                  <path
                    d="M12 80 C12 52 18 39 30 39 C42 39 48 52 48 80 Z"
                    fill="#0F1012"
                    stroke="#FDB833"
                    strokeWidth="1.2"
                  />
                </svg>
              </div>

              {/* Frame HUD overlay */}
              <div className="pointer-events-none absolute left-2 top-1.5 font-mono text-[8.5px] uppercase tracking-wider text-[#F5F5F7]/80">
                VIEWFINDER · {camera.focal_length_mm}MM T{camera.aperture_f.toFixed(1)}
              </div>
              <div className="pointer-events-none absolute bottom-1.5 right-2 font-mono text-[8.5px] text-[#FDB833]">
                {bgBlurStdDev < 0.8 ? "DEEP FOCUS" : bgBlurStdDev < 3.2 ? "MEDIUM BOKEH" : "CREAMY BOKEH"}
              </div>
            </div>

            <div className="min-w-[180px] flex-1 space-y-1 text-[11px]">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#FDB833]">
                Live Monitor Bokeh Simulation
              </p>
              <p className="text-[var(--text-secondary)]">
                Drag the subject or switch lens/T-stop above to preview background separation in real time.
              </p>
              <p className="font-mono text-[10px] text-[var(--text-muted)]">
                Focus: <strong className="text-[#F5F5F7]">{formatDistance(camera.subject_distance_m, unit)}</strong> · Blur:{" "}
                <strong className="text-[#FDB833]">{Math.max(0.4, bgBlurStdDev * 1.45).toFixed(1)}px</strong> ·{" "}
                {metrics.far_limit_m === null ? "Hyperfocal ∞" : `DoF ${formatDistance(metrics.total_dof_m, unit)}`}
              </p>
            </div>
          </div>
        </div>

        {/* Precision Optical Telemetry */}
        <div className="flex flex-col justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5 text-[var(--text-xs)] tabular-nums lg:col-span-3">
          <div className="grid grid-cols-2 gap-x-3 gap-y-3">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.nearLimit")}</span>
              <p className="mt-0.5 text-[var(--text-base)] font-semibold text-[var(--text-primary)]">
                {formatDistance(metrics.near_limit_m, unit)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.farLimit")}</span>
              <p className="mt-0.5 text-[var(--text-base)] font-semibold text-[var(--text-primary)]">
                {formatDistance(metrics.far_limit_m, unit)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.totalDof")}</span>
              <p className="mt-0.5 text-[var(--text-base)] font-semibold text-[var(--accent-amber)]">
                {formatDistance(metrics.total_dof_m, unit)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.hyperfocal")}</span>
              <p className="mt-0.5 text-[var(--text-base)] font-semibold text-[var(--text-primary)]">
                {formatDistance(metrics.hyperfocal_m, unit)}
              </p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.fovH")}</span>
              <p className="mt-0.5 font-semibold">{metrics.fov_horizontal_deg}°</p>
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">{t("optics.coc")}</span>
              <p className="mt-0.5 font-semibold">{metrics.coc_mm} mm</p>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
            <span>Blur {bgBlurStdDev.toFixed(1)}px</span>
            <span>35mm Eq {metrics.equiv_35mm_mm}mm</span>
          </div>
        </div>
      </div>

      {/* Quick Camera & Lens Presets Bar */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[var(--text-xs)] font-semibold text-[var(--text-muted)]">{t("optics.quickPresets")}:</span>
        {DOF_QUICK_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() =>
              onChange({
                sensor_key: preset.sensor_key,
                focal_length_mm: preset.focal_length_mm,
                aperture_f: preset.aperture_f,
                subject_distance_m: preset.subject_distance_m,
              })
            }
            className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--text-xs)] hover:border-[var(--accent-amber)]"
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* 4 Optical Control Cards Below Graphic */}
      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
          <span className="text-[var(--text-xs)] font-semibold text-[var(--text-secondary)]">{t("optics.sensor")}</span>
          <select
            aria-label={t("optics.sensor")}
            value={camera.sensor_key}
            onChange={(e) => onChange({ sensor_key: e.target.value })}
            className="mt-2 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-xs)]"
          >
            {Object.values(SENSOR_PRESETS).map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>

          {camera.sensor_key === "custom" && (
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[var(--text-xs)]">
              <input
                type="number"
                min={2}
                max={100}
                step={0.1}
                aria-label="Custom Sensor Width mm"
                value={camera.custom_width_mm ?? 24}
                onChange={(e) => onChange({ custom_width_mm: Number(e.target.value) })}
                placeholder="W mm"
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
              />
              <input
                type="number"
                min={2}
                max={100}
                step={0.1}
                aria-label="Custom Sensor Height mm"
                value={camera.custom_height_mm ?? 16}
                onChange={(e) => onChange({ custom_height_mm: Number(e.target.value) })}
                placeholder="H mm"
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
              />
            </div>
          )}

          <p className="mt-1.5 text-[var(--text-xs)] text-[var(--text-muted)]">
            {t("optics.equiv35mm")}: <strong className="text-[var(--text-primary)]">{metrics.equiv_35mm_mm}mm</strong> ({metrics.crop_factor}×)
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
          <div className="flex justify-between text-[var(--text-xs)] font-semibold">
            <span>{t("optics.focalLength")}</span>
            <span className="text-[var(--accent-amber)]">{camera.focal_length_mm}mm</span>
          </div>
          <input
            aria-label={t("optics.focalLength")}
            type="range"
            min={10}
            max={150}
            step={1}
            value={camera.focal_length_mm}
            onChange={(e) => onChange({ focal_length_mm: Number(e.target.value) })}
            className="mt-2 w-full accent-amber-500"
          />
          <div className="mt-2 flex flex-wrap gap-1">
            {PRIME_FOCALS.map((mm) => (
              <button
                key={mm}
                type="button"
                onClick={() => onChange({ focal_length_mm: mm })}
                className={`rounded px-1.5 py-0.5 text-[var(--text-xs)] ${
                  camera.focal_length_mm === mm ? "pc-btn-primary" : "border border-[var(--border-strong)] text-[var(--text-secondary)]"
                }`}
              >
                {mm}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
          <div className="flex justify-between text-[var(--text-xs)] font-semibold">
            <span>{t("optics.aperture")}</span>
            <span className="text-[var(--accent-sky)]">f/{camera.aperture_f}</span>
          </div>
          <input
            aria-label={t("optics.aperture")}
            type="range"
            min={1.4}
            max={22}
            step={0.1}
            value={camera.aperture_f}
            onChange={(e) => onChange({ aperture_f: Number(e.target.value) })}
            className="mt-2 w-full accent-sky-400"
          />
          <div className="mt-2 flex flex-wrap gap-1">
            {T_STOPS.map((stop) => (
              <button
                key={stop}
                type="button"
                onClick={() => onChange({ aperture_f: stop })}
                className={`rounded px-1.5 py-0.5 text-[var(--text-xs)] ${
                  Math.abs(camera.aperture_f - stop) < 0.05 ? "pc-btn-primary" : "border border-[var(--border-strong)] text-[var(--text-secondary)]"
                }`}
              >
                {stop}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
          <div className="flex justify-between text-[var(--text-xs)] font-semibold">
            <span>{t("optics.subjectDistance")}</span>
            <span className="text-[var(--accent-emerald)]">{formatDistance(camera.subject_distance_m, unit)}</span>
          </div>
          <input
            aria-label={t("optics.subjectDistance")}
            type="range"
            min={0.6}
            max={25}
            step={0.1}
            value={camera.subject_distance_m}
            onChange={(e) => onChange({ subject_distance_m: Number(e.target.value) })}
            className="mt-2 w-full accent-emerald-400"
          />
          <p className="mt-2 inline-flex items-center gap-1 text-[var(--text-xs)] text-[var(--text-muted)]">
            <MoveHorizontal className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            {t("optics.dragSubjectHint")}
          </p>
        </div>
      </div>
    </div>
  );
}
