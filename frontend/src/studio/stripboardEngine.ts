// src/studio/stripboardEngine.ts
import { calculateSceneEighths, type ScriptBlockItem, type SlateAnnotation } from "./slateMarksEngine";

export type StripColorKey = "INT_DAY" | "EXT_DAY" | "INT_NIGHT" | "EXT_NIGHT";

export interface StripboardScene {
  id: string;
  sceneNumber: string;
  slugline: string;
  location: string;
  intExt: "INT" | "EXT";
  timeOfDay: "DAY" | "NIGHT";
  colorKey: StripColorKey;
  eighthsFormatted: string;
  estimatedShootMins: number;
  shootDay: number;
  cast: string[];
  crewTags: string[];
}

export const STRIP_COLORS: Record<
  StripColorKey,
  { bg: string; border: string; text: string; label: string }
> = {
  INT_DAY: { bg: "#F2EFE9", border: "#D6D0C2", text: "#111317", label: "INT · DAY" },
  EXT_DAY: { bg: "#FEF08A", border: "#EAB308", text: "#1C1917", label: "EXT · DAY" },
  INT_NIGHT: { bg: "#BFDBFE", border: "#3B82F6", text: "#0F172A", label: "INT · NIGHT" },
  EXT_NIGHT: { bg: "#BBF7D0", border: "#22C55E", text: "#052E16", label: "EXT · NIGHT" },
};

function parseSlugMeta(slug: string): {
  intExt: "INT" | "EXT";
  location: string;
  timeOfDay: "DAY" | "NIGHT";
} {
  const upper = slug.toUpperCase();
  const intExt: "INT" | "EXT" = upper.startsWith("EXT") ? "EXT" : "INT";
  const timeOfDay: "DAY" | "NIGHT" = /\b(NIGHT|DUSK|EVENING|IRAVU)\b/.test(upper)
    ? "NIGHT"
    : "DAY";
  const location =
    upper
      .replace(/^(SC\s*\d+[A-Z]?\.?\s*)?/, "")
      .replace(/^(INT\.|EXT\.|I\/E\.)\s*/, "")
      .replace(/\s*[-–]\s*(DAY|NIGHT|MORNING|EVENING|DUSK|DAWN|CONTINUOUS).*$/, "")
      .trim() || "UNSPECIFIED LOCATION";
  return { intExt, location, timeOfDay };
}

/**
 * Groups scenes into optimal Shoot Days by sorting by Location + Day/Night
 * and capping each day at ~480 mins (8 hrs) of estimated shoot time.
 */
export function buildAutoStripboard(
  blocks: ScriptBlockItem[],
  annotations: SlateAnnotation[],
  maxMinsPerDay = 480
): StripboardScene[] {
  const groupedByScene = new Map<string, ScriptBlockItem[]>();
  let currNo = "1";

  for (const b of blocks) {
    if (b.kind === "slugline") currNo = b.sceneNumber || String(groupedByScene.size + 1);
    const list = groupedByScene.get(currNo) ?? [];
    list.push(b);
    groupedByScene.set(currNo, list);
  }

  const rawStrips: Omit<StripboardScene, "shootDay">[] = [];

  for (const [sceneNumber, sceneBlocks] of groupedByScene.entries()) {
    const slug =
      sceneBlocks.find((b) => b.kind === "slugline")?.text ||
      `INT. SCENE ${sceneNumber} - DAY`;
    const { intExt, location, timeOfDay } = parseSlugMeta(slug);
    const colorKey: StripColorKey = `${intExt}_${timeOfDay}`;
    const eighths = calculateSceneEighths(sceneBlocks);
    const blockIds = new Set(sceneBlocks.map((b) => b.id));

    const cast = Array.from(
      new Set(sceneBlocks.filter((b) => b.kind === "character").map((b) => b.text))
    );
    const crewTags = Array.from(
      new Set(
        annotations
          .filter((a) => blockIds.has(a.blockId))
          .map((a) => `${a.category}: ${a.word}`)
      )
    );

    rawStrips.push({
      id: `strip-${sceneNumber}`,
      sceneNumber,
      slugline: slug,
      location,
      intExt,
      timeOfDay,
      colorKey,
      eighthsFormatted: eighths.formatted,
      estimatedShootMins: eighths.estimatedShootMins,
      cast,
      crewTags,
    });
  }

  rawStrips.sort(
    (a, b) => a.location.localeCompare(b.location) || a.timeOfDay.localeCompare(b.timeOfDay)
  );

  let currentDay = 1;
  let dayMins = 0;

  return rawStrips.map((strip) => {
    if (dayMins > 0 && dayMins + strip.estimatedShootMins > maxMinsPerDay) {
      currentDay += 1;
      dayMins = 0;
    }
    dayMins += strip.estimatedShootMins;
    return { ...strip, shootDay: currentDay };
  });
}

