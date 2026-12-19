import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, RoundedBox, Sparkles } from "@react-three/drei";
import { Play, RotateCcw, Volume2, VolumeX } from "lucide-react";

type Phase = "idle" | "framing" | "shutter" | "rec" | "thunder" | "revealed";

interface DirectorFrameHeroProps {
  onEnterStudio?: () => void;
}

// ---------------------------------------------------------------------------
// 1. Studio Web Audio Synthesizer (Shutter, REC Beep, Sub-Bass Thunder)
// ---------------------------------------------------------------------------

function playCinemaSfx(
  kind: "shutter" | "rec" | "thunder",
  ctx: AudioContext | null,
  muted: boolean
) {
  if (!ctx || muted || ctx.state === "suspended") return;
  const now = ctx.currentTime;

  if (kind === "shutter") {
    // Two-stage mechanical mirror slap + curtain snap
    [0, 0.045].forEach((offset, idx) => {
      const len = Math.floor(ctx.sampleRate * 0.055);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.01));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(idx === 0 ? 1800 : 3200, now + offset);
      filter.Q.setValueAtTime(1.4, now + offset);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.35 : 0.28, now + offset);
      src.connect(filter).connect(gain).connect(ctx.destination);
      src.start(now + offset);
    });
  }

  if (kind === "rec") {
    // Crisp cinema camera dual-tone REC beep
    [1046.5, 1318.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.09 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.14);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.16);
    });
  }

  if (kind === "thunder") {
    // Crack transient + deep sub-bass rumble
    const len = Math.floor(ctx.sampleRate * 1.45);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const crack = t < 0.06 ? 1.0 : 0.45;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 1.8) * crack;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.setValueAtTime(1400, now);
    lowpass.frequency.exponentialRampToValueAtTime(68, now + 1.35);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);

    noise.connect(lowpass).connect(gain).connect(ctx.destination);
    noise.start(now);

    // Sub-bass impact drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(92, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.65);
    subGain.gain.setValueAtTime(0.35, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.72);
  }
}

// ---------------------------------------------------------------------------
// 2. Sculpted 3D Director's Framing Hands (L-Gesture)
// ---------------------------------------------------------------------------

