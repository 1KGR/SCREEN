import React, { useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import type { PetId, PetReaction } from "./DrScreenplayPetDock";

export type PetViewAngle = "front" | "left" | "right" | "back" | "free";

interface ProceduralPetProps {
  petId: PetId;
  reaction: PetReaction;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
  interactiveOrbit?: boolean;
  viewAngle?: PetViewAngle;
}

const OBSIDIAN = "#151A22";
const IVORY = "#F2EFE9";
const GOLD = "#E5A93B";
const TEAL = "#38B2AC";
const CORAL = "#E05A4F";

// ---------------------------------------------------------------------------
// 1. KINO — 3D Clapperboard Bot (with snapping clapper arm!)
// ---------------------------------------------------------------------------
const KinoMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const clapperRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (clapperRef.current) {
      const targetAngle =
        reaction === "celebrate"
          ? Math.abs(Math.sin(t * 14)) * 0.45
          : reaction === "thinking"
            ? 0.28 + Math.sin(t * 4) * 0.08
            : 0.2 + Math.sin(t * 2) * 0.04;
      clapperRef.current.rotation.z = THREE.MathUtils.lerp(
        clapperRef.current.rotation.z,
        targetAngle,
        0.18
      );
    }

    const blink = Math.sin(t * 1.5) > 0.985 ? 0.12 : 1;
    if (leftEyeRef.current) leftEyeRef.current.scale.y = blink;
    if (rightEyeRef.current) rightEyeRef.current.scale.y = blink;
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Main Matte Obsidian Body */}
      <RoundedBox args={[1.15, 1.05, 0.72]} radius={0.18} smoothness={4}>
        <meshStandardMaterial color={OBSIDIAN} roughness={0.42} metalness={0.35} />
      </RoundedBox>

      {/* Ivory Front Faceplate */}
      <RoundedBox args={[0.96, 0.82, 0.1]} radius={0.12} position={[0, -0.02, 0.34]}>
        <meshStandardMaterial color={IVORY} roughness={0.5} metalness={0.05} />
      </RoundedBox>

      {/* Glossy Curved Screen Visor */}
      <RoundedBox args={[0.82, 0.52, 0.08]} radius={0.09} position={[0, 0.05, 0.38]}>
        <meshStandardMaterial color="#070A0F" roughness={0.12} metalness={0.8} />
      </RoundedBox>

      {/* Glowing Sea-Teal Digital Eyes */}
      <mesh ref={leftEyeRef} position={[-0.19, 0.08, 0.43]}>
        <capsuleGeometry args={[0.075, 0.04, 8, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.19, 0.08, 0.43]}>
        <capsuleGeometry args={[0.075, 0.04, 8, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>

      {/* Cute Teal Smile */}
      <mesh position={[0, -0.07, 0.43]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.08, 0.02, 10, 24, Math.PI]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.5} />
      </mesh>

      {/* Back Hinge / Panel Geometry */}
      <RoundedBox args={[0.82, 0.68, 0.06]} radius={0.08} position={[0, -0.04, -0.35]}>
        <meshStandardMaterial color="#0B0E13" roughness={0.5} metalness={0.5} />
      </RoundedBox>
      <mesh position={[0, -0.04, -0.39]}>
        <cylinderGeometry args={[0.14, 0.14, 0.04, 24]} />
        <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.8} />
      </mesh>

      {/* Lower Clapper Bar */}
      <RoundedBox args={[1.18, 0.16, 0.74]} radius={0.04} position={[0, 0.56, 0]}>
        <meshStandardMaterial color="#1C222D" roughness={0.35} metalness={0.4} />
      </RoundedBox>
      {[-0.36, -0.08, 0.2, 0.44].map((x, i) => (
        <mesh key={i} position={[x, 0.56, 0.375]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.12, 0.15, 0.02]} />
          <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.75} />
        </mesh>
      ))}

      {/* Hinged Top Clapper Arm (Pivots from Left Hinge) */}
      <group ref={clapperRef} position={[-0.55, 0.65, 0]}>
        <group position={[0.55, 0.09, 0]}>
          <RoundedBox args={[1.18, 0.15, 0.74]} radius={0.04}>
            <meshStandardMaterial color="#1C222D" roughness={0.35} metalness={0.4} />
          </RoundedBox>
          {[-0.36, -0.08, 0.2, 0.44].map((x, i) => (
            <mesh key={i} position={[x, 0, 0.375]} rotation={[0, 0, 0.35]}>
              <boxGeometry args={[0.12, 0.14, 0.02]} />
              <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.75} />
            </mesh>
          ))}
        </group>
        {/* Gold Hinge Plate */}
        <RoundedBox args={[0.22, 0.24, 0.78]} radius={0.04} position={[0.04, 0, 0]}>
          <meshStandardMaterial color={GOLD} roughness={0.28} metalness={0.85} />
        </RoundedBox>
      </group>

      {/* Side Gold Ear Dials */}
      <mesh position={[-0.62, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.1, 24]} />
        <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.8} />
      </mesh>
      <mesh position={[0.62, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.1, 24]} />
        <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.8} />
      </mesh>

      {/* Stubby Arms + Brass Fountain Pen */}
      <mesh position={[-0.7, -0.22, 0.05]} rotation={[0, 0, 0.3]}>
        <capsuleGeometry args={[0.1, 0.26, 8, 16]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} metalness={0.4} />
      </mesh>
      <group position={[0.7, -0.22, 0.08]} rotation={[0, 0, -0.35]}>
        <mesh>
          <capsuleGeometry args={[0.1, 0.26, 8, 16]} />
          <meshStandardMaterial color={OBSIDIAN} roughness={0.45} metalness={0.4} />
        </mesh>
        <mesh position={[0.04, -0.14, 0.18]} rotation={[0.8, 0, -0.5]}>
          <cylinderGeometry args={[0.035, 0.015, 0.42, 12]} />
          <meshStandardMaterial color={GOLD} roughness={0.25} metalness={0.9} />
        </mesh>
      </group>

      {/* Feet */}
      <RoundedBox args={[0.28, 0.16, 0.36]} radius={0.07} position={[-0.28, -0.62, 0.04]}>
        <meshStandardMaterial color="#1B212B" roughness={0.4} metalness={0.4} />
      </RoundedBox>
      <RoundedBox args={[0.28, 0.16, 0.36]} radius={0.07} position={[0.28, -0.62, 0.04]}>
        <meshStandardMaterial color="#1B212B" roughness={0.4} metalness={0.4} />
      </RoundedBox>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 2. LUMEN — 3D Cinema Lens Owl
