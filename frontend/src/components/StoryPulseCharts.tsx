import { useState } from "react";
import type { StoryMentorReport } from "../lib/api";

function SvgRadar({ axes, color = "#d99b26", size = 240 }: { axes: Array<{ axis: string; score: number }>; color?: string; size?: number }) {
  if (!axes.length) return null;
  const cx = size / 2;
  const cy = size / 2;
  const maxR = size * 0.34;
  const pts = axes.map((a, i) => {
    const ang = (i / axes.length) * Math.PI * 2 - Math.PI / 2;
    const r = (Math.max(10, Math.min(100, a.score)) / 100) * maxR;
    return {
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      lx: cx + Math.cos(ang) * (maxR + 22),
      ly: cy + Math.sin(ang) * (maxR + 18),
      a,
    };
  });
  const poly = pts.map((p) => `${p.x},${p.y}`).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full max-w-[260px]">
      {[0.33, 0.66, 1].map((ring) => (
        <circle key={ring} cx={cx} cy={cy} r={maxR * ring} fill="none" stroke="#262932" strokeWidth="1" />
      ))}
      {pts.map((p, i) => (
        <line key={i} x1={cx} y1={cy} x2={p.lx} y2={p.ly} stroke="#1f232b" strokeWidth="1" />
      ))}
      <polygon points={poly} fill={color} fillOpacity="0.22" stroke={color} strokeWidth="2" />
      {pts.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="3" fill={color} />
          <text x={p.lx} y={p.ly} textAnchor="middle" fill="#b4bac4" fontSize="8">
            {p.a.axis} ({p.a.score})
          </text>
        </g>
      ))}
    </svg>
  );
}

