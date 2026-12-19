// src/qa/studioRegression.test.ts
import { describe, expect, it } from "vitest";
import {
  createHistory,
  pushHistory,
  redoHistory,
  smartParseQuickInput,
  undoHistory,
  type DraftBlock,
} from "../studio/scriptCraftEngine";
import { buildWorldBookCharacters } from "../studio/worldBookEngine";
import {
  calculateSceneEighths,
  scanCrewElements,
  transferNotesAcrossRevisions,
} from "../studio/slateMarksEngine";
import { evaluateScriptAcrossStructures } from "../studio/narrativeStructureLab";
import { exportToFdxXml, exportToFountain } from "../studio/fountainFdxCodec";

const SAMPLE_BLOCKS: DraftBlock[] = [
  { id: "1", kind: "slugline", text: "EXT. KOVIL COURTYARD - NIGHT", sceneNumber: "1" },
  {
    id: "2",
    kind: "action",
    text: "Heavy rain falls. Dharun hides a rusted key inside his black jacket.",
    sceneNumber: "1",
  },
  { id: "3", kind: "character", text: "DHARUN", sceneNumber: "1" },
  { id: "4", kind: "dialogue", text: "Police siren kekkuthu, seekiram kelambanum.", sceneNumber: "1" },
  { id: "5", kind: "slugline", text: "INT. MANDAPAM HALL - DAY", sceneNumber: "2" },
  { id: "6", kind: "character", text: "SC 2. INT. MANDAPAM - DAY", sceneNumber: "2" },
  { id: "7", kind: "character", text: "NIKITHA", sceneNumber: "2" },
  { id: "8", kind: "dialogue", text: "Unmai ellarukkum therinjiduchu.", sceneNumber: "2" },
];

describe("Dr.Screenplay Core Studio Regression Suite", () => {
  it("supports deterministic Undo and Redo without losing state", () => {
    let h = createHistory(SAMPLE_BLOCKS);
    const added = [...SAMPLE_BLOCKS, { id: "9", kind: "action" as const, text: "Door slams." }];
    h = pushHistory(h, added);
    expect(h.present.length).toBe(9);
    h = undoHistory(h);
    expect(h.present.length).toBe(8);
    h = redoHistory(h);
    expect(h.present.length).toBe(9);
  });

  it('auto-separates beginner "Name: dialogue" input cleanly', () => {
    const parsed = smartParseQuickInput("Dharun: Nee inga yen vandha?", SAMPLE_BLOCKS);
    expect(parsed.length).toBe(2);
    expect(parsed[0].kind).toBe("character");
    expect(parsed[1].kind).toBe("dialogue");
  });

  it("prevents sluglines/scene headers from leaking into WorldBook characters", () => {
    const chars = buildWorldBookCharacters(SAMPLE_BLOCKS);
    const names = chars.map((c) => c.name);
    expect(names).toContain("DHARUN");
    expect(names).toContain("NIKITHA");
    expect(names.some((n) => n.startsWith("SC "))).toBe(false);
  });

  it("auto-scans crew elements, calculates 1/8ths, and transfers notes across revisions", () => {
    const tags = scanCrewElements(SAMPLE_BLOCKS);
    expect(tags.some((t) => t.category === "PROP")).toBe(true);
    expect(tags.some((t) => t.category === "SFX")).toBe(true);

    const eighths = calculateSceneEighths(SAMPLE_BLOCKS);
    expect(eighths.eighthsTotal).toBeGreaterThanOrEqual(1);

    const newDraft: DraftBlock[] = SAMPLE_BLOCKS.map((b) => ({
      ...b,
      id: `rev-${b.id}`,
    }));
    const { transferred } = transferNotesAcrossRevisions(SAMPLE_BLOCKS, newDraft, tags);
    expect(transferred.length).toBe(tags.length);
  });

  it("ranks Linear & Non-Linear structures and exports valid Fountain + FDX XML", () => {
    const evals = evaluateScriptAcrossStructures(SAMPLE_BLOCKS);
    expect(evals.length).toBe(6);
    expect(evals[0].score).toBeGreaterThan(0);

    const fountain = exportToFountain(SAMPLE_BLOCKS, { title: "Mandapam", author: "KGR" });
    expect(fountain).toContain("Title: MANDAPAM");
    expect(fountain).toContain("EXT. KOVIL COURTYARD - NIGHT");

    const fdx = exportToFdxXml(SAMPLE_BLOCKS, { title: "Mandapam", author: "KGR" });
    expect(fdx).toContain("<FinalDraft");
    expect(fdx).toContain('Type="Scene Heading"');
  });
});
