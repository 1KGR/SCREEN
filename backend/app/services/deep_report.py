"""20-Section Deep StoryPulse Report, StoryLab 5 Micro-Tools + Synopsis Quick-Read, and Sample Showcase."""

from __future__ import annotations

import re

from app.services.llm_gateway import generate_with_llm


def enrich_20_section_report(
    base: dict,
    raw_text: str,
    scenes: list[dict],
    characters: list[dict],
    project: dict,
) -> dict:
    """Extend StoryMentor report with full 20-section charts, audit tables, heatmap, and market DNA."""
    title = project.get("title", "Untitled Feature")
    lead = characters[0]["name"] if characters else "PROTAGONIST"
    foil = characters[1]["name"] if len(characters) > 1 else "ANTAGONIST"
    total_scenes = max(1, len(scenes))
    craft_score = base["craft_tier"]["craft_score"]
    market_score = base["craft_tier"]["market_score"]

    radar_9 = [
        {"axis": "Concept", "score": min(96, market_score + 2)},
        {"axis": "Structure", "score": base["structure_match"]["match_pct"]},
        {"axis": "Character", "score": min(95, craft_score + 1)},
        {"axis": "Dialogue", "score": min(94, craft_score - 1)},
        {"axis": "Emotion", "score": min(95, craft_score + 2)},
        {"axis": "Market", "score": market_score},
        {"axis": "Originality", "score": min(94, craft_score)},
        {"axis": "Theme", "score": min(92, craft_score - 3)},
        {"axis": "Craft", "score": craft_score},
    ]

    craft_breakdown = [
        {"metric": "Concept & Hook", "score": radar_9[0]["score"], "band": "Strong", "advice": "Sharpen the ticking deadline in Scene 1."},
        {"metric": "Act Structure", "score": radar_9[1]["score"], "band": "Developing" if total_scenes < 6 else "Strong", "advice": "Anchor an unmistakable Midpoint reversal."},
        {"metric": "Character Depth", "score": radar_9[2]["score"], "band": "Strong", "advice": f"Deepen {lead}'s unspoken moral flaw."},
        {"metric": "Dialogue & Subtext", "score": radar_9[3]["score"], "band": "Strong", "advice": "Cut any line where characters state feelings aloud."},
    ]

    market_breakdown = [
        {"metric": "Theatrical / OTT Hook", "score": market_score, "band": "Contender", "advice": "High-stakes single-night framing travels well."},
        {"metric": "Audience Retention", "score": min(95, market_score - 2), "band": "Strong", "advice": "Escalate conflict every 2-3 pages."},
        {"metric": "Packaging & Cast Appeal", "score": min(94, market_score), "band": "Strong", "advice": "Strong dual-lead showcase roles."},
    ]

    pacing_curve = base.get("pacing_curve", [])
    conflict_curve = [
        {
            "scene_number": p["scene_number"],
            "value": min(98, max(25, int(p["tension"] * 0.9 + (i * 5)))),
        }
        for i, p in enumerate(pacing_curve)
    ]
    arc_curve = [
        {
            "scene_number": p["scene_number"],
            "value": -40 + int((i / max(1, len(pacing_curve) - 1)) * 115) if len(pacing_curve) > 1 else 25,
        }
        for i, p in enumerate(pacing_curve)
    ]
    emotional_curve = [
        {
            "scene_number": p["scene_number"],
            "value": (-30 if i % 2 == 1 else 35) + (i * 8),
        }
        for i, p in enumerate(pacing_curve)
    ]
    emotion_tags = ["Atmospheric Dread", "Quiet Resolve", "Friction", "Rising Urgency", "Turning Point", "Cathartic Payoff"]

    scene_audit = []
    for idx, sc in enumerate(scenes):
        body = sc.get("body_text", "")
        words = len(body.split())
        t_val = pacing_curve[idx]["tension"] if idx < len(pacing_curve) else 60
        pacing_badge = "accelerates" if t_val >= 70 else ("maintains" if t_val >= 52 else "decelerates")
        verdict = "essential" if words >= 18 else "needs_work"
        scene_audit.append(
            {
                "pg": idx + 1,
                "scene": f"Sc {sc.get('scene_number', idx + 1)}: {sc.get('heading', '')}",
                "purpose": "Establishes stakes & advances character goal" if idx == 0 else "Escalates obstacle & shifts scene power",
                "tension": t_val,
                "pacing_badge": pacing_badge,
                "verdict": verdict,
            }
        )

    stc_names = [
        "Opening Image", "Theme Stated", "Setup", "Catalyst", "Debate",
        "Break Into Two", "B Story", "Fun & Games", "Midpoint", "Bad Guys Close In",
        "All Is Lost", "Dark Night of Soul", "Break Into Three", "Finale", "Final Image",
    ]
    beat_sheet_15 = []
    for i, bname in enumerate(stc_names):
        sc_idx = min(len(scenes) - 1, int((i / 14) * max(0, len(scenes) - 1))) if scenes else -1
        present = len(scenes) >= (3 if i in {0, 3, 5, 8, 13, 14} else 8)
        beat_sheet_15.append(
            {
                "beat": bname,
                "scene": f"Sc {scenes[sc_idx]['scene_number']}" if sc_idx >= 0 else "—",
                "timing": "On Beat" if present else "Needs Scene",
                "present": present,
                "quality": min(94, 72 + (i % 4) * 5) if present else 40,
            }
        )

    act_structure = [
        {
            "act": "Act I (Setup)",
            "range": "pp. 1–25",
            "summary": f"Introduces {lead} in {scenes[0]['heading'] if scenes else 'the opening world'} and triggers the central deadline.",
            "turning_point": "Inciting disruption forces commitment.",
        },
        {
            "act": "Act II (Confrontation)",
            "range": "pp. 26–85",
            "summary": f"{lead} and {foil} collide under rising constraints; midpoint truth flips the plan.",
            "turning_point": "All Is Lost strips away safe options.",
        },
        {
            "act": "Act III (Resolution)",
            "range": "pp. 86–110",
            "summary": "Final decisive choice resolves external threat and internal arc.",
            "turning_point": "Climax mirrors Opening Image with earned change.",
        },
    ]

    character_profiles = []
    for idx, ch in enumerate(characters[:6]):
        is_lead = idx == 0
        character_profiles.append(
            {
                "name": ch["name"],
                "role": "Protagonist" if is_lead else ("Primary Foil / Antagonist" if idx == 1 else "Supporting"),
                "score": 88 if is_lead else 82,
                "want": f"Achieve immediate survival/objective before deadline" if is_lead else "Block or outmaneuver the lead",
                "need": "Confront personal flaw and trust under pressure" if is_lead else "Protect hidden agenda",
                "flaw": "Guarded self-reliance" if is_lead else "Underestimates protagonist's resolve",
            }
        )

    presence_matrix = []
    for ch in characters[:6]:
        cname = ch["name"].upper()
        n = len(scenes)
        a1 = sum(1 for s in scenes[: max(1, n // 3)] if cname in s.get("body_text", "").upper())
        a2 = sum(1 for s in scenes[max(1, n // 3) : max(2, (2 * n) // 3)] if cname in s.get("body_text", "").upper())
        a3 = sum(1 for s in scenes[max(2, (2 * n) // 3) :] if cname in s.get("body_text", "").upper())
        presence_matrix.append(
            {
                "character": ch["name"],
                "act1_pct": min(100, round((a1 / max(1, n // 3)) * 100)),
                "act2_pct": min(100, round((a2 / max(1, n // 3)) * 100)),
                "act3_pct": min(100, round((a3 / max(1, n // 3)) * 100)),
            }
        )

    dialogue_pct = 100 - min(80, max(35, craft_score - 30))
    dialogue_metrics = {
        "subtext_score": min(92, craft_score - 2),
        "voice_score": min(94, craft_score),
        "density": "Lean & Cinematic" if dialogue_pct <= 55 else "Dialogue-Driven",
        "split": {"dialogue": dialogue_pct, "action": 100 - dialogue_pct - 10, "description": 10},
        "notable_lines": [ln.strip() for ln in raw_text.splitlines() if 18 <= len(ln.strip()) <= 78 and not ln.strip().isupper()][:2],
        "lines_to_fix": ["Check long exposition lines for opportunities to replace words with physical props."],
    }

    radar_5 = [
        {"axis": "Mass / Commercial", "score": market_score},
        {"axis": "Critics / Festival", "score": craft_score - 4},
        {"axis": "OTT / Streaming", "score": min(95, market_score + 2)},
        {"axis": "Youth (18-25)", "score": min(94, market_score)},
        {"axis": "Family", "score": 68},
    ]

    investment = {
        "franchise": min(92, market_score - 2),
        "international": min(88, craft_score - 4),
        "readiness": min(95, round((craft_score + market_score) / 2)),
        "strong_markets": ["Tamil / Pan-Indian Theatrical", "Global Crime/Thriller OTT"],
        "risk_note": "Contained single-night footprint keeps production risk low.",
    }

    comparables = [
        {"title": "Kaithi", "why": "Single-night ticking-clock containment & earned payoff"},
        {"title": "Vikram Vedha", "why": "Sharp two-hander moral friction & subtext"},
        {"title": "Locke", "why": "Relentless real-time dramatic escalation"},
    ]

    cinema_dna = [
        {"director": "Lokesh Kanagaraj", "weight": "45%", "note": "Taut single-night momentum & grounded ensemble threat"},
        {"director": "Vetrimaaran", "weight": "30%", "note": "Raw lived-in atmosphere & tactile locations"},
        {"director": "Denis Villeneuve", "weight": "25%", "note": "Controlled visual dread & sound-driven pacing"},
    ]

    return {
        **base,
        "radar_9": radar_9,
        "craft_breakdown": craft_breakdown,
        "market_breakdown": market_breakdown,
        "conflict_curve": conflict_curve,
        "arc_curve": arc_curve,
        "emotional_curve": emotional_curve,
        "emotion_tags": emotion_tags,
        "scene_audit": scene_audit,
        "beat_sheet_15": beat_sheet_15,
        "act_structure": act_structure,
        "character_profiles": character_profiles,
        "presence_matrix": presence_matrix,
        "dialogue_metrics": dialogue_metrics,
        "radar_5": radar_5,
        "investment": investment,
        "comparables": comparables,
        "cinema_dna": cinema_dna,
        "full_verdict": (
            f"'{title}' demonstrates strong commercial and directorial bones ({craft_score} Craft / {market_score} Market). "
            f"Building out the middle Act II-A/B turning points will lock it into StoryPulse Elite tier."
        ),
    }


def run_story_lab_tool(
    tool: str,
    text: str,
    industry: str = "Tamil",
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
) -> dict:
    """Execute one of the 5 StoryLab quick-paste tools or Synopsis Quick-Read."""
    clean = text.strip()
    tool_id = tool.strip().lower()
    prompts = {
        "roast": f"Give a blunt, veteran {industry} cinema Unfiltered Cut (Roast) of this scene in 4 punchy bullet points:\n\n{clean[:4000]}",
        "cast": f"Suggest 3 Dream Cast actors/archetypes for {industry} cinema based on this scene:\n\n{clean[:4000]}",
        "predict": f"Predict Box Office tier, target audience, and ROI risk for a {industry} film built from this scene:\n\n{clean[:4000]}",
        "dna": f"Identify the 3 closest Cinema DNA directorial sensibilities (with % weights) for this {industry} scene:\n\n{clean[:4000]}",
        "ott": f"Score OTT Platform Fit (0-100) across Prime Video, Netflix, Hotstar, SonyLIV for this {industry} script:\n\n{clean[:4000]}",
        "synopsis": f"Analyze this {industry} film synopsis: give a 0-100 score, 3 strengths, 3 weaknesses, sharp logline, and 3 comparable films:\n\n{clean[:4000]}",
    }
    ai_out, engine = generate_with_llm(
        prompts.get(tool_id, prompts["roast"]),
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
    )

    words = len(clean.split())
    score = min(94, 68 + min(20, words // 12))
    fallbacks = {
        "roast": {
            "headline": f"Unfiltered Cut ({industry})",
            "score": score,
            "bullets": [
                "Opening mood lands fast, but cut any line where a character announces what they feel.",
                "Push the obstacle earlier — make the protagonist fail once before getting what they want.",
                "Shorten action blocks to 2-3 camera-ready lines for brisk reading rhythm.",
            ],
        },
        "cast": {
            "headline": f"Dream Cast Blueprint ({industry})",
            "score": score,
            "bullets": [
                f"Lead: Intense, grounded {industry} performer capable of carrying silent close-ups.",
                "Antagonist / Foil: Unpredictable character actor with razor-sharp dialogue timing.",
                "Ensemble Support: Lived-in regional faces who anchor location realism.",
            ],
        },
        "predict": {
            "headline": f"Box Office & Packaging Predictor ({industry})",
            "score": score + 2,
            "bullets": [
                "Tier: Mid-Budget High-Concept Thriller (strong 3x–4x ROI window on controlled shoot days).",
                f"Primary Draw: Youth (18-32) + {industry} weekend multiplex & action-thriller audience.",
                "Risk Check: Keep night-exterior shoot blocks batched to protect production margin.",
            ],
        },
        "dna": {
            "headline": f"Cinema DNA Match ({industry})",
            "score": score,
            "bullets": [
                "45% Lokesh Kanagaraj — single-night urgency & ticking clock containment.",
                "30% Vetrimaaran — atmospheric realism & textured dialogue.",
                "25% Sriram Raghavan — taut suspense & ironic scene turns.",
            ],
        },
        "ott": {
            "headline": f"OTT Platform Fit ({industry})",
            "score": min(95, score + 3),
            "bullets": [
                "Amazon Prime Video (91% Fit) — high-tension regional thriller hook.",
                "Netflix India (86% Fit) — strong visual genre packaging & bingeable act turns.",
                "SonyLIV / Hotstar (82% Fit) — grounded character stakes.",
            ],
        },
        "synopsis": {
            "headline": f"Synopsis Quick-Read ({industry})",
            "score": score,
            "bullets": [
                "Logline Hook: Clear protagonist goal under immediate time pressure.",
                "Strength: Immediate atmospheric setting and clear central conflict.",
                "Fix: Specify the Midpoint reversal and personal cost in Act III.",
                "Comparables: Kaithi · Vikram Vedha · Maanagaram.",
            ],
        },
    }
    fb = fallbacks.get(tool_id, fallbacks["roast"])
    return {
        "tool": tool_id,
        "industry": industry,
        "headline": fb["headline"],
        "score": fb["score"],
        "bullets": fb["bullets"],
        "ai_narrative": ai_out or "",
        "engine": engine,
    }


def get_sample_showcase_reports() -> list[dict]:
    """Pre-built showcase reports (Midnight Convoy Tamil Action Thriller + Monsoon Ferry) for instant exploration."""
    midnight_scenes = [
        {"scene_number": "1", "heading": "1 EXT. CHECKPOST HIGHWAY - NIGHT", "int_ext": "EXT", "location": "CHECKPOST HIGHWAY", "time_of_day": "NIGHT", "body_text": "Rain lashes a seized contraband lorry. DILLI steps down in cuffs, eyes fixed on a faded photo."},
        {"scene_number": "2", "heading": "2 INT. POLICE COMMISSIONER OFFICE - NIGHT", "int_ext": "INT", "location": "COMMISSIONER OFFICE", "time_of_day": "NIGHT", "body_text": "BEJOY collapses at the table — poison hits every officer in the room. A ticking clock begins."},
        {"scene_number": "3", "heading": "3 EXT. FOREST GHAT ROAD - NIGHT", "int_ext": "EXT", "location": "FOREST GHAT ROAD", "time_of_day": "NIGHT", "body_text": "Headlights slice the fog. ANBU's gang closes in from behind on motorcycles."},
        {"scene_number": "4", "heading": "4 INT. LOCKUP CORRIDOR - NIGHT", "int_ext": "INT", "location": "LOCKUP CORRIDOR", "time_of_day": "NIGHT", "body_text": "NAPOLEON barricades the iron gate with filing cabinets while college kids tremble inside."},
        {"scene_number": "5", "heading": "5 EXT. CHECKPOST BRIDGE - MIDNIGHT", "int_ext": "EXT", "location": "CHECKPOST BRIDGE", "time_of_day": "NIGHT", "body_text": "DILLI unchains the lorry axle under fire. A massive Midpoint turn flips the chase."},
        {"scene_number": "6", "heading": "6 EXT. POLICE STATION YARD - DAWN", "int_ext": "EXT", "location": "STATION YARD", "time_of_day": "DAWN", "body_text": "Smoke clears. DILLI walks out to the orphanage gate where his daughter waits."},
    ]
    midnight_chars = [
        {"name": "DILLI"},
        {"name": "BEJOY"},
        {"name": "ANBU"},
        {"name": "NAPOLEON"},
    ]
    from app.services.proofscript_ai import generate_story_mentor_report

    base = generate_story_mentor_report(
        "\n".join(s["body_text"] for s in midnight_scenes),
        midnight_scenes,
        midnight_chars,
        {"title": "Midnight Convoy (Kaithi-Style Showcase)", "logline": "A newly released prisoner must drive poisoned cops through a cartel ambush in one night to meet his daughter at dawn."},
    )
    full = enrich_20_section_report(
        base,
        "\n".join(s["body_text"] for s in midnight_scenes),
        midnight_scenes,
        midnight_chars,
        {"title": "Midnight Convoy (Kaithi-Style Showcase)"},
    )
    return [
        {
            "slug": "midnight-convoy",
            "title": "Midnight Convoy",
            "subtitle": "Tamil Action Thriller · Single-Night Containment",
            "tier": "StoryPulse Elite",
            "craft_score": full["craft_tier"]["craft_score"],
            "market_score": full["craft_tier"]["market_score"],
            "logline": "A newly released prisoner must drive poisoned cops through a cartel ambush in one night to meet his daughter at dawn.",
            "report": full,
        }
    ]


def build_dual_report_bundle(
    project: dict,
    version: dict,
    scenes: list[dict],
    characters: list[dict],
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
    rag_context: str = "",
) -> dict:
    """Build both Creator Critic Report and Producer Pitch Report Card JSON payloads."""
    from app.services.proofscript_ai import (
        build_shooting_schedule,
        generate_pitch_deck,
        generate_story_mentor_report,
    )

    raw_text = version.get("raw_text", "")
    base = generate_story_mentor_report(
        raw_text,
        scenes,
        characters,
        project,
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        rag_context=rag_context,
    )
    full = enrich_20_section_report(base, raw_text, scenes, characters, project)
    lab = {
        "box_office_tier": "Mid-Budget Breakout (3x-5x ROI potential)" if len(scenes) >= 3 else "Short / Festival Proof-of-Concept",
        "ott_platforms": ["Prime Video", "Netflix India", "Theatrical Multiplex"],
    }
    pitch = generate_pitch_deck(project, scenes, characters, override_key=api_key or None)
    schedule = build_shooting_schedule(scenes)

    creator_report = {
        "title": project.get("title", "Untitled"),
        "version_label": f"v{version.get('version_number', 1)} ({version.get('revision_color', 'White')})",
        "craft_score": full["craft_tier"]["craft_score"],
        "structure_match": full["structure_match"],
        "critic_verdict": full["critic_report"],
        "strengths": full["strengths"],
        "weak_spots_and_fixes": full["needs_work"],
        "beat_coaching": full["beat_coaching"],
        "scene_audit": full.get("scene_audit", []),
        "add_on_suggestions": [
            "Run CraftMind 'Scene Turn Audit' on scenes flagged 'needs_work' to sharpen the exit power shift.",
            "Replace internal-state verbs ('feels', 'thinks') using CraftMind 'Visual Verbs'.",
            "Check Character Presence Heatmap to ensure your foil/antagonist applies pressure in Act II.",
        ],
    }

    producer_pitch = {
        "movie_name": project.get("title", "Untitled"),
        "director_writer": project.get("director") or "Registered Creator",
        "version_label": f"v{version.get('version_number', 1)} ({version.get('revision_color', 'White')})",
        "logline": pitch["logline"],
        "synopsis": pitch["synopsis"],
        "story_flow": [f"{a['act']} ({a['range']}): {a['summary']}" for a in full.get("act_structure", [])],
        "basic_treatment": (
            f"Visual & Directing Treatment: {pitch['visual_tone']} "
            f"Grounded across {len(scenes)} scenes (~{schedule.get('total_days', 1)} estimated shoot day(s), {schedule.get('total_pages_label', '1 pg')})."
        ),
        "market_viability": {
            "market_score": full["craft_tier"]["market_score"],
            "tier": full["craft_tier"]["badge"],
            "box_office_tier": lab["box_office_tier"],
            "ott_platforms": lab["ott_platforms"],
            "comparables": full.get("comparables", []),
            "cinema_dna": full.get("cinema_dna", []),
        },
        "ai_endorsement": {
            "what_is_strong": [s["area"] + " - " + s["detail"] for s in full["strengths"][:3]],
            "what_feels_fresh": full["conflict_ecosystem"]["ticking_clock"],
            "audience_reach": full["critic_report"]["audience_hook"],
            "readiness_pct": full.get("investment", {}).get("readiness", 84),
        },
    }

    return {"creator_report": creator_report, "producer_pitch": producer_pitch}


def generate_dual_report_pdf(kind: str, bundle: dict) -> bytes:
    """Generate downloadable PDF for either 'creator' (Critic Report) or 'producer' (Pitch Report Card)."""
    from fpdf import FPDF

    def _lat(s: str) -> str:
        return (
            str(s)
            .replace("\u2014", "-")
            .replace("\u2013", "-")
            .replace("\u2018", "'")
            .replace("\u2019", "'")
            .replace("\u201c", '"')
            .replace("\u201d", '"')
            .encode("latin-1", errors="replace")
            .decode("latin-1")
        )

    pdf = FPDF(orientation="P", unit="in", format="Letter")
    pdf.set_margins(0.75, 0.75, 0.75)
    pdf.set_auto_page_break(auto=True, margin=0.75)
    pdf.add_page()

    def _heading(text: str) -> None:
        pdf.ln(0.12)
        pdf.set_font("Helvetica", "B", 12)
        pdf.set_text_color(180, 120, 20)
        pdf.cell(0, 0.28, _lat(text), new_x="LMARGIN", new_y="NEXT")
        pdf.set_text_color(30, 30, 30)
        pdf.set_font("Helvetica", "", 10)

    def _para(text: str) -> None:
        pdf.multi_cell(0, 0.2, _lat(text))
        pdf.ln(0.06)

    if kind == "producer":
        p = bundle["producer_pitch"]
        pdf.set_font("Helvetica", "B", 18)
        pdf.set_text_color(20, 20, 20)
        pdf.cell(0, 0.35, _lat(f"PRODUCER PITCH REPORT CARD: {p['movie_name']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(90, 90, 90)
        pdf.cell(0, 0.22, _lat(f"Creator: {p['director_writer']} | Draft: {p['version_label']} | Dr.Screenplay"), new_x="LMARGIN", new_y="NEXT")

        _heading("1. LOGLINE")
        _para(p["logline"])

        _heading("2. SYNOPSIS")
        _para(p["synopsis"])

        _heading("3. STORY FLOW (ACT STRUCTURE)")
        for item in p["story_flow"]:
            _para(f"- {item}")

        _heading("4. BASIC VISUAL & PRODUCTION TREATMENT")
        _para(p["basic_treatment"])

        _heading("5. MARKET & AUDIENCE VIABILITY")
        mv = p["market_viability"]
        _para(f"Market Score: {mv['market_score']}/100 ({mv['tier']}) | ROI Tier: {mv['box_office_tier']}")
        _para(f"Target Platforms: {', '.join(mv['ott_platforms'])}")
        _para("Comparables: " + ", ".join(c["title"] for c in mv["comparables"]))

        _heading("6. AI PRODUCER REPORT CARD (STRENGTHS, FRESHNESS & AUDIENCE PULL)")
        ai = p["ai_endorsement"]
        _para(f"Packaging Readiness: {ai['readiness_pct']}%")
        for st in ai["what_is_strong"]:
            _para(f"+ Strong: {st}")
        _para(f"+ Fresh Hook: {ai['what_feels_fresh']}")
        _para(f"+ Audience Pull: {ai['audience_reach']}")
    else:
        c = bundle["creator_report"]
        pdf.set_font("Helvetica", "B", 18)
        pdf.set_text_color(20, 20, 20)
        pdf.cell(0, 0.35, _lat(f"CREATOR CRITIC REPORT: {c['title']}"), new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 10)
        pdf.set_text_color(90, 90, 90)
        pdf.cell(0, 0.22, _lat(f"Draft: {c['version_label']} | Craft Score: {c['craft_score']}/100 | Dr.Screenplay"), new_x="LMARGIN", new_y="NEXT")

        _heading("1. CINE CRITIC VERDICT")
        _para(f"{c['critic_verdict']['headline']} ({c['critic_verdict']['verdict_stars']})")
        _para(c["critic_verdict"]["review_body"])

        _heading("2. STRUCTURE MATCH & ELEVATION")
        _para(f"Closest Match: {c['structure_match']['framework']} ({c['structure_match']['match_pct']}%)")
        _para(c["structure_match"]["why"])
        for tip in c["structure_match"]["how_to_elevate"]:
            _para(f"- {tip}")

        _heading("3. WHAT IS WORKING (STRENGTHS)")
        for st in c["strengths"]:
            _para(f"+ {st['area']}: {st['detail']}")

        _heading("4. WEAK SPOTS & HOW TO FIX THEM")
        for nw in c["weak_spots_and_fixes"]:
            _para(f"! {nw['area']}: {nw['finding']} -> Fix: {nw['how_to_fix']}")

        _para("5. ADD-ON WRITER SUGGESTIONS")
        for sug in c["add_on_suggestions"]:
            _para(f"* {sug}")

    return bytes(pdf.output())


def build_story_blueprint(
    scenes: list[dict],
    story_text: str,
    target_format: str = "indie_feature",
    target_audience: str = "Pan-Indian / Regional Theatrical",
) -> dict:
    """Analyze uploaded story/script and recommend gripping scene count & 3-Act/4-Quadrant structure."""
    detected = len(scenes)
    words = len(story_text.split())
    fmt = (target_format or "indie_feature").strip().lower()
    if fmt == "short_film":
        rec_range = "10–18 scenes (12–20 min)"
        act_split = "Act I: 3–4 sc · Act II: 5–9 sc · Act III: 2–5 sc"
    elif fmt == "commercial_feature":
        rec_range = "58–72 scenes (130–150 min)"
        act_split = "Act I: 14–16 sc · Interval Build: 16–20 sc · Post-Interval: 18–22 sc · Climax: 10–14 sc"
    else:
        rec_range = "42–55 scenes (100–120 min)"
        act_split = "Act I: 10–13 sc · Act II-A: 12–15 sc · Act II-B: 12–15 sc · Act III: 8–12 sc"

    status_msg = (
        f"Detected {detected} scene(s) across {words} words. "
        f"For a gripping {fmt.replace('_', ' ')} targeting {target_audience}, aim for {rec_range} with a sharp turn every 2–3 pages."
    )
    return {
        "detected_scenes": detected,
        "word_count": words,
        "target_format": fmt,
        "target_audience": target_audience,
        "recommended_scenes": rec_range,
        "act_split": act_split,
        "gripping_note": status_msg,
    }


def generate_co_write_options(
    weak_area: str,
    finding: str,
    user_idea: str,
    scene_text: str,
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
    rag_context: str = "",
) -> dict:
    """Return 3 concrete cinema examples + 4 selectable rewrite options tailored to the writer's idea."""
    clean_scene = scene_text.strip() or "1 INT. ROOM - NIGHT\nARJUN waits by the window.\n"
    idea = user_idea.strip() or "raise personal stakes and end on a visual turn"

    examples = [
        "Example 1 (Prop Subtext): Instead of 'He felt anxious', show him folding and refolding the torn ferry ticket until it rips.",
        "Example 2 (Ticking Clock): Introduce an external countdown (last ferry horn, generator dying, footsteps outside) mid-dialogue.",
        "Example 3 (Power Flip): Have the quieter character reveal they already hold the missing key/evidence on the final line.",
    ]

    ai_raw, engine = generate_with_llm(
        f"Weak spot: {weak_area} ({finding}). Writer's vision: {idea}. "
        f"Give 4 short Fountain rewrite options (JSON array with keys id, title, angle, rewritten_scene) for:\n{clean_scene[:2500]}",
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        rag_context=rag_context,
    )
    if ai_raw:
        import json as _json
        try:
            m = re.search(r"\[.*\]", ai_raw, re.DOTALL)
            if m:
                parsed = _json.loads(m.group(0))
                if isinstance(parsed, list) and len(parsed) >= 4:
                    return {
                        "examples": examples,
                        "options": [
                            {
                                "id": str(o.get("id", i + 1)),
                                "title": str(o.get("title", f"Option {i + 1}")),
                                "angle": str(o.get("angle", "Cinema polish")),
                                "rewritten_scene": str(o.get("rewritten_scene", clean_scene)),
                            }
                            for i, o in enumerate(parsed[:4])
                        ],
                        "engine": engine,
                    }
        except Exception:
            pass

    base = clean_scene.rstrip()
    options = [
        {
            "id": "1",
            "title": "Option 1 · Ticking Clock Escalation",
            "angle": f"Injects immediate time pressure around '{idea[:55]}'",
            "rewritten_scene": f"{base}\n\nA distant horn blasts — ninety seconds left. Doors lock with a heavy metallic clack.\n",
        },
        {
            "id": "2",
            "title": "Option 2 · Show, Don't Tell (Prop Business)",
            "angle": "Replaces exposition with tactile camera-ready action",
            "rewritten_scene": f"{base}\n\nNo words. Only a trembling hand sliding the brass key across the wet table.\n",
        },
        {
            "id": "3",
            "title": "Option 3 · Sharp Power Reversal",
            "angle": f"Flips who controls the scene around '{idea[:55]}'",
            "rewritten_scene": f"{base}\n\n(beat, quiet smile)\nYou think I came here empty-handed? Look behind you.\n",
        },
        {
            "id": "4",
            "title": "Option 4 · Director's Visual & Sound Turn",
            "angle": "Adds spatial blocking and atmospheric sound design",
            "rewritten_scene": f"{base}\n\n[CAMERA: Slow push-in as rain streaks the glass.]\n[SOUND: Footsteps stop right outside the door.]\n",
        },
    ]
    return {"examples": examples, "options": options, "engine": engine}
