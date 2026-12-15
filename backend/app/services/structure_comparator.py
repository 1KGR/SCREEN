"""
Dr.Screenplay Multi-Structure Comparison & AI Scoring Engine.

Tests a writer's story/script against 4 industry frameworks:
  1. Save the Cat (15-Beat Commercial)
  2. Classic 3-Act Structure
  3. Hero's Journey (Character / Mythic Arc)
  4. Non-Linear / Tamil Interval-Block Thriller

Scores each framework (0-100) across 4 perspectives (Pacing, Emotional Payoff,
Commercial Hook, Interval/Climax), lists Pros & Cons, and gives a Best-Fit Verdict.
"""

from __future__ import annotations

import re
from typing import Any

from app.services.llm_gateway import build_project_rag_context, generate_with_llm
from app.services.screenplay_parser import extract_treatment_scenes


def compare_story_structures(
    conn: Any,
    project_id: int,
    script_text: str,
    gemini_key: str = "",
) -> dict[str, Any]:
    proj = conn.execute(
        "SELECT title, logline, cinema_style FROM projects WHERE id = ?",
        (project_id,),
    ).fetchone()
    if not proj:
        raise ValueError("Project not found")

    rag_ctx, _ = build_project_rag_context(conn, project_id)
    style = (proj["cinema_style"] if "cinema_style" in proj.keys() else "") or "General Cinema"
    scenes = extract_treatment_scenes(script_text)
    scene_count = max(1, len(scenes))
    lower = script_text.lower()
    words = len(script_text.split())

    # Heuristic cinema signals from the actual script
    has_flashback = bool(re.search(r"\b(flashback|years ago|past|memory|munbu|munnaadi)\b", lower))
    has_interval_turn = bool(re.search(r"\b(interval|twist|betray|reveal|shock|match cut|cliffhanger)\b", lower))
    has_emotional_core = bool(re.search(r"\b(family|father|mother|love|marriage|kovil|promise|tears|amma|appa|ponnu|maapla)\b", lower))
    has_quest = bool(re.search(r"\b(journey|search|find|escape|rescue|mission|secret|clue|travel)\b", lower))

    style_low = style.lower()
    is_commercial_or_tamil = any(k in style_low for k in ("tamil", "commercial", "mass", "pan-indian"))

    frameworks = [
        {
            "id": "save_the_cat",
            "name": "Save the Cat (15-Beat)",
            "best_for": "Tight commercial features, thrillers, and crowd-pleasing pacing",
            "pacing_score": min(96, 74 + min(18, scene_count)),
            "emotional_payoff_score": 82 if has_emotional_core else 72,
            "commercial_hook_score": 89 if has_interval_turn else 78,
            "interval_climax_score": 86,
            "pros": [
                "Locks clear Midpoint & All Is Lost turning points so Act II never sags.",
                f"Fits your current {scene_count}-scene momentum cleanly.",
            ],
            "cons": [
                "Can feel formulaic if emotional scenes aren't given breathing room.",
            ],
            "mapping_tip": "Place your biggest reversal at ~50% (Midpoint) and a moral low point at ~75%.",
        },
        {
            "id": "three_act",
            "name": "Classic 3-Act Structure",
            "best_for": "Character dramas, grounded realism, and clear setup-confrontation-resolution",
            "pacing_score": 80,
            "emotional_payoff_score": 91 if has_emotional_core else 79,
            "commercial_hook_score": 76,
            "interval_climax_score": 82,
            "pros": [
                "Gives maximum space for natural dialogue, relationship tension, and subtext.",
                "Easiest framework for first-time directors to track Act I / II / III goals.",
            ],
            "cons": [
                "Act II middle (scenes 12–24) needs strong obstacle escalation to stay gripping.",
            ],
            "mapping_tip": "Ensure Scene 1-6 establishes the protagonist's flaw before Act II begins.",
        },
        {
            "id": "heros_journey",
            "name": "Hero's Journey (Mythic Arc)",
            "best_for": "Transformative odysseys, quests, and high-stakes personal evolution",
            "pacing_score": 75,
            "emotional_payoff_score": 88 if has_quest or has_emotional_core else 74,
            "commercial_hook_score": 80 if has_quest else 70,
            "interval_climax_score": 84,
            "pros": [
                "Deeply rewards internal character transformation (Ordeal → Rebirth).",
                "Strong mentor/ally archetypes elevate supporting cast.",
            ],
            "cons": [
                "Overkill if your story takes place in 1–2 grounded locations over a short timeline.",
            ],
            "mapping_tip": "Treat your key location shift as 'Crossing the Threshold' into Act II.",
        },
        {
            "id": "interval_nonlinear",
            "name": "Tamil Interval-Block / Non-Linear",
            "best_for": "Regional theatrical mass, mystery thrillers, and high-retention interval hooks",
            "pacing_score": 88 if (has_interval_turn or has_flashback) else 76,
            "emotional_payoff_score": 85 if has_emotional_core else 75,
            "commercial_hook_score": 94 if (is_commercial_or_tamil or has_interval_turn) else 80,
            "interval_climax_score": 95 if has_interval_turn else 81,
            "pros": [
                "Builds to an unforgettable pre-interval punch that hooks theatrical/OTT audiences.",
                "Supports flashback / parallel timeline reveals without breaking Act III payoff.",
            ],
            "cons": [
                "Requires disciplined visual cues (sound/match cuts) so flashbacks never confuse viewers.",
            ],
            "mapping_tip": "Anchor Scene 15–18 as your Pre-Interval Turn with a Match Cut or moral shock.",
        },
    ]

    for fw in frameworks:
        fw["overall_score"] = round(
            (
                fw["pacing_score"]
                + fw["emotional_payoff_score"]
                + fw["commercial_hook_score"]
                + fw["interval_climax_score"]
            )
            / 4
        )

    frameworks.sort(key=lambda x: x["overall_score"], reverse=True)
    winner = frameworks[0]

    # Optional LLM Director Commentary
    ai_prompt = (
        f"As a veteran Script Doctor, give a 3-sentence verdict comparing '{winner['name']}' vs '{frameworks[1]['name']}' "
        f"for '{proj['title']}' ({style}, {scene_count} scenes, {words} words). Keep it practical and encouraging."
    )
    ai_verdict, engine = generate_with_llm(ai_prompt, api_key=gemini_key, rag_context=rag_ctx)

    return {
        "engine": engine,
        "scene_count": scene_count,
        "word_count": words,
        "best_fit_id": winner["id"],
        "best_fit_name": winner["name"],
        "verdict_summary": ai_verdict
        or f"{winner['name']} scores highest ({winner['overall_score']}/100) for '{proj['title']}' because it maximizes your strongest scene hooks while keeping Act II escalation tight.",
        "frameworks": frameworks,
    }
