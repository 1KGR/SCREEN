# Dr.Screenplay × Odysseus Integration & Promotional Guide

How **Dr.Screenplay** uses and adapts **[github.com/odysseus-dev/odysseus](https://github.com/odysseus-dev/odysseus)** — both inside the product and on your promotional website.

## 1. How Odysseus Is Tuned Inside Dr.Screenplay
1. **Local-First, Zero-Telemetry AI Gateway (`backend/app/services/llm_gateway.py`)**
   - Connects directly to local **Ollama** (`qwen2.5:1.5b`), **Odysseus / OpenAI-compatible** endpoints, or **Dual Hybrid (Gemini + Ollama)** fallback.
   - Keeps unreleased screenplays on your own machine with zero third-party telemetry.
2. **StoryArena — Side-by-Side Model Comparison (`POST /api/ai/arena` & DraftRoom)**
   - Inspired by Odysseus's blind/side-by-side model comparison, writers test two AI cinema takes (`Take A Local-First` vs `Take B Subtext/Cloud`) and insert the stronger dramatic choice with one click.
3. **Persistent Writer Memory (`GET/PUT /api/writer-memory`)**
   - Stores the director/writer's preferred genres, visual style (e.g., anamorphic/practical lighting), dialogue tone, and custom rules in SQLite, automatically grounding every AI rewrite.

## 2. How to Mention It on Your Promotional Website
A live promotional landing page is already bundled at [`frontend/public/promo.html`](frontend/public/promo.html) (`/promo.html`). Key talking points for your marketing site:
- **"Private by Design (Odysseus Local-First AI)"**: Unreleased scripts never leave your studio unless you opt into cloud fallback.
- **"Compare Two Takes Like a Director (StoryArena)"**: Run local Ollama vs cloud/subtext engines side-by-side before locking a scene.
- **"AI That Remembers Your Cinema Voice"**: Persistent Writer Memory tunes every scene rewrite, beat deck, and StoryPulse report to your filmmaking style.
