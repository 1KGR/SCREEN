// src/studio/worldBookEngine.ts
import type { DraftBlock } from "./scriptCraftEngine";
import type { SlateAnnotation } from "./slateMarksEngine";

export interface CharacterProfile {
  id: string;
  name: string;
  role: "Protagonist" | "Antagonist" | "Supporting" | "Ensemble";
  dialogueCount: number;
  scenesAppeared: string[];
  sampleLine: string;
  objective: string;
  flawOrSecret: string;
  castingNote: string;
}

export interface ContinuityRow {
  item: string;
  category: "PROP" | "WARDROBE" | "VEHICLE" | "SFX" | "STUNT";
  scenes: string[];
}

// Strict filter so sluglines, camera cues, transitions, or scene headers NEVER leak into WorldBook
const NON_CHARACTER_RX =
  /^(INT\.?|EXT\.?|I\/E\.?|SC(?:ENE)?\s*\d+|DAY\b|NIGHT\b|MORNING\b|EVENING\b|MONTAGE|FLASHBACK|CUT\b|FADE\b|SMASH\b|MATCH\b|TITLE\b|LOGLINE\b|SYNOPSIS\b|AUTHOR\b|NOTE\b|NOTES\b|WRITTEN BY|DIRECTED BY|MEAN\s*WHILE|BGM\d*|SUPER:|INTERCUT|POLICE STATION|HOTEL|WIDE\b|HIT\b|POV\b|CLOSE\s*UP\b|ANGLE\s*ON\b|ORU\s+SINGLE|SONG\s+START|MUSIC\b|SFX\b|VFX\b|INSERT\b|LATER\b|CONTINUOUS\b|ELLORUM\b|TEAMS?\b|APRAM\b|CALENDAR\b|GAG\b|PLANT\b|REVEAL\b)/i;
const INLINE_NON_SPEAKER_CUE =
  /\b(shot|pov|wide|angle|zoom|pan|tilt|cut|gag|plant|payoff|song|bgm|sfx|start|aagum|aagura\w*|pannura\w*|panna\w*|alugurathu|yosikkuraa\w*|izhukkuraa\w*|kuminja|odi|family|veedu|naal|spot|ellorum|apram|oru|keela|pinnaadi|reveal|flashback|montage|teams?)\b/i;
const TRAILING_TOD_RX = /\b(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|CONTINUOUS|SHOT)\s*$/i;

