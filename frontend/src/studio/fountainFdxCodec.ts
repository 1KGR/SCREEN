// src/studio/fountainFdxCodec.ts
import type { DraftBlock } from "./scriptCraftEngine";

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Exports DraftBlocks to standard .fountain plain-text screenplay format.
 */
export function exportToFountain(
  blocks: DraftBlock[],
  meta: { title: string; author: string }
): string {
  const header = [
    `Title: ${meta.title.toUpperCase()}`,
    "Credit: Written by",
    `Author: ${meta.author}`,
    `Draft date: ${new Date().toISOString().slice(0, 10)}`,
    "",
    "===",
    "",
  ].join("\n");

  const body = blocks
    .map((b) => {
      if (b.kind === "slugline") return `\n${b.text.toUpperCase()}\n`;
      if (b.kind === "character") return `\n${b.text.toUpperCase()}`;
      if (b.kind === "parenthetical") return `(${b.text.replace(/^\(|\)$/g, "")})`;
      if (b.kind === "dialogue") return `${b.text}\n`;
      if (b.kind === "transition") return `\n> ${b.text.toUpperCase()}\n`;
      return `\n${b.text}\n`;
    })
    .join("\n");

  return `${header}${body.trim()}\n`;
}

/**
 * Exports DraftBlocks to Final Draft (.fdx) XML format.
 */
export function exportToFdxXml(
  blocks: DraftBlock[],
  meta: { title: string; author: string }
): string {
  const typeMap: Record<DraftBlock["kind"], string> = {
    slugline: "Scene Heading",
    action: "Action",
    character: "Character",
    parenthetical: "Parenthetical",
    dialogue: "Dialogue",
    transition: "Transition",
  };

  const paragraphs = blocks
    .map(
      (b) =>
        `    <Paragraph Type="${typeMap[b.kind]}"><Text>${escXml(b.text)}</Text></Paragraph>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="1">
  <Content>
${paragraphs}
  </Content>
  <TitlePage>
    <Content>
      <Paragraph Alignment="Center" Type="Title"><Text>${escXml(meta.title.toUpperCase())}</Text></Paragraph>
      <Paragraph Alignment="Center" Type="Author"><Text>${escXml(meta.author)}</Text></Paragraph>
    </Content>
  </TitlePage>
</FinalDraft>`;
}

/**
 * Helper to trigger a browser file download for .fountain or .fdx.
 */
export function downloadTextFile(filename: string, content: string, mime = "text/plain") {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
