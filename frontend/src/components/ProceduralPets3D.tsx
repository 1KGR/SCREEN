import React, { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import type { PetId, PetReaction } from './DrScreenplayPetDock';

export type PetTurnaroundView = 'free' | 'front' | 'left' | 'right' | 'back';
export type PetViewAngle = PetTurnaroundView;

interface ProceduralPetProps {
  petId: PetId;
  reaction: PetReaction;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
  interactiveOrbit?: boolean;
  viewAngle?: PetTurnaroundView;
}

const OBSIDIAN = '#151A22';
const IVORY = '#F2EFE9';
const GOLD = '#E5A93B';
const TEAL = '#38B2AC';
const CORAL = '#E05A4F';

const VIEW_YAW: Record<Exclude<PetTurnaroundView, 'free'>, number> = {
  front: 0,
  left: -Math.PI / 2,
  right: Math.PI / 2,
  back: Math.PI,
};

// Shared designer-vinyl & coated-glass material props for consistent look
const vinylMaterial = (color: string, roughness = 0.36, metalness = 0.22) => (
  <meshPhysicalMaterial
    color={color}
    roughness={roughness}
    metalness={metalness}
    clearcoat={0.25}
    clearcoatRoughness={0.35}
  />
);

const goldMaterial = (roughness = 0.24, metalness = 0.88) => (
  <meshPhysicalMaterial
    color={GOLD}
    roughness={roughness}
    metalness={metalness}
    clearcoat={0.45}
    clearcoatRoughness={0.18}
  />
);

// ---------------------------------------------------------------------------
// 1. KINO — 3D Clapperboard Bot
// ---------------------------------------------------------------------------
const KinoMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const clapperRef = useRef<THREE.Group>(null);
  const leftEyeRef = useRef<THREE.Mesh>(null);
  const rightEyeRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (clapperRef.current) {
      const targetAngle =
        reaction === 'celebrate'
          ? Math.abs(Math.sin(t * 14)) * 0.45
          : reaction === 'thinking'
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
      <RoundedBox args={[1.15, 1.05, 0.72]} radius={0.18} smoothness={4}>
        {vinylMaterial(OBSIDIAN, 0.38, 0.35)}
      </RoundedBox>

      <RoundedBox args={[0.96, 0.82, 0.1]} radius={0.12} position={[0, -0.02, 0.34]}>
        {vinylMaterial(IVORY, 0.46, 0.08)}
      </RoundedBox>

      <RoundedBox args={[0.82, 0.52, 0.08]} radius={0.09} position={[0, 0.05, 0.38]}>
        <meshPhysicalMaterial
          color="#070A0F"
          roughness={0.1}
          metalness={0.75}
          clearcoat={0.9}
        />
      </RoundedBox>

      <mesh ref={leftEyeRef} position={[-0.19, 0.08, 0.43]}>
        <capsuleGeometry args={[0.075, 0.04, 8, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>
      <mesh ref={rightEyeRef} position={[0.19, 0.08, 0.43]}>
        <capsuleGeometry args={[0.075, 0.04, 8, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>

      <mesh position={[0, -0.07, 0.43]} rotation={[0, 0, Math.PI]}>
        <torusGeometry args={[0.08, 0.02, 10, 24, Math.PI]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.5} />
      </mesh>

      <RoundedBox args={[1.18, 0.16, 0.74]} radius={0.04} position={[0, 0.56, 0]}>
        {vinylMaterial('#1C222D', 0.34, 0.42)}
      </RoundedBox>
      {[-0.36, -0.08, 0.2, 0.44].map((x, i) => (
        <mesh key={i} position={[x, 0.56, 0.375]} rotation={[0, 0, -0.35]}>
          <boxGeometry args={[0.12, 0.15, 0.02]} />
          {goldMaterial()}
        </mesh>
      ))}

      <group ref={clapperRef} position={[-0.55, 0.65, 0]}>
        <group position={[0.55, 0.09, 0]}>
          <RoundedBox args={[1.18, 0.15, 0.74]} radius={0.04}>
            {vinylMaterial('#1C222D', 0.34, 0.42)}
          </RoundedBox>
          {[-0.36, -0.08, 0.2, 0.44].map((x, i) => (
            <mesh key={i} position={[x, 0, 0.375]} rotation={[0, 0, 0.35]}>
              <boxGeometry args={[0.12, 0.14, 0.02]} />
              {goldMaterial()}
            </mesh>
          ))}
        </group>
        <RoundedBox args={[0.22, 0.24, 0.78]} radius={0.04} position={[0.04, 0, 0]}>
          {goldMaterial()}
        </RoundedBox>
      </group>

      <mesh position={[-0.62, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.1, 24]} />
        {goldMaterial()}
      </mesh>
      <mesh position={[0.62, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.14, 0.14, 0.1, 24]} />
        {goldMaterial()}
      </mesh>

      <mesh position={[-0.7, -0.22, 0.05]} rotation={[0, 0, 0.3]}>
        <capsuleGeometry args={[0.1, 0.26, 8, 16]} />
        {vinylMaterial(OBSIDIAN, 0.4, 0.35)}
      </mesh>
      <group position={[0.7, -0.22, 0.08]} rotation={[0, 0, -0.35]}>
        <mesh>
          <capsuleGeometry args={[0.1, 0.26, 8, 16]} />
          {vinylMaterial(OBSIDIAN, 0.4, 0.35)}
        </mesh>
        <mesh position={[0.04, -0.14, 0.18]} rotation={[0.8, 0, -0.5]}>
          <cylinderGeometry args={[0.035, 0.015, 0.42, 12]} />
          {goldMaterial(0.2, 0.92)}
        </mesh>
      </group>

      <RoundedBox args={[0.28, 0.16, 0.36]} radius={0.07} position={[-0.28, -0.62, 0.04]}>
        {vinylMaterial('#1B212B', 0.38, 0.4)}
      </RoundedBox>
      <RoundedBox args={[0.28, 0.16, 0.36]} radius={0.07} position={[0.28, -0.62, 0.04]}>
        {vinylMaterial('#1B212B', 0.38, 0.4)}
      </RoundedBox>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 2. LUMEN — Sculpted Vinyl Cinema Owl (Ivory Mask + Multi-Ring Lenses)
// ---------------------------------------------------------------------------
const LumenMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const lensRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!lensRef.current) return;
    const zoom =
      reaction === 'focus' ? 0.09 : Math.sin(state.clock.elapsedTime * 2) * 0.015;
    lensRef.current.position.z = THREE.MathUtils.lerp(
      lensRef.current.position.z,
      zoom,
      0.15
    );
  });

  return (
    <group position={[0, -0.06, 0]}>
      {/* Sculpted Rounded Owl Torso */}
      <mesh scale={[1.08, 1.12, 0.96]}>
        <sphereGeometry args={[0.72, 36, 36]} />
        {vinylMaterial(OBSIDIAN, 0.36, 0.28)}
      </mesh>

      {/* Distinct Ivory Facial Mask + Belly Shield */}
      <mesh position={[0, 0.16, 0.38]} scale={[0.92, 0.72, 0.45]}>
        <sphereGeometry args={[0.56, 32, 32]} />
        {vinylMaterial(IVORY, 0.45, 0.06)}
      </mesh>
      <mesh position={[0, -0.26, 0.36]} scale={[0.76, 0.78, 0.52]}>
        <sphereGeometry args={[0.54, 32, 32]} />
        {vinylMaterial(IVORY, 0.45, 0.06)}
      </mesh>

      {/* Dual Multi-Ring Cinema Camera Lenses */}
      <group ref={lensRef}>
        {[-0.27, 0.27].map((x, idx) => (
          <group key={idx} position={[x, 0.2, 0.56]}>
            {/* Outer Barrel */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.245, 0.245, 0.18, 32]} />
              {vinylMaterial('#10151C', 0.28, 0.6)}
            </mesh>
            {/* Brass Focus Ring */}
            <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.21, 0.025, 14, 32]} />
              {goldMaterial()}
            </mesh>
            {/* Coated Glass Dome */}
            <mesh position={[0, 0, 0.09]}>
              <sphereGeometry args={[0.175, 28, 28]} />
              <meshPhysicalMaterial
                color="#0A1B20"
                roughness={0.05}
                metalness={0.2}
                clearcoat={1}
                clearcoatRoughness={0.05}
              />
            </mesh>
            {/* Subtle Teal Optical Glint */}
            <mesh position={[0.055, 0.055, 0.23]}>
              <sphereGeometry args={[0.045, 16, 16]} />
              <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.6} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Gold Beak */}
      <mesh position={[0, 0.03, 0.7]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.1, 0.2, 4]} />
        {goldMaterial()}
      </mesh>

      {/* Vintage Brass Projector Badge on Belly */}
      <group position={[0, -0.18, 0.69]}>
        <RoundedBox args={[0.26, 0.17, 0.08]} radius={0.03}>
          {goldMaterial()}
        </RoundedBox>
        <mesh position={[-0.06, 0.13, 0]}>
          <cylinderGeometry args={[0.075, 0.075, 0.05, 20]} />
          {goldMaterial()}
        </mesh>
        <mesh position={[0.07, 0.13, 0]}>
          <cylinderGeometry args={[0.075, 0.075, 0.05, 20]} />
          {goldMaterial()}
        </mesh>
      </group>

      {/* Sculpted Side Wing Shells */}
      <mesh position={[-0.68, -0.08, 0.04]} rotation={[0, 0, 0.25]} scale={[0.42, 0.95, 0.55]}>
        <sphereGeometry args={[0.42, 24, 24]} />
        {vinylMaterial(OBSIDIAN, 0.36, 0.3)}
      </mesh>
      <mesh position={[0.68, -0.08, 0.04]} rotation={[0, 0, -0.25]} scale={[0.42, 0.95, 0.55]}>
        <sphereGeometry args={[0.42, 24, 24]} />
        {vinylMaterial(OBSIDIAN, 0.36, 0.3)}
      </mesh>

      {/* Sculpted Ear Tufts */}
      <mesh position={[-0.44, 0.68, 0.05]} rotation={[0, 0, 0.45]}>
        <coneGeometry args={[0.15, 0.32, 14]} />
        {vinylMaterial(OBSIDIAN, 0.38, 0.25)}
      </mesh>
      <mesh position={[0.44, 0.68, 0.05]} rotation={[0, 0, -0.45]}>
        <coneGeometry args={[0.15, 0.32, 14]} />
        {vinylMaterial(OBSIDIAN, 0.38, 0.25)}
      </mesh>

      {/* Back Camera Mount Detail (visible on Back turnaround view) */}
      <RoundedBox args={[0.34, 0.22, 0.1]} radius={0.04} position={[0, 0.04, -0.64]}>
        {goldMaterial(0.32, 0.78)}
      </RoundedBox>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 3. REELIE — Beveled 35mm Reel + Flowing Celluloid Ribbon
// ---------------------------------------------------------------------------
const ReelieMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const wheelRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (!wheelRef.current) return;
    const speed =
      reaction === 'celebrate' ? 5.5 : reaction === 'thinking' ? 2.4 : 0.7;
    wheelRef.current.rotation.z -= delta * speed;
  });

  return (
    <group>
      {/* Spinning Beveled Gold Film Reel */}
      <group ref={wheelRef}>
        <mesh>
          <torusGeometry args={[0.68, 0.125, 22, 48]} />
          {goldMaterial(0.22, 0.9)}
        </mesh>
        {/* Recessed Dark Film Spool Drum */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.56, 0.56, 0.24, 32]} />
          {vinylMaterial('#0D1117', 0.55, 0.3)}
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[0, 0, 0.12]} rotation={[0, 0, (i * Math.PI) / 3]}>
            <boxGeometry args={[1.32, 0.085, 0.07]} />
            {goldMaterial()}
          </mesh>
        ))}
      </group>

      {/* Center Character Core */}
      <mesh position={[0, 0, 0.18]}>
        <sphereGeometry args={[0.35, 32, 32]} />
        {vinylMaterial(OBSIDIAN, 0.34, 0.3)}
      </mesh>
      <mesh position={[-0.12, 0.05, 0.49]}>
        <sphereGeometry args={[0.068, 16, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>
      <mesh position={[0.12, 0.05, 0.49]}>
        <sphereGeometry args={[0.068, 16, 16]} />
        <meshStandardMaterial color={TEAL} emissive={TEAL} emissiveIntensity={1.9} />
      </mesh>

      {/* Flowing 35mm Ribbon Arcs (Left & Right Sides / Back) */}
      <mesh position={[0.58, 0.26, -0.22]} rotation={[0.25, -0.5, -0.45]}>
        <boxGeometry args={[0.72, 0.18, 0.025]} />
        <meshPhysicalMaterial
          color="#C9A25B"
          transparent
          opacity={0.78}
          roughness={0.2}
          metalness={0.4}
        />
      </mesh>
      <mesh position={[-0.58, -0.14, -0.22]} rotation={[-0.2, 0.5, 0.42]}>
        <boxGeometry args={[0.64, 0.16, 0.025]} />
        <meshPhysicalMaterial
          color={CORAL}
          transparent
          opacity={0.72}
          roughness={0.25}
          metalness={0.25}
        />
      </mesh>

      {/* Feet with Gold Caps */}
      {[-0.23, 0.23].map((x, i) => (
        <group key={i} position={[x, -0.78, 0.04]}>
          <mesh>
            <capsuleGeometry args={[0.09, 0.14, 8, 14]} />
            {vinylMaterial(OBSIDIAN, 0.38, 0.3)}
          </mesh>
          <mesh position={[0, -0.12, 0.02]}>
            <sphereGeometry args={[0.085, 14, 14]} />
            {goldMaterial()}
          </mesh>
        </group>
      ))}
    </group>
  );
};

