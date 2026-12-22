// src/studio/narrativeStructureLab.ts
import type { DraftBlock } from "./scriptCraftEngine";

export type NarrativeStructureId =
  | "linear-classic"
  | "indian-interval"
  | "in-medias-res"
  | "non-linear-mosaic"
  | "circular-frame"
  | "multi-pov";

export interface ParsedSceneUnit {
  sceneNumber: string;
  slugline: string;
  previewLine: string;
  characters: string[];
  tensionScore: number;
  hasTimeJumpCue: boolean;
  blocks: DraftBlock[];
}

export interface SimulatedSceneSlot {
  slotLabel: string;
  originalSceneNumber: string;
  slugline: string;
  previewLine: string;
}

export interface StructureEvaluation {
  id: NarrativeStructureId;
  name: string;
  category: "Linear" | "Non-Linear";
  tagline: string;
  famousExamples: string[];
  score: number;
  verdictBadge: "Best Fit" | "Strong Option" | "Experimental" | "Needs More Scenes";
  whyItFits: string[];
  watchOut: string[];
  directorSuggestion: string;
  simulatedOrder: SimulatedSceneSlot[];
}

const TENSION_RX =
  /\b(blood|knife|gun|secret|truth|fight|kill|run|police|scream|crash|rain|thunder|twist|betray|cry|tears|trap|missing|dead|threat|chase|escape|confess|shock|silent|freeze|stop|grab|hide|lie|fear|panic|sandai|kovam|kolai|unmai|bayam|azhugai|thappikka|maatikitta|seri illa|enna aachu|oduraan|kathi|thuppakki)\b/i;
const TIME_JUMP_RX =
  /\b(flashback|years ago|earlier|later|memory|dream|past|munnadi|palaya)\b/i;

export function extractSceneUnits(blocks: DraftBlock[]): ParsedSceneUnit[] {
  const units: ParsedSceneUnit[] = [];
  let current: DraftBlock[] = [];
  let currentNo = "1";

  const flush = () => {
    if (current.length === 0) return;
    const slug =
      current.find((b) => b.kind === "slugline")?.text || `INT. SCENE ${currentNo} - DAY`;
    const bodyText = current.map((b) => b.text).join(" ");
    const previewLine =
      current.find((b) => b.kind === "action" || b.kind === "dialogue")?.text.slice(0, 95) ||
      "Scene beat in progress...";
    const characters = Array.from(
      new Set(current.filter((b) => b.kind === "character").map((b) => b.text.toUpperCase()))
    );
    const tensionMatches = (bodyText.match(new RegExp(TENSION_RX, "gi")) || []).length;
    const punctuationUrgency = Math.min(18, (bodyText.match(/[?!]/g) || []).length * 3);
    const dialTurns = current.filter((b) => b.kind === "dialogue").length;
    const pressureSlug = /\b(NIGHT|RAIN|CONTINUOUS|CORRIDOR|STATION|CELL|LOCKUP|ALLEY)\b/i.test(slug) ? 8 : 0;
    const wordDensity = Math.min(12, Math.round(bodyText.split(/\s+/).filter(Boolean).length / 18));
    const tensionScore = Math.min(
      100,
      28 + tensionMatches * 11 + characters.length * 5 + Math.min(14, dialTurns * 3) + punctuationUrgency + pressureSlug + wordDensity
    );

    units.push({
      sceneNumber: currentNo,
      slugline: slug,
      previewLine,
      characters,
      tensionScore,
      hasTimeJumpCue: TIME_JUMP_RX.test(bodyText),
      blocks: current,
    });
  };

  const hasAnySlugline = blocks.some((b) => b.kind === "slugline");

  for (const b of blocks) {
    if (b.kind === "slugline") {
      if (current.length > 0 && current.some((x) => x.kind === "slugline")) {
        flush();
      }
      current = [b];
      currentNo = b.sceneNumber || String(units.length + 1);
      continue;
    }
    if (!hasAnySlugline || current.some((x) => x.kind === "slugline")) {
      current.push(b);
    }
  }
  if (current.length > 0) flush();

  return units;
}

