// src/studio/studioImportBackup.ts
import type { CapturedShotCard } from "../components/OpticStage3D";
import type { DraftBlock, HistoryStack } from "./scriptCraftEngine";
import type { FacingPageData, SlateAnnotation } from "./slateMarksEngine";

export interface StudioProject {
  id: string;
  title: string;
  author: string;
  updatedAt: number;
  history: HistoryStack<DraftBlock[]>;
  annotations?: SlateAnnotation[];
  facingPage?: FacingPageData;
  shotCards?: CapturedShotCard[];
}

/**
 * Parses uploaded .fdx (Final Draft XML), .fountain, .txt, or .md files
 * into clean DraftBlock[] without dropping scenes.
 */
export function importScriptFileToBlocks(filename: string, rawContent: string): DraftBlock[] {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "txt";
  const stamp = Date.now();

  if (ext === "fdx" || rawContent.trim().startsWith("<?xml")) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawContent, "application/xml");
    const paragraphs = Array.from(doc.querySelectorAll("Content > Paragraph"));
    const blocks: DraftBlock[] = [];
    let sceneCounter = 0;

    paragraphs.forEach((p, idx) => {
      const typeAttr = (p.getAttribute("Type") || "Action").toLowerCase();
      const text = Array.from(p.querySelectorAll("Text"))
        .map((t) => t.textContent ?? "")
        .join("")
        .trim();
      if (!text) return;

      let kind: DraftBlock["kind"] = "action";
      if (typeAttr.includes("scene")) {
        kind = "slugline";
        sceneCounter += 1;
      } else if (typeAttr.includes("character")) {
        kind = "character";
      } else if (typeAttr.includes("dialogue")) {
        kind = "dialogue";
      } else if (typeAttr.includes("parenthetical")) {
        kind = "parenthetical";
      } else if (typeAttr.includes("transition")) {
        kind = "transition";
      }

      blocks.push({
        id: `imp-${stamp}-${idx}`,
        kind,
        text,
        sceneNumber: String(Math.max(1, sceneCounter)),
      });
    });

    if (blocks.length > 0) return blocks;
  }

  const lines = rawContent.replace(/\r\n/g, "\n").split("\n");
  const blocks: DraftBlock[] = [];
  let sceneCounter = 0;
  let expectDialogue = false;

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      expectDialogue = false;
      return;
    }

    if (/^(SC\s*\d+\.?\s*)?(INT\.|EXT\.|I\/E\.|INT\/EXT\.)/i.test(line)) {
      sceneCounter += 1;
      expectDialogue = false;
      blocks.push({
        id: `imp-${stamp}-${idx}`,
        kind: "slugline",
        text: line.toUpperCase(),
        sceneNumber: String(sceneCounter),
      });
      return;
    }

    if (/^(>\s*)?(CUT TO:|SMASH CUT TO:|MATCH CUT TO:|FADE OUT\.?)$/i.test(line)) {
      expectDialogue = false;
      blocks.push({
        id: `imp-${stamp}-${idx}`,
        kind: "transition",
        text: line.replace(/^>\s*/, "").toUpperCase(),
        sceneNumber: String(Math.max(1, sceneCounter)),
      });
      return;
    }

    if (expectDialogue && /^\(.+\)$/.test(line)) {
      blocks.push({
        id: `imp-${stamp}-${idx}`,
        kind: "parenthetical",
        text: line,
        sceneNumber: String(Math.max(1, sceneCounter)),
      });
      return;
    }

    const inlineDial = line.match(/^([A-Za-z\u0B80-\u0BFF\s]{2,22}):\s*(.+)$/);
    if (inlineDial && !/^(Title|Author|Credit|Draft date|Note)/i.test(inlineDial[1])) {
      blocks.push(
        {
          id: `imp-${stamp}-${idx}-c`,
          kind: "character",
          text: inlineDial[1].trim().toUpperCase(),
          sceneNumber: String(Math.max(1, sceneCounter)),
        },
        {
          id: `imp-${stamp}-${idx}-d`,
          kind: "dialogue",
          text: inlineDial[2].trim(),
          sceneNumber: String(Math.max(1, sceneCounter)),
        }
      );
      expectDialogue = false;
      return;
    }

    if (/^[A-Z][A-Z0-9\s.'()]{1,26}$/.test(line) && !line.endsWith(".")) {
      expectDialogue = true;
      blocks.push({
        id: `imp-${stamp}-${idx}`,
        kind: "character",
        text: line,
        sceneNumber: String(Math.max(1, sceneCounter)),
      });
      return;
    }

    blocks.push({
      id: `imp-${stamp}-${idx}`,
      kind: expectDialogue ? "dialogue" : "action",
      text: line,
      sceneNumber: String(Math.max(1, sceneCounter)),
    });
  });

  return blocks;
}

/**
 * Exports an entire StudioProject (script, undo history, crew tags,
 * facing page sketches, and 3D shot cards) as a portable .drsp.json file.
 */
export function downloadProjectBackup(project: StudioProject): void {
  const payload = JSON.stringify({ schema: "dr-screenplay-v1", project }, null, 2);
  const blob = new Blob([payload], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${project.title.replace(/\s+/g, "_")}.drsp.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Restores a .drsp.json StudioProject bundle safely.
 */
export function parseProjectBackup(rawJson: string): StudioProject | null {
  try {
    const parsed = JSON.parse(rawJson) as { schema?: string; project?: StudioProject };
    if (parsed?.schema === "dr-screenplay-v1" && parsed.project?.history?.present) {
      return { ...parsed.project, id: `proj-${Date.now()}`, updatedAt: Date.now() };
    }
    return null;
  } catch {
    return null;
  }
}
