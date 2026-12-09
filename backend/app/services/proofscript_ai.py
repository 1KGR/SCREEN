"""ProofScript-inspired AI Screenplay Analyzer, Beat/Bound Creator, Roast Mode, and Breakdown Extractor."""

from __future__ import annotations

import hashlib
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone

from app.services.llm_gateway import generate_with_llm

BREAKDOWN_KEYWORDS: dict[str, tuple[str, list[str]]] = {
    "Props": ("#a855f7", ["lantern", "bulb", "rope", "cup", "tea", "phone", "timetable", "book", "bag", "letter", "knife", "gun", "keys", "camera"]),
    "VFX / Rain / Weather": ("#38bdf8", ["rain", "fog", "storm", "lightning", "fire", "smoke", "explosion", "vfx", "cg", "மழை"]),
    "Wardrobe": ("#f472b6", ["coat", "shirt", "saree", "uniform", "jacket", "wet", "hat", "glasses", "boots"]),
    "Vehicles": ("#f59e0b", ["ferry", "train", "car", "bus", "bike", "boat", "truck", "ship"]),
    "Sound / Music": ("#34d399", ["hammers", "whispers", "siren", "horn", "thunder", "silence", "music", "bell", "ring"]),
    "Stunts / Action": ("#ef4444", ["race", "jump", "fall", "fight", "chase", "run", "crash", "hit"]),
}


