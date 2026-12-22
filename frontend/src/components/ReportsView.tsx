import { useEffect, useState } from "react";
import { Award, Briefcase, Check, CheckCircle2, FileDown, Share2, Sparkles, Wrench } from "lucide-react";
import { api, type DualReportBundle } from "../lib/api";

interface Props {
  projectId: number;
  onWorkOnWeakSpot?: (area: string, finding: string, fix: string) => void;
}

export function ReportsView({ projectId, onWorkOnWeakSpot }: Props) {
  const [kind, setKind] = useState<"creator" | "producer">("creator");
  const [bundle, setBundle] = useState<DualReportBundle | null>(null);
  const [busy, setBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  async function loadBundle() {
    setBusy(true);
    try {
      setBundle(await api.getReportBundle(projectId));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    loadBundle().catch(() => {});
  }, [projectId]);

  const creator = bundle?.creator_report;
  const producer = bundle?.producer_pitch;

  return (
    <div className="space-y-5">
      {/* Header & 2-Version Switcher */}
      <div className="pc-cinema-backdrop flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-lg">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-amber)]">
            DR.SCREENPLAY REPORT FILE
          </span>
          <h2 className="font-cinema mt-1 text-2xl font-bold tracking-tight">
            Report File — Creator Critic &amp; Producer Pitch
          </h2>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Switch between an unfiltered Creator Critic review and a submission-ready Producer Pitch Report Card. Both export to PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setKind("creator")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold ${
                kind === "creator" ? "pc-btn-primary" : "text-[var(--text-muted)]"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Creator Critic Report
            </button>
            <button
              type="button"
              onClick={() => setKind("producer")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-semibold ${
                kind === "producer" ? "pc-btn-primary" : "text-[var(--text-muted)]"
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              Producer Pitch Report Card
            </button>
          </div>

          <a
            href={api.reportPdfUrl(projectId, kind)}
            target="_blank"
            rel="noreferrer"
            className="pc-btn-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
          >
            <FileDown className="h-3.5 w-3.5" />
            Download {kind === "creator" ? "Creator" : "Producer"} PDF
          </a>

          <button
            type="button"
            onClick={async () => {
              const res = await api.createPitchShareLink(projectId);
              const full = `${window.location.origin}/${res.share_path}`;
              setShareUrl(full);
              navigator.clipboard?.writeText(full);
              setShareCopied(true);
              setTimeout(() => setShareCopied(false), 2500);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold hover:border-[var(--accent-amber)]"
          >
            {shareCopied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Share2 className="h-3.5 w-3.5 text-[var(--accent-sky)]" />}
            {shareCopied ? "Pitch Link Copied!" : "Share Pitch Link"}
          </button>
        </div>
      </div>

      {shareUrl && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-sky)]/40 bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
          <span className="text-[var(--text-secondary)]">
            Read-Only Producer Pitch Link:{" "}
            <a href={shareUrl} target="_blank" rel="noreferrer" className="font-mono text-[var(--accent-sky)] underline">
              {shareUrl}
            </a>
          </span>
        </div>
      )}

      {busy && !bundle && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
          Building Report File...
        </div>
      )}

      {/* VERSION 1: CREATOR CRITIC REPORT */}
      {kind === "creator" && creator && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <span className="text-[11px] font-bold uppercase text-[var(--accent-amber)]">
                CREATOR CRITIC VERDICT · {creator.version_label}
              </span>
              <h3 className="mt-1 text-lg font-bold">{creator.critic_verdict.headline}</h3>
              <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{creator.critic_verdict.review_body}</p>
            </div>
            <div className="flex gap-3 text-center">
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2">
                <p className="text-2xl font-extrabold text-[var(--accent-amber)]">{creator.craft_score}</p>
                <span className="text-[10px] text-[var(--text-muted)]">CRAFT SCORE</span>
              </div>
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2">
                <p className="text-sm font-bold text-[var(--accent-sky)]">{creator.critic_verdict.verdict_stars}</p>
                <span className="text-[10px] text-[var(--text-muted)]">CRITIC RATING</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-[var(--bg-surface)] p-4">
              <h4 className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                What Works (Strengths)
              </h4>
              {creator.strengths.map((s, i) => (
                <div key={i} className="rounded bg-[var(--bg-canvas)] p-2.5">
                  <strong className="text-[var(--text-primary)]">{s.area}</strong>
                  <p className="mt-0.5 text-[var(--text-secondary)]">{s.detail}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-xl border border-amber-500/30 bg-[var(--bg-surface)] p-4">
              <h4 className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--accent-amber)]">
                <Wrench className="h-3.5 w-3.5" />
                Weak Spots &amp; Concrete Fixes
              </h4>
              {creator.weak_spots_and_fixes.length === 0 ? (
                <div className="rounded bg-[var(--bg-canvas)] p-3 text-[var(--text-secondary)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[var(--text-primary)]">Dialogue Subtext &amp; Scene Trim</strong>
                    {onWorkOnWeakSpot && (
                      <button
                        type="button"
                        onClick={() =>
                          onWorkOnWeakSpot(
                            "Dialogue Subtext & Scene Trim",
                            "Trim exposition and sharpen physical subtext in key confrontation scenes.",
                            "Enter scenes late, cut on-the-nose lines, and let a prop or silence carry the turn."
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-amber)]/50 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-amber)] hover:bg-amber-500/20"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI — Polish Subtext
                      </button>
                    )}
                  </div>
                  <p className="mt-1 text-[var(--text-muted)]">
                    No structural blockers flagged. Focus next on entering scenes 2 lines later and tightening dialogue turns.
                  </p>
                </div>
              ) : (
                creator.weak_spots_and_fixes.map((w, i) => (
                <div key={i} className="rounded bg-[var(--bg-canvas)] p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[var(--text-primary)]">{w.area}</strong>
                    {onWorkOnWeakSpot && (
                      <button
                        type="button"
                        onClick={() => onWorkOnWeakSpot(w.area, w.finding, w.how_to_fix)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-amber)]/50 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-amber)] hover:bg-amber-500/20"
                      >
                        <Sparkles className="h-3 w-3" />
                        AI — Work On This
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-[var(--text-muted)]">{w.finding}</p>
                  <p className="mt-1 text-[var(--accent-sky)]">Fix: {w.how_to_fix}</p>
                </div>
              )))}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <h4 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Add-On Craft Suggestions
            </h4>
            <ul className="space-y-1 text-[var(--text-secondary)]">
              {creator.add_on_suggestions.map((sug, i) => (
                <li key={i} className="border-l-2 border-[var(--accent-amber)]/60 pl-3 py-0.5">
                  {sug}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* VERSION 2: PRODUCER PITCH REPORT CARD */}
      {kind === "producer" && producer && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--accent-amber)]/40 bg-[var(--bg-surface)] p-5">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-amber)]">
                PRODUCER PITCH REPORT CARD · {producer.version_label}
              </span>
              <h3 className="font-cinema mt-1 text-2xl font-bold">{producer.movie_name}</h3>
              <p className="text-[var(--text-muted)]">Creator / Director: {producer.director_writer}</p>
            </div>
            <div className="flex gap-3 text-center">
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2">
                <p className="text-2xl font-extrabold text-[var(--accent-amber)]">{producer.market_viability.market_score}</p>
                <span className="text-[10px] text-[var(--text-muted)]">MARKET SCORE</span>
              </div>
              <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 py-2">
                <p className="text-2xl font-extrabold text-emerald-400">{producer.ai_endorsement.readiness_pct}%</p>
                <span className="text-[10px] text-[var(--text-muted)]">PITCH READY</span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[var(--accent-amber)]">Logline</h4>
                <p className="mt-1 text-sm font-medium text-[var(--text-primary)]">{producer.logline}</p>
              </div>
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">Synopsis</h4>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{producer.synopsis}</p>
              </div>
              <div>
                <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">Basic Treatment &amp; Shoot Scope</h4>
                <p className="mt-1 leading-relaxed text-[var(--text-secondary)]">{producer.basic_treatment}</p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h4 className="font-bold uppercase tracking-wider text-[var(--accent-sky)]">Story Flow (Act Structure)</h4>
              <div className="space-y-1.5">
                {producer.story_flow.map((f, i) => (
                  <p key={i} className="rounded bg-[var(--bg-canvas)] p-2.5 text-[var(--text-secondary)]">
                    {f}
                  </p>
                ))}
              </div>
              <h4 className="pt-1 font-bold uppercase tracking-wider text-[var(--text-muted)]">Market &amp; Platform Fit</h4>
              <p className="text-[var(--text-primary)]">
                <strong>Tier:</strong> {producer.market_viability.tier} · {producer.market_viability.box_office_tier}
              </p>
              <p className="text-[var(--accent-sky)]">
                <strong>Platforms:</strong> {producer.market_viability.ott_platforms.join(" · ")}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <h4 className="mb-2.5 inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--accent-amber)]">
              <Award className="h-4 w-4" />
              AI Endorsement Report (Strengths, Freshness &amp; Audience Pull)
            </h4>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded bg-[var(--bg-canvas)] p-3">
                <strong className="text-emerald-400">What Is Strong</strong>
                <ul className="mt-1 space-y-1 text-[var(--text-secondary)]">
                  {producer.ai_endorsement.what_is_strong.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded bg-[var(--bg-canvas)] p-3">
                <strong className="text-[var(--accent-amber)]">What Feels Fresh</strong>
                <p className="mt-1 text-[var(--text-secondary)]">{producer.ai_endorsement.what_feels_fresh}</p>
              </div>
              <div className="rounded bg-[var(--bg-canvas)] p-3">
                <strong className="text-[var(--accent-sky)]">Audience Pull &amp; Comparables</strong>
                <p className="mt-1 text-[var(--text-secondary)]">{producer.ai_endorsement.audience_reach}</p>
                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Comps: {producer.market_viability.comparables.map((c) => c.title).join(", ")}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