// ---------------------------------------------------------------------------
const LumenMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const lensRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!lensRef.current) return;
    const zoom = reaction === "focus" ? 0.08 : Math.sin(state.clock.elapsedTime * 2) * 0.015;
    lensRef.current.position.z = THREE.MathUtils.lerp(lensRef.current.position.z, zoom, 0.15);
  });

  return (
    <group position={[0, -0.05, 0]}>
      {/* Plump Charcoal Body */}
      <mesh scale={[1, 1.08, 0.92]}>
        <sphereGeometry args={[0.72, 32, 32]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} metalness={0.25} />
      </mesh>
      {/* Ivory Belly */}
      <mesh position={[0, -0.18, 0.34]} scale={[0.78, 0.72, 0.55]}>
        <sphereGeometry args={[0.56, 32, 32]} />
        <meshStandardMaterial color={IVORY} roughness={0.55} />
      </mesh>
      {/* Dual Cinema Camera Lens Eyes */}
      <group ref={lensRef}>
        {[-0.27, 0.27].map((x, idx) => (
          <group key={idx} position={[x, 0.2, 0.58]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.23, 0.23, 0.16, 32]} />
              <meshStandardMaterial color={GOLD} roughness={0.25} metalness={0.85} />
            </mesh>
            <mesh position={[0, 0, 0.07]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.17, 0.17, 0.06, 32]} />
              <meshStandardMaterial color="#091518" roughness={0.08} metalness={0.95} />
            </mesh>
            <mesh position={[0.04, 0.04, 0.1]}>
              <sphereGeometry args={[0.05, 16, 16]} />
              <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Gold Beak */}
      <mesh position={[0, 0.04, 0.68]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.09, 0.18, 4]} />
        <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.85} />
      </mesh>
      {/* Ear Tufts */}
      <mesh position={[-0.42, 0.66, 0.05]} rotation={[0, 0, 0.5]}>
        <coneGeometry args={[0.14, 0.3, 12]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} />
      </mesh>
      <mesh position={[0.42, 0.66, 0.05]} rotation={[0, 0, -0.5]}>
        <coneGeometry args={[0.14, 0.3, 12]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} />
      </mesh>
      {/* Back Tail Feathers */}
      <mesh position={[0, -0.52, -0.62]} rotation={[-0.45, 0, 0]}>
        <coneGeometry args={[0.24, 0.42, 6]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 3. REELIE — 3D 35mm Film Reel Pet
// ---------------------------------------------------------------------------
const ReelieMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const wheelRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!wheelRef.current) return;
    const speed = reaction === "celebrate" ? 5.5 : reaction === "thinking" ? 2.4 : 0.7;
    wheelRef.current.rotation.z -= delta * speed;
  });

  return (
    <group>
      {/* Spinning Gold Outer Film Reel */}
      <group ref={wheelRef}>
        <mesh>
          <torusGeometry args={[0.66, 0.1, 20, 48]} />
          <meshStandardMaterial color={GOLD} roughness={0.28} metalness={0.88} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 3]}>
            <boxGeometry args={[1.28, 0.07, 0.08]} />
            <meshStandardMaterial color={GOLD} roughness={0.3} metalness={0.85} />
          </mesh>
        ))}
      </group>
      {/* Cute Center Core Face */}
      <mesh>
        <sphereGeometry args={[0.38, 32, 32]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.4} metalness={0.3} />
      </mesh>
      <mesh position={[-0.13, 0.05, 0.34]}>
        <sphereGeometry args={[0.065, 16, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.8} />
      </mesh>
      <mesh position={[0.13, 0.05, 0.34]}>
        <sphereGeometry args={[0.065, 16, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.8} />
      </mesh>
      {/* Tiny Feet */}
      <mesh position={[-0.22, -0.76, 0]}>
        <capsuleGeometry args={[0.08, 0.14, 8, 12]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.4} />
      </mesh>
      <mesh position={[0.22, -0.76, 0]}>
        <capsuleGeometry args={[0.08, 0.14, 8, 12]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.4} />
      </mesh>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 4. NIB — 3D Script-Doctor Fox (with Gold Glasses & Nib Tail)
// ---------------------------------------------------------------------------
const NibMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const tailRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!tailRef.current) return;
    const speed = reaction === "celebrate" ? 12 : 3.2;
    tailRef.current.rotation.z = -0.35 + Math.sin(state.clock.elapsedTime * speed) * 0.18;
  });

  return (
    <group position={[0, -0.1, 0]}>
      {/* Head */}
      <mesh position={[0, 0.3, 0]} scale={[1.1, 0.95, 0.95]}>
        <sphereGeometry args={[0.48, 32, 32]} />
        <meshStandardMaterial color={IVORY} roughness={0.5} />
      </mesh>
      {/* Ears */}
      <mesh position={[-0.32, 0.74, -0.02]} rotation={[0, 0, 0.25]}>
        <coneGeometry args={[0.16, 0.38, 16]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} />
      </mesh>
      <mesh position={[0.32, 0.74, -0.02]} rotation={[0, 0, -0.25]}>
        <coneGeometry args={[0.16, 0.38, 16]} />
        <meshStandardMaterial color={OBSIDIAN} roughness={0.45} />
      </mesh>
      {/* Round Gold Director Spectacles */}
      {[-0.18, 0.18].map((x, idx) => (
        <mesh key={idx} position={[x, 0.32, 0.45]}>
          <torusGeometry args={[0.13, 0.018, 12, 32]} />
          <meshStandardMaterial color={GOLD} roughness={0.22} metalness={0.9} />
        </mesh>
      ))}
      <mesh position={[-0.18, 0.32, 0.42]}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshStandardMaterial color="#111111" roughness={0.1} />
      </mesh>
      <mesh position={[0.18, 0.32, 0.42]}>
        <sphereGeometry args={[0.06, 16, 16]} />
        <meshStandardMaterial color="#111111" roughness={0.1} />
      </mesh>
      {/* Coral Scarf Collar */}
      <mesh position={[0, -0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.3, 0.085, 16, 32]} />
        <meshStandardMaterial color={CORAL} roughness={0.55} />
      </mesh>
      {/* Body */}
      <mesh position={[0, -0.36, 0]}>
        <capsuleGeometry args={[0.28, 0.34, 12, 24]} />
        <meshStandardMaterial color={IVORY} roughness={0.5} />
      </mesh>
      {/* Wagging Tail with Gold Fountain Pen Nib Tip */}
      <group ref={tailRef} position={[0.34, -0.42, -0.22]}>
        <mesh position={[0.16, 0.18, 0]} rotation={[0, 0, -0.5]}>
          <capsuleGeometry args={[0.14, 0.32, 12, 20]} />
          <meshStandardMaterial color={IVORY} roughness={0.5} />
        </mesh>
        <mesh position={[0.34, 0.42, 0]} rotation={[0, 0, -0.5]}>
          <coneGeometry args={[0.1, 0.28, 4]} />
          <meshStandardMaterial color={GOLD} roughness={0.22} metalness={0.92} />
        </mesh>
      </group>
    </group>
  );
};