export function evaluateScriptAcrossStructures(blocks: DraftBlock[]): StructureEvaluation[] {
  const scenes = extractSceneUnits(blocks);
  const count = scenes.length;
  const uniqueChars = new Set(scenes.flatMap((s) => s.characters)).size;
  const hasTimeCues = scenes.some((s) => s.hasTimeJumpCue);
  const peakScene = [...scenes].sort((a, b) => b.tensionScore - a.tensionScore)[0];
  const avgTension = scenes.reduce((sum, s) => sum + s.tensionScore, 0) / Math.max(1, count);

  const badgeFor = (score: number): StructureEvaluation["verdictBadge"] => {
    if (count < 2) return "Needs More Scenes";
    if (score >= 82) return "Best Fit";
    if (score >= 68) return "Strong Option";
    return "Experimental";
  };

  const linearScore = Math.min(96, Math.round(62 + Math.min(20, count * 4) + (hasTimeCues ? -8 : 10)));
  const linearOrder: SimulatedSceneSlot[] = scenes.map((s, i) => ({
    slotLabel: i === 0 ? "OPENING" : i === count - 1 ? "CLIMAX" : `BEAT ${i + 1}`,
    originalSceneNumber: s.sceneNumber,
    slugline: s.slugline,
    previewLine: s.previewLine,
  }));

  const intervalScore = Math.min(
    97,
    Math.round(58 + (avgTension > 50 ? 18 : 8) + (count >= 4 ? 16 : 5))
  );
  const midIdx = Math.max(0, Math.floor(count / 2) - 1);
  const intervalOrder: SimulatedSceneSlot[] = scenes.map((s, i) => ({
    slotLabel:
      i === 0
        ? "1ST HALF OPEN"
        : i === midIdx && count >= 3
        ? "INTERVAL BANG"
        : i === count - 1
        ? "CLIMAX"
        : i < midIdx
        ? "1ST HALF"
        : "2ND HALF",
    originalSceneNumber: s.sceneNumber,
    slugline: s.slugline,
    previewLine: s.previewLine,
  }));

  const mediasScore = Math.min(
    96,
    Math.round(54 + (peakScene && peakScene.tensionScore >= 60 ? 24 : 10) + (count >= 3 ? 12 : 0))
  );
  const restAfterPeak = scenes.filter((s) => s !== peakScene);
  const mediasOrder: SimulatedSceneSlot[] = peakScene
    ? [
        {
          slotLabel: "COLD OPEN (CRISIS HOOK)",
          originalSceneNumber: peakScene.sceneNumber,
          slugline: peakScene.slugline,
          previewLine: peakScene.previewLine,
        },
        ...restAfterPeak.map((s, i) => ({
          slotLabel: i === 0 ? "EARLIER · SETUP" : `BUILD ${i + 1}`,
          originalSceneNumber: s.sceneNumber,
          slugline: s.slugline,
          previewLine: s.previewLine,
        })),
      ]
    : [];

  const nonLinearScore = Math.min(
    95,
    Math.round(48 + (hasTimeCues ? 26 : 8) + (count >= 4 ? 14 : 4) + (avgTension > 55 ? 6 : 0))
  );
  const oddScenes = scenes.filter((_, i) => i % 2 === 0);
  const evenScenes = scenes.filter((_, i) => i % 2 === 1).reverse();
  const mosaicOrder: SimulatedSceneSlot[] = [];
  const maxLen = Math.max(oddScenes.length, evenScenes.length);
  for (let i = 0; i < maxLen; i++) {
    if (oddScenes[i]) {
      mosaicOrder.push({
        slotLabel: "TIMELINE A · PRESENT",
        originalSceneNumber: oddScenes[i].sceneNumber,
        slugline: oddScenes[i].slugline,
        previewLine: oddScenes[i].previewLine,
      });
    }
    if (evenScenes[i]) {
      mosaicOrder.push({
        slotLabel: "TIMELINE B · FRAGMENT",
        originalSceneNumber: evenScenes[i].sceneNumber,
        slugline: evenScenes[i].slugline,
        previewLine: evenScenes[i].previewLine,
      });
    }
  }

  const circularScore = Math.min(
    92,
    Math.round(52 + (count >= 3 ? 16 : 6) + (hasTimeCues ? 12 : 6))
  );
  const circularOrder: SimulatedSceneSlot[] = scenes.map((s, i) => ({
    slotLabel: i === 0 ? "FRAME OPEN" : i === count - 1 ? "FRAME MIRROR END" : `INNER STORY ${i}`,
    originalSceneNumber: s.sceneNumber,
    slugline: s.slugline,
    previewLine: s.previewLine,
  }));

  const multiPovScore = Math.min(
    94,
    Math.round(42 + Math.min(34, uniqueChars * 11) + (count >= 4 ? 12 : 0))
  );
  const multiPovOrder: SimulatedSceneSlot[] = scenes.map((s) => ({
    slotLabel: s.characters[0] ? `POV: ${s.characters[0]}` : "ENSEMBLE POV",
    originalSceneNumber: s.sceneNumber,
    slugline: s.slugline,
    previewLine: s.previewLine,
  }));

  const results: StructureEvaluation[] = [
    {
      id: "indian-interval",
      name: "Indian 2-Half (Interval Block)",
      category: "Linear",
      tagline: "Linear momentum engineered around a high-voltage midpoint twist.",
      famousExamples: ["Kaithi", "Vikram", "Master"],
      score: intervalScore,
      verdictBadge: badgeFor(intervalScore),
      whyItFits: ["Keeps audience emotionally anchored while building to a big midpoint reveal."],
      watchOut: count < 4 ? ["Add at least 4 scenes so the Interval Bang lands with weight."] : [],
      directorSuggestion: "End your midpoint scene on an unanswered question or character reveal.",
      simulatedOrder: intervalOrder,
    },
    {
      id: "linear-classic",
      name: "Classic Linear (Chronological)",
      category: "Linear",
      tagline: "Clean cause-and-effect progression from Opening Image to Climax.",
      famousExamples: ["Thevar Magan", "Anbe Sivam", "1917"],
      score: linearScore,
      verdictBadge: badgeFor(linearScore),
      whyItFits: ["Zero audience confusion — pure emotional and dramatic escalation."],
      watchOut: hasTimeCues ? ["Flashback keywords detected — linear mode will flatten time jumps."] : [],
      directorSuggestion: 'Make sure every scene directly causes the next ("therefore / but", not "and then").',
      simulatedOrder: linearOrder,
    },
    {
      id: "in-medias-res",
      name: "In Medias Res (Crisis First)",
      category: "Non-Linear",
      tagline: "Drop the audience straight into peak danger, then rewind to show how it started.",
      famousExamples: ["Fight Club", "Maanagaram", "Goodfellas"],
      score: mediasScore,
      verdictBadge: badgeFor(mediasScore),
      whyItFits: [
        peakScene
          ? `SC ${peakScene.sceneNumber} has your highest tension (${peakScene.tensionScore}/100) — great cold-open hook.`
          : "Instant hook for slow-burn setups.",
      ],
      watchOut: ["Do not spoil the climax outcome in the cold open — cut right before the impact."],
      directorSuggestion: "Freeze or smash-cut out of the cold open straight to a quiet Scene 1.",
      simulatedOrder: mediasOrder,
    },
    {
      id: "non-linear-mosaic",
      name: "Non-Linear Mosaic (Intercut Timelines)",
      category: "Non-Linear",
      tagline: "Weave past fragments and present pressure together so meaning clicks late.",
      famousExamples: ["Memento", "Pulp Fiction", "Super Deluxe"],
      score: nonLinearScore,
      verdictBadge: badgeFor(nonLinearScore),
      whyItFits: [
        hasTimeCues
          ? "Your script already uses flashback/memory cues — natural fit for intercutting."
          : "Great for psychological thrillers hiding a core twist.",
      ],
      watchOut: ["Use clear visual anchors (wardrobe, lighting, or sound) so viewers never get lost."],
      directorSuggestion: "Match-cut audio or objects between Timeline A and Timeline B.",
      simulatedOrder: mosaicOrder,
    },
    {
      id: "circular-frame",
      name: "Circular / Frame Narrative",
      category: "Non-Linear",
      tagline: "Begin and end in the exact same image/location, but the hero is transformed.",
      famousExamples: ["Premam", "The Prestige", "96"],
      score: circularScore,
      verdictBadge: badgeFor(circularScore),
      whyItFits: ["Creates poetic resonance and strong thematic closure."],
      watchOut: ["Ensure the closing scene recontextualizes the opening image."],
      directorSuggestion: "Echo a single prop or line of dialogue from Scene 1 in your final scene.",
      simulatedOrder: circularOrder,
    },
    {
      id: "multi-pov",
      name: "Multi-POV (Rashomon Effect)",
      category: "Non-Linear",
      tagline: "Retell the central night/event through conflicting character perspectives.",
      famousExamples: ["Virumaandi", "Rashomon", "Knives Out"],
      score: multiPovScore,
      verdictBadge: badgeFor(multiPovScore),
      whyItFits: [`${uniqueChars} speaking characters detected — multiple viewpoints can hide the truth.`],
      watchOut: uniqueChars < 3 ? ["Needs at least 3 distinct characters with conflicting motives."] : [],
      directorSuggestion: "Change camera lens/lighting subtly for each character’s version of the truth.",
      simulatedOrder: multiPovOrder,
    },
  ];

  return results.sort((a, b) => b.score - a.score);
}

export function applySimulatedStructureToBlocks(
  blocks: DraftBlock[],
  evaluation: StructureEvaluation
): DraftBlock[] {
  const units = extractSceneUnits(blocks);
  const bySceneNo = new Map(units.map((u) => [u.sceneNumber, u]));
  const reordered: DraftBlock[] = [];

  for (const slot of evaluation.simulatedOrder) {
    const unit = bySceneNo.get(slot.originalSceneNumber);
    if (unit) {
      reordered.push(...unit.blocks);
    }
  }
  return reordered.length > 0 ? reordered : blocks;
}
