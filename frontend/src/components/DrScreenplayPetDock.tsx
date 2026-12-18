import React, {
  Component,
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Center,
  ContactShadows,
  Environment,
  Lightformer,
  OrbitControls,
  useAnimations,
  useGLTF,
} from "@react-three/drei";
import { Check, Eye, EyeOff, Flame, Rotate3d, Sparkles, X } from "lucide-react";
import { ProceduralPet3D, type PetViewAngle } from "./ProceduralPets3D";
import { useDraggableEdgeSnap } from "../hooks/useDraggableEdgeSnap";

// ---------------------------------------------------------------------------
// 1. Pet Registry & Types
// ---------------------------------------------------------------------------

export type PetId = "kino" | "lumen" | "reelie" | "nib";
export type PetReaction = "idle" | "celebrate" | "thinking" | "focus";

export interface PetConfig {
  id: PetId;
  name: string;
  title: string;
  tagline: string;
  modelUrl: string;
  fallbackImg: string;
  accent: string;
  defaultTip: string;
}

export const DR_SCREENPLAY_PETS: PetConfig[] = [
  {
    id: "kino",
    name: "Kino",
    title: "Clapperboard AD",
    tagline: "Snaps on scene locks and keeps your momentum tight.",
    modelUrl: "/models/pets/kino.glb",
    fallbackImg: "/images/pets/kino.png",
    accent: "#E5A93B",
    defaultTip: "Trim 1 line of exposition in Scene 1 to hit peak tension 3s faster.",
  },
  {
    id: "lumen",
    name: "Lumen",
    title: "Optic Lens Owl",
    tagline: "Sharp nocturnal eye for visual blocking & late-night drafts.",
    modelUrl: "/models/pets/lumen.glb",
    fallbackImg: "/images/pets/lumen.png",
    accent: "#38B2AC",
    defaultTip: "Try a 35mm lens in OpticStage 3D to preserve temple corridor depth.",
  },
  {
    id: "reelie",
    name: "Reelie",
    title: "35mm Pacing Buddy",
    tagline: "Spins when your Act II pacing surges and protects your streak.",
    modelUrl: "/models/pets/reelie.glb",
    fallbackImg: "/images/pets/reelie.png",
    accent: "#E5A93B",
    defaultTip: "Action/Dialogue ratio is 69/31 — crisp visual momentum so far.",
  },
  {
    id: "nib",
    name: "Nib",
    title: "Script-Doctor Fox",
    tagline: "Polishes subtext, Tanglish rhythm, and sharp character voices.",
    modelUrl: "/models/pets/nib.glb",
    fallbackImg: "/images/pets/nib.png",
    accent: "#E05A4F",
    defaultTip: "Let a physical prop carry the emotion before the dialogue lands.",
  },
];

const STORAGE_KEY = "dr_screenplay_selected_pet_v1";

// ---------------------------------------------------------------------------
// 2. Context Hook: usePetReaction()
// ---------------------------------------------------------------------------

interface PetContextValue {
  selectedPet: PetConfig;
  setSelectedPetId: (id: PetId) => void;
  reaction: PetReaction;
  tipMessage: string;
  triggerReaction: (
    nextReaction: PetReaction,
    message?: string,
    durationMs?: number
  ) => void;
}

const PetReactionContext = createContext<PetContextValue | null>(null);

export const PetReactionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [selectedPetId, setSelectedPetIdState] = useState<PetId>(() => {
    if (typeof window === "undefined") return "kino";
    const saved = window.localStorage.getItem(STORAGE_KEY) as PetId | null;
    return saved && DR_SCREENPLAY_PETS.some((p) => p.id === saved) ? saved : "kino";
  });

  const [reaction, setReaction] = useState<PetReaction>("idle");
  const [customTip, setCustomTip] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const selectedPet =
    DR_SCREENPLAY_PETS.find((p) => p.id === selectedPetId) ?? DR_SCREENPLAY_PETS[0];

  const setSelectedPetId = useCallback((id: PetId) => {
    setSelectedPetIdState(id);
    setCustomTip(null);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, id);
    }
  }, []);

  const triggerReaction = useCallback(
    (nextReaction: PetReaction, message?: string, durationMs = 2600) => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      setReaction(nextReaction);
      if (message) setCustomTip(message);

      if (nextReaction !== "idle" && durationMs > 0) {
        timerRef.current = window.setTimeout(() => {
          setReaction("idle");
        }, durationMs);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <PetReactionContext.Provider
      value={{
        selectedPet,
        setSelectedPetId,
        reaction,
        tipMessage: customTip ?? selectedPet.defaultTip,
        triggerReaction,
      }}
    >
      {children}
    </PetReactionContext.Provider>
  );
};

