// src/studio/slateMarksEngine.ts

export type CrewCategory = "PROP" | "WARDROBE" | "SFX" | "VEHICLE" | "STUNT";

export interface ScriptBlockItem {
  id: string;
  kind: "slugline" | "action" | "character" | "parenthetical" | "dialogue" | "transition";
  text: string;
  sceneNumber?: string;
}

export interface SlateAnnotation {
  id: string;
  blockId: string;
  word: string;
  category: CrewCategory;
  note?: string;
  liningRail?: "A" | "B" | "C" | null;
}

export interface FacingPageData {
  sceneNumber: string;
  directorNotes: string;
  sketchDataUrl?: string; // Freehand canvas PNG export
}

// ---------------------------------------------------------------------------
// 1. Smart Diff-Transfer Engine (Auto-Transfer Notes Across Revisions)
// ---------------------------------------------------------------------------

function tokenSimilarity(a: string, b: string): number {
  const tokA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, "")
      .split(/\s+/)
      .filter(Boolean)
  );
  const tokB = new Set(
    b
      .toLowerCase()
      .replace(/[^a-z0-9\u0B80-\u0BFF\s]/g, "")
      .split(/\s+/)
      .filter(Boolean)
  );
  if (tokA.size === 0 || tokB.size === 0) return 0;
  let overlap = 0;
  tokA.forEach((t) => {
    if (tokB.has(t)) overlap += 1;
  });
  return overlap / Math.max(tokA.size, tokB.size);
}

/**
 * Transfers highlights, crew tags, sticky notes, and lining rails from an old
 * draft to a new revision draft (White -> Blue/Pink) without using LLM tokens.
 */
export function transferNotesAcrossRevisions(
  oldBlocks: ScriptBlockItem[],
  newBlocks: ScriptBlockItem[],
  oldAnnotations: SlateAnnotation[]
): { transferred: SlateAnnotation[]; orphanedCount: number } {
  const oldMap = new Map(oldBlocks.map((b) => [b.id, b]));
  const transferred: SlateAnnotation[] = [];
  let orphanedCount = 0;

  for (const ann of oldAnnotations) {
    const sourceBlock = oldMap.get(ann.blockId);
    if (!sourceBlock) {
      orphanedCount += 1;
      continue;
    }

    let bestMatch: ScriptBlockItem | null = null;
    let bestScore = 0;

    for (const candidate of newBlocks) {
      if (candidate.kind !== sourceBlock.kind) continue;
      const score = tokenSimilarity(sourceBlock.text, candidate.text);
      if (score > bestScore) {
        bestScore = score;
        bestMatch = candidate;
      }
    }

    if (bestMatch && bestScore >= 0.45) {
      transferred.push({ ...ann, blockId: bestMatch.id });
    } else {
      orphanedCount += 1;
    }
  }

  return { transferred, orphanedCount };
}

// ---------------------------------------------------------------------------
// 2. 1/8th Page Calculator (Industry AD Standard: ~55 lines = 1 page)
// ---------------------------------------------------------------------------

export function calculateSceneEighths(blocks: ScriptBlockItem[]): {
  eighthsTotal: number;
  formatted: string;
  estimatedShootMins: number;
} {
  let visualLines = 0;
  for (const b of blocks) {
    const charsPerLine = b.kind === "dialogue" ? 35 : 58;
    visualLines += Math.max(1, Math.ceil(b.text.length / charsPerLine)) + 1;
  }

  const eighthsTotal = Math.max(1, Math.round((visualLines / 55) * 8));
  const whole = Math.floor(eighthsTotal / 8);
  const rem = eighthsTotal % 8;

  const formatted =
    whole > 0 && rem > 0
      ? `${whole} ${rem}/8 pgs`
      : whole > 0
      ? `${whole} pg${whole > 1 ? "s" : ""}`
      : `${rem}/8 pg`;

  // Indie/studio average: ~12 mins shoot setup per 1/8th page
  return { eighthsTotal, formatted, estimatedShootMins: eighthsTotal * 12 };
}

// ---------------------------------------------------------------------------
// 3. Instant Auto-Crew Scanner (English + Tanglish/Tamil Cues)
// ---------------------------------------------------------------------------

const CREW_DICTIONARY: Record<CrewCategory, RegExp[]> = {
  PROP: [
    /\b(key|knife|gun|phone|letter|ledger|lamp|bottle|ring|bag|watch|camera|diary|kathi|saavi|vilakku)\b/gi,
  ],
  WARDROBE: [
    /\b(jacket|saree|veshti|shirt|coat|uniform|blood-stained|glasses|spectacles|scarf|hat|pattu)\b/gi,
  ],
  SFX: [
    /\b(rain|thunder|bell|siren|gunshot|footsteps|knock|scream|whisper|horn|clock|mazhai|mani)\b/gi,
  ],
  VEHICLE: [
    /\b(car|bike|jeep|bus|lorry|auto|train|boat|van|ambulance|scooter)\b/gi,
  ],
  STUNT: [
    /\b(fight|chase|jump|crash|slap|fall|fire|explosion|punch|struggle|sandai)\b/gi,
  ],
};

