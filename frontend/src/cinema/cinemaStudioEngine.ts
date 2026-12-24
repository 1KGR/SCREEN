// Unified Cinema AI Tuning, Screenplay Sanitizer, 6-Part Bound Script Builder,
// Nolan Red / Revision Paper Stock Renderer, and .fountain / .fdx Exporters.

export type CinemaStyleId =
  | "taut-drama-thriller"
  | "native-tamil-tanglish"
  | "kinetic-action"
  | "montage-auteur";

export type PaperStockId =
  | "nolan-red"
  | "white"
  | "blue"
  | "pink"
  | "yellow"
  | "green";

export type ScreenplayBlockType =
  | "slugline"
  | "action"
  | "character"
  | "parenthetical"
  | "dialogue"
  | "transition";

export interface ScreenplayBlock {
  type: ScreenplayBlockType;
  text: string;
  sceneNumber?: string;
}

export interface SceneInput {
  id: string;
  sceneNumber: string;
  slugline: string;
  summary: string;
  scriptText?: string;
  blocks?: ScreenplayBlock[];
  characters?: string[];
  estimatedMinutes?: number;
  omitted?: boolean;
}

export interface CharacterSketch {
  name: string;
  role: string;
  wantOrNeed: string;
  voiceNote: string;
  arcSummary: string;
}

export interface BoundScriptPackage {
  title: string;
  writtenBy: string;
  directedBy: string;
  draftLabel: string;
  revisionStock: PaperStockId;
  watermarkText?: string;
  logline: string;
  synopsis: string;
  characters: CharacterSketch[];
  scenes: SceneInput[];
}

export interface StyleExemplar {
  id: CinemaStyleId;
  label: string;
  craftRule: string;
  sampleFountain: string;
}

// ---------------------------------------------------------------------------
// 1. Cinema Style Exemplars (Few-Shot Craft Library)
// ---------------------------------------------------------------------------

export const CINEMA_STYLE_EXEMPLARS: Record<CinemaStyleId, StyleExemplar> = {
  "taut-drama-thriller": {
    id: "taut-drama-thriller",
    label: "Taut Drama & Thriller",
    craftRule:
      "Keep action present-tense and physical. Let silence, glances, and micro-actions carry subtext before lines land.",
    sampleFountain: `INT. MANDAPAM CORRIDOR - NIGHT

Oil lamps gutter in the draft. KATHIR stands by the pillar, keys still in his hand. MEERA doesn't look up from the ledger.

KATHIR
(quiet)
He didn't come back after midnight.

MEERA
He never comes back when the bell rings twice.`,
  },
  "native-tamil-tanglish": {
    id: "native-tamil-tanglish",
    label: "Native Tamil / Tanglish Cadence",
    craftRule:
      "Preserve natural spoken Tamil/Tanglish rhythm, emotion, and regional cadence. Never flatten street/family speech into stiff bookish prose.",
    sampleFountain: `EXT. KOVIL MARATHADI - DAY

Dharun shifts his weight under the banyan shade. Nikitha stares past him toward the temple steps.

DHARUN
Oru vaarthai pesina dhaan enna? Enna paatha unakku avlo kovamaa?

NIKITHA
Kovam illa Dharun... time illa. Avalo thaan.

MURUGAN watches from the veranda edge, jaw tight.`,
  },
  "kinetic-action": {
    id: "kinetic-action",
    label: "Kinetic Visual Action",
    craftRule:
      "Use crisp, punchy action beats and sensory sound cues. Avoid over-explaining camera moves inside writer drafts unless directing.",
    sampleFountain: `EXT. HARBOUR JETTY - NIGHT

Rain lashes the rusted bollards. Boots pound wet timber.

A steel latch SNAPS. The boat lurches free into dark chop.`,
  },
  "montage-auteur": {
    id: "montage-auteur",
    label: "Montage & Thematic Continuity",
    craftRule:
      "Use montages deliberately to compress time or echo a visual motif across scenes.",
    sampleFountain: `INT. SMALL FLAT - CONTINUOUS

MONTAGE
- Morning tea cooling untouched on the table.
- Afternoon sunlight creeping across unopened letters.
- Night rain tapping the windowpane.
END MONTAGE`,
  },
};

