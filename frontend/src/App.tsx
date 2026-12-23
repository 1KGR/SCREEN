import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Aperture,
  ArrowLeft,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  ClipboardCheck,
  Command,
  FileText,
  GitBranch,
  Globe,
  Highlighter,
  Lock,
  LogOut,
  Moon,
  PenLine,
  Printer,
  Sparkles,
  Sun,
  Unlock,
  UserCircle2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { isCinemaSfxEnabled, playClapperSnap, setCinemaSfxEnabled } from "./lib/cinemaSfx";
import { api, type AuthUser } from "./lib/api";
import type {
  AnnotationItem,
  AnnotationLayer,
  CharacterItem,
  ProjectSummary,
  SceneItem,
  ScreenplayVersion,
  ShotCard,
} from "./lib/types";
import { ProjectHub } from "./components/ProjectHub";
import type { HubToolTab } from "./components/StoryLabAndVerifyModal";
import { AiStudioDrawer } from "./components/AiStudioDrawer";
import { AuthModal } from "./components/AuthModal";
import { CommandPalette } from "./components/CommandPalette";
import type { KinoIssue } from "./components/KinoAiTab";
import { DrScreenplayPetDock, usePetReaction } from "./components/DrScreenplayPetDock";
import { PhoneMonitorView } from "./components/PhoneMonitorView";
import { StudioCommandPalette } from "./components/StudioCommandPalette";
import { VaultBindExportModal } from "./components/VaultBindExportModal";
import { StudioTour } from "./components/StudioTour";
import { StudioErrorBoundary } from "./components/StudioErrorBoundary";
import { WriterAndBeatStudio } from "./components/WriterAndBeatStudio";
import { FolioTab } from "./components/FolioTab";
import {
  loadStudioPrefs,
  saveStudioPrefs,
  subscribeStudioPrefs,
  type StudioPrefs,
} from "./studio/retentionStore";

const ScriptationLab = lazy(() => import("./components/ScriptationLab").then((m) => ({ default: m.ScriptationLab })));
const SlateMarksStudio = lazy(() => import("./components/SlateMarksStudio").then((m) => ({ default: m.SlateMarksStudio })));
const VersionsCompareView = lazy(() => import("./components/VersionsCompareView").then((m) => ({ default: m.VersionsCompareView })));
const OpticsAnd3DStudio = lazy(() => import("./components/OpticsAnd3DStudio").then((m) => ({ default: m.OpticsAnd3DStudio })));
const ShotListView = lazy(() => import("./components/ShotListView").then((m) => ({ default: m.ShotListView })));
const ProofScriptAnalyzer = lazy(() => import("./components/ProofScriptAnalyzer").then((m) => ({ default: m.ProofScriptAnalyzer })));
const VisualBibleView = lazy(() => import("./components/VisualBibleView").then((m) => ({ default: m.VisualBibleView })));
const WorldBookTab = lazy(() => import("./components/WorldBookTab"));
import { parseFountainToBlocks } from "./cinema/cinemaStudioEngine";
import { scanCrewElements } from "./studio/slateMarksEngine";
import type { DraftBlock } from "./studio/scriptCraftEngine";
const ReportsView = lazy(() => import("./components/ReportsView").then((m) => ({ default: m.ReportsView })));
const ReportFileTab = lazy(() => import("./components/ReportFileTab").then((m) => ({ default: m.ReportFileTab })));
const KinoAiTab = lazy(() => import("./components/KinoAiTab").then((m) => ({ default: m.KinoAiTab })));
const StoryPulseTab = lazy(() => import("./components/StoryPulseTab").then((m) => ({ default: m.StoryPulseTab })));
const DraftLedgerTab = lazy(() => import("./components/DraftLedgerTab").then((m) => ({ default: m.DraftLedgerTab })));
const AiDirectorSidekick = lazy(() => import("./components/AiDirectorSidekick").then((m) => ({ default: m.AiDirectorSidekick })));
import type { AiDpPreset } from "./components/OpticsAnd3DStudio";

function toDraftBlocks(rawText: string): DraftBlock[] {
  let scNo = 0;
  return parseFountainToBlocks(rawText || "").map((b, i) => {
    if (b.type === "slugline") scNo += 1;
    return {
      id: `blk-${i}`,
      kind: b.type,
      text: b.text,
      sceneNumber: String(Math.max(1, scNo)),
    };
  });
}

type TabId = "scriptation" | "writer" | "proofscript" | "reports" | "kino" | "bible" | "versions" | "optics3d" | "shotlist";