function viewAngleToRadians(viewAngle?: PetViewAngle): number | null {
  switch (viewAngle) {
    case "front":
      return 0;
    case "left":
      return -Math.PI / 2;
    case "right":
      return Math.PI / 2;
    case "back":
      return Math.PI;
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Unified Wrapper with Smooth Breathing + Mouse-Follow + Turnaround Angles
// ---------------------------------------------------------------------------
export const ProceduralPet3D: React.FC<ProceduralPetProps> = ({
  petId,
  reaction,
  mouseTargetRef,
  interactiveOrbit = false,
  viewAngle = "free",
}) => {
  const rootRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const g = rootRef.current;
    if (!g) return;

    const t = state.clock.elapsedTime;
    const breath = Math.sin(t * 2.4);

    let targetY = breath * 0.07;
    const targetScale = 1 + breath * 0.02;
    const snappedAngle = viewAngleToRadians(viewAngle);

    const targetRotX =
      interactiveOrbit || snappedAngle !== null ? 0 : -mouseTargetRef.current.y * 0.35;
    const targetRotY =
      snappedAngle !== null
        ? snappedAngle
        : interactiveOrbit
          ? 0
          : mouseTargetRef.current.x * 0.65;

    if (reaction === "celebrate") {
      targetY = Math.abs(Math.sin(t * 10)) * 0.24;
      g.rotation.y += delta * 6.5;
    }

    const s = Math.min(1, delta * 8);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, s);
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, targetScale, s));

    if (reaction !== "celebrate" && (!interactiveOrbit || snappedAngle !== null)) {
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, s);
      g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetRotY, s);
    }
  });

  return (
    <group ref={rootRef}>
      {petId === "kino" && <KinoMesh reaction={reaction} />}
      {petId === "lumen" && <LumenMesh reaction={reaction} />}
      {petId === "reelie" && <ReelieMesh reaction={reaction} />}
      {petId === "nib" && <NibMesh reaction={reaction} />}
    </group>
  );
};
