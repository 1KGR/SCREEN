"""
Dr.Screenplay Agentic AI Director ("Do What I Say" Command Executor).

Executes natural-language commands directly on the user's screenplay & project:
  - create_scene       -> Generates & inserts a new WGA Fountain scene
  - convert_treatment  -> Converts full multi-scene treatment into formatted screenplay
  - rewrite_scene      -> Rewrites target scene or dialogue with tension/native tone
  - add_character      -> Creates a new Character in WorldBook SQLite
  - generate_beats     -> Generates & saves Beat Cards to StoryCanvas
  - chat_coach         -> Answers craft/story questions grounded in Project RAG
"""

from __future__ import annotations

import re
import sqlite3
from typing import Any

from app.services.llm_gateway import build_project_rag_context, generate_with_llm
from app.services.proofscript_ai import generate_beats_from_concept
from app.services.screenplay_parser import (
    enforce_wga_fountain_format,
    expand_single_scene_with_ai,
    prose_to_screenplay,
)


def _detect_intent(command: str) -> str:
    low = command.lower()
    if any(k in low for k in ("convert treatment", "entire treatment", "full script", "proper script", "format all", "whole treatment")):
        return "convert_treatment"
    if any(k in low for k in ("add character", "create character", "new character")):
        return "add_character"
    if any(k in low for k in ("beat sheet", "generate beats", "create beats", "save the cat")):
        return "generate_beats"
    if any(k in low for k in ("rewrite", "polish", "fix scene", "change scene", "make scene", "more tension", "dialogue")):
        return "rewrite_scene"
    if any(k in low for k in ("create", "write a scene", "new scene", "insert", "add scene", "next scene", "cliffhanger", "scene ")):
        return "create_scene"
    return "create_scene" if len(low.split()) >= 5 else "chat_coach"


def run_ai_director_command(
    conn: sqlite3.Connection,
    project_id: int,
    command: str,
    script_text: str = "",
    selected_scene_number: str = "",
    preserve_native_tone: bool = True,
    gemini_key: str = "",
) -> dict[str, Any]:
    proj = conn.execute(
        "SELECT title, director, logline, language, cinema_style FROM projects WHERE id = ?",
        (project_id,),
    ).fetchone()
    if not proj:
        raise ValueError("Project not found")

    rag_ctx, _ = build_project_rag_context(conn, project_id)
    style = (proj["cinema_style"] if "cinema_style" in proj.keys() else "") or "General Cinema"
    lang = (proj["language"] if "language" in proj.keys() else "") or "en"
    intent = _detect_intent(command)

    # 1. Convert entire treatment -> formatted WGA screenplay
    if intent == "convert_treatment":
        source = script_text.strip() or (proj["logline"] or "")
        converted, engine = prose_to_screenplay(
            source,
            title=proj["title"],
            cinema_style=style,
            language=lang,
            api_key=gemini_key,
        )
        return {
            "intent": intent,
            "action": "replace_script",
            "engine": engine,
            "reply": f"Converted your entire treatment into formatted WGA Fountain scenes ({engine}).",
            "generated_text": converted,
            "refresh_project": False,
        }

    # 2. Add character directly into WorldBook
    if intent == "add_character":
        m = re.search(r"(?:add|create|new)\s+character\s+([A-Za-z\u0B80-\u0BFF0-9 _-]{2,28})", command, re.IGNORECASE)
        char_name = (m.group(1).strip().upper() if m else "NEW CHARACTER")
        existing = conn.execute(
            "SELECT id FROM characters WHERE project_id = ? AND UPPER(name) = ?",
            (project_id, char_name),
        ).fetchone()
        if not existing:
            conn.execute(
                "INSERT INTO characters (project_id, name, description, arc_summary) VALUES (?, ?, ?, ?)",
                (project_id, char_name, f"Added via AI Director: {command}", "Active dramatic arc"),
            )
            conn.commit()
        return {
            "intent": intent,
            "action": "character_added",
            "engine": "ai-director-db",
            "reply": f"Added character '{char_name}' to WorldBook & Character Quick-Cue.",
            "generated_text": None,
            "refresh_project": True,
        }

    # 3. Generate Beat Sheet directly into StoryCanvas
    if intent == "generate_beats":
        concept = script_text[:300] or proj["logline"] or command
        beats = generate_beats_from_concept(concept)
        for i, b in enumerate(beats):
            conn.execute(
                "INSERT INTO beat_cards (project_id, act_label, beat_type, title, summary, color_hex, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (project_id, b["act_label"], b["beat_type"], b["title"], b["summary"], b["color_hex"], i + 1),
            )
        conn.commit()
        return {
            "intent": intent,
            "action": "beats_generated",
            "engine": "ai-director-db",
            "reply": f"Created {len(beats)} structured StoryCanvas beats in your Beat Board.",
            "generated_text": None,
            "refresh_project": True,
        }

    # 4. Create Scene or Rewrite Scene
    tone_rule = (
        "Preserve natural spoken Tamil/Tanglish slang and character rhythm if applicable; do NOT flatten into bookish Tamil."
        if preserve_native_tone
        else "Keep dialogue crisp and cinematic."
    )
    context_tail = script_text.strip()[-1600:] if script_text.strip() else ""
    prompt = (
        f"You are Dr.Screenplay AI Director for '{proj['title']}' ({style}, lang={lang}).\n"
        f"USER COMMAND: {command}\n"
        f"ACTIVE SCENE NUMBER: {selected_scene_number or 'Next'}\n"
        f"RULES:\n"
        f"- Output ONLY valid Fountain screenplay text (no explanations, no markdown).\n"
        f"- Start with INT./EXT. LOCATION - DAY/NIGHT.\n"
        f"- Write present-tense visual action.\n"
        f"- Format dialogue with ALL-CAPS CHARACTER NAME on its own line, optional (parenthetical), and spoken dialogue.\n"
        f"- {tone_rule}\n\n"
        f"CURRENT SCRIPT CONTEXT:\n{context_tail}"
    )

    ai_out, engine = generate_with_llm(prompt, api_key=gemini_key, rag_context=rag_ctx)
    if ai_out:
        clean_scene = enforce_wga_fountain_format(ai_out) + "\n"
    else:
        clean_scene, engine = expand_single_scene_with_ai(
            command,
            scene_number=selected_scene_number or "NEXT",
            cinema_style=style,
            language=lang,
            gemini_key=gemini_key,
            rag_context=rag_ctx,
        )

    action_type = "insert_scene" if intent == "create_scene" else "append_or_replace"
    return {
        "intent": intent,
        "action": action_type,
        "engine": engine,
        "reply": (
            f"Created scene per your instruction ({engine})."
            if intent == "create_scene"
            else f"Crafted revised scene per your instruction ({engine})."
        ),
        "generated_text": clean_scene,
        "refresh_project": False,
    }
