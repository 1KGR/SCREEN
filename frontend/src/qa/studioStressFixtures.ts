import type { BoundScriptPackage, SceneInput } from '../cinema/cinemaStudioEngine';

/**
 * Scenario A: Real-world 34-scene English / Tamil / Tanglish treatment
 * including inline "cut-la" prose, missing sluglines, and an unfinished Act III.
 */
export const THIRTY_FOUR_SCENE_TANGLISH_TREATMENT = (() => {
  const lines: string[] = ['TITLE: MANDAPAM 34-SCENE BENCHMARK', ''];
  for (let i = 1; i <= 34; i++) {
    if (i === 1) {
      lines.push(
        `SC 1. EXT. KOVIL, MARATHADI - DAY`,
        `Marathukku adila Dharun, Nikitha pesa nikkuraanga. Cut-la Murugan murachu paakkuraan. "Pesiteengala?" nu ketttu Nikitha nadakkuraa.`
      );
    } else if (i === 17) {
      // Scene without INT./EXT. prefix + Tamil Unicode
      lines.push(
        `SC 17. MANDAPAM HALL - EVENING`,
        `விளக்குகள் அணைகின்றன. DHARUN runs through the corridor as MURUGAN blocks the main door.`
      );
    } else if (i >= 32) {
      // Half-done Act III stubs
      lines.push(
        `SC ${i}. EXT. COASTAL HIGHWAY - NIGHT`,
        i === 34 ? `[ACT III INCOMPLETE — Climax standoff pending]` : `Dharun escapes toward the harbour.`
      );
    } else {
      const tod = i % 2 === 0 ? 'NIGHT' : 'DAY';
      const ie = i % 3 === 0 ? 'EXT.' : 'INT.';
      lines.push(
        `SC ${i}. ${ie} MANDAPAM WING ${i} - ${tod}`,
        `Dharun and Nikitha confront Murugan over the ledger. Tense pause before DHARUN speaks: "Naan solradha kelu."`
      );
    }
    lines.push('');
  }
  return lines.join('\n');
})();

/**
 * Scenario B: Single-paragraph half-done seed prompt (must not invent fake cast names).
 */
export const ONE_PARAGRAPH_HALF_DONE_SEED =
  'A lone harbour mechanic Vikram finds a ticking brass box inside a sunken trawler at night while Priya watches the pier gate.';

/**
 * Scenario C: Corrupted LLM outputs (markdown fences, trailing chatter, unheaded prose).
 */
export const CORRUPTED_LLM_JSON_WITH_FENCES = `Sure! Here is your formatted JSON scene:
\`\`\`json
[
  { "type": "slugline", "text": "int. harbour jetty - night" },
  { "type": "action", "text": "Rain hits rusted steel." },
  { "type": "character", "text": "vikram" },
  { "type": "parenthetical", "text": "whispering" },
  { "type": "dialogue", "text": "Deii... indha boat la engine eh illa!" }
]
\`\`\`
Let me know if you want Scene 2!`;

export const UNHEADED_LLM_PROSE =
  'Vikram walks slowly along the jetty and wonders why the box is ticking.';

/**
 * Scenario D: Bound Script package with A/B locked scenes (12A, 12B) and OMITTED scene.
 */
export const ROUND_TRIP_BOUND_PACKAGE: BoundScriptPackage = {
  title: 'HARBOUR SIGNAL',
  writtenBy: 'K. R. Arjun',
  directedBy: 'KGR',
  draftLabel: 'Blue Shooting Draft',
  revisionStock: 'nolan-red',
  watermarkText: 'CONFIDENTIAL — DO NOT COPY',
  logline: 'A harbour mechanic has two hours to disarm a relic box before the tide floods the pier.',
  synopsis: 'Set over one rainy Chennai night, Vikram and Priya uncover a 1998 maritime secret.',
  characters: [
    {
      name: 'VIKRAM',
      role: 'Lead Mechanic',
      wantOrNeed: 'Survive the night without betraying his crew.',
      voiceNote: 'Crisp Tanglish, physical pauses.',
      arcSummary: 'Moves from reluctant fixer to protector.',
    },
    {
      name: 'PRIYA',
      role: 'Port Dispatcher',
      wantOrNeed: 'Expose the ledger before dawn.',
      voiceNote: 'Direct, tactical, zero filler.',
      arcSummary: 'Turns ally under pressure.',
    },
  ],
  scenes: [
    {
      id: 's1',
      sceneNumber: '1',
      slugline: 'EXT. HARBOUR JETTY - NIGHT',
      summary: 'Vikram pulls a ticking brass box from a sunken trawler.',
      blocks: [
        { type: 'slugline', text: 'EXT. HARBOUR JETTY - NIGHT' },
        { type: 'action', text: 'Rain lashes the rusted trawler hull.' },
        { type: 'character', text: 'VIKRAM' },
        { type: 'parenthetical', text: '(whispering)' },
        { type: 'dialogue', text: 'Deii... indha boat la engine eh illa.' },
      ],
    },
    {
      id: 's12a',
      sceneNumber: '12A',
      slugline: 'INT. DISPATCH CABIN - NIGHT',
      summary: 'Inserted revision scene: Priya locks the pier gate.',
      blocks: [
        { type: 'slugline', text: 'INT. DISPATCH CABIN - NIGHT' },
        { type: 'action', text: 'PRIYA bolts the steel shutter.' },
      ],
    },
    {
      id: 's12b',
      sceneNumber: '12B',
      slugline: 'EXT. BREAKWATER WALL - CONTINUOUS',
      summary: 'Omitted in shooting draft.',
      omitted: true,
    },
  ] satisfies SceneInput[],
};
