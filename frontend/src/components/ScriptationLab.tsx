import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Bookmark,
  ChevronDown,
  Eye,
  FileDiff,
  Layers,
  ListTree,
  Lock,
  FolderOpen,
  Printer,
  MoreHorizontal,
  PenTool,
  Play,
  Ruler,
  Search,
  Sparkles,
  Square,
  Unlock,
  Upload,
  Users,
} from "lucide-react";
import { api } from "../lib/api";
import { REVISION_COLOR_HEX } from "../lib/optics";
import { parseFountainToBlocks } from "../cinema/cinemaStudioEngine";
import {
  buildDirectionTeamPackHtml,
  calculateSceneEighths,
  type CrewCategory,
  type ScriptBlockItem,
} from "../studio/slateMarksEngine";
import type {
  AnnotationItem,
  AnnotationLayer,
  BreakdownElement,
  CharacterItem,
  SceneItem,
  ScreenplayVersion,
  ShotCard,
} from "../lib/types";

const FOLIO_TAG_PALETTE: Array<{ category: string; color: string }> = [
  { category: "Props", color: "#eab308" },
  { category: "Wardrobe", color: "#f472b6" },
  { category: "VFX / Rain / Weather", color: "#38bdf8" },
  { category: "Vehicles", color: "#f59e0b" },
  { category: "Sound / Music", color: "#34d399" },
  { category: "Stunts / Action", color: "#ef4444" },
  { category: "Cast", color: "#a855f7" },
];
import { FacingPageStudio } from "./FacingPageStudio";
import { SlateMarksProWorkspace } from "./SlateMarksProWorkspace";
import { AnnotationDock } from "./scriptation/AnnotationDock";
import { PageManagerModal, ScriptationSettingsModal } from "./scriptation/ScriptationModals";
import { usePetReaction } from "./DrScreenplayPetDock";
import { RadialDial } from "./scriptation/RadialDial";
import { ScriptPaperCanvas } from "./scriptation/ScriptPaperCanvas";
import { ScriptationSidebars, type SidebarKind } from "./scriptation/ScriptationSidebars";
import type {
  PageAnnotationObject,
  PageViewMode,
  PaperAppearance,
  ScriptationTool,
  StampKind,
  ThumbnailMode,
  ToolbarDock,
} from "./scriptation/types";

interface Props {
  projectId: number;
  projectTitle: string;
  versions: ScreenplayVersion[];
  version: ScreenplayVersion;
  scenes: SceneItem[];
  characters: CharacterItem[];
  layers: AnnotationLayer[];
  annotations: AnnotationItem[];
  shots: ShotCard[];
  selectedSceneId: number | null;
  onSelectScene: (sceneId: number) => void;
  onSwitchVersion: (versionId: number) => Promise<void>;
  onBackToHub: () => void;
  onRefresh: () => Promise<void>;
  onOpenShotInOpticsLab: (shot: ShotCard) => void;
  onNavigateAppTab: (tab: "versions" | "optics3d" | "shotlist") => void;
  onToggleLanguage: () => void;
  onToggleOnSetLock: () => void;
  onSetLock: boolean;
  folioSwitchSlot?: React.ReactNode;
  onOpenVaultBind?: () => void;
}

