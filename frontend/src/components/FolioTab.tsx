import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookMarked, Check, Film, FolderOpen, Plus, RotateCcw, StickyNote, Trash2 } from 'lucide-react';
import type { DraftBlock } from '../studio/scriptCraftEngine';

export interface FolioProjectMeta {
  title: string;
  writer: string;
  director: string;
  genre: string;
  language: 'English' | 'Tamil' | 'Tanglish';
  logline: string;
  productionBanner?: string;
  synopsis?: string;
  treatmentSummary?: string;
  history: {
    present: DraftBlock[];
  };
}

interface FolioTabProps {
  project: FolioProjectMeta;
  onUpdateMeta: (patch: Partial<FolioProjectMeta>) => void;
  onOpenDraftRoom?: () => void;
  onOpenVaultBind?: () => void;
}

type FolderId = 'credits' | 'treatment' | 'pinboard';

interface DeskCard {
  id: string;
  stamp: 'SCENE' | 'CAST' | 'NOTE' | 'TONE';
  title: string;
  body: string;
  x: number;
  y: number;
  rot: number;
  accent: string;
}

const GENRES = [
  'Thriller',
  'Psychological Horror',
  'Drama',
  'Action',
  'Romance',
  'Sci-Fi',
  'Comedy',
];

const LANGUAGES: Array<FolioProjectMeta['language']> = ['English', 'Tamil', 'Tanglish'];

function buildSeedCards(project: FolioProjectMeta): DeskCard[] {
  const blocks = project.history.present;
  const firstSlugIdx = blocks.findIndex((b) => b.kind === 'slugline');
  const scriptBodyBlocks = firstSlugIdx >= 0 ? blocks.slice(firstSlugIdx) : blocks;

  const scenes = scriptBodyBlocks.filter((b) => b.kind === 'slugline').slice(0, 3);
  const forbidden = new Set(
    [project.title, project.director, project.writer, 'NOTE', 'TITLE', 'DRAFT', 'END']
      .map((s) => (s || '').trim().toUpperCase())
      .filter(Boolean)
  );

  const chars = Array.from(
    new Set(
      scriptBodyBlocks
        .filter((b) => b.kind === 'character')
        .map((b) => b.text.replace(/\s*\([^)]+\)/g, '').trim().toUpperCase())
        .filter(
          (c) =>
            c.length >= 2 &&
            c.length <= 24 &&
            !forbidden.has(c) &&
            !/^(INT\.?|EXT\.?|CUT\b|FADE\b|WRITTEN BY|DIRECTED BY)/i.test(c)
        )
    )
  ).slice(0, 2);

  const cleanLogline =
    project.logline && project.logline.trim().length > 10 && !/^note\b/i.test(project.logline.trim())
      ? project.logline.trim()
      : project.synopsis?.trim() ||
        'Keep the camera anchored to physical behavior. Let props, framing, and silence carry subtext.';

  const cards: DeskCard[] = [
    {
      id: 'seed-tone',
      stamp: 'TONE',
      title: `${(project.title || 'UNTITLED').toUpperCase()} · DIRECTION`,
      body: cleanLogline,
      x: 28,
      y: 26,
      rot: -1.4,
      accent: '#E5A93B',
    },
  ];

  scenes.forEach((sc, idx) => {
    cards.push({
      id: `seed-sc-${idx}`,
      stamp: 'SCENE',
      title: `SC ${sc.sceneNumber || idx + 1}`,
      body: sc.text,
      x: 280 + idx * 215,
      y: 34 + (idx % 2) * 34,
      rot: idx % 2 === 0 ? 1.2 : -1.1,
      accent: '#38B2AC',
    });
  });

  chars.forEach((ch, idx) => {
    cards.push({
      id: `seed-ch-${idx}`,
      stamp: 'CAST',
      title: ch,
      body: 'Core objective & hidden flaw in Act I.',
      x: 46 + idx * 250,
      y: 220,
      rot: idx % 2 === 0 ? 1.1 : -1.5,
      accent: '#D97757',
    });
  });

  return cards;
}

