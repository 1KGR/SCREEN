import { describe, expect, it } from "vitest";
import {
  blocksToFdxXml,
  blocksToFountain,
  buildBoundScriptHtml,
  parseFountainToBlocks,
  sanitizeScreenplayBlocks,
} from "./cinemaStudioEngine";
import { chunkScenesForAi, parseRawTreatment } from "../utils/treatmentParser";

describe("treatmentParser", () => {
  it("parses SC N. INT/EXT and Tanglish multi-scene treatments", () => {
    const sample = [
      "TITLE: MANDAPAM",
      "",
      "SC 1. EXT. KOVIL, MARATHADI. (DAY 1)",
      "Dharun pesa try pannuraan, Nikitha ignore pannuraa.",
      "",
      "SC 2. INT. BAR. NIGHT (DAY 2)",
      "Rasheed sits quietly while Yusuf speaks.",
    ].join("\n");

    const res = parseRawTreatment(sample);
    expect(res.title).toBe("MANDAPAM");
    expect(res.scenes.length).toBe(2);
    expect(res.scenes[0].normalizedSlugline).toContain("EXT.");
    expect(res.scenes[0].languageHint).toBe("tanglish");
    expect(res.scenes[1].timeOfDay).toBe("NIGHT");
  });

  it("chunks scenes cleanly for batched AI processing", () => {
    const items = Array.from({ length: 14 }, (_, i) => i + 1);
    const chunks = chunkScenesForAi(items, 6);
    expect(chunks.map((c) => c.length)).toEqual([6, 6, 2]);
  });
});

describe("cinemaStudioEngine", () => {
  it("parses, sanitizes, and exports valid Fountain & FDX XML", () => {
    const raw = "int. room - night\n\nRain taps the glass.\n\nARJUN\n(quiet)\nWe leave now.\n\ncut to:";
    const blocks = sanitizeScreenplayBlocks(parseFountainToBlocks(raw));
    expect(blocks.some((b) => b.type === "slugline" && b.text === "INT. ROOM - NIGHT")).toBe(true);
    expect(blocks.some((b) => b.type === "character" && b.text === "ARJUN")).toBe(true);

    const fountain = blocksToFountain(blocks);
    expect(fountain).toContain("INT. ROOM - NIGHT");
    expect(fountain).toContain("ARJUN");

    const xml = blocksToFdxXml(blocks, "Test Film");
    expect(xml).toContain('<Paragraph Type="Scene Heading">');
    expect(xml).toContain('<Paragraph Type="Character">');
    expect(xml).toContain("<FinalDraft");
  });

  it("builds 6-part Bound Script HTML with Nolan Red anti-leak stock", () => {
    const html = buildBoundScriptHtml({
      title: "MANDAPAM",
      writtenBy: "KGR",
      directedBy: "KGR",
      draftLabel: "v1",
      revisionStock: "nolan-red",
      watermarkText: "CONFIDENTIAL COPY",
      logline: "Two families collide inside a temple hall.",
      synopsis: "Over seven days, secrets surface.",
      characters: [{ name: "DHARUN", role: "Lead", wantOrNeed: "Clarity", voiceNote: "Measured", arcSummary: "Steps up" }],
      scenes: [{ id: "1", sceneNumber: "1", slugline: "EXT. KOVIL - DAY", summary: "Opening confrontation." }],
    });
    expect(html).toContain("1 · TITLE &amp; DIRECTOR");
    expect(html).toContain("2 · LOGLINE &amp; SYNOPSIS");
    expect(html).toContain("3 · CHARACTER SKETCHES");
    expect(html).toContain("4 · ONE-LINE ORDER");
    expect(html).toContain("5 · TREATMENT");
    expect(html).toContain("6 · SCREENPLAY");
    expect(html).toContain("#B91C1C");
    expect(html).toContain("CONFIDENTIAL COPY");
  });

  it("accurately separates Tanglish treatment inline dialogues, post-colon tones, title-case speakers, and following action lines (MANDAPAM pattern)", () => {
    const sample = `Title: MANDAPAM
Credit: Written & Directed by
Author: KGR

SC 2. INT. BAR. NIGHT (DAY 2)
Match cut: Dharun stand pannura shot-la irunthu bar-la Rasheed ukkaara shot.
Yusuf: Maapla, kutty padathula vara maari kutty yaanai la kutty ya thookiruvomaa?
Joshua: (sirichutte) Ethu, unakku therinja aala? Yaaru pa athu?
Kiruba: Enga chithappa thaanda.
Yusuf, Joshua sirikkuraanga. Kiruba chithappa place-oda ad-a kaatturaan.
Karthi
(Makka, naa onna puduchu tharen)`;

    const blocks = parseFountainToBlocks(sample);
    expect(blocks.some((b) => b.type === "character" && b.text === "CREDIT")).toBe(false);
    expect(blocks.some((b) => b.type === "slugline" && b.text.includes("INT. BAR"))).toBe(true);
    expect(blocks.some((b) => b.type === "character" && b.text === "YUSUF")).toBe(true);
    expect(blocks.some((b) => b.type === "character" && b.text === "JOSHUA")).toBe(true);
    expect(blocks.some((b) => b.type === "parenthetical" && b.text === "(sirichutte)")).toBe(true);
    expect(blocks.some((b) => b.type === "dialogue" && b.text.startsWith("Ethu, unakku"))).toBe(true);
    expect(blocks.some((b) => b.type === "action" && b.text.includes("sirikkuraanga"))).toBe(true);
    expect(blocks.some((b) => b.type === "character" && b.text === "KARTHI")).toBe(true);
  });

  it("keeps camera, music, and Tanglish action cues out of character list (MANDAPAM false-positive guard)", () => {
    const sample = `SC 12. INT. KALYANA MANDAPAM - NIGHT
Wide: Ellorum hall-la ukkaarnthu irukkaanga.
Oru single POV shot: Nikitha vaasalai paarkkuraa.
Song start aagum: Slow acoustic track fades in.
Hit: Appo munnaadi nikkuradhu yaaru?
Joshua gag: Avan glass-a thaduvuraan.
Calendar plant: Date clearly visible on wall.
Saravana yosikkuraan: Inga oru vishayam thappaa irukku.
Ellorum: Bayathoda veliya oduraanga.
SARAVANA: Wait pannunga da, naan paakkuren.`;

    const blocks = parseFountainToBlocks(sample);
    const charNames = blocks.filter((b) => b.type === "character").map((b) => b.text);
    expect(charNames).toEqual(["SARAVANA"]);
    expect(blocks.some((b) => b.type === "action" && b.text.startsWith("Wide:"))).toBe(true);
    expect(blocks.some((b) => b.type === "action" && b.text.startsWith("Song start aagum:"))).toBe(true);
    expect(blocks.some((b) => b.type === "action" && b.text.startsWith("Calendar plant:"))).toBe(true);
  });
});
