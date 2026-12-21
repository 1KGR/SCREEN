import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

type Phase = "idle" | "frame" | "shutter" | "rec" | "slash" | "logo";

interface DirectorFrameHeroProps {
  /** Path to exact transparent logo in /public */
  logoSrc?: string;
  onEnterStudio?: () => void;
}

// ---------------------------------------------------------------------------
// Precision Cinema Audio (Mechanical Shutter, Dual-Tone REC, Sub-Bass Impact)
// ---------------------------------------------------------------------------
function playCinemaAudio(
  kind: "shutter" | "rec" | "impact",
  ctx: AudioContext | null,
  muted: boolean
) {
  if (!ctx || muted || ctx.state === "suspended") return;
  const now = ctx.currentTime;

  if (kind === "shutter") {
    [0, 0.042].forEach((offset, idx) => {
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.009));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(idx === 0 ? 1850 : 3200, now + offset);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.3 : 0.22, now + offset);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now + offset);
    });
  }

  if (kind === "rec") {
    [1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.06, now + idx * 0.08 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.12);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.14);
    });
  }

  if (kind === "impact") {
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    subGain.gain.setValueAtTime(0.28, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.52);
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
        playCinemaAudio("shutter", ctx, muted);
      }, 550),
      window.setTimeout(() => {
        setPhase("rec");
        playCinemaAudio("rec", ctx, muted);
      }, 740),
      window.setTimeout(() => {
        setPhase("slash");
        playCinemaAudio("impact", ctx, muted);
      }, 1220),
      window.setTimeout(() => {
        setPhase("logo");
      }, 1520)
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || (e.key === "Enter" && phase === "logo")) {
        onEnterStudio?.();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onEnterStudio, phase]);

  const tcSec = String(Math.floor(frameCount / 24)).padStart(2, "0");
  const tcFrm = String(frameCount % 24).padStart(2, "0");

  const isFrameVisible = phase !== "idle";
  const isRec = phase === "rec" || phase === "slash" || phase === "logo";
  const isSlash = phase === "slash";
  const isLogo = phase === "logo";

  return (
    <section
      onPointerMove={(e) => {
        if (!isLogo) return;
        const r = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width - 0.5;
        const ny = (e.clientY - r.top) / r.height - 0.5;
        setTilt({ x: -ny * 10, y: nx * 12 });
      }}
      onPointerLeave={() => setTilt({ x: 0, y: 0 })}
      className="fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#06080B] px-6 py-6 text-[#F2EFE9]"
    >
      <style>{`
        @keyframes slashWipe {
          0% { clip-path: inset(0 100% 0 0); opacity: 0.95; }
          100% { clip-path: inset(0 0% 0 0); opacity: 1; }
        }
        @keyframes slashRule {
          0% { transform: translate(110px, -110px) scaleY(0.15); opacity: 0; }
          35% { opacity: 1; }
          100% { transform: translate(-110px, 110px) scaleY(1); opacity: 0; }
        }
        @keyframes irisReveal {
          0% { clip-path: inset(12% 18% 12% 18% round 10px); filter: brightness(1.18); }
          100% { clip-path: inset(0% 0% 0% 0% round 0px); filter: brightness(1); }
        }
      `}</style>

      {/* Precision 2.39:1 Letterbox Matte Bars (open smoothly on reveal) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 top-0 z-10 border-b border-[#141922] bg-black transition-all duration-700 ease-out ${
          isLogo ? "h-0 opacity-0" : "h-7 opacity-95 sm:h-10"
        }`}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-x-0 bottom-0 z-10 border-t border-[#141922] bg-black transition-all duration-700 ease-out ${
          isLogo ? "h-0 opacity-0" : "h-7 opacity-95 sm:h-10"
        }`}
      />

      {/* Top Studio Hardware Bar */}
      <header className="z-20 flex w-full max-w-6xl items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#E5A93B]">
            Dr.Screenplay · Studio
          </span>
          <span className="hidden items-center gap-1.5 rounded border border-[#1C222B] bg-[#0C0F14] px-2 py-0.5 font-mono text-[10px] text-[#8E98A8] sm:inline-flex">
            <span className={`h-1.5 w-1.5 rounded-full ${isLogo ? "bg-[#38B2AC]" : "bg-[#E05A4F]"}`} />
            {phase === "frame"
              ? "01 · FRAME LOCK"
              : phase === "shutter"
              ? "02 · SHUTTER"
              : phase === "rec"
              ? "03 · ROLLING"
              : phase === "slash"
              ? "04 · CUT"
              : "05 · READY"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label="Toggle audio"
            className="rounded-md border border-[#1C222B] bg-[#0C0F14] p-2 text-[#8E98A8] transition hover:border-[#2E3746] hover:text-[#F2EFE9]"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={runIntro}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1C222B] bg-[#0C0F14] px-3 py-1.5 text-xs text-[#F2EFE9] transition hover:border-[#E5A93B]/60"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#E5A93B]" />
            Replay Take
          </button>
          <button
            type="button"
            onClick={onEnterStudio}
            className="rounded-md border border-[#1C222B] bg-[#0C0F14] px-3 py-1.5 text-xs text-[#8E98A8] transition hover:border-[#38B2AC] hover:text-[#F2EFE9]"
          >
            Skip →
          </button>
        </div>
      </header>

      {/* Subtle Mechanical Shutter Exposure Flash (No neon wash) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-30 bg-[#F2EFE9] transition-opacity duration-75 ${
          phase === "shutter" ? "opacity-25" : "opacity-0"
        }`}
      />

      {/* Center Stage: Precision Optical Viewfinder -> Exact Logo Reveal */}
      <div className="relative z-10 flex h-[280px] w-full max-w-[520px] items-center justify-center sm:h-[320px]">
        {/* ARRI-style Top Telemetry */}
        <div
          className={`pointer-events-none absolute inset-x-4 -top-2 flex items-center justify-between font-mono text-[10px] tracking-wider transition-opacity duration-300 ${
            isRec ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[#E11D2E]" />
            <span className="font-semibold text-[#E11D2E]">REC</span>
            <span className="text-[#8E98A8]">00:00:{tcSec}:{tcFrm}</span>
          </div>
          <span className="text-[#8E98A8]">24 FPS · 35MM T1.4 · 2.39:1</span>
        </div>

        {/* Phase 1–3: Precision Hairline Viewfinder Frame */}
        <div
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-all duration-500 ease-out ${
            isFrameVisible && !isLogo
              ? "scale-100 opacity-100"
              : isLogo
              ? "scale-95 opacity-0"
              : "scale-110 opacity-0"
          }`}
        >
          <div
            className={`relative h-[196px] w-[340px] rounded-xl border border-[#2A3342] bg-[#090C10]/60 transition-transform duration-500 ${
              phase === "frame" ? "scale-105" : "scale-100"
            }`}
          >
            {/* Corner Registration Marks */}
            <span className="absolute left-3.5 top-3.5 h-6 w-6 border-l-2 border-t-2 border-[#E5A93B]" />
            <span className="absolute right-3.5 top-3.5 h-6 w-6 border-r-2 border-t-2 border-[#E5A93B]" />
            <span className="absolute bottom-3.5 left-3.5 h-6 w-6 border-b-2 border-l-2 border-[#E5A93B]" />
            <span className="absolute bottom-3.5 right-3.5 h-6 w-6 border-b-2 border-r-2 border-[#E5A93B]" />

            {/* Subtle Focus Crosshair */}
            <span className="absolute left-1/2 top-1/2 h-3.5 w-px -translate-x-1/2 -translate-y-1/2 bg-[#38B2AC]/75" />
            <span className="absolute left-1/2 top-1/2 h-px w-3.5 -translate-x-1/2 -translate-y-1/2 bg-[#38B2AC]/75" />

            {/* Focus Distance Tick Strip */}
            <div className="absolute bottom-2.5 inset-x-10 flex items-center justify-between font-mono text-[9px] text-[#5B6678]">
              <span>1.5M</span>
              <span className="text-[#38B2AC]">∞ LOCKED</span>
              <span>ISO 800</span>
            </div>
          </div>
        </div>

        {/* Phase 4: Clean Diagonal Editorial Cut Line (Matches Logo Red Slash) */}
        {isSlash && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center"
          >
            <div
              className="h-[240px] w-[3px] rotate-[34deg] bg-[#E11D2E]"
              style={{ animation: "slashRule 0.32s cubic-bezier(0.22, 1, 0.36, 1) forwards" }}
            />
          </div>
        )}

        {/* Phase 5: Exact Logo — Clean Iris Reveal + Subtle 3D Tilt (Zero Neon Glow) */}
        <div
          style={{
            transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
              isLogo ? 1 : 0.94
            })`,
            animation: isLogo ? "irisReveal 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards" : undefined,
          }}
          className={`relative flex items-center justify-center transition-opacity duration-300 ease-out will-change-transform ${
            isLogo ? "opacity-100" : "opacity-0"
          }`}
        >
          <img
            src={logoSrc}
            alt="Dr.Screenplay"
            draggable={false}
            className="h-[200px] w-auto select-none object-contain sm:h-[235px]"
          />
        </div>
      </div>

      {/* Bottom Editorial Lockup & Clean Flat Primary CTA */}
      <div
        className={`z-20 flex max-w-2xl flex-col items-center text-center transition-all duration-500 ease-out ${
          isLogo ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <p className="font-script text-[11px] uppercase tracking-[0.26em] text-[#38B2AC]">
          Write · Analyze · Direct
        </p>
        <h1 className="font-hero-headline mt-2 text-2xl text-[#F2EFE9] sm:text-4xl">
          From Raw Treatment to Shooting-Ready Bound Script.
        </h1>
        <p className="font-script mt-2.5 max-w-xl text-xs leading-relaxed text-[#8E98A8] sm:text-sm">
          English, Tamil &amp; Tanglish screenplay intelligence, PulseArc diagnostics, and 3D optical pre-vis in one focused studio.
        </p>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            onClick={onEnterStudio}
            className="font-script inline-flex items-center gap-2 rounded-md bg-[#E5A93B] px-6 py-2.5 text-sm font-semibold text-[#06080B] transition hover:brightness-105"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Enter Studio
          </button>
        </div>
      </div>
    </section>
  );
};

export default DirectorFrameHero;