export function selectStyleExemplar(
  text: string,
  preferNativeTamil = true
): StyleExemplar {
  const hasTamilOrTanglish =
    /[\u0B80-\u0BFF]/.test(text) ||
    /\b(pannuraan|pannuraa|solraan|solraar|irukkaan|irukkaa|vandhu|vanthu|kovil|veedu|maapla|ponnu)\b/i.test(
      text
    );

  if (preferNativeTamil && hasTamilOrTanglish) {
    return CINEMA_STYLE_EXEMPLARS["native-tamil-tanglish"];
  }
  if (/\b(chase|fight|run|crash|gun|escape|rain|storm|siren)\b/i.test(text)) {
    return CINEMA_STYLE_EXEMPLARS["kinetic-action"];
  }
  if (/\b(montage|memory|flashback|years later|days pass)\b/i.test(text)) {
    return CINEMA_STYLE_EXEMPLARS["montage-auteur"];
  }
  return CINEMA_STYLE_EXEMPLARS["taut-drama-thriller"];
}

// ---------------------------------------------------------------------------
// 2. Cinema-Tuned System & Scene Prompt Builder
// ---------------------------------------------------------------------------

export function buildCinemaSystemPrompt(options?: {
  preserveNativeSlang?: boolean;
  styleId?: CinemaStyleId;
}): string {
  const exemplar =
    CINEMA_STYLE_EXEMPLARS[options?.styleId ?? "taut-drama-thriller"];
  const slangInstruction =
    options?.preserveNativeSlang !== false
      ? "When Tamil or Tanglish appears, preserve natural spoken cadence, emotional subtext, and authentic regional voice—do NOT convert lively spoken dialogue into formal literary Tamil."
      : "Keep dialogue crisp and natural for the characters.";

  return [
    "You are a veteran screenplay writer, story editor, and director's script doctor.",
    "Convert story beats and treatments into disciplined Master Scene screenplays.",
    "Rules:",
    "1. Every scene begins with an uppercase slugline (INT., EXT., or INT./EXT. + location + time of day).",
    "2. Action lines describe what is seen and heard in present tense—never internal unfilmable thoughts.",
    "3. Character cues are UPPERCASE names; Dialogue immediately follows; Parentheticals are short and used sparingly.",
    "4. Use transitions (CUT TO:, MATCH CUT TO:) only when they carry dramatic or editorial weight.",
    `5. ${slangInstruction}`,
    `Style reference (${exemplar.label}): ${exemplar.craftRule}`,
    `Example format:\n${exemplar.sampleFountain}`,
  ].join("\n");
}

