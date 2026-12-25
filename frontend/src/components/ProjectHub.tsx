import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Clapperboard, Cpu, FileUp, Film, Flame, FolderOpen, LayoutGrid, List, Lock, Plus, Trash2, Wand2 } from "lucide-react";
import { api } from "../lib/api";
import { REVISION_COLOR_HEX } from "../lib/optics";
import type { ProjectSummary } from "../lib/types";
import { StoryLabAndVerifyModal, type HubToolTab } from "./StoryLabAndVerifyModal";
import { parseRawTreatment, type TreatmentParseResult } from "../utils/treatmentParser";
import { DirectorFrameHero } from "./DirectorFrameHero";
import { HeroLanding } from "./HeroLanding";
import { blocksToFountain } from "../cinema/cinemaStudioEngine";
import { StudioCustomizerAndGamification } from "./StudioCustomizerAndGamification";
import { STUDIO_TOUR_KEY, StudioTour } from "./StudioTour";
import { WriterProfileModal } from "./WriterProfileModal";
import {
  getDailyWriterGreeting,
  loadWriterProfile,
  saveWriterProfile,
  type WriterLanguage,
  type WriterProfile,
  type WriterRole,
} from "../studio/writerProfileStore";
import {
  captureSupabaseOAuthSession,
  fetchCloudProfile,
  getSupabaseUser,
  signOutSupabaseSession,
  upsertCloudProfile,
} from "../lib/supabaseCloudSync";

interface Props {
  projects: ProjectSummary[];
  onOpenProject: (id: number, initialTab?: "scriptation" | "writer") => void;
  onRefresh: () => Promise<void>;
  onSetLock: boolean;
  externalHubTool?: HubToolTab;
  onChangeHubTool?: (tab: HubToolTab) => void;
  onOpenAiSettings?: () => void;
}

let enteredStudioInTab = false;