function normalizeCharName(raw: string): string | null {
  let cleaned = raw
    .replace(/\s*\((?:V\.O\.|O\.S\.|CONT'D|FILTERED|ON PHONE|\d{1,3}(?:\s*YRS?)?)\)\s*/gi, "")
    .replace(/[:\-–]+$/, "")
    .trim()
    .toUpperCase();

  // Collapse OCR-spaced single letters (e.g. "A I Y A A" -> "AIYAA") and digit-1 OCR slips ("A1 YAA" -> "AIYAA")
  if (/^(?:[A-Z0-9]\s+){2,}[A-Z0-9]$/.test(cleaned)) {
    cleaned = cleaned.replace(/\s+/g, "");
  }
  cleaned = cleaned.replace(/\bA1\s*YAA\b/g, "AIYAA").replace(/\bAI\s+YAA\b/g, "AIYAA");
  if (/^[A-Z]*1[A-Z]+$/.test(cleaned)) {
    cleaned = cleaned.replace(/1/g, "I");
  }

  if (cleaned.length < 2 || cleaned.length > 28) return null;
  if (cleaned.split(/\s+/).length > 2) return null;
  if (NON_CHARACTER_RX.test(cleaned)) return null;
  if (INLINE_NON_SPEAKER_CUE.test(cleaned)) return null;
  if (TRAILING_TOD_RX.test(cleaned)) return null;
  if (/[()[\].]/.test(cleaned)) return null;
  if (/^\d+$/.test(cleaned)) return null;
  return cleaned;
}

/**
 * Extracts verified characters from DraftBlocks with zero slugline leaks
 * and ranks them by dialogue presence.
 */
export function buildWorldBookCharacters(blocks: DraftBlock[]): CharacterProfile[] {
  const map = new Map<
    string,
    { dialogueCount: number; scenes: Set<string>; sampleLine: string }
  >();

  let currentScene = "1";

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.kind === "slugline") {
      currentScene = b.sceneNumber || String(i + 1);
      continue;
    }

    if (b.kind === "character") {
      const name = normalizeCharName(b.text);
      if (!name) continue;

      const entry = map.get(name) ?? {
        dialogueCount: 0,
        scenes: new Set<string>(),
        sampleLine: "",
      };
      entry.scenes.add(currentScene);

      const nextBlock = blocks[i + 1];
      if (nextBlock && nextBlock.kind === "dialogue") {
        entry.dialogueCount += 1;
        if (!entry.sampleLine) entry.sampleLine = nextBlock.text.slice(0, 90);
      }
      map.set(name, entry);
      continue;
    }

    if (b.kind === "action") {
      const inline = b.text.match(/^([A-Za-z\u0B80-\u0BFF][A-Za-z0-9\u0B80-\u0BFF\s.']{1,23}):\s+(.+)$/);
      if (inline) {
        const name = normalizeCharName(inline[1]);
        if (name) {
          const entry = map.get(name) ?? {
            dialogueCount: 0,
            scenes: new Set<string>(),
            sampleLine: "",
          };
          entry.scenes.add(currentScene);
          entry.dialogueCount += 1;
          if (!entry.sampleLine) entry.sampleLine = inline[2].trim().slice(0, 90);
          map.set(name, entry);
        }
      }
    }
  }

  const sorted = Array.from(map.entries()).sort(
    (a, b) => b[1].dialogueCount - a[1].dialogueCount
  );

  return sorted.map(([name, info], idx) => ({
    id: `char-${name.toLowerCase().replace(/\s+/g, "-")}`,
    name,
    role: idx === 0 ? "Protagonist" : idx === 1 ? "Antagonist" : "Supporting",
    dialogueCount: info.dialogueCount,
    scenesAppeared: Array.from(info.scenes),
    sampleLine: info.sampleLine || "No spoken dialogue yet.",
    objective: "",
    flawOrSecret: "",
    castingNote: "",
  }));
}

/**
 * Builds a Script Supervisor Continuity Matrix from SlateMarks annotations
 * so crew can verify which Props & Wardrobe carry across scenes.
 */
export function buildContinuityMatrix(
  blocks: DraftBlock[],
  annotations: SlateAnnotation[]
): { allScenes: string[]; rows: ContinuityRow[] } {
  const blockToScene = new Map<string, string>();
  const allScenesSet = new Set<string>();
  let currScene = "1";

  for (const b of blocks) {
    if (b.kind === "slugline") {
      currScene = b.sceneNumber || String(allScenesSet.size + 1);
      allScenesSet.add(currScene);
    }
    blockToScene.set(b.id, currScene);
  }

  const itemMap = new Map<string, { category: ContinuityRow["category"]; scenes: Set<string> }>();

  for (const ann of annotations) {
    const scene = blockToScene.get(ann.blockId) || "1";
    const key = `${ann.category}::${ann.word.trim().toLowerCase()}`;
    const existing = itemMap.get(key) ?? {
      category: ann.category,
      scenes: new Set<string>(),
    };
    existing.scenes.add(scene);
    itemMap.set(key, existing);
  }

  const rows: ContinuityRow[] = Array.from(itemMap.entries()).map(([key, val]) => ({
    item: key.split("::")[1],
    category: val.category,
    scenes: Array.from(val.scenes),
  }));

  return {
    allScenes: Array.from(allScenesSet),
    rows: rows.sort((a, b) => b.scenes.length - a.scenes.length),
  };
}
