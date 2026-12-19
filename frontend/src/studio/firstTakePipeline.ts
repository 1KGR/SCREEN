export type VaultPaperStock =
  | 'crimson-vault' // Anti-leak Nolan-style high-contrast security stock
  | 'ivory-master'
  | 'cobalt-rev'
  | 'rose-rev'
  | 'ochre-rev'
  | 'sage-rev';

export type ScriptElementKind =
  | 'slugline'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition'
  | 'slate-note';

export interface ScriptBlock {
  id: string;
  kind: ScriptElementKind;
  text: string;
  sceneRef?: string;
  liningRail?: 'A' | 'B' | 'C' | null; // CoverageRails tramlines
}

export interface SlateHighlight {
  id: string;
  blockId: string;
  color: '#E5A93B' | '#38B2AC' | '#E05A4F' | '#A78BFA';
  note: string;
  department: 'Director' | 'ScriptSupervisor' | 'Sound' | 'Stunts';
}

export interface FirstTakeProject {
  title: string;
  writer: string;
  director: string;
  logline: string;
  synopsis: string;
  characters: Array<{ name: string; role: string; objective: string; voiceRule: string }>;
  oneLineOrder: Array<{ sceneNo: string; slugline: string; beat: string; minutes: number }>;
  treatmentBeats: Array<{ sceneNo: string; prose: string }>;
  blocks: ScriptBlock[];
  highlights: SlateHighlight[];
}

export const VAULT_STOCK_PALETTE: Record<
  VaultPaperStock,
  { label: string; bg: string; ink: string; border: string; securityNote?: string }
> = {
  'crimson-vault': {
    label: 'CrimsonVault (Anti-Leak)',
    bg: '#991B1B',
    ink: '#09090B',
    border: '#7F1D1D',
    securityNote: 'CONTROLLED TABLE-READ STOCK — DO NOT REPRODUCE',
  },
  'ivory-master': { label: 'Ivory Master', bg: '#F6F3EB', ink: '#14171D', border: '#D6D0C2' },
  'cobalt-rev': { label: 'Cobalt Revision', bg: '#DBEAFE', ink: '#0F172A', border: '#93C5FD' },
  'rose-rev': { label: 'Rose Revision', bg: '#FCE7F3', ink: '#18181B', border: '#F9A8D4' },
  'ochre-rev': { label: 'Ochre Revision', bg: '#FEF3C7', ink: '#1C1917', border: '#FCD34D' },
  'sage-rev': { label: 'Sage Revision', bg: '#DCFCE7', ink: '#0F172A', border: '#86EFAC' },
};

/**
 * Turns raw pasted/uploaded story text into starter beats + WGA blocks
 * for first-time writers without inventing fake cast names.
 */
export function compileFirstTakeFromRaw(
  rawText: string,
  meta: { title: string; writer: string; director: string }
): FirstTakeProject {
  const chunks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((c) => c.trim())
    .filter(Boolean);

  const safeChunks = chunks.length > 0 ? chunks : ['Opening visual hook awaiting draft.'];

  const oneLineOrder = safeChunks.map((chunk, idx) => {
    const no = String(idx + 1).padStart(2, '0');
    const firstLine = chunk.split('\n')[0];
    const isSlug = /^(INT\.|EXT\.|I\/E\.|SC\s*\d+)/i.test(firstLine);
    return {
      sceneNo: no,
      slugline: isSlug ? firstLine.toUpperCase() : `INT. SEQUENCE ${no} - DAY`,
      beat: chunk.replace(/\s+/g, ' ').slice(0, 140),
      minutes: Math.max(1, Math.round(chunk.split(/\s+/).length / 130)),
    };
  });

  const blocks: ScriptBlock[] = [];
  oneLineOrder.forEach((sc, i) => {
    blocks.push({
      id: `blk-${i}-slug`,
      kind: 'slugline',
      text: `SC ${sc.sceneNo}. ${sc.slugline}`,
      sceneRef: sc.sceneNo,
      liningRail: null,
    });
    blocks.push({
      id: `blk-${i}-act`,
      kind: 'action',
      text: safeChunks[i],
      sceneRef: sc.sceneNo,
      liningRail: 'A',
    });
  });

  const logline =
    safeChunks[0].slice(0, 190) + (safeChunks[0].length > 190 ? '…' : '');
  const synopsis = safeChunks.slice(0, 4).join('\n\n');

  return {
    title: meta.title.trim() || 'UNTITLED CUT',
    writer: meta.writer.trim() || 'Writer',
    director: meta.director.trim() || 'Director',
    logline,
    synopsis,
    characters: [],
    oneLineOrder,
    treatmentBeats: oneLineOrder.map((s) => ({ sceneNo: s.sceneNo, prose: s.beat })),
    blocks,
    highlights: [],
  };
}