export function ProjectHub({
  projects,
  onOpenProject,
  onRefresh,
  onSetLock,
  externalHubTool,
  onChangeHubTool,
  onOpenAiSettings,
}: Props) {
  const { t } = useTranslation();
  const [showCreate, setShowCreate] = useState(false);
  const [localHubTool, setLocalHubTool] = useState<HubToolTab>(null);
  const hubTool = externalHubTool !== undefined ? externalHubTool : localHubTool;
  const setHubTool = onChangeHubTool ?? setLocalHubTool;
  const [showAiStoryModal, setShowAiStoryModal] = useState(false);
  const [storyTitle, setStoryTitle] = useState("");
  const [storyDirector, setStoryDirector] = useState("");
  const [storyText, setStoryText] = useState("");
  const [storyFile, setStoryFile] = useState<File | null>(null);
  const [targetFormat, setTargetFormat] = useState("indie_feature");
  const [targetAudience, setTargetAudience] = useState("Pan-Indian / Regional Theatrical");
  const [createdBlueprint, setCreatedBlueprint] = useState<{
    projectId: number;
    detected_scenes: number;
    recommended_scenes: string;
    act_split: string;
    gripping_note: string;
  } | null>(null);
  const [title, setTitle] = useState("");
  const [director, setDirector] = useState("");
  const [logline, setLogline] = useState("");
  const [projectStyle, setProjectStyle] = useState("General Cinema");
  const [projectLang, setProjectLang] = useState("en");
  const [initialScript, setInitialScript] = useState("");
  const [freshGuideMode, setFreshGuideMode] = useState<"guided" | "empty">("guided");
  const [createSourceMode, setCreateSourceMode] = useState<"blank" | "upload" | "paste">("blank");
  const [createDocFile, setCreateDocFile] = useState<File | null>(null);
  const [uploadAnalysis, setUploadAnalysis] = useState<Awaited<ReturnType<typeof api.analyzeStoryFile>> | null>(null);
  const [uploadAnalyzing, setUploadAnalyzing] = useState(false);
  const [enrichUpload, setEnrichUpload] = useState(false);
  const [uploadConfirmed, setUploadConfirmed] = useState(false);
  const [createPasteText, setCreatePasteText] = useState("");
  const [stagingParse, setStagingParse] = useState<TreatmentParseResult | null>(null);
  const [showSceneReview, setShowSceneReview] = useState(false);
  const [fieldCoach, setFieldCoach] = useState("Start with your movie's working title — don't worry if it changes later!");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null);
  const [confirmName, setConfirmName] = useState("");
  const [writingStats, setWritingStats] = useState<Awaited<ReturnType<typeof api.getWritingStats>> | null>(null);
  const [engineStatus, setEngineStatus] = useState<Awaited<ReturnType<typeof api.getAiEngineStatus>> | null>(null);
  const [engineSample, setEngineSample] = useState<string>("");
  const [testingEngine, setTestingEngine] = useState(false);
  const [showCinemaIntro, setShowCinemaIntro] = useState<boolean>(() => !enteredStudioInTab);
  const [tourOpen, setTourOpen] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(STUDIO_TOUR_KEY) !== "1";
    } catch {
      return false;
    }
  });
  const [slateView, setSlateView] = useState<"grid" | "list" | "folders">("grid");
  const [showHeroLanding, setShowHeroLanding] = useState<boolean>(false);
  const [hubSearch, setHubSearch] = useState("");
  const [customDailyGoal, setCustomDailyGoal] = useState(() => loadWriterProfile().dailyWordGoal || 500);
  const [writerProfile, setWriterProfile] = useState<WriterProfile>(() => loadWriterProfile());
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [cloudStatus, setCloudStatus] = useState<"local" | "connected" | "synced">("local");
  const cloudTokenRef = useState<string | null>(() => captureSupabaseOAuthSession()?.accessToken ?? null)[0];
  const dailyGreeting = getDailyWriterGreeting(writerProfile.displayName);

  useEffect(() => {
    if (!cloudTokenRef) {
      setCloudStatus("local");
      return;
    }
    let cancelled = false;
    setCloudStatus("connected");
    (async () => {
      const user = await getSupabaseUser(cloudTokenRef);
      if (cancelled || !user) {
        if (!cancelled) setCloudStatus("local");
        return;
      }
      const existing = await fetchCloudProfile(cloudTokenRef, user.id);
      if (cancelled) return;
      if (existing && (existing.display_name || existing.role)) {
        const merged = saveWriterProfile({
          displayName: existing.display_name || writerProfile.displayName || user.fullName,
          role: (existing.role as WriterRole) || writerProfile.role,
          preferredLanguage: (existing.preferred_language as WriterLanguage) || writerProfile.preferredLanguage,
          dailyWordGoal: existing.daily_word_goal || writerProfile.dailyWordGoal,
        });
        setWriterProfile(merged);
        setCustomDailyGoal(merged.dailyWordGoal);
        setCloudStatus("synced");
      } else {
        const seededName = writerProfile.displayName || user.fullName;
        const nextLocal = seededName && seededName !== writerProfile.displayName
          ? saveWriterProfile({ displayName: seededName })
          : writerProfile;
        if (nextLocal !== writerProfile) setWriterProfile(nextLocal);
        const ok = await upsertCloudProfile(cloudTokenRef, {
          id: user.id,
          display_name: nextLocal.displayName,
          role: nextLocal.role,
          preferred_language: nextLocal.preferredLanguage,
          daily_word_goal: nextLocal.dailyWordGoal,
        });
        if (!cancelled && ok) setCloudStatus("synced");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cloudTokenRef]);
  const [slateCols, setSlateCols] = useState<2 | 3>(3);

  useEffect(() => {
    api.getWritingStats().then(setWritingStats).catch(() => {});
    api.getAiEngineStatus().then(setEngineStatus).catch(() => {});
  }, [projects.length]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError("");
    try {
      let createdId: number;
      if (createSourceMode === "upload") {
        if (!createDocFile) {
          setError("Please choose a .txt, .md, .pdf, or .docx document to upload.");
          setBusy(false);
          return;
        }
        if (uploadAnalysis && !uploadConfirmed) {
          setError("Please review the detected Action, Dialogue, V.O., Montage & Song cues and check Confirm above.");
          setBusy(false);
          return;
        }
        if (uploadAnalysis) {
          const res = await api.createFromStory({
            title,
            director,
            story_text: uploadAnalysis.preview_text,
            language: projectLang,
          });
          createdId = res.id;
        } else if (stagingParse && stagingParse.scenes.length > 0 && /\.(txt|md)$/i.test(createDocFile.name)) {
          const compiledStory = stagingParse.scenes
            .map((sc) => `${sc.normalizedSlugline}\n${sc.treatmentText}`)
            .join("\n\n");
          const res = await api.createFromStory({
            title,
            director,
            story_text: compiledStory,
            language: projectLang,
          });
          createdId = res.id;
        } else {
          const res = await api.createFromStoryFile(title, director, createDocFile);
          createdId = res.id;
        }
      } else if (createSourceMode === "paste") {
        if (!createPasteText.trim()) {
          setError("Please paste your story or 34-scene treatment text.");
          setBusy(false);
          return;
        }
        const compiledStory =
          stagingParse && stagingParse.scenes.length > 0
            ? stagingParse.scenes.map((sc) => `${sc.normalizedSlugline}\n${sc.treatmentText}`).join("\n\n")
            : createPasteText;
        const res = await api.createFromStory({
          title,
          director,
          story_text: compiledStory,
          language: projectLang,
        });
        createdId = res.id;
      } else {
        // Start Fresh opens truly blank unless the writer explicitly picks a starter template
        const created = await api.createProject({
          title,
          director,
          logline,
          language: projectLang,
          cinema_style: projectStyle,
          initial_screenplay: initialScript.trim(),
        });
        createdId = created.id;
      }
      setShowCreate(false);
      setTitle("");
      setDirector("");
      setLogline("");
      setProjectStyle("General Cinema");
      setProjectLang("en");
      setInitialScript("");
      setFreshGuideMode("guided");
      setCreateDocFile(null);
      setUploadAnalysis(null);
      setUploadConfirmed(false);
      setEnrichUpload(false);
      setCreatePasteText("");
      setCreateSourceMode("blank");
      await onRefresh();
      onOpenProject(createdId, "writer");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateFromStory(e: React.FormEvent) {
    e.preventDefault();
    if (!storyTitle.trim()) return;
    setBusy(true);
    setError("");
    try {
      const created = storyFile
        ? await api.createFromStoryFile(storyTitle, storyDirector, storyFile, targetFormat, targetAudience)
        : await api.createFromStory({
            title: storyTitle,
            director: storyDirector,
            story_text: storyText,
            target_format: targetFormat,
            target_audience: targetAudience,
          });
      setStoryTitle("");
      setStoryDirector("");
      setStoryText("");
      setStoryFile(null);
      await onRefresh();
      if (created.story_blueprint) {
        setCreatedBlueprint({ projectId: created.id, ...created.story_blueprint });
      } else {
        setShowAiStoryModal(false);
        onOpenProject(created.id);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSeedSample() {
    setBusy(true);
    setError("");
    try {
      const created = await api.seedDemo();
      await onRefresh();
      onOpenProject(created.id);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function openDeleteModal(p: ProjectSummary) {
    try {
      const detailed = await api.getProject(p.id);
      setDeleteTarget(detailed);
      setConfirmName("");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await api.deleteProject(deleteTarget.id, deleteTarget.title);
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const nonZeroCounts = deleteTarget?.counts
    ? Object.entries(deleteTarget.counts).filter(([, count]) => count > 0)
    : [];

  if (showCinemaIntro) {
    return (
      <DirectorFrameHero
        onEnterStudio={() => {
          enteredStudioInTab = true;
          setShowCinemaIntro(false);
        }}
      />
    );
  }

  if (showHeroLanding) {
    return (
      <HeroLanding
        logoSrc="/logo-dark.png"
        onReplayIntro={() => setShowCinemaIntro(true)}
        onCompleteWizard={async (res) => {
          setBusy(true);
          setError("");
          try {
            const langCode =
              res.language === "Tamil" ? "ta" : res.language === "Tanglish" ? "tanglish" : "en";
            const fountain = blocksToFountain(
              res.blocks.map((b) => ({ type: b.kind, text: b.text })),
            );
            const created = await api.createProject({
              title: res.title,
              director: "Writer",
              logline: res.logline,
              language: langCode,
              cinema_style: res.genre,
              initial_screenplay: fountain,
            });
            if (typeof window !== "undefined") {
              window.localStorage.setItem("dr_screenplay_editor_mode", "beginner");
            }
            enteredStudioInTab = true;
            setShowHeroLanding(false);
            await onRefresh();
            onOpenProject(created.id, "writer");
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
        onStartGuided={() => {
          enteredStudioInTab = true;
          setShowHeroLanding(false);
          setCreateSourceMode("blank");
          setFreshGuideMode("guided");
          setShowCreate(true);
        }}
        onStartBlank={() => {
          enteredStudioInTab = true;
          setShowHeroLanding(false);
        }}
        onUploadExisting={() => {
          enteredStudioInTab = true;
          setShowHeroLanding(false);
          setCreateSourceMode("upload");
          setShowCreate(true);
        }}
      />
    );
  }

  function handleCardSpotlight(e: React.PointerEvent<HTMLElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-8">
      <StudioTour open={tourOpen} onClose={() => setTourOpen(false)} />
      <WriterProfileModal
        open={profileModalOpen}
        profile={writerProfile}
        cloudConnected={Boolean(cloudTokenRef)}
        onSignOutCloud={() => {
          signOutSupabaseSession();
          setCloudStatus("local");
          window.location.reload();
        }}
        onClose={() => setProfileModalOpen(false)}
        onSave={async (patch) => {
          const updated = saveWriterProfile(patch);
          setWriterProfile(updated);
          setCustomDailyGoal(updated.dailyWordGoal);
          if (cloudTokenRef) {
            try {
              const payload = JSON.parse(atob(cloudTokenRef.split(".")[1] || "{}")) as { sub?: string };
              if (payload.sub) {
                const ok = await upsertCloudProfile(cloudTokenRef, {
                  id: payload.sub,
                  display_name: updated.displayName,
                  role: updated.role,
                  preferred_language: updated.preferredLanguage,
                  daily_word_goal: updated.dailyWordGoal,
                });
                if (ok) setCloudStatus("synced");
              }
            } catch {
              // Keep local save intact if token expired or offline
            }
          }
        }}
      />

      {/* Top Bar Links */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-[11px] text-[var(--text-secondary)]">
        <span className="font-mono uppercase tracking-[0.2em] text-[var(--accent-gold)]">
          Dr.Screenplay · Production Vault
        </span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setTourOpen(true)}
            className="underline-offset-4 hover:text-[var(--accent-teal)] hover:underline"
          >
            Guide Tour
          </button>
          <button
            type="button"
            onClick={() => setShowHeroLanding(true)}
            className="underline-offset-4 hover:text-[var(--accent-gold)] hover:underline"
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => setShowCinemaIntro(true)}
            className="underline-offset-4 hover:text-[var(--accent-gold)] hover:underline"
          >
            ▶ Studio Intro
          </button>
          <a
            href="/promo.html"
            target="_blank"
            rel="noreferrer"
            className="underline-offset-4 hover:text-[var(--accent-teal)] hover:underline"
          >
            Showcase ↗
          </a>
        </div>
      </div>

      {/* Personalized Time-of-Day Writer Welcome & Daily Craft Quote */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3.5 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {dailyGreeting.headline}
            </h2>
            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] uppercase text-[var(--accent-gold)]">
              {writerProfile.role}
            </span>
            {cloudStatus !== "local" && (
              <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-emerald-500">
                {cloudStatus === "synced" ? "Cloud Synced ✓" : "Google Connected"}
              </span>
            )}
          </div>
          <p className="font-script text-xs text-[var(--text-secondary)]">“{dailyGreeting.quote}”</p>
          <p className="font-mono text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">
            {dailyGreeting.craftNote}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setProfileModalOpen(true)}
          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--text-primary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
        >
          {writerProfile.displayName ? "Edit Profile" : "Set Your Name"}
        </button>
      </div>

      {/* Zero-Hidden-Options 3-Card Creation Dock */}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          data-tour="dock-fresh"
          disabled={busy || onSetLock}
          onPointerMove={handleCardSpotlight}
          onClick={() => {
            setCreateSourceMode("blank");
            setInitialScript("");
            setFreshGuideMode("guided");
            setShowCreate(true);
          }}
          className="apple-rim cinema-tactile-card rounded-xl border border-[var(--accent-gold)]/40 bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-gold)] disabled:opacity-50"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-gold)]">01 · Guided</span>
            <Plus className="h-4 w-4 text-[var(--accent-gold)]" />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">Start Fresh Script</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Learn WGA format step-by-step with 1-click scene starters.
          </p>
        </button>

        <button
          type="button"
          data-tour="dock-upload"
          disabled={busy || onSetLock}
          onPointerMove={handleCardSpotlight}
          onClick={() => {
            setCreateSourceMode("upload");
            setShowCreate(true);
          }}
          className="apple-rim cinema-tactile-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[var(--accent-teal)] disabled:opacity-50"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent-teal)]">02 · Import</span>
            <FileUp className="h-4 w-4 text-[var(--accent-teal)]" />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">Upload Script / Story</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Drop .pdf, .docx, .fdx, .fountain, or .txt to auto-structure scenes.
          </p>
        </button>

        <button
          type="button"
          data-tour="dock-forge"
          disabled={busy || onSetLock}
          onPointerMove={handleCardSpotlight}
          onClick={() => setShowAiStoryModal(true)}
          className="apple-rim cinema-tactile-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-left hover:border-[#D97757] disabled:opacity-50"
        >
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#D97757]">03 · Generate</span>
            <Wand2 className="h-4 w-4 text-[#D97757]" />
          </div>
          <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">AI Story Forge</p>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Expand a 1-paragraph idea into scenes, cast &amp; beats.
          </p>
        </button>
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <h1 className="font-cinema text-[var(--text-2xl)] font-bold tracking-tight">{t("hub.heading")}</h1>
          <p className="mt-1 text-[var(--text-sm)] text-[var(--text-muted)]">{t("hub.subheading")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || onSetLock}
            onClick={handleSeedSample}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-[var(--text-xs)] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <Film className="h-3.5 w-3.5" />
            {t("hub.loadSample")}
          </button>
          <button
            type="button"
            disabled={busy || onSetLock}
            onClick={() => setShowCreate(true)}
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[var(--text-xs)] disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("hub.newProject")}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-[var(--text-sm)] text-red-300">
          {error}
        </div>
      )}

      <div className="mb-5 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <Flame className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
            Your Writing · {projects.length} Productions · {projects.reduce((acc, p) => acc + (p.scene_count ?? 0), 0)} Scenes
          </span>
          {engineStatus && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[var(--text-secondary)]">
                <Cpu className="h-3 w-3 text-[var(--accent-sky)]" />
                AI Engine: <strong className="text-[var(--text-primary)]">{engineStatus.active_engine}</strong>
              </span>
              <button
                type="button"
                disabled={testingEngine}
                onClick={async () => {
                  setTestingEngine(true);
                  try {
                    const res = await api.testAiEngine({});
                    setEngineSample(`${res.engine} (${res.latency_ms}ms): ${res.sample_output}`);
                  } finally {
                    setTestingEngine(false);
                  }
                }}
                className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 font-semibold hover:border-[var(--accent-amber)]"
              >
                {testingEngine ? "Testing..." : "Test AI Engine"}
              </button>
              {onOpenAiSettings && (
                <button
                  type="button"
                  onClick={onOpenAiSettings}
                  className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 font-semibold text-[var(--accent-amber)] hover:border-[var(--accent-amber)]"
                >
                  Gemini / Ollama Setup
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
            <span className="font-cinema text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Current Streak</span>
            <p className="mt-1 font-cinema text-lg font-bold text-[var(--accent-amber)]">
              {writingStats ? `${writingStats.current_streak}D` : "0D"}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Consecutive writing days</p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
            <span className="font-cinema text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Today</span>
            <p className="mt-1 font-cinema text-lg font-bold text-[var(--text-primary)]">
              {writingStats ? `${writingStats.today_words} / ${customDailyGoal}` : `0 / ${customDailyGoal}`}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Daily word target</p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
            <span className="font-cinema text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">This Week</span>
            <p className="mt-1 font-cinema text-lg font-bold text-[var(--accent-teal)]">
              {writingStats ? `${writingStats.week_words} words` : "0 words"}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Last 7 days</p>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
            <span className="font-cinema text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">All-Time Words</span>
            <p className="mt-1 font-cinema text-lg font-bold text-[var(--accent-sky)]">
              {writingStats ? writingStats.all_time_words : 0}
            </p>
            <p className="text-[11px] text-[var(--text-muted)]">Tracked across studio</p>
          </div>
        </div>

        {writingStats && writingStats.heatmap.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">Your writing activity (12 weeks)</span>
            <div className="flex flex-wrap gap-1" aria-label="Writing activity heatmap">
              {writingStats.heatmap.map((cell) => {
                const bg =
                  cell.words >= 500
                    ? "bg-emerald-400"
                    : cell.words >= 200
                      ? "bg-emerald-600/80"
                      : cell.words > 0
                        ? "bg-emerald-900"
                        : "bg-[var(--bg-elevated)]";
                return (
                  <span
                    key={cell.date}
                    title={`${cell.date}: ${cell.words} words`}
                    className={`h-2.5 w-2.5 rounded-[2px] ${bg}`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {engineSample && (
          <div className="rounded-lg border border-[var(--accent-sky)]/30 bg-[var(--bg-canvas)] px-3 py-2 text-[11px] text-[var(--text-secondary)]">
            <strong className="text-[var(--accent-sky)]">Engine Check:</strong> {engineSample}
            {engineStatus && !engineStatus.ollama_available && (
              <span className="ml-2 text-[var(--text-muted)]">
                (Tip: Install Ollama and run <code className="rounded bg-[var(--bg-elevated)] px-1">{engineStatus.setup_command}</code> for offline local LLM)
              </span>
            )}
          </div>
        )}
      </div>

      <div data-tour="hub-gamification">
        <StudioCustomizerAndGamification
        projectCount={projects.length}
        totalScenes={projects.reduce((acc, p) => acc + (p.scene_count ?? 0), 0)}
        todayWords={writingStats?.today_words ?? 0}
        weekWords={writingStats?.week_words ?? 0}
        allTimeWords={writingStats?.all_time_words ?? 0}
        streakDays={writingStats?.current_streak ?? 0}
        onDailyGoalChange={setCustomDailyGoal}
        onColumnsChange={setSlateCols}
        onResumeProject={onOpenProject}
      />
      </div>

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-12 text-center">
          <Clapperboard className="mx-auto mb-3 h-10 w-10 text-[var(--accent-amber)]" />
          <h2 className="text-[var(--text-xl)] font-semibold">{t("hub.emptyTitle")}</h2>
          <p className="mx-auto mt-2 max-w-lg text-[var(--text-sm)] text-[var(--text-muted)]">
            {t("hub.emptyBody")}
          </p>
        </div>
      ) : (
        <div data-tour="hub-slates" className="space-y-4">
          {projects.length > 2 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
              <input
                value={hubSearch}
                onChange={(e) => setHubSearch(e.target.value)}
                placeholder="Filter productions by title, director, or logline..."
                className="w-full max-w-sm bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
              />
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  {projects.filter((p) => {
                    const q = hubSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      p.title.toLowerCase().includes(q) ||
                      (p.director || "").toLowerCase().includes(q) ||
                      (p.logline || "").toLowerCase().includes(q)
                    );
                  }).length}{" "}
                  / {projects.length} SLATES
                </span>
                <div className="inline-flex rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSlateView("grid")}
                    title="Grid View"
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                      slateView === "grid"
                        ? "bg-[var(--accent-gold)] text-[#0A0D12] font-semibold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <LayoutGrid className="h-3 w-3" /> Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlateView("list")}
                    title="Slate List View"
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                      slateView === "list"
                        ? "bg-[var(--accent-gold)] text-[#0A0D12] font-semibold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <List className="h-3 w-3" /> Slate List
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlateView("folders")}
                    title="Stacked Desk Folders View"
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 ${
                      slateView === "folders"
                        ? "bg-[var(--accent-gold)] text-[#0A0D12] font-semibold"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <FolderOpen className="h-3 w-3" /> Desk Folders
                  </button>
                </div>
              </div>
            </div>
          )}
          <div
            className={
              slateView === "list"
                ? "space-y-2"
                : slateView === "folders"
                ? `grid gap-6 pt-3 sm:grid-cols-2 ${slateCols === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3"}`
                : `grid gap-3.5 sm:grid-cols-2 ${slateCols === 2 ? "lg:grid-cols-2" : "lg:grid-cols-3"}`
            }
          >
            {projects
              .filter((p) => {
                const q = hubSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  p.title.toLowerCase().includes(q) ||
                  (p.director || "").toLowerCase().includes(q) ||
                  (p.logline || "").toLowerCase().includes(q)
                );
              })
              .map((p, idx) => {
                const revHex = REVISION_COLOR_HEX[p.current_color ?? "White"] ?? "#f8fafc";
                const sceneFillPct = Math.min(100, Math.round(((p.scene_count ?? 0) / 50) * 100));
                if (slateView === "folders") {
                  return (
                    <div key={p.id} className="group relative pt-5">
                      {/* Protruding Mosby-Style Folder Tab */}
                      <div
                        className="absolute top-0 left-3 inline-flex items-center gap-2 rounded-t-lg border-x border-t border-[#2C3545] bg-[#10151E] px-3 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)] transition-transform duration-200 group-hover:-translate-y-0.5"
                        style={{ borderTopColor: revHex, borderTopWidth: 2 }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: revHex }} />
                        SLATE {String(idx + 1).padStart(2, "0")} · v{p.current_version ?? 1}
                      </div>
                      {/* Stacked Paper Sheet Peeking Behind */}
                      <div
                        aria-hidden="true"
                        className="mx-2 h-2 rounded-t-md border-x border-t border-[#222936] bg-[#151B26] transition-transform duration-200 group-hover:-translate-y-0.5"
                      />
                      {/* Main Folder Body */}
                      <div className="flex flex-col justify-between rounded-b-xl rounded-tr-xl border border-[#2C3545] bg-[var(--bg-surface)] p-5 shadow-[0_14px_30px_rgba(0,0,0,0.45)] transition-[transform,box-shadow,border-color] duration-200 ease-out group-hover:[transform:perspective(900px)_rotateX(1.5deg)_translateY(-4px)] group-hover:border-[#E5A93B]/60 group-hover:shadow-[0_22px_40px_rgba(0,0,0,0.65)]">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="font-cinema text-[var(--text-base)] font-semibold leading-snug tracking-tight group-hover:text-[var(--accent-gold)]">
                              {p.title}
                            </h2>
                            <span className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-2 py-0.5 font-mono text-[10px] text-[#FDB833]">
                              {p.scene_count} SCENES
                            </span>
                          </div>
                          {p.director && (
                            <p className="mt-1 text-[var(--text-xs)] text-[var(--text-muted)]">{p.director}</p>
                          )}
                          {p.logline && (
                            <p className="font-script mt-2 line-clamp-2 text-[var(--text-xs)] leading-relaxed text-[var(--text-secondary)]">
                              {p.logline}
                            </p>
                          )}
                        </div>
                        <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                          <span className="font-mono text-[10px] text-[var(--text-muted)]">
                            {p.current_color || "White"} Stock · {p.locked_count} Locked
                            {(() => {
                              try {
                                const secs = Number(window.localStorage.getItem(`dr_screenplay_project_time_v1:${p.id}`) || 0);
                                if (secs >= 60) return ` · ${Math.floor(secs / 60)}m`;
                                if (secs > 0) return ` · ${secs}s`;
                              } catch {
                                // ignore
                              }
                              return "";
                            })()}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={onSetLock}
                              aria-label={`${t("hub.delete")}: ${p.title}`}
                              onClick={() => openDeleteModal(p)}
                              className="rounded p-1.5 text-[var(--text-muted)] opacity-60 transition hover:text-red-400 group-hover:opacity-100 disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenProject(p.id)}
                              className="pc-btn-primary font-script shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-[var(--text-xs)]"
                            >
                              Open Dossier →
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={p.id}
                    onPointerMove={handleCardSpotlight}
                    className="apple-rim cinema-tactile-card group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 hover:border-[#E5A93B]/60"
                    style={{ borderLeftWidth: 3, borderLeftColor: revHex }}
                  >
                    <div>
                      <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                        <span>SLATE {String(idx + 1).padStart(2, "0")}</span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: revHex }} />
                          {p.current_color || "White"}
                        </span>
                      </div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-cinema text-[var(--text-base)] font-semibold leading-snug tracking-tight transition group-hover:text-[var(--accent-gold)]">
                          {p.title}
                        </h2>
                        {p.current_version && (
                          <span className="font-script shrink-0 rounded bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--text-secondary)]">
                            v{p.current_version} · {p.current_color}
                          </span>
                        )}
                      </div>
                      {p.director && (
                        <p className="mt-1 text-[var(--text-xs)] text-[var(--text-muted)]">{p.director}</p>
                      )}
                      {p.logline && (
                        <p className="font-script mt-2 line-clamp-2 text-[var(--text-xs)] leading-relaxed text-[var(--text-secondary)]">
                          {p.logline}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 space-y-2.5">
                      <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                        <div
                          className="pc-gold-shimmer h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.max(8, sceneFillPct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                        <div className="font-script flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] tabular-nums text-[var(--text-muted)]">
                          <span>{p.version_count} {t("hub.versions")}</span>
                          <span>{p.scene_count} {t("hub.scenes")}</span>
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-3 w-3" /> {p.locked_count}
                          </span>
                          {(() => {
                            try {
                              const secs = Number(window.localStorage.getItem(`dr_screenplay_project_time_v1:${p.id}`) || 0);
                              if (secs >= 60) {
                                return <span className="font-mono text-[10px] text-[#E6B098]">· {Math.floor(secs / 60)}m</span>;
                              }
                              if (secs > 0) {
                                return <span className="font-mono text-[10px] text-[#E6B098]">· {secs}s</span>;
                              }
                            } catch {
                              // ignore
                            }
                            return null;
                          })()}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={onSetLock}
                            aria-label={`${t("hub.delete")}: ${p.title}`}
                            onClick={() => openDeleteModal(p)}
                            className="rounded p-1.5 text-[var(--text-muted)] opacity-60 transition hover:text-red-400 group-hover:opacity-100 disabled:opacity-30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenProject(p.id)}
                            className="pc-btn-primary font-script shrink-0 whitespace-nowrap rounded-md px-3 py-1 text-[var(--text-xs)]"
                          >
                            {t("hub.open")}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <form
            onSubmit={handleCreate}
            className="flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="shrink-0 border-b border-[var(--border-subtle)] px-6 pt-5 pb-3">
              <h2 className="text-[var(--text-xl)] font-bold">{t("hub.newProject")}</h2>
              <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                <strong className="uppercase tracking-wider text-[var(--accent-amber)]">Kino Step Guide: </strong>
                {fieldCoach}
              </div>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <label className="block">
                <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">{t("hub.projectTitle")}</span>
                <input
                  required
                  value={title}
                  onFocus={() => setFieldCoach("Title: Give your script a crisp working title so it stays organized in your hub.")}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                />
              </label>
              <label className="block">
                <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">{t("hub.director")}</span>
                <input
                  value={director}
                  onFocus={() => setFieldCoach("Director / Writer: Appears on your Title Page, Watermarked PDFs, and SHA-256 Draft Seal.")}
                  onChange={(e) => setDirector(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                />
              </label>
              <div className="space-y-2">
                <span className="block text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">
                  How do you want to start?
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setCreateSourceMode("blank");
                      setFieldCoach("Fresh Mode: Start clean with zero pre-written script. Kino's Guided Workshop will teach you WGA formatting as you type!");
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      createSourceMode === "blank"
                        ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="block text-xs font-bold">1. Start Completely Fresh</span>
                    <span className="mt-0.5 block text-[10px] opacity-80">
                      Guided first-timer workshop or empty blank sheet
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (createSourceMode === "blank") setCreateSourceMode("paste");
                      setFieldCoach("Existing Story / Script: Paste your story, treatment, or Fountain text — or upload .pdf / .docx / .txt.");
                    }}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      createSourceMode !== "blank"
                        ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="block text-xs font-bold">2. Work on Story / Script</span>
                    <span className="mt-0.5 block text-[10px] opacity-80">
                      Paste treatment/Fountain or upload .pdf / .docx / .txt
                    </span>
                  </button>
                </div>

                {createSourceMode !== "blank" && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(
                      [
                        ["paste", "Paste Story / Treatment / Fountain"],
                        ["upload", "Upload Docs (.pdf/.docx/.fdx/.fountain/.txt)"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCreateSourceMode(mode)}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                          createSourceMode === mode
                            ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                            : "border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <label className="block">
                <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">{t("hub.logline")}</span>
                <input
                  value={logline}
                  onFocus={() => setFieldCoach("Logline: 1 sentence = Protagonist + Goal + Obstacle + Ticking Clock (e.g. 'An ex-cop has 4 hours...').")}
                  onChange={(e) => setLogline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">Cinema Style</span>
                  <select
                    aria-label="Cinema Style"
                    value={projectStyle}
                    onFocus={() => setFieldCoach("Cinema Style: Tunes Kino, Folio & StoryPulse to Tamil Commercial, Indie Noir, Hollywood, or Pan-Indian pacing.")}
                    onChange={(e) => setProjectStyle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                  >
                    <option value="General Cinema">General Cinema</option>
                    <option value="Tamil / South Indian Commercial">Tamil / South Indian Commercial</option>
                    <option value="Tamil / Indian Indie & Neo-Noir">Tamil / Indian Indie &amp; Neo-Noir</option>
                    <option value="Hollywood Thriller / Drama">Hollywood Thriller / Drama</option>
                    <option value="Pan-Indian Mass / Action">Pan-Indian Mass / Action</option>
                    <option value="OTT Crime / Mystery Series">OTT Crime / Mystery Series</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">Language Mix</span>
                  <select
                    aria-label="Language Mix"
                    value={projectLang}
                    onChange={(e) => setProjectLang(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                  >
                    <option value="en">English Only</option>
                    <option value="ta">Tamil Unicode (தமிழ்)</option>
                    <option value="tanglish">Tanglish + English</option>
                    <option value="mix">Bilingual Mix (EN + TA)</option>
                  </select>
                </label>
              </div>
              {createSourceMode === "blank" && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-gold)]">
                      Fresh Start Mode — Learn While Writing
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setFreshGuideMode("guided")}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                          freshGuideMode === "guided"
                            ? "border-[var(--accent-teal)] bg-[var(--accent-teal)]/15 text-[var(--accent-teal)]"
                            : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        Kino Guided (Recommended)
                      </button>
                      <button
                        type="button"
                        onClick={() => setFreshGuideMode("empty")}
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                          freshGuideMode === "empty"
                            ? "border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--accent-gold)]"
                            : "border-[var(--border-hairline)] text-[var(--text-secondary)]"
                        }`}
                      >
                        Empty Blank Sheet
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    {freshGuideMode === "guided"
                      ? "Opens a truly blank DraftRoom page with a step-by-step coach guiding you from Title → Scene Heading → Action → Dialogue → Transition → AI Co-Write."
                      : "Opens a clean blank screenplay canvas with Tab/Enter WGA formatting and AI ready whenever you ask."}
                  </p>
                  <div className="grid grid-cols-4 gap-1.5 pt-0.5 text-[10px]">
                    <div className="rounded-lg border border-[#2C2C2E] bg-[#161618] p-2">
                      <span className="block font-bold text-[#FDB833]">1. SCENE</span>
                      <span className="text-[#A1A1AA]">INT./EXT.</span>
                    </div>
                    <div className="rounded-lg border border-[#2C2C2E] bg-[#161618] p-2">
                      <span className="block font-bold text-[#F5F5F7]">2. ACTION</span>
                      <span className="text-[#A1A1AA]">Camera sees</span>
                    </div>
                    <div className="rounded-lg border border-[#2C2C2E] bg-[#161618] p-2">
                      <span className="block font-bold text-[#F5F5F7]">3. DIALOGUE</span>
                      <span className="text-[#A1A1AA]">NAME + line</span>
                    </div>
                    <div className="rounded-lg border border-[#2C2C2E] bg-[#161618] p-2">
                      <span className="block font-bold text-[#D4D4D8]">4. TRANSITION</span>
                      <span className="text-[#A1A1AA]">CUT TO:</span>
                    </div>
                  </div>
                </div>
              )}

              {createSourceMode === "upload" && (
                <div className="space-y-3">
                  <label className="block rounded-xl border border-dashed border-[var(--accent-teal)]/60 bg-[var(--bg-canvas)] p-4 text-center">
                    <span className="block text-[var(--text-xs)] font-semibold text-[var(--accent-teal)]">
                      Upload Story / Screenplay (.txt, .md, .fountain, .pdf, .docx)
                    </span>
                    <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                      Dr.Screenplay reads your file first, checks Action, Dialogue, V.O., Montages &amp; Song Placements, and asks for your confirmation before creating the project.
                    </span>
                    <input
                      type="file"
                      accept=".txt,.md,.fountain,.pdf,.docx"
                      onChange={async (e) => {
                        const f = e.target.files?.[0] ?? null;
                        setCreateDocFile(f);
                        setUploadAnalysis(null);
                        setUploadConfirmed(false);
                        setError("");
                        if (!f) return;
                        setUploadAnalyzing(true);
                        try {
                          const analysis = await api.analyzeStoryFile(f, enrichUpload, projectStyle);
                          setUploadAnalysis(analysis);
                          if (!title.trim() && analysis.title_guess) setTitle(analysis.title_guess);
                          if (!logline.trim() && analysis.logline_guess) setLogline(analysis.logline_guess);
                        } catch (err) {
                          setError((err as Error).message);
                        } finally {
                          setUploadAnalyzing(false);
                        }
                      }}
                      className="mt-3 block w-full text-xs text-[var(--text-secondary)]"
                    />
                  </label>

                  {uploadAnalyzing && (
                    <div className="rounded-lg border border-[var(--accent-teal)]/40 bg-[var(--bg-canvas)] p-3 text-center text-xs text-[var(--accent-teal)]">
                      Reading script &amp; analyzing Action, Dialogue, V.O., Montages, and Song Placements...
                    </div>
                  )}

                  {uploadAnalysis && !uploadAnalyzing && (
                    <div className="rounded-xl border border-[var(--accent-gold)]/50 bg-[var(--bg-canvas)] p-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--accent-gold)]">
                          Script Read Complete · {uploadAnalysis.filename}
                        </span>
                        <span className="font-mono text-[10px] text-[var(--accent-teal)]">
                          {uploadAnalysis.is_formatted_screenplay ? "WGA FORMAT DETECTED" : "TREATMENT / PROSE CONVERTED"}
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1.5 font-mono text-[10px] sm:grid-cols-7">
                        {[
                          ["Scenes", uploadAnalysis.stats.scenes],
                          ["Cast", uploadAnalysis.stats.characters],
                          ["Action", uploadAnalysis.stats.actions],
                          ["Dialogue", uploadAnalysis.stats.dialogues],
                          ["V.O./O.S.", uploadAnalysis.stats.vo_cues],
                          ["Montages", uploadAnalysis.stats.montages],
                          ["Songs", uploadAnalysis.stats.songs],
                        ].map(([lbl, val]) => (
                          <div key={String(lbl)} className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-center">
                            <div className="text-[9px] text-[var(--text-muted)]">{lbl}</div>
                            <div className="font-bold text-[var(--text-primary)]">{val}</div>
                          </div>
                        ))}
                      </div>

                      <label className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                        <input
                          type="checkbox"
                          checked={enrichUpload}
                          onChange={async (e) => {
                            const nextEnrich = e.target.checked;
                            setEnrichUpload(nextEnrich);
                            if (!createDocFile) return;
                            setUploadAnalyzing(true);
                            try {
                              const nextAnalysis = await api.analyzeStoryFile(createDocFile, nextEnrich, projectStyle);
                              setUploadAnalysis(nextAnalysis);
                            } finally {
                              setUploadAnalyzing(false);
                            }
                          }}
                        />
                        Auto-generate missing Action, Dialogue, V.O., Montage &amp; Song Placement cues
                      </label>

                      {uploadAnalysis.enrichment_notes.length > 0 && (
                        <div className="rounded border border-[var(--accent-teal)]/40 bg-[var(--accent-teal)]/10 px-2.5 py-1 text-[10px] text-[var(--accent-teal)]">
                          Enriched: {uploadAnalysis.enrichment_notes.join(" · ")}
                        </div>
                      )}

                      <pre className="max-h-28 overflow-y-auto rounded border border-[var(--border-hairline)] bg-[#06080B] p-2 font-mono text-[10px] text-[#CBD5E1] whitespace-pre-wrap">
                        {uploadAnalysis.preview_text.slice(0, 900)}
                      </pre>

                      <label className="flex items-center gap-2 rounded-lg border border-[var(--accent-gold)]/40 bg-[var(--accent-gold)]/10 px-3 py-2 text-[11px] font-semibold text-[var(--accent-gold)]">
                        <input
                          type="checkbox"
                          checked={uploadConfirmed}
                          onChange={(e) => setUploadConfirmed(e.target.checked)}
                        />
                        Confirm detected script breakdown &amp; elements to create project
                      </label>
                    </div>
                  )}
                </div>
              )}

              {createSourceMode === "paste" && (
                <label className="block">
                  <span className="text-[var(--text-xs)] font-medium text-[var(--text-secondary)]">
                    Paste Story or Multi-Scene Treatment (EN / Tamil / Tanglish)
                  </span>
                  <textarea
                    rows={5}
                    value={createPasteText}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCreatePasteText(val);
                      if (val.trim().length > 20) {
                        const parsed = parseRawTreatment(val);
                        setStagingParse(parsed);
                      } else {
                        setStagingParse(null);
                      }
                    }}
                    placeholder={"SC 1. EXT. KOVIL - DAY...\nSC 2. INT. BAR - NIGHT..."}
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                  />
                </label>
              )}

              {createSourceMode !== "blank" && stagingParse && stagingParse.scenes.length > 0 && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--accent-gold)]">
                      Detected {stagingParse.scenes.length} Scenes
                      {stagingParse.warnings.length > 0 ? " · Review Suggested" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSceneReview((v) => !v)}
                      className="text-[11px] font-semibold text-[var(--accent-teal)] underline"
                    >
                      {showSceneReview ? "Hide Scene Review" : "Review Detected Scenes"}
                    </button>
                  </div>
                  {stagingParse.warnings.length > 0 && (
                    <p className="mt-1 text-[11px] text-amber-400">{stagingParse.warnings[0]}</p>
                  )}
                  {showSceneReview && (
                    <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {stagingParse.scenes.map((sc, idx) => (
                        <div key={sc.id} className="flex items-center gap-2 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1">
                          <span className="w-6 shrink-0 text-[10px] font-bold text-[var(--accent-gold)]">#{sc.sceneNumber}</span>
                          <input
                            value={sc.normalizedSlugline}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setStagingParse((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      scenes: prev.scenes.map((item, j) =>
                                        j === idx ? { ...item, normalizedSlugline: nextVal } : item
                                      ),
                                    }
                                  : null
                              );
                            }}
                            className="min-w-0 flex-1 bg-transparent font-mono text-[11px] outline-none"
                          />
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setStagingParse((prev) => {
                                  if (!prev) return null;
                                  const next = [...prev.scenes];
                                  next[idx - 1] = {
                                    ...next[idx - 1],
                                    treatmentText: `${next[idx - 1].treatmentText}\n${next[idx].treatmentText}`.trim(),
                                  };
                                  next.splice(idx, 1);
                                  return {
                                    ...prev,
                                    scenes: next.map((item, k) => ({ ...item, sceneNumber: k + 1 })),
                                  };
                                });
                              }}
                              className="shrink-0 rounded border border-[var(--border-hairline)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)] hover:text-[var(--accent-gold)]"
                            >
                              Merge ↑
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div className="flex shrink-0 justify-end gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3.5">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-[var(--text-sm)]"
              >
                {t("hub.cancel")}
              </button>
              <button type="submit" disabled={busy} className="pc-btn-primary rounded-lg px-4 py-2 text-[var(--text-sm)]">
                {busy ? "Creating..." : createSourceMode === "blank" ? t("hub.create") : "Convert & Create Project"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showAiStoryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleCreateFromStory}
            className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="shrink-0 border-b border-[var(--border-subtle)] px-6 pt-5 pb-3">
              <h2 className="inline-flex items-center gap-2 text-[var(--text-xl)] font-bold">
                <Wand2 className="h-5 w-5 text-[var(--accent-amber)]" />
                {t("hub.aiFromStoryTitle")}
              </h2>
              <p className="mt-1 text-[var(--text-xs)] text-[var(--text-muted)]">{t("hub.aiFromStoryDesc")}</p>
            </div>
            <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  required
                  value={storyTitle}
                  onChange={(e) => setStoryTitle(e.target.value)}
                  placeholder={t("hub.projectTitle")}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                />
                <input
                  value={storyDirector}
                  onChange={(e) => setStoryDirector(e.target.value)}
                  placeholder={t("hub.director")}
                  className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-[var(--text-xs)]">
                  <span className="font-semibold text-[var(--text-muted)]">Target Film Format (Scene Count)</span>
                  <select
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-xs)]"
                  >
                    <option value="indie_feature">Indie / OTT Feature (42–55 scenes)</option>
                    <option value="commercial_feature">Commercial Theatrical Feature (58–72 scenes)</option>
                    <option value="short_film">Short Film / Festival (10–18 scenes)</option>
                  </select>
                </label>
                <label className="block text-[var(--text-xs)]">
                  <span className="font-semibold text-[var(--text-muted)]">Target Audience &amp; Market</span>
                  <select
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-xs)]"
                  >
                    <option value="Pan-Indian / Regional Theatrical">Pan-Indian / Regional Theatrical</option>
                    <option value="Global OTT Thriller">Global OTT Thriller</option>
                    <option value="Youth & Multiplex">Youth &amp; Multiplex</option>
                    <option value="Family Drama">Family Drama</option>
                  </select>
                </label>
              </div>
              <label className="group flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-3 text-[var(--text-xs)] transition hover:border-[var(--accent-gold)]">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent-gold)]">
                    <FileUp className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">{t("hub.aiUploadStoryFile")}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">
                      {storyFile ? storyFile.name : "Choose .txt, .md, .pdf, .docx, or .fdx story file..."}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] group-hover:border-[var(--accent-gold)] group-hover:text-[var(--accent-gold)]">
                  {storyFile ? "Change" : "Browse"}
                </span>
                <input
                  type="file"
                  accept=".txt,.md,.pdf,.docx,.fdx"
                  onChange={(e) => setStoryFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
              {!storyFile && !createdBlueprint && (
                <textarea
                  required
                  rows={6}
                  value={storyText}
                  onChange={(e) => setStoryText(e.target.value)}
                  placeholder='Write or paste your story in English, Tamil, or Tanglish... e.g. Rain hits the coastal station. Arjun asks: "Did the last ferry leave?"'
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-[var(--text-sm)]"
                />
              )}
              {createdBlueprint && (
                <div className="space-y-2 rounded-xl border border-[var(--accent-amber)]/50 bg-[var(--bg-canvas)] p-4 text-[var(--text-xs)]">
                  <span className="font-bold uppercase tracking-wider text-[var(--accent-amber)]">
                    AI Story Blueprint — Gripping Movie Pacing Plan
                  </span>
                  <p className="text-[var(--text-primary)]">{createdBlueprint.gripping_note}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded bg-[var(--bg-surface)] p-2.5">
                      <span className="text-[var(--text-muted)]">Detected vs. Recommended</span>
                      <p className="font-bold text-[var(--accent-sky)]">
                        {createdBlueprint.detected_scenes} detected → {createdBlueprint.recommended_scenes}
                      </p>
                    </div>
                    <div className="rounded bg-[var(--bg-surface)] p-2.5">
                      <span className="text-[var(--text-muted)]">Structure Split</span>
                      <p className="font-semibold text-[var(--text-primary)]">{createdBlueprint.act_split}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const pid = createdBlueprint.projectId;
                      setCreatedBlueprint(null);
                      setShowAiStoryModal(false);
                      onOpenProject(pid);
                    }}
                    className="pc-btn-primary mt-2 w-full rounded-lg py-2 font-semibold"
                  >
                    Open Studio with This Screenplay →
                  </button>
                </div>
              )}
            </div>
            <div className="flex shrink-0 justify-end gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-3.5">
              <button
                type="button"
                onClick={() => {
                  setShowAiStoryModal(false);
                  setStoryFile(null);
                }}
                className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-[var(--text-sm)]"
              >
                {t("hub.cancel")}
              </button>
              <button type="submit" disabled={busy} className="pc-btn-primary rounded-lg px-4 py-2 text-[var(--text-sm)]">
                {t("hub.aiBuildProduction")}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md rounded-2xl border border-red-500/50 bg-[var(--bg-surface)] p-6 shadow-2xl">
            <h2 className="text-[var(--text-xl)] font-bold text-red-400">{t("hub.deleteConfirmTitle")}</h2>
            <p className="mt-2 text-[var(--text-sm)] text-[var(--text-secondary)]">{t("hub.deleteConfirmWarn")}</p>
            {nonZeroCounts.length > 0 && (
              <ul className="mt-3 grid grid-cols-2 gap-1.5 rounded-lg bg-[var(--bg-canvas)] p-3 text-[var(--text-xs)]">
                {nonZeroCounts.map(([k, v]) => (
                  <li key={k} className="flex justify-between">
                    <span className="capitalize text-[var(--text-muted)]">{k.replace("_", " ")}</span>
                    <span className="font-semibold">{v}</span>
                  </li>
                ))}
              </ul>
            )}
            <label className="mt-4 block">
              <div className="flex items-center justify-between gap-2 text-[var(--text-xs)] text-[var(--text-secondary)]">
                <span>
                  {t("hub.deleteTypePrompt")} <strong>{deleteTarget.title}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmName(deleteTarget.title)}
                  className="shrink-0 rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-gold)] hover:border-[var(--accent-gold)]"
                >
                  Fill title
                </button>
              </div>
              <input
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={deleteTarget.title}
                className="mt-1.5 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-[var(--text-sm)]"
              />
              {confirmName.length > 0 &&
                confirmName.replace(/\s+/g, "").toLowerCase() !==
                  deleteTarget.title.replace(/\s+/g, "").toLowerCase() && (
                  <p className="mt-1 text-[11px] text-amber-400">
                    Type &ldquo;{deleteTarget.title}&rdquo; (or click Fill title) to enable Delete.
                  </p>
                )}
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-[var(--text-sm)]"
              >
                {t("hub.cancel")}
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  confirmName.replace(/\s+/g, "").toLowerCase() !==
                    deleteTarget.title.replace(/\s+/g, "").toLowerCase()
                }
                onClick={confirmDelete}
                className="pc-btn-danger rounded-lg px-4 py-2 text-[var(--text-sm)] disabled:opacity-40"
              >
                {t("hub.deleteButton")}
              </button>
            </div>
          </div>
        </div>
      )}

      <StoryLabAndVerifyModal activeTab={hubTool} onClose={() => setHubTool(null)} />
    </div>
  );
}
