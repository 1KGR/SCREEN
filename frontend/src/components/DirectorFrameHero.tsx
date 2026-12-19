import React, { useCallback, useEffect, useRef, useState } from "react";

type Phase = "idle" | "framing" | "shutter" | "rec" | "thunder" | "revealed";

interface DirectorFrameHeroProps {
  logoSrc?: string;
  onEnterStudio?: () => void;
}

/** Synthesizes shutter snap, REC tone, and thunder burst via Web Audio API. */
function playSequenceAudio(phase: Exclude<Phase, "idle" | "revealed">, ctx: AudioContext) {
  const now = ctx.currentTime;

  if (phase === "shutter") {
    const len = Math.floor(ctx.sampleRate * 0.09);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.018));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2200, now);
    noise.connect(filter).connect(ctx.destination);
    noise.start(now);
  }

  if (phase === "rec") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  if (phase === "thunder") {
    const len = Math.floor(ctx.sampleRate * 1.1);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 2.2);
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(520, now);
    lowpass.frequency.exponentialRampToValueAtTime(75, now + 1.0);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    src.connect(lowpass).connect(gain).connect(ctx.destination);
    src.start(now);
  }
}

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  logoSrc = "/logo-dark.png",
  onEnterStudio,
}) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const ensureAudio = () => {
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

  const runSequence = useCallback(() => {
    clearTimers();
    const ctx = ensureAudio();

    setPhase("framing");

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase("shutter");
        if (ctx) playSequenceAudio("shutter", ctx);
      }, 650),
      window.setTimeout(() => {
        setPhase("rec");
        if (ctx) playSequenceAudio("rec", ctx);
      }, 1050),
      window.setTimeout(() => {
        setPhase("thunder");
        if (ctx) playSequenceAudio("thunder", ctx);
      }, 1650),
      window.setTimeout(() => {
        setPhase("revealed");
      }, 2250),
    );
  }, []);

  useEffect(() => {
    runSequence();
    return clearTimers;
  }, [runSequence]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - r.left) / r.width - 0.5;
    const ny = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ x: -ny * 18, y: nx * 22 });
  };

  const isFramed = phase !== "idle";
  const isCam = phase === "rec" || phase === "thunder" || phase === "revealed";
  const isRevealed = phase === "revealed";

  return (
    <section
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ x: 0, y: 0 })}
      className="fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#06080B] px-6 text-[#F2EFE9]"
    >
      {/* Subtle OLED grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(to right, #1E2530 1px, transparent 1px), linear-gradient(to bottom, #1E2530 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Shutter flash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-[#F2EFE9] transition-opacity duration-150 ${
          phase === "shutter" ? "opacity-70" : "opacity-0"
        }`}
      />

      {/* Thunder bolt SVG across the frame */}
      <svg
        viewBox="0 0 1200 600"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-150 ${
          phase === "thunder" ? "opacity-100" : "opacity-0"
        }`}
      >
        <polyline
          points="620,0 565,175 655,205 535,365 640,395 575,600"
          fill="none"
          stroke="#E5A93B"
          strokeWidth="6"
          strokeLinejoin="miter"
        />
        <polyline
          points="620,0 565,175 655,205 535,365 640,395 575,600"
          fill="none"
          stroke="#38B2AC"
          strokeWidth="2"
          opacity="0.85"
        />
      </svg>

      {/* Director hand-frame -> REC viewfinder */}
      <div
        className={`relative flex h-[320px] w-full max-w-[560px] items-center justify-center transition-all duration-500 ${
          isFramed ? "scale-100 opacity-100" : "scale-125 opacity-0"
        }`}
      >
        {/* Corner brackets */}
        <span className="absolute left-0 top-0 h-9 w-9 border-l-2 border-t-2 border-[#E5A93B]" />
        <span className="absolute right-0 top-0 h-9 w-9 border-r-2 border-t-2 border-[#E5A93B]" />
        <span className="absolute bottom-0 left-0 h-9 w-9 border-b-2 border-l-2 border-[#E5A93B]" />
        <span className="absolute bottom-0 right-0 h-9 w-9 border-b-2 border-r-2 border-[#E5A93B]" />

        {/* REC HUD */}
        <div
          className={`absolute left-4 top-3 flex items-center gap-2 font-mono text-xs transition-opacity duration-300 ${
            isCam ? "opacity-100" : "opacity-0"
          }`}
        >
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E05A4F]" />
          <span className="text-[#E05A4F]">REC</span>
          <span className="text-[#8E98A8]">24 FPS</span>
        </div>

        {/* 3D tilted logo */}
        <div
          style={{
            transform: `perspective(900px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg) scale(${
              isRevealed ? 1 : 0.78
            })`,
          }}
          className="transition-transform duration-300 ease-out will-change-transform"
        >
          <img
            src={logoSrc}
            alt="Dr.Screenplay"
            className="max-h-[210px] w-auto select-none rounded-2xl drop-shadow-[0_0_36px_rgba(229,169,59,0.28)]"
          />
        </div>
      </div>

      {/* Headline & CTAs */}
      <div
        className={`mt-6 flex flex-col items-center text-center transition-all duration-500 ${
          isRevealed ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <h1 className="font-serif text-3xl tracking-tight text-[#F2EFE9] sm:text-5xl">
          Dr.Screenplay
        </h1>
        <p className="mt-2 max-w-xl text-sm text-[#8E98A8]">
          Write · Analyze · Direct — from raw Tamil, Tanglish, or English treatments to shooting-ready scripts.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onEnterStudio}
            className="rounded-lg bg-[#E5A93B] px-5 py-2.5 text-sm font-semibold text-[#06080B] transition hover:brightness-110"
          >
            Enter Studio
          </button>
          <button
            type="button"
            onClick={runSequence}
            className="rounded-lg border border-[#1E2530] bg-[#0C0F14] px-4 py-2.5 text-sm text-[#F2EFE9] transition hover:border-[#E5A93B]/60"
          >
            Replay Take + Audio
          </button>
          {!isRevealed && (
            <button
              type="button"
              onClick={() => {
                clearTimers();
                setPhase("revealed");
              }}
              className="text-xs text-[#8E98A8] underline hover:text-[#F2EFE9]"
            >
              Skip Intro
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