export function App() {
  const { t, i18n } = useTranslation();
  const { triggerReaction } = usePetReaction();
  const [theme, setTheme] = useState<"dark" | "light">(() =>
    localStorage.getItem("papercraft_theme") === "light" ? "light" : "dark",
  );
  const [sfxEnabled, setSfxEnabled] = useState(() => isCinemaSfxEnabled());
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const [railExpanded, setRailExpanded] = useState(true);
  const [studioPrefs, setStudioPrefs] = useState<StudioPrefs>(() => loadStudioPrefs());
  const [folioView, setFolioView] = useState<"dossier" | "markup">("dossier");
  const [pulseView, setPulseView] = useState<"arc" | "analyzer">("arc");
  const [reportView, setReportView] = useState<"coverage" | "critic">("coverage");
  const [bibleView, setBibleView] = useState<"worldbook" | "visual">("worldbook");
  const [ledgerView, setLedgerView] = useState<"ledger" | "server">("ledger");
  const [studioTourOpen, setStudioTourOpen] = useState(false);

  useEffect(() => subscribeStudioPrefs(setStudioPrefs), []);
  const [onSetLock, setOnSetLock] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => sessionStorage.getItem("papercraft_gemini_key") ?? "");
  const [aiProvider, setAiProvider] = useState(() => sessionStorage.getItem("drscreenplay_ai_provider") ?? "auto");
  const [aiEndpoint, setAiEndpoint] = useState(() => sessionStorage.getItem("drscreenplay_ai_endpoint") ?? "http://localhost:11434");
  const [aiModel, setAiModel] = useState(() => sessionStorage.getItem("drscreenplay_ai_model") ?? "dr-screenplay:latest");
  const [aiTestMsg, setAiTestMsg] = useState("");
  const [aiKeyModal, setAiKeyModal] = useState(false);
  const [slateMarksOpen, setSlateMarksOpen] = useState(false);
  const [vaultBindOpen, setVaultBindOpen] = useState(false);
  const [studioSessionSecs, setStudioSessionSecs] = useState(0);
  const [folioPatch, setFolioPatch] = useState<{
    title?: string;
    writer?: string;
    director?: string;
    genre?: string;
    language?: "English" | "Tamil" | "Tanglish";
    logline?: string;
    productionBanner?: string;
    synopsis?: string;
    treatmentSummary?: string;
  }>({});
  const [aiModalTab, setAiModalTab] = useState<"mode" | "style" | "rules">("mode");
  const [showAdvancedAi, setShowAdvancedAi] = useState(false);
  const [memGenres, setMemGenres] = useState("Thriller, Drama");
  const [memVisual, setMemVisual] = useState("Naturalistic, anamorphic, motivated practical lighting");
  const [memTone, setMemTone] = useState("Subtext-rich, crisp, zero exposition dumps");
  const [memRules, setMemRules] = useState("");
  const [memSavedMsg, setMemSavedMsg] = useState("");
  const [vaultItems, setVaultItems] = useState<Array<{ id: number; title: string; style_tag: string; notes: string }>>([]);
  const [vaultTitle, setVaultTitle] = useState("");
  const [vaultTag, setVaultTag] = useState("General Cinema");
  const [vaultNotes, setVaultNotes] = useState("");
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiDpPreset, setAiDpPreset] = useState<AiDpPreset | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [hubTool, setHubTool] = useState<HubToolTab>(null);
  const [workOnWeakSpot, setWorkOnWeakSpot] = useState<{ area: string; finding: string; fix: string } | null>(null);
  const [liveDraftText, setLiveDraftText] = useState("");
  const [pendingPetFix, setPendingPetFix] = useState<string | null>(null);
  const [hubKinoOpen, setHubKinoOpen] = useState(false);
  const [petPersona, setPetPersona] = useState("nerd_mentor");
  const [petCustomPrompt, setPetCustomPrompt] = useState("");
  const [petHidden, setPetHidden] = useState(false);
  const [kinoIssues, setKinoIssues] = useState<KinoIssue[]>([]);
  const [stageTip, setStageTip] = useState("Click '+ New Project' or 'AI From Story' — I'll guide you step by step.");
  const [stageFact, setStageFact] = useState("Film Fact: Great screenplays show emotion through physical props & behavior.");
  const [shareToken, setShareToken] = useState<string | null>(() => new URLSearchParams(window.location.search).get("share"));
  const [sharedPitch, setSharedPitch] = useState<Awaited<ReturnType<typeof api.getSharedPitch>> | null>(null);
  const [shareError, setShareError] = useState("");
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const raw = localStorage.getItem("drscreenplay_user");
      return raw ? (JSON.parse(raw) as AuthUser) : null;
    } catch {
      return null;
    }
  });

  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<number | null>(null);

  useEffect(() => {
    if (!activeProjectId) {
      setStudioSessionSecs(0);
      return;
    }
    const id = window.setInterval(() => setStudioSessionSecs((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeProjectId]);
  const [activeTab, setActiveTab] = useState<TabId>("scriptation");

  const [versions, setVersions] = useState<ScreenplayVersion[]>([]);
  const [activeVersionId, setActiveVersionId] = useState<number | null>(null);
  const [versionDetail, setVersionDetail] = useState<{
    version: ScreenplayVersion;
    scenes: SceneItem[];
    characters: CharacterItem[];
  } | null>(null);
  const [layers, setLayers] = useState<AnnotationLayer[]>([]);
  const [annotations, setAnnotations] = useState<AnnotationItem[]>([]);
  const [shots, setShots] = useState<ShotCard[]>([]);
  const [selectedSceneId, setSelectedSceneId] = useState<number | null>(null);
  const [shotPresetFor3D, setShotPresetFor3D] = useState<ShotCard | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("papercraft_theme", theme);
  }, [theme]);

  useEffect(() => {
    api.getPetSettings().then((s) => {
      setPetPersona(s.persona || "nerd_mentor");
      setPetCustomPrompt(s.custom_prompt || "");
      setPetHidden(Boolean(s.hidden));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const currentStage = activeProjectId ? activeTab : "hub";
    const sceneSample = liveDraftText || versionDetail?.version.raw_text || "";
    const id = window.setTimeout(() => {
      api
        .auditLiveCraft({
          stage: currentStage,
          scene_text: currentStage === "writer" || currentStage === "kino" ? sceneSample : "",
          project_id: activeProjectId,
        })
        .then((res) => {
          setKinoIssues(res.issues);
          setStageTip(res.stage_tip);
          setStageFact(res.stage_fact);
        })
        .catch(() => {});
    }, 800);
    return () => window.clearTimeout(id);
  }, [activeProjectId, activeTab, liveDraftText, versionDetail?.version.raw_text]);

  useEffect(() => {
    if (!aiKeyModal) return;
    api.getWriterMemory().then((m) => {
      setMemGenres(m.preferred_genres ?? "");
      setMemVisual(m.visual_style ?? "");
      setMemTone(m.dialogue_tone ?? "");
      setMemRules(m.custom_rules ?? "");
    }).catch(() => {});
    api.listCinemaVault().then(setVaultItems).catch(() => {});
  }, [aiKeyModal]);

  useEffect(() => {
    if (!shareToken) return;
    api
      .getSharedPitch(shareToken)
      .then(setSharedPitch)
      .catch(() => setShareError("Shared pitch link not found or expired."));
  }, [shareToken]);

  const refreshHub = useCallback(async () => {
    const list = await api.listProjects();
    setProjects(list);
  }, []);

  useEffect(() => {
    refreshHub().catch(() => {});
  }, [refreshHub]);

  const loadProjectWorkspace = useCallback(
    async (projectId: number, explicitVersionId?: number) => {
      const [vers, lyrs] = await Promise.all([api.listVersions(projectId), api.listLayers(projectId)]);
      setVersions(vers);
      setLayers(lyrs);

      const chosen =
        vers.find((v) => v.id === explicitVersionId) ?? vers.find((v) => v.is_current) ?? vers[0] ?? null;
      if (!chosen) {
        setActiveVersionId(null);
        setVersionDetail(null);
        setAnnotations([]);
        setShots([]);
        return;
      }

      setActiveVersionId(chosen.id);
      const [detail, anns, shs] = await Promise.all([
        api.getVersionDetail(projectId, chosen.id),
        api.listAnnotations(chosen.id),
        api.listShots(chosen.id),
      ]);
      setVersionDetail(detail);
      setAnnotations(anns);
      setShots(shs);
      setSelectedSceneId((prev) =>
        prev && detail.scenes.some((s) => s.id === prev) ? prev : (detail.scenes[0]?.id ?? null),
      );
      const firstScene = detail.scenes[0];
      if (firstScene) {
        const projTitle = projects.find((p) => p.id === projectId)?.title ?? "Active Script";
        saveStudioPrefs({
          lastScene: {
            projectId,
            projectTitle: projTitle,
            sceneNumber: String(firstScene.scene_index ?? 1),
            slugline: firstScene.heading || "INT. SCENE 1",
            updatedAt: Date.now(),
          },
        });
      }
    },
    [],
  );

  async function openProject(id: number, initialTab: "scriptation" | "writer" = "scriptation") {
    setActiveProjectId(id);
    setActiveTab(initialTab);
    await loadProjectWorkspace(id);
  }

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [activeTab, activeProjectId]);

  function toggleLanguage() {
    const next = i18n.language === "ta" ? "en" : "ta";
    i18n.changeLanguage(next);
    localStorage.setItem("papercraft_lang", next);
  }

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  if (typeof window !== "undefined" && window.location.search.includes("monitor=1")) {
    return <PhoneMonitorView />;
  }

  if (shareToken) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] px-4 py-8 text-[var(--text-primary)]">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-amber)]">
                DR.SCREENPLAY · READ-ONLY PRODUCER PITCH REVIEW
              </span>
              <h1 className="font-cinema mt-1 text-3xl font-bold">
                {sharedPitch ? sharedPitch.project.title : "Loading Pitch..."}
              </h1>
              {sharedPitch && (
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Director / Writer: {sharedPitch.project.director || "Studio Draft"} · v{sharedPitch.version.version_number} ({sharedPitch.version.revision_color})
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                window.history.replaceState({}, "", window.location.pathname);
                setShareToken(null);
              }}
              className="pc-btn-primary rounded-full px-4 py-2 text-xs font-semibold"
            >
              Open Dr.Screenplay Studio
            </button>
          </div>

          {shareError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-300">{shareError}</div>
          )}

          {sharedPitch && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Craft Score</span>
                  <p className="mt-1 font-display text-2xl font-bold text-[var(--accent-amber)]">{sharedPitch.creator_score}/100</p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">Logline</span>
                  <p className="mt-1 text-sm text-[var(--text-primary)]">{sharedPitch.producer_pitch.logline || sharedPitch.project.logline}</p>
                </div>
              </div>

              {sharedPitch.synopsis && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                  <h2 className="mb-1.5 font-bold uppercase tracking-wider text-[var(--text-muted)]">Synopsis</h2>
                  <p className="leading-relaxed text-[var(--text-secondary)]">{sharedPitch.synopsis}</p>
                </div>
              )}

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
                <h2 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-muted)]">Producer Pitch Highlights</h2>
                <p className="text-[var(--text-secondary)]">{sharedPitch.producer_pitch.basic_treatment}</p>
                <p className="mt-2 text-[var(--accent-sky)]">
                  Market Tier: {sharedPitch.producer_pitch.market_viability.tier} · {sharedPitch.producer_pitch.market_viability.box_office_tier}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-script)] p-5">
                <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Script Preview</h2>
                <pre className="font-screenplay whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-primary)]">
                  {sharedPitch.script_preview}
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const allStudioGroups: Array<{
    group: string;
    items: Array<{ id: TabId; label: string; Icon: typeof FileText; proOnly?: boolean }>;
  }> = [
    {
      group: "WRITE",
      items: [
        { id: "scriptation", label: t("tabs.scriptation"), Icon: FileText },
        { id: "writer", label: t("tabs.writer"), Icon: PenLine },
        { id: "versions", label: "DraftLedger", Icon: GitBranch, proOnly: true },
      ],
    },
    {
      group: "ANALYZE",
      items: [
        { id: "proofscript", label: t("tabs.proofscript"), Icon: Activity },
        { id: "bible", label: t("tabs.bible"), Icon: BookMarked },
        { id: "reports", label: t("tabs.reports"), Icon: ClipboardCheck, proOnly: true },
      ],
    },
    {
      group: "DIRECT",
      items: [
        { id: "optics3d", label: "OpticStage 3D", Icon: Aperture, proOnly: true },
        { id: "shotlist", label: "ShotDeck & Kit", Icon: Clapperboard, proOnly: true },
      ],
    },
  ];

  const studioGroups = allStudioGroups
    .map((g) => ({
      ...g,
      items: studioPrefs.guidedMode ? g.items.filter((it) => !it.proOnly) : g.items,
    }))
    .filter((g) => g.items.length > 0);

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Slim Pro Studio Left Rail (when inside a project) */}
      {activeProjectId && versionDetail && (
        <aside
          className={`sticky top-0 z-40 flex h-screen shrink-0 flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] transition-[width] duration-200 ease-out ${
            railExpanded ? "w-56" : "w-[62px]"
          }`}
        >
          <div className={`flex-1 space-y-1 p-2 ${railExpanded ? "overflow-y-auto" : "overflow-visible"}`}>
            {/* Clean header: inline when expanded, stacked cleanly when collapsed (zero overlap) */}
            <div
              className={`mb-2 flex items-center py-1.5 ${
                railExpanded ? "justify-between px-2" : "flex-col gap-2"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveProjectId(null);
                  refreshHub();
                }}
                className="rail-icon-tactile flex items-center gap-2.5 text-left"
              >
                <img
                  src={theme === "dark" ? "/logo-dark.png" : "/logo-light.png"}
                  alt="Dr.Screenplay Logo"
                  className="h-7 w-7 shrink-0 object-contain"
                />
                {railExpanded && <span className="text-sm font-semibold tracking-tight">{t("app.title")}</span>}
                {!railExpanded && <span className="rail-tooltip">{t("app.backToHub")}</span>}
              </button>
              <button
                type="button"
                aria-label="Toggle Studio Rail"
                title={railExpanded ? "Collapse sidebar" : "Expand sidebar"}
                onClick={() => setRailExpanded((v) => !v)}
                className="rail-icon-tactile flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#2C2C2E] bg-[#161618] text-[#A1A1AA] hover:border-[#FDB833] hover:text-[#FDB833]"
              >
                {railExpanded ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveProjectId(null);
                refreshHub();
              }}
              className={`rail-icon-tactile mb-2.5 flex w-full items-center gap-2 rounded-lg py-1.5 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] ${
                railExpanded ? "px-2.5" : "justify-center"
              }`}
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              {railExpanded && <span className="truncate">{t("app.backToHub")}</span>}
              {!railExpanded && <span className="rail-tooltip">{t("app.backToHub")}</span>}
            </button>

            <nav className="space-y-3">
              {studioGroups.map(({ group, items }) => (
                <div key={group} className="space-y-1">
                  {railExpanded ? (
                    <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-secondary)]">
                      {group}
                    </div>
                  ) : (
                    <div className="mx-auto my-1.5 h-px w-5 bg-[#2C2C2E]" />
                  )}
                  {items.map(({ id, label, Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        data-tour={`rail-${id}`}
                        onClick={() => {
                          setActiveTab(id);
                          if (id === "optics3d") {
                            triggerReaction("focus", "OpticStage 3D synced — check focal length & depth of field.", 2500);
                          } else if (id === "proofscript") {
                            triggerReaction("thinking", "Scanning scene pacing & StoryPulse tension curve...", 2500);
                          }
                        }}
                        className={`rail-icon-tactile flex w-full items-center gap-2.5 rounded-lg py-2 text-xs font-medium ${
                          railExpanded ? "px-2.5" : "justify-center"
                        } ${
                          active
                            ? "border border-[#FDB833]/35 bg-[#FDB833]/10 text-[#FDB833]"
                            : "border border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-pill)]/70 hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {active && (
                          <span
                            className="absolute -left-2 top-2 bottom-2 w-0.5 rounded-full bg-[#FDB833]"
                          />
                        )}
                        <Icon className="h-4 w-4 shrink-0" />
                        {railExpanded && <span className="truncate">{label}</span>}
                        {!railExpanded && <span className="rail-tooltip">{label}</span>}
                      </button>
                    );
                  })}
                  {group === "WRITE" && !studioPrefs.guidedMode && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab("scriptation");
                        setFolioView("markup");
                      }}
                      className={`rail-icon-tactile flex w-full items-center gap-2.5 rounded-lg border py-2 text-xs font-medium ${
                        railExpanded ? "px-2.5" : "justify-center"
                      } ${
                        activeTab === "scriptation" && folioView === "markup"
                          ? "border-[#FDB833]/35 bg-[#FDB833]/10 text-[#FDB833]"
                          : "border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-pill)]/70 hover:text-[#F5F5F7]"
                      }`}
                    >
                      <Highlighter className="h-4 w-4 shrink-0" />
                      {railExpanded && <span className="truncate">SlateMarks</span>}
                      {!railExpanded && <span className="rail-tooltip">SlateMarks</span>}
                    </button>
                  )}
                </div>
              ))}
              {railExpanded && (
                <div className="space-y-1.5 pt-2">
                  <button
                    type="button"
                    data-tour="rail-unlock"
                    onClick={() => saveStudioPrefs({ guidedMode: !studioPrefs.guidedMode })}
                    className="w-full rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-left text-[11px] font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
                  >
                    {studioPrefs.guidedMode ? "Unlock Director Tools →" : "Switch to Guided Mode"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudioTourOpen(true)}
                    className="w-full rounded-md border border-transparent px-2.5 py-1 text-left text-[10.5px] text-[var(--text-muted)] transition hover:border-[var(--border-hairline)] hover:text-[var(--accent-teal)]"
                  >
                    Replay Studio Tour
                  </button>
                </div>
              )}
            </nav>
          </div>

          {/* Rail Bottom Controls (Kino AI + CraftMind Docked Cleanly) */}
          <div className="space-y-1 border-t border-[var(--border-hairline)] p-2 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("kino")}
              title="Kino AI Mentor"
              className={`flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 font-medium transition ${
                activeTab === "kino"
                  ? "bg-[var(--bg-pill)] text-[var(--accent-gold)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-pill)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-teal)]" />
                {railExpanded && <span>Kino AI</span>}
              </span>
              {kinoIssues.length > 0 && (
                <span className="rounded-full bg-[var(--accent-coral)] px-1.5 py-0.5 text-[10px] font-bold text-white">
                  {kinoIssues.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setAiDrawerOpen((v) => !v)}
              title={t("aiDrawer.title")}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 font-medium transition ${
                aiDrawerOpen
                  ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              }`}
            >
              <Command className="h-4 w-4 shrink-0 text-[var(--accent-amber)]" />
              {railExpanded && <span>{t("aiDrawer.openButton")}</span>}
            </button>
              <button
                type="button"
                onClick={() => {
                  if (currentUser) {
                    localStorage.removeItem("drscreenplay_token");
                    localStorage.removeItem("drscreenplay_user");
                    setCurrentUser(null);
                    setActiveProjectId(null);
                    refreshHub();
                  } else {
                    setAuthOpen(true);
                  }
                }}
                title={currentUser ? `${currentUser.name} (${currentUser.role}) — Click to Sign Out` : "Sign In / Create Account"}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                {currentUser ? <LogOut className="h-4 w-4 shrink-0 text-[var(--accent-sky)]" /> : <UserCircle2 className="h-4 w-4 shrink-0" />}
                {railExpanded && <span className="truncate">{currentUser ? currentUser.name : "Sign In"}</span>}
              </button>
              <button
                type="button"
                onClick={() => setAiKeyModal(true)}
                title="AI & Custom LLM Engine (Click to switch Fast 1.5B / Pro 7B / Odysseus / Gemini)"
                className="pc-ai-pill flex w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1.5 text-left text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-gold)]"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent-teal)] opacity-60" />
                  <span className={`relative inline-flex h-2 w-2 rounded-full ${geminiKey || aiProvider !== "auto" ? "bg-emerald-400" : "bg-[var(--accent-teal)]"}`} />
                </span>
                {railExpanded && (
                  <span className="truncate">
                    {aiProvider === "ollama"
                      ? aiModel.includes("7b")
                        ? "Pro 7B · Live"
                        : "Fast 1.5B · Live"
                      : aiProvider === "openai_compat"
                        ? "Odysseus · Live"
                        : geminiKey || aiProvider === "gemini"
                          ? "Gemini · Live"
                          : "Hybrid AI · Auto"}
                  </span>
                )}
              </button>
            <button
              type="button"
              onClick={() => {
                setOnSetLock((v) => {
                  const next = !v;
                  if (next) playClapperSnap();
                  triggerReaction(
                    next ? "celebrate" : "idle",
                    next ? "On-Set Locked! Clapper snapped for production." : "Authoring mode unlocked.",
                    2400,
                  );
                  return next;
                });
              }}
              title={t("app.onSetLockHint")}
              className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 ${
                onSetLock ? "bg-[var(--bg-elevated)] text-[var(--accent-amber)]" : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              {onSetLock ? <Lock className="h-4 w-4 shrink-0" /> : <Unlock className="h-4 w-4 shrink-0" />}
              {railExpanded && <span className="truncate">{onSetLock ? "On-Set Locked" : "Authoring"}</span>}
            </button>
            <div className="flex items-center justify-between gap-1 pt-1">
              <button
                type="button"
                aria-label={t("app.languageToggle")}
                onClick={toggleLanguage}
                className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[var(--border-subtle)] py-1 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                <Globe className="h-3.5 w-3.5" />
                {railExpanded && (i18n.language === "ta" ? "தமிழ்" : "EN")}
              </button>
              <button
                type="button"
                aria-label="Toggle Cinema SFX"
                title={sfxEnabled ? "Cinema SFX: On (Typewriter & Clapper)" : "Cinema SFX: Muted"}
                onClick={() => {
                  const next = !sfxEnabled;
                  setSfxEnabled(next);
                  setCinemaSfxEnabled(next);
                  if (next) playClapperSnap();
                }}
                className={`rounded-md border border-[var(--border-subtle)] p-1.5 hover:bg-[var(--bg-elevated)] ${
                  sfxEnabled ? "text-[var(--accent-gold)]" : "text-[var(--text-secondary)]"
                }`}
              >
                {sfxEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                aria-label={t("app.themeToggle")}
                onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                className="rounded-md border border-[var(--border-subtle)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* Main Studio Content */}
      <div className="min-w-0 flex-1 overflow-x-hidden">
        {!activeProjectId || !versionDetail || !activeVersionId ? (
          <>
            <header className="px-4 pt-4">
              <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-5 py-2.5 shadow-lg backdrop-blur">
                <div className="flex items-center gap-2.5">
                  <img
                    src={theme === "dark" ? "/logo-dark.png" : "/logo-light.png"}
                    alt="Dr.Screenplay Logo"
                    className="h-8 w-8 object-contain"
                  />
                  <span className="font-display text-base font-bold tracking-tight">{t("app.title")}</span>
                </div>

                <nav className="hidden flex-wrap items-center gap-1 text-xs md:flex">
                  {[
                    ["showcase", "Reports"],
                    ["lab", "StoryLab"],
                    ["verify", "Verify Seal"],
                    ["learn", "Learn"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setHubKinoOpen(false);
                        setHubTool(id as HubToolTab);
                      }}
                      className={`rounded-full px-3 py-1 font-medium transition ${
                        !hubKinoOpen && hubTool === id
                          ? "pc-btn-primary"
                          : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setHubKinoOpen((v) => !v)}
                    className={`rounded-full px-3 py-1 font-semibold transition ${
                      hubKinoOpen
                        ? "pc-btn-primary"
                        : "text-[var(--accent-amber)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    Kino AI
                  </button>
                </nav>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (currentUser) {
                        localStorage.removeItem("drscreenplay_token");
                        localStorage.removeItem("drscreenplay_user");
                        setCurrentUser(null);
                        refreshHub();
                      } else {
                        setAuthOpen(true);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] px-3 py-1 text-xs font-semibold hover:border-[var(--accent-amber)]"
                  >
                    <UserCircle2 className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
                    {currentUser ? `${currentUser.name}` : "Sign in"}
                  </button>
                  <button
                    type="button"
                    aria-label={t("app.languageToggle")}
                    onClick={toggleLanguage}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-strong)] px-2.5 py-1 text-xs font-semibold"
                  >
                    <Globe className="h-3.5 w-3.5 text-[var(--accent-sky)]" />
                    {i18n.language === "ta" ? "தமிழ்" : "EN"}
                  </button>
                  <button
                    type="button"
                    aria-label={t("app.themeToggle")}
                    onClick={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
                    className="rounded-full border border-[var(--border-strong)] p-1.5"
                  >
                    {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            </header>
            {hubKinoOpen ? (
              <div className="mx-auto max-w-7xl px-5 py-6">
                <div className="mb-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setHubKinoOpen(false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-amber)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Project Hub
                  </button>
                </div>
                <KinoAiTab
                  projectId={null}
                  stage="hub"
                  sceneText=""
                  geminiKey={geminiKey}
                  persona={petPersona}
                  customPrompt={petCustomPrompt}
                  issues={kinoIssues}
                  stageTip={stageTip}
                  stageFact={stageFact}
                  onChangePersona={(nextP, nextC) => {
                    setPetPersona(nextP);
                    setPetCustomPrompt(nextC);
                    api.savePetSettings({ persona: nextP, custom_prompt: nextC, hidden: petHidden }).catch(() => {});
                  }}
                  onDismissIssue={(id) => setKinoIssues((prev) => prev.filter((x) => x.id !== id))}
                  onOpenMemoryModal={() => setAiKeyModal(true)}
                />
              </div>
            ) : (
              <ProjectHub
                projects={projects}
                onOpenProject={(id, tab) => void openProject(id, tab)}
                onRefresh={refreshHub}
                onSetLock={onSetLock}
                externalHubTool={hubTool}
                onChangeHubTool={setHubTool}
                onOpenAiSettings={() => setAiKeyModal(true)}
              />
            )}
          </>
        ) : (
          <main key={activeTab} className={`pc-aperture-enter ${activeTab === "scriptation" ? "min-h-screen" : "mx-auto max-w-7xl px-5 py-5"}`}>
            <StudioErrorBoundary key={activeTab}>
            <Suspense
              fallback={
                <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] text-xs text-[var(--text-secondary)]">
                  Loading Studio Module...
                </div>
              }
            >
            {activeTab === "scriptation" && (
              <div className="space-y-4">
                <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-5 pt-4 pb-2.5">
                  <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setFolioView("dossier")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        folioView === "dossier"
                          ? "bg-[var(--accent-gold)] text-[#0A0A0A]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Film Dossier &amp; Title Page
                    </button>
                    <button
                      type="button"
                      onClick={() => setFolioView("markup")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        folioView === "markup"
                          ? "bg-[var(--accent-gold)] text-[#0A0A0A]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      SlateMarks &amp; Annotations
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <span
                      title="Live time spent inside this script"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#2C2C2E] bg-[#161618] px-2.5 py-1 font-mono text-[10px] tracking-wider text-[#F5F5F7]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FF453A] shadow-[0_0_6px_#FF453A]" />
                      <span className="text-[#FF453A]">ON AIR</span>
                      <span className="text-[#A1A1AA]">
                        {String(Math.floor(studioSessionSecs / 60)).padStart(2, "0")}:
                        {String(studioSessionSecs % 60).padStart(2, "0")}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setVaultBindOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#2C2C2E] bg-[#161618] px-3 py-1 text-xs font-medium text-[#F5F5F7] transition hover:border-[#FDB833] hover:text-[#FDB833]"
                    >
                      <Printer className="h-3.5 w-3.5 text-[#FDB833]" />
                      Bound Script PDF
                    </button>
                  </div>
                </div>
                {folioView === "dossier" ? (
                  <div className="mx-auto max-w-7xl px-5 pb-8">
                    <FolioTab
                      project={{
                        title: folioPatch.title ?? activeProject?.title ?? "UNTITLED",
                        writer: folioPatch.writer ?? activeProject?.director ?? "Director",
                        director: folioPatch.director ?? activeProject?.director ?? "Director",
                        genre: folioPatch.genre ?? activeProject?.cinema_style ?? "Drama",
                        language: folioPatch.language ?? "Tanglish",
                        logline: folioPatch.logline ?? activeProject?.logline ?? "",
                        productionBanner: folioPatch.productionBanner,
                        synopsis: folioPatch.synopsis,
                        treatmentSummary: folioPatch.treatmentSummary,
                        history: {
                          present: toDraftBlocks(liveDraftText || versionDetail.version.raw_text),
                        },
                      }}
                      onUpdateMeta={(patch) => setFolioPatch((prev) => ({ ...prev, ...patch }))}
                      onOpenDraftRoom={() => setActiveTab("writer")}
                      onOpenVaultBind={() => setVaultBindOpen(true)}
                    />
                  </div>
                ) : (
                  <ScriptationLab
                    projectId={activeProjectId}
                    projectTitle={activeProject?.title ?? ""}
                    versions={versions}
                    version={versionDetail.version}
                    scenes={versionDetail.scenes}
                    characters={versionDetail.characters}
                    layers={layers}
                    annotations={annotations}
                    shots={shots}
                    selectedSceneId={selectedSceneId}
                    onSelectScene={setSelectedSceneId}
                    onSwitchVersion={(vid) => loadProjectWorkspace(activeProjectId, vid)}
                    onBackToHub={() => {
                      setActiveProjectId(null);
                      refreshHub();
                    }}
                    onRefresh={() => loadProjectWorkspace(activeProjectId, activeVersionId)}
                    onOpenShotInOpticsLab={(shot) => {
                      setSelectedSceneId(shot.scene_id);
                      setShotPresetFor3D(shot);
                      setActiveTab("optics3d");
                    }}
                    onNavigateAppTab={(tab) => setActiveTab(tab)}
                    onToggleLanguage={toggleLanguage}
                    onToggleOnSetLock={() => setOnSetLock((v) => !v)}
                    onSetLock={onSetLock}
                  />
                )}
              </div>
            )}

            {activeTab === "writer" && (
              <WriterAndBeatStudio
                projectId={activeProjectId}
                projectTitle={activeProject?.title}
                version={
                  liveDraftText && liveDraftText !== versionDetail.version.raw_text
                    ? { ...versionDetail.version, raw_text: liveDraftText }
                    : versionDetail.version
                }
                scenes={versionDetail.scenes}
                characters={versionDetail.characters}
                geminiKey={geminiKey}
                weakSpotTask={workOnWeakSpot}
                onClearWeakSpot={() => setWorkOnWeakSpot(null)}
                onLiveTextChange={setLiveDraftText}
                externalFixText={pendingPetFix}
                onConsumeExternalFix={() => setPendingPetFix(null)}
                onRefresh={(vid?: number) => loadProjectWorkspace(activeProjectId, vid ?? activeVersionId)}
                onSetLock={onSetLock}
              />
            )}

            {activeTab === "proofscript" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                  <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setPulseView("arc")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        pulseView === "arc"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      StoryPulse Arc &amp; Pacing
                    </button>
                    <button
                      type="button"
                      onClick={() => setPulseView("analyzer")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        pulseView === "analyzer"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Deep Coverage &amp; 1-Page Pitch
                    </button>
                  </div>
                </div>
                {pulseView === "arc" ? (
                  <StoryPulseTab blocks={toDraftBlocks(liveDraftText || versionDetail.version.raw_text)} />
                ) : (
                  <ProofScriptAnalyzer
                    projectId={activeProjectId}
                    version={versionDetail.version}
                    onWorkOnWeakSpot={(area, finding, fix) => {
                      setWorkOnWeakSpot({ area, finding, fix });
                      setActiveTab("writer");
                    }}
                  />
                )}
              </div>
            )}

            {activeTab === "reports" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                  <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setReportView("coverage")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        reportView === "coverage"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Executive Coverage
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportView("critic")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        reportView === "critic"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Creator Critic &amp; Producer Pitch
                    </button>
                  </div>
                </div>
                {reportView === "coverage" ? (
                  <ReportFileTab
                    title={folioPatch.title ?? activeProject?.title ?? "UNTITLED"}
                    writer={folioPatch.writer ?? activeProject?.director ?? "Director"}
                    genre={folioPatch.genre ?? activeProject?.cinema_style ?? "Drama"}
                    logline={folioPatch.logline ?? activeProject?.logline ?? ""}
                    blocks={toDraftBlocks(liveDraftText || versionDetail.version.raw_text)}
                  />
                ) : (
                  <ReportsView
                    projectId={activeProjectId}
                    onWorkOnWeakSpot={(area, finding, fix) => {
                      setWorkOnWeakSpot({ area, finding, fix });
                      setActiveTab("writer");
                    }}
                  />
                )}
              </div>
            )}

            {activeTab === "kino" && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-8">
                  <KinoAiTab
                    projectId={activeProjectId}
                    projectTitle={activeProject?.title}
                    stage={activeTab}
                    sceneText={liveDraftText || versionDetail.version.raw_text}
                    geminiKey={geminiKey}
                    persona={petPersona}
                    customPrompt={petCustomPrompt}
                    issues={kinoIssues}
                    stageTip={stageTip}
                    stageFact={stageFact}
                    onChangePersona={(nextP, nextC) => {
                      setPetPersona(nextP);
                      setPetCustomPrompt(nextC);
                      api.savePetSettings({ persona: nextP, custom_prompt: nextC, hidden: petHidden }).catch(() => {});
                    }}
                    onDismissIssue={(id) => setKinoIssues((prev) => prev.filter((x) => x.id !== id))}
                    onApplyFix={(fixedText) => {
                      setPendingPetFix(fixedText);
                      setActiveTab("writer");
                    }}
                    onOpenMemoryModal={() => setAiKeyModal(true)}
                    onJumpStage={(tab) => setActiveTab(tab)}
                  />
                </div>
                <div className="lg:col-span-4">
                  <AiDirectorSidekick
                    selectedText={
                      versionDetail.scenes.find((s) => s.id === selectedSceneId)?.heading ||
                      (liveDraftText || versionDetail.version.raw_text).slice(0, 600)
                    }
                    onInsertText={(text) => {
                      setPendingPetFix(text);
                      setActiveTab("writer");
                    }}
                  />
                </div>
              </div>
            )}

            {activeTab === "bible" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                  <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setBibleView("worldbook")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        bibleView === "worldbook"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Character &amp; Continuity Bible
                    </button>
                    <button
                      type="button"
                      onClick={() => setBibleView("visual")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        bibleView === "visual"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Story Bible &amp; Locations
                    </button>
                  </div>
                </div>
                {bibleView === "worldbook" ? (
                  (() => {
                    const activeBlocks = toDraftBlocks(versionDetail.version.raw_text || "");
                    const activeAnnotations = scanCrewElements(activeBlocks);
                    return (
                      <WorldBookTab
                        projectId={activeProjectId}
                        blocks={activeBlocks}
                        annotations={activeAnnotations}
                      />
                    );
                  })()
                ) : (
                  <VisualBibleView projectId={activeProjectId} scenes={versionDetail.scenes} onSetLock={onSetLock} />
                )}
              </div>
            )}

            {activeTab === "versions" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--border-hairline)] pb-2.5">
                  <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => setLedgerView("ledger")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        ledgerView === "ledger"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      DraftLedger &amp; SHA-256 Seal
                    </button>
                    <button
                      type="button"
                      onClick={() => setLedgerView("server")}
                      className={`rounded-md px-3 py-1 font-medium transition ${
                        ledgerView === "server"
                          ? "bg-[var(--accent-gold)] text-[#0B0D12]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Server Revision History
                    </button>
                  </div>
                </div>
                {ledgerView === "ledger" ? (
                  <DraftLedgerTab
                    projectTitle={activeProject?.title ?? "UNTITLED"}
                    author={activeProject?.director ?? "Director"}
                    currentBlocks={toDraftBlocks(liveDraftText || versionDetail.version.raw_text)}
                    onRestoreSnapshot={(blocks) => {
                      const restoredText = blocks.map((b) => b.text).join("\n\n");
                      setLiveDraftText(restoredText);
                      setActiveTab("writer");
                    }}
                  />
                ) : (
                  <VersionsCompareView
                    projectId={activeProjectId}
                    versions={versions}
                    activeVersionId={activeVersionId}
                    onInspectVersion={async (vid) => {
                      await loadProjectWorkspace(activeProjectId, vid);
                      setActiveTab("scriptation");
                    }}
                    onRestoreVersion={async (vid) => {
                      const res = await api.restoreVersion(activeProjectId, vid);
                      await loadProjectWorkspace(activeProjectId, res.version.id);
                      setActiveTab("scriptation");
                    }}
                    onSetLock={onSetLock}
                  />
                )}
              </div>
            )}

            {activeTab === "optics3d" && (
              <OpticsAnd3DStudio
                projectId={activeProjectId}
                versionId={activeVersionId}
                scenes={versionDetail.scenes}
                selectedSceneId={selectedSceneId}
                onSelectScene={setSelectedSceneId}
                initialShotPreset={shotPresetFor3D}
                aiDpPreset={aiDpPreset}
                geminiKey={geminiKey}
                onRefresh={() => loadProjectWorkspace(activeProjectId, activeVersionId)}
                onSetLock={onSetLock}
                isCurrentVersion={Boolean(versionDetail.version.is_current)}
              />
            )}

            {activeTab === "shotlist" && (
              <ShotListView
                versionId={activeVersionId}
                scenes={versionDetail.scenes}
                shots={shots}
                onRefresh={() => loadProjectWorkspace(activeProjectId, activeVersionId)}
                onSetLock={onSetLock}
                isCurrentVersion={Boolean(versionDetail.version.is_current)}
              />
            )}
            </Suspense>
            </StudioErrorBoundary>
          </main>
        )}
      </div>

      {activeProjectId && versionDetail && activeVersionId && (
        <AiStudioDrawer
          open={aiDrawerOpen}
          projectId={activeProjectId}
          versionId={activeVersionId}
          activeTab={activeTab}
          activeScene={versionDetail.scenes.find((s) => s.id === selectedSceneId) ?? versionDetail.scenes[0] ?? null}
          geminiKey={geminiKey}
          disabled={onSetLock || !versionDetail.version.is_current}
          onClose={() => setAiDrawerOpen(false)}
          onRefresh={() => loadProjectWorkspace(activeProjectId)}
          onApplyDpPreset={(rec) => setAiDpPreset(rec)}
          onJumpTab={(tab) => setActiveTab(tab)}
        />
      )}

      {/* AI & Custom LLM Engine Modal (Odysseus Local-First + Dual Hybrid) */}
      {aiKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">Dr.Screenplay AI Assistant</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Works automatically behind the scenes — no setup required.
                </p>
              </div>
              <button type="button" onClick={() => setAiKeyModal(false)} aria-label="Close AI settings">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-xs">
              {(
                [
                  ["mode", "AI Mode"],
                  ["style", "Your Style"],
                  ["rules", `Story Rules${vaultItems.length ? ` (${vaultItems.length})` : ""}`],
                ] as const
              ).map(([tabId, tabLabel]) => (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setAiModalTab(tabId)}
                  className={`flex-1 rounded-lg px-2.5 py-1.5 font-semibold transition ${
                    aiModalTab === tabId
                      ? "bg-[var(--accent-gold)] text-[#0A0D12]"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {tabLabel}
                </button>
              ))}
            </div>

            {aiModalTab === "mode" && (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setAiProvider("auto");
                    sessionStorage.setItem("drscreenplay_ai_provider", "auto");
                    setAiTestMsg("Auto Mode enabled — Dr.Screenplay picks the best working AI automatically.");
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                    aiProvider === "auto"
                      ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15"
                      : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] hover:border-[var(--accent-teal)]"
                  }`}
                >
                  <div>
                    <div className="text-xs font-bold text-[var(--text-primary)]">✨ Auto Mode (Recommended)</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Automatically uses the best AI available — zero setup needed.
                    </div>
                  </div>
                  {aiProvider === "auto" && (
                    <span className="rounded-full bg-[var(--accent-gold)] px-2 py-0.5 text-[10px] font-bold text-[#0A0D12]">
                      Active
                    </span>
                  )}
                </button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    {
                      id: "fast",
                      label: "⚡ Quick Assistant",
                      sub: "Instant tips & formatting",
                      provider: "ollama",
                      endpoint: "http://127.0.0.1:11434",
                      model: "dr-screenplay:latest",
                    },
                    {
                      id: "pro",
                      label: "🎬 Cinema Writer",
                      sub: "Best scenes & dialogue (private)",
                      provider: "ollama",
                      endpoint: "http://127.0.0.1:11434",
                      model: "dr-screenplay-pro:7b",
                    },
                    {
                      id: "gemini",
                      label: "☁ Cloud Boost",
                      sub: "Optional Gemini key",
                      provider: "gemini",
                      endpoint: "",
                      model: "gemini-2.5-flash",
                    },
                  ].map((preset) => {
                    const active =
                      aiProvider === preset.provider && (preset.provider !== "ollama" || aiModel === preset.model);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setAiProvider(preset.provider);
                          sessionStorage.setItem("drscreenplay_ai_provider", preset.provider);
                          if (preset.endpoint) {
                            setAiEndpoint(preset.endpoint);
                            sessionStorage.setItem("drscreenplay_ai_endpoint", preset.endpoint);
                          }
                          setAiModel(preset.model);
                          sessionStorage.setItem("drscreenplay_ai_model", preset.model);
                          setAiTestMsg(`Switched to ${preset.label}.`);
                        }}
                        className={`rounded-xl border px-3 py-2.5 text-left transition ${
                          active
                            ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--text-primary)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-teal)]"
                        }`}
                      >
                        <div className="text-[11px] font-bold">{preset.label}</div>
                        <div className="mt-0.5 text-[10px] text-[var(--text-muted)]">{preset.sub}</div>
                      </button>
                    );
                  })}
                </div>

                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => {
                    setGeminiKey(e.target.value);
                    sessionStorage.setItem("papercraft_gemini_key", e.target.value);
                  }}
                  placeholder="Optional: Paste free Gemini API key for Cloud Boost"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs"
                />

                <button
                  type="button"
                  onClick={() => setShowAdvancedAi((v) => !v)}
                  className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  {showAdvancedAi ? "▾ Hide Advanced Settings (Ollama / Odysseus)" : "▸ Advanced Settings (Ollama / Odysseus / Custom URL)"}
                </button>

                {showAdvancedAi && (
                  <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3">
                    <label className="block text-xs">
                      <span className="font-medium text-[var(--text-secondary)]">LLM Provider</span>
                      <select
                        value={aiProvider}
                        onChange={(e) => {
                          setAiProvider(e.target.value);
                          sessionStorage.setItem("drscreenplay_ai_provider", e.target.value);
                        }}
                        className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      >
                        <option value="auto">Auto (Best Available: Gemini → Pro 7B → Built-in)</option>
                        <option value="ollama">Self-Hosted Ollama LLM (Private)</option>
                        <option value="openai_compat">Odysseus / OpenAI-Compatible / vLLM</option>
                        <option value="gemini">Google Gemini 2.5 Flash</option>
                      </select>
                    </label>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        value={aiEndpoint}
                        onChange={(e) => {
                          setAiEndpoint(e.target.value);
                          sessionStorage.setItem("drscreenplay_ai_endpoint", e.target.value);
                        }}
                        placeholder="http://127.0.0.1:11434"
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      />
                      <input
                        value={aiModel}
                        onChange={(e) => {
                          setAiModel(e.target.value);
                          sessionStorage.setItem("drscreenplay_ai_model", e.target.value);
                        }}
                        placeholder="dr-screenplay-pro:7b"
                        className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
                      />
                    </div>
                  </div>
                )}

                {aiTestMsg && (
                  <p className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--accent-teal)]">
                    {aiTestMsg}
                  </p>
                )}
              </div>
            )}

            {aiModalTab === "style" && (
              <div className="space-y-2.5 text-xs">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Pick a quick filmmaking style (or customize below). All AI helpers follow your taste.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { label: "Tamil Thriller", g: "Tamil Thriller, Mystery", v: "High-contrast night lighting, tight close-ups", t: "Sharp subtext, natural Tanglish cadence" },
                    { label: "Emotional Drama", g: "Family Drama, Character Study", v: "Warm natural light, lingering frames", t: "Restrained, heartfelt, silence-driven" },
                    { label: "Mass Commercial", g: "Action, Commercial Entertainer", v: "Wide hero frames, dynamic motion", t: "Punchy, crowd-pleasing rhythm" },
                    { label: "Indie Realism", g: "Social Realism, Indie", v: "Handheld naturalistic, ambient practicals", t: "Authentic everyday speech, zero melodrama" },
                  ].map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => {
                        setMemGenres(chip.g);
                        setMemVisual(chip.v);
                        setMemTone(chip.t);
                      }}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
                <input
                  value={memGenres}
                  onChange={(e) => setMemGenres(e.target.value)}
                  placeholder="Favorite genres (e.g. Tamil Neo-Noir, Thriller)"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={memVisual}
                  onChange={(e) => setMemVisual(e.target.value)}
                  placeholder="Camera & lighting feel"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={memTone}
                  onChange={(e) => setMemTone(e.target.value)}
                  placeholder="Dialogue style"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <input
                  value={memRules}
                  onChange={(e) => setMemRules(e.target.value)}
                  placeholder="Personal rule (e.g. Never explain emotions in dialogue)"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await api.saveWriterMemory({
                        preferred_genres: memGenres,
                        visual_style: memVisual,
                        dialogue_tone: memTone,
                        custom_rules: memRules,
                      });
                      setMemSavedMsg("Style saved!");
                      setTimeout(() => setMemSavedMsg(""), 2500);
                    }}
                    className="rounded-lg border border-[var(--accent-gold)]/60 bg-[var(--accent-gold)]/10 px-3 py-1.5 font-semibold text-[var(--accent-gold)] hover:bg-[var(--accent-gold)]/20"
                  >
                    Save My Style
                  </button>
                  {memSavedMsg && <span className="text-[11px] text-emerald-400">{memSavedMsg}</span>}
                </div>
              </div>
            )}

            {aiModalTab === "rules" && (
              <div className="space-y-2.5 text-xs">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Optional notebook: save movie craft rules here and every AI suggestion keeps them in mind.
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={vaultTitle}
                    onChange={(e) => setVaultTitle(e.target.value)}
                    placeholder="Rule title (e.g. Interval Twist)"
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  />
                  <select
                    value={vaultTag}
                    onChange={(e) => setVaultTag(e.target.value)}
                    className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  >
                    <option value="General Cinema">General Cinema</option>
                    <option value="Tamil / South Indian Commercial">Tamil / South Indian Commercial</option>
                    <option value="Tamil / Indian Indie & Neo-Noir">Tamil / Indian Indie &amp; Neo-Noir</option>
                    <option value="Hollywood Thriller / Drama">Hollywood Thriller / Drama</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    value={vaultNotes}
                    onChange={(e) => setVaultNotes(e.target.value)}
                    placeholder="Write your craft rule..."
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!vaultTitle.trim() || !vaultNotes.trim()) return;
                      const created = await api.addCinemaVault({ title: vaultTitle, style_tag: vaultTag, notes: vaultNotes });
                      setVaultItems((prev) => [created, ...prev]);
                      setVaultTitle("");
                      setVaultNotes("");
                    }}
                    className="rounded-lg border border-[var(--border-strong)] px-3 py-1 font-semibold hover:border-[var(--accent-teal)]"
                  >
                    + Add Rule
                  </button>
                </div>
                {vaultItems.length > 0 && (
                  <div className="max-h-36 space-y-1 overflow-y-auto pt-1">
                    {vaultItems.map((v) => (
                      <div key={v.id} className="flex items-center justify-between gap-2 rounded bg-[var(--bg-canvas)] px-2.5 py-1.5">
                        <span className="truncate">
                          <strong className="text-[var(--accent-gold)]">[{v.style_tag}]</strong> {v.title}: {v.notes}
                        </span>
                        <button
                          type="button"
                          onClick={() => api.deleteCinemaVault(v.id).then(() => setVaultItems((prev) => prev.filter((x) => x.id !== v.id)))}
                          className="text-[var(--text-muted)] hover:text-red-400"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={async () => {
                  const res = await api.testAiConnection({
                    provider: aiProvider,
                    endpoint: aiEndpoint,
                    model: aiModel,
                    api_key: geminiKey,
                  });
                  setAiTestMsg(`${res.engine}: ${res.sample}`);
                }}
                className="rounded-lg border border-[var(--border-strong)] px-3 py-1.5 text-xs hover:border-[var(--accent-gold)]"
              >
                Test Connection
              </button>
              <button type="button" onClick={() => setAiKeyModal(false)} className="pc-btn-primary rounded-lg px-4 py-1.5 text-xs">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(u) => {
          setCurrentUser(u);
          refreshHub();
        }}
      />

      <StudioTour mode="studio" open={studioTourOpen} onClose={() => setStudioTourOpen(false)} />
      {slateMarksOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#06080B]/95 backdrop-blur-sm">
          <div className="flex justify-end px-5 pt-4">
            <button
              type="button"
              onClick={() => setSlateMarksOpen(false)}
              className="rounded-lg border border-[#1E2530] bg-[#0C0F14] px-3 py-1 text-xs font-semibold text-[#F2EFE9] hover:border-[#E5A93B]"
            >
              Close SlateMarks
            </button>
          </div>
          <Suspense fallback={<div className="p-8 text-center text-xs text-[#8E98A8]">Loading SlateMarks Studio…</div>}>
            <SlateMarksStudio
              initialTitle={activeProject?.title}
              initialAuthor={activeProject?.director ?? undefined}
              initialScriptText={liveDraftText || versionDetail?.version.raw_text || ""}
            />
          </Suspense>
        </div>
      )}

      <StudioCommandPalette
        actions={[
          { id: "hub", label: "Go to Project Hub", group: "Navigate", run: () => { setActiveProjectId(null); refreshHub(); } },
          { id: "writer", label: "Open DraftRoom (Editor & StructureLab)", group: "Write & Markup", run: () => setActiveTab("writer") },
          { id: "folio", label: "Open Folio & SlateMarks Pro", group: "Write & Markup", run: () => setActiveTab("scriptation") },
          { id: "ledger", label: "Open DraftLedger (Revisions & Diff-Transfer)", group: "Write & Markup", run: () => setActiveTab("versions") },
          { id: "slatemarks", label: "Open SlateMarks Studio & VaultBind", group: "Export", run: () => setSlateMarksOpen(true) },
          ...(activeProjectId && versionDetail
            ? [{ id: "vaultbind-modal", label: "Compile 6-Part Bound Script PDF (Nolan Red / Watermark)", group: "Export" as const, run: () => setVaultBindOpen(true) }]
            : []),
          { id: "pulse", label: "Open StoryPulse & Story Forge", group: "Production", run: () => setActiveTab("proofscript") },
          { id: "bible", label: "Open WorldBook & Continuity Matrix", group: "Production", run: () => setActiveTab("bible") },
          { id: "optics", label: "Open OpticStage 3D & MarkStage", group: "Production", run: () => setActiveTab("optics3d") },
          { id: "shots", label: "Open ShotDeck & Kit", group: "Production", run: () => setActiveTab("shotlist") },
          { id: "reports", label: "Open Report File", group: "Export", run: () => setActiveTab("reports") },
        ]}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={[
          { id: "hub", label: "Go to Project Hub", group: "Navigation", onRun: () => { setActiveProjectId(null); refreshHub(); } },
          { id: "folio", label: "Open Folio (Annotations & Lining)", group: "WRITE", onRun: () => setActiveTab("scriptation") },
          { id: "writer", label: "Open DraftRoom (Smart Block Editor)", group: "WRITE", onRun: () => setActiveTab("writer") },
          { id: "ledger", label: "Open DraftLedger (Revisions)", group: "WRITE", onRun: () => setActiveTab("versions") },
          { id: "pulse", label: "Open StoryPulse & Story Forge", group: "ANALYZE", onRun: () => setActiveTab("proofscript") },
          { id: "bible", label: "Open WorldBook", group: "ANALYZE", onRun: () => setActiveTab("bible") },
          { id: "slatemarks", label: "Open SlateMarks Studio (FirstTake & VaultBind)", group: "WRITE", onRun: () => setSlateMarksOpen(true) },
          ...(activeProjectId && versionDetail
            ? [{ id: "vaultbind-modal", label: "Compile 6-Part Bound Script PDF (VaultBind)", group: "WRITE", onRun: () => setVaultBindOpen(true) }]
            : []),
          { id: "reports", label: "Open Report File", group: "ANALYZE", onRun: () => setActiveTab("reports") },
          { id: "optics", label: "Open OpticStage 3D", group: "DIRECT", onRun: () => setActiveTab("optics3d") },
          { id: "shots", label: "Open ShotDeck & Kit", group: "DIRECT", onRun: () => setActiveTab("shotlist") },
          { id: "kino", label: "Open Dr.Screenplay AI Workspace", group: "AI", onRun: () => setActiveTab("kino") },
          { id: "theme", label: `Switch to ${theme === "dark" ? "Light" : "Dark"} Theme`, group: "Preferences", onRun: () => setTheme((prev) => (prev === "dark" ? "light" : "dark")) },
          { id: "sfx", label: sfxEnabled ? "Mute Cinema SFX" : "Enable Cinema SFX", group: "Preferences", onRun: () => { const n = !sfxEnabled; setSfxEnabled(n); setCinemaSfxEnabled(n); if (n) playClapperSnap(); } },
          { id: "llm", label: "Open AI / LLM Engine Settings", group: "AI", onRun: () => setAiKeyModal(true) },
        ]}
      />

      {activeProjectId && versionDetail && (
        <VaultBindExportModal
          open={vaultBindOpen}
          onClose={() => setVaultBindOpen(false)}
          title={activeProject?.title ?? "UNTITLED"}
          writer={activeProject?.director ?? "Director"}
          director={activeProject?.director ?? "Director"}
          logline={activeProject?.logline ?? ""}
          blocks={toDraftBlocks(liveDraftText || versionDetail.version.raw_text)}
        />
      )}

      {/* Floating Draggable 3D Cinema Pet Companion (Visible in Hub & Studio) */}
      <DrScreenplayPetDock
        floating
        streakDays={12}
        dailyProgressPercent={82}
        onOpenKinoTab={activeProjectId ? () => setActiveTab("kino") : undefined}
      />
    </div>
  );
}
