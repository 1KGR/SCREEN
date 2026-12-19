// src/studio/scriptCraftEngine.ts

export type BlockKind =
  | "slugline"
  | "action"
  | "character"
  | "parenthetical"
  | "dialogue"
  | "transition";

export interface DraftBlock {
  id: string;
  kind: BlockKind;
  text: string;
  sceneNumber?: string;
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
}

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(stack: HistoryStack<T>, next: T, maxDepth = 80): HistoryStack<T> {
  const past = [...stack.past, stack.present].slice(-maxDepth);
  return { past, present: next, future: [] };
}

export function undoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory<T>(stack: HistoryStack<T>): HistoryStack<T> {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}

export interface CraftNudge {
  blockId: string;
  severity: "tip" | "warn";
  message: string;
  quickFix?: string;
}

const UNFILMABLE_RX =
  /\b(thinks|feels|realizes|remembers|wonders|decides|hopes|believes|nenakkiraan|nenakkiraa|yoshikkiraan|feel pannuraan)\b/i;

export function extractAutoCompleteMemory(blocks: DraftBlock[]): {
  characters: string[];
  locations: string[];
} {
  const characters = Array.from(
    new Set(
      blocks
        .filter((b) => b.kind === "character")
        .map((b) => b.text.replace(/\s*\(CONT'D\)$/i, "").trim().toUpperCase())
        .filter((c) => c.length >= 2)
    )
  );

  const locations = Array.from(
    new Set(
      blocks
        .filter((b) => b.kind === "slugline")
        .map((b) => b.text.trim().toUpperCase())
        .filter(Boolean)
    )
  );

  return { characters, locations };
}

export function smartParseQuickInput(
  rawInput: string,
  existingBlocks: DraftBlock[]
): DraftBlock[] {
  const raw = rawInput.trim();
  if (!raw) return [];
  const stamp = Date.now();

  const dialMatch = raw.match(/^([A-Za-z\u0B80-\u0BFF\s]{2,24}):\s*(.+)$/);
  if (dialMatch) {
    let charName = dialMatch[1].trim().toUpperCase();
    const speech = dialMatch[2].trim();

    const lastChar = [...existingBlocks].reverse().find((b) => b.kind === "character");
    const lastSlugIdx = existingBlocks.map((b) => b.kind).lastIndexOf("slugline");
    const lastCharIdx = lastChar ? existingBlocks.lastIndexOf(lastChar) : -1;
    if (
      lastChar &&
      lastCharIdx > lastSlugIdx &&
      lastChar.text.replace(/\s*\(CONT'D\)$/i, "") === charName &&
      existingBlocks[existingBlocks.length - 1]?.kind === "action"
    ) {
      charName = `${charName} (CONT'D)`;
    }

    return [
      { id: `b-${stamp}-c`, kind: "character", text: charName },
      { id: `b-${stamp}-d`, kind: "dialogue", text: speech },
    ];
  }

  if (/^(INT\.?|EXT\.?|I\/E\.?)\s+/i.test(raw)) {
    const normalized = raw
      .replace(/^INT\s+/i, "INT. ")
      .replace(/^EXT\s+/i, "EXT. ")
      .toUpperCase();
    const withTime = /-\s*(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|CONTINUOUS)$/i.test(normalized)
      ? normalized
      : `${normalized} - DAY`;
    return [{ id: `b-${stamp}-s`, kind: "slugline", text: withTime }];
  }

  if (/^(CUT TO:|SMASH CUT TO:|MATCH CUT TO:|FADE OUT\.?)$/i.test(raw)) {
    return [{ id: `b-${stamp}-t`, kind: "transition", text: raw.toUpperCase() }];
  }

  return [{ id: `b-${stamp}-a`, kind: "action", text: raw }];
}

export function scanCraftNudges(blocks: DraftBlock[]): CraftNudge[] {
  const nudges: CraftNudge[] = [];

  for (const b of blocks) {
    if (b.kind === "action") {
      if (UNFILMABLE_RX.test(b.text)) {
        nudges.push({
          blockId: b.id,
          severity: "warn",
          message:
            'Camera cannot film internal thoughts ("thinks/feels/nenakkiraan"). Show it through a glance, pause, or physical gesture.',
          quickFix: "Replace thought verb with a visible physical action",
        });
      }
      if (b.text.split(/\s+/).length > 48) {
        nudges.push({
          blockId: b.id,
          severity: "tip",
          message:
            "Action block is over 4 lines. Break it into 2–3 crisp visual beats so directors and actors read it faster.",
        });
      }
    }
    if (b.kind === "dialogue" && b.text.split(/\s+/).length > 42) {
      nudges.push({
        blockId: b.id,
        severity: "tip",
        message:
          "Long monologue detected. Check if a physical action beat or interruption can sharpen the subtext.",
      });
    }
  }
  return nudges;
}

export interface StructureMatchScore {
  id: "save-the-cat" | "three-act" | "indian-interval" | "story-circle";
  name: string;
  score: number;
  bestFor: string;
  matchedBeats: string[];
  missingBeats: string[];
  howToUpgrade: string;
}

export interface CineCriticReport {
  overallVerdict: string;
  audienceHookScore: number;
  craftScore: number;
  strongSpots: string[];
  weakSpots: string[];
  recommendedStructureId: StructureMatchScore["id"];
  structureScores: StructureMatchScore[];
}

export function analyzeStoryStructuresAndCritic(blocks: DraftBlock[]): CineCriticReport {
  const sluglines = blocks.filter((b) => b.kind === "slugline");
  const dialogues = blocks.filter((b) => b.kind === "dialogue");
  const actions = blocks.filter((b) => b.kind === "action");
  const sceneCount = Math.max(1, sluglines.length);
  const fullText = blocks.map((b) => b.text).join(" ");

  const hasHook = actions.length > 0 && actions[0].text.length > 25;
  const hasConflictCue =
    /\b(secret|truth|fight|kill|run|police|betray|kovam|prachanai|sandai|twist|warning)\b/i.test(
      fullText
    );
  const hasMidpointScale = sceneCount >= 4;
  const hasClimaxCue = /\b(final|climax|dawn|reveal|confront|mudivu|unmaiyai)\b/i.test(fullText);
  const dialogueRatio = dialogues.length / Math.max(1, actions.length + dialogues.length);

  const stcScore = Math.min(
    96,
    42 +
      (hasHook ? 14 : 0) +
      (hasConflictCue ? 16 : 0) +
      (hasMidpointScale ? 12 : 0) +
      (hasClimaxCue ? 10 : 0)
  );
  const threeActScore = Math.min(
    95,
    48 + (hasHook ? 12 : 0) + (hasConflictCue ? 14 : 0) + (sceneCount >= 3 ? 14 : 0)
  );
  const indianIntervalScore = Math.min(
    98,
    45 +
      (hasConflictCue ? 18 : 0) +
      (dialogueRatio >= 0.25 ? 15 : 6) +
      (hasMidpointScale ? 14 : 0)
  );
  const circleScore = Math.min(
    94,
    44 + (hasHook ? 12 : 0) + (hasClimaxCue ? 16 : 0) + (sceneCount >= 4 ? 12 : 0)
  );

  const structureScores: StructureMatchScore[] = [
    {
      id: "indian-interval",
      name: "Indian 2-Half / Interval Block Structure",
      score: indianIntervalScore,
      bestFor: "Tamil/South Indian commercial, thriller, & high-emotion narratives",
      matchedBeats: [
        hasHook ? "Strong Opening Setup" : "Draft Opening Present",
        hasConflictCue ? "Emotional/Dramatic Friction" : "Seed Conflict",
      ],
      missingBeats: [
        !hasMidpointScale ? "Pre-Interval High / Bang Point (needs 4+ scenes)" : "",
        !hasClimaxCue ? "Pre-Climax Payoff & Resolution" : "",
      ].filter(Boolean),
      howToUpgrade:
        "Place your biggest revelation or reversal right at the midpoint (Interval Block) so Act II starts on a fresh question.",
    },
    {
      id: "save-the-cat",
      name: "Save the Cat (15-Beat Blueprint)",
      score: stcScore,
      bestFor: "Tight mainstream pacing with clear Catalyst & All Is Lost turns",
      matchedBeats: [
        hasHook ? "Opening Image" : "Initial Frame",
        hasConflictCue ? "Catalyst / Debate Tension" : "Inciting Spark",
      ],
      missingBeats: [
        sceneCount < 5 ? "Fun & Games / B-Story Sequence" : "",
        !hasClimaxCue ? "Dark Night of the Soul -> Finale" : "",
      ].filter(Boolean),
      howToUpgrade:
        'Add a dedicated "All Is Lost" beat before your climax where the hero’s old plan completely fails.',
    },
    {
      id: "three-act",
      name: "Classic 3-Act Structure",
      score: threeActScore,
      bestFor: "Clean Setup (25%) -> Confrontation (50%) -> Resolution (25%)",
      matchedBeats: ["Act I Setup", hasConflictCue ? "Act II Rising Conflict" : "Early Conflict"],
      missingBeats: [!hasClimaxCue ? "Act III Decisive Climax" : ""].filter(Boolean),
      howToUpgrade:
        "Ensure Scene 1 establishes the hero’s flaw so the Act III choice feels earned.",
    },
    {
      id: "story-circle",
      name: "Dan Harmon Story Circle (8 Steps)",
      score: circleScore,
      bestFor: "Character-driven psychological dramas & tight short films",
      matchedBeats: ["Comfort Zone / Need", hasConflictCue ? "Unfamiliar Situation" : "Early Shift"],
      missingBeats: ["Pay a Heavy Price", "Return Changed"],
      howToUpgrade:
        "Make the hero pay a personal emotional cost right before they get what they wanted.",
    },
  ];

  structureScores.sort((a, b) => b.score - a.score);

  const strongSpots: string[] = [];
  const weakSpots: string[] = [];

  if (hasHook) strongSpots.push("Opening scene drops straight into visual action.");
  if (hasConflictCue) strongSpots.push("Clear dramatic stakes / tension keywords detected.");
  if (dialogueRatio >= 0.2 && dialogueRatio <= 0.65) {
    strongSpots.push("Healthy balance between visual action and spoken dialogue.");
  }

  if (sceneCount < 3) weakSpots.push("Too few scenes yet — expand into at least 5 core beats to test pacing.");
  if (!hasClimaxCue) weakSpots.push("Climax / payoff beat is not clear yet — define the final confrontation.");
  if (dialogues.length === 0) weakSpots.push("Zero dialogue so far — add at least one character exchange to reveal voice.");

  const recommended = structureScores[0];

  return {
    overallVerdict:
      recommended.score >= 75
        ? `Strong foundation — aligns best with "${recommended.name}" (${recommended.score}/100).`
        : `Early seed draft — use "${recommended.name}" as your roadmap to build out missing Act II/III beats.`,
    audienceHookScore: Math.min(96, 52 + (hasHook ? 18 : 0) + (hasConflictCue ? 16 : 0)),
    craftScore: Math.min(95, 48 + Math.min(25, sceneCount * 5) + (dialogues.length > 0 ? 12 : 0)),
    strongSpots: strongSpots.length ? strongSpots : ["Core premise is captured and ready for expansion."],
    weakSpots: weakSpots.length ? weakSpots : ["Ready for dialogue polish and subtext tightening."],
    recommendedStructureId: recommended.id,
    structureScores,
  };
}