export function buildBatchSceneScriptPrompt(
  scenes: SceneInput[],
  priorContextSummary?: string
): string {
  const formattedScenes = scenes
    .map(
      (s) =>
        `Scene ${s.sceneNumber} | Slugline: ${s.slugline}\nTreatment/Beat: ${s.summary}`
    )
    .join("\n---\n");

  return [
    priorContextSummary
      ? `Continuity from previous scenes: ${priorContextSummary}\n`
      : "",
    "Write full formatted screenplay scenes for the following beats. Output valid Fountain-compatible screenplay text with clear spacing between elements:",
    formattedScenes,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// ---------------------------------------------------------------------------
// 3. Screenplay Block Parser & Sanitizer
// ---------------------------------------------------------------------------

const NON_CHARACTER_LINES =
  /^(INT\.?|EXT\.?|I\/E\.?|SC(?:ENE)?\s*\d+|DAY\s+\d+|NIGHT|MONTAGE|END MONTAGE|CUT TO:|FADE IN:|FADE OUT\.?|SMASH CUT TO:|MATCH CUT TO:|TITLE:|CREDIT:|AUTHOR:|DRAFT\s*DATE:|DRAFT:|LOGLINE:|SYNOPSIS:|TREATMENT|WRITTEN\s+BY|DIRECTED\s+BY)\b/i;

const INLINE_LABEL_BLACKLIST =
  /^(TITLE|CREDIT|AUTHOR|DRAFT\s*DATE|DRAFT|LOGLINE|SYNOPSIS|NOTE|NOTES|SCENE|SC\s*\d*|MATCH\s*CUT|CUT\s*TO|FADE|DAY|NIGHT|HTTP|HTTPS|AUDIENCE\s*SEES|SOURCE|REVISION|CONTACT|PHONE|EMAIL|ADDRESS|WIDE|CLOSE|MCU|ECU|POV|SHOT|HIT|CUT|BGM|MUSIC|SONG|AUDIO|SFX|INTRO|OUTRO|MONTAGE|FLASHBACK|REVEAL|GAG|BEAT|PLANT|PAYOFF|TEAMS|ELLORUM|LOCATION|PROP|PROPS|COSTUME|TIME)$/i;

const INLINE_NON_SPEAKER_CUE =
  /\b(shot|pov|wide|angle|zoom|pan|tilt|cut|gag|plant|payoff|song|bgm|sfx|start|aagum|aagura\w*|pannura\w*|panna\w*|alugurathu|yosikkuraa\w*|izhukkuraa\w*|kuminja|odi|family|veedu|naal|spot|ellorum|apram|oru|keela|pinnaadi|reveal|flashback|montage)\b/i;

const TANGLISH_ACTION_CUE =
  /\b(sirikkuraang\w*|sirikkiraa\w*|paakkuraa\w*|paathuttu|nadakkuraa\w*|ukkaaraa\w*|nikkuraa\w*|solraar|solraan|aaguraa\w*|aagum|shock|bayam|kaatturaan|kaatturaa|approaches|walks|stands|nods|checks|turns|pours|scans|runs|leaves|drops|stares|looks)\b/i;

export function parseFountainToBlocks(fountainText: string): ScreenplayBlock[] {
  const lines = fountainText.replace(/\r\n/g, "\n").split("\n");
  const blocks: ScreenplayBlock[] = [];
  let expectDialogueNext = false;

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      expectDialogueNext = false;
      continue;
    }

    // Skip title-page metadata headers cleanly as action-independent (do not turn into dialogue/characters)
    if (/^(TITLE|CREDIT|AUTHOR|DRAFT\s*DATE|DRAFT|CONTACT|BASED\s+ON)\s*:/i.test(trimmed)) {
      expectDialogueNext = false;
      continue;
    }

    const isFalseOcrInt = /^INT\.\s*(ERVAL|ERIOR|ERUPT|ERUPPT|IMATE|ERVIEW)\b/i.test(trimmed);
    const isSceneHeader =
      !isFalseOcrInt &&
      (/^(INT\.?|EXT\.?|I\/E\.?)\b/i.test(trimmed) ||
        /^\.[^.\s]/.test(trimmed) ||
        /^(?:SC(?:ENE)?\s*#?\s*\d+\b[\s.:-]*|காட்சி\s*\d+\b[\s.:-]*)/i.test(trimmed) ||
        /^\d{1,3}[\s.)\-]+(?:INT\.?|EXT\.?|I\/E\.?)\b/i.test(trimmed));

    if (isSceneHeader) {
      const cleanSlug = trimmed.replace(/^\./, "").toUpperCase();
      blocks.push({ type: "slugline", text: cleanSlug });
      expectDialogueNext = false;
      continue;
    }

    // Inline treatment dialogue ("Name (tone): spoken line", "Name: (tone) spoken line", or "Name: spoken line")
    const inlineDial = trimmed.match(
      /^([A-Za-z\u0B80-\u0BFF][A-Za-z0-9\u0B80-\u0BFF\s.']{1,23}?)(?:\s*\(([^)]{2,36})\))?:\s+(.+)$/,
    );
    const inlineLabel = inlineDial?.[1]?.trim() ?? "";
    const inlineLabelWords = inlineLabel ? inlineLabel.split(/\s+/).length : 0;
    if (
      inlineDial &&
      inlineLabelWords <= 2 &&
      !INLINE_LABEL_BLACKLIST.test(inlineLabel) &&
      !INLINE_NON_SPEAKER_CUE.test(inlineLabel)
    ) {
      const speaker = inlineDial[1].trim().toUpperCase();
      let preTone = inlineDial[2]?.trim() ?? "";
      let spoken = inlineDial[3].trim();

      // Handle "Joshua: (sirichutte) Ethu, unakku therinja aala?"
      const postTone = spoken.match(/^\(([^)]{2,36})\)\s+(.+)$/);
      if (postTone) {
        if (!preTone) preTone = postTone[1].trim();
        spoken = postTone[2].trim();
      }

      blocks.push({ type: "character", text: speaker });
      if (preTone) {
        blocks.push({ type: "parenthetical", text: `(${preTone.toLowerCase()})` });
      }
      blocks.push({ type: "dialogue", text: spoken });

      // Peek next line: stop dialogue mode if the next line looks like a narrative action sentence
      const nextLine = lines[i + 1]?.trim() ?? "";
      const nextIsAction =
        !nextLine ||
        /^[A-Za-z\u0B80-\u0BFF].{1,24}:\s+/.test(nextLine) ||
        TANGLISH_ACTION_CUE.test(nextLine) ||
        /^(Ellorum|Cut|Match|Meanwhile|Suddenly)\b/i.test(nextLine);
      expectDialogueNext = !nextIsAction;
      continue;
    }

    if (/^>\s*/.test(trimmed) || (/^[A-Z0-9\s]+TO:$/.test(trimmed) && trimmed.length < 28)) {
      const cleanTrans = trimmed.replace(/^>\s*/, "").toUpperCase();
      blocks.push({ type: "transition", text: cleanTrans });
      expectDialogueNext = false;
      continue;
    }

    if (expectDialogueNext && /^\(.+\)$/.test(trimmed)) {
      blocks.push({ type: "parenthetical", text: trimmed.toLowerCase() });
      continue;
    }

    const charCandidate = trimmed
      .replace(/\s*\((?:V\.O\.|O\.S\.|CONT'D)\)\s*$/i, "")
      .trim();
    const isAllCapsName =
      charCandidate.length >= 2 &&
      charCandidate.length <= 28 &&
      charCandidate === charCandidate.toUpperCase() &&
      /[A-Z\u0B80-\u0BFF]/.test(charCandidate) &&
      !NON_CHARACTER_LINES.test(trimmed) &&
      !/[.!?]$/.test(charCandidate);

    // Handle Title-case treatment speaker directly above a dialogue/parenthetical line (e.g. "Karthi\n(Makka...)")
    const nextTrim = lines[i + 1]?.trim() ?? "";
    const isTitleCaseSpeaker =
      /^[A-Z][a-z]{2,18}(?:\s+[A-Z][a-z]{2,14})?$/.test(charCandidate) &&
      !NON_CHARACTER_LINES.test(trimmed) &&
      nextTrim.length > 0 &&
      (/^\([^)]+\)$/.test(nextTrim) || /^["“]/.test(nextTrim));

    if (isAllCapsName || isTitleCaseSpeaker) {
      blocks.push({ type: "character", text: trimmed.toUpperCase() });
      expectDialogueNext = true;
      continue;
    }

    if (expectDialogueNext) {
      // Stop swallowing narrative action sentences into dialogue
      if (TANGLISH_ACTION_CUE.test(trimmed) && !/^["“]/.test(trimmed) && !/^\(/.test(trimmed)) {
        expectDialogueNext = false;
      } else {
        const leadTone = trimmed.match(/^\(([^)]{2,40})\)\s+(.+)$/);
        if (leadTone) {
          blocks.push({ type: "parenthetical", text: `(${leadTone[1].trim().toLowerCase()})` });
          blocks.push({ type: "dialogue", text: leadTone[2].trim() });
          continue;
        }
        blocks.push({ type: "dialogue", text: trimmed });
        continue;
      }
    }

    blocks.push({ type: "action", text: trimmed });
  }

  return blocks;
}

export function sanitizeScreenplayBlocks(blocks: ScreenplayBlock[]): ScreenplayBlock[] {
  return blocks
    .map((b) => {
      const text = b.text.trim();
      if (!text) return null;
      if (b.type === "slugline" || b.type === "character" || b.type === "transition") {
        return { ...b, text: text.toUpperCase() };
      }
      if (b.type === "parenthetical") {
        const inner = text.replace(/^\(|\)$/g, "").trim();
        return { ...b, text: `(${inner})` };
      }
      return { ...b, text };
    })
    .filter((b): b is ScreenplayBlock => b !== null);
}

export function blocksToFountain(blocks: ScreenplayBlock[]): string {
  const out: string[] = [];
  for (const b of sanitizeScreenplayBlocks(blocks)) {
    if (b.type === "slugline") {
      out.push(`\n${b.text}\n`);
    } else if (b.type === "character") {
      out.push(`\n${b.text}`);
    } else if (b.type === "parenthetical" || b.type === "dialogue") {
      out.push(b.text);
    } else if (b.type === "transition") {
      out.push(`\n${b.text}\n`);
    } else {
      out.push(`\n${b.text}`);
    }
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ---------------------------------------------------------------------------
// 4. .FDX (Final Draft XML) Exporter
// ---------------------------------------------------------------------------

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

const BLOCK_TO_FDX_TYPE: Record<ScreenplayBlockType, string> = {
  slugline: "Scene Heading",
  action: "Action",
  character: "Character",
  parenthetical: "Parenthetical",
  dialogue: "Dialogue",
  transition: "Transition",
};

export function blocksToFdxXml(
  blocks: ScreenplayBlock[],
  title = "UNTITLED SCREENPLAY"
): string {
  const paragraphs = sanitizeScreenplayBlocks(blocks)
    .map((b) => {
      const fdxType = BLOCK_TO_FDX_TYPE[b.type];
      return `    <Paragraph Type="${fdxType}">\n      <Text>${escapeXml(b.text)}</Text>\n    </Paragraph>`;
    })
    .join("\n");

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>',
    '<FinalDraft DocumentType="Script" Template="No" Version="4">',
    "  <Content>",
    `    <!-- Title: ${escapeXml(title)} -->`,
    paragraphs,
    "  </Content>",
    "</FinalDraft>",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// 5. Paper Stock Definitions (Including Nolan Red Anti-Leak & Revisions)
// ---------------------------------------------------------------------------

export interface PaperStockStyle {
  id: PaperStockId;
  label: string;
  productionUse: string;
  pageBg: string;
  inkColor: string;
  mutedInk: string;
  accentBorder: string;
}

export const PAPER_STOCKS: Record<PaperStockId, PaperStockStyle> = {
  "nolan-red": {
    id: "nolan-red",
    label: "Nolan Red (Anti-Leak)",
    productionUse: "High-security table reads & anti-photocopy/anti-leak circulation",
    pageBg: "#B91C1C",
    inkColor: "#09090B",
    mutedInk: "#270909",
    accentBorder: "#7F1D1D",
  },
  white: {
    id: "white",
    label: "White / Archival Master",
    productionUse: "Initial studio script & clean master copy",
    pageBg: "#FAF8F3",
    inkColor: "#111317",
    mutedInk: "#4B5563",
    accentBorder: "#D1D5DB",
  },
  blue: {
    id: "blue",
    label: "Blue Revision",
    productionUse: "First locked script revision set",
    pageBg: "#DBEAFE",
    inkColor: "#0F172A",
    mutedInk: "#334155",
    accentBorder: "#93C5FD",
  },
  pink: {
    id: "pink",
    label: "Pink Revision",
    productionUse: "Second revision set",
    pageBg: "#FCE7F3",
    inkColor: "#18181B",
    mutedInk: "#52525B",
    accentBorder: "#F9A8D4",
  },
  yellow: {
    id: "yellow",
    label: "Yellow Revision",
    productionUse: "Third revision set",
    pageBg: "#FEF9C3",
    inkColor: "#18181B",
    mutedInk: "#57534E",
    accentBorder: "#FDE047",
  },
  green: {
    id: "green",
    label: "Green Revision",
    productionUse: "Fourth revision set",
    pageBg: "#DCFCE7",
    inkColor: "#0F172A",
    mutedInk: "#374151",
    accentBorder: "#86EFAC",
  },
};

// ---------------------------------------------------------------------------
// 6. Exact 6-Part Bound Script HTML/Print Generator
// ---------------------------------------------------------------------------

export function buildBoundScriptHtml(
  pkg: BoundScriptPackage,
  options?: { easyReadScreenPreview?: boolean }
): string {
  const stock = PAPER_STOCKS[pkg.revisionStock] ?? PAPER_STOCKS.white;
  const pageBg = options?.easyReadScreenPreview ? "#10141B" : stock.pageBg;
  const inkColor = options?.easyReadScreenPreview ? "#F2EFE9" : stock.inkColor;
  const mutedInk = options?.easyReadScreenPreview ? "#9CA3AF" : stock.mutedInk;

  const characterCardsHtml = pkg.characters
    .map(
      (c) => `
      <div class="card">
        <div class="char-name">${escapeXml(c.name)} <span class="role">— ${escapeXml(c.role)}</span></div>
        <p><strong>Core Want / Need:</strong> ${escapeXml(c.wantOrNeed)}</p>
        <p><strong>Voice &amp; Tone:</strong> ${escapeXml(c.voiceNote)}</p>
        <p><strong>Story Arc:</strong> ${escapeXml(c.arcSummary)}</p>
      </div>`
    )
    .join("\n");

  const oneLineOrderHtml = pkg.scenes
    .map((s) => {
      const label = s.omitted ? `${escapeXml(s.sceneNumber)} (OMITTED)` : `SC ${escapeXml(s.sceneNumber)}`;
      return `
      <div class="olo-row">
        <span class="sc-num">${label}</span>
        <span class="sc-slug">${escapeXml(s.slugline)}</span>
        <span class="sc-min">${s.estimatedMinutes ?? 1}m</span>
        <div class="sc-sum">${escapeXml(s.summary)}</div>
      </div>`;
    })
    .join("\n");

  const treatmentHtml = pkg.scenes
    .filter((s) => !s.omitted)
    .map(
      (s) => `
      <div class="treatment-beat">
        <h3>SC ${escapeXml(s.sceneNumber)} · ${escapeXml(s.slugline)}</h3>
        <p>${escapeXml(s.summary)}</p>
      </div>`
    )
    .join("\n");

  const screenplayBodyHtml = pkg.scenes
    .filter((s) => !s.omitted)
    .map((s) => {
      const blocks =
        s.blocks && s.blocks.length > 0
          ? sanitizeScreenplayBlocks(s.blocks)
          : parseFountainToBlocks(s.scriptText || `${s.slugline}\n\n${s.summary}`);

      const lines = blocks
        .map((b) => {
          if (b.type === "slugline") return `<div class="sp-slug">${escapeXml(b.text)}</div>`;
          if (b.type === "character") return `<div class="sp-char">${escapeXml(b.text)}</div>`;
          if (b.type === "parenthetical") return `<div class="sp-paren">${escapeXml(b.text)}</div>`;
          if (b.type === "dialogue") return `<div class="sp-dial">${escapeXml(b.text)}</div>`;
          if (b.type === "transition") return `<div class="sp-trans">${escapeXml(b.text)}</div>`;
          return `<div class="sp-action">${escapeXml(b.text)}</div>`;
        })
        .join("\n");

      return `<section class="scene-block">\n${lines}\n</section>`;
    })
    .join("\n");

  const watermarkBanner = pkg.watermarkText
    ? `<div class="watermark">${escapeXml(pkg.watermarkText)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${escapeXml(pkg.title)} — Bound Script (${escapeXml(stock.label)})</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    background: #06080B;
    font-family: "Courier Prime", "Courier New", monospace;
    color: ${inkColor};
  }
  .sheet {
    position: relative;
    max-width: 820px;
    margin: 0 auto 28px auto;
    padding: 56px 64px;
    background: ${pageBg};
    color: ${inkColor};
    border: 1px solid ${stock.accentBorder};
    box-shadow: 0 18px 48px rgba(0,0,0,0.45);
    page-break-after: always;
  }
  .sheet:last-child { page-break-after: auto; }
  .section-tag {
    font-size: 11px;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: ${mutedInk};
    border-bottom: 1px solid ${stock.accentBorder};
    padding-bottom: 6px;
    margin-bottom: 20px;
  }
  .title-page {
    min-height: 760px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    text-align: center;
  }
  .film-title { font-size: 28px; font-weight: 700; letter-spacing: 0.08em; margin-top: 140px; }
  .credits { margin-top: 28px; line-height: 1.9; font-size: 14px; }
  .meta-footer {
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: ${mutedInk};
    border-top: 1px solid ${stock.accentBorder};
    padding-top: 12px;
  }
  .card, .treatment-beat { margin-bottom: 16px; padding-bottom: 12px; border-bottom: 1px dashed ${stock.accentBorder}; }
  .char-name { font-weight: 700; font-size: 14px; margin-bottom: 4px; }
  .role { font-weight: 400; color: ${mutedInk}; }
  .olo-row { margin-bottom: 12px; }
  .sc-num { font-weight: 700; margin-right: 10px; }
  .sc-slug { font-weight: 700; }
  .sc-min { float: right; font-size: 12px; color: ${mutedInk}; }
  .sc-sum { margin-top: 3px; font-size: 13px; color: ${mutedInk}; }
  .sp-slug { font-weight: 700; margin-top: 22px; margin-bottom: 10px; }
  .sp-action { margin-bottom: 10px; line-height: 1.5; font-size: 13.5px; }
  .sp-char { margin-top: 12px; margin-left: 36%; font-weight: 700; font-size: 13.5px; }
  .sp-paren { margin-left: 28%; font-size: 13px; font-style: italic; }
  .sp-dial { margin-left: 20%; margin-right: 18%; line-height: 1.45; font-size: 13.5px; }
  .sp-trans { margin-top: 14px; margin-bottom: 12px; text-align: right; font-weight: 700; font-size: 13px; }
  .watermark {
    position: fixed;
    bottom: 10px;
    right: 16px;
    font-size: 10px;
    letter-spacing: 0.12em;
    opacity: 0.65;
    pointer-events: none;
  }
  @media print {
    body { padding: 0; background: transparent; }
    .sheet { margin: 0; max-width: none; box-shadow: none; border: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  }
</style>
</head>
<body>
  ${watermarkBanner}

  <div class="sheet title-page">
    <div class="section-tag">1 · TITLE &amp; DIRECTOR</div>
    <div>
      <div class="film-title">${escapeXml(pkg.title.toUpperCase())}</div>
      <div class="credits">
        <div>Written by</div>
        <div><strong>${escapeXml(pkg.writtenBy)}</strong></div>
        <div style="margin-top: 14px;">Directed by</div>
        <div><strong>${escapeXml(pkg.directedBy)}</strong></div>
      </div>
    </div>
    <div class="meta-footer">
      <span>Draft: ${escapeXml(pkg.draftLabel)}</span>
      <span>Stock: ${escapeXml(stock.label)}</span>
    </div>
  </div>

  <div class="sheet">
    <div class="section-tag">2 · LOGLINE &amp; SYNOPSIS</div>
    <h3>Logline</h3>
    <p style="line-height: 1.65; margin-bottom: 28px;">${escapeXml(pkg.logline)}</p>
    <h3>Synopsis</h3>
    <p style="line-height: 1.75; white-space: pre-line;">${escapeXml(pkg.synopsis)}</p>
  </div>

  <div class="sheet">
    <div class="section-tag">3 · CHARACTER SKETCHES</div>
    ${characterCardsHtml || "<p>No character sketches recorded yet.</p>"}
  </div>

  <div class="sheet">
    <div class="section-tag">4 · ONE-LINE ORDER</div>
    ${oneLineOrderHtml}
  </div>

  <div class="sheet">
    <div class="section-tag">5 · TREATMENT</div>
    ${treatmentHtml}
  </div>

  <div class="sheet">
    <div class="section-tag">6 · SCREENPLAY</div>
    ${screenplayBodyHtml}
  </div>
</body>
</html>`;
}

export function triggerFileDownload(
  content: string,
  filename: string,
  mimeType = "text/plain;charset=utf-8"
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
