import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarDays,
  Download,
  FileDown,
  FilePlus2,
  FileText,
  GraduationCap,
  HelpCircle,
  LayoutGrid,
  Maximize2,
  Minimize2,
  PenLine,
  Play,
  Plus,
  Save,
  Sparkles,
  Square,
  Tag,
  Trash2,
  Users,
  Wallet,
  Wand2,
  X,
} from "lucide-react";
import { api } from "../lib/api";
import { StoryCanvasBeats } from "./StoryCanvasBeats";
import { CodeFirstDoctorPanel } from "./CodeFirstDoctorPanel";
import { runCodeFirstScriptDoctor } from "../studio/codeFirstScriptDoctor";
import { SCRIPT_LANG_OPTIONS, transliterateLastWord, type ScriptLangMode } from "../lib/phonetic";
import type { BeatCard, BreakdownElement, CharacterItem, SceneItem, ScreenplayVersion } from "../lib/types";
import { AiCopilotPanel } from "./AiCopilotPanel";
import { AiDirectorPanel } from "./AiDirectorPanel";
import { BoundScriptModal } from "./BoundScriptModal";
import { CraftAndStructureLab } from "./CraftAndStructureLab";
import { GuidedScriptCoach } from "./GuidedScriptCoach";
import { AtmospherePill, SceneAtmosphereStage, type SceneMood } from "./SceneAtmosphereStage";
import { SmartBlockScreenplayEditor } from "./SmartBlockScreenplayEditor";
import { BeginnerHighlightEditor } from "./BeginnerHighlightEditor";
import { ShotDeckStripboard } from "./ShotDeckStripboard";
import { ShootBudgetEstimator } from "./ShootBudgetEstimator";
import { StructureLabTab } from "./StructureLabTab";
import { GuidedDraftStudio } from "./GuidedDraftStudio";
import { blocksToFountain, parseFountainToBlocks } from "../cinema/cinemaStudioEngine";
import type { DraftBlock } from "../studio/scriptCraftEngine";
import { scanCrewElements, type ScriptBlockItem } from "../studio/slateMarksEngine";
import { loadStudioPrefs, saveStudioPrefs, subscribeStudioPrefs } from "../studio/retentionStore";
import { buildAutoStripboard } from "../studio/stripboardEngine";
import { WritingGamificationHud } from "./WritingGamificationHud";
import { DraftRoomTaskTour, DRAFTROOM_TOUR_KEY } from "./DraftRoomTaskTour";
import { ScreenplayAcademyModal } from "./ScreenplayAcademyModal";
import { playTypewriterTick } from "../lib/cinemaSfx";
import { usePetReaction } from "./DrScreenplayPetDock";

interface Props {
  projectId: number;
  projectTitle?: string;
  version: ScreenplayVersion;
  scenes: SceneItem[];
  characters: CharacterItem[];
  geminiKey: string;
  weakSpotTask?: { area: string; finding: string; fix: string } | null;
  onClearWeakSpot?: () => void;
  onLiveTextChange?: (text: string) => void;
  externalFixText?: string | null;
  onConsumeExternalFix?: () => void;
  onRefresh: (newVersionId?: number) => Promise<void>;
  onSetLock: boolean;
}

const ELEMENT_SNIPPETS: Array<{ id: string; label: string; insert: string }> = [
  { id: "heading", label: "Scene Heading", insert: "\nINT. LOCATION - NIGHT\n" },
  { id: "action", label: "Action", insert: "\nAction description unfolds across the room.\n" },
  { id: "character", label: "Character", insert: "\nCHARACTER\n" },
  { id: "paren", label: "Parenthetical", insert: "(quietly)\n" },
  { id: "dialogue", label: "Dialogue", insert: "Spoken dialogue line.\n" },
  { id: "transition", label: "Transition", insert: "\nCUT TO:\n" },
  { id: "shot", label: "Shot", insert: "\nCLOSE ON:\n" },
  { id: "act", label: "Act", insert: "\n# ACT I\n" },
  { id: "note", label: "Note", insert: "\n[[Writer note: clarify motivation]]\n" },
  { id: "synopsis", label: "Synopsis", insert: "\n= Scene synopsis summary\n" },
  { id: "pagebreak", label: "Page Break", insert: "\n===\n" },
];

const BREAKDOWN_CATEGORIES: Array<{ name: string; color: string }> = [
  { name: "Props", color: "#a855f7" },
  { name: "Wardrobe", color: "#f472b6" },
  { name: "VFX / Rain / Weather", color: "#38bdf8" },
  { name: "Vehicles", color: "#f59e0b" },
  { name: "Sound / Music", color: "#34d399" },
  { name: "Stunts / Action", color: "#ef4444" },
];

