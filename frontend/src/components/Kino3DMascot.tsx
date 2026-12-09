import { Component, type ReactNode, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface MascotProps {
  accentHex: string;
  alertCount?: number;
  dragging?: boolean;
  size?: number;
}

class WebGLErrorBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { hasError: boolean }> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function KinoBotMesh({ accentHex, alertCount = 0, dragging = false }: Omit<MascotProps, "size">) {
  const rootRef = useRef<THREE.Group | null>(null);
  const haloRef = useRef<THREE.Group | null>(null);
  const eyeRef = useRef<THREE.Mesh | null>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (rootRef.current) {
      rootRef.current.position.y = Math.sin(t * 2.2) * 0.09;
      rootRef.current.rotation.y = Math.sin(t * 0.9) * (dragging ? 0.45 : 0.25);
      rootRef.current.rotation.z = dragging ? Math.sin(t * 8) * 0.08 : 0;
    }
    if (haloRef.current) {
      haloRef.current.rotation.y = t * (alertCount > 0 ? 2.4 : 1.1);
    }
    if (eyeRef.current) {
      const pulse = 1 + Math.sin(t * (alertCount > 0 ? 6 : 2.5)) * 0.08;
      eyeRef.current.scale.setScalar(pulse);
    }
  });

  const moodHex = alertCount > 0 ? "#f59e0b" : accentHex;

  return (
    <group ref={rootRef}>
      {/* Spinning Film-Reel Halo */}
      <group ref={haloRef} position={[0, 1.05, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.42, 0.05, 12, 28]} />
          <meshStandardMaterial color={moodHex} emissive={moodHex} emissiveIntensity={0.65} metalness={0.6} roughness={0.25} />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const ang = (i * Math.PI) / 2;
          return (
            <mesh key={i} position={[Math.cos(ang) * 0.42, 0, Math.sin(ang) * 0.42]}>
              <sphereGeometry args={[0.06, 12, 12]} />
              <meshStandardMaterial color="#f8fafc" emissive={moodHex} emissiveIntensity={0.4} />
            </mesh>
          );
        })}
      </group>

      {/* Stylized Owl / Cat Ears */}
      <mesh position={[-0.42, 0.62, 0]} rotation={[0, 0, 0.35]}>
        <coneGeometry args={[0.16, 0.34, 16]} />
        <meshStandardMaterial color="#1e2436" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0.42, 0.62, 0]} rotation={[0, 0, -0.35]}>
        <coneGeometry args={[0.16, 0.34, 16]} />
        <meshStandardMaterial color="#1e2436" metalness={0.5} roughness={0.3} />
      </mesh>

      {/* Head Chassis */}
      <mesh position={[0, 0.25, 0]}>
        <sphereGeometry args={[0.56, 28, 28]} />
        <meshStandardMaterial color="#181d2b" metalness={0.55} roughness={0.28} />
      </mesh>

      {/* Director Headset Band + Earcups */}
      <mesh position={[0, 0.32, 0]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.6, 0.05, 10, 24, Math.PI]} />
        <meshStandardMaterial color={moodHex} metalness={0.7} roughness={0.2} />
      </mesh>
      <mesh position={[-0.6, 0.24, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
        <meshStandardMaterial color={moodHex} metalness={0.6} roughness={0.25} />
      </mesh>
      <mesh position={[0.6, 0.24, 0]}>
        <cylinderGeometry args={[0.14, 0.14, 0.12, 16]} />
        <meshStandardMaterial color={moodHex} metalness={0.6} roughness={0.25} />
      </mesh>

      {/* Glowing Camera-Lens Visor Eye */}
      <mesh position={[0, 0.26, 0.48]}>
        <torusGeometry args={[0.24, 0.05, 12, 24]} />
        <meshStandardMaterial color="#e2e8f0" metalness={0.85} roughness={0.18} />
      </mesh>
      <mesh ref={eyeRef} position={[0, 0.26, 0.49]}>
        <sphereGeometry args={[0.18, 20, 20]} />
        <meshStandardMaterial color={moodHex} emissive={moodHex} emissiveIntensity={1.1} roughness={0.15} />
      </mesh>

      {/* Body + Clapperboard Chest Badge */}
      <mesh position={[0, -0.52, 0]}>
        <cylinderGeometry args={[0.38, 0.48, 0.62, 24]} />
        <meshStandardMaterial color="#131722" metalness={0.5} roughness={0.35} />
      </mesh>
      <mesh position={[0, -0.5, 0.41]}>
        <boxGeometry args={[0.42, 0.3, 0.06]} />
        <meshStandardMaterial color="#0f172a" metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, -0.34, 0.42]} rotation={[0, 0, 0.12]}>
        <boxGeometry args={[0.44, 0.08, 0.07]} />
        <meshStandardMaterial color={moodHex} emissive={moodHex} emissiveIntensity={0.45} />
      </mesh>
    </group>
  );
}

export function Kino3DMascot({ accentHex, alertCount = 0, dragging = false, size = 88 }: MascotProps) {
  const fallbackBadge = (
    <div
      style={{ width: size, height: size, borderColor: accentHex }}
      className="flex items-center justify-center rounded-full border-2 bg-[var(--bg-surface)] text-lg font-extrabold"
    >
      K
    </div>
  );

  return (
    <div style={{ width: size, height: size }} className="pointer-events-none select-none">
      <WebGLErrorBoundary fallback={fallbackBadge}>
        <Canvas
          camera={{ position: [0, 0.15, 3.1], fov: 38 }}
          gl={{ alpha: true, antialias: true }}
          style={{ background: "transparent" }}
        >
          <ambientLight intensity={0.9} />
          <directionalLight position={[3, 4, 4]} intensity={1.4} />
          <pointLight position={[-2, 1, 3]} intensity={0.9} color={accentHex} />
          <KinoBotMesh accentHex={accentHex} alertCount={alertCount} dragging={dragging} />
        </Canvas>
      </WebGLErrorBoundary>
    </div>
  );
}