export function scanCrewElements(blocks: ScriptBlockItem[]): SlateAnnotation[] {
  const found: SlateAnnotation[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    if (block.kind === "character") continue;
    (Object.keys(CREW_DICTIONARY) as CrewCategory[]).forEach((category) => {
      for (const rx of CREW_DICTIONARY[category]) {
        const matches = block.text.match(rx) || [];
        for (const word of matches) {
          const key = `${block.id}:${category}:${word.toLowerCase()}`;
          if (!seen.has(key)) {
            seen.add(key);
            found.push({
              id: `auto-${key}`,
              blockId: block.id,
              word,
              category,
            });
          }
        }
      }
    });
  }
  return found;
}

// ---------------------------------------------------------------------------
// 4. Direction Team Pocket Pack & Phone Monitor HTML Generator
// ---------------------------------------------------------------------------

export function buildDirectionTeamPackHtml(params: {
  projectTitle: string;
  draftLabel: string;
  blocks: ScriptBlockItem[];
  annotations: SlateAnnotation[];
  facingPage: FacingPageData;
  highlightCharacter?: string;
}): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const eighths = calculateSceneEighths(params.blocks);
  const grouped = (["PROP", "WARDROBE", "SFX", "VEHICLE", "STUNT"] as CrewCategory[]).map(
    (cat) => {
      const words = Array.from(
        new Set(params.annotations.filter((a) => a.category === cat).map((a) => a.word))
      );
      return `<div class="tag-group"><strong>${cat} (${words.length}):</strong> ${
        words.length ? words.map(esc).join(", ") : "—"
      }</div>`;
    }
  );

  let activeChar = "";
  const scriptHtml = params.blocks
    .map((b) => {
      if (b.kind === "character") activeChar = b.text.toUpperCase();
      const isActorSide =
        params.highlightCharacter &&
        (b.kind === "character" || b.kind === "dialogue") &&
        activeChar.includes(params.highlightCharacter.toUpperCase());
      const cls = `line ${b.kind} ${isActorSide ? "actor-focus" : ""}`;
      return `<div class="${cls}">${esc(b.text)}</div>`;
    })
    .join("\n");

  const sketchImg = params.facingPage.sketchDataUrl
    ? `<img src="${params.facingPage.sketchDataUrl}" alt="Director Blocking Sketch" class="sketch" />`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(params.projectTitle)} — Direction Team Pack</title>
<style>
  body { margin: 0; background: #06080B; color: #F2EFE9; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; padding: 16px; }
  .wrap { max-width: 720px; margin: 0 auto; }
  .bar { border-bottom: 1px solid #1E2530; padding-bottom: 12px; margin-bottom: 16px; }
  .title { font-size: 18px; font-weight: 700; color: #E5A93B; }
  .meta { font-size: 12px; color: #8E98A8; margin-top: 4px; }
  .card { background: #0C0F14; border: 1px solid #1E2530; border-radius: 10px; padding: 14px; margin-bottom: 16px; }
  .tag-group { font-size: 12px; margin-bottom: 6px; color: #CBD5E1; }
  .script { font-family: "Courier Prime", monospace; font-size: 13px; line-height: 1.55; }
  .line { margin-bottom: 8px; }
  .slugline { color: #E5A93B; font-weight: 700; margin-top: 14px; }
  .character { margin-left: 26%; font-weight: 700; margin-top: 10px; }
  .dialogue { margin-left: 14%; margin-right: 10%; }
  .actor-focus { background: rgba(229,169,59,0.18); border-left: 3px solid #E5A93B; padding-left: 8px; }
  .sketch { width: 100%; border-radius: 8px; border: 1px solid #1E2530; margin-top: 10px; background: #090C10; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="bar">
      <div class="title">${esc(params.projectTitle)} · Direction Team Pack</div>
      <div class="meta">${esc(params.draftLabel)} · Length: ${eighths.formatted} (~${eighths.estimatedShootMins}m est. shoot)</div>
    </div>
    <div class="card">
      <div style="font-size:11px;letter-spacing:.12em;color:#38B2AC;margin-bottom:8px;">CREW BREAKDOWN CHECKLIST</div>
      ${grouped.join("")}
    </div>
    <div class="card">
      <div style="font-size:11px;letter-spacing:.12em;color:#E5A93B;margin-bottom:8px;">DIRECTOR FACING PAGE &amp; BLOCKING</div>
      <div style="font-size:13px;white-space:pre-wrap;">${esc(params.facingPage.directorNotes || "No director notes yet.")}</div>
      ${sketchImg}
    </div>
    <div class="card script">
      <div style="font-size:11px;letter-spacing:.12em;color:#8E98A8;margin-bottom:10px;">SCENE SCRIPT ${params.highlightCharacter ? `(SIDES: ${esc(params.highlightCharacter)})` : ""}</div>
      ${scriptHtml}
    </div>
  </div>
</body>
</html>`;
}