export const FolioTab: React.FC<FolioTabProps> = ({
  project,
  onUpdateMeta,
  onOpenDraftRoom,
  onOpenVaultBind,
}) => {
  const [activeFolder, setActiveFolder] = useState<FolderId>('credits');
  const storageKey = `dr_screenplay_desk_v2_${(project.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

  const [deskCards, setDeskCards] = useState<DeskCard[]>(() => {
    if (typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as DeskCard[];
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {
        // fallback to seed
      }
    }
    return buildSeedCards(project);
  });

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [hoveredCardId, setHoveredCardId] = useState<string | null>(null);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');

  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const deskRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(deskCards));
    } catch {
      // ignore storage errors
    }
  }, [deskCards, storageKey]);

  const sceneCount = useMemo(
    () => project.history.present.filter((b) => b.kind === 'slugline').length,
    [project.history.present]
  );
  const wordCount = useMemo(
    () =>
      project.history.present.reduce(
        (sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length,
        0
      ),
    [project.history.present]
  );

  const handlePointerDownCard = (e: React.PointerEvent<HTMLDivElement>, card: DeskCard) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingId(card.id);
    dragRef.current = {
      id: card.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: card.x,
      origY: card.y,
    };
    setDeskCards((prev) => [...prev.filter((c) => c.id !== card.id), card]);
  };

  const handlePointerMoveCard = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const maxW = deskRef.current ? Math.max(260, deskRef.current.clientWidth - 235) : 700;
    const nextX = Math.max(8, Math.min(maxW, drag.origX + dx));
    const nextY = Math.max(8, Math.min(330, drag.origY + dy));
    setDeskCards((prev) =>
      prev.map((c) => (c.id === drag.id ? { ...c, x: nextX, y: nextY } : c))
    );
  };

  const handlePointerUpCard = () => {
    dragRef.current = null;
    setDraggingId(null);
  };

  const addDeskNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim() && !newNoteBody.trim()) return;
    const card: DeskCard = {
      id: `note-${Date.now()}`,
      stamp: 'NOTE',
      title: (newNoteTitle.trim() || 'DIRECTOR MARGIN NOTE').toUpperCase(),
      body: newNoteBody.trim() || 'Key visual or subtext reminder.',
      x: 40 + (deskCards.length % 4) * 55,
      y: 45 + (deskCards.length % 3) * 45,
      rot: (deskCards.length % 2 === 0 ? -1 : 1) * 1.4,
      accent: '#E5A93B',
    };
    setDeskCards((prev) => [...prev, card]);
    setNewNoteTitle('');
    setNewNoteBody('');
  };

  const folders: Array<{ id: FolderId; code: string; label: string; color: string }> = [
    { id: 'credits', code: '01', label: 'Title & Credits', color: '#E5A93B' },
    { id: 'treatment', code: '02', label: 'Logline & Treatment', color: '#38B2AC' },
    { id: 'pinboard', code: '03', label: "Director's Desk Pinboard", color: '#D97757' },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] p-6 text-[#F2EFE9] space-y-5">
      <style>{`
        @keyframes folioUnfold {
          0% { opacity: 0.65; transform: perspective(1100px) rotateX(2deg) translateY(4px); }
          100% { opacity: 1; transform: perspective(1100px) rotateX(0deg) translateY(0px); }
        }
      `}</style>

      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#E5A93B]">
            Folio · Director&apos;s Archive Desk
          </p>
          <h2 className="mt-1 font-cinema-serif text-xl font-semibold text-[#F2EFE9]">
            {project.title || 'UNTITLED FILM'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 font-hud text-[10px] text-[#38B2AC]">
            <Check className="h-3 w-3" /> Auto-Synced to VaultBind
          </span>
          {onOpenDraftRoom && (
            <button
              type="button"
              onClick={onOpenDraftRoom}
              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-xs text-[#F2EFE9] transition hover:border-[#E5A93B]"
            >
              Open DraftRoom
            </button>
          )}
          {onOpenVaultBind && (
            <button
              type="button"
              onClick={onOpenVaultBind}
              className="rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B] transition hover:brightness-105"
            >
              Compile VaultBind PDF
            </button>
          )}
        </div>
      </header>

      {/* Stacked Archival Folder Tabs */}
      <div>
        <div className="flex flex-wrap items-end gap-1.5 pl-2">
          {folders.map((f) => {
            const active = activeFolder === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setActiveFolder(f.id)}
                className={`relative flex items-center gap-2 rounded-t-lg border-x border-t px-4 py-2 text-xs font-semibold transition-all duration-200 ${
                  active
                    ? '-mb-px z-10 translate-y-0 border-[#2C3545] bg-[var(--bg-surface)] text-[#F2EFE9]'
                    : 'translate-y-0.5 border-[#171C24] bg-[#090B0F] text-[#8E98A8] hover:translate-y-0 hover:text-[#F2EFE9]'
                }`}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: f.color }} />
                <span className="font-mono text-[10px] opacity-70">{f.code}</span>
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>

        {/* Unfolded Archive Folder Body with 3D Depth Transition */}
        <div
          key={activeFolder}
          style={{ animation: 'folioUnfold 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
          className="relative rounded-b-xl rounded-tr-xl border border-[#2C3545] bg-[var(--bg-surface)] p-5 shadow-[0_18px_40px_rgba(0,0,0,0.45)]"
        >
          {/* Folder 01: Title & Credits */}
          {activeFolder === 'credits' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <aside className="lg:col-span-5">
                <div className="viewfinder-frame flex min-h-[380px] flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[#080A0E] p-8 text-center transition-transform duration-300 hover:[transform:perspective(900px)_rotateY(1.5deg)_rotateX(1deg)]">
                  <div className="font-hud text-[10px] uppercase tracking-[0.24em] text-[#8E98A8]">
                    {(project.productionBanner || 'KATHAI KURAL PRODUCTIONS').toUpperCase()}
                  </div>

                  <div className="space-y-3 py-8">
                    <h1 className="font-cinema-serif text-3xl font-semibold tracking-wider text-[#E5A93B]">
                      {(project.title || 'UNTITLED FILM').toUpperCase()}
                    </h1>
                    <p className="font-script text-xs text-[#CBD5E1]">
                      Written by {project.writer || '—'}
                    </p>
                    <p className="font-script text-xs text-[#8E98A8]">
                      Directed by {project.director || '—'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-4 font-hud text-[10px] text-[#8E98A8]">
                    <span>{project.genre.toUpperCase()} · {project.language.toUpperCase()}</span>
                    <span>{sceneCount} SCENES · {wordCount} WORDS</span>
                  </div>
                </div>
              </aside>

              <section className="lg:col-span-7 space-y-4">
                <div className="flex items-center gap-1.5 font-hud text-[11px] uppercase tracking-wider text-[#38B2AC]">
                  <Film className="h-3.5 w-3.5" /> Credits &amp; Classification
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Film Title</span>
                    <input
                      value={project.title}
                      onChange={(e) => onUpdateMeta({ title: e.target.value })}
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 font-cinema-serif text-sm text-[#E5A93B] outline-none focus:border-[#E5A93B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Production Banner</span>
                    <input
                      value={project.productionBanner ?? 'KATHAI KURAL PRODUCTIONS'}
                      onChange={(e) => onUpdateMeta({ productionBanner: e.target.value })}
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Writer</span>
                    <input
                      value={project.writer}
                      onChange={(e) => onUpdateMeta({ writer: e.target.value })}
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Director</span>
                    <input
                      value={project.director}
                      onChange={(e) => onUpdateMeta({ director: e.target.value })}
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Genre</span>
                    <select
                      value={project.genre}
                      onChange={(e) => onUpdateMeta({ genre: e.target.value })}
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                    >
                      {GENRES.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[#8E98A8]">Primary Script Language</span>
                    <select
                      value={project.language}
                      onChange={(e) =>
                        onUpdateMeta({ language: e.target.value as FolioProjectMeta['language'] })
                      }
                      className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l} value={l}>{l}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>
            </div>
          )}

          {/* Folder 02: Logline & Treatment */}
          {activeFolder === 'treatment' && (
            <div className="space-y-4 text-xs">
              <div className="flex items-center gap-1.5 font-hud text-[11px] uppercase tracking-wider text-[#38B2AC]">
                <BookMarked className="h-3.5 w-3.5" /> Logline, Synopsis &amp; Treatment
              </div>

              <label className="block space-y-1">
                <span className="text-[#8E98A8]">One-Sentence Logline</span>
                <input
                  value={project.logline}
                  onChange={(e) => onUpdateMeta({ logline: e.target.value })}
                  placeholder="When [inciting incident], a [protagonist] must [goal] before [stakes]..."
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#8E98A8]">Synopsis (Part 02 of Bound Script)</span>
                <textarea
                  rows={4}
                  value={project.synopsis ?? ''}
                  onChange={(e) => onUpdateMeta({ synopsis: e.target.value })}
                  placeholder="1-paragraph narrative overview for producers and actors..."
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[#8E98A8]">Treatment Summary (Part 05 of Bound Script)</span>
                <textarea
                  rows={5}
                  value={project.treatmentSummary ?? ''}
                  onChange={(e) => onUpdateMeta({ treatmentSummary: e.target.value })}
                  placeholder="Act-by-act prose summary or directorial tone notes..."
                  className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 outline-none focus:border-[#E5A93B]"
                />
              </label>
            </div>
          )}

          {/* Folder 03: Tactile 3D Director's Desk Pinboard */}
          {activeFolder === 'pinboard' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-hud text-[11px] uppercase tracking-wider text-[#D97757]">
                  <FolderOpen className="h-3.5 w-3.5" />
                  <span>Director&apos;s Desk Pinboard — Drag, Tilt &amp; Arrange Index Cards</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDeskCards(buildSeedCards(project))}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] text-[#8E98A8] transition hover:text-[#F2EFE9]"
                >
                  <RotateCcw className="h-3 w-3" /> Reset Desk
                </button>
              </div>

              <form onSubmit={addDeskNote} className="flex flex-wrap items-center gap-2 text-xs">
                <input
                  value={newNoteTitle}
                  onChange={(e) => setNewNoteTitle(e.target.value)}
                  placeholder="Card title (e.g. CLIMAX PROP)"
                  className="w-48 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#E5A93B]"
                />
                <input
                  value={newNoteBody}
                  onChange={(e) => setNewNoteBody(e.target.value)}
                  placeholder="Jot a margin note, visual reference, or twist..."
                  className="min-w-[220px] flex-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-1.5 outline-none focus:border-[#E5A93B]"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-md bg-[#E5A93B] px-3 py-1.5 font-semibold text-[#06080B]"
                >
                  <Plus className="h-3.5 w-3.5" /> Pin Note
                </button>
              </form>

              {/* Tactile Optical Grid Desk Surface */}
              <div
                ref={deskRef}
                className="relative h-[440px] w-full overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[#07090D]"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
                  backgroundSize: '36px 36px',
                }}
              >
                {deskCards.map((card) => {
                  const isDragging = draggingId === card.id;
                  const isHovered = hoveredCardId === card.id;
                  return (
                    <div
                      key={card.id}
                      onPointerDown={(e) => handlePointerDownCard(e, card)}
                      onPointerMove={handlePointerMoveCard}
                      onPointerUp={handlePointerUpCard}
                      onMouseEnter={() => setHoveredCardId(card.id)}
                      onMouseLeave={() => setHoveredCardId(null)}
                      style={{
                        left: card.x,
                        top: card.y,
                        transform: isDragging
                          ? 'perspective(900px) translateZ(18px) scale(1.04) rotate(0deg)'
                          : isHovered
                          ? 'perspective(900px) rotateX(2deg) rotateY(-2deg) scale(1.02) rotate(0deg)'
                          : `perspective(900px) rotate(${card.rot}deg)`,
                        borderTopColor: card.accent,
                        zIndex: isDragging ? 40 : isHovered ? 30 : 10,
                      }}
                      className={`group absolute w-56 cursor-grab select-none rounded-lg border border-[#262F3D] border-t-[3px] bg-[#0E1219] p-3.5 transition-[transform,box-shadow] duration-200 ease-out active:cursor-grabbing ${
                        isDragging
                          ? 'shadow-[0_24px_48px_rgba(0,0,0,0.8)]'
                          : 'shadow-[0_10px_24px_rgba(0,0,0,0.5)] hover:shadow-[0_18px_36px_rgba(0,0,0,0.7)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider"
                          style={{ borderColor: `${card.accent}55`, color: card.accent }}
                        >
                          <StickyNote className="h-2.5 w-2.5" />
                          {card.stamp}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove desk card"
                          onClick={() =>
                            setDeskCards((prev) => prev.filter((c) => c.id !== card.id))
                          }
                          className="text-[#5B6678] opacity-0 transition group-hover:opacity-100 hover:text-[#D97757]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <h4 className="mt-2 font-mono text-[11px] font-bold text-[#F2EFE9] truncate">
                        {card.title}
                      </h4>
                      <p className="font-script mt-1.5 line-clamp-4 text-[11px] leading-relaxed text-[#CBD5E1]">
                        {card.body}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FolioTab;
