import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, ClipboardList, Eraser, LayoutGrid, PenTool, Plus, Save } from "lucide-react";
import { api } from "../lib/api";
import type { FacingPageData, ShotCard } from "../lib/types";
import { SketchPad } from "./SketchPad";

interface ContinuityRow {
  slate: string;
  take: string;
  lens: string;
  notes: string;
}

interface Props {
  versionId: number;
  sceneId: number;
  sceneNumber: string;
  sceneHeading: string;
  shots: ShotCard[];
  disabled: boolean;
  onSaveSketchAsShot: (dataUrl: string) => Promise<void>;
  onAddQuickShot: () => Promise<void>;
  onOpenShotInOpticsLab: (shot: ShotCard) => void;
}

export function FacingPageStudio({
  versionId,
  sceneId,
  sceneNumber,
  sceneHeading,
  shots,
  disabled,
  onSaveSketchAsShot,
  onAddQuickShot,
  onOpenShotInOpticsLab,
}: Props) {
  const { t } = useTranslation();
  const [template, setTemplate] = useState<FacingPageData["template_type"]>("storyboard");
  const [notesText, setNotesText] = useState("");
  const [continuityRows, setContinuityRows] = useState<ContinuityRow[]>([
    { slate: `${sceneNumber}A`, take: "1", lens: "35mm", notes: "Circle take" },
  ]);
  const [overheadStrokes, setOverheadStrokes] = useState<Array<{ x: number; y: number }[]>>([]);
  const [drawingOverhead, setDrawingOverhead] = useState(false);
  const [savedBanner, setSavedBanner] = useState("");
  const overheadRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    api
      .getFacingPage(versionId, sceneId)
      .then((data) => {
        setTemplate(data.template_type || "storyboard");
        setNotesText(data.notes_text || "");
        try {
          const parsedCont = JSON.parse(data.continuity_json || "[]");
          if (Array.isArray(parsedCont) && parsedCont.length > 0) setContinuityRows(parsedCont);
        } catch {
          // keep default
        }
        try {
          const parsedDraw = JSON.parse(data.drawing_json || "[]");
          if (Array.isArray(parsedDraw)) setOverheadStrokes(parsedDraw);
        } catch {
          setOverheadStrokes([]);
        }
      })
      .catch(() => {});
  }, [versionId, sceneId]);

  useEffect(() => {
    const canvas = overheadRef.current;
    if (!canvas || template !== "overhead") return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#0b111e";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Overhead grid
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 1;
    for (let x = 0; x < canvas.width; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y < canvas.height; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(canvas.width, y);
      ctx.stroke();
    }

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    for (const stroke of overheadStrokes) {
      if (stroke.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke[0].x, stroke[0].y);
      for (let i = 1; i < stroke.length; i++) ctx.lineTo(stroke[i].x, stroke[i].y);
      ctx.stroke();
    }
  }, [overheadStrokes, template]);

  async function saveFacingPage() {
    if (disabled) return;
    await api.saveFacingPage(versionId, sceneId, {
      template_type: template,
      notes_text: notesText,
      drawing_json: JSON.stringify(overheadStrokes),
      continuity_json: JSON.stringify(continuityRows),
    });
    setSavedBanner("Facing page saved");
    setTimeout(() => setSavedBanner(""), 2200);
  }

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
        <div>
          <span className="text-[var(--text-xs)] font-semibold uppercase tracking-wider text-[var(--accent-sky)]">
            {t("scriptation.facingPageTitle")}
          </span>
          <p className="text-[var(--text-xs)] text-[var(--text-muted)] truncate">{sceneHeading}</p>
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ["storyboard", t("scriptation.tplStoryboard"), LayoutGrid],
              ["overhead", t("scriptation.tplOverhead"), PenTool],
              ["continuity", t("scriptation.tplContinuity"), ClipboardList],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTemplate(id)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[var(--text-xs)] font-medium ${
                template === id ? "pc-btn-primary" : "border border-[var(--border-strong)]"
              }`}
            >
              <Icon className="h-3 w-3" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {template === "storyboard" && (
        <div className="space-y-3">
          <SketchPad disabled={disabled} onSaveSketch={onSaveSketchAsShot} />
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-xs)] font-semibold text-[var(--text-muted)]">
              Shot Cards ({shots.length})
            </span>
            <button
              type="button"
              disabled={disabled}
              onClick={onAddQuickShot}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-1 text-[var(--text-xs)] disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              {t("scriptation.addShot")}
            </button>
          </div>
          <div className="space-y-2">
            {shots.map((sh) => (
              <div
                key={sh.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-[var(--text-xs)]"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--accent-amber)]">
                    Shot {sh.shot_number} · {sh.shot_size}
                  </span>
                  <span className="text-[var(--text-muted)]">
                    {sh.focal_length_mm}mm · f/{sh.aperture_f}
                  </span>
                </div>
                {sh.sketch_data_url && (
                  <img
                    src={sh.sketch_data_url}
                    alt={`Storyboard ${sh.shot_number}`}
                    className="mt-1.5 h-24 w-full rounded border border-[var(--border-subtle)] object-cover"
                  />
                )}
                <p className="mt-1 text-[var(--text-secondary)]">{sh.description}</p>
                <button
                  type="button"
                  onClick={() => onOpenShotInOpticsLab(sh)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[var(--accent-sky)] hover:underline"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Open in DoF & 3D Lab
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {template === "overhead" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[var(--text-xs)]">
            <span className="text-[var(--text-muted)]">{t("scriptation.overheadHint")}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setOverheadStrokes([])}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-0.5"
            >
              <Eraser className="h-3 w-3" />
              {t("scriptation.sketchClear")}
            </button>
          </div>
          <canvas
            ref={overheadRef}
            width={360}
            height={220}
            onPointerDown={(e) => {
              if (disabled) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pt = {
                x: ((e.clientX - rect.left) / rect.width) * 360,
                y: ((e.clientY - rect.top) / rect.height) * 220,
              };
              setDrawingOverhead(true);
              setOverheadStrokes((prev) => [...prev, [pt]]);
            }}
            onPointerMove={(e) => {
              if (!drawingOverhead || disabled) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const pt = {
                x: ((e.clientX - rect.left) / rect.width) * 360,
                y: ((e.clientY - rect.top) / rect.height) * 220,
              };
              setOverheadStrokes((prev) => {
                const next = [...prev];
                next[next.length - 1] = [...next[next.length - 1], pt];
                return next;
              });
            }}
            onPointerUp={() => setDrawingOverhead(false)}
            onPointerLeave={() => setDrawingOverhead(false)}
            className="w-full cursor-crosshair touch-none rounded-lg border border-[var(--border-strong)]"
          />
        </div>
      )}

      {template === "continuity" && (
        <div className="space-y-2 text-[var(--text-xs)]">
          {continuityRows.map((r, idx) => (
            <div key={idx} className="grid grid-cols-4 gap-1.5">
              <input
                value={r.slate}
                disabled={disabled}
                placeholder="Slate"
                onChange={(e) =>
                  setContinuityRows((prev) => prev.map((x, i) => (i === idx ? { ...x, slate: e.target.value } : x)))
                }
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1"
              />
              <input
                value={r.take}
                disabled={disabled}
                placeholder="Take"
                onChange={(e) =>
                  setContinuityRows((prev) => prev.map((x, i) => (i === idx ? { ...x, take: e.target.value } : x)))
                }
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1"
              />
              <input
                value={r.lens}
                disabled={disabled}
                placeholder="Lens"
                onChange={(e) =>
                  setContinuityRows((prev) => prev.map((x, i) => (i === idx ? { ...x, lens: e.target.value } : x)))
                }
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1"
              />
              <input
                value={r.notes}
                disabled={disabled}
                placeholder="Continuity"
                onChange={(e) =>
                  setContinuityRows((prev) => prev.map((x, i) => (i === idx ? { ...x, notes: e.target.value } : x)))
                }
                className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-1"
              />
            </div>
          ))}
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              setContinuityRows((prev) => [
                ...prev,
                { slate: `${sceneNumber}${String.fromCharCode(65 + prev.length)}`, take: "1", lens: "50mm", notes: "" },
              ])
            }
            className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-1"
          >
            <Plus className="h-3 w-3" />
            Add Slate Row
          </button>
        </div>
      )}

      {/* Persistent Facing Page Notes & Save */}
      <textarea
        rows={3}
        disabled={disabled}
        value={notesText}
        onChange={(e) => setNotesText(e.target.value)}
        placeholder={t("scriptation.facingNotesPlaceholder")}
        className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2.5 text-[var(--text-xs)]"
      />
      <div className="flex items-center justify-between">
        <span className="text-[var(--text-xs)] text-emerald-300">{savedBanner}</span>
        <button
          type="button"
          disabled={disabled}
          onClick={saveFacingPage}
          className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[var(--text-xs)] disabled:opacity-40"
        >
          <Save className="h-3.5 w-3.5" />
          {t("scriptation.saveFacingPage")}
        </button>
      </div>
    </div>
  );
}
