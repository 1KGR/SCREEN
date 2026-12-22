import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { BookMarked, MapPin, Network, Save, Sparkles, Users } from "lucide-react";
import { api } from "../lib/api";
import type { CharacterItem, LocationItem, SceneItem } from "../lib/types";

interface Props {
  projectId: number;
  scenes: SceneItem[];
  onSetLock: boolean;
}

export function VisualBibleView({ projectId, scenes, onSetLock }: Props) {
  const { t } = useTranslation();
  const [characters, setCharacters] = useState<CharacterItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [savedId, setSavedId] = useState<string>("");

  useEffect(() => {
    api
      .getBible(projectId)
      .then((data) => {
        setCharacters(data.characters);
        setLocations(data.locations);
      })
      .catch(() => {});
  }, [projectId]);

  async function saveCharacter(c: CharacterItem) {
    if (onSetLock) return;
    await api.updateCharacterBible(c.id, {
      description: c.description,
      wardrobe_notes: c.wardrobe_notes ?? "",
      arc_summary: c.arc_summary ?? "",
      notes: c.notes,
      color_hex: c.color_hex,
    });
    setSavedId(`char-${c.id}`);
    setTimeout(() => setSavedId(""), 2000);
  }

  async function saveLocation(loc: LocationItem) {
    if (onSetLock) return;
    await api.updateLocationBible(loc.id, {
      description: loc.description,
      lighting_notes: loc.lighting_notes,
      palette_hex: loc.palette_hex,
    });
    setSavedId(`loc-${loc.id}`);
    setTimeout(() => setSavedId(""), 2000);
  }

  const graph = useMemo(() => {
    // Filter out slugline leaks and rank top 10 speaking/recurring cast across scenes
    const validChars = characters.filter(
      (c) => !/\b(DAY|NIGHT|CORRIDOR|LODGE|INT\.|EXT\.|ROOM|STREET)\b/i.test(c.name) && c.name.trim().length >= 2,
    );
    const ranked = [...validChars].sort((a, b) => {
      const countA = scenes.filter((s) => s.body_text.toUpperCase().includes(a.name.toUpperCase())).length;
      const countB = scenes.filter((s) => s.body_text.toUpperCase().includes(b.name.toUpperCase())).length;
      return countB - countA;
    });
    const nodes = ranked.slice(0, 10).map((c, idx, arr) => {
      const angle = (idx / Math.max(1, arr.length)) * Math.PI * 2 - Math.PI / 2;
      const r = arr.length <= 2 ? 70 : 95;
      return {
        char: c,
        x: 210 + Math.cos(angle) * r,
        y: 130 + Math.sin(angle) * r,
      };
    });
    const edges: Array<{ from: (typeof nodes)[number]; to: (typeof nodes)[number]; weight: number }> = [];
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i].char.name.toUpperCase();
        const b = nodes[j].char.name.toUpperCase();
        const shared = scenes.filter(
          (s) => s.body_text.toUpperCase().includes(a) && s.body_text.toUpperCase().includes(b),
        ).length;
        if (shared > 0) {
          edges.push({ from: nodes[i], to: nodes[j], weight: shared });
        }
      }
    }
    return { nodes, edges };
  }, [characters, scenes]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="inline-flex items-center gap-2 text-xl font-semibold tracking-tight">
            <BookMarked className="h-4 w-4 text-[var(--accent-amber)]" />
            {t("bible.title")}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">{t("bible.subtitle")}</p>
        </div>
        <button
          type="button"
          disabled={onSetLock}
          onClick={async () => {
            const enriched = await api.aiEnrichBible(projectId);
            setCharacters(enriched.characters);
            setLocations(enriched.locations);
          }}
          className="pc-btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs disabled:opacity-40"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t("aiDrawer.autoBible")}
        </button>
      </div>

      {/* Character Relationship Graph */}
      {graph.nodes.length >= 2 && (
        <section className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Network className="h-4 w-4 text-[var(--accent-amber)]" />
              {t("bible.relationshipGraph")}
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">{t("bible.relationshipHint")}</span>
          </div>
          <svg viewBox="0 0 420 260" className="h-56 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            {graph.edges.map((e, idx) => {
              const mx = (e.from.x + e.to.x) / 2;
              const my = (e.from.y + e.to.y) / 2;
              return (
                <g key={idx}>
                  <line
                    x1={e.from.x}
                    y1={e.from.y}
                    x2={e.to.x}
                    y2={e.to.y}
                    stroke="#d99b26"
                    strokeOpacity={0.55}
                    strokeWidth={Math.min(4, 1 + e.weight)}
                  />
                  <circle cx={mx} cy={my} r={9} fill="#14161b" stroke="#d99b26" strokeWidth={1} />
                  <text x={mx} y={my + 3} textAnchor="middle" fill="#f5e6c8" fontSize={9} fontWeight={600}>
                    {e.weight}
                  </text>
                </g>
              );
            })}
            {graph.nodes.map((n) => (
              <g key={n.char.id}>
                <circle cx={n.x} cy={n.y} r={20} fill="#181b22" stroke={n.char.color_hex} strokeWidth={2.5} />
                <text x={n.x} y={n.y + 3} textAnchor="middle" fill="#f3f4f6" fontSize={9} fontWeight={700}>
                  {n.char.name.slice(0, 10)}
                </text>
              </g>
            ))}
          </svg>
        </section>
      )}

      {/* Shared Characters */}
      <section className="space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <Users className="h-4 w-4 text-[var(--accent-sky)]" />
          {t("bible.characters")} ({characters.length})
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {characters.map((c) => {
            const count = scenes.filter((s) => s.body_text.toUpperCase().includes(c.name.toUpperCase())).length;
            return (
              <div
                key={c.id}
                className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                style={{ borderTopWidth: 4, borderTopColor: c.color_hex }}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      disabled={onSetLock}
                      value={c.color_hex}
                      onChange={(e) =>
                        setCharacters((prev) =>
                          prev.map((x) => (x.id === c.id ? { ...x, color_hex: e.target.value } : x)),
                        )
                      }
                      className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                    />
                    <span className="text-base font-bold">{c.name}</span>
                  </div>
                  <span className="rounded-full bg-[var(--bg-canvas)] px-2.5 py-0.5 text-xs text-[var(--text-muted)]">
                    {count} scenes
                  </span>
                </div>

                <input
                  disabled={onSetLock}
                  value={c.description}
                  placeholder="Character bio / physical presence..."
                  onChange={(e) =>
                    setCharacters((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, description: e.target.value } : x)),
                    )
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <input
                  disabled={onSetLock}
                  value={c.wardrobe_notes ?? ""}
                  placeholder="Wardrobe & visual motif..."
                  onChange={(e) =>
                    setCharacters((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, wardrobe_notes: e.target.value } : x)),
                    )
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
                />
                <textarea
                  rows={2}
                  disabled={onSetLock}
                  value={c.arc_summary ?? ""}
                  placeholder="Want / Need / Emotional Arc across revisions..."
                  onChange={(e) =>
                    setCharacters((prev) =>
                      prev.map((x) => (x.id === c.id ? { ...x, arc_summary: e.target.value } : x)),
                    )
                  }
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 text-xs"
                />
                <div className="flex items-center justify-between">
                  <span className="text-xs text-emerald-300">{savedId === `char-${c.id}` ? "Saved!" : ""}</span>
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() => saveCharacter(c)}
                    className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs"
                  >
                    <Save className="h-3.5 w-3.5" />
                    Save Profile
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Shared Locations */}
      <section className="space-y-3">
        <h3 className="inline-flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <MapPin className="h-4 w-4 text-emerald-400" />
          {t("bible.locations")} ({locations.length})
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {locations.map((loc) => (
            <div
              key={loc.id}
              className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
              style={{ borderLeftWidth: 5, borderLeftColor: loc.palette_hex }}
            >
              <div className="flex items-center justify-between">
                <span className="font-screenplay text-sm font-bold">
                  {loc.int_ext}. {loc.name}
                </span>
                <input
                  type="color"
                  disabled={onSetLock}
                  value={loc.palette_hex}
                  onChange={(e) =>
                    setLocations((prev) =>
                      prev.map((x) => (x.id === loc.id ? { ...x, palette_hex: e.target.value } : x)),
                    )
                  }
                  className="h-5 w-5 cursor-pointer border-0 bg-transparent p-0"
                />
              </div>
              <input
                disabled={onSetLock}
                value={loc.description}
                placeholder="Production design & set architecture..."
                onChange={(e) =>
                  setLocations((prev) =>
                    prev.map((x) => (x.id === loc.id ? { ...x, description: e.target.value } : x)),
                  )
                }
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <input
                disabled={onSetLock}
                value={loc.lighting_notes}
                placeholder="Cinematography lighting & lens palette notes..."
                onChange={(e) =>
                  setLocations((prev) =>
                    prev.map((x) => (x.id === loc.id ? { ...x, lighting_notes: e.target.value } : x)),
                  )
                }
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs"
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-emerald-300">{savedId === `loc-${loc.id}` ? "Saved!" : ""}</span>
                <button
                  type="button"
                  disabled={onSetLock}
                  onClick={() => saveLocation(loc)}
                  className="pc-btn-primary inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs"
                >
                  <Save className="h-3.5 w-3.5" />
                  Save Location
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
