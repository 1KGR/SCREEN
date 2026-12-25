import { useEffect, useState } from "react";
import { CinemaLearnTab } from "./CinemaLearnTab";
import { BookOpen, FlaskConical, ShieldCheck, Sparkles, X } from "lucide-react";
import { api, type StoryMentorReport } from "../lib/api";
import { Deep20SectionView } from "./StoryPulseCharts";

export type HubToolTab = "lab" | "verify" | "showcase" | "learn" | null;

interface Props {
  activeTab: HubToolTab;
  onClose: () => void;
}

const LAB_TOOLS = [
  { id: "roast", label: "Unfiltered Cut" },
  { id: "cast", label: "Dream Cast" },
  { id: "predict", label: "Box Office Predictor" },
  { id: "dna", label: "Writing DNA" },
  { id: "ott", label: "OTT Fit Score" },
  { id: "synopsis", label: "Synopsis Quick-Read" },
];

const INDUSTRIES = ["Tamil", "Hindi", "Telugu", "Malayalam", "Kannada", "Bengali", "Marathi", "English & International"];

const OFFLINE_SHOWCASE_SAMPLES: Array<{
  slug: string;
  title: string;
  subtitle: string;
  tier: string;
  craft_score: number;
  market_score: number;
  logline: string;
  report: StoryMentorReport;
}> = [
  {
    slug: "midnight-convoy",
    title: "MIDNIGHT CONVOY",
    subtitle: "Neo-Noir Action Thriller · Sample Coverage Showcase",
    tier: "Theatrical + Pan-Indian OTT",
    craft_score: 91,
    market_score: 88,
    logline: "A disgraced highway inspector intercepts an unmarked ambulance before dawn and uncovers the district collector's forged manifest.",
    report: {
      structure_match: {
        framework: "Two-Half Indian Feature / Save the Cat",
        match_pct: 92,
        why: "Strong inciting trap by 11%, sharp Interval turn at the 50% toll plaza standoff, and escalating ticking clock.",
        how_to_elevate: ["Trim Scene 14 exposition by 2 lines", "Deepen antagonist counter-offer in Act II-B"],
      },
      craft_tier: {
        badge: "GREENLIGHT READY",
        craft_score: 91,
        market_score: 88,
        commercial_note: "High visual propulsion with tight single-night containment budget.",
      },
      conflict_ecosystem: {
        core_goal: "Deliver the recovered black-box ledger to the magistrate before sunrise.",
        ticking_clock: "6 hours until the border checkpoint seals at 05:30 AM.",
        opposition_layers: ["Corrupt Highway Patrol", "Cartel Fixer", "Inspector's Own Suspension Record"],
        payoff_earned_note: "The wet-paper carbon transfer planted in Scene 3 resolves the finale ambush.",
      },
      pacing_curve: [
        { scene_number: "1", heading: "EXT. NH-48 TOLL GATE - NIGHT", tension: 58, note: "Moody setup + forged seal plant" },
        { scene_number: "8", heading: "INT. AMBULANCE CAB - NIGHT", tension: 74, note: "First irreversible discovery" },
        { scene_number: "18", heading: "EXT. CHECKPOST BRIDGE - MIDNIGHT", tension: 89, note: "Interval reversal under rain" },
        { scene_number: "32", heading: "INT. MAGISTRATE BUNKER - DAWN", tension: 95, note: "All-is-lost turn & ledger reveal" },
      ],
      strengths: [
        { area: "Visual Action", detail: "Minimal dialogue; tension carried by headlights, rain, and radio static." },
        { area: "Character Agency", detail: "Protagonist drives every turn through tactical choices." },
      ],
      needs_work: [
        { area: "Mid-Act Breathing Room", finding: "Scenes 21–23 stay at constant high volume.", how_to_fix: "Insert a quiet character confession before the bridge ambush." },
      ],
      beat_coaching: [
        { beat: "Opening Image", current_scene: "Sc. 1", status: "Strong", lesson: "Establishes rain-soaked highway isolation immediately." },
        { beat: "Interval / Midpoint", current_scene: "Sc. 18", status: "Peak", lesson: "Raises personal stakes with the decoy ambulance twist." },
      ],
      critic_report: {
        headline: "Lean, kinetic nocturnal thriller with strong OTT & theatrical legs.",
        verdict_stars: "4.5 / 5",
        theme_note: "Institutional complicity vs. one stubborner witness.",
        audience_hook: "Relentless one-night countdown.",
        visual_potential: "High — wet asphalt reflections, tungsten cab interiors, rain chiaroscuro.",
        review_body: "Tightly engineered genre piece built for high visual tension and low location sprawl.",
        engine: "Dr.Screenplay Offline Showcase",
      },
      action_plan: [
        "Tighten Scene 14 radio monologue into a 2-line exchange.",
        "Highlight the broken taillight motif before Act III.",
      ],
      radar_9: [
        { axis: "Hook", score: 92 },
        { axis: "Theme", score: 89 },
        { axis: "Character", score: 93 },
        { axis: "Conflict", score: 90 },
        { axis: "Structure", score: 91 },
        { axis: "Pacing", score: 88 },
        { axis: "Dialogue", score: 87 },
        { axis: "Visuals", score: 94 },
        { axis: "Market", score: 88 },
      ],
    },
  },
];