export function usePetReaction(): PetContextValue {
  const ctx = useContext(PetReactionContext);
  if (!ctx) {
    throw new Error("usePetReaction must be used inside <PetReactionProvider>");
  }
  return ctx;
}

// ---------------------------------------------------------------------------
// 3. GLB Availability Check + Error Boundary
// ---------------------------------------------------------------------------

function useModelExists(_url: string): boolean | null {
  // Procedural 3D WebGL pets (ProceduralPets3D) are built-in, so skip failing HEAD probes
  // when optional external .glb model files aren't bundled.
  return false;
}

class CanvasErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

// ---------------------------------------------------------------------------
// 4. GLB Mesh Wrapper (Used automatically when .glb models are placed)
// ---------------------------------------------------------------------------

function viewAngleToRad(viewAngle?: PetViewAngle): number | null {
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

interface PetMeshProps {
  modelUrl: string;
  reaction: PetReaction;
  interactiveOrbit?: boolean;
  viewAngle?: PetViewAngle;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
}

const PetMeshGLB: React.FC<PetMeshProps> = ({
  modelUrl,
  reaction,
  interactiveOrbit = false,
  viewAngle = "free",
  mouseTargetRef,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(modelUrl);
  const { actions } = useAnimations(animations, groupRef);

  useEffect(() => {
    const firstAction = Object.values(actions)[0];
    if (firstAction) {
      firstAction.reset().fadeIn(0.3).play();
      return () => {
        firstAction.fadeOut(0.2);
      };
    }
  }, [actions]);

  useFrame((state, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const t = state.clock.elapsedTime;
    const breath = Math.sin(t * 2.3);
    let targetY = breath * 0.065;
    let targetScale = 1 + breath * 0.018;
    let targetZ = 0;

    const snappedRad = viewAngleToRad(viewAngle);
    const targetRotX =
      interactiveOrbit || snappedRad !== null ? 0 : -mouseTargetRef.current.y * 0.32;
    const targetRotY =
      snappedRad !== null
        ? snappedRad
        : interactiveOrbit
          ? 0
          : mouseTargetRef.current.x * 0.55;
    let targetRotZ = 0;

    if (reaction === "celebrate") {
      targetY = Math.abs(Math.sin(t * 9.5)) * 0.24;
      targetScale = 1.06;
      group.rotation.y += delta * 6.5;
    } else if (reaction === "thinking") {
      targetRotZ = Math.sin(t * 3.2) * 0.14;
    } else if (reaction === "focus") {
      targetZ = 0.22;
      targetScale = 1.03;
    }

    const smooth = Math.min(1, delta * 7);
    group.position.y = THREE.MathUtils.lerp(group.position.y, targetY, smooth);
    group.position.z = THREE.MathUtils.lerp(group.position.z, targetZ, smooth);

    const nextScale = THREE.MathUtils.lerp(group.scale.x, targetScale, smooth);
    group.scale.setScalar(nextScale);

    if (reaction !== "celebrate" && (!interactiveOrbit || snappedRad !== null)) {
      group.rotation.x = THREE.MathUtils.lerp(
        group.rotation.x,
        reaction === "thinking" ? -0.08 : targetRotX,
        smooth
      );
      group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetRotY, smooth);
      group.rotation.z = THREE.MathUtils.lerp(group.rotation.z, targetRotZ, smooth);
    }
  });

  return (
    <group ref={groupRef}>
      <Center>
        <primitive object={scene.clone()} scale={1.55} />
      </Center>
    </group>
  );
};

// ---------------------------------------------------------------------------
// 5. Studio 3D Stage (Always 3D WebGL — ProceduralPet3D or GLB, Zero 2D Box)
// ---------------------------------------------------------------------------

interface PetStageProps {
  pet: PetConfig;
  reaction: PetReaction;
  interactiveOrbit?: boolean;
  viewAngle?: PetViewAngle;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
}

export const Pet3DStage: React.FC<PetStageProps> = ({
  pet,
  reaction,
  interactiveOrbit = false,
  viewAngle = "free",
  mouseTargetRef,
}) => {
  const modelExists = useModelExists(pet.modelUrl);

  const safeFallback = (
    <div className="flex h-full w-full items-center justify-center">
      <div className="h-12 w-12 rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/10" />
    </div>
  );

  return (
    <CanvasErrorBoundary fallback={safeFallback}>
      <Canvas
        dpr={[1, 1.5]}
        frameloop="always"
        camera={{ position: [0, 0.12, 3.1], fov: 36 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        className="h-full w-full"
      >
        <ambientLight intensity={1.15} />
        <hemisphereLight intensity={0.75} color="#F2EFE9" groundColor="#1C222D" />
        <spotLight
          position={[3, 4, 4]}
          angle={0.45}
          penumbra={1}
          intensity={1.9}
          color="#F2EFE9"
        />
        <directionalLight position={[-3, 2, -2]} intensity={2.4} color="#E5A93B" />
        <directionalLight position={[3, -1, -1.5]} intensity={1.35} color="#38B2AC" />

        <Environment resolution={128}>
          <Lightformer
            form="ring"
            intensity={1.6}
            color="#E5A93B"
            position={[-4, 3, -3]}
            scale={5}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="rect"
            intensity={1.2}
            color="#38B2AC"
            position={[4, 1, 2]}
            scale={[4, 2, 1]}
            target={[0, 0, 0]}
          />
          <Lightformer
            form="circle"
            intensity={0.9}
            color="#F2EFE9"
            position={[0, 5, 2]}
            scale={4}
            target={[0, 0, 0]}
          />
        </Environment>

        {modelExists === true ? (
          <Suspense
            fallback={
              <ProceduralPet3D
                petId={pet.id}
                reaction={reaction}
                mouseTargetRef={mouseTargetRef}
                interactiveOrbit={interactiveOrbit}
                viewAngle={viewAngle}
              />
            }
          >
            <PetMeshGLB
              modelUrl={pet.modelUrl}
              reaction={reaction}
              interactiveOrbit={interactiveOrbit}
              viewAngle={viewAngle}
              mouseTargetRef={mouseTargetRef}
            />
          </Suspense>
        ) : (
          <ProceduralPet3D
            petId={pet.id}
            reaction={reaction}
            mouseTargetRef={mouseTargetRef}
            interactiveOrbit={interactiveOrbit}
            viewAngle={viewAngle}
          />
        )}

        <ContactShadows
          position={[0, -0.95, 0]}
          opacity={0.4}
          scale={3.4}
          blur={2.4}
          far={2}
          color="#000000"
        />

        {interactiveOrbit && viewAngle === "free" && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate
            autoRotateSpeed={2.0}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={Math.PI / 1.8}
          />
        )}
      </Canvas>
    </CanvasErrorBoundary>
  );
};

// ---------------------------------------------------------------------------
// 6. Pet Switcher Modal (360° Turnaround Inspector + 4 Selectable Cards)
// ---------------------------------------------------------------------------

interface PetSwitcherModalProps {
  open: boolean;
  onClose: () => void;
}

const TURNAROUND_ANGLES: Array<{ id: PetViewAngle; label: string }> = [
  { id: "free", label: "360° Free" },
  { id: "front", label: "Front" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "back", label: "Back" },
];

const PetSwitcherModal: React.FC<PetSwitcherModalProps> = ({ open, onClose }) => {
  const { selectedPet, setSelectedPetId, triggerReaction } = usePetReaction();
  const [previewId, setPreviewId] = useState<PetId>(selectedPet.id);
  const [viewAngle, setViewAngle] = useState<PetViewAngle>("free");
  const dummyMouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (open) {
      setPreviewId(selectedPet.id);
      setViewAngle("free");
    }
  }, [open, selectedPet.id]);

  if (!open) return null;

  const previewPet =
    DR_SCREENPLAY_PETS.find((p) => p.id === previewId) ?? selectedPet;

  const handleConfirm = () => {
    setSelectedPetId(previewPet.id);
    triggerReaction("celebrate", `${previewPet.name} is now on set with you!`, 2800);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
              Dr.Screenplay Companions
            </p>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Choose Your 3D Studio Pet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-1.5 text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-12">
          <div className="relative flex flex-col items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-4 md:col-span-5">
            <div className="flex w-full items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span className="font-medium text-[var(--text-primary)]">{previewPet.name}</span>
              <span className="inline-flex items-center gap-1 text-[var(--accent-teal)]">
                <Rotate3d className="h-3.5 w-3.5" />
                {viewAngle === "free" ? "Drag 360°" : `${viewAngle} view`}
              </span>
            </div>

            <div className="my-2 h-48 w-full">
              <Pet3DStage
                key={`${previewPet.id}-${viewAngle}`}
                pet={previewPet}
                reaction="idle"
                interactiveOrbit
                viewAngle={viewAngle}
                mouseTargetRef={dummyMouseRef}
              />
            </div>

            {/* 360° Turnaround Angle Snap Pills */}
            <div className="mb-2 flex flex-wrap justify-center gap-1">
              {TURNAROUND_ANGLES.map((ang) => (
                <button
                  key={ang.id}
                  type="button"
                  onClick={() => setViewAngle(ang.id)}
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-medium transition ${
                    viewAngle === ang.id
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-pill)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {ang.label}
                </button>
              ))}
            </div>

            <p className="text-center text-xs leading-relaxed text-[var(--text-secondary)]">
              {previewPet.tagline}
            </p>
          </div>

          <div className="flex flex-col justify-between gap-3 md:col-span-7">
            <div className="grid grid-cols-1 gap-2.5">
              {DR_SCREENPLAY_PETS.map((pet) => {
                const isPreviewed = pet.id === previewId;
                const isEquipped = pet.id === selectedPet.id;

                return (
                  <button
                    key={pet.id}
                    type="button"
                    onClick={() => setPreviewId(pet.id)}
                    className={`flex items-center gap-3 rounded-xl border p-3 text-left transition ${
                      isPreviewed
                        ? "border-[var(--accent-gold)] bg-[var(--bg-pill)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-sidebar)] hover:border-[var(--accent-amber-muted)]"
                    }`}
                  >
                    <img
                      src={pet.fallbackImg}
                      alt={pet.name}
                      className="h-11 w-11 shrink-0 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {pet.name}
                        </span>
                        <span className="rounded bg-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                          {pet.title}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-[var(--text-secondary)]">
                        {pet.tagline}
                      </p>
                    </div>
                    {isEquipped && (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-gold)]/20 text-[var(--accent-gold)]">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="rounded-lg bg-[var(--accent-gold)] px-4 py-2 text-xs font-semibold text-[#06080B] transition hover:brightness-110"
              >
                Equip {previewPet.name}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// 7. Transparent Floating 3D Pet Dock with Magnetic Edge-Snapping
// ---------------------------------------------------------------------------

export interface DrScreenplayPetDockProps {
  streakDays?: number;
  dailyProgressPercent?: number;
  floating?: boolean;
  onOpenKinoTab?: () => void;
}

export const DrScreenplayPetDock: React.FC<DrScreenplayPetDockProps> = ({
  streakDays = 0,
  dailyProgressPercent = 0,
  floating = true,
  onOpenKinoTab,
}) => {
  const { selectedPet, reaction, tipMessage, triggerReaction } = usePetReaction();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const mouseTargetRef = useRef({ x: 0, y: 0 });
  const dockRef = useRef<HTMLDivElement>(null);

  const { position, snappedEdge, isDragging, wasDragged, dragHandlers } =
    useDraggableEdgeSnap({
      edgePadding: 16,
      elementSize: { width: 152, height: 164 },
      safeBottomOffset: 92,
      initialEdge: "bottom-right",
    });

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!dockRef.current) return;
      const rect = dockRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
      mouseTargetRef.current = { x: nx, y: ny };
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => window.removeEventListener("pointermove", handlePointerMove);
  }, []);

  const handlePetClick = () => {
    if (wasDragged()) return;
    triggerReaction("celebrate", undefined, 1400);
    setPopoverOpen((prev) => !prev);
  };

  const clampedProgress = Math.max(0, Math.min(100, dailyProgressPercent));

  if (floating && hidden) {
    return (
      <>
        <button
          type="button"
          onClick={() => setHidden(false)}
          className="fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)]/95 px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-2xl backdrop-blur transition hover:border-[var(--accent-gold)]"
        >
          <Eye className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
          <span>{selectedPet.name}</span>
        </button>
        <PetSwitcherModal open={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const isTopAnchored = floating ? position.y < vh * 0.45 : snappedEdge.startsWith("top");
  const isLeftAnchored = floating ? position.x < vw * 0.5 : snappedEdge.endsWith("left");

  return (
    <>
      <div
        ref={dockRef}
        style={
          floating
            ? { left: `${position.x}px`, top: `${position.y}px` }
            : undefined
        }
        className={
          floating
            ? "fixed z-40 w-[108px] select-none"
            : "relative w-full px-1 pb-1.5 pt-1"
        }
      >
        {popoverOpen && (
          <div
            className={`absolute z-30 w-64 max-w-[calc(100vw-24px)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)]/95 p-3 text-[var(--text-primary)] shadow-2xl backdrop-blur-md ${
              isTopAnchored ? "top-full mt-2" : "bottom-full mb-2"
            } ${isLeftAnchored ? "left-0" : "right-0"}`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Sparkles className="h-3 w-3" /> {selectedPet.name} • CraftMind
              </span>
              <div className="flex items-center gap-1.5">
                {floating && (
                  <button
                    type="button"
                    title="Minimize pet"
                    onClick={() => {
                      setPopoverOpen(false);
                      setHidden(true);
                    }}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPopoverOpen(false)}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="mt-2 text-xs leading-relaxed text-[var(--text-primary)]/90">
              “{tipMessage}”
            </p>

            <div className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-gold)]">
                  <Flame className="h-3 w-3" /> {streakDays}-Day Streak
                </span>
                <span className="text-[var(--text-secondary)]">{clampedProgress}% Goal</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--border-hairline)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-gold)] transition-all duration-500"
                  style={{ width: `${clampedProgress}%` }}
                />
              </div>
            </div>

            <div className="mt-2.5 flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setPopoverOpen(false);
                  setModalOpen(true);
                }}
                className="w-full rounded-lg border border-[var(--accent-teal)]/50 bg-[var(--bg-pill)] py-1.5 text-xs font-medium text-[var(--accent-teal)] transition hover:border-[var(--accent-teal)] hover:bg-[var(--accent-teal)]/10"
              >
                Switch Pet (360° View)
              </button>
              {onOpenKinoTab && (
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false);
                    onOpenKinoTab();
                  }}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--accent-gold)]"
                >
                  Open Full Kino AI Room →
                </button>
              )}
            </div>
          </div>
        )}

        {/* Transparent Floating 3D Character (No Opaque Box!) */}
        <div
          role="button"
          tabIndex={0}
          {...(floating ? dragHandlers : {})}
          onClick={handlePetClick}
          onKeyDown={(e) => e.key === "Enter" && handlePetClick()}
          className={`group flex flex-col items-center touch-none ${
            floating ? (isDragging ? "cursor-grabbing" : "cursor-grab") : ""
          }`}
        >
          <div className="h-[136px] w-[144px]">
            <Pet3DStage
              pet={selectedPet}
              reaction={reaction}
              mouseTargetRef={mouseTargetRef}
            />
          </div>

          {/* Compact Floating Name + Streak Pill */}
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)]/90 px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-primary)] shadow-lg backdrop-blur-md transition group-hover:border-[var(--accent-gold)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)] animate-pulse" />
            <span>{selectedPet.name}</span>
            <span className="text-[var(--text-secondary)]">•</span>
            <span className="inline-flex items-center gap-0.5 text-[var(--accent-gold)]">
              {streakDays}d <Flame className="h-2.5 w-2.5" />
            </span>
          </div>
        </div>
      </div>

      <PetSwitcherModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
};

export default DrScreenplayPetDock;