export function buildCallSheetHtml(params: {
  projectTitle: string;
  shootDay: number;
  callTime: string;
  director: string;
  strips: StripboardScene[];
}): string {
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const dayStrips = params.strips.filter((s) => s.shootDay === params.shootDay);
  const allCast = Array.from(new Set(dayStrips.flatMap((s) => s.cast)));
  const allGear = Array.from(new Set(dayStrips.flatMap((s) => s.crewTags)));
  const totalMins = dayStrips.reduce((acc, s) => acc + s.estimatedShootMins, 0);

  const rows = dayStrips
    .map(
      (s) => `
      <tr>
        <td><strong>SC ${esc(s.sceneNumber)}</strong></td>
        <td>${esc(s.slugline)}</td>
        <td>${esc(s.eighthsFormatted)}</td>
        <td>${esc(s.cast.join(", ") || "—")}</td>
        <td>${esc(s.crewTags.join(", ") || "—")}</td>
      </tr>`
    )
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${esc(params.projectTitle)} — Day ${params.shootDay} Call Sheet</title>
<style>
  body{margin:0;padding:20px;background:#06080B;color:#F2EFE9;font-family:-apple-system,sans-serif}
  .sheet{max-width:860px;margin:0 auto;background:#0C0F14;border:1px solid #1E2530;border-radius:10px;padding:24px}
  .top{display:flex;justify-content:space-between;border-bottom:1px solid #1E2530;padding-bottom:14px;margin-bottom:18px}
  h1{margin:0;font-size:20px;color:#E5A93B}
  .meta{font-size:12px;color:#8E98A8;margin-top:4px}
  table{width:100%;border-collapse:collapse;font-size:12px;margin-top:14px}
  th,td{border:1px solid #1E2530;padding:8px 10px;text-align:left}
  th{background:#121720;color:#E5A93B;text-transform:uppercase;font-size:10px;letter-spacing:.1em}
  .box{background:#080B0F;border:1px solid #1E2530;border-radius:8px;padding:12px;margin-top:14px;font-size:12px}
  @media print{body{background:#fff;color:#000}.sheet{border:none;background:#fff}th{background:#eee;color:#000}td,th{border-color:#ccc}}
</style></head><body>
  <div class="sheet">
    <div class="top">
      <div><h1>${esc(params.projectTitle)} · CALL SHEET (DAY ${params.shootDay})</h1><div class="meta">Director: ${esc(params.director)} · Est. Shoot: ${Math.round((totalMins / 60) * 10) / 10} hrs</div></div>
      <div style="text-align:right"><div style="font-size:11px;color:#38B2AC">CREW CALL</div><strong style="font-size:18px">${esc(params.callTime)}</strong></div>
    </div>
    <table>
      <thead><tr><th>Scene</th><th>Slugline</th><th>Length</th><th>Cast</th><th>Props / Crew Notes</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <div class="box"><strong>CAST CALLED:</strong> ${esc(allCast.join(" · ") || "None")}</div>
    <div class="box"><strong>PROPS / WARDROBE / SFX REQUIRED:</strong> ${esc(allGear.join(" · ") || "None")}</div>
  </div>
</body></html>`;
}
