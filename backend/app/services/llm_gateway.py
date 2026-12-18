"""Unified Dr.Screenplay LLM Gateway (Gemini, Ollama, OpenAI-Compatible/vLLM) + Project RAG Context."""

from __future__ import annotations

import json
import os
import sqlite3
import time
import urllib.error
import urllib.request


CINEMA_SYSTEM_PROMPT = (
    "You are Dr.Screenplay CraftMind, an elite Cinema Writer, Script Doctor, and Director's Assistant. "
    "Write in clean Fountain screenplay format (INT./EXT. HEADINGS, visual camera-ready action, "
    "subtext-rich dialogue, concise parentheticals). Always format dialogue with:\n"
    "CHARACTER NAME (ALL CAPS on its own line)\n"
    "(optional parenthetical)\n"
    "Spoken dialogue line.\n"
    "Support English, Tamil Unicode, and Tanglish cinema."
)

STYLE_FEW_SHOT_EXAMPLES: dict[str, str] = {
    "Thriller": (
        "INT. ABANDONED SIGNAL ROOM - NIGHT\n\n"
        "Rain lashes the cracked skylight. ARJUN (34) sweeps a dying flashlight across rusted relays.\n\n"
        "ARJUN\n(whispering)\nYou cut the main line before the last train cleared.\n\n"
        "KABIR\nI saved thirty passengers. You're welcome.\n"
    ),
    "Commercial Mass": (
        "EXT. HARBOUR DOCKYARD - NIGHT\n\n"
        "Sodium lamps flicker through diesel smoke. Twenty silhouettes block the container gate.\n\n"
        "VIKRAM\n(calm, lighting a match)\nUnakkaga naan varala. En ooru kaga vanthen.\n"
    ),
    "Tamil / Tanglish": (
        "INT. TEA KADAI - DAWN\n\n"
        "Steam curls off brass tumblers. KATHIR (28) slides a folded photograph across the marble counter.\n\n"
        "KATHIR\nIdha paathiya? Nethu night-la irunthu avan phone switch off.\n\n"
        "SELVAM\n(eyes narrowing)\nNee inga irukka koodathu, Kathir.\n"
    ),
}


def build_project_rag_context(conn: sqlite3.Connection, project_id: int) -> tuple[str, dict]:
    """Assemble compact WorldBook + StoryCanvas + Cinema Style + Personal Vault context for LLM grounding."""
    proj = conn.execute("SELECT title, director, logline, language, cinema_style FROM projects WHERE id = ?", (project_id,)).fetchone()
    if not proj:
        return "", {"characters": 0, "locations": 0, "beats": 0}

    chars = conn.execute(
        "SELECT name, description, arc_summary FROM characters WHERE project_id = ? ORDER BY name LIMIT 10",
        (project_id,),
    ).fetchall()
    locs = conn.execute(
        "SELECT int_ext, name, lighting_notes FROM locations WHERE project_id = ? ORDER BY name LIMIT 10",
        (project_id,),
    ).fetchall()
    beats = conn.execute(
        "SELECT act_label, beat_type, title FROM beat_cards WHERE project_id = ? ORDER BY sort_order LIMIT 15",
        (project_id,),
    ).fetchall()
    vault = conn.execute(
        "SELECT title, style_tag, notes FROM cinema_vault ORDER BY id DESC LIMIT 5",
    ).fetchall()

    style = (proj["cinema_style"] if "cinema_style" in proj.keys() else "") or "General Cinema"
    lang = (proj["language"] if "language" in proj.keys() else "") or "en"
    parts = [f"PROJECT: {proj['title']}\nCINEMA STYLE: {style}\nLANGUAGE MODE: {lang}"]
    if proj["logline"]:
        parts.append(f"LOGLINE: {proj['logline']}")
    if vault:
        vault_lines = [f"- [{v['style_tag']}] {v['title']}: {v['notes'][:140]}" for v in vault]
        parts.append("PERSONAL CINEMA VAULT:\n" + "\n".join(vault_lines))
    if chars:
        char_lines = [f"- {c['name']}: {c['arc_summary'] or c['description'] or 'Active role'}" for c in chars]
        parts.append("CHARACTERS:\n" + "\n".join(char_lines))
    if locs:
        loc_lines = [f"- {l['int_ext']}. {l['name']} ({l['lighting_notes'] or 'standard lighting'})" for l in locs]
        parts.append("LOCATIONS:\n" + "\n".join(loc_lines))
    if beats:
        beat_lines = [f"- {b['act_label']} [{b['beat_type']}]: {b['title']}" for b in beats[:8]]
        parts.append("STORY BEATS:\n" + "\n".join(beat_lines))

    summary = {"characters": len(chars), "locations": len(locs), "beats": len(beats)}
    return "\n\n".join(parts), summary


_OLLAMA_CACHE: dict[str, tuple[float, list[str]]] = {}