def _call_gemini_optional(prompt: str, override_key: str | None = None) -> str | None:
    """Optional Gemini enhancer with transient retry and quota fast-fail."""
    api_key = (override_key or os.environ.get("GEMINI_API_KEY", "")).strip()
    if not api_key:
        return None
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.5-flash:generateContent?key={api_key}"
    )
    payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
    for attempt in range(3):
        req = urllib.request.Request(
            url,
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                cands = data.get("candidates") or []
                if cands:
                    return cands[0]["content"]["parts"][0]["text"].strip()
        except urllib.error.HTTPError as exc:
            if exc.code in (400, 401, 403, 429):
                return None
            if exc.code in (500, 502, 503, 504) and attempt < 2:
                time.sleep(0.5 * (2 ** attempt))
                continue
            return None
        except Exception:
            return None
    return None


def analyze_screenplay(
    raw_text: str,
    scenes: list[dict],
    characters: list[dict],
    roast_mode: bool = False,
) -> dict:
    """Produce a ProofScript-style structural, pacing, character, market, and optional Roast report."""
    lines = raw_text.splitlines()
    non_empty_lines = [ln for ln in lines if ln.strip()]
    est_pages = max(1.0, round(len(non_empty_lines) / 38.0, 1))
    est_runtime_min = max(1, round(est_pages))

    total_scenes = len(scenes)
    ext_count = sum(1 for s in scenes if "EXT" in s.get("int_ext", "").upper())
    night_count = sum(1 for s in scenes if "NIGHT" in s.get("time_of_day", "").upper())
    unique_locations = len({s.get("location", "").strip().upper() for s in scenes if s.get("location")})

    # Character dialogue stats
    char_stats: list[dict] = []
    dialogue_map: dict[str, list[str]] = {c["name"]: [] for c in characters}
    for sc in scenes:
        speaker = None
        for ln in sc.get("body_text", "").splitlines():
            t = ln.strip()
            if not t:
                speaker = None
                continue
            clean = re.sub(r"\s*\(.*?\)\s*", "", t).strip()
            if clean in dialogue_map:
                speaker = clean
                continue
            if speaker and not (t.startswith("(") and t.endswith(")")):
                dialogue_map[speaker].append(t)

    total_dialogue_lines = sum(len(v) for v in dialogue_map.values()) or 1
    for c in characters:
        name = c["name"]
        d_lines = dialogue_map.get(name, [])
        words = [w for ln in d_lines for w in re.findall(r"[A-Za-z\u0B80-\u0BFF]+", ln.lower())]
        vocab_ratio = round(len(set(words)) / max(1, len(words)), 2) if words else 0.0
        scenes_in = sum(1 for sc in scenes if name in sc.get("body_text", "").upper())
        char_stats.append(
            {
                "name": name,
                "scenes_count": scenes_in,
                "dialogue_lines": len(d_lines),
                "dialogue_share_pct": round((len(d_lines) / total_dialogue_lines) * 100, 1),
                "voice_distinctiveness": min(100, int(vocab_ratio * 100)) if words else 50,
                "arc_note": (
                    "Primary driver of scene tension"
                    if len(d_lines) >= total_dialogue_lines * 0.35
                    else "Supporting voice — check active objective in Act II"
                ),
            }
        )
    char_stats.sort(key=lambda x: x["dialogue_lines"], reverse=True)

    # Structural 3-Act & Crucial Beat Mapping
    def pick_scene(pct: float) -> dict | None:
        if not scenes:
            return None
        idx = min(len(scenes) - 1, max(0, int(round(pct * (len(scenes) - 1)))))
        return scenes[idx]

    beat_specs = [
        ("Act I", "Opening Image & Hook", 0.0, "Establishes tone, visual world, and protagonist status quo."),
        ("Act I", "Inciting Incident", 0.15, "Disrupts status quo and forces the central dramatic question."),
        ("Act II-A", "Break into Act II", 0.28, "Protagonist commits to the main pursuit / point of no return."),
        ("Act II-A", "Midpoint Shift", 0.50, "Stakes escalate or false victory/defeat reverses direction."),
        ("Act II-B", "All Is Lost / Low Point", 0.75, "Maximum pressure; old plan collapses."),
        ("Act III", "Climax & Resolution", 0.95, "Final confrontation answers the central dramatic question."),
    ]
    beats = []
    for act, name, pct, desc in beat_specs:
        sc = pick_scene(pct)
        beats.append(
            {
                "act": act,
                "beat_name": name,
                "target_pct": int(pct * 100),
                "scene_number": sc["scene_number"] if sc else "—",
                "scene_heading": sc["heading"] if sc else "No scene",
                "diagnostic": desc,
            }
        )

    # Pacing & Structural Diagnostics
    pacing_notes: list[str] = []
    if total_scenes < 3:
        pacing_notes.append("Short draft (< 3 scenes): expand Act II obstacles to test midpoint escalation.")
    else:
        pacing_notes.append(f"3-Act skeleton mapped across {total_scenes} scenes (~{est_runtime_min} min estimated runtime).")
    if night_count > total_scenes * 0.5:
        pacing_notes.append("High night-shoot ratio (>50%): plan lighting generator & night-exterior schedule buffer.")
    if ext_count == 0 and total_scenes > 0:
        pacing_notes.append("100% Interior locations: strong bottle-drama containment and cost efficiency.")
    elif unique_locations > max(4, total_scenes * 0.8):
        pacing_notes.append("High unique-location count: consider consolidating scenes to save company moves.")

    # Budget & OTT Fit scoring + Cinema Craft Ratios
    action_lines_count = max(0, len(non_empty_lines) - total_dialogue_lines - total_scenes)
    total_body_lines = max(1, action_lines_count + total_dialogue_lines)
    action_pct = round((action_lines_count / total_body_lines) * 100)
    dialogue_pct = 100 - action_pct
    passive_hits = len(re.findall(r"\b(feels|felt|thinks|thought|realizes|realized|decides|decided|seems)\b", raw_text, re.IGNORECASE))
    show_dont_tell_score = max(45, min(98, 92 - passive_hits * 6))

    complexity = (ext_count * 12) + (night_count * 10) + (unique_locations * 8) + (len(characters) * 5)
    budget_tier = "Indie / Contained" if complexity < 45 else "Mid-Budget Feature" if complexity < 90 else "Large Scale / Tentpole"
    ott_score = min(96, 68 + min(18, len(characters) * 4) + (10 if total_scenes >= 3 else 0))
    structure_score = min(94, 62 + min(20, total_scenes * 6) + (8 if len(characters) >= 2 else 0))
    dialogue_score = min(95, 65 + (15 if total_dialogue_lines >= 4 else 5) + (10 if len(char_stats) >= 2 else 0))

    # Unfiltered Cut mode (blunt, veteran film-reader critique)
    roast_notes: list[str] = []
    if roast_mode:
        if total_scenes <= 4:
            roast_notes.append("This isn't a feature yet — it's an extended cold open. Where are the Act II complications?")
        if len(characters) < 2:
            roast_notes.append("One talking head doesn't make drama. Give your lead an obstacle with teeth.")
        if dialogue_pct > 65:
            roast_notes.append(f"Too talky ({dialogue_pct}% dialogue): characters are explaining what the camera should be showing.")
        else:
            roast_notes.append("Action-to-dialogue balance is lean, but push harder on subtext — cut any line that states the obvious.")
        if night_count == total_scenes and total_scenes > 0:
            roast_notes.append("Every single scene is at night. Your gaffer and budget line-producer are going to cry.")

    # Optional Gemini enhancement
    ai_summary = _call_gemini_optional(
        f"Act as a veteran film script reader ({'blunt Unfiltered Cut mode' if roast_mode else 'constructive studio reader'}). "
        f"Give a concise 3-sentence development note for this screenplay:\n\n{raw_text[:4500]}"
    )

    fingerprint = hashlib.sha256(raw_text.encode("utf-8")).hexdigest()

    return {
        "metrics": {
            "total_scenes": total_scenes,
            "estimated_pages": est_pages,
            "estimated_runtime_min": est_runtime_min,
            "ext_scenes": ext_count,
            "int_scenes": total_scenes - ext_count,
            "night_scenes": night_count,
            "unique_locations": unique_locations,
            "character_count": len(characters),
            "action_pct": action_pct,
            "dialogue_pct": dialogue_pct,
        },
        "scores": {
            "structure": structure_score,
            "dialogue": dialogue_score,
            "ott_fit": ott_score,
            "show_dont_tell": show_dont_tell_score,
            "overall": round((structure_score + dialogue_score + ott_score) / 3),
        },
        "budget_tier": budget_tier,
        "beats": beats,
        "pacing_notes": pacing_notes,
        "characters": char_stats,
        "roast_notes": roast_notes,
        "ai_development_note": ai_summary
        or (
            "Strong atmospheric opening; sharpen the midpoint reversal so the protagonist's goal pivots visibly."
            if not roast_mode
            else "Unfiltered Cut (Local): Tight premises win rooms — cut redundant exposition and escalate stakes by scene 2."
        ),
        "certificate": {
            "sha256": fingerprint,
            "registered_utc": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"),
            "engine": "gemini" if ai_summary else "storypulse-local-engine",
        },
    }


def generate_beats_from_concept(
    logline: str,
    genre: str = "Drama Thriller",
    framework: str = "3_act",
) -> list[dict]:
    """Generate a structured StoryCanvas beat deck from a concept/logline using 3-Act, 5-Act, or 15-Beat Hero Arc."""
    clean = logline.strip() or "A protagonist faces an escalating moral deadline."
    fw = (framework or "3_act").strip().lower()
    target_count = (
        15 if fw == "15_beat"
        else 12 if fw == "hero_12"
        else 8 if fw == "5_act"
        else 7 if fw == "seven_point"
        else 6
    )
    fw_label = (
        "15-Beat Hero Arc"
        if fw == "15_beat"
        else "Hero's Journey (12 Stages)" if fw == "hero_12"
        else "5-Act Feature" if fw == "5_act"
        else "Seven-Point Structure" if fw == "seven_point"
        else "3-Act Classic"
    )
    ai_raw = _call_gemini_optional(
        f"Create {target_count} concise screenplay beat cards following the '{fw_label}' framework "
        f"(JSON array with keys act_label, beat_type, title, summary) for genre '{genre}' and logline: {clean}"
    )
    if ai_raw:
        try:
            match = re.search(r"\[.*\]", ai_raw, re.DOTALL)
            if match:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, list) and parsed:
                    colors = ["#f59e0b", "#38bdf8", "#a855f7", "#34d399", "#ef4444", "#fb7185"]
                    return [
                        {
                            "act_label": str(item.get("act_label", "Act I")),
                            "beat_type": str(item.get("beat_type", "Beat")),
                            "title": str(item.get("title", "Scene Beat")),
                            "summary": str(item.get("summary", clean)),
                            "color_hex": colors[i % len(colors)],
                        }
                        for i, item in enumerate(parsed[:16])
                    ]
        except Exception:
            pass

    if fw == "15_beat":
        return [
            {"act_label": "Act I", "beat_type": "Opening Image", "title": "First Visual Frame", "summary": f"Show the world before change around: {clean[:75]}", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Theme Stated", "title": "Quiet Premise", "summary": "A line or action hints at the truth the protagonist must learn.", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Setup", "title": "Routine & Flaw", "summary": "Establish allies, daily stakes, and what holds the lead back.", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Catalyst", "title": "Disruptive Spark", "summary": "An unexpected event shatters the status quo.", "color_hex": "#f59e0b"},
            {"act_label": "Act I", "beat_type": "Debate", "title": "Reluctant Pause", "summary": "The lead weighs the risk of stepping into the unknown.", "color_hex": "#f59e0b"},
            {"act_label": "Act II-A", "beat_type": "Break Into Two", "title": "Point of No Return", "summary": f"Protagonist commits to the {genre.lower()} path.", "color_hex": "#34d399"},
            {"act_label": "Act II-A", "beat_type": "B Story", "title": "Counter-Relationship", "summary": "A key relationship or foil carries the emotional core.", "color_hex": "#34d399"},
            {"act_label": "Act II-A", "beat_type": "Promise of Premise", "title": "Genre Set-Pieces", "summary": "Deliver the signature tension and discoveries audiences came for.", "color_hex": "#34d399"},
            {"act_label": "Act II-A", "beat_type": "Midpoint", "title": "False Victory or Reveal", "summary": "A major reveal flips the lead's strategy and raises personal stakes.", "color_hex": "#a855f7"},
            {"act_label": "Act II-B", "beat_type": "Pressures Close In", "title": "Walls Narrowing", "summary": "Antagonist pressure and internal doubt squeeze every option.", "color_hex": "#a855f7"},
            {"act_label": "Act II-B", "beat_type": "All Is Lost", "title": "Collapse", "summary": "The plan fails; something valued is lost or betrayed.", "color_hex": "#ef4444"},
            {"act_label": "Act II-B", "beat_type": "Dark Night", "title": "Quiet Reckoning", "summary": "Alone with the cost, the protagonist confronts their core flaw.", "color_hex": "#ef4444"},
            {"act_label": "Act III", "beat_type": "Break Into Three", "title": "New Synthesis", "summary": "B-Story insight unlocks a bold final strategy.", "color_hex": "#fb7185"},
            {"act_label": "Act III", "beat_type": "Finale", "title": "Decisive Climax", "summary": "Execute the transformed choice against peak opposition.", "color_hex": "#fb7185"},
            {"act_label": "Act III", "beat_type": "Final Image", "title": "Mirror Frame", "summary": "Echo the Opening Image to show how the world and lead changed.", "color_hex": "#38bdf8"},
        ]

    if fw == "hero_12":
        return [
            {"act_label": "Act I", "beat_type": "Ordinary World", "title": "Status Quo", "summary": f"Protagonist's daily routine before disruption: {clean[:80]}", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Call to Adventure", "title": "The Summons", "summary": "An urgent problem, discovery, or messenger disrupts normal life.", "color_hex": "#f59e0b"},
            {"act_label": "Act I", "beat_type": "Refusal of the Call", "title": "Hesitation", "summary": "Fear, duty, or doubt holds the protagonist back from committing.", "color_hex": "#94a3b8"},
            {"act_label": "Act I", "beat_type": "Meeting the Mentor", "title": "Guidance & Gift", "summary": "An experienced ally offers wisdom, a tool, or a warning.", "color_hex": "#34d399"},
            {"act_label": "Act II-A", "beat_type": "Crossing the Threshold", "title": "Point of No Return", "summary": f"Protagonist enters the unfamiliar {genre.lower()} arena.", "color_hex": "#10b981"},
            {"act_label": "Act II-A", "beat_type": "Tests, Allies, Enemies", "title": "New Rules", "summary": "Early skirmishes reveal who can be trusted and who opposes them.", "color_hex": "#818cf8"},
            {"act_label": "Act II-A", "beat_type": "Approach to Inmost Cave", "title": "Preparing the Raid", "summary": "Stakes tighten as the team approaches the central danger.", "color_hex": "#a855f7"},
            {"act_label": "Act II-B", "beat_type": "The Ordeal", "title": "Midpoint Crisis", "summary": "A near-defeat forces the protagonist to confront their deepest fear.", "color_hex": "#ef4444"},
            {"act_label": "Act II-B", "beat_type": "Reward (Seizing the Sword)", "title": "Hard-Won Truth", "summary": "Surviving the ordeal yields a crucial clue, weapon, or insight.", "color_hex": "#f97316"},
            {"act_label": "Act III", "beat_type": "The Road Back", "title": "Counterattack", "summary": "Antagonistic forces pursue the protagonist as the clock runs out.", "color_hex": "#ec4899"},
            {"act_label": "Act III", "beat_type": "Resurrection", "title": "Final Test", "summary": "Climax demands sacrifice and transformation to win.", "color_hex": "#fb7185"},
            {"act_label": "Act III", "beat_type": "Return with the Elixir", "title": "Changed World", "summary": "Protagonist returns transformed, carrying hard-earned resolution.", "color_hex": "#22d3ee"},
        ]

    if fw == "seven_point":
        return [
            {"act_label": "Act I", "beat_type": "Hook", "title": "Starting State", "summary": f"Open in the opposite emotional state of the ending: {clean[:80]}", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Plot Turn 1", "title": "World Changes", "summary": "The inciting call forces the protagonist out of their comfort zone.", "color_hex": "#f59e0b"},
            {"act_label": "Act II-A", "beat_type": "Pinch Point 1", "title": "First Pressure", "summary": "Antagonist's threat lands directly, removing easy exits.", "color_hex": "#ef4444"},
            {"act_label": "Act II-A", "beat_type": "Midpoint", "title": "React to Act", "summary": "Protagonist stops reacting and commits to an active counter-plan.", "color_hex": "#a855f7"},
            {"act_label": "Act II-B", "beat_type": "Pinch Point 2", "title": "Everything Fails", "summary": "Allies or plans collapse, leaving the protagonist isolated.", "color_hex": "#f97316"},
            {"act_label": "Act III", "beat_type": "Plot Turn 2", "title": "Final Piece", "summary": "Protagonist uncovers the last truth or tool needed for the climax.", "color_hex": "#34d399"},
            {"act_label": "Act III", "beat_type": "Resolution", "title": "Final Outcome", "summary": f"The {genre.lower()} conflict resolves with earned transformation.", "color_hex": "#22d3ee"},
        ]

    if fw == "5_act":
        return [
            {"act_label": "Act I", "beat_type": "Exposition", "title": "Normal World", "summary": f"Introduce the visual setting and flaw: {clean[:85]}", "color_hex": "#38bdf8"},
            {"act_label": "Act I", "beat_type": "Inciting Turn", "title": "First Trigger", "summary": "A concrete problem forces the protagonist off balance.", "color_hex": "#f59e0b"},
            {"act_label": "Act II", "beat_type": "Rising Action", "title": "First Escalation", "summary": f"Early {genre.lower()} moves create unintended blowback.", "color_hex": "#34d399"},
            {"act_label": "Act II", "beat_type": "Act II Turn", "title": "Locked Door", "summary": "Easy exits close; the protagonist must double down.", "color_hex": "#34d399"},
            {"act_label": "Act III", "beat_type": "Midpoint Crisis", "title": "Truth Exposed", "summary": "Hidden motives surface and redefine what winning costs.", "color_hex": "#a855f7"},
            {"act_label": "Act IV", "beat_type": "Complication", "title": "Fractured Trust", "summary": "Allies clash and opposition anticipates the lead's next move.", "color_hex": "#ef4444"},
            {"act_label": "Act V", "beat_type": "Climax", "title": "Peak Confrontation", "summary": "Every thread collides in a single irreversible choice.", "color_hex": "#fb7185"},
            {"act_label": "Act V", "beat_type": "Denouement", "title": "Aftermath", "summary": "Show the quiet resonance of the new equilibrium.", "color_hex": "#38bdf8"},
        ]

    return [
        {"act_label": "Act I", "beat_type": "Opening Image", "title": "World in Motion", "summary": f"Establish the visual atmosphere and flaw around: {clean[:90]}", "color_hex": "#38bdf8"},
        {"act_label": "Act I", "beat_type": "Inciting Incident", "title": "Point of Disruption", "summary": "An irreversible event or ticking clock breaks the protagonist's routine.", "color_hex": "#f59e0b"},
        {"act_label": "Act II-A", "beat_type": "Break into Two", "title": "Crossing the Threshold", "summary": f"Committing to the {genre.lower()} journey despite clear warning signs.", "color_hex": "#34d399"},
        {"act_label": "Act II-A", "beat_type": "Midpoint", "title": "Stakes Reversal", "summary": "A hidden truth surfaces, raising personal and external stakes.", "color_hex": "#a855f7"},
        {"act_label": "Act II-B", "beat_type": "All Is Lost", "title": "Dark Night", "summary": "The primary plan fails; allies fracture under pressure.", "color_hex": "#ef4444"},
        {"act_label": "Act III", "beat_type": "Climax", "title": "Final Confrontation", "summary": "Protagonist resolves the central conflict through decisive action.", "color_hex": "#fb7185"},
    ]


def expand_beat_to_scene(
    title: str,
    summary: str,
    location: str = "TEA STALL",
    int_ext: str = "INT",
    time_of_day: str = "NIGHT",
    character_name: str = "ARJUN",
) -> str:
    """Turn a Beat Board card into a properly formatted Fountain scene."""
    ai_scene = _call_gemini_optional(
        f"Write one short Fountain screenplay scene ({int_ext}. {location} - {time_of_day}) featuring {character_name} "
        f"for beat '{title}': {summary}"
    )
    if ai_scene:
        return ai_scene.strip() + "\n"
    return (
        f"{int_ext.upper()}. {location.upper()} - {time_of_day.upper()}\n"
        f"{summary.strip()}\n\n"
        f"{character_name.upper()}\n"
        f"(checking the clock)\n"
        f"We don't get a second chance at this.\n"
    )


def run_ai_copilot(
    mode: str,
    scene_text: str,
    question: str = "",
    instruction: str = "",
    override_key: str | None = None,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    rag_context: str = "",
) -> dict:
    """
    Live AI Screenplay Copilot powered by Dr.Screenplay LLM Gateway + Project RAG:
    - supports Gemini, self-hosted Ollama, OpenAI-compatible/vLLM, or local deterministic engine
    """
    if mode == "doctor_qa":
        prompt = (
            f"Answer the writer's question concisely and practically, helping even a first-time writer understand why:\n"
            f"Question: {question}\n\nScript:\n{scene_text[:4500]}"
        )
        ai_ans, used_engine = generate_with_llm(
            prompt,
            provider=provider,
            endpoint=endpoint,
            model=model,
            api_key=override_key or "",
            rag_context=rag_context,
        )
        return {
            "mode": mode,
            "engine": used_engine,
            "reply": ai_ans
            or (
                f"CraftMind Note on '{question}': Check whether the protagonist's active goal "
                "shifts by the end of this scene. If both characters agree too quickly, introduce a physical obstacle, "
                "ticking clock, or unspoken subtext before the final line."
            ),
            "rewritten_text": None,
        }

    directive = instruction or {
        "rewrite_subtext": "Tighten this screenplay scene by removing on-the-nose exposition and sharpening visual action.",
        "polish_dialogue": "Polish the dialogue rhythm so each character sounds distinct and subtext-driven.",
        "show_dont_tell": "Convert internal thoughts or exposition into visible physical behavior, props, and spatial tension (Show, Don't Tell).",
        "escalate_tension": "Raise dramatic stakes by adding a ticking constraint, conflicting goal, or subtext reversal while keeping Fountain formatting.",
        "scene_turn": "Audit the Scene Turn: ensure the character who enters wanting X meets resistance and exits in a changed power position. Rewrite the final 3 lines to land a sharper cinematic turn.",
        "visual_punch": "Rewrite action lines using vivid, camera-ready cinema verbs. Eliminate unfilmable internal states ('feels', 'thinks', 'realizes') so every line can be photographed.",
        "blocking_cue": "Add concise director blocking, spatial movement, and atmospheric sound cues in Fountain format without bloating dialogue.",
        "translate_tamil": "Adapt the dialogue into natural cinematic Tamil while keeping Fountain INT./EXT. formatting.",
        "translate_english": "Adapt this scene into crisp cinematic English Fountain formatting.",
        "translate_tanglish_ta": "Convert any Tanglish (Romanized Tamil) dialogue or action into natural cinematic Tamil Unicode while preserving Fountain INT./EXT. formatting.",
        "translate_tanglish_en": "Convert any Tanglish (Romanized Tamil) dialogue or action into crisp cinematic English Fountain formatting.",
    }.get(mode, "Improve this screenplay scene while keeping Fountain formatting.")

    ai_rewrite, used_engine = generate_with_llm(
        f"{directive}\n\nScene:\n{scene_text[:4500]}",
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=override_key or "",
        rag_context=rag_context,
    )
    if ai_rewrite and (
        mode != "translate_tanglish_ta"
        or any("\u0b80" <= ch <= "\u0bff" for ch in ai_rewrite)
    ):
        return {"mode": mode, "engine": used_engine, "reply": "CraftMind film-craft rewrite ready for review.", "rewritten_text": ai_rewrite}

    # Deterministic local rewrite fallback that visibly tightens & polishes
    lines = [ln for ln in scene_text.splitlines()]
    tightened: list[str] = []
    for ln in lines:
        s = ln.strip()
        if not s:
            tightened.append("")
            continue
        if mode in {"rewrite_subtext", "show_dont_tell", "visual_punch"} and not s.startswith(("INT.", "EXT.")):
            trimmed = re.sub(r"\b(very|really|suddenly|quietly|just|actually|basically|felt|feels|thought|thinks|realizes|realized)\b\s*", "", s, flags=re.IGNORECASE)
            tightened.append(trimmed.strip())
        else:
            tightened.append(ln)
    if mode == "polish_dialogue":
        tightened.append("\n(A beat of charged silence.)")
    elif mode == "show_dont_tell":
        tightened.append("\nShe doesn't answer -- only slides the brass key across the table.")
    elif mode == "escalate_tension":
        tightened.append("\nOutside, footsteps stop right behind the door. Five seconds to decide.")
    elif mode == "scene_turn":
        tightened.append("\nA quiet smile crosses his face -- he already pocketed the envelope.")
    elif mode == "visual_punch":
        tightened.append("\nRain lashes the windshield. Wipers stutter across the neon glare.")
    elif mode == "blocking_cue":
        tightened.append("\n[BLOCKING: Lead steps into the doorway shadow, forcing the other into frame center.]\n[SOUND: Distant diesel horn cuts the silence.]")
    elif mode == "translate_tanglish_ta":
        tanglish_map = {
            "mazhai": "மழை",
            "peyyuthu": "பெய்கிறது",
            "iravu": "இரவு",
            "vaanga": "வாங்க",
            "ponga": "போங்க",
            "seri": "சரி",
            "enna": "என்ன",
            "aachu": "ஆச்சு",
            "inga": "இங்கே",
            "anga": "அங்கே",
            "sollu": "சொல்லு",
            "illa": "இல்ல",
            "aamam": "ஆமாம்",
            "namba": "நம்ம",
            "neram": "நேரம்",
            "bus": "பஸ்",
            "ferry": "படகு",
        }
        converted: list[str] = []
        for ln in tightened:
            out_ln = ln
            if not ln.strip().startswith(("INT.", "EXT.")) and ln.strip() != ln.strip().upper():
                for k, v in tanglish_map.items():
                    out_ln = re.sub(rf"\b{k}\b", v, out_ln, flags=re.IGNORECASE)
            converted.append(out_ln)
        tightened = converted
    elif mode == "translate_tanglish_en":
        en_map = {
            "mazhai peyyuthu": "rain pours down",
            "mazhai": "rain",
            "enna aachu": "what happened",
            "seri": "alright",
            "vaanga": "come",
            "ponga": "go",
            "sollu": "tell me",
            "illa": "no",
            "aamam": "yes",
        }
        converted = []
        for ln in tightened:
            out_ln = ln
            for k, v in en_map.items():
                out_ln = re.sub(rf"\b{k}\b", v, out_ln, flags=re.IGNORECASE)
            converted.append(out_ln)
        tightened = converted

    reply_msg = {
        "scene_turn": "Scene Turn Audit: sharpened the ending power shift. Check that the lead leaves in a different emotional state than they entered.",
        "visual_punch": "Visual Verbs pass: stripped unfilmable internal states and added camera-ready action.",
        "blocking_cue": "Blocking & Sound pass: added spatial staging and atmospheric sound cues for Director/DP prep.",
    }.get(mode, f"Applied {mode.replace('_', ' ')} pass locally. Review before saving as a new version.")

    return {
        "mode": mode,
        "engine": "local-craftmind",
        "reply": reply_msg,
        "rewritten_text": "\n".join(tightened).strip() + "\n",
    }


def auto_extract_breakdown(scenes: list[dict]) -> list[dict]:
    """StudioBinder-style element breakdown extraction across scenes."""
    extracted: list[dict] = []
    for sc in scenes:
        body_lower = f"{sc.get('heading', '')} {sc.get('body_text', '')}".lower()
        seen: set[tuple[str, str]] = set()
        for category, (color_hex, words) in BREAKDOWN_KEYWORDS.items():
            for kw in words:
                if re.search(rf"\b{re.escape(kw)}\b", body_lower):
                    key = (category, kw.title())
                    if key not in seen:
                        seen.add(key)
                        extracted.append(
                            {
                                "scene_id": sc["id"],
                                "category": category,
                                "name": kw.title(),
                                "notes": "Auto-tagged from script",
                                "color_hex": color_hex,
                            }
                        )
    return extracted


def recommend_dp_optics(
    scene_heading: str,
    scene_body: str,
    mood_prompt: str = "",
    override_key: str | None = None,
) -> dict:
    """AI Cinematographer (DP): recommend Sensor, Focal Length, T-stop, Subject Distance & Lighting Mood."""
    context = f"{scene_heading} {scene_body} {mood_prompt}".lower()
    ai_raw = _call_gemini_optional(
        f"As a Director of Photography, recommend JSON with keys sensor_key (one of alexa35, full_frame, red_vraptor, apsc, mft), "
        f"focal_length_mm (int 18-135), aperture_f (float 1.4-11), subject_distance_m (float 1.2-10), "
        f"lighting_preset (three_point|golden_hour|noir|neon), kelvin (int 2800-6500), aspect (2.39:1|1.85:1|16:9), rationale (1 sentence) "
        f"for scene:\n{scene_heading}\n{scene_body[:800]}\nMood: {mood_prompt}",
        override_key=override_key,
    )
    if ai_raw:
        try:
            m = re.search(r"\{.*\}", ai_raw, re.DOTALL)
            if m:
                parsed = json.loads(m.group(0))
                return {
                    "sensor_key": parsed.get("sensor_key", "alexa35"),
                    "focal_length_mm": float(parsed.get("focal_length_mm", 35)),
                    "aperture_f": float(parsed.get("aperture_f", 2.0)),
                    "subject_distance_m": float(parsed.get("subject_distance_m", 3.0)),
                    "lighting_preset": parsed.get("lighting_preset", "three_point"),
                    "kelvin": int(parsed.get("kelvin", 4800)),
                    "aspect": parsed.get("aspect", "2.39:1"),
                    "rationale": str(parsed.get("rationale", "AI DP optical recommendation.")),
                    "engine": "gemini",
                }
        except Exception:
            pass

    if any(w in context for w in ("noir", "shadow", "interrogat", "tense", "dark", "night", "rain", "storm")):
        return {
            "sensor_key": "alexa35",
            "focal_length_mm": 50.0,
            "aperture_f": 1.8,
            "subject_distance_m": 2.4,
            "lighting_preset": "noir",
            "kelvin": 4200,
            "aspect": "2.39:1",
            "rationale": "50mm @ f/1.8 on ARRI Alexa 35 isolates faces against moody Noir contrast and shallow rain bokeh.",
            "engine": "local-dp-advisor",
        }
    if any(w in context for w in ("dawn", "sunset", "golden", "warm", "romance", "intimate", "close")):
        return {
            "sensor_key": "full_frame",
            "focal_length_mm": 85.0,
            "aperture_f": 1.4,
            "subject_distance_m": 2.0,
            "lighting_preset": "golden_hour",
            "kelvin": 3200,
            "aspect": "2.39:1",
            "rationale": "Full-Frame 85mm @ f/1.4 with 3200K Golden Hour creates creamy background separation for emotional beats.",
            "engine": "local-dp-advisor",
        }
    if any(w in context for w in ("neon", "cyber", "club", "city", "street")):
        return {
            "sensor_key": "red_vraptor",
            "focal_length_mm": 28.0,
            "aperture_f": 2.0,
            "subject_distance_m": 3.2,
            "lighting_preset": "neon",
            "kelvin": 6200,
            "aspect": "2.39:1",
            "rationale": "RED V-Raptor VV 28mm wide captures neon environmental depth while f/2.0 keeps crisp highlight rolloff.",
            "engine": "local-dp-advisor",
        }
    return {
        "sensor_key": "alexa35",
        "focal_length_mm": 35.0,
        "aperture_f": 2.8,
        "subject_distance_m": 3.2,
        "lighting_preset": "three_point",
        "kelvin": 5200,
        "aspect": "1.85:1",
        "rationale": "Classic 35mm @ f/2.8 master balances spatial geography and natural subject separation.",
        "engine": "local-dp-advisor",
    }


def suggest_scene_shots(scene_number: str, scene_heading: str, scene_body: str) -> list[dict]:
    """Generate 3 tailored cinema shot cards (Master, OTS/Medium, Emotional Close-Up) for a scene."""
    is_ext = "EXT" in scene_heading.upper()
    return [
        {
            "shot_number": f"{scene_number}A",
            "shot_size": "EWS" if is_ext else "WS",
            "angle": "Eye Level",
            "movement": "Slow Dolly Push",
            "camera_body": "ARRI Alexa 35",
            "sensor_preset": "alexa35",
            "focal_length_mm": 24.0 if is_ext else 35.0,
            "aperture_f": 2.8,
            "subject_distance_m": 4.2,
            "description": f"AI Master establishing geography for {scene_heading}",
            "notes": "Cover full blocking beat cleanly before moving in.",
        },
        {
            "shot_number": f"{scene_number}B",
            "shot_size": "OTS",
            "angle": "Over Shoulder",
            "movement": "Static",
            "camera_body": "ARRI Alexa 35",
            "sensor_preset": "alexa35",
            "focal_length_mm": 50.0,
            "aperture_f": 2.0,
            "subject_distance_m": 2.5,
            "description": "AI Dialogue coverage isolating speaker reaction",
            "notes": "Keep foreground shoulder soft at f/2.0.",
        },
        {
            "shot_number": f"{scene_number}C",
            "shot_size": "CU",
            "angle": "Low Angle" if "NIGHT" in scene_heading.upper() else "Eye Level",
            "movement": "Handheld Micro-Drift",
            "camera_body": "Sony Venice 2 (FF)",
            "sensor_preset": "full_frame",
            "focal_length_mm": 85.0,
            "aperture_f": 1.8,
            "subject_distance_m": 1.8,
            "description": "AI Emotional close-up on decisive beat",
            "notes": f"Key line focus: {scene_body.strip().splitlines()[-1][:70] if scene_body.strip() else 'Final beat'}",
        },
    ]


def build_shooting_schedule(scenes: list[dict]) -> dict:
    """Group scenes by Location + INT/EXT + DAY/NIGHT into a Stripboard Shooting Schedule."""
    if not scenes:
        return {"total_days": 0, "total_eighths": 0, "days": [], "tips": ["Add scenes to generate a Shooting Schedule."]}

    def _eighths_for_scene(body: str) -> int:
        lines = len([ln for ln in body.splitlines() if ln.strip()])
        return max(2, min(16, round((lines / 38.0) * 8) or 2))

    def _fmt_eighths(eighths: int) -> str:
        whole, rem = divmod(eighths, 8)
        if whole and rem:
            return f"{whole} {rem}/8 pgs"
        if whole:
            return f"{whole} pg" if whole == 1 else f"{whole} pgs"
        return f"{rem}/8 pgs"

    # Sort scenes cleanly: DAY before NIGHT, INT grouped with location to cut company moves
    sorted_scenes = sorted(
        scenes,
        key=lambda s: (
            0 if "DAY" in (s.get("time_of_day") or "").upper() else 1,
            (s.get("location") or "").upper(),
            s.get("scene_index", 0),
        ),
    )

    days: list[dict] = []
    cur_day_scenes: list[dict] = []
    cur_eighths = 0
    max_eighths_per_day = 24  # ~3 pages/day indie target

    for sc in sorted_scenes:
        e = _eighths_for_scene(sc.get("body_text", ""))
        if cur_day_scenes and (cur_eighths + e > max_eighths_per_day):
            days.append(
                {
                    "day_number": len(days) + 1,
                    "total_eighths": cur_eighths,
                    "pages_label": _fmt_eighths(cur_eighths),
                    "scenes": cur_day_scenes,
                }
            )
            cur_day_scenes = []
            cur_eighths = 0
        cur_day_scenes.append(
            {
                "id": sc["id"],
                "scene_number": sc["scene_number"],
                "heading": sc["heading"],
                "int_ext": sc["int_ext"],
                "location": sc["location"],
                "time_of_day": sc["time_of_day"],
                "eighths": e,
                "pages_label": _fmt_eighths(e),
            }
        )
        cur_eighths += e

    if cur_day_scenes:
        days.append(
            {
                "day_number": len(days) + 1,
                "total_eighths": cur_eighths,
                "pages_label": _fmt_eighths(cur_eighths),
                "scenes": cur_day_scenes,
            }
        )

    total_eighths = sum(d["total_eighths"] for d in days)
    night_scenes = sum(1 for s in scenes if "NIGHT" in (s.get("time_of_day") or "").upper())
    tips = [
        f"Grouped {len(scenes)} scenes across {len(days)} shoot day(s) targeting ~3 pages/day.",
        "Scenes sharing the same location and Day/Night lighting are stacked together to reduce company moves.",
    ]
    if night_scenes:
        tips.append(f"{night_scenes} night scene(s) batched into night-call blocks to protect crew turnaround.")

    return {
        "total_days": len(days),
        "total_eighths": total_eighths,
        "total_pages_label": _fmt_eighths(total_eighths),
        "days": days,
        "tips": tips,
    }


def generate_pitch_deck(
    project: dict,
    scenes: list[dict],
    characters: list[dict],
    override_key: str | None = None,
) -> dict:
    """Generate a 1-Page Producer Pitch Sheet for a film project."""
    title = project.get("title", "Untitled Feature")
    director = project.get("director", "")
    logline = project.get("logline", "").strip() or f"A character-driven drama unfolding across {len(scenes)} tense scenes."
    char_names = ", ".join(c["name"] for c in characters[:5]) or "Lead Protagonist"
    sample_headings = " -> ".join(s["heading"] for s in scenes[:4]) or "Opening Setup -> Midpoint Turn -> Climax"

    ai_pitch = _call_gemini_optional(
        f"Write a crisp 1-page film producer pitch (JSON with keys hook, synopsis, protagonist_arc, visual_tone, budget_fit) "
        f"for '{title}' directed by '{director}'. Logline: {logline}. Characters: {char_names}. Scenes: {sample_headings}",
        override_key=override_key,
    )
    if ai_pitch:
        try:
            m = re.search(r"\{.*\}", ai_pitch, re.DOTALL)
            if m:
                parsed = json.loads(m.group(0))
                return {
                    "title": title,
                    "director": director,
                    "logline": logline,
                    "hook": str(parsed.get("hook", logline)),
                    "synopsis": str(parsed.get("synopsis", "")),
                    "protagonist_arc": str(parsed.get("protagonist_arc", "")),
                    "visual_tone": str(parsed.get("visual_tone", "")),
                    "budget_fit": str(parsed.get("budget_fit", "Indie / Contained")),
                    "engine": "gemini",
                }
        except Exception:
            pass

    return {
        "title": title,
        "director": director,
        "logline": logline,
        "hook": f"When the clock runs out in {scenes[0]['location'] if scenes else 'a locked room'}, {characters[0]['name'] if characters else 'the lead'} must risk everything to survive the turn.",
        "synopsis": (
            f"{title} follows {char_names} across {len(scenes)} tightly wound scenes ({sample_headings}). "
            f"Grounded in {logline.lower().rstrip('.')}, every confrontation raises the personal cost until the final choice."
        ),
        "protagonist_arc": (
            f"{characters[0]['name'] if characters else 'The protagonist'} enters guarded and reactive, "
            "then is forced to take irreversible ownership by the climax."
        ),
        "visual_tone": "Atmospheric practical lighting, shallow-DoF close-ups for subtext, and tight spatial blocking.",
        "budget_fit": "Indie / Contained OTT Feature (high-tension, controlled location footprint).",
        "engine": "drscreenplay-local-pitch",
    }


def generate_story_mentor_report(
    raw_text: str,
    scenes: list[dict],
    characters: list[dict],
    project: dict,
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
    rag_context: str = "",
) -> dict:
    """
    Deep Story Mentor, Structure Matcher (Save the Cat / 3-Act / 5-Act / Chamber),
    Strengths & Weaknesses Coach, Beat-by-Beat Lesson, and Cine Critic Report.
    """
    title = project.get("title", "Untitled Script")
    logline = project.get("logline", "").strip()
    total_scenes = len(scenes)
    lead = characters[0]["name"] if characters else "PROTAGONIST"
    foil = characters[1]["name"] if len(characters) > 1 else "ANTAGONIST / FOIL"

    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    dialogue_lines = sum(
        1 for ln in lines
        if not ln.startswith(("INT.", "EXT.", "(")) and not (ln.isupper() and len(ln) <= 32)
    ) // 2
    action_lines = max(1, len(lines) - dialogue_lines - total_scenes)
    dialogue_pct = min(90, round((dialogue_lines / max(1, action_lines + dialogue_lines)) * 100))
    ext_count = sum(1 for s in scenes if "EXT" in (s.get("int_ext") or "").upper())
    night_count = sum(1 for s in scenes if "NIGHT" in (s.get("time_of_day") or "").upper())

    # 1. Structure Match
    if total_scenes >= 12:
        matched_framework = "Save the Cat (15-Beat Feature Arc)"
        match_pct = 86
        why_match = f"Your {total_scenes}-scene momentum maps closely to Save the Cat's 15-beat rhythm — Setup, Catalyst, Fun & Games, Midpoint, All Is Lost, and Finale."
    elif total_scenes >= 7:
        matched_framework = "5-Act Feature Structure"
        match_pct = 82
        why_match = f"With {total_scenes} scenes, your pacing fits a 5-Act escalation (Exposition -> Rising Turn -> Midpoint Crisis -> Complication -> Climax)."
    elif total_scenes >= 3:
        matched_framework = "3-Act Classic / Save the Cat Mini-Arc"
        match_pct = 78
        why_match = f"Your {total_scenes}-scene draft mirrors a tight 3-Act / Save the Cat opening-to-climax spine. Expanding Act II-A/B will unlock full Save the Cat depth."
    else:
        matched_framework = "Contained Short / Cold Open Prototype"
        match_pct = 68
        why_match = "This is currently an opening sequence. Building out a Catalyst, Midpoint Reversal, and Climax will turn it into a complete 3-Act or Save the Cat story."

    # 2. Strengths
    strengths: list[dict] = []
    if total_scenes >= 2:
        strengths.append({
            "area": "Visual World & Setup",
            "detail": f"Opens cleanly in '{scenes[0].get('heading', 'Scene 1')}' with immediate spatial grounding for the camera.",
        })
    if len(characters) >= 2:
        strengths.append({
            "area": "Character Dynamic",
            "detail": f"Strong two-hander friction between {lead} and {foil} gives scenes natural push-and-pull.",
        })
    if 30 <= dialogue_pct <= 60:
        strengths.append({
            "area": "Action-to-Dialogue Balance",
            "detail": f"Healthy ~{100 - dialogue_pct}% visual action vs {dialogue_pct}% dialogue — cinematic and shootable.",
        })
    if ext_count > 0 and total_scenes - ext_count > 0:
        strengths.append({
            "area": "Location Variety",
            "detail": "Good mix of Interior intimacy and Exterior scale keeps visual energy moving.",
        })
    if not strengths:
        strengths.append({
            "area": "Focused Premise",
            "detail": f"'{title}' starts with a clear central situation ready to expand.",
        })

    # 3. Needs Work (Actionable Coaching)
    needs_work: list[dict] = []
    if total_scenes < 6:
        needs_work.append({
            "area": "Act II Escalation & Midpoint",
            "finding": f"Only {total_scenes} scene(s) detected — the middle tension hasn't had room to twist yet.",
            "how_to_fix": f"Add a 'Fun & Games' obstacle scene and a sharp Midpoint reveal where {lead}'s original plan backfires.",
        })
    if dialogue_pct > 62:
        needs_work.append({
            "area": "On-the-Nose Dialogue Ratio",
            "finding": f"Dialogue takes ~{dialogue_pct}% of the script; characters may be explaining feelings instead of showing them.",
            "how_to_fix": "Use CraftMind's 'Show, Don't Tell' and 'Visual Verbs' tools to replace 2-3 lines of explanation with physical prop business.",
        })
    if len(characters) < 2:
        needs_work.append({
            "area": "Opposition / Foil",
            "finding": "Only one speaking character detected.",
            "how_to_fix": "Introduce an active counter-force (even a brief phone call, guard, or rival) so conflict is externalized.",
        })
    if night_count == total_scenes and total_scenes > 0:
        needs_work.append({
            "area": "Time-of-Day Contrast",
            "finding": "100% NIGHT scenes can fatigue the audience visually and raise lighting costs.",
            "how_to_fix": "Contrast a DAWN or DUSK transition scene to signal emotional shift.",
        })
    if not logline:
        needs_work.append({
            "area": "Missing Logline Anchor",
            "finding": "No project logline saved yet.",
            "how_to_fix": "Write a 1-sentence Logline (Who + Wants What + Against What Obstacle) to keep every scene aligned.",
        })

    # 4. Beat-by-Beat Teaching Guide
    def _sc_label(idx: int) -> str:
        if not scenes:
            return "Not written yet"
        sc = scenes[min(len(scenes) - 1, max(0, idx))]
        return f"Sc {sc['scene_number']}: {sc['heading']}"

    beat_coaching = [
        {
            "beat": "Opening Image & Setup (Save the Cat Beat 1-3)",
            "current_scene": _sc_label(0),
            "status": "Strong" if total_scenes >= 1 else "Missing",
            "lesson": f"Show {lead}'s flaw and daily world visually in page 1 before the disruption hits.",
        },
        {
            "beat": "Catalyst / Inciting Incident (Beat 4)",
            "current_scene": _sc_label(1 if total_scenes > 1 else 0),
            "status": "Strong" if total_scenes >= 2 else "Needs Work",
            "lesson": "A concrete event or deadline must force a choice — passive waiting kills momentum.",
        },
        {
            "beat": "Midpoint Shift (Beat 9)",
            "current_scene": _sc_label(len(scenes) // 2) if total_scenes >= 3 else "Missing",
            "status": "Strong" if total_scenes >= 5 else "Needs Work",
            "lesson": f"At 50%, flip {lead}'s goal from reactive survival to an active, higher-stakes confrontation with {foil}.",
        },
        {
            "beat": "All Is Lost & Dark Night (Beat 11-12)",
            "current_scene": _sc_label(max(0, len(scenes) - 2)) if total_scenes >= 4 else "Missing",
            "status": "Strong" if total_scenes >= 6 else "Needs Work",
            "lesson": "Strip away the easy backup plan so the final choice costs something personal.",
        },
        {
            "beat": "Finale & Final Image (Beat 14-15)",
            "current_scene": _sc_label(len(scenes) - 1) if total_scenes >= 3 else "Missing",
            "status": "Strong" if total_scenes >= 3 else "Needs Work",
            "lesson": "Prove how the protagonist changed by echoing the Opening Image with a new visual truth.",
        },
    ]

    how_to_elevate = [
        f"To bring '{title}' to full {matched_framework} parity: ensure {lead} makes an irreversible choice by Scene 2.",
        f"Sharpen the Midpoint so {foil} forces {lead} to abandon their safe plan.",
        "End every scene on a micro-turn (new information, shifted power, or ticking clock).",
    ]

    # 5. Cine Critic Report (upgraded by LLM if Gemini/Ollama/vLLM is connected)
    ai_critic, used_engine = generate_with_llm(
        f"Act as a perceptive Film Festival Critic & Story Mentor for '{title}'. "
        f"Compare the script to {matched_framework}, praise 1 specific strength, point out 1 structural gap, "
        f"and give a 3-sentence Cine Critic Review.\n\nScript:\n{raw_text[:4000]}",
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        rag_context=rag_context,
    )

    critic_report = {
        "headline": f"{title}: Taut Atmospheric Setup Ready for Act II Fire",
        "verdict_stars": "4.0 / 5 (Festival Potential)" if total_scenes >= 3 else "3.5 / 5 (Promising Hook)",
        "theme_note": f"Explores trust, pressure, and moral urgency through {lead} and {foil}.",
        "audience_hook": logline or "Immediate visual mood and ticking deadline pull viewers in from frame one.",
        "visual_potential": "High directorial value — wet textures, practical light sources, and tight close-up subtext.",
        "review_body": ai_critic
        or (
            f"Cine Critic Review: '{title}' commands attention with tactile atmosphere and sharp interpersonal tension "
            f"between {lead} and {foil}. Where early drafts often over-explain, this script trusts visual cues; "
            f"expanding the Midpoint reversal and Dark Night beat will elevate it from a gripping opening into a standout {matched_framework} feature."
        ),
        "engine": used_engine,
    }

    action_plan = [
        "Open StoryCanvas Beats and generate a 15-Beat Hero Arc (Save the Cat) to map missing middle beats.",
        "Run CraftMind 'Scene Turn Audit' on your weakest scene to sharpen the ending power shift.",
        "Use OpticStage 3D & ShotDeck to lock visual coverage for your key emotional turning point.",
    ]

    # 6. Craft & Market Tier Classification (Studio-Grade Reader Band)
    craft_score = min(96, 66 + min(18, total_scenes * 4) + (8 if len(characters) >= 2 else 0) + (4 if 30 <= dialogue_pct <= 60 else 0))
    market_score = min(96, 68 + min(16, len(characters) * 4) + (8 if logline else 2) + (4 if ext_count > 0 else 0))
    avg_band = (craft_score + market_score) / 2
    tier_badge = (
        "StoryPulse Elite"
        if avg_band >= 88
        else ("Studio Contender" if avg_band >= 78 else "Development Draft")
    )
    craft_tier = {
        "badge": tier_badge,
        "craft_score": craft_score,
        "market_score": market_score,
        "commercial_note": (
            f"High-concept containment ({total_scenes} scenes) with strong theatrical/OTT hook."
            if total_scenes >= 3
            else "Strong opening hook — expand Act II reversals to unlock full feature commercial tier."
        ),
    }

    # 7. Antagonist & Conflict Ecosystem
    opposition_layers = [c["name"] for c in characters[1:4]] or ["External Clock / Environment"]
    conflict_ecosystem = {
        "core_goal": f"{lead} must overcome escalating resistance to secure an irreversible outcome.",
        "ticking_clock": (
            "Explicit deadline / departure tension detected in scene action."
            if re.search(r"last|midnight|dawn|clock|seconds|deadline|ferry|train|storm", raw_text, re.IGNORECASE)
            else "Implicit urgency — add an explicit countdown or physical deadline by Scene 2."
        ),
        "opposition_layers": opposition_layers,
        "payoff_earned_note": (
            "Climax payoff is set up by early friction — ensure Act II forces a personal sacrifice before the final turn."
        ),
    }

    # 8. Scene-by-Scene Pacing & Tension Curve
    pacing_curve: list[dict] = []
    for idx, sc in enumerate(scenes[:24]):
        body = sc.get("body_text", "")
        urgent = len(re.findall(r"[!?]|storm|clock|door|run|last|night|gun|ferry|hurry", body, re.IGNORECASE))
        base = 42 + (idx * 7 if idx < 5 else 35)
        tension = min(96, base + urgent * 10 + (8 if "NIGHT" in (sc.get("time_of_day") or "").upper() else 0))
        pacing_curve.append(
            {
                "scene_number": sc.get("scene_number", str(idx + 1)),
                "heading": sc.get("heading", f"Scene {idx + 1}"),
                "tension": tension,
                "note": "Peak Payoff" if tension >= 80 else ("Escalating" if tension >= 60 else "Setup / Breathing Room"),
            }
        )

    return {
        "structure_match": {
            "framework": matched_framework,
            "match_pct": match_pct,
            "why": why_match,
            "how_to_elevate": how_to_elevate,
        },
        "craft_tier": craft_tier,
        "conflict_ecosystem": conflict_ecosystem,
        "pacing_curve": pacing_curve,
        "strengths": strengths,
        "needs_work": needs_work,
        "beat_coaching": beat_coaching,
        "critic_report": critic_report,
        "action_plan": action_plan,
    }


def generate_cinema_lab(
    raw_text: str,
    scenes: list[dict],
    characters: list[dict],
    project: dict,
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
    rag_context: str = "",
) -> dict:
    """CinemaLab: Dream Cast archetypes, Box Office / OTT Platform Match, and Interval Payoff Check."""
    title = project.get("title", "Untitled Feature")
    total_scenes = len(scenes)
    lead = characters[0]["name"] if characters else "PROTAGONIST"
    foil = characters[1]["name"] if len(characters) > 1 else "ANTAGONIST"
    night_count = sum(1 for s in scenes if "NIGHT" in (s.get("time_of_day") or "").upper())

    ai_lab, used_engine = generate_with_llm(
        f"For screenplay '{title}' ({total_scenes} scenes, Lead: {lead}, Foil: {foil}), suggest 2 Dream Cast archetypes, "
        f"best OTT/Theatrical release lane, and an Interval Block tip in 3 concise lines.\n\n{raw_text[:2500]}",
        provider=provider,
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        rag_context=rag_context,
    )

    dream_cast = [
        {
            "character": lead,
            "archetype": "Grounded, high-intensity performer with expressive silent close-ups",
            "casting_note": f"Needs quiet restraint in Scene 1 before erupting at the climax.",
        },
        {
            "character": foil,
            "archetype": "Sharp-edged character actor / counter-presence",
            "casting_note": "Must feel unpredictable so every dialogue exchange carries threat.",
        },
    ]

    ott_platforms = (
        ["Prime Video / Netflix Original", "Theatrical Midnight / Thriller Circuit"]
        if night_count >= total_scenes * 0.5
        else ["Theatrical Wide / Family Drama", "Disney+ Hotstar / SonyLIV"]
    )

    return {
        "dream_cast": dream_cast,
        "box_office_tier": "Mid-Budget Breakout (3x–5x ROI potential on tight containment)" if total_scenes >= 3 else "Short / Proof-of-Concept Festival Circuit",
        "ott_platforms": ott_platforms,
        "interval_block_note": (
            f"Indian 2-Half Interval Check: Place your sharpest irreversible reveal at ~50% (around Scene {max(1, total_scenes // 2 + 1)}) "
            "so the audience returns hungry for Act II-B."
        ),
        "ai_note": ai_lab or "",
        "engine": used_engine,
    }


def generate_seal_certificate_pdf(
    title: str,
    director: str,
    version_number: int,
    revision_color: str,
    sha256_hash: str,
    timestamp_utc: str,
) -> bytes:
    """Generate a verifiable PDF Draft Seal Certificate (prior-existence timestamp & SHA-256 fingerprint)."""
    from fpdf import FPDF

    def _lat(s: str) -> str:
        return s.encode("latin-1", errors="replace").decode("latin-1")

    pdf = FPDF(orientation="P", unit="in", format="Letter")
    pdf.add_page()
    pdf.set_draw_color(217, 155, 38)
    pdf.set_line_width(0.03)
    pdf.rect(0.6, 0.6, 7.3, 9.8)

    pdf.set_font("Helvetica", "B", 20)
    pdf.set_text_color(217, 155, 38)
    pdf.set_xy(0.9, 1.2)
    pdf.cell(6.7, 0.4, "DR.SCREENPLAY - OFFICIAL DRAFT SEAL CERTIFICATE", align="C")

    pdf.set_font("Helvetica", "", 11)
    pdf.set_text_color(50, 50, 50)
    pdf.set_xy(1.0, 1.9)
    pdf.multi_cell(
        6.5,
        0.25,
        _lat(
            "This certificate records the cryptographic SHA-256 digital fingerprint and UTC timestamp "
            "of the screenplay draft below as verifiable proof of prior existence and electronic record integrity "
            "(aligned with Section 63, Bharatiya Sakshya Adhiniyam, 2023 / digital timestamping standards)."
        ),
        align="C",
    )

    rows = [
        ("Project Title", title),
        ("Author / Director", director or "Registered Creator"),
        ("Draft Version", f"v{version_number} ({revision_color} Revision)"),
        ("Registered UTC", timestamp_utc),
        ("SHA-256 Fingerprint", sha256_hash),
    ]
    y = 3.2
    for label, val in rows:
        pdf.set_xy(1.0, y)
        pdf.set_font("Helvetica", "B", 11)
        pdf.cell(2.0, 0.3, _lat(label + ":"))
        pdf.set_font("Courier", "", 10 if len(val) > 40 else 11)
        pdf.multi_cell(4.5, 0.3, _lat(val))
        y += 0.55

    pdf.set_xy(1.0, 7.5)
    pdf.set_font("Helvetica", "I", 9)
    pdf.set_text_color(110, 110, 110)
    pdf.multi_cell(
        6.5,
        0.22,
        "Note: Keep your exact unedited .fountain/.txt file alongside this certificate; any re-hash of that exact file will match the SHA-256 fingerprint above.",
        align="C",
    )
    return bytes(pdf.output())
