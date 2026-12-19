import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, RoundedBox } from "@react-three/drei";

type Phase = "iris" | "shutter" | "rec" | "slash" | "revealed";

interface DirectorFrameHeroProps {
  onEnterStudio?: () => void;
}

/** Crisp, restrained Web Audio SFX: mechanical shutter click, subtle REC tone, low cinematic sub-boom. */
function playStudioAudio(phase: Exclude<Phase, "iris" | "revealed">, ctx: AudioContext) {
  if (ctx.state === "suspended") return;
  const now = ctx.currentTime;

  if (phase === "shutter") {
    const len = Math.floor(ctx.sampleRate * 0.065);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2600, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.35, now);
    src.connect(bp).connect(gain).connect(ctx.destination);
    src.start(now);
  }

  if (phase === "rec") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  if (phase === "slash") {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.65);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.72);
  }
}

/** Brushed titanium/chrome 3D extruded [ < / > ] mark with crimson diagonal slash. */
const Logo3DMark: React.FC<{
  phase: Phase;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ phase, mouseRef }) => {
  const rootRef = useRef<THREE.Group>(null);
  const slashRef = useRef<THREE.Mesh>(null);

  const { leftGeo, rightGeo } = useMemo(() => {
    const opts: THREE.ExtrudeGeometryOptions = {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.03,
      bevelSegments: 4,
    };

    const l = new THREE.Shape();
    l.moveTo(0.26, 0.7);
    l.lineTo(-0.58, 0.15);
    l.lineTo(-0.58, -0.11);
    l.lineTo(0.05, -0.55);
    l.lineTo(0.23, -0.36);
    l.lineTo(-0.25, 0.02);
    l.lineTo(0.4, 0.44);
    l.closePath();

    const r = new THREE.Shape();
    r.moveTo(-0.26, -0.7);
    r.lineTo(0.58, -0.15);
    r.lineTo(0.58, 0.11);
    r.lineTo(-0.05, 0.55);
    r.lineTo(-0.23, 0.36);
    r.lineTo(0.25, -0.02);
    r.lineTo(-0.4, -0.44);
    r.closePath();

    return {
      leftGeo: new THREE.ExtrudeGeometry(l, opts),
      rightGeo: new THREE.ExtrudeGeometry(r, opts),
    };
  }, []);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (!rootRef.current) return;

    const targetY = mouseRef.current.x * 0.36 + Math.sin(t * 0.65) * 0.05;
    const targetX = -mouseRef.current.y * 0.22 + Math.cos(t * 0.55) * 0.03;
    const targetScale = phase === "revealed" ? 1 : phase === "slash" ? 0.94 : 0.78;

    rootRef.current.rotation.y = THREE.MathUtils.lerp(rootRef.current.rotation.y, targetY, 0.08);
    rootRef.current.rotation.x = THREE.MathUtils.lerp(rootRef.current.rotation.x, targetX, 0.08);
    rootRef.current.scale.setScalar(THREE.MathUtils.lerp(rootRef.current.scale.x, targetScale, 0.12));

    if (slashRef.current) {
      const mat = slashRef.current.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = phase === "slash" ? 2.2 : 0.45 + Math.sin(t * 2) * 0.1;
    }
  });

  const metal = {
    color: "#EAE6DE",
    metalness: 0.9,
    roughness: 0.18,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  };

  return (
    <group ref={rootRef}>
      <RoundedBox args={[0.16, 1.98, 0.22]} radius={0.04} position={[-1.9, 0, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>
      <RoundedBox args={[1.48, 0.16, 0.22]} radius={0.04} position={[-1.24, 0.91, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>
      <RoundedBox args={[1.08, 0.16, 0.22]} radius={0.04} position={[-1.44, -0.91, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>

      <RoundedBox args={[0.16, 1.98, 0.22]} radius={0.04} position={[1.9, 0, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>
      <RoundedBox args={[1.08, 0.16, 0.22]} radius={0.04} position={[1.44, 0.91, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>
      <RoundedBox args={[1.48, 0.16, 0.22]} radius={0.04} position={[1.24, -0.91, 0]}>
        <meshPhysicalMaterial {...metal} />
      </RoundedBox>

      <mesh geometry={leftGeo} position={[-0.35, 0.04, -0.05]}>
        <meshPhysicalMaterial {...metal} />
      </mesh>
      <mesh geometry={rightGeo} position={[0.35, -0.04, -0.05]}>
        <meshPhysicalMaterial {...metal} />
      </mesh>

      <RoundedBox
        ref={slashRef}
        args={[0.14, 2.85, 0.26]}
        radius={0.03}
        position={[0, 0, 0.06]}
        rotation={[0, 0, -0.56]}
      >
        <meshPhysicalMaterial
          color="#DC2626"
          emissive="#EF4444"
          emissiveIntensity={0.45}
          metalness={0.35}
          roughness={0.16}
          clearcoat={1}
        />
      </RoundedBox>
    </group>
  );
};

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({ onEnterStudio }) => {
  const [phase, setPhase] = useState<Phase>("iris");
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
    if (audioCtxRef.current.state === "suspended") void audioCtxRef.current.resume();
    return audioCtxRef.current;
  }, []);

  const runSequence = useCallback(
    (withAudio = false) => {
      clearTimers();
      const ctx = withAudio ? ensureAudio() : audioCtxRef.current;
      setPhase("iris");

      timersRef.current.push(
        window.setTimeout(() => {
          setPhase("shutter");
          if (ctx) playStudioAudio("shutter", ctx);
        }, 450),
        window.setTimeout(() => {
          setPhase("rec");
          if (ctx) playStudioAudio("rec", ctx);
        }, 800),
        window.setTimeout(() => {
          setPhase("slash");
          if (ctx) playStudioAudio("slash", ctx);
        }, 1250),
        window.setTimeout(() => {
          setPhase("revealed");
        }, 1750),
      );
    },
    [ensureAudio],
  );

  useEffect(() => {
    runSequence(false);
    return clearTimers;
  }, [runSequence]);

  const isCam = phase === "rec" || phase === "slash" || phase === "revealed";
  const isRevealed = phase === "revealed";

  return (
    <section
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mouseRef.current = {
          x: (e.clientX - r.left) / r.width - 0.5,
          y: (e.clientY - r.top) / r.height - 0.5,
        };
      }}
      className="fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[#06080B] px-6 text-[#F2EFE9]"
    >
      {/* Subtle radial studio spotlight (no noisy grid or fake flashes) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 44%, rgba(229,169,59,0.09) 0%, rgba(6,8,11,0.96) 62%, #06080B 100%)",
        }}
      />

      {/* Clean Diagonal Light Sweep on Slash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute h-[520px] w-[2px] rotate-[32deg] bg-gradient-to-b from-transparent via-[#EF4444] to-transparent blur-[1px] transition-opacity duration-300 ${
          phase === "slash" ? "opacity-90" : "opacity-0"
        }`}
      />

      {/* Minimalist Viewfinder Stage + True 3D Logo */}
      <div className="relative flex h-[280px] w-full max-w-[520px] items-center justify-center">
        <div
          className={`pointer-events-none absolute inset-2 transition-all duration-500 ${
            isCam ? "scale-100 opacity-100" : "scale-105 opacity-30"
          }`}
        >
          <span className="absolute left-0 top-0 h-6 w-6 border-l border-t border-[#E5A93B]/80" />
          <span className="absolute right-0 top-0 h-6 w-6 border-r border-t border-[#E5A93B]/80" />
          <span className="absolute bottom-0 left-0 h-6 w-6 border-b border-l border-[#E5A93B]/80" />
          <span className="absolute bottom-0 right-0 h-6 w-6 border-b border-r border-[#E5A93B]/80" />
          <div className="absolute left-3 top-2.5 flex items-center gap-1.5 font-mono text-[10px] tracking-widest text-[#8E98A8]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E05A4F]" />
            <span className="text-[#E05A4F]">REC</span> · 24 FPS
          </div>
          <div className="absolute right-3 top-2.5 font-mono text-[10px] tracking-widest text-[#8E98A8]">
            35MM ANAMORPHIC
          </div>
        </div>

        <div className="h-[250px] w-full">
          <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 5.1], fov: 36 }} gl={{ alpha: true }}>
            <ambientLight intensity={0.45} />
            <directionalLight position={[4, 5, 5]} intensity={1.9} color="#F2EFE9" />
            <pointLight position={[-4, 2, 3]} intensity={2.0} color="#E5A93B" />
            <pointLight position={[4, -2, 3]} intensity={1.3} color="#38B2AC" />
            <Suspense fallback={null}>
              <Environment resolution={128}>
                <Lightformer form="rect" intensity={2.5} position={[0, 4, 3]} scale={[8, 2, 1]} color="#FFF5E0" />
                <Lightformer form="rect" intensity={1.4} position={[-5, 0, 2]} scale={[2, 6, 1]} color="#E5A93B" />
              </Environment>
              <Logo3DMark phase={phase} mouseRef={mouseRef} />
            </Suspense>
          </Canvas>
        </div>
      </div>

      {/* Editorial Typography & Clean Action */}
      <div
        className={`mt-4 flex flex-col items-center text-center transition-all duration-500 ${
          isRevealed ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
        }`}
      >
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-[#F2EFE9] sm:text-5xl">
          Dr.Screenplay
        </h1>
        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-[#8E98A8]">
          The quiet workspace where a raw idea becomes a formatted screenplay, shot list, and bound production script.
        </p>

        <div className="mt-7 flex items-center gap-4">
          <button
            type="button"
            onClick={onEnterStudio}
            className="rounded-lg bg-[#E5A93B] px-6 py-2.5 text-sm font-semibold text-[#06080B] transition hover:brightness-110"
          >
            Enter Studio
          </button>
          <button
            type="button"
            onClick={() => runSequence(true)}
            className="text-xs font-medium text-[#8E98A8] underline-offset-4 hover:text-[#F2EFE9] hover:underline"
          >
            Replay with Audio
          </button>
        </div>
      </div>
    </section>
  );
};
