import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Plus, Sparkles } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';
import { extractSceneUnits, type ParsedSceneUnit } from '../studio/narrativeStructureLab';

export type BeatActTag = 'ACT_1' | 'INTERVAL' | 'ACT_2' | 'CLIMAX';

interface StoryCanvasBeatsProps {
  blocks: DraftBlock[];
  onReorderBlocks: (nextBlocks: DraftBlock[]) => void;
  onJumpToScene?: (sceneNumber: string) => void;
}

const ACT_META: Record<BeatActTag, { label: string; border: string; badge: string }> = {
  ACT_1: { label: 'Act I · Setup', border: '#D4D4D8', badge: 'text-[#D4D4D8]' },
  INTERVAL: { label: 'Midpoint / Interval', border: '#FDB833', badge: 'text-[#FDB833]' },
  ACT_2: { label: 'Act II · Escalation', border: '#CBD5E1', badge: 'text-[#CBD5E1]' },
  CLIMAX: { label: 'Act III · Climax', border: '#D97757', badge: 'text-[#D97757]' },
};

function defaultActForIndex(idx: number, total: number): BeatActTag {
  if (total <= 1) return 'ACT_1';
  const ratio = idx / (total - 1);
  if (ratio < 0.3) return 'ACT_1';
  if (ratio < 0.55) return 'INTERVAL';
  if (ratio < 0.85) return 'ACT_2';
  return 'CLIMAX';
}

const BEAT_TEMPLATES: Array<{
  id: string;
  name: string;
  desc: string;
  beats: Array<{ slug: string; beat: string }>;
}> = [
  {
    id: 'three-act',
    name: 'Three-Act Structure',
    desc: 'Classic Aristotelian act breaks with turning points.',
    beats: [
      { slug: 'EXT. NORMAL WORLD - DAY', beat: 'Opening Hook: Show the hero’s everyday flaw and world.' },
      { slug: 'INT. INCITING INCIDENT - DAY', beat: 'Inciting Incident: An unexpected event disrupts the hero’s status quo.' },
      { slug: 'EXT. POINT OF NO RETURN - NIGHT', beat: 'Act I Break: Hero commits to the journey.' },
      { slug: 'INT. MIDPOINT SHIFT - NIGHT', beat: 'Midpoint: Stakes double; false victory or devastating reveal.' },
      { slug: 'EXT. ALL IS LOST - NIGHT', beat: 'Low Point: Hero loses their plan or closest ally.' },
      { slug: 'INT. CLIMAX CONFRONTATION - NIGHT', beat: 'Climax: Final test where the hero must overcome their flaw.' },
      { slug: 'EXT. RESOLUTION - DAWN', beat: 'Resolution: The new normal after the dust settles.' },
    ],
  },
  {
    id: 'save-the-cat',
    name: 'Save the Cat (Core)',
    desc: 'Blake Snyder’s industry-standard pacing beats.',
    beats: [
      { slug: 'EXT. OPENING IMAGE - DAY', beat: 'Opening Image: Visual snapshot of the hero before change.' },
      { slug: 'INT. CATALYST - DAY', beat: 'Catalyst: Life-changing call, threat, or opportunity.' },
      { slug: 'INT. DEBATE - NIGHT', beat: 'Debate: Should the hero take the leap?' },
      { slug: 'EXT. BREAK INTO TWO - DAY', beat: 'Break Into Two: Stepping into the upside-down Act II world.' },
      { slug: 'INT. B STORY / ALLY - DAY', beat: 'B Story: Relationship or mentor that carries the theme.' },
      { slug: 'INT. MIDPOINT - NIGHT', beat: 'Midpoint: Ticking clock starts; stakes turn personal.' },
      { slug: 'EXT. DARK NIGHT OF THE SOUL - NIGHT', beat: 'Dark Night: Hero confronts their deepest doubt.' },
      { slug: 'EXT. FINALE - NIGHT', beat: 'Finale: Executing the new truth to win or lose.' },
    ],
  },
  {
    id: 'seven-point',
    name: 'Seven-Point Structure',
    desc: 'Dan Wells’ 7-point method — efficient plot scaffolding.',
    beats: [
      { slug: 'EXT. HOOK - NIGHT', beat: 'Hook: Opposite state of the ending.' },
      { slug: 'INT. PLOT TURN 1 - DAY', beat: 'Plot Turn 1: Call to conflict enters the story.' },
      { slug: 'EXT. PINCH 1 - NIGHT', beat: 'Pinch 1: Antagonist applies real pressure.' },
      { slug: 'INT. MIDPOINT - NIGHT', beat: 'Midpoint: Hero stops reacting and starts acting.' },
      { slug: 'EXT. PINCH 2 - NIGHT', beat: 'Pinch 2: Jaws of defeat close in.' },
      { slug: 'INT. PLOT TURN 2 - NIGHT', beat: 'Plot Turn 2: Final clue or realization.' },
      { slug: 'EXT. RESOLUTION - DAY', beat: 'Resolution: Final payoff of the arc.' },
    ],
  },
];