// ---------------------------------------------------------------------------
// 4. NIB — Scaled Designer Script-Doctor Fox (Spectacles + Nib Tail)
// ---------------------------------------------------------------------------
const NibMesh: React.FC<{ reaction: PetReaction }> = ({ reaction }) => {
  const tailRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (!tailRef.current) return;
    const speed = reaction === 'celebrate' ? 12 : 3.2;
    tailRef.current.rotation.z =
      -0.38 + Math.sin(state.clock.elapsedTime * speed) * 0.18;
  });

  return (
    <group position={[0, -0.06, 0]} scale={1.18}>
      {/* Head + Soft Snout */}
      <mesh position={[0, 0.32, 0]} scale={[1.14, 0.98, 0.98]}>
        <sphereGeometry args={[0.48, 32, 32]} />
        {vinylMaterial(IVORY, 0.46, 0.06)}
      </mesh>
      <mesh position={[0, 0.2, 0.42]} scale={[0.72, 0.56, 0.5]}>
        <sphereGeometry args={[0.24, 24, 24]} />
        {vinylMaterial('#FAF7F2', 0.48, 0.05)}
      </mesh>

      {/* Ears with Obsidian Tips */}
      {[-0.33, 0.33].map((x, idx) => (
        <group key={idx} position={[x, 0.74, -0.02]} rotation={[0, 0, x < 0 ? 0.26 : -0.26]}>
          <mesh>
            <coneGeometry args={[0.17, 0.4, 16]} />
            {vinylMaterial(IVORY, 0.46, 0.06)}
          </mesh>
          <mesh position={[0, 0.13, 0]}>
            <coneGeometry args={[0.1, 0.15, 14]} />
            {vinylMaterial(OBSIDIAN, 0.4, 0.2)}
          </mesh>
        </group>
      ))}

      {/* Round Gold Director Spectacles */}
      {[-0.18, 0.18].map((x, idx) => (
        <mesh key={idx} position={[x, 0.33, 0.46]}>
          <torusGeometry args={[0.135, 0.02, 12, 32]} />
          {goldMaterial(0.2, 0.92)}
        </mesh>
      ))}
      <mesh position={[-0.18, 0.33, 0.42]}>
        <sphereGeometry args={[0.068, 16, 16]} />
        <meshPhysicalMaterial color="#111318" roughness={0.08} clearcoat={1} />
      </mesh>
      <mesh position={[0.18, 0.33, 0.42]}>
        <sphereGeometry args={[0.068, 16, 16]} />
        <meshPhysicalMaterial color="#111318" roughness={0.08} clearcoat={1} />
      </mesh>

      {/* Coral Scarf Collar */}
      <mesh position={[0, -0.06, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.31, 0.09, 16, 32]} />
        {vinylMaterial(CORAL, 0.52, 0.08)}
      </mesh>

      {/* Body */}
      <mesh position={[0, -0.35, 0]}>
        <capsuleGeometry args={[0.29, 0.34, 12, 24]} />
        {vinylMaterial(IVORY, 0.46, 0.06)}
      </mesh>

      {/* Wagging Tail with Gold Fountain Pen Nib Tip */}
      <group ref={tailRef} position={[0.34, -0.42, -0.22]}>
        <mesh position={[0.18, 0.2, 0]} rotation={[0, 0, -0.5]}>
          <capsuleGeometry args={[0.15, 0.36, 12, 20]} />
          {vinylMaterial(IVORY, 0.46, 0.06)}
        </mesh>
        <mesh position={[0.38, 0.45, 0]} rotation={[0, 0, -0.5]}>
          <coneGeometry args={[0.11, 0.3, 4]} />
          {goldMaterial(0.2, 0.94)}
        </mesh>
      </group>
    </group>
  );
};