def check_ollama_available(base_url: str = "http://127.0.0.1:11434", ttl_seconds: float = 8.0) -> list[str]:
    """Return installed Ollama model names if a local/self-hosted Ollama daemon is reachable.
    Caches the probe result briefly so batch operations fail fast when Ollama is offline.
    """
    key = base_url.rstrip("/")
    now = time.monotonic()
    cached = _OLLAMA_CACHE.get(key)
    if cached and (now - cached[0]) < ttl_seconds:
        return list(cached[1])
    url = key + "/api/tags"
    req = urllib.request.Request(url, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=1.2) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            models = [str(m.get("name", "")) for m in data.get("models", []) if m.get("name")]
            _OLLAMA_CACHE[key] = (now, models)
            return list(models)
    except Exception:
        _OLLAMA_CACHE[key] = (now, [])
        return []


def _call_gemini(prompt: str, api_key: str, model: str = "gemini-2.5-flash") -> str | None:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = json.dumps(
        {
            "system_instruction": {"parts": [{"text": CINEMA_SYSTEM_PROMPT}]},
            "contents": [{"parts": [{"text": prompt}]}],
        }
    ).encode("utf-8")
    for attempt in range(3):
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=22) as resp:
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


def _call_ollama(prompt: str, endpoint: str, model: str, num_predict: int = 1400) -> str | None:
    url = endpoint.rstrip("/").replace("://localhost", "://127.0.0.1") + "/api/chat"
    options: dict = {"num_predict": num_predict, "temperature": 0.65}
    raw_gpu = os.environ.get("OLLAMA_NUM_GPU", "").strip()
    if raw_gpu:
        try:
            options["num_gpu"] = int(raw_gpu)
        except ValueError:
            pass
    payload = json.dumps(
        {
            "model": model or "dr-screenplay:latest",
            "stream": False,
            "options": options,
            "messages": [
                {"role": "system", "content": CINEMA_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
        }
    ).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            msg = data.get("message") or {}
            content = msg.get("content", "")
            return content.strip() or None
    except Exception:
        return None


def _call_openai_compat(prompt: str, endpoint: str, model: str, api_key: str) -> str | None:
    url = endpoint.rstrip("/") + "/v1/chat/completions"
    headers = {"Content-Type": "application/json"}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    payload = json.dumps(
        {
            "model": model or "dr-screenplay-7b",
            "messages": [
                {"role": "system", "content": CINEMA_SYSTEM_PROMPT},
                {"role": "user", "content": prompt},
            ],
            "temperature": 0.7,
        }
    ).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            choices = data.get("choices") or []
            if choices:
                return (choices[0].get("message") or {}).get("content", "").strip() or None
    except Exception:
        return None
    return None


def generate_with_llm(
    prompt: str,
    *,
    provider: str = "auto",
    endpoint: str = "",
    model: str = "",
    api_key: str = "",
    rag_context: str = "",
) -> tuple[str | None, str]:
    """
    Route prompt through Gemini, self-hosted Ollama, or OpenAI-compatible/vLLM endpoint.
    Returns (text_or_none, engine_name).
    """
    full_prompt = f"{rag_context}\n\n---\n{prompt}" if rag_context else prompt
    prov = (provider or "auto").strip().lower()
    gem_key = (api_key or os.environ.get("GEMINI_API_KEY", "")).strip()
    ollama_url = (endpoint or os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434")).strip()
    ollama_model = (model or os.environ.get("OLLAMA_MODEL", "dr-screenplay:latest")).strip()

    if prov == "ollama":
        out = _call_ollama(full_prompt, ollama_url, ollama_model)
        return out, f"ollama:{ollama_model}" if out else "local-craftmind"

    if prov == "openai_compat":
        ep = (endpoint or os.environ.get("OPENAI_BASE_URL", "https://api.openai.com")).strip()
        key = (api_key or os.environ.get("OPENAI_API_KEY", "")).strip()
        mdl = (model or os.environ.get("OPENAI_MODEL", "gpt-4o-mini")).strip()
        out = _call_openai_compat(full_prompt, ep, mdl, key)
        return out, f"llm:{mdl}" if out else "local-craftmind"

    if prov == "gemini" or (prov == "auto" and gem_key):
        if gem_key:
            out = _call_gemini(full_prompt, gem_key, model=model or "gemini-2.5-flash")
            if out:
                return out, "gemini-2.5-flash"

    if prov == "auto":
        installed = check_ollama_available(ollama_url)
        if installed:
            chosen = (
                ollama_model
                if ollama_model in installed
                else (
                    "dr-screenplay:latest"
                    if "dr-screenplay:latest" in installed
                    else ("qwen2.5:1.5b" if "qwen2.5:1.5b" in installed else installed[0])
                )
            )
            out = _call_ollama(full_prompt, ollama_url, chosen)
            if out:
                return out, f"ollama:{chosen}"

    return None, "local-craftmind"