export function WriterAndBeatStudio({
  projectId,
  projectTitle,
  version,
  scenes,
  characters,
  geminiKey,
  weakSpotTask,
  onClearWeakSpot,
  onLiveTextChange,
  externalFixText,
  onConsumeExternalFix,
  onRefresh,
  onSetLock,
}: Props) {
  const { t } = useTranslation();
  const [subTab, setSubTab] = useState<"writer" | "beats" | "craft" | "bible" | "breakdown" | "schedule" | "budget">("writer");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [toolsMenuOpen, setToolsMenuOpen] = useState(false);
  const [activeFilmSceneIdx, setActiveFilmSceneIdx] = useState(0);
  const [cowriteLive, setCowriteLive] = useState(false);
  const [cowritePeers, setCowritePeers] = useState(1);
  const cowriteWsRef = useRef<WebSocket | null>(null);
  const cowriteSuppressRef = useRef(false);
  const [bibleLogline, setBibleLogline] = useState("");
  const [bibleSynopsis, setBibleSynopsis] = useState("");
  const [bibleNotes, setBibleNotes] = useState("");
  const [bibleChars, setBibleChars] = useState<Array<{ id: number; name: string; description: string; arc_summary: string; color_hex: string }>>([]);
  const [bibleLocs, setBibleLocs] = useState<Array<{ id: number; name: string; int_ext: string; lighting_notes: string; palette_hex: string }>>([]);
  const [bibleSaving, setBibleSaving] = useState(false);
  const [scriptLang, setScriptLang] = useState<ScriptLangMode>("en");
  const [pdfWatermark, setPdfWatermark] = useState("");
  const [scriptText, setScriptText] = useState(version.raw_text);
  const [draftLabel, setDraftLabel] = useState("Writer Studio Revision");
  const [statusMsg, setStatusMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const markTyping = () => {
    // No-op since the 24FPS SmpteTimecodeHud ticker was removed.
  };

  // Beat Board state
  const [beats, setBeats] = useState<BeatCard[]>([]);
  const [conceptPrompt, setConceptPrompt] = useState("");
  const [genre, setGenre] = useState("Thriller Drama");
  const [framework, setFramework] = useState<"3_act" | "5_act" | "15_beat" | "hero_12" | "seven_point">("3_act");
  const [focusMode, setFocusMode] = useState(false);
  const [visitedHelper, setVisitedHelper] = useState(false);
  const [draftTourOpen, setDraftTourOpen] = useState(() => {
    try {
      return window.localStorage.getItem(DRAFTROOM_TOUR_KEY(projectId)) !== "1";
    } catch {
      return true;
    }
  });
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [dailyGoal, setDailyGoal] = useState<number>(500);
  const [titleModalOpen, setTitleModalOpen] = useState(false);
  const [tpTitle, setTpTitle] = useState("UNTITLED SCREENPLAY");
  const [tpCredit, setTpCredit] = useState("Written by");
  const [tpAuthor, setTpAuthor] = useState("");
  const [tpBasedOn, setTpBasedOn] = useState("");
  const [tpDraftDate, setTpDraftDate] = useState("");
  const [tpContact, setTpContact] = useState("");
  const [tpRevision, setTpRevision] = useState("Blue pages");
  const [tpCopyright, setTpCopyright] = useState("");
  const [tpNotes, setTpNotes] = useState("");
  const [craftGuideOpen, setCraftGuideOpen] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizIntExt, setWizIntExt] = useState("INT.");
  const [wizLoc, setWizLoc] = useState("TEA STALL");
  const [wizTime, setWizTime] = useState("NIGHT");
  const [wizChar, setWizChar] = useState("ARJUN");
  const [wizGoal, setWizGoal] = useState("Retrieve the missing ledger before midnight");
  const [wizObstacle, setWizObstacle] = useState("The shopkeeper locks the shutter and dials an unknown number");
  const [newBeatTitle, setNewBeatTitle] = useState("");
  const [newBeatSummary, setNewBeatSummary] = useState("");
  const [newBeatAct, setNewBeatAct] = useState("Act I");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [arenaOpen, setArenaOpen] = useState(false);
  const [arenaBusy, setArenaBusy] = useState(false);
  const [boundModalOpen, setBoundModalOpen] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceReport, setVoiceReport] = useState<Awaited<ReturnType<typeof api.voiceAudit>> | null>(null);
  const [rightAiTab, setRightAiTab] = useState<"director" | "tools">("director");
  const [splitScreenAi, setSplitScreenAi] = useState(false);
  const [aiUndoSnapshot, setAiUndoSnapshot] = useState<string | null>(null);
  const [guidedCoachOpen, setGuidedCoachOpen] = useState(
    () => version.raw_text.trim().length === 0 || version.raw_text.trim().split(/\s+/).length < 25
  );
  const [atmosphereMode, setAtmosphereMode] = useState<SceneMood>("auto");
  const [editorMode, setEditorMode] = useState<"blocks" | "beginner" | "raw">(() => {
    if (typeof window !== "undefined" && window.localStorage.getItem("dr_screenplay_editor_mode") === "beginner") {
      window.localStorage.removeItem("dr_screenplay_editor_mode");
      return "beginner";
    }
    return "blocks";
  });
  const [beginnerMode, setBeginnerMode] = useState<boolean>(() => {
    try {
      const prefs = loadStudioPrefs();
      return prefs.guidedMode;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    return subscribeStudioPrefs((p) => {
      setBeginnerMode(p.guidedMode);
    });
  }, []);

  useEffect(() => {
    const activeSc = scenes[activeFilmSceneIdx] ?? scenes[0];
    if (!activeSc) return;
    saveStudioPrefs({
      lastScene: {
        projectId,
        projectTitle: projectTitle || tpTitle || "Active Script",
        sceneNumber: String(activeSc.scene_number ?? activeFilmSceneIdx + 1),
        slugline: activeSc.heading || "INT. SCENE",
        updatedAt: Date.now(),
      },
    });
  }, [projectId, projectTitle, activeFilmSceneIdx, scenes, tpTitle]);
  const [academyOpen, setAcademyOpen] = useState(false);
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [tableReading, setTableReading] = useState(false);
  const tableReadStopRef = useRef(false);

  function toggleTableReadAudio() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setStatusMsg("Browser speech synthesis is unavailable in this environment.");
      return;
    }
    if (tableReading) {
      tableReadStopRef.current = true;
      window.speechSynthesis.cancel();
      setTableReading(false);
      setStatusMsg("Table-Read stopped.");
      return;
    }
    const lines = scriptText
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .slice(0, 60);
    if (lines.length === 0) return;

    tableReadStopRef.current = false;
    setTableReading(true);
    try {
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
    } catch {
      // ignore
    }

    let idx = 0;
    let currentSpeaker = "";
    const speakNext = () => {
      if (tableReadStopRef.current || idx >= lines.length) {
        setTableReading(false);
        return;
      }
      const line = lines[idx++];
      const isCue = /^[A-Z][A-Z0-9\s.'()-]{1,28}$/.test(line) && !/^(INT\.|EXT\.|I\/E\.)/i.test(line);
      if (isCue) {
        currentSpeaker = line;
        speakNext();
        return;
      }
      const utt = new SpeechSynthesisUtterance(line);
      const voices = window.speechSynthesis.getVoices?.() || [];
      if (voices.length > 0) {
        const preferred = voices.find((v) => /en-IN|en-US|en-GB/i.test(v.lang)) || voices[0];
        utt.voice = preferred;
      }
      if (currentSpeaker) {
        let hash = 0;
        for (let c = 0; c < currentSpeaker.length; c++) hash += currentSpeaker.charCodeAt(c);
        utt.pitch = 0.85 + (hash % 5) * 0.1;
        utt.rate = 1.02;
      } else {
        utt.pitch = 0.95;
        utt.rate = 1.0;
      }
      utt.onend = () => {
        if (!line.trim()) currentSpeaker = "";
        window.setTimeout(speakNext, 40);
      };
      utt.onerror = (ev) => {
        if (ev.error === "interrupted" || ev.error === "canceled") return;
        setTableReading(false);
      };
      window.speechSynthesis.speak(utt);
    };
    window.setTimeout(speakNext, 80);
  }
  const [, setAutosaveState] = useState<"saved" | "saving">("saved");
  const { triggerReaction } = usePetReaction();
  const [arenaGoal, setArenaGoal] = useState("Sharpen visual subtext and pacing without exposition");
  const [arenaResult, setArenaResult] = useState<Awaited<ReturnType<typeof api.runModelArena>> | null>(null);
  const [recoverableDraft, setRecoverableDraft] = useState<string | null>(null);
  const draftStorageKey = `dr_draft_${projectId}_v${version.id}`;

  // Breakdown Stripboard state
  const [elements, setElements] = useState<BreakdownElement[]>([]);
  const [tagSceneId, setTagSceneId] = useState<number>(scenes[0]?.id ?? 0);
  const [tagCategory, setTagCategory] = useState("Props");
  const [tagName, setTagName] = useState("");

  const lastLocalEditRef = useRef<string | null>(null);

  useEffect(() => {
    if (version.raw_text === lastLocalEditRef.current) return;
    setScriptText(version.raw_text);
    try {
      const saved = localStorage.getItem(draftStorageKey);
      if (saved && saved.trim() && saved !== version.raw_text) {
        setRecoverableDraft(saved);
      } else {
        setRecoverableDraft(null);
      }
    } catch {
      setRecoverableDraft(null);
    }
  }, [version.id, version.raw_text, draftStorageKey]);

  const onLiveTextChangeRef = useRef(onLiveTextChange);
  onLiveTextChangeRef.current = onLiveTextChange;
  useEffect(() => {
    lastLocalEditRef.current = scriptText;
    onLiveTextChangeRef.current?.(scriptText);
  }, [scriptText]);

  useEffect(() => {
    if (!externalFixText) return;
    setScriptText((prev) => `${prev.trimEnd()}\n\n${externalFixText.trim()}\n`);
    setStatusMsg("Applied Kino Teaching Pet fix into DraftRoom.");
    onConsumeExternalFix?.();
  }, [externalFixText, onConsumeExternalFix]);

  useEffect(() => {
    if (!scriptText || scriptText === version.raw_text) {
      setAutosaveState("saved");
      return;
    }
    setAutosaveState("saving");
    const id = window.setTimeout(() => {
      try {
        localStorage.setItem(draftStorageKey, scriptText);
      } catch {
        // ignore storage quota errors
      }
      setAutosaveState("saved");
    }, 500);
    return () => window.clearTimeout(id);
  }, [scriptText, version.raw_text, draftStorageKey]);

  useEffect(() => {
    if (!cowriteLive) {
      cowriteWsRef.current?.close();
      cowriteWsRef.current = null;
      setCowritePeers(1);
      return;
    }
    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/cowrite/${projectId}`);
    cowriteWsRef.current = ws;
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (typeof msg.peers === "number") setCowritePeers(msg.peers);
        if (msg.type === "sync" && typeof msg.text === "string") {
          cowriteSuppressRef.current = true;
          setScriptText(msg.text);
        }
      } catch {
        // ignore malformed frames
      }
    };
    return () => {
      ws.close();
      cowriteWsRef.current = null;
    };
  }, [cowriteLive, projectId]);

  useEffect(() => {
    if (!cowriteLive || !cowriteWsRef.current || cowriteWsRef.current.readyState !== WebSocket.OPEN) return;
    if (cowriteSuppressRef.current) {
      cowriteSuppressRef.current = false;
      return;
    }
    const id = window.setTimeout(() => {
      if (cowriteWsRef.current?.readyState === WebSocket.OPEN) {
        cowriteWsRef.current.send(JSON.stringify({ type: "edit", sender: "Studio Writer", text: scriptText }));
      }
    }, 180);
    return () => window.clearTimeout(id);
  }, [scriptText, cowriteLive]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT") return;
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    api.listBeats(projectId).then(setBeats).catch(() => {});
    api.listBreakdown(version.id).then(setElements).catch(() => {});
  }, [projectId, version.id]);

  const liveDraftBlocks = useMemo<DraftBlock[]>(() => {
    let scNo = 0;
    return parseFountainToBlocks(scriptText).map((b, i) => {
      if (b.type === "slugline") scNo += 1;
      return {
        id: `live-${i}`,
        kind: b.type,
        text: b.text,
        sceneNumber: String(Math.max(1, scNo)),
      };
    });
  }, [scriptText]);
  const liveDoctor = useMemo(() => runCodeFirstScriptDoctor(liveDraftBlocks), [liveDraftBlocks]);

  const metrics = useMemo(() => {
    const lines = scriptText.split("\n");
    const nonEmpty = lines.filter((l) => l.trim());
    const words = scriptText.trim() ? scriptText.trim().split(/\s+/).length : 0;
    const estPages = Math.max(1, Math.round((nonEmpty.length / 38) * 10) / 10);
    let dialogueLines = 0;
    let inDialogue = false;
    for (const ln of nonEmpty) {
      const s = ln.trim();
      if (/^[A-Z0-9\s.'()-]{2,32}$/.test(s) && !s.startsWith("INT.") && !s.startsWith("EXT.") && !s.endsWith("TO:")) {
        inDialogue = true;
        continue;
      }
      if (s.startsWith("INT.") || s.startsWith("EXT.")) {
        inDialogue = false;
        continue;
      }
      if (inDialogue && !(s.startsWith("(") && s.endsWith(")"))) {
        dialogueLines++;
      } else if (!s.startsWith("(")) {
        inDialogue = false;
      }
    }
    const total = Math.max(1, nonEmpty.length);
    const dialoguePct = Math.min(100, Math.round((dialogueLines / total) * 100));
    const actionPct = 100 - dialoguePct;
    return { lines: lines.length, words, estPages, runtimeMin: Math.max(1, Math.round(estPages)), actionPct, dialoguePct };
  }, [scriptText]);

  function wrapSelection(prefix: string, suffix: string, fallback: string) {
    const el = editorRef.current;
    if (!el) {
      setScriptText((prev) => `${prev}${prefix}${fallback}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const selected = scriptText.slice(start, end) || fallback;
    const next = scriptText.slice(0, start) + prefix + selected + suffix + scriptText.slice(end);
    setScriptText(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    }, 0);
  }

  function insertAtCursor(snippet: string) {
    const el = editorRef.current;
    if (!el) {
      setScriptText((prev) => prev + snippet);
      return;
    }
    const start = el.selectionStart ?? scriptText.length;
    const end = el.selectionEnd ?? scriptText.length;
    const next = scriptText.slice(0, start) + snippet + scriptText.slice(end);
    setScriptText(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + snippet.length, start + snippet.length);
    }, 0);
  }

  function handleEditorKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    // Pro screenplay keyboard flow (WGA Tab element cycling + Ctrl+Enter + Ctrl+1..6)
    if (e.key === "Tab") {
      e.preventDefault();
      const el = editorRef.current;
      if (!el) {
        insertAtCursor("    ");
        return;
      }
      const pos = el.selectionStart ?? 0;
      const lineStart = scriptText.lastIndexOf("\n", Math.max(0, pos - 1)) + 1;
      const rawLineEnd = scriptText.indexOf("\n", pos);
      const lineEnd = rawLineEnd === -1 ? scriptText.length : rawLineEnd;
      const currentLine = scriptText.slice(lineStart, lineEnd).trim();

      let nextLine = currentLine;
      if (!currentLine) {
        nextLine = "INT. LOCATION - NIGHT";
      } else if (/^(?:INT|EXT|I\/E)/i.test(currentLine)) {
        nextLine = currentLine.replace(/^(?:INT\.?|EXT\.?|I\/E\.?)\s*/i, "").trim().toUpperCase() || "CHARACTER";
      } else if (currentLine === currentLine.toUpperCase() && !currentLine.endsWith("TO:") && !currentLine.startsWith("(")) {
        nextLine = `(${currentLine.toLowerCase()})`;
      } else if (currentLine.startsWith("(") && currentLine.endsWith(")")) {
        nextLine = "CUT TO:";
      } else if (currentLine.endsWith("TO:")) {
        nextLine = currentLine.charAt(0).toUpperCase() + currentLine.slice(1).toLowerCase();
      } else {
        nextLine = currentLine.toUpperCase();
      }

      const nextText = scriptText.slice(0, lineStart) + nextLine + scriptText.slice(lineEnd);
      setScriptText(nextText);
      setTimeout(() => {
        el.focus();
        const cursor = lineStart + nextLine.length;
        el.setSelectionRange(cursor, cursor);
      }, 0);
    } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      insertAtCursor("\n\nINT. NEW SCENE - NIGHT\n");
    } else if ((e.ctrlKey || e.metaKey) && ["1", "2", "3", "4", "5", "6"].includes(e.key)) {
      e.preventDefault();
      const idx = Number(e.key) - 1;
      if (ELEMENT_SNIPPETS[idx]) {
        insertAtCursor(ELEMENT_SNIPPETS[idx].insert);
      }
    }
  }

  function insertWizardScene() {
    const heading = `${wizIntExt} ${wizLoc.trim().toUpperCase() || "LOCATION"} - ${wizTime.trim().toUpperCase() || "NIGHT"}`;
    const charName = wizChar.trim().toUpperCase() || "PROTAGONIST";
    const block = `\n${heading}\n\n${charName} enters with a clear goal: ${wizGoal.trim()}.\n\n${wizObstacle.trim()}.\n\n${charName}\n(low, measured)\nWe aren't leaving until this is settled.\n`;
    insertAtCursor(block);
    setWizardOpen(false);
  }

  async function handleSaveVersion() {
    if (onSetLock || !scriptText.trim()) return;
    setBusy(true);
    try {
      const res = await api.uploadVersion(projectId, {
        raw_text: scriptText,
        label: draftLabel || "Writer Revision",
      });
      try {
        localStorage.removeItem(draftStorageKey);
      } catch {
        // ignore
      }
      setRecoverableDraft(null);
      await api.logWritingWords({ words_total: metrics.words }).catch(() => {});
      setStatusMsg(`Saved as v${res.version.version_number} (${res.version.revision_color}) · Notes transferred!`);
      await onRefresh(res.version.id);
    } finally {
      setBusy(false);
    }
  }

  function exportFountain() {
    const blob = new Blob([scriptText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dr_screenplay_v${version.version_number}.fountain`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleAiGenerateBeats(e: React.FormEvent) {
    e.preventDefault();
    if (!conceptPrompt.trim() || onSetLock) return;
    setBusy(true);
    try {
      const generated = await api.generateBeats(projectId, {
        logline: conceptPrompt,
        genre,
        framework,
        replace_existing: true,
      });
      setBeats(generated);
      setConceptPrompt("");
    } finally {
      setBusy(false);
    }
  }

  async function handleAddCustomBeat(e: React.FormEvent) {
    e.preventDefault();
    if (!newBeatTitle.trim() || onSetLock) return;
    const created = await api.createBeat(projectId, {
      act_label: newBeatAct,
      beat_type: "Story Beat",
      title: newBeatTitle,
      summary: newBeatSummary,
      color_hex: "#38bdf8",
    });
    setBeats((prev) => [...prev, created]);
    setNewBeatTitle("");
    setNewBeatSummary("");
  }

  async function handleExpandBeat(b: BeatCard) {
    setBusy(true);
    triggerReaction("thinking", `Expanding "${b.title}" into character dialogue...`, 3500);
    try {
      const res = await api.expandScene(
        projectId,
        {
          scene_number: String(b.sort_order || 1),
          scene_text: `${b.title}\n${b.summary}`,
        },
        geminiKey,
      );
      setScriptText((prev) => `${prev.trimEnd()}\n\n${res.formatted_scene}`);
      setSubTab("writer");
      setStatusMsg(`Expanded "${b.title}" into Screenplay Writer (${res.engine})`);
      triggerReaction("celebrate", `Scene expanded via ${res.engine}!`, 2400);
    } catch {
      const res = await api.expandBeatScene({
        title: b.title,
        summary: b.summary,
        character_name: characters[0]?.name || "ARJUN",
      });
      setScriptText((prev) => `${prev.trimEnd()}\n\n${res.scene_text}`);
      setSubTab("writer");
      setStatusMsg(`Expanded "${b.title}" into Screenplay Writer`);
    } finally {
      setBusy(false);
    }
  }

  async function handleAutoBreakdown() {
    setBusy(true);
    try {
      const res = await api.autoBreakdown(version.id);
      setElements(res);
    } finally {
      setBusy(false);
    }
  }

  async function handleAddTag(e: React.FormEvent) {
    e.preventDefault();
    const targetScene = tagSceneId || scenes[0]?.id;
    if (!targetScene || !tagName.trim()) return;
    const cat = BREAKDOWN_CATEGORIES.find((c) => c.name === tagCategory);
    const created = await api.addBreakdown({
      version_id: version.id,
      scene_id: targetScene,
      category: tagCategory,
      name: tagName.trim(),
      notes: "Manual tag",
      color_hex: cat?.color ?? "#a855f7",
    });
    setElements((prev) => [...prev, created]);
    setTagName("");
  }

  function applyTitlePage(e: React.FormEvent) {
    e.preventDefault();
    const lines = [
      `Title: ${tpTitle.trim() || "UNTITLED SCREENPLAY"}`,
      `Credit: ${tpCredit.trim() || "Written by"}`,
      tpAuthor.trim() ? `Author: ${tpAuthor.trim()}` : "",
      tpBasedOn.trim() ? `Source: ${tpBasedOn.trim()}` : "",
      tpDraftDate.trim() ? `Draft date: ${tpDraftDate.trim()}` : "",
      tpContact.trim() ? `Contact: ${tpContact.trim()}` : "",
      tpRevision.trim() ? `Revision: ${tpRevision.trim()}` : "",
      tpCopyright.trim() ? `Copyright: ${tpCopyright.trim()}` : "",
      tpNotes.trim() ? `Notes: ${tpNotes.trim()}` : "",
    ].filter(Boolean);
    const header = `${lines.join("\n")}\n\n`;
    const body = scriptText.replace(/^(?:Title|Credit|Author|Source|Draft date|Contact|Revision|Copyright|Notes):.*\n?/gim, "").replace(/^\n+/, "");
    setScriptText(`${header}${body}`);
    setTitleModalOpen(false);
    setStatusMsg("Title page inserted at top of screenplay.");
  }

  return (
    <div className="space-y-4">
      {/* Studio Sub-Navigation — Single Unified Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              ["writer", "Write", PenLine],
              ["beats", "Beats", LayoutGrid],
              ["craft", "Craft", Sparkles],
              ["bible", "Bible", BookOpen],
              ["breakdown", "Tags", Tag],
              ["schedule", "Schedule", CalendarDays],
              ["budget", "Budget", Wallet],
            ] as const
          )
            .map(([id, label, Icon]) => {
              const active = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  title={label}
                  onClick={() => {
                    setSubTab(id);
                    if (id === "craft") setVisitedHelper(true);
                    if (id === "bible") {
                      api.getStoryBible(projectId).then((b) => {
                        setBibleLogline(b.logline ?? "");
                        setBibleSynopsis(b.synopsis ?? "");
                        setBibleNotes(b.writers_notes ?? "");
                        setBibleChars(b.characters ?? []);
                        setBibleLocs(b.locations ?? []);
                      }).catch(() => {});
                    }
                  }}
                  className={`group inline-flex shrink-0 items-center rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors duration-150 ${
                    active
                      ? "border-[#FDB833]/50 bg-[#FDB833]/12 text-[#FDB833]"
                      : "border-transparent text-[#A1A1AA] hover:border-[#2C2C2E] hover:bg-[#161618] hover:text-[#F5F5F7]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="nav-slide-wrap" data-active={active ? "true" : "false"}>
                    <span className="nav-slide-inner">{label}</span>
                  </span>
                </button>
              );
            })}
          {subTab === "writer" && (
            <button
              type="button"
              onClick={toggleTableReadAudio}
              title={`Table-Read (~${Math.floor((metrics.words * 60) / 150 / 60)}m ${Math.round(((metrics.words * 60) / 150) % 60)}s)`}
              className={`group inline-flex shrink-0 items-center rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                tableReading
                  ? "border-[var(--accent-coral)]/60 bg-[var(--accent-coral)]/15 text-[var(--accent-coral)]"
                  : "border-transparent text-[#A1A1AA] hover:border-[#2C2C2E] hover:bg-[#161618] hover:text-[#FDB833]"
              }`}
            >
              {tableReading ? <Square className="h-3.5 w-3.5 shrink-0" /> : <Play className="h-3.5 w-3.5 shrink-0" />}
              <span className="nav-slide-wrap" data-active={tableReading ? "true" : "false"}>
                <span className="nav-slide-inner">{tableReading ? "Stop" : "Read"}</span>
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <button
            type="button"
            onClick={() => setDraftTourOpen((v) => !v)}
            title="DraftRoom Guided Task Tour"
            className={`group inline-flex items-center rounded-lg border px-2 py-1.5 text-[10.5px] font-semibold transition ${
              draftTourOpen
                ? "border-[#FDB833]/50 bg-[#FDB833]/12 text-[#FDB833]"
                : "border-[#2C2C2E] bg-[#161618] text-[#A1A1AA] hover:border-[#FDB833] hover:text-[#FDB833]"
            }`}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" />
            <span className="nav-slide-wrap" data-active="false">
              <span className="nav-slide-inner">Tour</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setAcademyOpen(true)}
            title="Practice Lessons"
            className="inline-flex items-center rounded-lg border border-[#2C2C2E] bg-[#161618] p-1.5 text-[#FDB833] transition hover:border-[#FDB833]"
          >
            <GraduationCap className="h-3.5 w-3.5" />
          </button>
          <label className="hidden items-center gap-1 rounded-full border border-[#2C2C2E] bg-[#161618] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#FDB833] sm:inline-flex">
            <span>{metrics.words}/</span>
            <select
              aria-label="Daily Word Goal"
              value={dailyGoal}
              onChange={(e) => setDailyGoal(Number(e.target.value))}
              className="bg-transparent font-semibold text-[#FDB833] outline-none"
            >
              <option value={250}>250</option>
              <option value={500}>500</option>
              <option value={1000}>1000</option>
              <option value={1500}>1500</option>
            </select>
          </label>
          {subTab === "writer" && (
            <div className="relative">
              <button
                type="button"
                aria-label="Export Menu"
                title="Export"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="group pc-btn-primary inline-flex items-center rounded-lg px-2 py-1.5 text-[11px] font-bold"
              >
                <FileDown className="h-3.5 w-3.5 shrink-0" />
                <span className="nav-slide-wrap" data-active="false">
                  <span className="nav-slide-inner">Export</span>
                </span>
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 z-30 mt-1.5 w-56 space-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2.5 text-xs shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      exportFountain();
                      setExportMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1.5 text-left hover:border-[var(--accent-gold)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                    Export .fountain
                  </button>
                  <a
                    href={api.exportFdxUrl(version.id)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setExportMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1.5 hover:border-[var(--accent-teal)]"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--accent-teal)]" />
                    Export .fdx (Final Draft)
                  </a>
                  <input
                    value={pdfWatermark}
                    onChange={(e) => setPdfWatermark(e.target.value)}
                    placeholder="Optional PDF Watermark..."
                    aria-label="PDF Watermark"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
                  />
                  <a
                    href={api.exportPdfUrl(version.id, pdfWatermark)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setExportMenuOpen(false)}
                    className="pc-btn-primary flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 font-bold"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    Download PDF
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setBoundModalOpen(true);
                    }}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--accent-coral)]/50 bg-[var(--accent-coral)]/10 py-1.5 text-[11px] font-semibold text-[var(--accent-coral)] hover:bg-[var(--accent-coral)]/20"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Bound Script (Nolan Red / Colors)
                  </button>
                </div>
              )}
            </div>
          )}
          {subTab === "writer" && (
            <>
              <div className="relative">
                <button
                  type="button"
                  title="Studio Tools"
                  onClick={() => setToolsMenuOpen((v) => !v)}
                  className="group inline-flex items-center rounded-lg border border-[#2C2C2E] bg-[#161618] px-2 py-1.5 text-[11px] font-semibold text-[#F5F5F7] transition hover:border-[#FDB833]"
                >
                  <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#FDB833]" />
                  <span className="nav-slide-wrap" data-active="false">
                    <span className="nav-slide-inner">Tools</span>
                  </span>
                </button>
                {toolsMenuOpen && (
                  <div className="absolute right-0 z-30 mt-1.5 w-56 space-y-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-2 text-xs shadow-2xl">
                    <button
                      type="button"
                      onClick={() => {
                        setTitleModalOpen(true);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <FileText className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> + Title Page
                    </button>
                    <button
                      type="button"
                      disabled={onSetLock}
                      onClick={() => {
                        setWizardOpen((v) => !v);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)] disabled:opacity-40"
                    >
                      <Wand2 className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> {t("writer.sceneWizardBtn")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGuidedCoachOpen((v) => !v);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-gold)]" /> Guided Coach
                    </button>
                    <button
                      type="button"
                      disabled={voiceBusy}
                      onClick={async () => {
                        setToolsMenuOpen(false);
                        setVoiceBusy(true);
                        triggerReaction("thinking", "Auditing character voice distinctness...", 2500);
                        try {
                          const res = await api.voiceAudit(projectId, scriptText);
                          setVoiceReport(res);
                          triggerReaction("celebrate", "Voice Guard audit ready!", 2000);
                        } finally {
                          setVoiceBusy(false);
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--accent-teal)] hover:bg-[var(--bg-pill)] disabled:opacity-40"
                    >
                      <Users className="h-3.5 w-3.5" /> {voiceBusy ? "Auditing..." : "Voice Guard"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const prev = scriptText;
                        const upgraded = prev
                          .replace(/\r\n/g, "\n")
                          .split("\n")
                          .map((ln) => {
                            const s = ln.trim();
                            // Strip "SC 1." / "SCENE 2:" prefix before INT./EXT.
                            const sc = s.match(/^(?:SC(?:ENE)?\s*\.?\s*\d+[A-Za-z]?\s*[:.\-–]?\s*)((?:INT\.?|EXT\.?|I\/E\.?)\b.+)$/i);
                            if (sc) {
                              return "\n" + sc[1].replace(/\s{2,}\d+[A-Za-z]?\s*$/, "").toUpperCase() + "\n";
                            }
                            // Strip trailing shooting-script scene numbers
                            if (/^(?:INT\.?|EXT\.?|I\/E\.?)\b/i.test(s)) {
                              return "\n" + s.replace(/\s{2,}\d+[A-Za-z]?\s*$/, "").toUpperCase() + "\n";
                            }
                            // Convert inline `VIKRAM: "Line"` or `VIKRAM: [Whispering] "Line"` -> WGA blocks
                            const inline = s.match(/^([A-Za-z\u0B80-\u0BFF][A-Za-z0-9\s.'-]{1,22}):\s*(?:\[([^\]]+)\]\s*)?["“]?(.+?)["”]?$/);
                            if (inline && !/^(title|author|director|credit|source|notes|draft date|revision|copyright)$/i.test(inline[1].trim())) {
                              const cue = inline[1].trim().toUpperCase();
                              const paren = inline[2] ? `\n(${inline[2].trim().toLowerCase()})` : "";
                              const line = inline[3].trim();
                              return `\n${cue}${paren}\n${line}\n`;
                            }
                            return ln;
                          })
                          .join("\n")
                          .replace(/\n{3,}/g, "\n\n")
                          .trim();
                        setScriptText(upgraded);
                        setToolsMenuOpen(false);
                        try {
                          const saved = await api.uploadVersion(projectId, {
                            label: "Upgraded Fountain Formatting",
                            raw_text: upgraded,
                          });
                          const newVid = saved?.version?.id;
                          onRefresh(newVid);
                          setStatusMsg("Upgraded & saved as a new clean version — Folio, WorldBook & StoryPulse synced.");
                          triggerReaction("celebrate", "Clean version saved!", 2200);
                        } catch {
                          setStatusMsg("Upgraded in editor. Click 'Save as New Draft Version' to sync Folio & WorldBook.");
                          triggerReaction("celebrate", "Formatting upgraded!", 1800);
                        }
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[var(--accent-gold)] hover:bg-[var(--bg-pill)]"
                    >
                      <Wand2 className="h-3.5 w-3.5" /> Re-Parse &amp; Save Clean Version
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCraftGuideOpen((v) => !v);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[var(--accent-teal)]" /> {t("writer.craftGuideToggle")}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCowriteLive((v) => !v);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <Users className="h-3.5 w-3.5 text-emerald-400" /> {cowriteLive ? `Live Room (${cowritePeers})` : "Co-Write Live"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setArenaOpen(true);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[var(--accent-teal)]" /> Model Arena (A vs B)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShortcutsOpen(true);
                        setToolsMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-pill)]"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-[var(--text-secondary)]" /> Keyboard Shortcuts
                    </button>
                  </div>
                )}
              </div>
              <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-pill)]">
                <button
                  type="button"
                  aria-label="Zoom out"
                  onClick={() => {
                    const steps = [75, 90, 100, 115, 125, 150];
                    const idx = steps.indexOf(zoomPct);
                    setZoomPct(steps[Math.max(0, (idx === -1 ? 2 : idx) - 1)]);
                  }}
                  className="px-2 py-1 text-[11px] font-bold hover:text-[var(--accent-gold)]"
                >
                  -
                </button>
                <select
                  aria-label="Editor Zoom"
                  value={zoomPct}
                  onChange={(e) => setZoomPct(Number(e.target.value))}
                  className="bg-transparent px-1 py-1 text-[11px] text-[var(--text-primary)] outline-none"
                >
                  {[75, 90, 100, 115, 125, 150].map((z) => (
                    <option key={z} value={z}>{z}%</option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label="Zoom in"
                  onClick={() => {
                    const steps = [75, 90, 100, 115, 125, 150];
                    const idx = steps.indexOf(zoomPct);
                    setZoomPct(steps[Math.min(steps.length - 1, (idx === -1 ? 2 : idx) + 1)]);
                  }}
                  className="px-2 py-1 text-[11px] font-bold hover:text-[var(--accent-gold)]"
                >
                  +
                </button>
              </div>
              <button
                type="button"
                onClick={() => setFocusMode((v) => !v)}
                title={focusMode ? "Exit Focus" : "Focus"}
                className={`group inline-flex items-center rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${
                  focusMode
                    ? "border-[#FDB833]/50 bg-[#FDB833]/12 text-[#FDB833]"
                    : "border-[#2C2C2E] bg-[#161618] text-[#F5F5F7] hover:border-[#FDB833]"
                }`}
              >
                {focusMode ? <Minimize2 className="h-3.5 w-3.5 shrink-0" /> : <Maximize2 className="h-3.5 w-3.5 shrink-0" />}
                <span className="nav-slide-wrap" data-active={focusMode ? "true" : "false"}>
                  <span className="nav-slide-inner">{focusMode ? "Exit" : "Focus"}</span>
                </span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setDoctorOpen(true);
              setVisitedHelper(true);
            }}
            title="Live Code-First Script Doctor (Zero AI)"
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FDB833]/40 bg-[#FDB833]/10 px-2.5 py-1 font-mono text-[10.5px] font-bold text-[#FDB833] transition hover:border-[#FDB833] hover:bg-[#FDB833]/18"
          >
            Craft {liveDoctor.craftScore}
            {liveDoctor.unfilmableCount > 0 ? ` · ${liveDoctor.unfilmableCount}!` : ""}
          </button>
          {statusMsg && <span className="font-semibold text-[#FDB833]">{statusMsg}</span>}
        </div>
      </div>

      {/* Duolingo-Style Gamification HUD (30m Fire Timer, XP Rank & Micro-Quest) */}
      {subTab === "writer" && !focusMode && (
        <>
          <WritingGamificationHud wordCount={metrics.words} sceneCount={scenes.length} />
          <DraftRoomTaskTour
            projectId={projectId}
            scriptText={scriptText}
            hasTitlePage={tpTitle !== "UNTITLED SCREENPLAY" || /^Title:/im.test(scriptText)}
            visitedHelper={visitedHelper}
            open={draftTourOpen}
            onClose={() => setDraftTourOpen(false)}
          />
        </>
      )}

      {recoverableDraft && subTab === "writer" && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs">
          <span className="text-amber-200">
            Unsaved local draft found for v{version.version_number}. Restore your last auto-saved edits?
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setScriptText(recoverableDraft);
                setRecoverableDraft(null);
                setStatusMsg("Restored local auto-saved draft.");
              }}
              className="pc-btn-primary rounded-lg px-3 py-1 font-semibold"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(draftStorageKey);
                } catch {
                  // ignore
                }
                setRecoverableDraft(null);
              }}
              className="rounded-lg border border-[var(--border-strong)] px-3 py-1 font-semibold"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {arenaOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-4xl space-y-4 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">
                  StoryArena — Side-by-Side Model Comparison
                </h3>
                <p className="text-[var(--text-muted)]">
                  Inspired by Odysseus local-first blind arena: compare two AI cinema takes with your persistent Writer Memory applied.
                </p>
              </div>
              <button type="button" onClick={() => setArenaOpen(false)} className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                value={arenaGoal}
                onChange={(e) => setArenaGoal(e.target.value)}
                placeholder="Rewrite goal (e.g. Increase tension and trim dialogue)"
                className="min-w-[240px] flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
              />
              <button
                type="button"
                disabled={arenaBusy}
                onClick={async () => {
                  setArenaBusy(true);
                  try {
                    const res = await api.runModelArena(
                      { project_id: projectId, scene_text: scriptText.slice(0, 1200), goal: arenaGoal },
                      geminiKey,
                    );
                    setArenaResult(res);
                  } finally {
                    setArenaBusy(false);
                  }
                }}
                className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-semibold disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {arenaBusy ? "Comparing Models..." : "Run A vs B Comparison"}
              </button>
            </div>

            {arenaResult && (
              <div className="grid gap-4 md:grid-cols-2">
                {[arenaResult.take_a, arenaResult.take_b].map((take) => (
                  <div key={take.label} className="flex flex-col justify-between rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4">
                    <div>
                      <div className="mb-2 flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                        <span className="font-bold text-[var(--accent-amber)]">{take.label}</span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {take.engine} · {take.latency_ms}ms
                        </span>
                      </div>
                      <pre className="font-screenplay max-h-64 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-primary)]">
                        {take.text}
                      </pre>
                    </div>
                    <button
                      type="button"
                      disabled={onSetLock}
                      onClick={() => {
                        setScriptText((prev) => `${prev.trimEnd()}\n\n${take.text.trim()}\n`);
                        setArenaOpen(false);
                        setStatusMsg(`Inserted ${take.label} (${take.engine}) into DraftRoom.`);
                      }}
                      className="pc-btn-primary mt-3 w-full rounded-lg py-2 font-semibold disabled:opacity-40"
                    >
                      Use {take.label}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {shortcutsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[var(--text-primary)]">DraftRoom Keyboard Shortcuts</h3>
              <button type="button" onClick={() => setShortcutsOpen(false)} className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {[
                ["Ctrl + Enter", "Insert new INT. NEW SCENE - NIGHT heading"],
                ["Ctrl + 1 .. 6", "Insert Scene Heading / Action / Character / Paren / Dialogue / Transition"],
                ["Tab", "Indent 4 spaces cleanly"],
                ["Focus Mode", "Hide CraftMind sidebar for full-width writing"],
                ["?", "Toggle this shortcuts guide (outside text fields)"],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between gap-3 py-2">
                  <kbd className="rounded bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-amber)]">{k}</kbd>
                  <span className="text-right text-[var(--text-secondary)]">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {titleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={applyTitlePage}
            className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Title Page</h3>
              <button
                type="button"
                aria-label="Close Title Page Modal"
                onClick={() => setTitleModalOpen(false)}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Title</span>
                <input value={tpTitle} onChange={(e) => setTpTitle(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Credit</span>
                <input value={tpCredit} onChange={(e) => setTpCredit(e.target.value)} className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Author</span>
                <input value={tpAuthor} onChange={(e) => setTpAuthor(e.target.value)} placeholder="Writer name" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Based on</span>
                <input value={tpBasedOn} onChange={(e) => setTpBasedOn(e.target.value)} placeholder="Based on the story / novel by..." className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Draft Date</span>
                <input value={tpDraftDate} onChange={(e) => setTpDraftDate(e.target.value)} placeholder="December 2026" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Revision</span>
                <input value={tpRevision} onChange={(e) => setTpRevision(e.target.value)} placeholder="Blue pages" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Contact</span>
                <input value={tpContact} onChange={(e) => setTpContact(e.target.value)} placeholder="you@studio.com" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Copyright</span>
                <input value={tpCopyright} onChange={(e) => setTpCopyright(e.target.value)} placeholder="© 2026 Production House" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Notes</span>
                <input value={tpNotes} onChange={(e) => setTpNotes(e.target.value)} placeholder="Additional title page notes" className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2" />
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setTitleModalOpen(false)} className="rounded-lg border border-[var(--border-strong)] px-3.5 py-2 font-semibold">
                Cancel
              </button>
              <button type="submit" className="pc-btn-primary rounded-lg px-4 py-2 font-semibold">
                Save Title Page
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1. LIVE SMART SCREENPLAY WRITER (Final Draft / Arc Studio / ScriptPad) */}
      {subTab === "writer" && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left Rail: Scenes + Characters + AI Director / Quick Tools */}
          {!focusMode && (
            <aside className="space-y-3 lg:col-span-3">
              <div className="max-h-[40vh] space-y-4 overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] p-3.5 text-xs">
                {/* Scenes Navigator */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      SCENES ({scenes.length})
                    </span>
                    <button
                      type="button"
                      disabled={onSetLock}
                      title="Insert New Scene"
                      onClick={() => insertAtCursor("\nINT. NEW SCENE - NIGHT\n\n")}
                      className="rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)] disabled:opacity-40"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  {scenes.length === 0 ? (
                    <p className="text-[11px] italic leading-relaxed text-[var(--text-muted)]">
                      Start typing a scene heading like <span className="font-script text-[var(--text-secondary)]">INT. ROOM - DAY</span>.
                    </p>
                  ) : (
                    <div className="max-h-56 space-y-1 overflow-y-auto pr-1">
                      {scenes.map((sc, idx) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setActiveFilmSceneIdx(idx)}
                          className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition ${
                            activeFilmSceneIdx === idx
                              ? "bg-[var(--accent-gold)]/15 font-semibold text-[var(--accent-gold)]"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <span className="font-mono text-[10px] opacity-70">{sc.scene_number}</span>
                          <span className="truncate font-script">{sc.heading}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-1 border-t border-[#2C2C2E] pt-2">
                    {[
                      { label: "+ Scene", snippet: "\nINT. LOCATION - DAY\n\n" },
                      { label: "+ Action", snippet: "\nDescribe what the camera sees now.\n" },
                      { label: "+ Character", snippet: "\nCHARACTER\n" },
                      { label: "+ Tone", snippet: "(quietly)\n" },
                      { label: "+ Dialogue", snippet: "Spoken line goes here.\n" },
                      { label: "+ Transition", snippet: "\nCUT TO:\n\n" },
                      { label: "+ Shot", snippet: "\nCLOSE ON - \n" },
                      { label: "+ Act", snippet: "\n# ACT II\n\n" },
                      { label: "+ Note", snippet: "\n[[Note: ]]\n" },
                      { label: "+ Synopsis", snippet: "\n= Synopsis: \n" },
                      { label: "+ Page Break", snippet: "\n===\n" },
                      { label: "+ New Page", snippet: "\n===\nINT. LOCATION - NIGHT\n\n" },
                    ].map((el) => (
                      <button
                        key={el.label}
                        type="button"
                        disabled={onSetLock}
                        onClick={() => insertAtCursor(el.snippet)}
                        className="rounded border border-[#2C2C2E] bg-[#0A0A0A] px-1.5 py-1 text-left text-[10px] font-medium text-[#D4D4D8] transition hover:border-[#FDB833] hover:text-[#FDB833] disabled:opacity-40"
                      >
                        {el.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Auto-Populated Characters (filtered & OCR-deduplicated) */}
                {(() => {
                  const seenChars = new Set<string>();
                  const cleanChars = characters
                    .map((c) => {
                      let name = (c.name || "").trim().toUpperCase();
                      if (/^(?:[A-Z0-9]\s+){2,}[A-Z0-9]$/.test(name)) {
                        name = name.replace(/\s+/g, "");
                      }
                      name = name.replace(/\bA1\s*YAA\b/g, "AIYAA").replace(/\bAI\s+YAA\b/g, "AIYAA");
                      return { id: c.id, name };
                    })
                    .filter((c) => {
                      if (!c.name || c.name.length < 2 || c.name.length > 24) return false;
                      if (projectTitle && c.name === projectTitle.trim().toUpperCase()) return false;
                      if (/[.]|\b(DAY|NIGHT|CORRIDOR|LODGE|INT|EXT|WATER TANK|ROOM|CHASE)\b/i.test(c.name)) return false;
                      if (seenChars.has(c.name)) return false;
                      seenChars.add(c.name);
                      return true;
                    });
                  return (
                    <div className="space-y-2 border-t border-[var(--border-hairline)] pt-3">
                      <span className="block font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        CHARACTERS ({cleanChars.length})
                      </span>
                      {cleanChars.length === 0 ? (
                        <p className="text-[11px] italic leading-relaxed text-[var(--text-muted)]">
                          Characters auto-populate as you write dialogue.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {cleanChars.slice(0, 24).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              disabled={onSetLock}
                              onClick={() => insertAtCursor(`\n${c.name}\n`)}
                              title="Click to insert character cue"
                              className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-teal)] hover:text-[var(--accent-teal)] disabled:opacity-40"
                            >
                              {c.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* AI Director & Quick Tools tucked cleanly below Scenes & Characters */}
              <div className="space-y-3">
                <div className="flex gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => setRightAiTab("director")}
                    className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
                      rightAiTab === "director"
                        ? "bg-[var(--bg-pill)] text-[#FDB833]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    AI Director
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightAiTab("tools")}
                    className={`flex-1 rounded-lg py-1.5 font-semibold transition ${
                      rightAiTab === "tools"
                        ? "bg-[var(--bg-pill)] text-[#FDB833]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Quick Tools
                  </button>
                </div>

                {rightAiTab === "director" ? (
                  <AiDirectorPanel
                    projectId={projectId}
                    scriptText={scriptText}
                    selectedSceneNumber={scenes[activeFilmSceneIdx]?.scene_number ?? ""}
                    geminiKey={geminiKey}
                    disabled={onSetLock}
                    splitScreen={splitScreenAi}
                    onToggleSplitScreen={() => setSplitScreenAi((v) => !v)}
                    onCloseSplit={() => setSplitScreenAi(false)}
                    onInsertScene={(fountainScene) => {
                      setAiUndoSnapshot(scriptText);
                      setScriptText((prev) => `${prev.trimEnd()}\n\n${fountainScene.trim()}\n`);
                    }}
                    onReplaceScript={(nextScript) => {
                      setAiUndoSnapshot(scriptText);
                      setScriptText(nextScript);
                    }}
                    canUndo={aiUndoSnapshot !== null}
                    onUndoLastAiEdit={() => {
                      if (aiUndoSnapshot !== null) {
                        setScriptText(aiUndoSnapshot);
                        setAiUndoSnapshot(null);
                      }
                    }}
                    onRefreshProject={onRefresh}
                  />
                ) : (
                  <AiCopilotPanel
                    projectId={projectId}
                    currentText={scriptText}
                    geminiKey={geminiKey}
                    weakSpotTask={weakSpotTask}
                    onClearWeakSpot={onClearWeakSpot}
                    onApplyRewrite={(next) => {
                      setAiUndoSnapshot(scriptText);
                      setScriptText(next);
                    }}
                    disabled={onSetLock}
                  />
                )}

                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
                  <input
                    value={draftLabel}
                    onChange={(e) => setDraftLabel(e.target.value)}
                    placeholder="Revision label"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    disabled={onSetLock || busy}
                    onClick={handleSaveVersion}
                    className="pc-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold disabled:opacity-40"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {t("writer.saveNewVersion")}
                  </button>
                </div>
              </div>
            </aside>
          )}

          <div className={`space-y-3 ${focusMode ? "lg:col-span-12" : "lg:col-span-9"}`}>
            {/* Top Compact Utility Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  title="Bold (**text**)"
                  disabled={onSetLock}
                  onClick={() => wrapSelection("**", "**", "bold")}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 font-bold hover:border-[var(--accent-gold)] disabled:opacity-40"
                >
                  B
                </button>
                <button
                  type="button"
                  title="Italic (*text*)"
                  disabled={onSetLock}
                  onClick={() => wrapSelection("*", "*", "italic")}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 italic hover:border-[var(--accent-gold)] disabled:opacity-40"
                >
                  I
                </button>
                <button
                  type="button"
                  title="Underline (_text_)"
                  disabled={onSetLock}
                  onClick={() => wrapSelection("_", "_", "underline")}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 underline hover:border-[var(--accent-gold)] disabled:opacity-40"
                >
                  U
                </button>
                <button
                  type="button"
                  title="Center (>text<)"
                  disabled={onSetLock}
                  onClick={() => wrapSelection(">", "<", "CENTERED TITLE")}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[11px] hover:border-[var(--accent-gold)] disabled:opacity-40"
                >
                  Center
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Phonetic Script Language"
                  value={scriptLang}
                  onChange={(e) => setScriptLang(e.target.value as ScriptLangMode)}
                  className="rounded border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2 py-1 text-[11px]"
                >
                  {SCRIPT_LANG_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <AtmospherePill
                  mode={atmosphereMode}
                  sceneText={scriptText}
                  onChange={setAtmosphereMode}
                />
              </div>
            </div>

            {guidedCoachOpen && (
              <GuidedScriptCoach
                projectId={projectId}
                geminiKey={geminiKey}
                scriptText={scriptText}
                onInsertSnippet={(snippet) => insertAtCursor(snippet)}
                onPrependTitlePage={(tpT, tpD, tpL) => {
                  const hdr = [
                    `Title: ${tpT}`,
                    `Credit: Written & Directed by`,
                    `Author: ${tpD}`,
                    tpL ? `Notes: ${tpL}` : "",
                  ]
                    .filter(Boolean)
                    .join("\n");
                  const cleaned = scriptText
                    .replace(/^(?:Title|Credit|Author|Notes):.*\n?/gim, "")
                    .replace(/^\n+/, "");
                  setScriptText(`${hdr}\n\n${cleaned}`);
                }}
                onClose={() => setGuidedCoachOpen(false)}
              />
            )}

            {voiceReport && (
              <div className="space-y-2 rounded-xl border border-[var(--accent-teal)]/40 bg-[var(--bg-panel)] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold uppercase tracking-wider text-[var(--accent-teal)]">
                    Character Voice Consistency Guard · Action {voiceReport.action_pct}% / Dialogue {voiceReport.dialogue_pct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setVoiceReport(null)}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                {voiceReport.warnings.length > 0 && (
                  <div className="space-y-1 rounded-lg border border-[var(--accent-coral)]/40 bg-[var(--accent-coral)]/10 p-2 text-[11px] text-[var(--accent-coral)]">
                    {voiceReport.warnings.map((w, i) => (
                      <p key={i}>• {w}</p>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {voiceReport.character_profiles.map((cp) => (
                    <span
                      key={cp.character}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px]"
                    >
                      <strong className="text-[var(--accent-gold)]">{cp.character}</strong>: {cp.line_count} lines · {cp.avg_words_per_line}w/line
                    </span>
                  ))}
                </div>
              </div>
            )}

            {craftGuideOpen && (
              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                {/* Beginner Zero-to-FADE OUT 4-Step Guided Flow */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-teal)]">
                    Beginner Journey (Start → End)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setSubTab("beats")}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-gold)]"
                    >
                      1. Plan Beats
                    </button>
                    <span className="text-[var(--text-muted)]">→</span>
                    <button
                      type="button"
                      onClick={() => setWizardOpen(true)}
                      className="rounded-full border border-[var(--accent-gold)]/50 bg-[var(--accent-gold)]/10 px-2.5 py-0.5 font-semibold text-[var(--accent-gold)]"
                    >
                      2. Write Scene (Wizard)
                    </button>
                    <span className="text-[var(--text-muted)]">→</span>
                    <button
                      type="button"
                      onClick={() => setSubTab("breakdown")}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-teal)]"
                    >
                      3. Tag Props &amp; Crew ({elements.length})
                    </button>
                    <span className="text-[var(--text-muted)]">→</span>
                    <button
                      type="button"
                      onClick={() => setExportMenuOpen(true)}
                      className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-gold)]"
                    >
                      4. Export Bound Script
                    </button>
                  </div>
                </div>
                <p className="font-semibold text-[var(--text-primary)]">{t("writer.craftGuideHint")}</p>
                <div className="grid gap-1.5 text-[11px] text-[var(--text-muted)] sm:grid-cols-3">
                  <span><strong className="text-[var(--accent-amber)]">1. Beginning (Act I):</strong> Hero&apos;s normal life → 1 event flips it</span>
                  <span><strong className="text-[var(--accent-amber)]">2. Middle (Act II):</strong> Tries, fails, midpoint twist, lowest point</span>
                  <span><strong className="text-[var(--accent-amber)]">3. End (Act III):</strong> Final choice, climax, then <code className="text-[var(--accent-teal)]">FADE OUT.</code></span>
                </div>
              </div>
            )}

            {wizardOpen && (
              <div className="space-y-3 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--bg-surface)] p-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--accent-amber)]">{t("writer.sceneWizardTitle")}</span>
                  <span className="text-[11px] text-[var(--text-muted)]">Every great scene has a Goal + Obstacle + Turn</span>
                </div>
                <div className="grid gap-2 sm:grid-cols-4">
                  <select
                    value={wizIntExt}
                    onChange={(e) => setWizIntExt(e.target.value)}
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  >
                    <option value="INT.">INT. (Interior)</option>
                    <option value="EXT.">EXT. (Exterior)</option>
                    <option value="INT./EXT.">INT./EXT.</option>
                  </select>
                  <input
                    value={wizLoc}
                    onChange={(e) => setWizLoc(e.target.value)}
                    placeholder="Location (e.g. HARBOR PIER)"
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 sm:col-span-2"
                  />
                  <select
                    value={wizTime}
                    onChange={(e) => setWizTime(e.target.value)}
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  >
                    <option value="DAY">DAY</option>
                    <option value="NIGHT">NIGHT</option>
                    <option value="DAWN">DAWN</option>
                    <option value="DUSK">DUSK</option>
                  </select>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  <input
                    value={wizChar}
                    onChange={(e) => setWizChar(e.target.value)}
                    placeholder="Lead Character"
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  />
                  <input
                    value={wizGoal}
                    onChange={(e) => setWizGoal(e.target.value)}
                    placeholder="Character Goal in this scene"
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5 sm:col-span-2"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={wizObstacle}
                    onChange={(e) => setWizObstacle(e.target.value)}
                    placeholder="Obstacle / Friction"
                    className="min-w-0 flex-1 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
                  />
                  <button
                    type="button"
                    onClick={insertWizardScene}
                    className="pc-btn-primary rounded px-3.5 py-1.5 font-semibold"
                  >
                    Insert Formatted Scene
                  </button>
                </div>
              </div>
            )}

            {/* ScriptPad-Style Title Page Strip Above Paper */}
            <button
              type="button"
              onClick={() => setTitleModalOpen(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel)]/60 py-2 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
            >
              <Plus className="h-3.5 w-3.5" />
              {projectTitle || (tpTitle && tpTitle !== "UNTITLED SCREENPLAY")
                ? `Title Page: ${projectTitle || tpTitle} · ${tpAuthor || "Director"}`
                : "Add Title Page"}
            </button>

            {/* Tactile 3D Stacked Paper Screenplay Sheet + Climatic Atmosphere + Viewfinder Brackets */}
            <SceneAtmosphereStage mode={atmosphereMode} sceneText={scriptText}>
            <div className="relative pt-1 pr-3 pb-3">
              {/* 2 Subtle Offset Stacked Revision Sheets */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-script-stack)] opacity-70 shadow-lg"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-script-stack)] opacity-90 shadow-md"
              />

              {/* Active Screenplay Sheet */}
              <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-script-sheet)] shadow-2xl">
                {/* 4 Champagne Gold Viewfinder Corner Brackets */}
                <span aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 border-l-2 border-t-2 border-[var(--accent-gold)]" />
                <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 h-4 w-4 border-r-2 border-t-2 border-[var(--accent-gold)]" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b-2 border-l-2 border-[var(--accent-gold)]" />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b-2 border-r-2 border-[var(--accent-gold)]" />

                {/* Left-Margin Coral ECG Tension Pulse SVG */}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 240"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute left-2 top-8 bottom-8 h-[calc(100%-4rem)] w-5 opacity-80"
                >
                  <polyline
                    fill="none"
                    stroke="var(--accent-coral)"
                    strokeWidth="1.6"
                    points="12,0 12,48 6,54 18,62 4,70 16,78 12,84 12,135 5,142 19,150 3,158 16,166 12,172 12,240"
                  />
                </svg>

                {/* Visual Blocks / Raw Fountain Switcher (Clean top row — zero overlap) */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-2.5 font-sans text-[10px]">
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#A1A1AA]">
                    Editor Mode
                  </span>
                  <div className="flex flex-wrap gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-canvas)] p-0.5">
                    <button
                      type="button"
                      onClick={() => setEditorMode("blocks")}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                        editorMode === "blocks"
                          ? "bg-[#FDB833] text-[#0A0A0A]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Visual Blocks
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode("beginner")}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                        editorMode === "beginner"
                          ? "bg-[#D4D4D8] text-[#0A0A0A]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Beginner + Crew
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditorMode("raw")}
                      className={`rounded-full px-2.5 py-0.5 font-semibold transition ${
                        editorMode === "raw"
                          ? "bg-[#FDB833] text-[#0A0A0A]"
                          : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      Raw Fountain
                    </button>
                  </div>
                </div>

                {editorMode === "beginner" ? (
                  <BeginnerHighlightEditor
                    value={scriptText}
                    onChange={(next) => {
                      markTyping();
                      setScriptText(next);
                    }}
                    breakdownTags={elements}
                    disabled={onSetLock}
                    onTagWord={async (word, category, colorHex, sceneIndex) => {
                      const targetSceneId = scenes[sceneIndex]?.id ?? scenes[0]?.id;
                      if (!targetSceneId) {
                        setStatusMsg(`Save draft once to create Scene 1 before tagging "${word}".`);
                        return;
                      }
                      const created = await api.addBreakdown({
                        version_id: version.id,
                        scene_id: targetSceneId,
                        category,
                        name: word,
                        notes: "Highlighted in Beginner Mode",
                        color_hex: colorHex,
                      });
                      setElements((prev) => [...prev, created]);
                      setStatusMsg(`Tagged "${word}" → ${category} (added to Crew Breakdown).`);
                      triggerReaction("celebrate", `Tagged "${word}" to ${category}!`, 2200);
                    }}
                    onRemoveTag={async (tagId) => {
                      await api.deleteBreakdown(tagId);
                      setElements((prev) => prev.filter((x) => x.id !== tagId));
                    }}
                  />
                ) : editorMode === "blocks" ? (
                  <SmartBlockScreenplayEditor
                    value={scriptText}
                    onChange={(next) => {
                      markTyping();
                      setScriptText(next);
                    }}
                    characters={characters.map((c) => c.name)}
                    locations={scenes.map((s) => s.location || "").filter(Boolean)}
                    zoomPct={zoomPct}
                    disabled={onSetLock}
                    breakdownTags={elements}
                    onTagSelection={async (selectedText, category, colorHex, sceneIndex) => {
                      const targetSceneId = scenes[sceneIndex]?.id ?? scenes[0]?.id;
                      if (!targetSceneId) {
                        setStatusMsg(`Save draft once to create Scene 1 before tagging "${selectedText}".`);
                        return;
                      }
                      try {
                        const created = await api.addBreakdown({
                          version_id: version.id,
                          scene_id: targetSceneId,
                          category,
                          name: selectedText,
                          notes: "Highlighted in DraftRoom",
                          color_hex: colorHex,
                        });
                        setElements((prev) => [...prev, created]);
                        setStatusMsg(`Tagged "${selectedText}" → ${category} (added to SceneBreakdown).`);
                        triggerReaction("celebrate", `Tagged "${selectedText}" to ${category}!`, 2200);
                      } catch (err) {
                        setStatusMsg((err as Error).message);
                      }
                    }}
                    onSlashAiCommand={async (prompt, contextText) => {
                      setAiUndoSnapshot(scriptText);
                      triggerReaction("thinking", "Executing inline /slash AI command...", 3500);
                      const res = await api.runAiDirector(
                        projectId,
                        { command: prompt, script_text: contextText, preserve_native_tone: true },
                        geminiKey || undefined,
                      );
                      triggerReaction("celebrate", "Inline block generated!", 2000);
                      return res.generated_text;
                    }}
                  />
                ) : (
                  <textarea
                    ref={editorRef}
                    rows={22}
                    disabled={onSetLock}
                    value={scriptText}
                    onChange={(e) => {
                      playTypewriterTick();
                      markTyping();
                      setScriptText(transliterateLastWord(e.target.value, scriptLang));
                    }}
                    onKeyDown={handleEditorKeyDown}
                    placeholder="1 INT. MONSOON TEA STALL - NIGHT..."
                    style={{ fontSize: `${Math.round(14 * (zoomPct / 100))}px` }}
                    className="font-screenplay w-full resize-y bg-transparent py-10 pl-10 pr-8 leading-relaxed text-[var(--text-primary)] outline-none"
                  />
                )}
              </div>
            </div>
            </SceneAtmosphereStage>

            {/* Compact Element Insert Pill Bar Below Script Card */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {ELEMENT_SNIPPETS.map((el) => (
                  <button
                    key={el.id}
                    type="button"
                    disabled={onSetLock}
                    onClick={() => insertAtCursor(el.insert)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-pill)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-gold)] disabled:opacity-40"
                  >
                    + {el.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={onSetLock}
                onClick={() => insertAtCursor("\n===\n")}
                className="rounded-md border border-dashed border-[var(--border-hairline)] bg-[var(--bg-pill)] px-3 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent-gold)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                + Add a new page
              </button>
            </div>

            {beginnerMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#FDB833]/30 bg-[#FDB833]/8 px-3 py-2 text-[11px]">
                <span className="font-medium text-[#FDB833]">
                  Zero-to-Scene Starters (1-click WGA beat):
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() =>
                      insertAtCursor(
                        "\nEXT. BUS STAND - NIGHT\n\nRain hammers the tin roof. ARJUN (25) checks a cracked phone screen, hiding a brass key inside his jacket.\n\nARJUN\nFive minutes late. Still no signal.\n"
                      )
                    }
                    className="rounded-md border border-[#FDB833]/35 bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#FDB833] disabled:opacity-40"
                  >
                    + Opening Hook
                  </button>
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() =>
                      insertAtCursor(
                        "\nINT. TEA STALL - NIGHT\n\nSteam rises between them. MEERA slides a folded envelope across the wet table.\n\nMEERA\nYou promised nobody would trace this.\n\nARJUN\n(quietly)\nThen leave before the last bus.\n"
                      )
                    }
                    className="rounded-md border border-[#FDB833]/35 bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#FDB833] disabled:opacity-40"
                  >
                    + Conflict Dialogue
                  </button>
                  <button
                    type="button"
                    disabled={onSetLock}
                    onClick={() =>
                      insertAtCursor(
                        "\nINT. CORRIDOR - CONTINUOUS\n\nFootsteps stop outside the door. The brass key drops from Arjun's pocket—clattering across the stone floor.\n\nCUT TO:\n"
                      )
                    }
                    className="rounded-md border border-[#FDB833]/35 bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[#FDB833] disabled:opacity-40"
                  >
                    + Twist Beat
                  </button>
                </div>
              </div>
            )}

            {/* Perforated 35mm Filmstrip Scene Scrubber */}
            {(() => {
              const detectedHeadings = scriptText
                .split("\n")
                .map((l) => l.trim())
                .filter((l) => /^(?:\d+[A-Za-z]?\s+)?(?:INT\.?\/EXT\.?|I\/E\.?|INT\.?|EXT\.?)\b/i.test(l));
              const filmFrames =
                detectedHeadings.length > 0
                  ? detectedHeadings
                  : scenes.map((s) => `${s.scene_number}. ${s.heading}`);
              if (filmFrames.length === 0) return null;
              return (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3 py-2">
                  {/* Top sprocket holes */}
                  <div className="mb-1.5 flex justify-between gap-2 px-1">
                    {Array.from({ length: 18 }).map((_, i) => (
                      <span key={i} className="h-1.5 w-2.5 rounded-[2px] bg-[var(--bg-canvas)] ring-1 ring-[var(--border-hairline)]" />
                    ))}
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {filmFrames.map((heading, idx) => {
                      const isActive = idx === activeFilmSceneIdx;
                      return (
                        <button
                          key={`${idx}-${heading}`}
                          type="button"
                          onClick={() => {
                            setActiveFilmSceneIdx(idx);
                            const pos = scriptText.indexOf(heading);
                            if (pos >= 0 && editorRef.current) {
                              editorRef.current.focus();
                              editorRef.current.setSelectionRange(pos, pos + heading.length);
                            }
                          }}
                          style={{
                            borderColor: isActive ? "var(--accent-gold)" : "var(--accent-amber-muted)",
                          }}
                          className={`min-w-[140px] max-w-[190px] shrink-0 rounded-md border-2 px-2.5 py-1.5 text-left text-[10px] transition ${
                            isActive
                              ? "bg-[var(--bg-pill)] text-[var(--accent-gold)] shadow"
                              : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--accent-amber-mid)]"
                          }`}
                        >
                          <div className="font-bold uppercase tracking-wider">Frame {idx + 1}</div>
                          <div className="font-screenplay truncate">{heading}</div>
                        </button>
                      );
                    })}
                  </div>
                  {/* Bottom sprocket holes */}
                  <div className="mt-1.5 flex justify-between gap-2 px-1">
                    {Array.from({ length: 18 }).map((_, i) => (
                      <span key={i} className="h-1.5 w-2.5 rounded-[2px] bg-[var(--bg-canvas)] ring-1 ring-[var(--border-hairline)]" />
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* ScriptPad-Style Bottom Status Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-panel)] px-3.5 py-2 text-[11px] text-[var(--text-muted)]">
              <div className="flex items-center gap-2">
                <span className={scriptText === version.raw_text ? "text-[#A1A1AA] font-medium" : "text-[var(--accent-gold)] font-medium"}>
                  {scriptText === version.raw_text ? "✓ Saved" : "● Unsaved edits"}
                </span>
                <span className="hidden sm:inline text-[var(--border-strong)]">|</span>
                <span className="hidden sm:inline font-mono text-[10px]">Ctrl+S to save</span>
              </div>
              <div className="flex items-center gap-3 font-mono text-[11px]">
                <span>{metrics.estPages} pg · ~{metrics.runtimeMin} min</span>
                <span>{metrics.words} words</span>
                <div className="flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => setZoomPct((z) => Math.max(75, z - 10))}
                    className="px-1 hover:text-[var(--text-primary)]"
                    aria-label="Zoom out"
                  >
                    -
                  </button>
                  <span className="w-9 text-center text-[var(--text-primary)]">{zoomPct}%</span>
                  <button
                    type="button"
                    onClick={() => setZoomPct((z) => Math.min(140, z + 10))}
                    className="px-1 hover:text-[var(--text-primary)]"
                    aria-label="Zoom in"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. AI BEAT BOARD & BOUND CREATOR */}
      {subTab === "beats" && (
        <div className="space-y-4">
          <form
            onSubmit={handleAiGenerateBeats}
            className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 md:grid-cols-12"
          >
            <input
              required
              value={conceptPrompt}
              onChange={(e) => setConceptPrompt(e.target.value)}
              placeholder={t("writer.beatPromptPlaceholder")}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs md:col-span-5"
            />
            <input
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              placeholder="Genre"
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs md:col-span-2"
            />
            <select
              aria-label={t("writer.frameworkLabel")}
              value={framework}
              onChange={(e) => setFramework(e.target.value as "3_act" | "5_act" | "15_beat" | "hero_12" | "seven_point")}
              className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs md:col-span-2"
            >
              <option value="3_act">{t("writer.fw3Act")}</option>
              <option value="5_act">{t("writer.fw5Act")}</option>
              <option value="15_beat">{t("writer.fw15Beat")}</option>
              <option value="hero_12">Hero's Journey (12 Beats)</option>
              <option value="seven_point">Seven-Point Structure (7 Beats)</option>
            </select>
            <button
              type="submit"
              disabled={busy || onSetLock}
              className="pc-btn-primary inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs md:col-span-3"
            >
              <Sparkles className="h-4 w-4" />
              {t("writer.generateBeats")}
            </button>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] md:col-span-12">
              <span className="text-[var(--text-muted)]">{t("writer.genrePresets")}:</span>
              {[
                { label: "Tamil Neo-Noir", g: "Tamil Neo-Noir Thriller", prompt: "A retired harbour inspector has 12 hours to recover a tampered manifest before the monsoon ferry sails." },
                { label: "High-Concept Thriller", g: "High-Concept Thriller", prompt: "An air-traffic rookie realizes the midnight flight on radar matches a plane that vanished ten years ago." },
                { label: "Character Drama", g: "Character Drama", prompt: "Two estranged siblings reunite to sell their ancestral cinema hall before bank foreclosure." },
                { label: "Action Heist", g: "Action Heist", prompt: "A stunt coordinator and a sound engineer stage a fake film shoot to swap a vault ledger." },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setGenre(preset.g);
                    setConceptPrompt(preset.prompt);
                  }}
                  className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[var(--text-secondary)] hover:border-[var(--accent-amber)]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </form>

          {/* Beat Cards Corkboard */}
          {beats.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
              <span className="text-[var(--text-secondary)]">
                {beats.length} Beat Cards · Use ↑ / ↓ to reorder, or convert your entire deck into Fountain scenes.
              </span>
              <button
                type="button"
                disabled={busy || onSetLock}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const res = await api.convertBeatsToScript(projectId);
                    setScriptText(res.raw_text);
                    setSubTab("writer");
                    setStatusMsg(`Converted ${res.scenes_count} beats into DraftRoom screenplay scenes.`);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold disabled:opacity-40"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Convert Beats → Screenplay
              </button>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {beats.map((b, idx) => (
              <div
                key={b.id}
                className="flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow"
                style={{ borderTopWidth: 5, borderTopColor: b.color_hex }}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 text-xs">
                    <span className="font-bold uppercase tracking-wider" style={{ color: b.color_hex }}>
                      {b.act_label} · {b.beat_type}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="Move beat up"
                        disabled={idx === 0}
                        onClick={async () => {
                          const next = [...beats];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          setBeats(next);
                          const saved = await api.reorderBeats(projectId, next.map((x) => x.id));
                          setBeats(saved);
                        }}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Move beat down"
                        disabled={idx === beats.length - 1}
                        onClick={async () => {
                          const next = [...beats];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          setBeats(next);
                          const saved = await api.reorderBeats(projectId, next.map((x) => x.id));
                          setBeats(saved);
                        }}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => api.deleteBeat(b.id).then(() => setBeats((prev) => prev.filter((x) => x.id !== b.id)))}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <h4 className="mt-1.5 text-sm font-bold">{b.title}</h4>
                  <p className="mt-1 text-xs text-[var(--text-secondary)]">{b.summary}</p>
                </div>

                <button
                  type="button"
                  disabled={busy || onSetLock}
                  onClick={() => handleExpandBeat(b)}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] py-1.5 text-xs font-semibold hover:border-[var(--accent-amber)]"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-[var(--accent-sky)]" />
                  {t("writer.expandToScene")}
                </button>
              </div>
            ))}

            {/* Add Manual Beat Card */}
            <form
              onSubmit={handleAddCustomBeat}
              className="flex flex-col justify-between space-y-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] p-4 text-xs"
            >
              <div className="space-y-2">
                <select
                  value={newBeatAct}
                  onChange={(e) => setNewBeatAct(e.target.value)}
                  className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1"
                >
                  <option>Act I</option>
                  <option>Act II-A</option>
                  <option>Act II-B</option>
                  <option>Act III</option>
                </select>
                <input
                  required
                  value={newBeatTitle}
                  onChange={(e) => setNewBeatTitle(e.target.value)}
                  placeholder="New beat title..."
                  className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
                <textarea
                  rows={2}
                  value={newBeatSummary}
                  onChange={(e) => setNewBeatSummary(e.target.value)}
                  placeholder="What happens in this beat..."
                  className="w-full rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                />
              </div>
              <button type="submit" disabled={onSetLock} className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-strong)] py-1.5 font-semibold hover:bg-[var(--bg-elevated)]">
                <Plus className="h-3.5 w-3.5" />
                Add Beat Card
              </button>
            </form>
          </div>

          <StoryCanvasBeats
            blocks={(() => {
              let scNo = 0;
              return parseFountainToBlocks(scriptText).map((b, i) => {
                if (b.type === "slugline") scNo += 1;
                return {
                  id: `scb-${i}`,
                  kind: b.type,
                  text: b.text,
                  sceneNumber: String(Math.max(1, scNo)),
                };
              });
            })()}
            onReorderBlocks={(nextBlocks) => {
              setAiUndoSnapshot(scriptText);
              setScriptText(
                blocksToFountain(
                  nextBlocks.map((b) => ({ type: b.kind, text: b.text })),
                ),
              );
            }}
            onJumpToScene={() => setSubTab("writer")}
          />
        </div>
      )}

      {/* 2B. INTERACTIVE CRAFT & STRUCTURE LAB (Story vs Scene vs Structure vs Screenplay + AI Arena) */}
      {subTab === "craft" && (
        <div className="space-y-6">
          {(() => {
            let scNo = 0;
            const draftBlocks: DraftBlock[] = parseFountainToBlocks(scriptText).map((b, i) => {
              if (b.type === "slugline") scNo += 1;
              return {
                id: `sc-${i}`,
                kind: b.type,
                text: b.text,
                sceneNumber: String(Math.max(1, scNo)),
              };
            });
            return (
              <StructureLabTab
                blocks={draftBlocks}
                onApplyOrder={(reordered, structureName) => {
                  setAiUndoSnapshot(scriptText);
                  setScriptText(
                    blocksToFountain(
                      reordered.map((b) => ({ type: b.kind, text: b.text })),
                    ),
                  );
                  setStatusMsg(`Applied "${structureName}" scene order to DraftRoom (Undo available).`);
                }}
              />
            );
          })()}
          <GuidedDraftStudio />
          <CraftAndStructureLab
          projectId={projectId}
          projectTitle={projectTitle || tpTitle}
          scriptText={scriptText}
          geminiKey={geminiKey}
          onAdoptStructure={(fwId, fwName) => {
            const mapFw: Record<string, "3_act" | "5_act" | "15_beat" | "hero_12" | "seven_point"> = {
              save_the_cat: "15_beat",
              three_act: "3_act",
              heros_journey: "hero_12",
              interval_nonlinear: "5_act",
            };
            setFramework(mapFw[fwId] ?? "15_beat");
            setSubTab("beats");
            setStatusMsg(`Adopted ${fwName} — click Generate Beats to map your scenes!`);
          }}
        />
        </div>
      )}

      {/* 3. STUDIOBINDER-STYLE ELEMENT BREAKDOWN & STRIPBOARD */}
      {subTab === "breakdown" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div>
              <h3 className="text-base font-bold">{t("writer.breakdownTitle")}</h3>
              <p className="text-xs text-[var(--text-muted)]">Color-coded Props, Wardrobe, VFX, Vehicles, Sound & Stunts per scene.</p>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleAutoBreakdown}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs"
            >
              <Wand2 className="h-4 w-4" />
              {t("writer.autoBreakdown")}
            </button>
          </div>

          <form onSubmit={handleAddTag} className="flex flex-wrap gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs">
            <select
              value={tagSceneId || scenes[0]?.id || ""}
              onChange={(e) => setTagSceneId(Number(e.target.value))}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
            >
              {scenes.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  Sc {sc.scene_number}: {sc.heading}
                </option>
              ))}
            </select>
            <select
              value={tagCategory}
              onChange={(e) => setTagCategory(e.target.value)}
              className="rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
            >
              {BREAKDOWN_CATEGORIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              placeholder="Element name (e.g. Brass Lantern)..."
              className="min-w-[200px] flex-1 rounded border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
            />
            <button type="submit" disabled={onSetLock} className="pc-btn-primary rounded-lg px-3 py-1.5 font-semibold">
              + Tag Element
            </button>
          </form>

          <div className="space-y-3">
            {scenes.map((sc) => {
              const scElems = elements.filter((el) => el.scene_id === sc.id);
              return (
                <div
                  key={sc.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
                  style={{ borderLeftWidth: 6, borderLeftColor: sc.int_ext.includes("EXT") ? "#34d399" : "#38bdf8" }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-screenplay text-sm font-bold">
                      {sc.scene_number}. {sc.heading}
                    </span>
                    <span className="text-xs text-[var(--text-muted)]">
                      {sc.int_ext} · {sc.time_of_day}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {scElems.length === 0 ? (
                      <span className="text-xs text-[var(--text-muted)]">No tagged elements yet — click Auto-Tag Elements above.</span>
                    ) : (
                      scElems.map((el) => (
                        <span
                          key={el.id}
                          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium"
                          style={{ borderColor: el.color_hex, backgroundColor: `${el.color_hex}20` }}
                        >
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: el.color_hex }} />
                          <strong>{el.category}:</strong> {el.name}
                          <button
                            type="button"
                            onClick={() => api.deleteBreakdown(el.id).then(() => setElements((prev) => prev.filter((x) => x.id !== el.id)))}
                            className="ml-1 opacity-60 hover:opacity-100"
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. STORY BIBLE */}
      {subTab === "bible" && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBibleSaving(true);
            try {
              const saved = await api.saveStoryBible(projectId, {
                logline: bibleLogline,
                synopsis: bibleSynopsis,
                writers_notes: bibleNotes,
              });
              setBibleChars(saved.characters);
              setBibleLocs(saved.locations);
              setStatusMsg("Story Bible saved.");
            } finally {
              setBibleSaving(false);
            }
          }}
          className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-[var(--text-primary)]">Story Bible</h3>
              <p className="text-[var(--text-muted)]">
                Your script's one-pager for pitches, StoryPulse context, and rewrite continuity.
              </p>
            </div>
            <button
              type="submit"
              disabled={bibleSaving || onSetLock}
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 font-semibold disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              {bibleSaving ? "Saving..." : "Save Story Bible"}
            </button>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Logline</span>
            <input
              value={bibleLogline}
              onChange={(e) => setBibleLogline(e.target.value)}
              placeholder="A one-sentence summary of your story..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Synopsis</span>
            <textarea
              rows={5}
              value={bibleSynopsis}
              onChange={(e) => setBibleSynopsis(e.target.value)}
              placeholder="2-3 paragraphs covering setup, midpoint reversal, and ending..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Characters ({bibleChars.length})
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {bibleChars.length === 0 ? (
                  <span className="text-[var(--text-muted)]">Characters auto-populate as you write dialogue.</span>
                ) : (
                  bibleChars.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-semibold"
                    >
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.color_hex }} />
                      {c.name}
                    </span>
                  ))
                )}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Locations ({bibleLocs.length})
              </span>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {bibleLocs.length === 0 ? (
                  <span className="text-[var(--text-muted)]">Locations extracted from scene headings appear here.</span>
                ) : (
                  bibleLocs.map((l) => (
                    <span
                      key={l.id}
                      className="rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium"
                    >
                      {l.int_ext}. {l.name}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">Writer's Notes</span>
            <textarea
              rows={4}
              value={bibleNotes}
              onChange={(e) => setBibleNotes(e.target.value)}
              placeholder="Themes, tone, comparable titles, research..."
              className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
            />
          </label>
        </form>
      )}

      {/* 5. SHOOTING SCHEDULE STRIPBOARD */}
      {subTab === "schedule" && (
        <div className="space-y-4">
          {(() => {
            let scNo = 0;
            const stripBlocks: ScriptBlockItem[] = parseFountainToBlocks(scriptText).map((b, i) => {
              if (b.type === "slugline") scNo += 1;
              return {
                id: `sb-${i}`,
                kind: b.type,
                text: b.text,
                sceneNumber: String(Math.max(1, scNo)),
              };
            });
            const stripAnnotations = scanCrewElements(stripBlocks);
            return (
              <ShotDeckStripboard
                projectTitle={tpTitle || "DR.SCREENPLAY"}
                director={tpAuthor || "KGR"}
                blocks={stripBlocks}
                annotations={stripAnnotations}
              />
            );
          })()}
          <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] text-[var(--text-secondary)]">
            <a
              href={api.callSheetPdfUrl(projectId)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-amber)]"
            >
              <FileDown className="h-3.5 w-3.5 text-[var(--accent-amber)]" />
              Call Sheet PDF
            </a>
            <a
              href={api.productionBinderZipUrl(projectId)}
              target="_blank"
              rel="noreferrer"
              className="pc-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold"
            >
              <Download className="h-3.5 w-3.5" />
              Production Binder (.zip)
            </a>
          </div>
        </div>
      )}

      {/* 6. SHOOT BUDGET & COST ESTIMATOR */}
      {subTab === "budget" && (
        <div className="space-y-4 text-xs">
          {(() => {
            let scNo = 0;
            const stripBlocks: ScriptBlockItem[] = parseFountainToBlocks(scriptText).map((b, i) => {
              if (b.type === "slugline") scNo += 1;
              return {
                id: `bd-${i}`,
                kind: b.type,
                text: b.text,
                sceneNumber: String(Math.max(1, scNo)),
              };
            });
            const strips = buildAutoStripboard(stripBlocks, scanCrewElements(stripBlocks));
            return (
              <ShootBudgetEstimator
                projectTitle={tpTitle || "DR.SCREENPLAY"}
                strips={strips}
              />
            );
          })()}
        </div>
      )}
      <BoundScriptModal
        open={boundModalOpen}
        versionId={version.id}
        defaultWatermark={pdfWatermark}
        rawScriptText={scriptText}
        scenes={scenes}
        characters={characters}
        onClose={() => setBoundModalOpen(false)}
      />
      {doctorOpen && (
        <div
          onClick={() => setDoctorOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-[#2C2C2E] bg-[#0A0A0A] p-4"
          >
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setDoctorOpen(false)}
                className="inline-flex items-center gap-1 rounded border border-[#2C2C2E] bg-[#161618] px-2.5 py-1 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="h-3.5 w-3.5" /> Close
              </button>
            </div>
            <CodeFirstDoctorPanel
              blocks={liveDraftBlocks}
              scriptTitle={projectTitle || tpTitle || "SCREENPLAY"}
            />
          </div>
        </div>
      )}

      <ScreenplayAcademyModal open={academyOpen} onClose={() => setAcademyOpen(false)} />
    </div>
  );
}
