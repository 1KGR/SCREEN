import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";

type Phase = "idle" | "framing" | "shutter" | "rec" | "thunder" | "revealed";

interface DirectorFrameHeroProps {
  logoSrc?: string;
  onEnterStudio?: () => void;
}

/** Synthesizes mechanical shutter snap, REC beep, and sub-bass thunder burst via Web Audio API. */
function playSequenceAudio(phase: Exclude<Phase, "idle" | "revealed">, ctx: AudioContext) {
  if (ctx.state === "suspended") return;
  const now = ctx.currentTime;

  if (phase === "shutter") {
    const len = Math.floor(ctx.sampleRate * 0.11);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.016));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2400, now);
    filter.Q.setValueAtTime(1.8, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    noise.connect(filter).connect(gain).connect(ctx.destination);
    noise.start(now);
  }

  if (phase === "rec") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(980, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  if (phase === "thunder") {
    const len = Math.floor(ctx.sampleRate * 1.25);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const crack = i < ctx.sampleRate * 0.08 ? 1.0 : 0.65;
      const env = Math.pow(1 - i / len, 1.9) * crack;
      data[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(780, now);
    lowpass.frequency.exponentialRampToValueAtTime(68, now + 1.15);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    src.connect(lowpass).connect(gain).connect(ctx.destination);
    src.start(now);
  }
}

/** True 3D Textured Extruded Dr.Screenplay Logo ([ < / > ]) with brushed chrome & crimson slash. */
const Logo3DMesh: React.FC<{
  phase: Phase;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ phase, mouseRef }) => {
  const rootRef = useRef<THREE.Group>(null);
  const slashRef = useRef<THREE.Mesh>(null);

  // Extrude 3D metallic "<" and ">" chevrons matching the Dr.Screenplay mark
  const { leftChevronGeo, rightChevronGeo } = useMemo(() => {
    const extrudeSettings: THREE.ExtrudeGeometryOptions = {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.035,
      bevelSegments: 4,
    };

    const leftShape = new THREE.Shape();
    leftShape.moveTo(0.28, 0.72);
    leftShape.lineTo(-0.62, 0.16);
    leftShape.lineTo(-0.62, -0.12);
    leftShape.lineTo(0.05, -0.58);
    leftShape.lineTo(0.24, -0.38);
    leftShape.lineTo(-0.28, 0.02);
    leftShape.lineTo(0.42, 0.46);
    leftShape.closePath();

    const rightShape = new THREE.Shape();
    rightShape.moveTo(-0.28, -0.72);
    rightShape.lineTo(0.62, -0.16);
    rightShape.lineTo(0.62, 0.12);
    rightShape.lineTo(-0.05, 0.58);
    rightShape.lineTo(-0.24, 0.38);
    rightShape.lineTo(0.28, -0.02);
    rightShape.lineTo(-0.42, -0.46);
    rightShape.closePath();

    return {
      leftChevronGeo: new THREE.ExtrudeGeometry(leftShape, extrudeSettings),
      rightChevronGeo: new THREE.ExtrudeGeometry(rightShape, extrudeSettings),
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!rootRef.current) return;

    const targetRotY = mouseRef.current.x * 0.42 + Math.sin(t * 0.8) * 0.06;
    const targetRotX = -mouseRef.current.y * 0.28 + Math.cos(t * 0.7) * 0.04;
    const targetScale = phase === "revealed" ? 1 : phase === "thunder" ? 0.92 : 0.72;

    rootRef.current.rotation.y = THREE.MathUtils.lerp(rootRef.current.rotation.y, targetRotY, 0.08);
    rootRef.current.rotation.x = THREE.MathUtils.lerp(rootRef.current.rotation.x, targetRotX, 0.08);
    rootRef.current.position.y = Math.sin(t * 1.4) * 0.06;
    rootRef.current.scale.setScalar(THREE.MathUtils.lerp(rootRef.current.scale.x, targetScale, 0.12));

    if (slashRef.current) {
      const mat = slashRef.current.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = phase === "thunder" ? 2.6 : 0.65 + Math.sin(t * 2.5) * 0.15;
    }
  });

  const chromeProps = {
    color: "#E8E4DC",
    metalness: 0.88,
    roughness: 0.2,
    clearcoat: 0.85,
    clearcoatRoughness: 0.15,
  };

  return (
    <group ref={rootRef}>
      {/* Left Outer Cinema Frame Bracket [ */}
      <RoundedBox args={[0.18, 2.05, 0.24]} radius={0.05} position={[-1.95, 0, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>
      <RoundedBox args={[1.55, 0.18, 0.24]} radius={0.05} position={[-1.26, 0.94, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>
      <RoundedBox args={[1.15, 0.18, 0.24]} radius={0.05} position={[-1.46, -0.94, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>

      {/* Right Outer Cinema Frame Bracket ] */}
      <RoundedBox args={[0.18, 2.05, 0.24]} radius={0.05} position={[1.95, 0, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>
      <RoundedBox args={[1.15, 0.18, 0.24]} radius={0.05} position={[1.46, 0.94, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>
      <RoundedBox args={[1.55, 0.18, 0.24]} radius={0.05} position={[1.26, -0.94, 0]}>
        <meshPhysicalMaterial {...chromeProps} />
      </RoundedBox>

      {/* 4 Inner Viewfinder L-Brackets */}
      {[
        [-1.56, 0.56, 1, 1],
        [1.56, 0.56, -1, 1],
        [-1.56, -0.56, 1, -1],
        [1.56, -0.56, -1, -1],
      ].map(([x, y, sx, sy], i) => (
        <group key={i} position={[x, y, 0.04]}>
          <RoundedBox args={[0.42, 0.09, 0.18]} radius={0.02} position={[sx * 0.16, sy * 0.16, 0]}>
            <meshPhysicalMaterial color="#CFC9BE" metalness={0.82} roughness={0.26} />
          </RoundedBox>
          <RoundedBox args={[0.09, 0.42, 0.18]} radius={0.02} position={[-sx * 0.01, 0, 0]}>
            <meshPhysicalMaterial color="#CFC9BE" metalness={0.82} roughness={0.26} />
          </RoundedBox>
        </group>
      ))}

      {/* Center Extruded 3D '<' and '>' Ribbons */}
      <mesh geometry={leftChevronGeo} position={[-0.36, 0.04, -0.06]}>
        <meshPhysicalMaterial {...chromeProps} />
      </mesh>
      <mesh geometry={rightChevronGeo} position={[0.36, -0.04, -0.06]}>
        <meshPhysicalMaterial {...chromeProps} />
      </mesh>

      {/* Iconic Crimson Red Diagonal Slash '/' Formed by the Thunder Strike */}
      <RoundedBox
        ref={slashRef}
        args={[0.15, 2.95, 0.28]}
        radius={0.04}
        position={[0, 0, 0.06]}
        rotation={[0, 0, -0.56]}
      >
        <meshPhysicalMaterial
          color="#DC2626"
          emissive="#EF4444"
          emissiveIntensity={0.7}
          metalness={0.35}
          roughness={0.18}
          clearcoat={1}
        />
      </RoundedBox>
    </group>
  );
};

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  onEnterStudio,
}) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const mouseRef = useRef({ x: 0, y: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  const ensureAudio = useCallback(() => {
    if (typeof window === "undefined") return null;
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
    if (audioCtxRef.current.state === "suspended") {
      void audioCtxRef.current.resume().then(() => setAudioUnlocked(true));
    } else {
      setAudioUnlocked(true);
    }
    return audioCtxRef.current;
  }, []);

  const runSequence = useCallback(
    (fromUserGesture = false) => {
      clearTimers();
      const ctx = fromUserGesture ? ensureAudio() : audioCtxRef.current;

      setPhase("framing");

      timersRef.current.push(
        window.setTimeout(() => {
          setPhase("shutter");
          if (ctx) playSequenceAudio("shutter", ctx);
        }, 750),
        window.setTimeout(() => {
          setPhase("rec");
          if (ctx) playSequenceAudio("rec", ctx);
        }, 1150),
        window.setTimeout(() => {
          setPhase("thunder");
          if (ctx) playSequenceAudio("thunder", ctx);
        }, 1800),
        window.setTimeout(() => {
          setPhase("revealed");
        }, 2450),
      );
    },
    [ensureAudio],
  );

  useEffect(() => {
    runSequence(false);
    return clearTimers;
  }, [runSequence]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    mouseRef.current = {
      x: (e.clientX - r.left) / r.width - 0.5,
      y: (e.clientY - r.top) / r.height - 0.5,
    };
  };

  const isHandsVisible = phase === "framing" || phase === "shutter";
  const isCamHud = phase === "rec" || phase === "thunder" || phase === "revealed";
  const is3DLogo = phase === "thunder" || phase === "revealed";
  const isRevealed = phase === "revealed";

  return (
    <section
      onMouseMove={handleMouseMove}
      onClick={() => {
        if (!audioUnlocked) ensureAudio();
      }}
      className="fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#06080B] px-6 text-[#F2EFE9]"
    >
      {/* Subtle OLED Studio Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, #1E2530 1px, transparent 1px), linear-gradient(to bottom, #1E2530 1px, transparent 1px)",
          backgroundSize: "48px 48px",
        }}
      />

      {/* Phase 2: Optical Shutter Flash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 bg-[#F2EFE9] transition-opacity duration-150 ${
          phase === "shutter" ? "opacity-80" : "opacity-0"
        }`}
      />

      {/* Phase 4: Diagonal Crimson & Gold Thunder Strike Across Frame Center */}
      <svg
        viewBox="0 0 1200 600"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 h-full w-full transition-opacity duration-150 ${
          phase === "thunder" ? "opacity-100" : "opacity-0"
        }`}
      >
        <polyline
          points="730,0 645,175 680,195 575,355 615,375 470,600"
          fill="none"
          stroke="#EF4444"
          strokeWidth="10"
          strokeLinejoin="miter"
        />
        <polyline
          points="730,0 645,175 680,195 575,355 615,375 470,600"
          fill="none"
          stroke="#E5A93B"
          strokeWidth="3.5"
          opacity="0.95"
        />
      </svg>

      {/* Main Director Frame -> Camera Viewfinder -> 3D Logo Stage */}
      <div className="relative flex h-[340px] w-full max-w-[600px] items-center justify-center">
        {/* Phase 1: Director's Hands Framing Silhouette (morphs out on REC) */}
        <svg
          viewBox="0 0 600 340"
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 h-full w-full transition-all duration-500 ${
            isHandsVisible ? "scale-100 opacity-100" : "scale-110 opacity-0"
          }`}
        >
          {/* Left Director Hand (Thumb right, Index up) */}
          <g
            className="transition-transform duration-500"
            style={{ transform: phase === "idle" ? "translateX(-60px)" : "translateX(0px)" }}
          >
            <path
              d="M72 245 L72 95 C72 80 94 80 94 95 L94 210 L175 210 C190 210 190 232 175 232 L92 232 L92 255 C92 268 72 268 72 245 Z"
              fill="#151A22"
              stroke="#E5A93B"
              strokeWidth="2.5"
            />
          </g>
          {/* Right Director Hand (Thumb left, Index down) */}
          <g
            className="transition-transform duration-500"
            style={{ transform: phase === "idle" ? "translateX(60px)" : "translateX(0px)" }}
          >
            <path
              d="M528 95 L528 245 C528 260 506 260 506 245 L506 130 L425 130 C410 130 410 108 425 108 L508 108 L508 85 C508 72 528 72 528 95 Z"
              fill="#151A22"
              stroke="#E5A93B"
              strokeWidth="2.5"
            />
          </g>
        </svg>

        {/* Phase 3+: Actual Camera Viewfinder Frame + REC HUD */}
        <div
          className={`pointer-events-none absolute inset-4 transition-all duration-500 ${
            isCamHud ? "scale-100 opacity-100" : "scale-95 opacity-0"
          }`}
        >
          <span className="absolute left-0 top-0 h-9 w-9 border-l-2 border-t-2 border-[#E5A93B]" />
          <span className="absolute right-0 top-0 h-9 w-9 border-r-2 border-t-2 border-[#E5A93B]" />
          <span className="absolute bottom-0 left-0 h-9 w-9 border-b-2 border-l-2 border-[#E5A93B]" />
          <span className="absolute bottom-0 right-0 h-9 w-9 border-b-2 border-r-2 border-[#E5A93B]" />

          {/* REC 24 FPS HUD */}
          <div className="absolute left-4 top-3 flex items-center gap-2 font-mono text-xs">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E05A4F]" />
            <span className="font-bold text-[#E05A4F]">REC</span>
            <span className="text-[#8E98A8]">24 FPS · 35MM</span>
          </div>
          <div className="absolute right-4 top-3 font-mono text-[11px] text-[#8E98A8]">
            00:00:01:24
          </div>
        </div>

        {/* Phase 4-5: True 3D Textured Animated Logo Canvas */}
        <div
          className={`h-[300px] w-full transition-all duration-500 ${
            is3DLogo ? "scale-100 opacity-100" : "scale-75 opacity-0"
          }`}
        >
          <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 5.2], fov: 38 }} gl={{ alpha: true }}>
            <ambientLight intensity={0.45} />
            <directionalLight position={[4, 5, 5]} intensity={1.8} color="#F2EFE9" />
            <pointLight position={[-4, 2, 3]} intensity={2.2} color="#E5A93B" />
            <pointLight position={[4, -2, 3]} intensity={1.6} color="#38B2AC" />
            <Suspense fallback={null}>
              <Environment resolution={128}>
                <Lightformer form="rect" intensity={2.4} position={[0, 4, 3]} scale={[8, 2, 1]} color="#FFF5E0" />
                <Lightformer form="rect" intensity={1.4} position={[-5, 0, 2]} scale={[2, 6, 1]} color="#E5A93B" />
                <Lightformer form="rect" intensity={1.2} position={[5, 0, 2]} scale={[2, 6, 1]} color="#38B2AC" />
              </Environment>
              <Logo3DMesh phase={phase} mouseRef={mouseRef} />
            </Suspense>
          </Canvas>
        </div>
      </div>

      {/* Headline & CTAs */}
      <div
        className={`mt-4 flex flex-col items-center text-center transition-all duration-500 ${
          isRevealed ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
        }`}
      >
        <span className="mb-1.5 rounded-full border border-[#E5A93B]/40 bg-[#E5A93B]/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#E5A93B]">
          Cinema Pre-Production &amp; Story OS
        </span>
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
            className="rounded-lg bg-[#E5A93B] px-5 py-2.5 text-sm font-semibold text-[#06080B] shadow-lg transition hover:brightness-110"
          >
            Enter Studio
          </button>
          <button
            type="button"
            onClick={() => runSequence(true)}
            className="rounded-lg border border-[#1E2530] bg-[#0C0F14] px-4 py-2.5 text-sm text-[#F2EFE9] transition hover:border-[#E5A93B]/60"
          >
            🔊 Replay Take + Audio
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