/**
 * Compiles the mandatory 6-part VaultBind export in exact order:
 * 1. Title & Director | 2. Logline & Synopsis | 3. Character Sketches
 * 4. One-Line Order | 5. Treatment | 6. Screenplay
 */
export function renderVaultBindHtml(
  project: FirstTakeProject,
  stock: VaultPaperStock,
  options?: { easyReadScreen?: boolean; recipientTag?: string }
): string {
  const palette = VAULT_STOCK_PALETTE[stock];
  const bg = options?.easyReadScreen ? '#0C0F14' : palette.bg;
  const fg = options?.easyReadScreen ? '#F4EFE6' : palette.ink;
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const charHtml = project.characters.length
    ? project.characters
        .map(
          (c) =>
            `<div class="item"><strong>${esc(c.name)}</strong> (${esc(c.role)})<p>Objective: ${esc(c.objective)} · Voice: ${esc(c.voiceRule)}</p></div>`
        )
        .join('')
    : '<p>Populate via WorldBook character sync before lock.</p>';

  const oloHtml = project.oneLineOrder
    .map(
      (s) =>
        `<div class="item"><strong>SC ${esc(s.sceneNo)}</strong> — ${esc(s.slugline)} <em>(${s.minutes}m)</em><p>${esc(s.beat)}</p></div>`
    )
    .join('');

  const treatHtml = project.treatmentBeats
    .map((t) => `<div class="item"><strong>SC ${esc(t.sceneNo)}</strong><p>${esc(t.prose)}</p></div>`)
    .join('');

  const scriptHtml = project.blocks
    .map((b) => `<div class="el el-${b.kind}">${esc(b.text)}</div>`)
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"/><title>${esc(project.title)} — VaultBind</title>
<style>
  body{margin:0;padding:24px;background:#06080B;font-family:"Courier Prime",monospace;color:${fg}}
  .page{max-width:820px;margin:0 auto 24px;padding:56px 64px;background:${bg};border:1px solid ${palette.border};page-break-after:always}
  .hdr{font-size:11px;letter-spacing:.16em;text-transform:uppercase;opacity:.75;border-bottom:1px solid currentColor;padding-bottom:6px;margin-bottom:20px}
  .center{min-height:680px;display:flex;flex-direction:column;justify-content:center;text-align:center}
  .item{margin-bottom:14px;padding-bottom:10px;border-bottom:1px dashed rgba(128,128,128,.35)}
  .el-slugline{font-weight:700;margin-top:18px}
  .el-character{margin-left:36%;font-weight:700;margin-top:10px}
  .el-parenthetical{margin-left:29%;font-style:italic}
  .el-dialogue{margin:0 18% 10px 21%}
  .el-transition{text-align:right;font-weight:700;margin:12px 0}
  .seal{font-size:10px;letter-spacing:.14em;opacity:.8;margin-top:24px}
  @media print{.page{margin:0;box-shadow:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
  <div class="page center"><div class="hdr">1 · Title & Director</div><h1>${esc(project.title.toUpperCase())}</h1><p>Written by <strong>${esc(project.writer)}</strong></p><p>Directed by <strong>${esc(project.director)}</strong></p><div class="seal">${esc(palette.label)}${options?.recipientTag ? ` · COPY: ${esc(options.recipientTag)}` : ''}</div></div>
  <div class="page"><div class="hdr">2 · Logline & Synopsis</div><h3>Logline</h3><p>${esc(project.logline)}</p><h3>Synopsis</h3><p style="white-space:pre-line">${esc(project.synopsis)}</p></div>
  <div class="page"><div class="hdr">3 · Character Sketches</div>${charHtml}</div>
  <div class="page"><div class="hdr">4 · One-Line Order</div>${oloHtml}</div>
  <div class="page"><div class="hdr">5 · Treatment</div>${treatHtml}</div>
  <div class="page"><div class="hdr">6 · Screenplay</div>${scriptHtml}</div>
</body></html>`;
}