async function sha256Hex(textOrBuffer: string | ArrayBuffer): Promise<string> {
  const data = typeof textOrBuffer === "string" ? new TextEncoder().encode(textOrBuffer) : new Uint8Array(textOrBuffer);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function StoryLabAndVerifyModal({ activeTab, onClose }: Props) {
  const [tab, setTab] = useState<"lab" | "verify" | "showcase" | "learn">(activeTab || "lab");
  const [learnFilter, setLearnFilter] = useState<"All" | "Guide" | "Craft" | "Industry" | "Tools">("All");

  // StoryLab state
  const [labTool, setLabTool] = useState("roast");
  const [industry, setIndustry] = useState("Tamil");
  const [labText, setLabText] = useState(
    'INT. CHECKPOST HIGHWAY - NIGHT\nRain lashes the seized lorry. ARJUN checks the manifest — two names are scratched out.',
  );
  const [labResult, setLabResult] = useState<{ headline: string; score: number; bullets: string[]; ai_narrative: string; engine: string } | null>(null);
  const [labBusy, setLabBusy] = useState(false);

  // Verify Seal state
  const [verifyQuery, setVerifyQuery] = useState("");
  const [verifyResult, setVerifyResult] = useState<{
    verified: boolean;
    message?: string;
    certificate?: { cert_code: string; title: string; author: string; sha256_hash: string; created_at: string };
  } | null>(null);
  const [liveFingerprintText, setLiveFingerprintText] = useState("1 INT. TEA STALL - NIGHT\nRain hammers the tin awning.");
  const [liveHash, setLiveHash] = useState("");

  // Showcase state
  const [samples, setSamples] = useState<Array<{ slug: string; title: string; subtitle: string; tier: string; craft_score: number; market_score: number; logline: string; report: StoryMentorReport }>>([]);

  useEffect(() => {
    if (activeTab) setTab(activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (tab === "showcase" && samples.length === 0) {
      api
        .listSampleReports()
        .then((res) => setSamples(res.length > 0 ? res : OFFLINE_SHOWCASE_SAMPLES))
        .catch(() => setSamples(OFFLINE_SHOWCASE_SAMPLES));
    }
  }, [tab, samples.length]);

  useEffect(() => {
    if (typeof crypto !== "undefined" && crypto.subtle) {
      sha256Hex(liveFingerprintText).then(setLiveHash).catch(() => {});
    }
  }, [liveFingerprintText]);

  if (!activeTab) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header & Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
          <div className="flex flex-wrap gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setTab("lab")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${tab === "lab" ? "pc-btn-primary" : "border border-[var(--border-subtle)] text-[var(--text-muted)]"}`}
            >
              <FlaskConical className="h-3.5 w-3.5" />
              StoryLab (5 AI Tools + Synopsis)
            </button>
            <button
              type="button"
              onClick={() => setTab("verify")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${tab === "verify" ? "pc-btn-primary" : "border border-[var(--border-subtle)] text-[var(--text-muted)]"}`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Verify Draft Seal
            </button>
            <button
              type="button"
              onClick={() => setTab("showcase")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${tab === "showcase" ? "pc-btn-primary" : "border border-[var(--border-subtle)] text-[var(--text-muted)]"}`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Sample Reports Showcase
            </button>
            <button
              type="button"
              onClick={() => setTab("learn")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold ${tab === "learn" ? "pc-btn-primary" : "border border-[var(--border-subtle)] text-[var(--text-muted)]"}`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Learn
            </button>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto p-5 text-xs">
          {tab === "lab" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {LAB_TOOLS.map((lt) => (
                  <button
                    key={lt.id}
                    type="button"
                    onClick={() => setLabTool(lt.id)}
                    className={`rounded-md border px-3 py-1.5 font-semibold ${labTool === lt.id ? "border-[var(--accent-amber)] bg-amber-500/15 text-[var(--accent-amber)]" : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"}`}
                  >
                    {lt.label}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-12">
                <div className="space-y-2 md:col-span-8">
                  <textarea
                    rows={6}
                    value={labText}
                    onChange={(e) => setLabText(e.target.value)}
                    placeholder="Paste a scene or synopsis (up to 10,000 characters)..."
                    className="font-screenplay w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 text-xs"
                  />
                </div>
                <div className="space-y-2.5 md:col-span-4">
                  <label className="block">
                    <span className="font-semibold text-[var(--text-muted)]">Film Industry</span>
                    <select
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      {INDUSTRIES.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={labBusy || !labText.trim()}
                    onClick={async () => {
                      setLabBusy(true);
                      try {
                        setLabResult(await api.runStoryLab({ tool: labTool, text: labText, industry }));
                      } finally {
                        setLabBusy(false);
                      }
                    }}
                    className="pc-btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 font-semibold"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {labBusy ? "Running..." : "Run StoryLab AI"}
                  </button>
                </div>
              </div>

              {labResult && (
                <div className="space-y-2 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--bg-canvas)] p-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-[var(--accent-amber)]">{labResult.headline}</h4>
                    <span className="rounded-full bg-[var(--bg-surface)] px-3 py-0.5 font-bold text-[var(--accent-sky)]">
                      Score: {labResult.score}/100 · {labResult.engine}
                    </span>
                  </div>
                  <ul className="space-y-1 text-[var(--text-primary)]">
                    {labResult.bullets.map((b, i) => (
                      <li key={i} className="border-l-2 border-[var(--accent-amber)]/60 pl-2.5 py-0.5">
                        {b}
                      </li>
                    ))}
                  </ul>
                  {labResult.ai_narrative && <p className="pt-1 text-[var(--text-secondary)]">{labResult.ai_narrative}</p>}
                </div>
              )}
            </div>
          )}

          {tab === "verify" && (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <h4 className="font-bold text-[var(--accent-amber)]">Verify Certificate ID or SHA-256 Hash</h4>
                <div className="flex gap-2">
                  <input
                    value={verifyQuery}
                    onChange={(e) => setVerifyQuery(e.target.value)}
                    placeholder="DS-2026-XXXXXX or 64-char SHA-256..."
                    className="min-w-0 flex-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!verifyQuery.trim()) return;
                      setVerifyResult(await api.verifySeal(verifyQuery.trim()));
                    }}
                    className="pc-btn-primary rounded-lg px-4 py-2 font-semibold"
                  >
                    Verify
                  </button>
                </div>
                <label className="block rounded-lg border border-dashed border-[var(--border-strong)] p-3">
                  <span className="font-semibold text-[var(--text-secondary)]">Or drop script file to hash locally (never uploaded):</span>
                  <input
                    type="file"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const hex = await sha256Hex(await f.arrayBuffer());
                      setVerifyQuery(hex);
                      setVerifyResult(await api.verifySeal(hex));
                    }}
                    className="mt-1.5 block w-full"
                  />
                </label>
                {verifyResult && (
                  <div className={`rounded-lg border p-3 ${verifyResult.verified ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" : "border-amber-500/40 bg-amber-500/10 text-amber-200"}`}>
                    {verifyResult.verified && verifyResult.certificate ? (
                      <div className="space-y-1">
                        <p className="font-bold">Verified: {verifyResult.certificate.cert_code}</p>
                        <p>Title: {verifyResult.certificate.title} · Author: {verifyResult.certificate.author}</p>
                        <p>Registered UTC: {verifyResult.certificate.created_at}</p>
                      </div>
                    ) : (
                      <p>{verifyResult.message}</p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                <h4 className="font-bold text-[var(--accent-sky)]">Live Client-Side Fingerprint Tester</h4>
                <textarea
                  rows={4}
                  value={liveFingerprintText}
                  onChange={(e) => setLiveFingerprintText(e.target.value)}
                  className="font-screenplay w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5"
                />
                <div className="rounded bg-[var(--bg-surface)] p-2.5 font-mono text-[10px] break-all text-[var(--accent-amber)]">
                  SHA-256: {liveHash}
                </div>
              </div>
            </div>
          )}

          {tab === "showcase" && (
            <div className="space-y-4">
              {samples.map((s) => (
                <div key={s.slug} className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--bg-canvas)] p-4">
                    <div>
                      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-[var(--accent-amber)]">
                        {s.tier}
                      </span>
                      <h3 className="mt-1 text-lg font-bold">{s.title}</h3>
                      <p className="text-[var(--text-muted)]">{s.subtitle}</p>
                      <p className="mt-1 text-[var(--text-secondary)]">{s.logline}</p>
                    </div>
                    <div className="flex gap-4 text-center">
                      <div className="rounded-lg bg-[var(--bg-surface)] px-4 py-2">
                        <p className="text-xl font-bold text-[var(--accent-amber)]">{s.craft_score}</p>
                        <span className="text-[10px] text-[var(--text-muted)]">CRAFT</span>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-surface)] px-4 py-2">
                        <p className="text-xl font-bold text-[var(--accent-sky)]">{s.market_score}</p>
                        <span className="text-[10px] text-[var(--text-muted)]">MARKET</span>
                      </div>
                    </div>
                  </div>
                  <Deep20SectionView report={s.report} />
                </div>
              ))}
            </div>
          )}

          {tab === "learn" && (
            <div className="space-y-4">
              <CinemaLearnTab />
              <div className="flex flex-wrap gap-1.5">
                {(["All", "Guide", "Craft", "Industry", "Tools"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setLearnFilter(cat)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold ${learnFilter === cat ? "pc-btn-primary" : "border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"}`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  { cat: "Guide", title: "Fountain Screenplay Format for First-Timers", body: "Use INT./EXT. LOCATION - TIME for headings, concise visual Action lines, ALL-CAPS Character cues, and short Parentheticals only when delivery is non-obvious." },
                  { cat: "Craft", title: "Save the Cat 15-Beat & Indian 2-Half Structure", body: "Anchor your Inciting Incident by 10–12%, Break Into Two by 25%, and place an irreversible Interval / Midpoint reveal at 50% so Act II-B escalates." },
                  { cat: "Industry", title: "Show, Don't Tell & Scene Turns", body: "Never write what a character feels inside their head. Express emotion through props, silences, and blocking — and ensure power shifts by the end of every scene." },
                  { cat: "Tools", title: "SHA-256 Draft Seal & Prior-Existence Proof", body: "Download your Draft Seal PDF in StoryPulse to record a cryptographic SHA-256 fingerprint and UTC timestamp (aligned with Section 63 BSA digital evidence standards) before pitching." },
                ]
                  .filter((item) => learnFilter === "All" || item.cat === learnFilter)
                  .map((item) => (
                    <div key={item.title} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                      <span className="rounded bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--accent-amber)]">
                        {item.cat}
                      </span>
                      <h4 className="mt-2 text-sm font-bold text-[var(--text-primary)]">{item.title}</h4>
                      <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{item.body}</p>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
