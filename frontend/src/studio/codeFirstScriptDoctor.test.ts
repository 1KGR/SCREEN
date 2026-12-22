import { describe, expect, it } from "vitest";
import { runCodeFirstScriptDoctor } from "./codeFirstScriptDoctor";
import { getDailyWriterGreeting } from "./writerProfileStore";
import type { DraftBlock } from "./scriptCraftEngine";

describe("codeFirstScriptDoctor (zero-AI writer rules)", () => {
  it("flags unfilmable English and Tanglish lines, slugline issues, and monologues accurately", () => {
    const sample: DraftBlock[] = [
      { id: "1", kind: "slugline", text: "INT. TEA STALL - MORNING", sceneNumber: "1" },
      { id: "2", kind: "action", text: "Arjun feels heartbroken and remembers his past mistake.", sceneNumber: "1" },
      { id: "3", kind: "slugline", text: "BUS STAND", sceneNumber: "2" },
      { id: "4", kind: "action", text: "He yochikkiran about leaving town tonight.", sceneNumber: "2" },
      {
        id: "5",
        kind: "dialogue",
        text: Array(60).fill("word").join(" "),
        sceneNumber: "2",
      },
      { id: "6", kind: "slugline", text: "EXT. STATION - NIGHT", sceneNumber: "3" },
      { id: "7", kind: "action", text: "Rain pounds the tin roof. He drops the ticket.", sceneNumber: "3" },
    ];

    const report = runCodeFirstScriptDoctor(sample);
    expect(report.sceneCount).toBe(3);
    expect(report.unfilmableCount).toBe(2);
    expect(report.sluglineIssueCount).toBe(1);
    expect(report.monologueCount).toBe(1);
    expect(report.craftScore).toBeGreaterThanOrEqual(25);
    expect(report.craftScore).toBeLessThan(95);
    expect(report.notes[0].severity).toBe("critical");
  });

  it("rewards clean, visual, well-formatted scenes", () => {
    const clean: DraftBlock[] = [
      { id: "1", kind: "slugline", text: "INT. ROOM - NIGHT", sceneNumber: "1" },
      { id: "2", kind: "action", text: "Maya locks the door. She hides the brass key under the clock.", sceneNumber: "1" },
      { id: "3", kind: "dialogue", text: "Are you coming?", sceneNumber: "1" },
      { id: "4", kind: "slugline", text: "EXT. ALLEY - NIGHT", sceneNumber: "2" },
      { id: "5", kind: "action", text: "Footsteps splash through puddles.", sceneNumber: "2" },
      { id: "6", kind: "slugline", text: "EXT. HIGHWAY - DAWN", sceneNumber: "3" },
      { id: "7", kind: "action", text: "Tail lights vanish into the fog.", sceneNumber: "3" },
    ];

    const report = runCodeFirstScriptDoctor(clean);
    expect(report.unfilmableCount).toBe(0);
    expect(report.sluglineIssueCount).toBe(0);
    expect(report.monologueCount).toBe(0);
    expect(report.craftScore).toBeGreaterThanOrEqual(85);
  });
});

describe("writerProfileStore daily greeting", () => {
  it("greets writer accurately by time of day and name", () => {
    expect(getDailyWriterGreeting("Guru", new Date(2026, 0, 1, 8, 0)).headline).toBe(
      "Good morning, Guru.",
    );
    expect(getDailyWriterGreeting("Guru", new Date(2026, 0, 1, 14, 0)).headline).toBe(
      "Good afternoon, Guru.",
    );
    expect(getDailyWriterGreeting("Guru", new Date(2026, 0, 1, 19, 0)).headline).toBe(
      "Good evening, Guru.",
    );
    expect(getDailyWriterGreeting("Guru", new Date(2026, 0, 1, 23, 30)).headline).toBe(
      "Late-night draft, Guru.",
    );
  });
});