// ---------------------------------------------------------------------------
// Unified Wrapper with Turnaround Angle Snap + Breathing + Mouse Tilt
// ---------------------------------------------------------------------------
export const ProceduralPet3D: React.FC<ProceduralPetProps> = ({
  petId,
  reaction,
  mouseTargetRef,
  interactiveOrbit = false,
  viewAngle = 'free',
}) => {
  const rootRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    const g = rootRef.current;
    if (!g) return;

    const t = state.clock.elapsedTime;
    const breath = Math.sin(t * 2.4);

    let targetY = breath * 0.065;
    const targetScale = 1 + breath * 0.018;

    const isTurnaroundLock = interactiveOrbit && viewAngle !== 'free';
    const targetRotX =
      interactiveOrbit || isTurnaroundLock ? 0 : -mouseTargetRef.current.y * 0.32;
    const targetRotY = isTurnaroundLock
      ? VIEW_YAW[viewAngle]
      : interactiveOrbit
      ? g.rotation.y
      : mouseTargetRef.current.x * 0.6;

    if (reaction === 'celebrate') {
      targetY = Math.abs(Math.sin(t * 10)) * 0.22;
      g.rotation.y += delta * 6.5;
    }

    const s = Math.min(1, delta * 8);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, s);
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, targetScale, s));

    if (reaction !== 'celebrate' && (!interactiveOrbit || isTurnaroundLock)) {
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, targetRotX, s);
      g.rotation.y = THREE.MathUtils.lerp(g.rotation.y, targetRotY, s);
    }
  });

  return (
    <group ref={rootRef}>
      {petId === 'kino' && <KinoMesh reaction={reaction} />}
      {petId === 'lumen' && <LumenMesh reaction={reaction} />}
      {petId === 'reelie' && <ReelieMesh reaction={reaction} />}
      {petId === 'nib' && <NibMesh reaction={reaction} />}
    </group>
  );
};
