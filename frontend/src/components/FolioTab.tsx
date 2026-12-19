import React from 'react';
import { BookMarked, Check, Film } from 'lucide-react';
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

export const FolioTab: React.FC<FolioTabProps> = ({
  project,
  onUpdateMeta,
  onOpenDraftRoom,
  onOpenVaultBind,
}) => {
  const sceneCount = project.history.present.filter((b) => b.kind === 'slugline').length;
  const wordCount = project.history.present.reduce(
    (sum, b) => sum + b.text.split(/\s+/).filter(Boolean).length,
    0
  );

  return (
    <div className="min-h-screen bg-[#06080B] p-6 text-[#F2EFE9] space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1C222B] pb-4">
        <div>
          <p className="font-hud text-[10px] uppercase tracking-[0.22em] text-[#E5A93B]">
            Folio · Film Dossier &amp; Title Page
          </p>
          <h2 className="mt-1 font-cinema-serif text-xl font-semibold text-[#F2EFE9]">
            {project.title || 'UNTITLED FILM'}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded border border-[#1C222B] bg-[#0C0F14] px-2.5 py-1 font-hud text-[10px] text-[#38B2AC]">
            <Check className="h-3 w-3" /> Auto-Synced to VaultBind &amp; PitchDeck
          </span>
          {onOpenDraftRoom && (
            <button
              type="button"
              onClick={onOpenDraftRoom}
              className="rounded-md border border-[#1C222B] bg-[#0C0F14] px-3.5 py-1.5 text-xs text-[#F2EFE9] hover:border-[#E5A93B]"
            >
              Open DraftRoom
            </button>
          )}
          {onOpenVaultBind && (
            <button
              type="button"
              onClick={onOpenVaultBind}
              className="rounded-md bg-[#E5A93B] px-3.5 py-1.5 text-xs font-semibold text-[#06080B]"
            >
              Compile VaultBind PDF
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Live Title Page Preview Card */}
        <aside className="lg:col-span-5">
          <div className="viewfinder-frame flex min-h-[420px] flex-col justify-between rounded-xl border border-[#1C222B] bg-[#0C0F14] p-8 text-center">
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

            <div className="flex items-center justify-between border-t border-[#1C222B] pt-4 font-hud text-[10px] text-[#8E98A8]">
              <span>{project.genre.toUpperCase()} · {project.language.toUpperCase()}</span>
              <span>{sceneCount} SCENES · {wordCount} WORDS</span>
            </div>
          </div>
        </aside>

        {/* Right: Editable Dossier Fields */}
        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-5 space-y-4">
            <div className="flex items-center gap-1.5 font-hud text-[11px] uppercase tracking-wider text-[#38B2AC]">
              <Film className="h-3.5 w-3.5" /> Credits &amp; Classification
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <label className="space-y-1">
                <span className="text-[#8E98A8]">Film Title</span>
                <input
                  value={project.title}
                  onChange={(e) => onUpdateMeta({ title: e.target.value })}
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 font-cinema-serif text-sm text-[#E5A93B] outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#8E98A8]">Production Banner</span>
                <input
                  value={project.productionBanner ?? 'KATHAI KURAL PRODUCTIONS'}
                  onChange={(e) => onUpdateMeta({ productionBanner: e.target.value })}
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#8E98A8]">Writer</span>
                <input
                  value={project.writer}
                  onChange={(e) => onUpdateMeta({ writer: e.target.value })}
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#8E98A8]">Director</span>
                <input
                  value={project.director}
                  onChange={(e) => onUpdateMeta({ director: e.target.value })}
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#8E98A8]">Genre</span>
                <select
                  value={project.genre}
                  onChange={(e) => onUpdateMeta({ genre: e.target.value })}
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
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
                  className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* Logline, Synopsis & Treatment */}
          <div className="rounded-xl border border-[#1C222B] bg-[#0C0F14] p-5 space-y-4 text-xs">
            <div className="flex items-center gap-1.5 font-hud text-[11px] uppercase tracking-wider text-[#E5A93B]">
              <BookMarked className="h-3.5 w-3.5" /> Logline, Synopsis &amp; Treatment
            </div>

            <label className="block space-y-1">
              <span className="text-[#8E98A8]">One-Sentence Logline</span>
              <input
                value={project.logline}
                onChange={(e) => onUpdateMeta({ logline: e.target.value })}
                placeholder="When [inciting incident], a [protagonist] must [goal] before [stakes]..."
                className="w-full rounded-md border border-[#1C222B] bg-[#06080B] px-3 py-2 outline-none focus:border-[#E5A93B]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#8E98A8]">Synopsis (Part 02 of Bound Script)</span>
              <textarea
                rows={3}
                value={project.synopsis ?? ''}
                onChange={(e) => onUpdateMeta({ synopsis: e.target.value })}
                placeholder="1-paragraph narrative overview for producers and actors..."
                className="w-full rounded-md border border-[#1C222B] bg-[#06080B] p-3 outline-none focus:border-[#E5A93B]"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[#8E98A8]">Treatment Summary (Part 05 of Bound Script)</span>
              <textarea
                rows={4}
                value={project.treatmentSummary ?? ''}
                onChange={(e) => onUpdateMeta({ treatmentSummary: e.target.value })}
                placeholder="Act-by-act prose summary or directorial tone notes..."
                className="w-full rounded-md border border-[#1C222B] bg-[#06080B] p-3 outline-none focus:border-[#E5A93B]"
              />
            </label>
          </div>
        </section>
      </div>
    </div>
  );
};
