import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

type Phase = "idle" | "frame" | "shutter" | "rec" | "thunder" | "logo";

interface DirectorFrameHeroProps {
  /** Path to your exact logo in /public */
  logoSrc?: string;
  onEnterStudio?: () => void;
}

// ---------------------------------------------------------------------------
// Web Audio SFX: Shutter Snap, REC Beep, Thunder Crack + Sub-Bass
// ---------------------------------------------------------------------------
function playSfx(
  kind: "shutter" | "rec" | "thunder",
  ctx: AudioContext | null,
  muted: boolean
) {
  if (!ctx || muted || ctx.state === "suspended") return;
  const now = ctx.currentTime;

  if (kind === "shutter") {
    [0, 0.045].forEach((offset, idx) => {
      const len = Math.floor(ctx.sampleRate * 0.05);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(idx === 0 ? 1900 : 3400, now + offset);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.35 : 0.25, now + offset);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now + offset);
    });
  }

  if (kind === "rec") {
    [1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.085);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.085 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.085 + 0.13);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.085);
      osc.stop(now + idx * 0.085 + 0.15);
    });
  }

  if (kind === "thunder") {
    const len = Math.floor(ctx.sampleRate * 1.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.9) * (t < 0.05 ? 1 : 0.45);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1600, now);
    lp.frequency.exponentialRampToValueAtTime(70, now + 1.25);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
    noise.connect(lp).connect(gain).connect(ctx.destination);
    noise.start(now);

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(90, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.6);
    subGain.gain.setValueAtTime(0.32, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.68);
  }
}

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  logoSrc = "/logo-dark.png",
  onEnterStudio,
}) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [muted, setMuted] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [frameCount, setFrameCount] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const getAudioCtx = () => {
    if (typeof window === "undefined") return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
    if (audioCtxRef.current.state === "suspended") {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  const runIntro = useCallback(() => {
    clearTimers();
    const ctx = getAudioCtx();
    setPhase("frame");

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase("shutter");
        playSfx("shutter", ctx, muted);
      }, 750),
      window.setTimeout(() => {
        setPhase("rec");
        playSfx("rec", ctx, muted);
      }, 950),
      window.setTimeout(() => {
        setPhase("thunder");
        playSfx("thunder", ctx, muted);
      }, 1600),
      window.setTimeout(() => {
        setPhase("logo");
      }, 2050)
    );
  }, [muted]);

  useEffect(() => {
    runIntro();
    return clearTimers;
  }, [runIntro]);

  useEffect(() => {
    const id = window.setInterval(() => setFrameCount((f) => (f + 1) % 2400), 42);
    return () => window.clearInterval(id);
  }, []);

  const tcSec = String(Math.floor(frameCount / 24)).padStart(2, "0");
  const tcFrm = String(frameCount % 24).padStart(2, "0");

  const isFrameVisible = phase !== "idle";
  const isRec = phase === "rec" || phase === "thunder" || phase === "logo";
  const isThunder = phase === "thunder";
  const isLogo = phase === "logo";

  return (
    <section
      onPointerMove={(e) => {
        if (!isLogo) return;
        const r = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        setTilt({ x: -ny * 14, y: nx * 18 });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      className={`fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#06080B] px-6 py-8 text-[#F2EFE9] ${
        isThunder ? "animate-[shake_0.22s_ease-in-out_2]" : ""
      }`}
    >
      <style>{`
        @keyframes shake {
          0%, 100% { transform: translate(0, 0); }
          25% { transform: translate(-5px, 3px); }
          50% { transform: translate(5px, -4px); }
          75% { transform: translate(-3px, -2px); }
        }
        @keyframes sheenSweep {
          0% { transform: translateX(-140%) skewX(-28deg); opacity: 0; }
          30% { opacity: 0.7; }
          100% { transform: translateX(220%) skewX(-28deg); opacity: 0; }
        }
      `}</style>

      {/* Anamorphic 2.39:1 Letterbox Matte Bars (open up on logo reveal) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 bg-black transition-all duration-700 ${
          isLogo ? "h-0 opacity-0" : "h-8 opacity-90 sm:h-12"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 bg-black transition-all duration-700 ${
          isLogo ? "h-0 opacity-0" : "h-8 opacity-90 sm:h-12"
        }`}
      />

      {/* Top Studio Bar */}
      <div className="z-20 flex w-full max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#E5A93B]">
            Dr.Screenplay · Studio
          </span>
          <span className="hidden items-center gap-1.5 rounded border border-[#1C222B] bg-[#0C0F14] px-2 py-0.5 font-mono text-[10px] text-[#8E98A8] sm:inline-flex">
            <span className={`h-1.5 w-1.5 rounded-full ${isLogo ? "bg-[#38B2AC]" : "bg-[#E05A4F] animate-pulse"}`} />
            {phase === "frame"
              ? "01 · FRAME"
              : phase === "shutter"
              ? "02 · SHUTTER"
              : phase === "rec"
              ? "03 · ROLLING"
              : phase === "thunder"
              ? "04 · STRIKE"
              : "05 · READY"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Toggle audio"
            className="rounded-lg border border-[#1E2530] bg-[#0C0F14] p-2 text-[#8E98A8] hover:border-[#E5A93B]/60 hover:text-[#F2EFE9]"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={runIntro}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2530] bg-[#0C0F14] px-3 py-2 text-xs text-[#F2EFE9] hover:border-[#E5A93B]/60"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#E5A93B]" />
            Replay Take
          </button>
          <button
            type="button"
            onClick={onEnterStudio}
            className="rounded-lg border border-[#1E2530] bg-[#0C0F14] px-3 py-2 text-xs text-[#8E98A8] transition hover:border-[#38B2AC] hover:text-[#F2EFE9]"
          >
            Skip →
          </button>
        </div>
      </div>

      {/* Shutter & Thunder Impact Flash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-30 transition-opacity duration-100 ${
          phase === "shutter"
            ? "bg-white opacity-70"
            : isThunder
            ? "bg-[#E11D2E] opacity-25"
            : "opacity-0"
        }`}
      />

      {/* Center Stage: Outer Frame -> Thunder -> Exact Logo Transformation */}
      <div className="relative z-10 flex h-[340px] w-full max-w-[540px] items-center justify-center sm:h-[380px]">
        {/* REC HUD */}
        <div
          className={`pointer-events-none absolute inset-x-2 -top-4 flex items-center justify-between font-mono text-[11px] transition-opacity duration-300 ${
            isRec ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E11D2E]" />
            <span className="font-semibold text-[#E11D2E]">REC</span>
            <span className="text-[#8E98A8]">00:00:{tcSec}:{tcFrm}</span>
          </div>
          <span className="text-[#8E98A8]">24 FPS · 35mm T1.4</span>
        </div>

        {/* Phase 1–3: Director's Hands Framing -> Camera Viewfinder Frame */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-300 ${
            isFrameVisible && !isLogo
              ? "scale-100 opacity-100"
              : isLogo
              ? "scale-105 opacity-0"
              : "scale-125 opacity-0"
          }`}
        >
          {/* Left & Right Framing Hands Brackets (slide inward during framing) */}
          <svg
            viewBox="0 0 420 260"
            aria-hidden="true"
            className={`absolute h-[240px] w-[390px] transition-all duration-500 ${
              phase === "frame" ? "scale-100 opacity-90" : "scale-95 opacity-25"
            }`}
          >
            <path
              d="M 28 96 L 28 32 L 96 32 M 28 164 L 28 228 L 96 228"
              fill="none"
              stroke="#E5A93B"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 392 96 L 392 32 L 324 32 M 392 164 L 392 228 L 324 228"
              fill="none"
              stroke="#E5A93B"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          <div className="relative h-[220px] w-[350px] rounded-2xl border-[3px] border-[#E6E2D8]/85 shadow-[0_0_24px_rgba(230,226,216,0.18)]">
            <span className="absolute left-4 top-4 h-7 w-7 border-l-[3px] border-t-[3px] border-[#E6E2D8]" />
            <span className="absolute right-4 top-4 h-7 w-7 border-r-[3px] border-t-[3px] border-[#E6E2D8]" />
            <span className="absolute bottom-4 left-4 h-7 w-7 border-b-[3px] border-l-[3px] border-[#E6E2D8]" />
            <span className="absolute bottom-4 right-4 h-7 w-7 border-b-[3px] border-r-[3px] border-[#E6E2D8]" />
            {/* Center Crosshair Reticle + Optical Telemetry */}
            <span className="absolute left-1/2 top-1/2 h-4 w-[1px] -translate-x-1/2 -translate-y-1/2 bg-[#38B2AC]/70" />
            <span className="absolute left-1/2 top-1/2 h-[1px] w-4 -translate-x-1/2 -translate-y-1/2 bg-[#38B2AC]/70" />
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 font-mono text-[9px] tracking-[0.2em] text-[#8E98A8]">
              180° · ISO 800 · 2.39:1
            </span>
          </div>
        </div>

        {/* Phase 4: Diagonal Thunder Bolt (Aligned to Exact Red Slash Angle of Logo) */}
        <svg
          viewBox="0 0 400 320"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-20 h-full w-full transition-opacity duration-100 ${
            isThunder ? "opacity-100" : "opacity-0"
          }`}
        >
          <defs>
            <filter id="boltGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>
          <polyline
            points="278,10 232,96 254,114 198,162 214,178 156,248 168,262 122,312"
            fill="none"
            stroke="#E11D2E"
            strokeWidth="12"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#boltGlow)"
          />
          <polyline
            points="278,10 232,96 254,114 198,162 214,178 156,248 168,262 122,312"
            fill="none"
            stroke="#FFF7E0"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>

        {/* Phase 5: YOUR EXACT LOGO (Zero Distortion, 3D Parallax + Metallic Sheen) */}
        <div
          style={{
            transform: `perspective(1000px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
              isLogo ? 1 : isThunder ? 0.92 : 0.85
            })`,
          }}
          className={`relative overflow-hidden transition-all duration-300 ease-out will-change-transform ${
            isLogo ? "opacity-100" : "opacity-0"
          }`}
        >
          <img
            src={logoSrc}
            alt="Dr.Screenplay"
            draggable={false}
            className="h-[250px] w-auto select-none rounded-2xl object-contain drop-shadow-[0_0_32px_rgba(225,29,46,0.32)] sm:h-[290px]"
          />
          {isLogo && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
              style={{ animation: "sheenSweep 1.1s ease-out forwards" }}
            />
          )}
        </div>
      </div>

      {/* Bottom Reveal Copy & Enter Studio CTA */}
      <div
        className={`z-20 flex max-w-2xl flex-col items-center text-center transition-all duration-500 ${
          isLogo ? "translate-y-0 opacity-100" : "translate-y-5 opacity-0"
        }`}
      >
        <p className="font-script text-[11px] uppercase tracking-[0.22em] text-[#38B2AC]">
          Write · Analyze · Direct
        </p>
        <h1 className="font-hero-headline mt-2 text-3xl text-[#F2EFE9] sm:text-5xl">
          From Raw Treatment to Shooting-Ready Bound Script.
        </h1>
        <p className="font-script mt-3 text-sm text-[#8E98A8]">
          English, Tamil &amp; Tanglish screenplay intelligence, PulseArc diagnostics, and 3D optical pre-vis in one OLED studio.
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={onEnterStudio}
            className="font-script inline-flex items-center gap-2 rounded-lg bg-[#E5A93B] px-6 py-3 text-sm font-semibold text-[#06080B] shadow-[0_0_28px_rgba(229,169,59,0.28)] transition hover:brightness-110"
          >
            <Play className="h-4 w-4 fill-current" />
            Enter Studio
          </button>
        </div>
      </div>
    </section>
  );
};

export default DirectorFrameHero;
