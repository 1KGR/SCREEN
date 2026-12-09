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
import { Check, Eye, EyeOff, Flame, Move, Rotate3d, Sparkles, X } from "lucide-react";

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
// 3. GLB Availability Check + Error Boundary (Safe for Vite SPA fallback)
// ---------------------------------------------------------------------------

function useModelExists(url: string): boolean | null {
  const [exists, setExists] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    fetch(url, { method: "HEAD" })
      .then((res) => {
        if (!active) return;
        const ct = res.headers.get("content-type") || "";
        // Vite returns 200 text/html for missing public assets in dev mode
        setExists(res.ok && !ct.includes("text/html"));
      })
      .catch(() => {
        if (active) setExists(false);
      });
    return () => {
      active = false;
    };
  }, [url]);

  return exists;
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
// 4. 3D Pet Mesh with Breathing + Cursor-Follow Tilt + Reactions
// ---------------------------------------------------------------------------

interface PetMeshProps {
  modelUrl: string;
  reaction: PetReaction;
  interactiveOrbit?: boolean;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
}

const PetMesh3D: React.FC<PetMeshProps> = ({
  modelUrl,
  reaction,
  interactiveOrbit = false,
  mouseTargetRef,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const { scene, animations } = useGLTF(modelUrl);
  const { actions } = useAnimations(animations, groupRef);

  // Play embedded GLB idle animation if the rigged model includes one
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

    // 1. Breathing & gentle levitation
    const breath = Math.sin(t * 2.3);
    let targetY = breath * 0.065;
    let targetScale = 1 + breath * 0.018;
    let targetZ = 0;

    // 2. Cursor-follow tilt (disabled when OrbitControls is active in modal)
    const targetRotX = interactiveOrbit ? 0 : -mouseTargetRef.current.y * 0.32;
    const targetRotY = interactiveOrbit ? 0 : mouseTargetRef.current.x * 0.55;
    let targetRotZ = 0;

    // 3. Reaction overrides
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

    if (reaction !== "celebrate" && !interactiveOrbit) {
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
// 5. Studio 3D Stage (Offline Lightformers matching Obsidian + Gold + Teal)
// ---------------------------------------------------------------------------

interface PetStageProps {
  pet: PetConfig;
  reaction: PetReaction;
  interactiveOrbit?: boolean;
  mouseTargetRef: React.MutableRefObject<{ x: number; y: number }>;
}

const Pet3DStage: React.FC<PetStageProps> = ({
  pet,
  reaction,
  interactiveOrbit = false,
  mouseTargetRef,
}) => {
  const modelExists = useModelExists(pet.modelUrl);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  // Smooth CSS 3D tilt fallback while .glb models are not yet exported
  useEffect(() => {
    if (modelExists !== false) return;
    let rafId: number;
    const loop = () => {
      setTilt({
        rx: -mouseTargetRef.current.y * 14,
        ry: mouseTargetRef.current.x * 18,
      });
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [modelExists, mouseTargetRef]);

  const fallback2D = (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
      <img
        src={pet.fallbackImg}
        alt={pet.name}
        draggable={false}
        style={{
          transform: `perspective(600px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) ${
            reaction === "celebrate"
              ? "translateY(-8px) scale(1.06)"
              : reaction === "focus"
                ? "scale(1.05)"
                : reaction === "thinking"
                  ? "rotateZ(-4deg)"
                  : ""
          }`,
          transition: reaction !== "idle" ? "transform 180ms ease-out" : "transform 90ms linear",
        }}
        className="h-[88%] w-[88%] select-none rounded-xl object-contain drop-shadow-[0_10px_18px_rgba(229,169,59,0.18)]"
      />
    </div>
  );

  if (modelExists === false) {
    return fallback2D;
  }

  return (
    <CanvasErrorBoundary fallback={fallback2D}>
      <Canvas
        dpr={[1, 1.5]}
        frameloop="always"
        camera={{ position: [0, 0.15, 3.1], fov: 36 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
        className="h-full w-full"
      >
        <ambientLight intensity={0.65} />
        <spotLight
          position={[3, 4, 4]}
          angle={0.45}
          penumbra={1}
          intensity={1.6}
          color="#F2EFE9"
        />
        <directionalLight position={[-3, 2, -2]} intensity={1.8} color="#E5A93B" />
        <directionalLight position={[3, -1, -1.5]} intensity={1.1} color="#38B2AC" />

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

        <Suspense fallback={null}>
          {modelExists && (
            <PetMesh3D
              modelUrl={pet.modelUrl}
              reaction={reaction}
              interactiveOrbit={interactiveOrbit}
              mouseTargetRef={mouseTargetRef}
            />
          )}
        </Suspense>

        <ContactShadows
          position={[0, -0.95, 0]}
          opacity={0.45}
          scale={3.5}
          blur={2.4}
          far={2}
          color="#000000"
        />

        {interactiveOrbit && (
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate
            autoRotateSpeed={2.2}
            minPolarAngle={Math.PI / 3}
            maxPolarAngle={Math.PI / 1.8}
          />
        )}
      </Canvas>
    </CanvasErrorBoundary>
  );
};

// ---------------------------------------------------------------------------
// 6. Pet Switcher Modal (360° Interactive Preview + 4 Selectable Cards)
// ---------------------------------------------------------------------------

interface PetSwitcherModalProps {
  open: boolean;
  onClose: () => void;
}

const PetSwitcherModal: React.FC<PetSwitcherModalProps> = ({ open, onClose }) => {
  const { selectedPet, setSelectedPetId, triggerReaction } = usePetReaction();
  const [previewId, setPreviewId] = useState<PetId>(selectedPet.id);
  const dummyMouseRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    if (open) setPreviewId(selectedPet.id);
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
                <Rotate3d className="h-3.5 w-3.5" /> Drag 360°
              </span>
            </div>

            <div className="my-2 h-48 w-full">
              <Pet3DStage
                pet={previewPet}
                reaction="idle"
                interactiveOrbit
                mouseTargetRef={dummyMouseRef}
              />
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
// 7. Main Docked Sidebar Component: <DrScreenplayPetDock />
// ---------------------------------------------------------------------------

export interface DrScreenplayPetDockProps {
  streakDays?: number;
  dailyProgressPercent?: number;
  compact?: boolean;
  floating?: boolean;
  onOpenKinoTab?: () => void;
}

const FLOAT_POS_KEY = "dr_screenplay_pet_float_pos_v1";

export const DrScreenplayPetDock: React.FC<DrScreenplayPetDockProps> = ({
  streakDays = 12,
  dailyProgressPercent = 82,
  compact = false,
  floating = true,
  onOpenKinoTab,
}) => {
  const { selectedPet, reaction, tipMessage, triggerReaction } = usePetReaction();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(FLOAT_POS_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { x: number; y: number };
          if (typeof parsed.x === "number" && typeof parsed.y === "number") {
            return parsed;
          }
        }
      } catch {
        // ignore
      }
      return {
        x: Math.max(20, window.innerWidth - 184),
        y: Math.max(80, window.innerHeight - 220),
      };
    }
    return { x: 1080, y: 520 };
  });
  const dragOffset = useRef<{ dx: number; dy: number; moved: boolean }>({
    dx: 0,
    dy: 0,
    moved: false,
  });
  const mouseTargetRef = useRef({ x: 0, y: 0 });
  const dockRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (dragging) {
        dragOffset.current.moved = true;
        const maxX = Math.max(20, window.innerWidth - 170);
        const maxY = Math.max(20, window.innerHeight - 190);
        const nextX = Math.min(maxX, Math.max(12, e.clientX - dragOffset.current.dx));
        const nextY = Math.min(maxY, Math.max(12, e.clientY - dragOffset.current.dy));
        setPos({ x: nextX, y: nextY });
      }
      if (!dockRef.current) return;
      const rect = dockRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / 360));
      const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / 360));
      mouseTargetRef.current = { x: nx, y: ny };
    };

    const handlePointerUp = () => {
      if (!dragging) return;
      setDragging(false);
      try {
        window.localStorage.setItem(FLOAT_POS_KEY, JSON.stringify(pos));
      } catch {
        // ignore
      }
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [dragging, pos]);

  const handlePetClick = () => {
    if (dragOffset.current.moved) {
      dragOffset.current.moved = false;
      return;
    }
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
          className="fixed right-4 bottom-4 z-50 inline-flex items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] shadow-2xl transition hover:border-[var(--accent-gold)]"
        >
          <Eye className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
          <span>{selectedPet.name}</span>
        </button>
        <PetSwitcherModal open={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  if (compact && !floating) {
    return (
      <>
        <div ref={dockRef} className="relative flex justify-center py-1.5">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            title={`${selectedPet.name} — Click to switch 3D companion`}
            className="relative h-9 w-9 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] transition hover:border-[var(--accent-gold)]"
          >
            <img
              src={selectedPet.fallbackImg}
              alt={selectedPet.name}
              className="h-full w-full object-cover"
            />
            <span className="absolute right-0.5 bottom-0.5 h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)]" />
          </button>
        </div>
        <PetSwitcherModal open={modalOpen} onClose={() => setModalOpen(false)} />
      </>
    );
  }

  return (
    <>
      <div
        ref={dockRef}
        style={
          floating
            ? { left: `${pos.x}px`, top: `${pos.y}px` }
            : undefined
        }
        className={
          floating
            ? "fixed z-50 w-[160px] select-none"
            : "relative w-full px-1 pb-1.5 pt-1"
        }
      >
        {popoverOpen && (
          <div
            className={`z-30 mb-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3 text-[var(--text-primary)] shadow-[0_-12px_32px_rgba(0,0,0,0.65)] ${
              floating
                ? "absolute right-0 bottom-full w-64"
                : "absolute bottom-[calc(100%-2px)] left-1 right-1"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-gold)]">
                <Sparkles className="h-3 w-3" /> {selectedPet.name} • CraftMind
              </span>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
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
                Switch Pet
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

        <div
          role="button"
          tabIndex={0}
          onPointerDown={(e) => {
            if (!floating) return;
            dragOffset.current = {
              dx: e.clientX - pos.x,
              dy: e.clientY - pos.y,
              moved: false,
            };
            setDragging(true);
          }}
          onClick={handlePetClick}
          onKeyDown={(e) => e.key === "Enter" && handlePetClick()}
          className={`group relative flex flex-col items-center overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)]/95 p-2 shadow-2xl backdrop-blur-md transition hover:border-[var(--accent-gold)]/70 ${
            floating ? (dragging ? "cursor-grabbing" : "cursor-grab") : ""
          }`}
        >
          <div className="flex w-full items-center justify-between px-1">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold tracking-wide text-[var(--text-primary)]">
              {floating && <Move className="h-2.5 w-2.5 text-[var(--text-secondary)]" />}
              {selectedPet.name}
            </span>
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--accent-teal)]">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-teal)] animate-pulse" />
                {reaction === "idle" ? "Live" : reaction}
              </span>
              {floating && (
                <button
                  type="button"
                  title="Minimize pet"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPopoverOpen(false);
                    setHidden(true);
                  }}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <EyeOff className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="h-[132px] w-[140px] cursor-pointer">
            <Pet3DStage
              pet={selectedPet}
              reaction={reaction}
              mouseTargetRef={mouseTargetRef}
            />
          </div>

          <div className="flex w-full items-center justify-between border-t border-[var(--border-hairline)]/80 pt-1.5 text-[10px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1 text-[var(--accent-gold)]">
              <Flame className="h-3 w-3" /> {streakDays}d
            </span>
            <span className="transition group-hover:text-[var(--text-primary)]">
              Click for tip ▴
            </span>
          </div>
        </div>
      </div>

      <PetSwitcherModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
};

export default DrScreenplayPetDock;
