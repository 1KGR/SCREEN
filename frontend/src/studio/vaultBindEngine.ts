// src/studio/vaultBindEngine.ts
import type { DraftBlock } from "./scriptCraftEngine";
import { buildWorldBookCharacters } from "./worldBookEngine";

export type PaperStock = "white" | "blue" | "pink" | "nolan-red";

export interface VaultBindInput {
  title: string;
  director: string;
  writer: string;
  productionBanner: string;
  logline: string;
  synopsis: string;
  treatmentSummary: string;
  blocks: DraftBlock[];
  paperStock: PaperStock;
  watermarkRecipient?: string;
}

const STOCK_THEMES: Record<
  PaperStock,
  { bg: string; ink: string; accent: string; watermarkColor: string; label: string }
> = {
  white: {
    bg: "#FFFFFF",
    ink: "#111111",
    accent: "#444444",
    watermarkColor: "rgba(0,0,0,0.06)",
    label: "Studio White (Master)",
  },
  blue: {
    bg: "#EAF3FF",
    ink: "#0F172A",
    accent: "#1D4ED8",
    watermarkColor: "rgba(29,78,216,0.07)",
    label: "Revision Blue",
  },
  pink: {
    bg: "#FCEBF3",
    ink: "#1F1218",
    accent: "#BE185D",
    watermarkColor: "rgba(190,24,93,0.07)",
    label: "Revision Pink",
  },
  "nolan-red": {
    bg: "#991B1B",
    ink: "#0A0A0A",
    accent: "#111111",
    watermarkColor: "rgba(0,0,0,0.16)",
    label: "Nolan Red (Anti-Leak)",
  },
};

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Compiles the exact 6-Part Bound Script HTML ready for Print / Save as PDF.
 */