function SvgLineCurve({
  title,
  points,
  color = "#38bdf8",
  min = 0,
  max = 100,
}: {
  title: string;
  points: Array<{ scene_number: string; value: number }>;
  color?: string;
  min?: number;
  max?: number;
}) {
  if (!points.length) return null;
  const span = Math.max(1, max - min);
  const stepX = points.length > 1 ? 300 / (points.length - 1) : 0;
  const coords = points.map((p, i) => ({
    x: points.length > 1 ? 24 + i * stepX : 170,
    y: 84 - ((Math.max(min, Math.min(max, p.value)) - min) / span) * 66,
    p,
  }));
  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
      <span className="text-[11px] font-semibold text-[var(--text-muted)]">{title}</span>
      <svg viewBox="0 0 348 100" className="mt-1 h-24 w-full">
        <line x1="20" y1="50" x2="328" y2="50" stroke="#232730" strokeDasharray="3 3" />
        {coords.length > 1 && (
          <polyline fill="none" stroke={color} strokeWidth="2" points={coords.map((c) => `${c.x},${c.y}`).join(" ")} />
        )}
        {coords.map((c, idx) => {
          const step = Math.max(1, Math.ceil(coords.length / 8));
          const showLabel = idx === 0 || idx === coords.length - 1 || idx % step === 0;
          return (
            <g key={idx}>
              <circle cx={c.x} cy={c.y} r="3.5" fill={color} />
              {showLabel && (
                <text x={c.x} y="96" textAnchor="middle" fill="#8b92a1" fontSize="8">
                  Sc {c.p.scene_number}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

type ViewGroup = "all" | "overview" | "charts" | "market";

export function Deep20SectionView({ report }: { report: StoryMentorReport }) {
  const [group, setGroup] = useState<ViewGroup>("all");

  const showOverview = group === "all" || group === "overview";
  const showCharts = group === "all" || group === "charts";
  const showMarket = group === "all" || group === "market";

  const anchors: Array<{ id: string; label: string; grp: ViewGroup }> = [
    { id: "sp-scores", label: "02 Radar", grp: "overview" },
    { id: "sp-curves", label: "04–07 Curves", grp: "charts" },
    { id: "sp-scenes", label: "08 Scene Audit", grp: "charts" },
    { id: "sp-beats15", label: "09 Save The Cat 15", grp: "charts" },
    { id: "sp-acts", label: "12 Act Structure", grp: "overview" },
    { id: "sp-chars", label: "13–14 Presence Matrix", grp: "charts" },
    { id: "sp-dialogue", label: "15 Dialogue", grp: "overview" },
    { id: "sp-market", label: "16–19 Market & DNA", grp: "market" },
    { id: "sp-verdict", label: "20 Full Verdict", grp: "market" },
  ];

  return (
    <div className="space-y-4">
      {/* Group Filter + Sticky Anchor Jump Bar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-2 text-[11px] backdrop-blur">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["all", "All 20 Sections"],
              ["overview", "Overview & Scores"],
              ["charts", "Charts & Scenes"],
              ["market", "Market & Verdict"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setGroup(id)}
              className={`rounded px-2.5 py-1 font-semibold ${group === id ? "pc-btn-primary" : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)]"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {anchors.map((a) => (
            <a
              key={a.id}
              href={`#${a.id}`}
              onClick={() => setGroup("all")}
              className="rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent-amber)]"
            >
              {a.label}
            </a>
          ))}
        </div>
      </div>

      {/* 02: 9-Axis Radar + Craft/Market Breakdown + 15 Dialogue */}
      {showOverview && report.radar_9 && (
        <div id="sp-scores" className="grid gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h3 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-muted)]">02 · 9-Axis Script Radar</h3>
            <SvgRadar axes={report.radar_9} color="#d99b26" />
          </div>
          <div className="space-y-3 lg:col-span-4">
            <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">Craft Breakdown</h4>
            {report.craft_breakdown?.map((c) => (
              <div key={c.metric} className="rounded bg-[var(--bg-canvas)] p-2.5">
                <div className="flex justify-between font-semibold">
                  <span>{c.metric}</span>
                  <span className="text-[var(--accent-amber)]">{c.score}/100 ({c.band})</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{c.advice}</p>
              </div>
            ))}
          </div>
          <div id="sp-dialogue" className="space-y-3 lg:col-span-4">
            <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">15 · Dialogue &amp; Economy</h4>
            {report.dialogue_metrics && (
              <div className="space-y-2 rounded bg-[var(--bg-canvas)] p-3">
                <div className="flex justify-between">
                  <span>Subtext: <strong>{report.dialogue_metrics.subtext_score}/100</strong></span>
                  <span>Voice: <strong>{report.dialogue_metrics.voice_score}/100</strong></span>
                </div>
                <p className="text-[var(--accent-sky)]">
                  Density: {report.dialogue_metrics.density} ({report.dialogue_metrics.split.dialogue}% Dial / {report.dialogue_metrics.split.action}% Act / {report.dialogue_metrics.split.description}% Desc)
                </p>
                {report.dialogue_metrics.notable_lines.map((ln, i) => (
                  <p key={i} className="border-l-2 border-[var(--accent-amber)]/60 pl-2 italic text-[var(--text-secondary)]">
                    “{ln}”
                  </p>
                ))}
              </div>
            )}
            {report.act_structure && (
              <div id="sp-acts" className="space-y-1.5">
                <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">12 · Act Structure</h4>
                {report.act_structure.map((a) => (
                  <div key={a.act} className="rounded bg-[var(--bg-canvas)] p-2">
                    <div className="flex justify-between font-semibold text-[var(--accent-amber)]">
                      <span>{a.act}</span>
                      <span>{a.range}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{a.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 04–07: 4 Curves + 08 Scene Audit + 09 Save the Cat 15 + 13-14 Character Presence Heatmap */}
      {showCharts && (
        <div className="space-y-4">
          <div id="sp-curves" className="grid gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 md:grid-cols-3">
            {report.conflict_curve && <SvgLineCurve title="05 · Conflict Escalation (0–100)" points={report.conflict_curve} color="#ef4444" />}
            {report.arc_curve && <SvgLineCurve title="06 · Protagonist Arc (-100 to +100)" points={report.arc_curve} color="#34d399" min={-100} max={100} />}
            {report.emotional_curve && <SvgLineCurve title="07 · Emotional Rhythm (-100 to +100)" points={report.emotional_curve} color="#a855f7" min={-100} max={100} />}
          </div>

          {report.scene_audit && (
            <div id="sp-scenes" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
              <h3 className="mb-3 font-bold uppercase tracking-wider text-[var(--text-muted)]">08 · Scene-by-Scene Audit</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left tabular-nums">
                  <thead className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-1.5 pr-3">Pg</th>
                      <th className="py-1.5 pr-3">Scene</th>
                      <th className="py-1.5 pr-3">Purpose</th>
                      <th className="py-1.5 pr-3">Tension</th>
                      <th className="py-1.5 pr-3">Pace</th>
                      <th className="py-1.5">Verdict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {report.scene_audit.map((row) => (
                      <tr key={row.pg}>
                        <td className="py-2 pr-3">{row.pg}</td>
                        <td className="font-screenplay py-2 pr-3 text-[var(--accent-amber)]">{row.scene}</td>
                        <td className="py-2 pr-3 text-[var(--text-secondary)]">{row.purpose}</td>
                        <td className="py-2 pr-3">{row.tension}%</td>
                        <td className="py-2 pr-3">{row.pacing_badge}</td>
                        <td className="py-2">
                          <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${row.verdict === "essential" ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
                            {row.verdict}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {report.beat_sheet_15 && (
            <div id="sp-beats15" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
              <h3 className="mb-3 font-bold uppercase tracking-wider text-[var(--text-muted)]">09 · Beat Sheet · Save The Cat (15 Beats)</h3>
              <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
                {report.beat_sheet_15.map((b) => (
                  <div key={b.beat} className="rounded bg-[var(--bg-canvas)] p-2.5">
                    <div className="flex justify-between font-semibold">
                      <span className="truncate">{b.beat}</span>
                      <span className={b.present ? "text-emerald-400" : "text-amber-400"}>{b.quality}</span>
                    </div>
                    <p className="mt-1 text-[10px] text-[var(--text-muted)]">{b.scene} · {b.timing}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {report.presence_matrix && report.presence_matrix.length > 0 && (
            <div id="sp-chars" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
              <h3 className="mb-3 font-bold uppercase tracking-wider text-[var(--text-muted)]">14 · Character Presence Heatmap (Act I / II / III)</h3>
              <div className="space-y-1.5">
                {report.presence_matrix.map((pm) => (
                  <div key={pm.character} className="grid grid-cols-4 items-center gap-2 rounded bg-[var(--bg-canvas)] px-3 py-2">
                    <span className="font-semibold">{pm.character}</span>
                    {[pm.act1_pct, pm.act2_pct, pm.act3_pct].map((val, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded bg-[var(--bg-elevated)]">
                          <div className="h-full" style={{ width: `${val}%`, backgroundColor: val >= 60 ? "#34d399" : val >= 25 ? "#d99b26" : "#4b5563" }} />
                        </div>
                        <span className="w-8 text-right tabular-nums text-[10px]">{val}%</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 16–20: Market Radar, Investment Case, Comparables, Cinema DNA, Full Verdict */}
      {showMarket && report.radar_5 && (
        <div id="sp-market" className="grid gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h3 className="mb-2 font-bold uppercase tracking-wider text-[var(--text-muted)]">16 · Market &amp; Audience Radar</h3>
            <SvgRadar axes={report.radar_5} color="#38bdf8" />
          </div>
          <div className="space-y-3 lg:col-span-4">
            <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">17 · Investment Case</h4>
            {report.investment && (
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["Franchise", report.investment.franchise],
                  ["Global", report.investment.international],
                  ["Ready", report.investment.readiness],
                ].map(([lbl, num]) => (
                  <div key={String(lbl)} className="rounded bg-[var(--bg-canvas)] p-2.5">
                    <p className="text-base font-bold text-[var(--accent-amber)]">{num}%</p>
                    <span className="text-[10px] text-[var(--text-muted)]">{lbl}</span>
                  </div>
                ))}
              </div>
            )}
            <h4 className="pt-1 font-bold uppercase tracking-wider text-[var(--text-muted)]">18 · Comparable Films</h4>
            {report.comparables?.map((c) => (
              <div key={c.title} className="rounded bg-[var(--bg-canvas)] p-2">
                <strong className="text-[var(--accent-sky)]">{c.title}:</strong> {c.why}
              </div>
            ))}
          </div>
          <div id="sp-verdict" className="space-y-3 lg:col-span-4">
            <h4 className="font-bold uppercase tracking-wider text-[var(--text-muted)]">19 · Cinema DNA</h4>
            {report.cinema_dna?.map((d) => (
              <div key={d.director} className="rounded bg-[var(--bg-canvas)] p-2">
                <div className="flex justify-between font-semibold">
                  <span>{d.director}</span>
                  <span className="text-[var(--accent-amber)]">{d.weight}</span>
                </div>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">{d.note}</p>
              </div>
            ))}
            {report.full_verdict && (
              <div className="rounded border border-[var(--accent-amber)]/40 bg-[var(--bg-canvas)] p-3">
                <span className="font-bold text-[var(--accent-amber)]">20 · Verdict in Full</span>
                <p className="mt-1 text-[var(--text-primary)]">{report.full_verdict}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