export const StoryCanvasBeats: React.FC<StoryCanvasBeatsProps> = ({
  blocks,
  onReorderBlocks,
  onJumpToScene,
}) => {
  const scenes = useMemo(() => extractSceneUnits(blocks), [blocks]);
  const [actOverrides, setActOverrides] = useState<Record<string, BeatActTag>>({});
  const [newSlug, setNewSlug] = useState('');
  const [newBeat, setNewBeat] = useState('');
  const [templatesOpen, setTemplatesOpen] = useState(scenes.length <= 1);

  const applyTemplate = (tplId: string) => {
    const tpl = BEAT_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    const stamp = Date.now();
    const startNo = scenes.length;
    const generated: DraftBlock[] = [];
    tpl.beats.forEach((item, idx) => {
      const no = String(startNo + idx + 1);
      generated.push(
        { id: `tpl-${stamp}-${idx}-s`, kind: 'slugline', text: item.slug, sceneNumber: no },
        { id: `tpl-${stamp}-${idx}-a`, kind: 'action', text: item.beat, sceneNumber: no }
      );
    });
    onReorderBlocks([...blocks, ...generated]);
    setTemplatesOpen(false);
  };

  const commitSceneOrder = (ordered: ParsedSceneUnit[]) => {
    const flattened: DraftBlock[] = [];
    ordered.forEach((unit, idx) => {
      const nextSceneNo = String(idx + 1);
      unit.blocks.forEach((b) => {
        flattened.push({ ...b, sceneNumber: nextSceneNo });
      });
    });
    onReorderBlocks(flattened);
  };

  const moveScene = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= scenes.length) return;
    const copy = [...scenes];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    commitSceneOrder(copy);
  };

  const handleAddBeatCard = (e: React.FormEvent) => {
    e.preventDefault();
    const slug = newSlug.trim() || `INT. NEW LOCATION - NIGHT`;
    const beat = newBeat.trim() || 'Key dramatic turn happens here.';
    const nextNo = String(scenes.length + 1);
    const stamp = Date.now();

    const added: DraftBlock[] = [
      { id: `beat-${stamp}-s`, kind: 'slugline', text: slug.toUpperCase(), sceneNumber: nextNo },
      { id: `beat-${stamp}-a`, kind: 'action', text: beat, sceneNumber: nextNo },
    ];
    onReorderBlocks([...blocks, ...added]);
    setNewSlug('');
    setNewBeat('');
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-6 text-[#F5F5F7] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#D4D4D8]">
            StoryCanvas · Scene Index Board
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F5F5F7]">
            Visual Beat Corkboard ({scenes.length} Scenes)
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setTemplatesOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4D8]/50 bg-[#D4D4D8]/10 px-3 py-1.5 text-xs font-semibold text-[#D4D4D8] hover:bg-[#D4D4D8]/20"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {templatesOpen ? 'Hide Beat Templates' : 'Pick a Beat Sheet Template'}
          </button>
          <span className="font-hud text-[11px] text-[#8E98A8]">
            Reorder here → DraftRoom updates instantly
          </span>
        </div>
      </header>

      {templatesOpen && (
        <div className="grid gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 sm:grid-cols-3">
          {BEAT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applyTemplate(tpl.id)}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-left transition hover:border-[#FDB833]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F5F5F7]">{tpl.name}</span>
                <span className="font-hud text-[10px] text-[#FDB833]">{tpl.beats.length} BEATS</span>
              </div>
              <p className="mt-1 text-[11px] text-[#8E98A8]">{tpl.desc}</p>
            </button>
          ))}
        </div>
      )}

      {/* Quick Add Beat Card */}
      <form
        onSubmit={handleAddBeatCard}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3"
      >
        <input
          value={newSlug}
          onChange={(e) => setNewSlug(e.target.value)}
          placeholder="Slugline (e.g. EXT. BUS STAND - NIGHT)"
          className="w-64 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 font-hud text-xs outline-none focus:border-[#FDB833]"
        />
        <input
          value={newBeat}
          onChange={(e) => setNewBeat(e.target.value)}
          placeholder="What happens in this beat?"
          className="min-w-[220px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs outline-none focus:border-[#FDB833]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-[#FDB833] px-4 py-1.5 text-xs font-semibold text-[#0A0A0A]"
        >
          <Plus className="h-3.5 w-3.5" /> Add Scene Card
        </button>
      </form>

      {/* Corkboard Grid */}
      {scenes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-hairline)] p-12 text-center text-xs text-[#525D6E]">
          No scenes yet. Add your first Scene Card above to start building your beat board.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {scenes.map((sc, idx) => {
            const actKey = actOverrides[sc.sceneNumber] ?? defaultActForIndex(idx, scenes.length);
            const meta = ACT_META[actKey];

            return (
              <div
                key={`${sc.sceneNumber}-${idx}`}
                style={{ borderTopColor: meta.border }}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-hairline)] border-t-2 bg-[var(--bg-surface)] p-4 space-y-3 transition-[transform,box-shadow,border-color] duration-200 ease-out hover:[transform:perspective(900px)_rotateX(1.5deg)_rotateY(-1.5deg)_translateY(-2px)] hover:border-[#2C3545] hover:shadow-[0_14px_30px_rgba(0,0,0,0.5)]"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-hud text-xs font-bold text-[#FDB833]">
                      SC {idx + 1}
                    </span>
                    <select
                      value={actKey}
                      onChange={(e) =>
                        setActOverrides((prev) => ({
                          ...prev,
                          [sc.sceneNumber]: e.target.value as BeatActTag,
                        }))
                      }
                      className={`rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-hud text-[10px] ${meta.badge}`}
                    >
                      {(Object.keys(ACT_META) as BeatActTag[]).map((k) => (
                        <option key={k} value={k}>
                          {ACT_META[k].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="font-hud text-xs font-semibold text-[#F5F5F7]">
                    {sc.slugline}
                  </div>
                  <p className="text-xs leading-relaxed text-[#8E98A8]">{sc.previewLine}</p>
                </div>

                <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2.5 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-hud text-[#D4D4D8]">
                    <Sparkles className="h-3 w-3" /> Tension {sc.tensionScore}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveScene(idx, -1)}
                      disabled={idx === 0}
                      title="Move Earlier"
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-[#CBD5E1] disabled:opacity-30 hover:border-[#FDB833]"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveScene(idx, 1)}
                      disabled={idx === scenes.length - 1}
                      title="Move Later"
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-[#CBD5E1] disabled:opacity-30 hover:border-[#FDB833]"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    {onJumpToScene && (
                      <button
                        type="button"
                        onClick={() => onJumpToScene(sc.sceneNumber)}
                        className="ml-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] text-[#FDB833] hover:border-[#FDB833]"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