export function buildVaultBindHtml(input: VaultBindInput): string {
  const theme = STOCK_THEMES[input.paperStock];
  const characters = buildWorldBookCharacters(input.blocks);
  const sluglines = input.blocks.filter((b) => b.kind === "slugline");
  const watermarkText = input.watermarkRecipient?.trim() || "";

  const charHtml = characters.length
    ? characters
        .map(
          (c) => `
          <div class="char-row">
            <strong>${esc(c.name)}</strong> (${esc(c.role)} · ${c.dialogueCount} lines)
            <div class="sub">Scenes: ${c.scenesAppeared.map((s) => `SC ${s}`).join(", ")} — &ldquo;${esc(c.sampleLine)}&rdquo;</div>
          </div>`
        )
        .join("")
    : "<p>No speaking characters extracted yet.</p>";

  const oneLineOrderHtml = sluglines.length
    ? sluglines
        .map((s, idx) => `<li><strong>SC ${s.sceneNumber || idx + 1}.</strong> ${esc(s.text)}</li>`)
        .join("")
    : "<li>No scenes added yet.</li>";

  const screenplayHtmlParts: string[] = [];
  for (let i = 0; i < input.blocks.length; i++) {
    const b = input.blocks[i];
    if (b.kind === "character") {
      const group: string[] = [`<div class="sp-character">${esc(b.text)}</div>`];
      let j = i + 1;
      while (
        j < input.blocks.length &&
        (input.blocks[j].kind === "parenthetical" || input.blocks[j].kind === "dialogue")
      ) {
        group.push(`<div class="sp-${input.blocks[j].kind}">${esc(input.blocks[j].text)}</div>`);
        j += 1;
      }
      screenplayHtmlParts.push(`<div class="sp-dialogue-block">${group.join("")}</div>`);
      i = j - 1;
    } else {
      screenplayHtmlParts.push(`<div class="sp-${b.kind}">${esc(b.text)}</div>`);
    }
  }
  const screenplayHtml = screenplayHtmlParts.join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${esc(input.title)} — VaultBind 6-Part Bound Script</title>
<style>
  @page {
    size: letter portrait;
    margin: 0.9in 0.85in 0.9in 1.35in;
    @top-right { content: counter(page) "."; font-family: "Courier Prime", Courier, monospace; font-size: 10pt; }
  }
  @page :first { @top-right { content: normal; } }
  * { box-sizing: border-box; }
  body {
    margin: 0 auto;
    max-width: 8.5in;
    padding: 0.4in 0.5in;
    background: ${theme.bg};
    color: ${theme.ink};
    font-family: "Courier Prime", "Courier New", Courier, monospace;
    font-size: 12pt;
    line-height: 1.18;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  @media print {
    body { max-width: none; padding: 0; }
  }
  .watermark {
    position: fixed;
    top: 42%;
    left: 50%;
    transform: translate(-50%, -50%) rotate(-32deg);
    font-size: 46pt;
    font-weight: 700;
    color: ${theme.watermarkColor};
    white-space: nowrap;
    pointer-events: none;
    z-index: 999;
    letter-spacing: 0.12em;
  }
  .page-break { page-break-before: always; }
  .cover {
    min-height: 88vh;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: center;
    padding: 80px 0 40px;
  }
  .cover h1 { font-size: 26pt; letter-spacing: 0.1em; margin: 0 0 18px; text-transform: uppercase; }
  .cover .credit { font-size: 12pt; margin: 6px 0; }
  .cover .meta { text-align: left; font-size: 10pt; border-top: 1px solid ${theme.accent}; padding-top: 14px; }
  h2 { font-size: 14pt; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid ${theme.accent}; padding-bottom: 6px; margin-bottom: 18px; }
  .char-row { margin-bottom: 12px; }
  .char-row .sub { font-size: 10.5pt; opacity: 0.85; margin-top: 2px; }
  ol.one-line { padding-left: 22px; }
  ol.one-line li { margin-bottom: 8px; }
  .sp-slugline { font-weight: 700; text-transform: uppercase; margin: 18px 0 8px; break-after: avoid; page-break-after: avoid; }
  .sp-action { margin: 0 0 9px; orphans: 2; widows: 2; }
  .sp-dialogue-block { break-inside: avoid; page-break-inside: avoid; margin: 10px 0; }
  .sp-character { margin: 0 0 0 36%; font-weight: 700; text-transform: uppercase; break-after: avoid; page-break-after: avoid; }
  .sp-parenthetical { margin: 0 0 0 28%; break-after: avoid; page-break-after: avoid; }
  .sp-dialogue { margin: 0 16% 0 20%; }
  .sp-transition { text-align: right; font-weight: 700; text-transform: uppercase; margin: 12px 0; }
</style>
</head>
<body>
  ${watermarkText ? `<div class="watermark">${esc(watermarkText)}</div>` : ""}

  <!-- PART 1: TITLE & DIRECTOR -->
  <section class="cover">
    <div style="font-size:10pt;letter-spacing:0.16em;">${esc(input.productionBanner.toUpperCase())}</div>
    <div>
      <h1>${esc(input.title)}</h1>
      <div class="credit">Written by ${esc(input.writer)}</div>
      <div class="credit">Directed by ${esc(input.director)}</div>
    </div>
    <div class="meta">
      <div>STOCK: ${esc(theme.label.toUpperCase())}</div>
      <div>DATE: ${new Date().toISOString().slice(0, 10)}</div>
      ${watermarkText ? `<div>ISSUED TO: ${esc(watermarkText)}</div>` : ""}
    </div>
  </section>

  <!-- PART 2: LOGLINE & SYNOPSIS -->
  <section class="page-break">
    <h2>02 · Logline &amp; Synopsis</h2>
    <p><strong>LOGLINE:</strong> ${esc(input.logline || "—")}</p>
    <p style="margin-top:16px;white-space:pre-line;"><strong>SYNOPSIS:</strong><br/>${esc(input.synopsis || "—")}</p>
  </section>

  <!-- PART 3: CHARACTER SKETCHES -->
  <section class="page-break">
    <h2>03 · Character Sketches</h2>
    ${charHtml}
  </section>

  <!-- PART 4: ONE-LINE ORDER -->
  <section class="page-break">
    <h2>04 · One-Line Scene Order (${sluglines.length} Scenes)</h2>
    <ol class="one-line">${oneLineOrderHtml}</ol>
  </section>

  <!-- PART 5: TREATMENT -->
  <section class="page-break">
    <h2>05 · Treatment</h2>
    <p style="white-space:pre-line;">${esc(input.treatmentSummary || "Full scene-by-scene screenplay follows in Part 06.")}</p>
  </section>

  <!-- PART 6: SCREENPLAY -->
  <section class="page-break">
    <h2>06 · Screenplay</h2>
    ${screenplayHtml}
  </section>
</body>
</html>`;
}
