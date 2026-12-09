import { useState } from "react";
import { BookOpen, Download, ShieldAlert, X } from "lucide-react";
import { api } from "../lib/api";

export interface RevisionPaperOption {
  id: string;
  label: string;
  swatch: string;
  reason: string;
}

export const REVISION_PAPER_OPTIONS: RevisionPaperOption[] = [
  {
    id: "nolan_red",
    label: "Nolan Red (Anti-Leak)",
    swatch: "#EC8080",
    reason: "Christopher Nolan's crimson stock — blocks photocopying & camera leaks on set.",
  },
  {
    id: "white",
    label: "White (First Draft)",
    swatch: "#FFFFFF",
    reason: "Standard WGA Original Shooting / First Draft paper.",
  },
  {
    id: "blue",
    label: "Blue Revision",
    swatch: "#DDEBF7",
    reason: "1st Studio Production Revision — distributed before principal photography.",
  },
  {
    id: "pink",
    label: "Pink Revision",
    swatch: "#FCE4EC",
    reason: "2nd Production Revision — marks active on-set script updates.",
  },
  {
    id: "yellow",
    label: "Yellow Revision",
    swatch: "#FFF9C4",
    reason: "3rd Production Revision — mid-shoot dialogue or blocking changes.",
  },
  {
    id: "green",
    label: "Green Revision",
    swatch: "#DCEDC8",
    reason: "4th Production Revision — second-unit / pick-up adjustments.",
  },
  {
    id: "goldenrod",
    label: "Goldenrod Revision",
    swatch: "#FFE082",
    reason: "5th Production Revision — high-visibility stunt/VFX pages.",
  },
  {
    id: "buff",
    label: "Buff Revision",
    swatch: "#F5E8C7",
    reason: "6th Production Revision.",
  },
  {
    id: "salmon",
    label: "Salmon Revision",
    swatch: "#FFCCBC",
    reason: "7th Production Revision.",
  },
  {
    id: "cherry",
    label: "Cherry Revision",
    swatch: "#F8BBD0",
    reason: "8th Production Revision.",
  },
  {
    id: "tan",
    label: "Tan Revision",
    swatch: "#EFE0C6",
    reason: "9th Production Revision (Final Lock Cycle).",
  },
];

interface Props {
  open: boolean;
  versionId: number;
  defaultWatermark?: string;
  onClose: () => void;
}

export function BoundScriptModal({ open, versionId, defaultWatermark = "", onClose }: Props) {
  const [paperColor, setPaperColor] = useState("nolan_red");
  const [watermark, setWatermark] = useState(defaultWatermark);
  const [includeTitlePage, setIncludeTitlePage] = useState(true);
  const [includeLogline, setIncludeLogline] = useState(true);
  const [includeCharacters, setIncludeCharacters] = useState(true);
  const [includeOneLine, setIncludeOneLine] = useState(true);
  const [includeTreatment, setIncludeTreatment] = useState(true);
  const [includeScreenplay, setIncludeScreenplay] = useState(true);

  if (!open) return null;

  const activePaper = REVISION_PAPER_OPTIONS.find((p) => p.id === paperColor) ?? REVISION_PAPER_OPTIONS[0];
  const downloadHref = api.boundScriptPdfUrl(versionId, {
    paperColor,
    watermark,
    includeTitlePage,
    includeLogline,
    includeCharacters,
    includeOneLine,
    includeTreatment,
    includeScreenplay,
  });

  const sections: Array<{ label: string; checked: boolean; set: (v: boolean) => void }> = [
    { label: "1. Title Page & Director Name", checked: includeTitlePage, set: setIncludeTitlePage },
    { label: "2. Logline & Synopsis", checked: includeLogline, set: setIncludeLogline },
    { label: "3. Character Sketches (WorldBook)", checked: includeCharacters, set: setIncludeCharacters },
    { label: "4. One-Line Order (All Scenes)", checked: includeOneLine, set: setIncludeOneLine },
    { label: "5. Treatment Flow", checked: includeTreatment, set: setIncludeTreatment },
    { label: "6. Full Formatted Screenplay (WGA)", checked: includeScreenplay, set: setIncludeScreenplay },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[var(--accent-gold)]" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                Studio Bound Script Export
              </p>
              <h2 className="text-base font-semibold">6-Part Bound Flow & Colored Revision Paper</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Bound Script Modal"
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Paper Color Selector */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Select Revision Paper Stock
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-[var(--accent-coral)]">
                <ShieldAlert className="h-3.5 w-3.5" /> {activePaper.label}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {REVISION_PAPER_OPTIONS.map((opt) => {
                const selected = opt.id === paperColor;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.reason}
                    onClick={() => setPaperColor(opt.id)}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition ${
                      selected
                        ? "border-[var(--accent-gold)] bg-[var(--bg-pill)] text-[var(--accent-gold)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded border border-black/25"
                      style={{ backgroundColor: opt.swatch }}
                    />
                    <span className="truncate text-[11px] font-medium">{opt.label.split(" ")[0]}</span>
                  </button>
                );
              })}
            </div>
            <p className="mt-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Why this paper:</strong> {activePaper.reason}
            </p>
          </div>

          {/* 6-Part Flow Toggles */}
          <div>
            <span className="mb-2 block font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Bound Script Flow Sections
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {sections.map((sec) => (
                <label
                  key={sec.label}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2"
                >
                  <input
                    type="checkbox"
                    checked={sec.checked}
                    onChange={(e) => sec.set(e.target.checked)}
                    className="accent-[var(--accent-gold)]"
                  />
                  <span className="text-[11px] font-medium">{sec.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Optional Anti-Leak Crew Watermark */}
          <div>
            <label className="mb-1 block font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Anti-Leak Crew / Cast Watermark (Optional)
            </label>
            <input
              value={watermark}
              onChange={(e) => setWatermark(e.target.value)}
              placeholder="e.g. CONFIDENTIAL — CAST COPY 04 / DOP UNIT"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-4 py-2 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <a
              href={downloadHref}
              onClick={onClose}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              Download Bound Script PDF
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
