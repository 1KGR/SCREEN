import { CloudRain, Flame, Moon, Sparkles, Sun } from "lucide-react";

export type SceneMood = "auto" | "rain" | "noir" | "dawn" | "climax" | "off";

export function detectSceneMood(sceneText: string): Exclude<SceneMood, "auto" | "off"> {
  const tail = sceneText.slice(-700).toLowerCase();
  if (/\b(rain|storm|monsoon|mazhai|mazha|thunder|drizzle|wet)\b/.test(tail)) {
    return "rain";
  }
  if (/\b(climax|gun|knife|betray|shock|blood|chase|match cut|scream|trap)\b/.test(tail)) {
    return "climax";
  }
  if (/\b(dawn|sunrise|morning|kaalai|vidiyal|golden|sunlight)\b/.test(tail)) {
    return "dawn";
  }
  return "noir";
}

export const MOOD_META: Record<
  Exclude<SceneMood, "auto" | "off">,
  { label: string; glow: string; border: string; Icon: typeof Moon }
> = {
  rain: {
    label: "Monsoon Rain",
    glow: "radial-gradient(circle at 50% 15%, rgba(56, 178, 172, 0.14), transparent 65%)",
    border: "rgba(56, 178, 172, 0.35)",
    Icon: CloudRain,
  },
  noir: {
    label: "Nocturnal Noir",
    glow: "radial-gradient(circle at 50% 10%, rgba(229, 169, 59, 0.11), transparent 65%)",
    border: "rgba(229, 169, 59, 0.25)",
    Icon: Moon,
  },
  dawn: {
    label: "Golden Dawn",
    glow: "radial-gradient(circle at 50% 10%, rgba(245, 158, 11, 0.16), transparent 65%)",
    border: "rgba(245, 158, 11, 0.35)",
    Icon: Sun,
  },
  climax: {
    label: "Peak Climax",
    glow: "radial-gradient(circle at 50% 15%, rgba(224, 90, 79, 0.16), transparent 65%)",
    border: "rgba(224, 90, 79, 0.42)",
    Icon: Flame,
  },
};

export function SceneAtmosphereStage({
  mode,
  sceneText,
  children,
}: {
  mode: SceneMood;
  sceneText: string;
  children: React.ReactNode;
}) {
  const activeMood = mode === "off" ? null : mode === "auto" ? detectSceneMood(sceneText) : mode;
  const meta = activeMood ? MOOD_META[activeMood] : null;

  return (
    <div
      className={`relative rounded-2xl transition-all duration-700 ${
        activeMood === "climax" ? "pc-climax-pulse" : ""
      }`}
      style={
        meta
          ? {
              backgroundImage: meta.glow,
              boxShadow: `inset 0 0 0 1px ${meta.border}`,
            }
          : undefined
      }
    >
      {/* Subtle 35mm Celluloid Film Grain */}
      {mode !== "off" && (
        <div
          aria-hidden="true"
          className="pc-film-grain pointer-events-none absolute inset-0 rounded-2xl opacity-40"
        />
      )}

      {/* Animated Rain Overlay when Monsoon/Rain mood is active */}
      {activeMood === "rain" && (
        <div
          aria-hidden="true"
          className="pc-rain-overlay pointer-events-none absolute inset-0 overflow-hidden rounded-2xl opacity-55"
        />
      )}

      <div className="relative z-10">{children}</div>
    </div>
  );
}

export function AtmospherePill({
  mode,
  sceneText,
  onChange,
}: {
  mode: SceneMood;
  sceneText: string;
  onChange: (next: SceneMood) => void;
}) {
  const resolved = mode === "off" ? null : mode === "auto" ? detectSceneMood(sceneText) : mode;
  const Icon = resolved ? MOOD_META[resolved].Icon : Sparkles;

  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[11px]">
      <Icon className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
      <select
        aria-label="Scene Atmosphere Mode"
        value={mode}
        onChange={(e) => onChange(e.target.value as SceneMood)}
        className="bg-transparent font-medium text-[var(--text-primary)] outline-none"
      >
        <option value="auto">
          Atmosphere: Auto ({resolved ? MOOD_META[resolved].label : "Noir"})
        </option>
        <option value="rain">Rain / Monsoon</option>
        <option value="noir">Nocturnal Noir</option>
        <option value="dawn">Golden Dawn</option>
        <option value="climax">Peak Climax</option>
        <option value="off">Atmosphere: Off</option>
      </select>
    </div>
  );
}