export function ScriptationLab({
  projectId,
  projectTitle,
  versions,
  version,
  scenes,
  characters,
  layers,
  annotations,
  shots,
  selectedSceneId,
  onSelectScene,
  onSwitchVersion,
  onBackToHub,
  onRefresh,
  onOpenShotInOpticsLab,
  onNavigateAppTab,
  onToggleLanguage,
  onToggleOnSetLock,
  onSetLock,
  folioSwitchSlot,
  onOpenVaultBind,
}: Props) {
  const { t, i18n } = useTranslation();
  const { triggerReaction } = usePetReaction();

  // Authentic Scriptation UI state
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showAnnotateDock, setShowAnnotateDock] = useState(false);
  const [toolboxOpen, setToolboxOpen] = useState(false);
  const [openSidebar, setOpenSidebar] = useState<SidebarKind>(null);

  useEffect(() => {
    const onToggleDrafts = () => setOpenSidebar((s) => (s === "fileBrowser" ? null : "fileBrowser"));
    const onTogglePages = () => setPageManagerOpen((v) => !v);
    const onTogglePro = () => setSlateMarksOpen((v) => !v);
    window.addEventListener("dr-screenplay-toggle-drafts", onToggleDrafts);
    window.addEventListener("dr-screenplay-toggle-pages", onTogglePages);
    window.addEventListener("dr-screenplay-toggle-pro", onTogglePro);
    return () => {
      window.removeEventListener("dr-screenplay-toggle-drafts", onToggleDrafts);
      window.removeEventListener("dr-screenplay-toggle-pages", onTogglePages);
      window.removeEventListener("dr-screenplay-toggle-pro", onTogglePro);
    };
  }, []);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pageManagerOpen, setPageManagerOpen] = useState(false);

  const [appearance, setAppearance] = useState<PaperAppearance>("day");
  const [pageMode, setPageMode] = useState<PageViewMode>("single");
  const [thumbnailMode, setThumbnailMode] = useState<ThumbnailMode>("floating");
  const [dock, setDock] = useState<ToolbarDock>("top");

  // Annotation Dock state
  const [activeTool, setActiveTool] = useState<ScriptationTool>("select");
  const [activeColor, setActiveColor] = useState("#fbbf24");
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [opacity, setOpacity] = useState(1);
  const [activeStamp, setActiveStamp] = useState<StampKind>("CIRCLED");
  const [selectedLayerId, setSelectedLayerId] = useState<number>(layers[0]?.id ?? 0);
  const [draftObjects, setDraftObjects] = useState<PageAnnotationObject[]>([]);
  const [redoObjects, setRedoObjects] = useState<PageAnnotationObject[]>([]);

  // Bookmarks, Search, Actor Sides Playback
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<number>>(new Set());
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [pdfMode, setPdfMode] = useState(Boolean(version.pdf_path));
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfTotalPages, setPdfTotalPages] = useState(1);
  const [voiceRate, setVoiceRate] = useState<0.85 | 1.0 | 1.25>(1.0);
  const [facingDrawerOpen, setFacingDrawerOpen] = useState(true);

  const [folioTags, setFolioTags] = useState<BreakdownElement[]>([]);
  const [hideSceneBar, setHideSceneBar] = useState(false);
  const [selectedScriptPhrase, setSelectedScriptPhrase] = useState("");
  const [hideCrewTip, setHideCrewTip] = useState(() => {
    try {
      return window.localStorage.getItem("dr_screenplay_hide_crew_tip") === "1";
    } catch {
      return false;
    }
  });
  const [tagStatus, setTagStatus] = useState("");

  useEffect(() => {
    setPdfMode(Boolean(version.pdf_path));
    setPdfPage(1);
    api.listBreakdown(version.id).then(setFolioTags).catch(() => {});
  }, [version.id, version.pdf_path]);
  const [actorBarOpen, setActorBarOpen] = useState(false);
  const [highlightChar, setHighlightChar] = useState("");
  const [rehearsing, setRehearsing] = useState(false);
  const [rehearsalLineIdx, setRehearsalLineIdx] = useState<number | null>(null);

  // Transfer / Collate / Draft Assist modals
  const [modalMode, setModalMode] = useState<"upload" | "collate" | "assist" | null>(null);
  const [draftInput, setDraftInput] = useState("");
  const [draftLabel, setDraftLabel] = useState("");
  const [uploadFileObj, setUploadFileObj] = useState<File | null>(null);
  const [assistProse, setAssistProse] = useState("");
  const [assistResult, setAssistResult] = useState("");
  const [assistEngine, setAssistEngine] = useState("");
  const [transferLayers, setTransferLayers] = useState<number[]>(layers.map((l) => l.id));
  const [transferReport, setTransferReport] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [spotlightMode, setSpotlightMode] = useState(false);
  const [slateMarksOpen, setSlateMarksOpen] = useState(false);
  const [directorBrief, setDirectorBrief] = useState<{
    focal_length_mm: number;
    aperture_f: number;
    lighting_preset: string;
    kelvin: number;
    rationale: string;
  } | null>(null);
  const [briefBusy, setBriefBusy] = useState(false);

  const isReadOnly = onSetLock || !version.is_current;
  const activeScene = scenes.find((s) => s.id === selectedSceneId) ?? scenes[0] ?? null;

  const scenePulse = useMemo(() => {
    if (!activeScene) return { runtimeSec: 0, tensionLabel: "Calm", tensionPct: 25 };
    const lines = activeScene.body_text.split("\n").filter((l) => l.trim());
    const runtimeSec = Math.max(15, Math.round((lines.length / 38) * 60));
    const urgentHits = (activeScene.body_text.match(/[!?\u2014]|storm|clock|door|run|gun|ferry|last|hurry/gi) || []).length;
    const tensionPct = Math.min(96, 28 + urgentHits * 14 + (activeScene.time_of_day.toUpperCase().includes("NIGHT") ? 12 : 0));
    const tensionLabel = tensionPct >= 80 ? "Peak Climax" : tensionPct >= 58 ? "Charged" : tensionPct >= 40 ? "Rising" : "Measured";
    return { runtimeSec, tensionLabel, tensionPct };
  }, [activeScene]);

  useEffect(() => {
    setDirectorBrief(null);
  }, [activeScene?.id]);
  const sceneLocked = Boolean(activeScene?.is_locked);
  const effectiveLayerId = selectedLayerId || layers[0]?.id || 0;
  const activeLayer = layers.find((l) => l.id === effectiveLayerId) ?? layers[0] ?? null;

  const visibleLayerIds = useMemo(
    () => new Set(layers.filter((l) => l.is_visible).map((l) => l.id)),
    [layers],
  );

  const activeSceneAnnotations = useMemo(
    () =>
      annotations.filter(
        (a) =>
          a.status !== "deleted_archive" &&
          a.scene_id === activeScene?.id &&
          visibleLayerIds.has(a.layer_id),
      ),
    [annotations, activeScene?.id, visibleLayerIds],
  );

  const savedDrawings = useMemo(() => {
    return activeSceneAnnotations
      .filter((a) => a.kind === "pen" && a.pen_strokes_json)
      .map((a) => {
        try {
          const parsed = JSON.parse(a.pen_strokes_json) as PageAnnotationObject[];
          return {
            annotationId: a.id,
            layerId: a.layer_id,
            objects: Array.isArray(parsed)
              ? parsed.map((o, i) => ({
                  ...o,
                  id: o.id || `saved-${a.id}-${i}`,
                  opacity: o.opacity ?? 1,
                  width: o.width ?? 3,
                }))
              : [],
          };
        } catch {
          return { annotationId: a.id, layerId: a.layer_id, objects: [] };
        }
      });
  }, [activeSceneAnnotations]);

  const activeSceneShots = useMemo(
    () => shots.filter((sh) => sh.scene_id === activeScene?.id),
    [shots, activeScene?.id],
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return scenes.filter(
      (s) => s.heading.toLowerCase().includes(q) || s.body_text.toLowerCase().includes(q),
    );
  }, [scenes, searchQuery]);

  const revHex = REVISION_COLOR_HEX[version.revision_color] ?? "#f8fafc";

  async function savePageMarkup() {
    if (!activeScene || isReadOnly || !effectiveLayerId || draftObjects.length === 0) return;
    await fetch("/api/annotations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        version_id: version.id,
        scene_id: activeScene.id,
        layer_id: effectiveLayerId,
        kind: "pen",
        anchor_text: "",
        note_text: `${draftObjects.length} Scriptation markups`,
        color_hex: activeColor,
        pen_strokes_json: JSON.stringify(draftObjects),
      }),
    });
    setDraftObjects([]);
    setRedoObjects([]);
    await onRefresh();
  }

  function removeDraftNear(x: number, y: number) {
    setDraftObjects((prev) =>
      prev.filter((obj) => !obj.points.some((p) => Math.hypot(p.x - x, p.y - y) < 28)),
    );
  }

  function toggleBookmark() {
    if (!activeScene) return;
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (next.has(activeScene.id)) next.delete(activeScene.id);
      else next.add(activeScene.id);
      return next;
    });
  }

  function startOrStopRehearsal() {
    if (rehearsing) {
      window.speechSynthesis?.cancel();
      setRehearsing(false);
      setRehearsalLineIdx(null);
      return;
    }
    if (!activeScene) return;
    const lines = activeScene.body_text.split("\n");
    setRehearsing(true);
    let idx = 0;
    let currentSpeaker = "";

    const step = () => {
      while (idx < lines.length && !lines[idx].trim()) idx++;
      if (idx >= lines.length) {
        setRehearsing(false);
        setRehearsalLineIdx(null);
        return;
      }
      const line = lines[idx].trim();
      setRehearsalLineIdx(idx);
      const isCue = /^[A-Z][A-Z0-9\s.'()-]{1,28}$/.test(line);
      if (isCue) {
        currentSpeaker = line;
        idx++;
        setTimeout(step, 350);
        return;
      }
      const isMyTurn = Boolean(highlightChar && currentSpeaker.includes(highlightChar.toUpperCase()));
      if (isMyTurn || !("speechSynthesis" in window)) {
        idx++;
        setTimeout(step, isMyTurn ? 2600 : 1200);
        return;
      }
      const utter = new SpeechSynthesisUtterance(line);
      // Multi-voice pitch differentiation per character cue
      if (currentSpeaker) {
        const hash = currentSpeaker.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
        utter.pitch = 0.85 + ((hash % 7) * 0.08);
        utter.rate = voiceRate;
      } else {
        utter.pitch = 0.98;
        utter.rate = Math.max(0.75, voiceRate - 0.04);
      }
      utter.onend = () => {
        idx++;
        step();
      };
      utter.onerror = () => {
        idx++;
        step();
      };
      window.speechSynthesis.speak(utter);
    };
    step();
  }

  async function handleUploadVersion(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      const res = uploadFileObj
        ? await api.uploadFile(projectId, uploadFileObj, draftLabel || uploadFileObj.name)
        : await api.uploadVersion(projectId, {
            raw_text: draftInput,
            label: draftLabel || "Revised Draft",
            transfer_layer_ids: transferLayers,
          });
      setTransferReport(res.migration);
      setModalMode(null);
      setDraftInput("");
      setDraftLabel("");
      setUploadFileObj(null);
      await onSwitchVersion(res.version.id);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCollate(e: React.FormEvent) {
    e.preventDefault();
    if (!draftInput.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const res = await api.collatePages(projectId, {
        revised_packet_text: draftInput,
        label: draftLabel || "Collated Revision",
      });
      setTransferReport(res.migration);
      setModalMode(null);
      setDraftInput("");
      setDraftLabel("");
      await onSwitchVersion(res.version.id);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerateAssist() {
    if (!assistProse.trim()) return;
    setBusy(true);
    setErr("");
    try {
      const res = await api.draftAssist(assistProse, "Assisted Draft");
      setAssistResult(res.draft_text);
      setAssistEngine(res.engine);
    } catch (error) {
      setErr((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptAssist() {
    if (!assistResult.trim()) return;
    setBusy(true);
    try {
      const res = await api.uploadVersion(projectId, {
        raw_text: assistResult,
        label: "Story-to-Screenplay Draft",
      });
      setTransferReport(res.migration);
      setModalMode(null);
      setAssistProse("");
      setAssistResult("");
      await onSwitchVersion(res.version.id);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddShotQuick() {
    if (!activeScene || isReadOnly || sceneLocked) return;
    const nextNum = `${activeScene.scene_number}${String.fromCharCode(65 + activeSceneShots.length)}`;
    await api.createShot({
      version_id: version.id,
      scene_id: activeScene.id,
      shot_number: nextNum,
      shot_size: "MS",
      focal_length_mm: 35,
      aperture_f: 2.8,
      description: `Coverage for ${activeScene.heading}`,
    });
    await onRefresh();
  }

  async function handleSaveSketch(dataUrl: string) {
    if (!activeScene || isReadOnly || sceneLocked) return;
    const nextNum = `${activeScene.scene_number}${String.fromCharCode(65 + activeSceneShots.length)}`;
    await api.createShot({
      version_id: version.id,
      scene_id: activeScene.id,
      shot_number: nextNum,
      shot_size: "CU",
      focal_length_mm: 50,
      aperture_f: 2.0,
      description: `Storyboard sketch (${activeScene.scene_number})`,
      sketch_data_url: dataUrl,
    });
    await onRefresh();
  }

  return (
    <div className="relative min-h-[calc(100vh-56px)] pb-24">
      {/* SCRIPTATION 3-ZONE TOP TOOLBAR */}
      {chromeVisible && (
        <div className="sticky top-0 z-30 border-b border-[#2C2C2E] bg-[#161618]/95 px-4 py-1.5 backdrop-blur">
          <div className="mx-auto grid min-h-[38px] max-w-7xl grid-cols-1 items-center gap-2 lg:grid-cols-[1fr_auto_1fr]">
            {/* Zone 1 (Left): Overview/Markup Switch + Revision Pill (Title & Drafts now live cleanly in Row 1) */}
            <div className="flex min-w-0 items-center justify-self-start gap-2">
              {folioSwitchSlot}
              <div className="hidden items-center gap-1.5 lg:flex">
                <span className="h-2 w-2 shrink-0 rounded-full border border-black/30" style={{ backgroundColor: revHex }} />
                <span className="rounded bg-[#161618] border border-[#2C2C2E] px-1.5 py-0.5 text-[10.5px] text-[#A1A1AA]">
                  v{version.version_number} {version.revision_color}
                </span>
                {version.pdf_path && (
                  <div className="ml-1 inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPdfMode((p) => !p)}
                      className="font-semibold text-[var(--accent-sky)]"
                    >
                      {pdfMode ? "PDF View" : "Script View"}
                    </button>
                    {pdfMode && (
                      <>
                        <button type="button" onClick={() => setPdfPage((p) => Math.max(1, p - 1))} className="px-1">‹</button>
                        <span>{pdfPage}/{pdfTotalPages}</span>
                        <button type="button" onClick={() => setPdfPage((p) => Math.min(pdfTotalPages, p + 1))} className="px-1">›</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Zone 2 (Exact Center — 8 Icons Equal & Parallel to Row 1 Tabs!) */}
            <div className="relative flex max-w-full items-center justify-self-center gap-1 overflow-x-auto rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] px-1.5 py-1">
              <button
                type="button"
                title={t("scriptation.fileBrowser")}
                aria-label={t("scriptation.fileBrowser")}
                onClick={() => setOpenSidebar((s) => (s === "fileBrowser" ? null : "fileBrowser"))}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  openSidebar === "fileBrowser" ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <FolderOpen className="h-4 w-4" />
              </button>
              <button
                type="button"
                title={t("scriptation.tbAnnotate")}
                aria-label={t("scriptation.tbAnnotate")}
                onClick={() => {
                  setShowAnnotateDock((v) => !v);
                  if (showAnnotateDock) setActiveTool("select");
                  else setActiveTool("pen");
                }}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  showAnnotateDock ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <PenTool className="h-4 w-4" />
                <span className="hidden xl:inline">{t("scriptation.tbAnnotate")}</span>
              </button>

              <button
                type="button"
                title={t("scriptation.layers")}
                aria-label={t("scriptation.layers")}
                onClick={() => setOpenSidebar((s) => (s === "layers" ? null : "layers"))}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  openSidebar === "layers" ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Layers className="h-4 w-4" />
                <span className="hidden xl:inline">{t("scriptation.layers")}</span>
              </button>

              <button
                type="button"
                title={t("scriptation.liningToolkit")}
                aria-label={t("scriptation.liningToolkit")}
                onClick={() => setOpenSidebar((s) => (s === "lining" ? null : "lining"))}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  openSidebar === "lining" ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Ruler className="h-4 w-4" />
                <span className="hidden xl:inline">{t("scriptation.tbLining")}</span>
              </button>

              <button
                type="button"
                disabled={onSetLock}
                title={t("scriptation.tbTransfer")}
                aria-label={t("scriptation.tbTransfer")}
                onClick={() => {
                  setTransferLayers(layers.map((l) => l.id));
                  setModalMode("upload");
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--bg-elevated)] disabled:opacity-40"
              >
                <Upload className="h-4 w-4" />
                <span className="hidden xl:inline">{t("scriptation.tbTransfer")}</span>
              </button>

              <button
                type="button"
                title={t("scriptation.actorSides")}
                aria-label={t("scriptation.actorSides")}
                onClick={() => setActorBarOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  actorBarOpen ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Users className="h-4 w-4" />
                <span className="hidden xl:inline">{t("scriptation.actorSides")}</span>
              </button>

              <button
                type="button"
                title="Cinema Spotlight Focus"
                aria-label="Cinema Spotlight Focus"
                onClick={() => setSpotlightMode((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
                  spotlightMode ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"
                }`}
              >
                <Eye className="h-4 w-4" />
                <span className="hidden xl:inline">Spotlight</span>
              </button>

              <button
                type="button"
                aria-label="More Folio Tools"
                onClick={() => setToolboxOpen((v) => !v)}
                className="rounded-lg p-1.5 hover:bg-[var(--bg-elevated)]"
              >
                <ChevronDown className="h-4 w-4" />
              </button>

              {toolboxOpen && (
                <div className="absolute right-0 top-12 z-50 w-60 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-xs shadow-2xl">
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() => {
                      setToolboxOpen(false);
                      setModalMode("collate");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                  >
                    <FileDiff className="h-4 w-4 text-[var(--accent-sky)]" />
                    {t("scriptation.collatePages")}
                  </button>
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() => {
                      setToolboxOpen(false);
                      setModalMode("assist");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-elevated)] disabled:opacity-40"
                  >
                    <Sparkles className="h-4 w-4 text-[var(--accent-amber)]" />
                    {t("scriptation.draftAssist")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setToolboxOpen(false);
                      onNavigateAppTab("versions");
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left hover:bg-[var(--bg-elevated)]"
                  >
                    <FileDiff className="h-4 w-4" />
                    {t("versions.compareTitle")}
                  </button>
                </div>
              )}
            </div>

            {/* Zone 3 (Exact Right Corner — Matched Pill Symmetry) */}
            <div className="flex items-center justify-self-end gap-1.5">
              <div className="flex items-center gap-0.5 rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] px-1 py-0.5">
                <button
                  type="button"
                  title="Search Script"
                aria-label="Search Script"
                onClick={() => setSearchOpen((v) => !v)}
                className={`rounded-lg p-2 ${searchOpen ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"}`}
              >
                <Search className="h-4 w-4" />
              </button>
              <button
                type="button"
                title="Bookmark Page"
                aria-label="Bookmark Page"
                onClick={toggleBookmark}
                className="rounded-lg p-2 hover:bg-[var(--bg-elevated)]"
              >
                <Bookmark
                  className={`h-4 w-4 ${activeScene && bookmarkedIds.has(activeScene.id) ? "fill-red-500 text-red-500" : ""}`}
                />
              </button>
              <button
                type="button"
                title={t("scriptation.outlineBookmarks")}
                aria-label={t("scriptation.outlineBookmarks")}
                onClick={() => setOpenSidebar((s) => (s === "outline" ? null : "outline"))}
                className={`rounded-lg p-2 ${openSidebar === "outline" ? "pc-btn-primary" : "hover:bg-[var(--bg-elevated)]"}`}
              >
                <ListTree className="h-4 w-4" />
              </button>
              {activeScene && (
                <button
                  type="button"
                  disabled={isReadOnly}
                  title={sceneLocked ? t("scriptation.unlockScene") : t("scriptation.lockScene")}
                  aria-label={sceneLocked ? t("scriptation.unlockScene") : t("scriptation.lockScene")}
                  onClick={() => {
                    const nextLocked = !sceneLocked;
                    api.toggleSceneLock(activeScene.id, nextLocked).then(() => {
                      triggerReaction(
                        nextLocked ? "celebrate" : "idle",
                        nextLocked
                          ? `Scene ${activeScene.scene_number} locked! Clapper snapped.`
                          : `Scene ${activeScene.scene_number} unlocked for edits.`,
                        2400,
                      );
                      onRefresh();
                    });
                  }}
                  className={`rounded-lg p-2 disabled:opacity-40 ${sceneLocked ? "text-amber-400" : "hover:bg-[var(--bg-elevated)]"}`}
                >
                  {sceneLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
                </button>
              )}
              {onOpenVaultBind && (
                <>
                  <span className="mx-0.5 h-4 w-px bg-[#2C2C2E]" />
                  <button
                    type="button"
                    aria-label="Export Bound Script PDF"
                    title="Export Bound Script PDF"
                    onClick={onOpenVaultBind}
                    className="rounded-lg p-1.5 text-[#FDB833] transition hover:bg-[#FDB833]/10"
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                </>
              )}
              <button
                type="button"
                title={t("scriptation.settingsTitle")}
                aria-label={t("scriptation.settingsTitle")}
                onClick={() => setSettingsOpen(true)}
                className="rounded-lg p-1.5 text-[#A1A1AA] transition hover:bg-[#161618] hover:text-[#F5F5F7]"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              </div>
            </div>
          </div>

          {/* Search Bar Strip */}
          {searchOpen && (
            <div className="mx-auto mt-2 flex max-w-2xl items-center gap-2 text-xs">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search scenes or dialogue..."
                className="flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5"
              />
              {searchMatches.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectScene(m.id)}
                  className="rounded bg-[var(--bg-elevated)] px-2 py-1 hover:text-[var(--accent-amber)]"
                >
                  Sc {m.scene_number}
                </button>
              ))}
            </div>
          )}

          {/* Actor Sides & Table-Read Playback Bar */}
          {actorBarOpen && (
            <div className="mx-auto mt-2 flex max-w-3xl flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[var(--accent-sky)]">{t("scriptation.actorSides")}:</span>
                <select
                  aria-label={t("scriptation.actorSides")}
                  value={highlightChar}
                  onChange={(e) => setHighlightChar(e.target.value)}
                  className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1"
                >
                  <option value="">{t("scriptation.allScenes")}</option>
                  {characters.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Table Read Voice Pacing"
                  value={voiceRate}
                  onChange={(e) => setVoiceRate(Number(e.target.value) as 0.85 | 1.0 | 1.25)}
                  className="rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
                >
                  <option value={0.85}>Dramatic (0.85x)</option>
                  <option value={1.0}>Normal (1.0x)</option>
                  <option value={1.25}>Fast (1.25x)</option>
                </select>
                <button
                  type="button"
                  onClick={startOrStopRehearsal}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 font-semibold ${
                    rehearsing ? "pc-btn-danger" : "pc-btn-primary"
                  }`}
                >
                  {rehearsing ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5" />}
                  {rehearsing ? t("scriptation.stopRehearsal") : t("scriptation.startRehearsal")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transfer Summary Banner */}
      {transferReport && (
        <div className="mx-auto mt-3 flex max-w-4xl items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
          <span>
            <strong>{t("scriptation.transferReport")}:</strong> {transferReport.matched_scenes} matched scenes ·{" "}
            {transferReport.annotations_transferred} notes transferred · {transferReport.annotations_changed} changed-line flags ·{" "}
            {transferReport.annotations_archived} moved to Deleted Archive
          </span>
          <button type="button" onClick={() => setTransferReport(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Creative Scene Mood & Director's Lens Strip (Combined with 1/8th page + Direction Pack!) */}
      {activeScene && pageMode !== "reader" && !hideSceneBar && (
        <div
          className={`mx-auto mt-3 max-w-7xl rounded-xl border px-4 py-2 text-xs transition ${
            spotlightMode
              ? "border-[var(--accent-amber)]/60 bg-amber-950/20 shadow-lg"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-screenplay font-semibold text-[var(--accent-amber)]">
                Sc {activeScene.scene_number} · ~{scenePulse.runtimeSec}s
              </span>
              {(() => {
                const sb: ScriptBlockItem[] = parseFountainToBlocks(`${activeScene.heading}\n${activeScene.body_text || ""}`).map((b, i) => ({
                  id: `sc-top-${activeScene.id}-${i}`,
                  kind: b.type,
                  text: b.text,
                  sceneNumber: String(activeScene.scene_number),
                }));
                const e8 = calculateSceneEighths(sb);
                return (
                  <span className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
                    {e8.formatted} · ~{e8.estimatedShootMins}m
                  </span>
                );
              })()}
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[var(--text-muted)]">Tension:</span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${scenePulse.tensionPct}%`,
                      backgroundColor: scenePulse.tensionPct >= 75 ? "#ef4444" : "#d99b26",
                    }}
                  />
                </div>
                <span className="font-semibold text-[var(--text-primary)]">{scenePulse.tensionLabel}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={briefBusy}
                onClick={async () => {
                  setBriefBusy(true);
                  try {
                    const rec = await api.aiDpAdvisor(projectId, {
                      scene_heading: activeScene.heading,
                      scene_body: activeScene.body_text,
                      mood_prompt: scenePulse.tensionLabel,
                    });
                    setDirectorBrief(rec);
                  } finally {
                    setBriefBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 hover:border-[var(--accent-amber)]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                {briefBusy ? "Analyzing..." : "Director's Lens Brief"}
              </button>
              <button
                type="button"
                disabled={isReadOnly || briefBusy}
                onClick={async () => {
                  setBriefBusy(true);
                  try {
                    await api.aiAutoLine(version.id, activeScene.id);
                    await onRefresh();
                  } finally {
                    setBriefBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 hover:border-[var(--accent-sky)] disabled:opacity-40"
              >
                <Ruler className="h-3.5 w-3.5 text-[var(--accent-sky)]" />
                Auto-Line Scene
              </button>
              {annotations.some((a) => a.scene_id === activeScene.id && a.kind === "lining" && a.status !== "deleted_archive") && (
                <>
                  <button
                    type="button"
                    disabled={isReadOnly || briefBusy}
                    onClick={async () => {
                      const activeLinings = annotations.filter(
                        (a) => a.scene_id === activeScene.id && a.kind === "lining" && a.status !== "deleted_archive",
                      );
                      const last = activeLinings[activeLinings.length - 1];
                      if (!last) return;
                      await api.archiveAnnotation(last.id);
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] hover:border-[var(--accent-amber)] disabled:opacity-40"
                  >
                    Undo Line
                  </button>
                  <button
                    type="button"
                    disabled={isReadOnly || briefBusy}
                    onClick={async () => {
                      const activeLinings = annotations.filter(
                        (a) => a.scene_id === activeScene.id && a.kind === "lining" && a.status !== "deleted_archive",
                      );
                      await Promise.all(activeLinings.map((ln) => api.archiveAnnotation(ln.id)));
                      await onRefresh();
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20 disabled:opacity-40"
                  >
                    Clear Lining
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setHideSceneBar(true)}
                className="rounded-md border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-1 text-[10px] text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#F5F5F7]"
                title="Hide scene bar for full-height page"
              >
                Hide
              </button>
            </div>
          </div>

          {directorBrief && (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-secondary)]">
              <span>
                <strong className="text-[var(--accent-amber)]">
                  {directorBrief.focal_length_mm}mm @ f/{directorBrief.aperture_f}
                </strong>{" "}
                · {directorBrief.lighting_preset.replace("_", " ")} ({directorBrief.kelvin}K) — {directorBrief.rationale}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Floating / Docked Annotation Toolbar */}
      {chromeVisible && showAnnotateDock && pageMode !== "reader" && (
        <div className="mt-3 px-4">
          <AnnotationDock
            activeTool={activeTool}
            activeColor={activeColor}
            strokeWidth={strokeWidth}
            opacity={opacity}
            activeStamp={activeStamp}
            dock={dock}
            activeLayer={activeLayer}
            draftCount={draftObjects.length}
            canRedo={redoObjects.length > 0}
            disabled={isReadOnly}
            onSelectTool={setActiveTool}
            onChangeColor={setActiveColor}
            onChangeWidth={setStrokeWidth}
            onChangeOpacity={setOpacity}
            onChangeStamp={setActiveStamp}
            onChangeDock={setDock}
            onUndo={() => {
              setDraftObjects((prev) => {
                const last = prev[prev.length - 1];
                if (last) setRedoObjects((r) => [...r, last]);
                return prev.slice(0, -1);
              });
            }}
            onRedo={() => {
              setRedoObjects((prev) => {
                const last = prev[prev.length - 1];
                if (last) setDraftObjects((d) => [...d, last]);
                return prev.slice(0, -1);
              });
            }}
            onSaveMarkup={savePageMarkup}
          />
        </div>
      )}

      {/* CENTER STAGE: Single Script Sheet or Two-Page Book Spread */}
      <div
        className="mx-auto mt-4 max-w-7xl px-4"
        onMouseUp={() => {
          const sel = window.getSelection()?.toString().trim() ?? "";
          if (sel.length >= 2 && sel.length <= 60) {
            setSelectedScriptPhrase(sel);
            setTagStatus("");
          }
        }}
      >
        {activeScene && hideSceneBar && (
          <div className="mb-2 flex justify-end">
            <button
              type="button"
              onClick={() => setHideSceneBar(false)}
              className="rounded-full border border-[#2C2C2E] bg-[#161618] px-2.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#FDB833]"
            >
              Show Sc {activeScene.scene_number} Bar
            </button>
          </div>
        )}
        {activeScene && !hideSceneBar && (selectedScriptPhrase || tagStatus || folioTags.some((t) => t.scene_id === activeScene.id) || !hideCrewTip) && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            {selectedScriptPhrase ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[var(--text-primary)]">
                  Highlight <strong className="text-[var(--accent-gold)]">&ldquo;{selectedScriptPhrase}&rdquo;</strong> → Tag to Sc {activeScene.scene_number}:
                </span>
                {FOLIO_TAG_PALETTE.map((item) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={async () => {
                      try {
                        const created = await api.addBreakdown({
                          version_id: version.id,
                          scene_id: activeScene.id,
                          category: item.category,
                          name: selectedScriptPhrase,
                          notes: "Highlighted in Folio",
                          color_hex: item.color,
                        });
                        setFolioTags((prev) => [...prev, created]);
                        setTagStatus(`Added "${selectedScriptPhrase}" to ${item.category}`);
                        setSelectedScriptPhrase("");
                        triggerReaction("celebrate", `Tagged "${created.name}" to ${item.category}!`, 2200);
                      } catch (e) {
                        setErr((e as Error).message);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition hover:brightness-110"
                    style={{
                      borderColor: `${item.color}66`,
                      backgroundColor: `${item.color}20`,
                      color: item.color,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.category.split(" / ")[0]}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedScriptPhrase("")}
                  className="px-1.5 text-[10px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear
                </button>
              </div>
            ) : !hideCrewTip ? (
              <span className="inline-flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                <span>
                  <strong className="text-[#FDB833]">Crew Tagging:</strong> Select any word on the page to color-tag it straight into Scene {activeScene.scene_number}&apos;s Props / Crew list.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setHideCrewTip(true);
                    try {
                      window.localStorage.setItem("dr_screenplay_hide_crew_tip", "1");
                    } catch {
                      // ignore storage quota errors
                    }
                  }}
                  className="rounded border border-[#2C2C2E] px-1.5 py-0.5 text-[10px] text-[#A1A1AA] transition hover:border-[#FDB833] hover:text-[#F5F5F7]"
                >
                  Skip
                </button>
                {tagStatus && <span className="font-semibold text-[#FDB833]">✓ {tagStatus}</span>}
              </span>
            ) : (
              <span className="text-[11px] text-[#A1A1AA]">
                {tagStatus ? <span className="font-semibold text-[#FDB833]">✓ {tagStatus}</span> : <span>Scene {activeScene.scene_number} Tags</span>}
              </span>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {folioTags
                .filter((t) => t.scene_id === activeScene.id)
                .slice(0, 6)
                .map((tag) => (
                  <span
                    key={tag.id}
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      borderColor: `${tag.color_hex}66`,
                      backgroundColor: `${tag.color_hex}20`,
                      color: tag.color_hex,
                    }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tag.color_hex }} />
                    {tag.name}
                  </span>
                ))}
              {(() => {
                const sceneBlocks: ScriptBlockItem[] = parseFountainToBlocks(`${activeScene.heading}\n${activeScene.body_text || ""}`).map((b, i) => ({
                  id: `sc-${activeScene.id}-${i}`,
                  kind: b.type,
                  text: b.text,
                  sceneNumber: String(activeScene.scene_number),
                }));
                const eighths = calculateSceneEighths(sceneBlocks);
                return (
                  <>
                    <span className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {eighths.formatted} · ~{eighths.estimatedShootMins}m
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const catMap = (c: string): CrewCategory =>
                          /wardrobe/i.test(c)
                            ? "WARDROBE"
                            : /sound|sfx/i.test(c)
                            ? "SFX"
                            : /vehicle/i.test(c)
                            ? "VEHICLE"
                            : /stunt/i.test(c)
                            ? "STUNT"
                            : "PROP";
                        const html = buildDirectionTeamPackHtml({
                          projectTitle,
                          draftLabel: `${version.label} · Sc ${activeScene.scene_number}`,
                          blocks: sceneBlocks,
                          annotations: folioTags
                            .filter((t) => t.scene_id === activeScene.id)
                            .map((t) => ({
                              id: String(t.id),
                              blockId: sceneBlocks[0]?.id ?? "sc-0",
                              word: t.name,
                              category: catMap(t.category),
                            })),
                          facingPage: {
                            sceneNumber: String(activeScene.scene_number),
                            directorNotes: activeScene.heading,
                          },
                          highlightCharacter: highlightChar || undefined,
                        });
                        const blob = new Blob([html], { type: "text/html;charset=utf-8" });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement("a");
                        a.href = url;
                        a.download = `${projectTitle.replace(/\s+/g, "_")}_Sc${activeScene.scene_number}_DirectionPack.html`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="rounded border border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-gold)] hover:brightness-110"
                    >
                      Direction Pack ↗
                    </button>
                  </>
                );
              })()}
            </div>
          </div>
        )}
        {slateMarksOpen ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] overflow-hidden">
            <SlateMarksProWorkspace />
          </div>
        ) : activeScene ? (
          pageMode === "spread" ? (
            <div className="space-y-2">
              <div className="flex justify-end lg:hidden">
                <button
                  type="button"
                  onClick={() => setFacingDrawerOpen((v) => !v)}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold"
                >
                  {facingDrawerOpen ? "Hide Facing Page Drawer" : "Show Facing Page Drawer"}
                </button>
              </div>
              <div className="grid items-start gap-5 lg:grid-cols-12">
                <div className={facingDrawerOpen ? "lg:col-span-7" : "lg:col-span-12"}>
                <ScriptPaperCanvas
                  scene={activeScene}
                  version={version}
                  annotations={activeSceneAnnotations}
                  savedDrawings={savedDrawings}
                  draftObjects={draftObjects}
                  activeTool={activeTool}
                  activeColor={activeColor}
                  strokeWidth={strokeWidth}
                  opacity={opacity}
                  activeStamp={activeStamp}
                  highlightChar={highlightChar}
                  rehearsalLineIdx={rehearsalLineIdx}
                  appearance={appearance}
                  isBookmarked={bookmarkedIds.has(activeScene.id)}
                  disabled={isReadOnly}
                  pdfMode={pdfMode}
                  pdfPageNumber={pdfPage}
                  onPdfTotalPages={setPdfTotalPages}
                  onToggleChrome={() => setChromeVisible((v) => !v)}
                  onSelectLineAnchor={() => {}}
                  onAddDraftObject={(obj) => {
                    setDraftObjects((prev) => [...prev, obj]);
                    setRedoObjects([]);
                  }}
                  onUpdateDraftObject={(id, patch) =>
                    setDraftObjects((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
                  }
                  onRemoveObjectAt={removeDraftNear}
                  onDeleteLining={async (annotationId) => {
                    await api.archiveAnnotation(annotationId);
                    await onRefresh();
                  }}
                />
              </div>
              {facingDrawerOpen && (
                <div className="lg:col-span-5">
                  <FacingPageStudio
                    versionId={version.id}
                    sceneId={activeScene.id}
                    sceneNumber={activeScene.scene_number}
                    sceneHeading={activeScene.heading}
                    shots={activeSceneShots}
                    disabled={isReadOnly || sceneLocked}
                    onSaveSketchAsShot={handleSaveSketch}
                    onAddQuickShot={handleAddShotQuick}
                    onOpenShotInOpticsLab={onOpenShotInOpticsLab}
                  />
                </div>
              )}
              </div>
            </div>
          ) : (
            <ScriptPaperCanvas
              scene={activeScene}
              version={version}
              annotations={activeSceneAnnotations}
              savedDrawings={pageMode === "reader" ? [] : savedDrawings}
              draftObjects={pageMode === "reader" ? [] : draftObjects}
              activeTool={pageMode === "reader" ? "select" : activeTool}
              activeColor={activeColor}
              strokeWidth={strokeWidth}
              opacity={opacity}
              activeStamp={activeStamp}
              highlightChar={highlightChar}
              rehearsalLineIdx={rehearsalLineIdx}
              appearance={appearance}
              isBookmarked={bookmarkedIds.has(activeScene.id)}
              disabled={isReadOnly || pageMode === "reader"}
              pdfMode={pdfMode && pageMode !== "reader"}
              pdfPageNumber={pdfPage}
              onPdfTotalPages={setPdfTotalPages}
              onToggleChrome={() => setChromeVisible((v) => !v)}
              onSelectLineAnchor={() => {}}
              onAddDraftObject={(obj) => {
                setDraftObjects((prev) => [...prev, obj]);
                setRedoObjects([]);
              }}
              onUpdateDraftObject={(id, patch) =>
                setDraftObjects((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
              }
              onRemoveObjectAt={removeDraftNear}
            />
          )
        ) : (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-muted)]">
            No scenes yet.
          </div>
        )}
      </div>

      {/* BOTTOM PAGE THUMBNAIL STRIP (Floating / Docked / None) */}
      {chromeVisible && thumbnailMode !== "none" && scenes.length > 0 && (
        <div
          className={`z-30 flex items-center gap-2 overflow-x-auto border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-2 shadow-2xl backdrop-blur ${
            thumbnailMode === "floating"
              ? "fixed bottom-3 left-1/2 max-w-[92vw] -translate-x-1/2 rounded-2xl"
              : "fixed inset-x-0 bottom-0 border-x-0 border-b-0"
          }`}
        >
          {scenes.map((sc) => {
            const selected = sc.id === activeScene?.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => onSelectScene(sc.id)}
                className={`flex h-14 w-24 shrink-0 flex-col justify-between rounded-lg border p-1.5 text-left transition ${
                  selected
                    ? "border-[var(--accent-amber)] bg-[var(--bg-elevated)] ring-1 ring-amber-400"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
                }`}
                style={{ borderTopWidth: 3, borderTopColor: revHex }}
              >
                <div className="flex items-center justify-between text-[10px] font-bold">
                  <span>Pg {sc.scene_number}</span>
                  {bookmarkedIds.has(sc.id) && <Bookmark className="h-2.5 w-2.5 fill-red-500 text-red-500" />}
                </div>
                <span className="line-clamp-2 text-[9px] text-[var(--text-muted)]">{sc.heading}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* SLIDE-OVER SIDEBARS (File Browser, Layers, Automated Lining, Outline) */}
      <ScriptationSidebars
        openSidebar={openSidebar}
        projectId={projectId}
        projectTitle={projectTitle}
        versions={versions}
        activeVersion={version}
        scenes={scenes}
        activeScene={activeScene}
        characters={characters}
        layers={layers}
        activeLayerId={effectiveLayerId}
        annotations={annotations}
        bookmarkedSceneIds={bookmarkedIds}
        disabled={isReadOnly}
        onClose={() => setOpenSidebar(null)}
        onBackToHub={onBackToHub}
        onSwitchVersion={onSwitchVersion}
        onSelectScene={onSelectScene}
        onSelectLayer={setSelectedLayerId}
        onRefresh={onRefresh}
      />

      {chromeVisible && pageMode !== "reader" && (() => {
        const curIdx = scenes.findIndex((s) => s.id === activeScene?.id);
        return (
          <RadialDial
            activeTool={activeTool}
            activeColor={activeColor}
            canPrev={curIdx > 0}
            canNext={curIdx >= 0 && curIdx < scenes.length - 1}
            onSelectTool={(tool) => {
              setActiveTool(tool);
              if (tool !== "select") setShowAnnotateDock(true);
            }}
            onSelectColor={setActiveColor}
            onPrevPage={() => curIdx > 0 && onSelectScene(scenes[curIdx - 1].id)}
            onNextPage={() => curIdx >= 0 && curIdx < scenes.length - 1 && onSelectScene(scenes[curIdx + 1].id)}
          />
        );
      })()}

      {/* SCRIPTATION PAGE MANAGER MODAL & SETTINGS MODAL */}
      <PageManagerModal
        open={pageManagerOpen}
        scenes={scenes}
        version={version}
        bookmarkedIds={bookmarkedIds}
        pageMode={pageMode}
        onSelectPage={(sid, enableSpread) => {
          onSelectScene(sid);
          if (enableSpread) setPageMode("spread");
        }}
        onClose={() => setPageManagerOpen(false)}
      />

      <ScriptationSettingsModal
        open={settingsOpen}
        appearance={appearance}
        pageMode={pageMode}
        thumbnailMode={thumbnailMode}
        language={i18n.language}
        onSetLock={onSetLock}
        onChangeAppearance={setAppearance}
        onChangePageMode={setPageMode}
        onChangeThumbnailMode={setThumbnailMode}
        onToggleLanguage={onToggleLanguage}
        onToggleOnSetLock={onToggleOnSetLock}
        onClose={() => setSettingsOpen(false)}
      />

      {/* TRANSFER / COLLATE / STORY-TO-SCREENPLAY MODALS */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            {err && (
              <div className="mb-3 rounded bg-red-500/15 px-3 py-2 text-xs text-red-300">{err}</div>
            )}

            {modalMode === "upload" && (
              <form onSubmit={handleUploadVersion} className="space-y-3">
                <h2 className="text-xl font-bold">{t("scriptation.uploadDraft")}</h2>
                <input
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder={t("scriptation.draftLabel")}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                />
                <label className="block rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <span className="font-semibold">{t("scriptation.uploadFileLabel")}</span>
                  <input
                    type="file"
                    accept=".pdf,.docx,.fdx,.fountain,.txt,.md"
                    onChange={(e) => setUploadFileObj(e.target.files?.[0] ?? null)}
                    className="mt-1.5 block w-full text-xs"
                  />
                </label>
                <div className="flex flex-wrap gap-3 text-xs">
                  {layers.map((l) => (
                    <label key={l.id} className="inline-flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={transferLayers.includes(l.id)}
                        onChange={(e) =>
                          setTransferLayers((prev) =>
                            e.target.checked ? [...prev, l.id] : prev.filter((id) => id !== l.id),
                          )
                        }
                      />
                      {l.name}
                    </label>
                  ))}
                </div>
                {!uploadFileObj && (
                  <textarea
                    required
                    rows={8}
                    value={draftInput}
                    onChange={(e) => setDraftInput(e.target.value)}
                    placeholder="Or paste Fountain screenplay text here..."
                    className="font-screenplay w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
                  />
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModalMode(null);
                      setUploadFileObj(null);
                    }}
                    className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm"
                  >
                    {t("hub.cancel")}
                  </button>
                  <button type="submit" disabled={busy} className="pc-btn-primary rounded-lg px-4 py-2 text-sm">
                    {t("scriptation.applyDraft")}
                  </button>
                </div>
              </form>
            )}

            {modalMode === "collate" && (
              <form onSubmit={handleCollate} className="space-y-3">
                <h2 className="text-xl font-bold">{t("scriptation.collateTitle")}</h2>
                <p className="text-xs text-[var(--text-muted)]">{t("scriptation.collateDesc")}</p>
                <input
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder={t("scriptation.draftLabel")}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-sm"
                />
                <textarea
                  required
                  rows={9}
                  value={draftInput}
                  onChange={(e) => setDraftInput(e.target.value)}
                  placeholder={"2A EXT. HARBOR PIER - NIGHT\nFog thickens over the water..."}
                  className="font-screenplay w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm">
                    {t("hub.cancel")}
                  </button>
                  <button type="submit" disabled={busy} className="pc-btn-primary rounded-lg px-4 py-2 text-sm">
                    {t("scriptation.applyCollate")}
                  </button>
                </div>
              </form>
            )}

            {modalMode === "assist" && (
              <div className="space-y-3">
                <h2 className="text-xl font-bold">{t("scriptation.draftAssistTitle")}</h2>
                <p className="text-xs text-[var(--text-muted)]">{t("scriptation.draftAssistDesc")}</p>
                <textarea
                  rows={5}
                  value={assistProse}
                  onChange={(e) => setAssistProse(e.target.value)}
                  placeholder='Rain hammers the tea stall roof. Arjun asks: "Did we miss the last ferry?"'
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGenerateAssist}
                  className="pc-btn-primary rounded-lg px-4 py-2 text-sm"
                >
                  {t("scriptation.generateDraft")}
                </button>
                {assistResult && (
                  <div className="space-y-2">
                    <span className="text-xs text-[var(--accent-sky)]">Engine: {assistEngine}</span>
                    <textarea
                      rows={7}
                      value={assistResult}
                      onChange={(e) => setAssistResult(e.target.value)}
                      className="font-screenplay w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-sm"
                    />
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setModalMode(null)} className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm">
                    {t("hub.cancel")}
                  </button>
                  {assistResult && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleAcceptAssist}
                      className="pc-btn-primary rounded-lg px-4 py-2 text-sm"
                    >
                      {t("scriptation.acceptUpload")}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
