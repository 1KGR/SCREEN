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
  ACT_1: { label: 'Act I · Setup', border: '#38B2AC', badge: 'text-[#38B2AC]' },
  INTERVAL: { label: 'Midpoint / Interval', border: '#E5A93B', badge: 'text-[#E5A93B]' },
  ACT_2: { label: 'Act II · Escalation', border: '#60A5FA', badge: 'text-[#60A5FA]' },
  CLIMAX: { label: 'Act III · Climax', border: '#E05A4F', badge: 'text-[#E05A4F]' },
};

function defaultActForIndex(idx: number, total: number): BeatActTag {
  if (total <= 1) return 'ACT_1';
  const ratio = idx / (total - 1);
  if (ratio < 0.3) return 'ACT_1';
  if (ratio < 0.55) return 'INTERVAL';
  if (ratio < 0.85) return 'ACT_2';
  return 'CLIMAX';
}

export const StoryCanvasBeats: React.FC<StoryCanvasBeatsProps> = ({
  blocks,
  onReorderBlocks,
  onJumpToScene,
}) => {
  const scenes = useMemo(() => extractSceneUnits(blocks), [blocks]);
  const [actOverrides, setActOverrides] = useState<Record<string, BeatActTag>>({});
  const [newSlug, setNewSlug] = useState('');
  const [newBeat, setNewBeat] = useState('');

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
    const slug = newSlug.trim() || 'INT. NEW LOCATION - NIGHT';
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
    <div className="min-h-screen bg-[#06080B] p-6 text-[#F2EFE9] space-y-5">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C222B] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#38B2AC]">
            StoryCanvas · Scene Index Board
          </p>
          <h2 className="mt-1 text-lg font-semibold text-[#F2EFE9]">
            Visual Beat Corkboard ({scenes.length} Scenes)
          </h2>
        </div>
        <span className="font-hud text-[11px] text-[#8E98A8]">
          Reorder cards here → DraftRoom updates instantly (Ctrl+Z Undoable)
        </span>
      </header>

      {/* Quick Add Beat Card */}
      <form
        onSubmit={handleAddBeatCard}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-[#1C222B] bg-[#0C0F14] p-3"
      >
        <input
          value={newSlug}
          onChange={(e) => setNewSlug(e.target.value)}
          placeholder="Slugline (e.g. EXT. BUS STAND - NIGHT)"
          className="w-64 rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-1.5 font-hud text-xs outline-none focus:border-[#E5A93B]"
        />
        <input
          value={newBeat}
          onChange={(e) => setNewBeat(e.target.value)}
          placeholder="What happens in this beat?"
          className="min-w-[220px] flex-1 rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-1.5 text-xs outline-none focus:border-[#E5A93B]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-md bg-[#E5A93B] px-4 py-1.5 text-xs font-semibold text-[#06080B]"
        >
          <Plus className="h-3.5 w-3.5" /> Add Scene Card
        </button>
      </form>

      {/* Corkboard Grid */}
      {scenes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#1C222B] p-12 text-center text-xs text-[#525D6E]">
          No scenes yet. Add your first Scene Card above to start building your beat board.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {scenes.map((sc, idx) => {
            const actKey = actOverrides[sc.sceneNumber] ?? defaultActForIndex(idx, scenes.length);
            const meta = ACT_META[actKey];
            const previewLine =
              sc.blocks.find((b) => b.kind === 'action' || b.kind === 'dialogue')?.text ??
              'Scene beat awaiting action description.';

            return (
              <div
                key={`${sc.sceneNumber}-${idx}`}
                style={{ borderTopColor: meta.border }}
                className="flex flex-col justify-between rounded-xl border border-[#1C222B] border-t-2 bg-[#0C0F14] p-4 space-y-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-hud text-xs font-bold text-[#E5A93B]">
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
                      className={`rounded border border-[#1C222B] bg-[#06080B] px-2 py-0.5 font-hud text-[10px] outline-none ${meta.badge}`}
                    >
                      {(Object.keys(ACT_META) as BeatActTag[]).map((k) => (
                        <option key={k} value={k}>
                          {ACT_META[k].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <h3 className="font-hud text-xs font-semibold uppercase tracking-wide text-[#F2EFE9]">
                    {sc.slugline}
                  </h3>
                  <p className="line-clamp-3 text-xs leading-relaxed text-[#8E98A8]">
                    {previewLine}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-[#1C222B] pt-2.5 text-[11px]">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveScene(idx, -1)}
                      title="Move Earlier"
                      className="rounded border border-[#1C222B] bg-[#06080B] p-1 text-[#CBD5E1] hover:border-[#E5A93B] disabled:opacity-30"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === scenes.length - 1}
                      onClick={() => moveScene(idx, 1)}
                      title="Move Later"
                      className="rounded border border-[#1C222B] bg-[#06080B] p-1 text-[#CBD5E1] hover:border-[#E5A93B] disabled:opacity-30"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>

                  {onJumpToScene && (
                    <button
                      type="button"
                      onClick={() => onJumpToScene(sc.sceneNumber)}
                      className="inline-flex items-center gap-1 font-hud text-[10px] text-[#38B2AC] hover:underline"
                    >
                      <Sparkles className="h-3 w-3" /> Open in DraftRoom
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
