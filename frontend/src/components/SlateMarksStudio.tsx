import React, { useMemo, useState } from 'react';
import {
  compileFirstTakeFromRaw,
  renderVaultBindHtml,
  type FirstTakeProject,
  type VaultPaperStock,
  VAULT_STOCK_PALETTE,
} from '../studio/firstTakePipeline';
import { loadWriterMemory, runCelluloidVerdict } from '../studio/pulseArcEngine';
import { buildWorldBookCharacters, type CharacterProfile } from '../studio/worldBookEngine';
import { downloadTextFile, exportToFdxXml, exportToFountain } from '../studio/fountainFdxCodec';
import { createHistory, type DraftBlock } from '../studio/scriptCraftEngine';
import { downloadProjectBackup } from '../studio/studioImportBackup';
import { buildVaultBindHtml, type PaperStock } from '../studio/vaultBindEngine';
import { SlateMarksProWorkspace } from './SlateMarksProWorkspace';
import type { ScriptBlockItem } from '../studio/slateMarksEngine';

interface SlateMarksStudioProps {
  initialTitle?: string;
  initialAuthor?: string;
  initialScriptText?: string;
}

export const SlateMarksStudio: React.FC<SlateMarksStudioProps> = ({
  initialTitle,
  initialAuthor,
  initialScriptText,
}) => {
  const defaultScript =
    initialScriptText?.trim() ||
    'INT. KOVIL COURTYARD - NIGHT\n\nRain pools around brass lamps. Dharun waits with an unopened letter.';
  const defaultTitle = initialTitle?.trim() || 'UNTITLED SCRIPT';
  const defaultAuthor = initialAuthor?.trim() || 'Director';

  const [rawInput, setRawInput] = useState(defaultScript);
  const [title, setTitle] = useState(defaultTitle);
  const [project, setProject] = useState<FirstTakeProject>(() =>
    compileFirstTakeFromRaw(defaultScript, {
      title: defaultTitle,
      writer: defaultAuthor,
      director: defaultAuthor,
    })
  );
  const [stock, setStock] = useState<VaultPaperStock>('crimson-vault');
  const [easyRead, setEasyRead] = useState(true);
  const [activeRail, setActiveRail] = useState<'A' | 'B' | 'C' | 'ALL'>('ALL');
  const [tab, setTab] = useState<'editor' | 'pro' | 'verdict' | 'vaultbind'>('editor');

  // Keep SlateMarks synced when switching active projects
  React.useEffect(() => {
    const nextText =
      initialScriptText?.trim() ||
      'INT. KOVIL COURTYARD - NIGHT\n\nRain pools around brass lamps. Dharun waits with an unopened letter.';
    const nextTitle = initialTitle?.trim() || 'UNTITLED SCRIPT';
    const nextAuthor = initialAuthor?.trim() || 'Director';
    setRawInput(nextText);
    setTitle(nextTitle);
    setProject(
      compileFirstTakeFromRaw(nextText, {
        title: nextTitle,
        writer: nextAuthor,
        director: nextAuthor,
      })
    );
  }, [initialScriptText, initialTitle, initialAuthor]);

  const memory = useMemo(() => loadWriterMemory(), [project]);
  const verdict = useMemo(() => runCelluloidVerdict(project.blocks, memory), [project.blocks, memory]);

  const firstTimeHint =
    project.blocks.length <= 2
      ? 'FirstTake Coach: Paste your full story/treatment, click Compile 0→1, then review PulseArc tension before locking.'
      : 'FirstTake Coach: Use CoverageRails (A/B/C) to separate director notes from dialogue lining.';

  const openVaultBindPreview = () => {
    const syncedChars =
      project.characters.length > 0
        ? project.characters
        : buildWorldBookCharacters(
            project.blocks.map((b) => ({
              id: b.id,
              kind: b.kind === 'slate-note' ? 'action' : b.kind,
              text: b.text,
              sceneNumber: b.sceneRef,
            }))
          ).map((c: CharacterProfile) => ({
            name: c.name,
            role: c.role,
            objective: c.objective || c.sampleLine,
            voiceRule: c.castingNote || `${c.dialogueCount} lines`,
          }));
    const html = renderVaultBindHtml({ ...project, characters: syncedChars }, stock, {
      easyReadScreen: easyRead,
      recipientTag: 'UNIT-01',
    });
    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
    }
  };

  return (
    <div
      style={{ fontFamily: '"IBM Plex Sans", system-ui, sans-serif' }}
      className="min-h-screen bg-[#0A0A0A] text-[#F5F5F7] p-5 space-y-4"
    >
      {/* Editorial Header + Unique Display Font */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#2C2C2E] pb-4">
        <div>
          <h1 className="font-cinema text-2xl tracking-tight text-[#FDB833]">
            Dr.Screenplay · SlateMarks Studio
          </h1>
          <p className="text-xs text-[#D4D4D8]">{firstTimeHint}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['editor', 'pro', 'verdict', 'vaultbind'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-lg text-xs border ${
                tab === t ? 'border-[#FDB833] bg-[#FDB833]/15 text-[#FDB833]' : 'border-[#2C2C2E] bg-[#161618]'
              }`}
            >
              {t === 'editor'
                ? 'SlateMarks Editor'
                : t === 'pro'
                ? 'Facing Page & Phone Pack'
                : t === 'verdict'
                ? 'CelluloidVerdict'
                : 'VaultBind Export'}
            </button>
          ))}
        </div>
      </header>

      {tab === 'editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-2 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-sm"
              placeholder="Project Title"
            />
            <textarea
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              rows={10}
              className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3 text-xs font-mono"
            />
            <button
              onClick={() => setProject(compileFirstTakeFromRaw(rawInput, { title, writer: defaultAuthor, director: defaultAuthor }))}
              className="w-full rounded-lg bg-[var(--accent-gold)] py-2 text-xs font-semibold text-[#0A0A0A]"
            >
              Compile 0→1 (Beats + Treatment + Blocks)
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#2C2C2E] bg-[#161618] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-[#8E98A8]">CoverageRails</span>
              <div className="flex gap-1">
                {(['ALL', 'A', 'B', 'C'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setActiveRail(r)}
                    className={`px-2 py-0.5 rounded text-[11px] border ${
                      activeRail === r ? 'border-[#D4D4D8] text-[#D4D4D8]' : 'border-[#2C2C2E]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-[420px] overflow-y-auto font-mono text-xs">
              {project.blocks
                .filter((b) => activeRail === 'ALL' || b.liningRail === activeRail)
                .map((b) => (
                  <div key={b.id} className="flex gap-2 border-l-2 border-[#FDB833]/60 pl-3 py-1">
                    <span className="text-[10px] text-[#D4D4D8]">{b.liningRail ?? '·'}</span>
                    <span className={b.kind === 'slugline' ? 'font-bold text-[#FDB833]' : ''}>{b.text}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'verdict' && (
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-5 space-y-4">
          <div className="flex flex-wrap gap-4 text-sm">
            <div>Craft: <strong className="text-[#FDB833]">{verdict.craftScore}</strong></div>
            <div>Market: <strong className="text-[#D4D4D8]">{verdict.marketScore}</strong></div>
            <div>Tier: <strong>{verdict.band}</strong></div>
          </div>
          <p className="text-xs text-[#8E98A8]">{verdict.personalizedCoachingNote}</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {verdict.sceneAudits.map((a) => (
              <div key={a.sceneRef} className="rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] p-3 text-xs space-y-1">
                <div className="font-semibold text-[#FDB833]">SC {a.sceneRef} · {a.tensionScore}/100</div>
                <div className="text-[#D4D4D8]">{a.momentum}</div>
                <p className="text-[#8E98A8]">{a.diagnosis}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'vaultbind' && (
        <div className="rounded-xl border border-[#2C2C2E] bg-[#161618] p-5 space-y-4 max-w-xl">
          <div className="text-xs text-[#8E98A8]">
            Order: 1. Title & Director → 2. Logline & Synopsis → 3. Character Sketches → 4. One-Line Order → 5. Treatment → 6. Screenplay
          </div>
          <select
            value={stock}
            onChange={(e) => setStock(e.target.value as VaultPaperStock)}
            className="w-full rounded-lg border border-[#2C2C2E] bg-[#0A0A0A] px-3 py-2 text-xs"
          >
            {(Object.keys(VAULT_STOCK_PALETTE) as VaultPaperStock[]).map((k) => (
              <option key={k} value={k}>
                {VAULT_STOCK_PALETTE[k].label}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={easyRead} onChange={(e) => setEasyRead(e.target.checked)} />
            Easy-Read Screen Preview (exports actual selected paper stock on print/PDF)
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openVaultBindPreview}
              className="rounded-lg bg-[#FDB833] px-4 py-2 text-xs font-semibold text-[#0A0A0A]"
            >
              Open 6-Part VaultBind Print/PDF Preview
            </button>
            <button
              type="button"
              onClick={() => {
                const stockMap: Record<VaultPaperStock, PaperStock> = {
                  'crimson-vault': 'nolan-red',
                  'ivory-master': 'white',
                  'cobalt-rev': 'blue',
                  'rose-rev': 'pink',
                  'ochre-rev': 'white',
                  'sage-rev': 'white',
                };
                const draftBlocks: DraftBlock[] = project.blocks.map((b) => ({
                  id: b.id,
                  kind: b.kind === 'slate-note' ? 'action' : b.kind,
                  text: b.text,
                  sceneNumber: b.sceneRef,
                }));
                const html = buildVaultBindHtml({
                  title: project.title,
                  director: project.director,
                  writer: project.writer,
                  productionBanner: 'DR.SCREENPLAY STUDIO',
                  logline: project.logline,
                  synopsis: project.synopsis,
                  treatmentSummary: project.treatmentBeats.map((t) => `SC ${t.sceneNo}: ${t.prose}`).join('\n\n'),
                  blocks: draftBlocks,
                  paperStock: stockMap[stock],
                  watermarkRecipient: 'CONFIDENTIAL · UNIT COPY',
                });
                const w = window.open('', '_blank');
                if (w) {
                  w.document.write(html);
                  w.document.close();
                }
              }}
              className="rounded-lg border border-[#FDB833]/60 bg-[#FDB833]/15 px-4 py-2 text-xs font-semibold text-[#FDB833]"
            >
              WGA Letter Print (Nolan Red / Watermark)
            </button>
            <button
              type="button"
              onClick={() => {
                const draftBlocks: DraftBlock[] = project.blocks.map((b) => ({
                  id: b.id,
                  kind: b.kind === 'slate-note' ? 'action' : b.kind,
                  text: b.text,
                  sceneNumber: b.sceneRef,
                }));
                downloadTextFile(
                  `${project.title.replace(/\s+/g, '_')}.fountain`,
                  exportToFountain(draftBlocks, { title: project.title, author: project.writer })
                );
              }}
              className="rounded-lg border border-[#D4D4D8]/60 bg-[#D4D4D8]/10 px-4 py-2 text-xs font-semibold text-[#D4D4D8]"
            >
              Export .fountain
            </button>
            <button
              type="button"
              onClick={() => {
                const draftBlocks: DraftBlock[] = project.blocks.map((b) => ({
                  id: b.id,
                  kind: b.kind === 'slate-note' ? 'action' : b.kind,
                  text: b.text,
                  sceneNumber: b.sceneRef,
                }));
                downloadTextFile(
                  `${project.title.replace(/\s+/g, '_')}.fdx`,
                  exportToFdxXml(draftBlocks, { title: project.title, author: project.writer }),
                  'application/xml'
                );
              }}
              className="rounded-lg border border-[#FDB833]/50 bg-[#161618] px-4 py-2 text-xs font-semibold text-[#FDB833]"
            >
              Export .fdx
            </button>
            <button
              type="button"
              onClick={() => {
                const draftBlocks: DraftBlock[] = project.blocks.map((b) => ({
                  id: b.id,
                  kind: b.kind === 'slate-note' ? 'action' : b.kind,
                  text: b.text,
                  sceneNumber: b.sceneRef,
                }));
                downloadProjectBackup({
                  id: `proj-${Date.now()}`,
                  title: project.title,
                  author: project.writer,
                  updatedAt: Date.now(),
                  history: createHistory(draftBlocks),
                });
              }}
              className="rounded-lg border border-[#2C2C2E] bg-[#161618] px-4 py-2 text-xs font-semibold text-[#F5F5F7]"
            >
              Backup .drsp.json
            </button>
          </div>
        </div>
      )}

      {tab === 'pro' && (
        <SlateMarksProWorkspace
          initialTitle={title}
          initialBlocks={project.blocks
            .filter((b) => b.kind !== 'slate-note')
            .map((b) => ({
              id: b.id,
              kind: b.kind as ScriptBlockItem['kind'],
              text: b.text,
              sceneNumber: b.sceneRef,
            }))}
        />
      )}
    </div>
  );
};