const DirectorHand3D: React.FC<{ side: "left" | "right"; phase: Phase }> = ({
  side,
  phase,
}) => {
  const ref = useRef<THREE.Group>(null);
  const dir = side === "left" ? -1 : 1;

  useFrame((_, delta) => {
    if (!ref.current) return;
    const isFraming = phase === "framing" || phase === "shutter";
    const targetX = isFraming ? dir * 1.95 : dir * 5.2;
    const targetY = isFraming ? (side === "left" ? -0.15 : 0.15) : -0.6;
    const targetRotZ = isFraming ? 0 : dir * 0.35;

    const s = Math.min(1, delta * 6.5);
    ref.current.position.x = THREE.MathUtils.lerp(ref.current.position.x, targetX, s);
    ref.current.position.y = THREE.MathUtils.lerp(ref.current.position.y, targetY, s);
    ref.current.rotation.z = THREE.MathUtils.lerp(ref.current.rotation.z, targetRotZ, s);
  });

  const skinMat = (
    <meshPhysicalMaterial
      color="#2A2624"
      roughness={0.55}
      metalness={0.12}
      clearcoat={0.18}
    />
  );

  return (
    <group ref={ref} position={[dir * 5.2, -0.6, 0.45]}>
      {/* Palm */}
      <RoundedBox args={[0.72, 0.82, 0.28]} radius={0.12} position={[dir * 0.45, -0.35, 0]}>
        {skinMat}
      </RoundedBox>
      {/* Extended Index Finger (Vertical Frame Edge) */}
      <mesh position={[dir * 0.15, 0.48, 0]}>
        <capsuleGeometry args={[0.105, 0.82, 8, 16]} />
        {skinMat}
      </mesh>
      {/* Extended Thumb (Horizontal Frame Edge) */}
      <mesh position={[-dir * 0.28, -0.42, 0.04]} rotation={[0, 0, Math.PI / 2]}>
        <capsuleGeometry args={[0.115, 0.72, 8, 16]} />
        {skinMat}
      </mesh>
      {/* Curled Fingers */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          position={[dir * (0.42 + i * 0.14), -0.05 - i * 0.14, 0.16]}
          rotation={[0.4, 0, 0]}
        >
          <capsuleGeometry args={[0.09, 0.28, 6, 12]} />
          {skinMat}
        </mesh>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------------------
// 3. 3D Volumetric Diagonal Lightning Bolt
// ---------------------------------------------------------------------------

const LightningStrike3D: React.FC<{ active: boolean }> = ({ active }) => {
  const groupRef = useRef<THREE.Group>(null);

  const segments = useMemo(() => {
    const pts = [
      new THREE.Vector3(1.15, 2.55, 0.6),
      new THREE.Vector3(0.68, 1.55, 0.65),
      new THREE.Vector3(0.86, 1.2, 0.62),
      new THREE.Vector3(0.22, 0.35, 0.68),
      new THREE.Vector3(-0.08, -0.1, 0.64),
      new THREE.Vector3(-0.58, -1.1, 0.66),
      new THREE.Vector3(-0.42, -1.42, 0.62),
      new THREE.Vector3(-1.12, -2.55, 0.6),
    ];

    return pts.slice(0, -1).map((a, idx) => {
      const b = pts[idx + 1];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const dir = b.clone().sub(a);
      const len = dir.length();
      const quat = new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        dir.clone().normalize()
      );
      return { mid, len, quat };
    });
  }, []);

  useFrame((state) => {
    if (!groupRef.current) return;
    groupRef.current.visible = active;
    if (active) {
      const flicker = Math.sin(state.clock.elapsedTime * 85) > -0.35 ? 1 : 0.35;
      groupRef.current.scale.set(flicker, 1, flicker);
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      {segments.map((seg, i) => (
        <group key={i} position={seg.mid} quaternion={seg.quat}>
          <mesh>
            <cylinderGeometry args={[0.045, 0.045, seg.len + 0.04, 8]} />
            <meshStandardMaterial
              color="#FFF7D6"
              emissive="#E5A93B"
              emissiveIntensity={5}
            />
          </mesh>
          <mesh>
            <cylinderGeometry args={[0.11, 0.11, seg.len, 8]} />
            <meshStandardMaterial
              color="#E11D2E"
              emissive="#E11D2E"
              emissiveIntensity={2.8}
              transparent
              opacity={0.45}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------------------
// 4. True 3D Textured Dr.Screenplay Logo (Brushed Steel + Crimson Slash)
// ---------------------------------------------------------------------------

const DrScreenplayLogo3D: React.FC<{
  phase: Phase;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ phase, mouseRef }) => {
  const rootRef = useRef<THREE.Group>(null);
  const slashRef = useRef<THREE.Mesh>(null);

  const steelMat = (
    <meshPhysicalMaterial
      color="#E6E2D8"
      roughness={0.22}
      metalness={0.86}
      clearcoat={0.6}
      clearcoatRoughness={0.18}
    />
  );

  const goldBracketMat = (
    <meshPhysicalMaterial
      color="#E5A93B"
      roughness={0.25}
      metalness={0.9}
      clearcoat={0.5}
    />
  );

  useFrame((_, delta) => {
    if (!rootRef.current) return;
    const isRevealed = phase === "revealed";
    const isThunder = phase === "thunder";

    const targetScale = isRevealed ? 1 : isThunder ? 0.94 : 0.001;
    const targetRotX = isRevealed ? -mouseRef.current.y * 0.28 : 0;
    const targetRotY = isRevealed ? mouseRef.current.x * 0.42 : 0;

    const s = Math.min(1, delta * 9);
    const nextScale = THREE.MathUtils.lerp(rootRef.current.scale.x, targetScale, s);
    rootRef.current.scale.setScalar(nextScale);
    rootRef.current.rotation.x = THREE.MathUtils.lerp(
      rootRef.current.rotation.x,
      targetRotX,
      s
    );
    rootRef.current.rotation.y = THREE.MathUtils.lerp(
      rootRef.current.rotation.y,
      targetRotY,
      s
    );

    if (slashRef.current) {
      const mat = slashRef.current.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = THREE.MathUtils.lerp(
        mat.emissiveIntensity,
        isThunder ? 4.5 : 1.35,
        s
      );
    }
  });

  return (
    <Float speed={1.8} rotationIntensity={0.08} floatIntensity={0.22}>
      <group ref={rootRef} scale={0.001}>
        {/* Outer Brushed-Steel Cinema Frame (Split Top & Bottom by Slash) */}
        <RoundedBox args={[1.65, 0.16, 0.22]} radius={0.05} position={[-0.78, 0.95, 0]}>
          {steelMat}
        </RoundedBox>
        <RoundedBox args={[1.2, 0.16, 0.22]} radius={0.05} position={[1.02, 0.95, 0]}>
          {steelMat}
        </RoundedBox>
        <RoundedBox args={[1.2, 0.16, 0.22]} radius={0.05} position={[-1.02, -0.95, 0]}>
          {steelMat}
        </RoundedBox>
        <RoundedBox args={[1.65, 0.16, 0.22]} radius={0.05} position={[0.78, -0.95, 0]}>
          {steelMat}
        </RoundedBox>
        {/* Left & Right Vertical Rails */}
        <RoundedBox args={[0.16, 2.06, 0.22]} radius={0.05} position={[-1.56, 0, 0]}>
          {steelMat}
        </RoundedBox>
        <RoundedBox args={[0.16, 2.06, 0.22]} radius={0.05} position={[1.56, 0, 0]}>
          {steelMat}
        </RoundedBox>

        {/* Inner Viewfinder L-Brackets (Champagne Gold Accent) */}
        {[
          [-1.24, 0.62, 1, -1],
          [1.24, 0.62, -1, -1],
          [-1.24, -0.62, 1, 1],
          [1.24, -0.62, -1, 1],
        ].map(([x, y, sx, sy], idx) => (
          <group key={idx} position={[x, y, 0.04]}>
            <RoundedBox args={[0.36, 0.075, 0.14]} radius={0.02} position={[sx * 0.14, 0, 0]}>
              {goldBracketMat}
            </RoundedBox>
            <RoundedBox args={[0.075, 0.36, 0.14]} radius={0.02} position={[0, sy * 0.14, 0]}>
              {goldBracketMat}
            </RoundedBox>
          </group>
        ))}

        {/* Center 3D Sculpted "S" Ribbon (Upper Left & Lower Right Halves) */}
        <group position={[0, 0, 0.08]}>
          <RoundedBox args={[0.85, 0.16, 0.2]} radius={0.04} position={[-0.25, 0.44, 0]} rotation={[0, 0, 0.52]}>
            {steelMat}
          </RoundedBox>
          <RoundedBox args={[0.65, 0.16, 0.2]} radius={0.04} position={[-0.36, 0.08, 0.05]} rotation={[0, 0, -0.58]}>
            {steelMat}
          </RoundedBox>
          <RoundedBox args={[0.65, 0.16, 0.2]} radius={0.04} position={[0.36, -0.08, 0.05]} rotation={[0, 0, -0.58]}>
            {steelMat}
          </RoundedBox>
          <RoundedBox args={[0.85, 0.16, 0.2]} radius={0.04} position={[0.25, -0.44, 0]} rotation={[0, 0, 0.52]}>
            {steelMat}
          </RoundedBox>
        </group>

        {/* Iconic Emissive Crimson Diagonal Slash (Hardened from Lightning) */}
        <mesh ref={slashRef} position={[0, 0, 0.2]} rotation={[0, 0, -0.55]}>
          <boxGeometry args={[0.14, 3.15, 0.16]} />
          <meshStandardMaterial
            color="#E11D2E"
            emissive="#E11D2E"
            emissiveIntensity={1.4}
            roughness={0.2}
            metalness={0.4}
          />
        </mesh>
      </group>
    </Float>
  );
};

// ---------------------------------------------------------------------------
// 5. 3D Viewfinder Brackets + Camera Shake Rig
// ---------------------------------------------------------------------------

const CinemaStageScene: React.FC<{
  phase: Phase;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
}> = ({ phase, mouseRef }) => {
  const { camera } = useThree();
  const bracketsRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const shakeAmt = phase === "thunder" ? 0.14 : phase === "shutter" ? 0.05 : 0;
    const t = state.clock.elapsedTime;
    const targetCamX = shakeAmt ? Math.sin(t * 95) * shakeAmt : 0;
    const targetCamY = shakeAmt ? Math.cos(t * 110) * shakeAmt : 0;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, 0.35);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, 0.35);

    if (bracketsRef.current) {
      const showBrackets = phase === "rec" || phase === "thunder";
      const targetScale = showBrackets ? 1 : phase === "revealed" ? 1.28 : 1.5;
      const s = Math.min(1, delta * 7);
      bracketsRef.current.scale.setScalar(
        THREE.MathUtils.lerp(bracketsRef.current.scale.x, targetScale, s)
      );
      bracketsRef.current.visible = phase === "rec" || phase === "thunder";
    }
  });

  return (
    <>
      <ambientLight intensity={0.45} />
      <spotLight position={[4, 5, 6]} angle={0.45} penumbra={1} intensity={2.2} color="#F2EFE9" />
      <directionalLight position={[-4, 2, -2]} intensity={2.4} color="#E5A93B" />
      <directionalLight position={[4, -2, -2]} intensity={1.4} color="#38B2AC" />
      <pointLight
        position={[0, 0, 2]}
        intensity={phase === "thunder" ? 14 : 1.2}
        color={phase === "thunder" ? "#E5A93B" : "#E11D2E"}
      />

      <Environment resolution={128}>
        <Lightformer form="ring" intensity={2} color="#E5A93B" position={[-4, 3, -3]} scale={6} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.4} color="#38B2AC" position={[4, 1, 2]} scale={[5, 2, 1]} target={[0, 0, 0]} />
        <Lightformer form="circle" intensity={1.1} color="#F2EFE9" position={[0, 5, 3]} scale={4} target={[0, 0, 0]} />
      </Environment>

      <DirectorHand3D side="left" phase={phase} />
      <DirectorHand3D side="right" phase={phase} />

      <group ref={bracketsRef} visible={false}>
        {[
          [-2.0, 1.15, 1, -1],
          [2.0, 1.15, -1, -1],
          [-2.0, -1.15, 1, 1],
          [2.0, -1.15, -1, 1],
        ].map(([x, y, sx, sy], i) => (
          <group key={i} position={[x, y, 0.2]}>
            <mesh position={[sx * 0.22, 0, 0]}>
              <boxGeometry args={[0.48, 0.045, 0.06]} />
              <meshStandardMaterial color="#E5A93B" emissive="#E5A93B" emissiveIntensity={1.6} />
            </mesh>
            <mesh position={[0, sy * 0.22, 0]}>
              <boxGeometry args={[0.045, 0.48, 0.06]} />
              <meshStandardMaterial color="#E5A93B" emissive="#E5A93B" emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}
      </group>

      <LightningStrike3D active={phase === "thunder"} />
      <DrScreenplayLogo3D phase={phase} mouseRef={mouseRef} />

      <Sparkles
        count={phase === "thunder" ? 90 : 32}
        scale={[7, 4, 3]}
        size={phase === "thunder" ? 4 : 1.6}
        speed={phase === "thunder" ? 2.4 : 0.35}
        color={phase === "thunder" ? "#E5A93B" : "#8E98A8"}
      />
    </>
  );
};

// ---------------------------------------------------------------------------
// 6. Main Hero Component
// ---------------------------------------------------------------------------

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  onEnterStudio,
}) => {
  const [phase, setPhase] = useState<Phase>("idle");
  const [muted, setMuted] = useState(false);
  const [frameCount, setFrameCount] = useState(0);
  const mouseRef = useRef({ x: 0, y: 0 });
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

  const runTake = useCallback(() => {
    clearTimers();
    const ctx = getAudioCtx();
    setPhase("framing");

    timersRef.current.push(
      window.setTimeout(() => {
        setPhase("shutter");
        playCinemaSfx("shutter", ctx, muted);
      }, 1050),
      window.setTimeout(() => {
        setPhase("rec");
        playCinemaSfx("rec", ctx, muted);
      }, 1250),
      window.setTimeout(() => {
        setPhase("thunder");
        playCinemaSfx("thunder", ctx, muted);
      }, 2200),
      window.setTimeout(() => {
        setPhase("revealed");
      }, 2750)
    );
  }, [muted]);

  useEffect(() => {
    runTake();
    return clearTimers;
  }, [runTake]);

  useEffect(() => {
    const id = window.setInterval(() => setFrameCount((f) => (f + 1) % 2400), 42);
    return () => window.clearInterval(id);
  }, []);

  const tcSec = String(Math.floor(frameCount / 24)).padStart(2, "0");
  const tcFrm = String(frameCount % 24).padStart(2, "0");
  const showHud = phase === "rec" || phase === "thunder" || phase === "revealed";
  const isRevealed = phase === "revealed";

  return (
    <section
      onPointerMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mouseRef.current = {
          x: ((e.clientX - r.left) / r.width - 0.5) * 2,
          y: ((e.clientY - r.top) / r.height - 0.5) * 2,
        };
      }}
      className="fixed inset-0 z-50 flex min-h-screen w-full flex-col items-center justify-between overflow-hidden bg-[#06080B] px-6 py-8 text-[#F2EFE9]"
    >
      {/* Top Studio Bar */}
      <div className="z-20 flex w-full max-w-6xl items-center justify-between">
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-[#E5A93B]">
          Dr.Screenplay · Studio
        </span>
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
            onClick={runTake}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E2530] bg-[#0C0F14] px-3 py-2 text-xs text-[#F2EFE9] hover:border-[#E5A93B]/60"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#E5A93B]" />
            Replay Take
          </button>
        </div>
      </div>

      {/* Shutter & Thunder Flash Overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-30 transition-opacity duration-100 ${
          phase === "shutter"
            ? "bg-white opacity-75"
            : phase === "thunder"
            ? "bg-[#E5A93B] opacity-25"
            : "opacity-0"
        }`}
      />

      {/* Center 3D WebGL Stage */}
      <div className="relative z-10 h-[380px] w-full max-w-4xl sm:h-[440px]">
        <div
          className={`pointer-events-none absolute inset-x-4 top-2 z-20 flex items-center justify-between font-mono text-[11px] transition-opacity duration-300 ${
            showHud ? "opacity-100" : "opacity-0"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#E11D2E]" />
            <span className="font-semibold text-[#E11D2E]">REC</span>
            <span className="text-[#8E98A8]">00:00:{tcSec}:{tcFrm}</span>
          </div>
          <div className="text-[#8E98A8]">24 FPS · 35mm T1.4 · RAW</div>
        </div>

        <Canvas
          dpr={[1, 1.5]}
          camera={{ position: [0, 0, 5.2], fov: 38 }}
          gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        >
          <CinemaStageScene phase={phase} mouseRef={mouseRef} />
        </Canvas>
      </div>

      {/* Bottom Reveal Copy & CTAs */}
      <div
        className={`z-20 flex max-w-2xl flex-col items-center text-center transition-all duration-700 ${
          isRevealed ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"
        }`}
      >
        <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#38B2AC]">
          Write · Analyze · Direct
        </p>
        <h1 className="mt-2 font-serif text-3xl font-semibold tracking-tight text-[#F2EFE9] sm:text-5xl">
          From Raw Treatment to Shooting-Ready Bound Script.
        </h1>
        <p className="mt-3 text-sm text-[#8E98A8]">
          English, Tamil &amp; Tanglish screenplay intelligence, PulseArc diagnostics, and 3D optical pre-vis in one OLED studio.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onEnterStudio}
            className="inline-flex items-center gap-2 rounded-lg bg-[#E5A93B] px-6 py-3 text-sm font-semibold text-[#06080B] shadow-[0_0_28px_rgba(229,169,59,0.28)] transition hover:brightness-110"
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
