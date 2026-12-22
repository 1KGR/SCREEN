import React, { useEffect, useRef, useState } from "react";

type Phase = "iris" | "slash" | "hold" | "fadeout";

interface DirectorFrameHeroProps {
  /** Path to exact transparent logo in /public */
  logoSrc?: string;
  onEnterStudio?: () => void;
}

/**
 * Minimal Netflix-style auto-dismissing studio splash (zero buttons, zero text clutter).
 * Plays a crisp precision aperture -> crimson slash -> logo hold -> smooth dissolve into Hub.
 */
function playTudum(ctx: AudioContext | null) {
  if (!ctx || ctx.state === "suspended") return;
  try {
    const now = ctx.currentTime;
    // Deep cinematic sub-bass swell + crisp harmonic click
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(68, now);
    sub.frequency.exponentialRampToValueAtTime(42, now + 0.9);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.24, now + 0.08);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
    sub.connect(subGain).connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 1.1);

    const fifth = ctx.createOscillator();
    const fifthGain = ctx.createGain();
    fifth.type = "triangle";
    fifth.frequency.setValueAtTime(102, now + 0.04);
    fifth.frequency.exponentialRampToValueAtTime(63, now + 0.85);
    fifthGain.gain.setValueAtTime(0.0001, now + 0.04);
    fifthGain.gain.exponentialRampToValueAtTime(0.07, now + 0.14);
    fifthGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);
    fifth.connect(fifthGain).connect(ctx.destination);
    fifth.start(now + 0.04);
    fifth.stop(now + 0.96);
  } catch {
    // Ignore autoplay restrictions gracefully
  }
}

export const DirectorFrameHero: React.FC<DirectorFrameHeroProps> = ({
  logoSrc = "/logo-dark.png",
  onEnterStudio,
}) => {
  const [phase, setPhase] = useState<Phase>("iris");
  const audioRef = useRef<AudioContext | null>(null);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onEnterStudio?.();
  };

  useEffect(() => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        audioRef.current = new Ctx();
        playTudum(audioRef.current);
      }
    } catch {
      // ignore audio failures
    }

    const t1 = window.setTimeout(() => setPhase("slash"), 520);
    const t2 = window.setTimeout(() => setPhase("hold"), 880);
    const t3 = window.setTimeout(() => setPhase("fadeout"), 2150);
    const t4 = window.setTimeout(finish, 2650);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        finish();
      }
    };
    window.addEventListener("keydown", onKey);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.clearTimeout(t4);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div
      onClick={finish}
      role="presentation"
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#040507] transition-opacity duration-500 ease-out cursor-pointer ${
        phase === "fadeout" ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <style>{`
        @keyframes splashIris {
          0% { transform: scale(0.92); opacity: 0; clip-path: inset(18% 22% 18% 22%); }
          100% { transform: scale(1); opacity: 1; clip-path: inset(0% 0% 0% 0%); }
        }
        @keyframes splashSlash {
          0% { transform: translate(110px, -110px) rotate(34deg) scaleY(0.15); opacity: 0; }
          35% { opacity: 1; }
          100% { transform: translate(-110px, 110px) rotate(34deg) scaleY(1); opacity: 0; }
        }
        @keyframes splashBreath {
          0% { transform: scale(1); }
          100% { transform: scale(1.045); }
        }
      `}</style>

      <div className="relative flex items-center justify-center">
        {/* Crisp Crimson Cut matching exact logo slash angle */}
        {phase === "slash" && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute z-20 h-[260px] w-[3px] bg-[#E11D2E]"
            style={{ animation: "splashSlash 0.36s cubic-bezier(0.22, 1, 0.36, 1) forwards" }}
          />
        )}

        {/* Exact Brand Logo — Clean, Matte, Zero Artificial Glow */}
        <img
          src={logoSrc}
          alt="Dr.Screenplay"
          draggable={false}
          style={{
            animation:
              phase === "iris"
                ? "splashIris 0.55s cubic-bezier(0.22, 1, 0.36, 1) forwards"
                : phase === "hold" || phase === "fadeout"
                ? "splashBreath 1.4s cubic-bezier(0.22, 1, 0.36, 1) forwards"
                : undefined,
          }}
          className="h-[190px] w-auto select-none object-contain sm:h-[230px]"
        />
      </div>
    </div>
  );
};

export default DirectorFrameHero;
