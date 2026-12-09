"""End-to-end API tests for PaperCraft v2."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

# Isolate DB path before importing app
TMP_DIR = tempfile.TemporaryDirectory()
os.environ["PAPERCRAFT_DB_PATH"] = str(Path(TMP_DIR.name) / "test_papercraft.db")

from app.db import get_connection, init_db, revision_color_for_version  # noqa: E402
from app.main import app  # noqa: E402
from app.services.optics import compute_dof  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    db_path = Path(os.environ["PAPERCRAFT_DB_PATH"])
    if db_path.exists():
        db_path.unlink()
    init_db()
    yield


def test_revision_color_cycling():
    colors = [revision_color_for_version(i) for i in range(1, 12)]
    assert colors[:9] == [
        "White",
        "Blue",
        "Pink",
        "Yellow",
        "Green",
        "Goldenrod",
        "Buff",
        "Salmon",
        "Cherry",
    ]
    assert colors[9] == "White"
    assert colors[10] == "Blue"


def test_optics_dof_and_diffraction():
    wide = compute_dof("full_frame", 35.0, 2.8, 3.0)
    tele = compute_dof("full_frame", 85.0, 2.8, 3.0)
    assert tele["fov_horizontal_deg"] < wide["fov_horizontal_deg"]
    assert tele["total_dof_m"] < wide["total_dof_m"]
    assert wide["diffraction_warning"] is False

    stopped_down = compute_dof("mft", 25.0, 22.0, 3.0)
    assert stopped_down["diffraction_warning"] is True


def test_versions_migration_unlocked_restore_diff_and_cascade_delete():
    with TestClient(app) as client:
        v1_script = (
            "1 INT. TEA SHOP - NIGHT\n"
            "Rain pounds the metal roof.\n\n"
            "ARJUN\nWe missed the train.\n\n"
            "2 EXT. STATION PLATFORM - NIGHT\n"
            "Empty benches under flickering lamps.\n"
        )
        proj = client.post(
            "/api/projects",
            json={"title": "Test Cinema", "director": "Dir", "initial_screenplay": v1_script},
        ).json()
        pid = proj["id"]

        versions = client.get(f"/api/projects/{pid}/versions").json()
        assert len(versions) == 1
        v1_id = versions[0]["id"]
        assert versions[0]["revision_color"] == "White"

        v1_detail = client.get(f"/api/projects/{pid}/versions/{v1_id}").json()
        s1_id = v1_detail["scenes"][0]["id"]
        s2_id = v1_detail["scenes"][1]["id"]
        layers = client.get(f"/api/projects/{pid}/layers").json()
        layer_id = layers[0]["id"]

        # Add annotations on scene 1 and scene 2, plus a shot card on scene 1
        client.post(
            "/api/annotations",
            json={
                "version_id": v1_id,
                "scene_id": s1_id,
                "layer_id": layer_id,
                "kind": "note",
                "anchor_text": "We missed the train.",
                "note_text": "Keep camera tight",
            },
        ).raise_for_status()
        client.post(
            "/api/annotations",
            json={
                "version_id": v1_id,
                "scene_id": s2_id,
                "layer_id": layer_id,
                "kind": "note",
                "anchor_text": "Empty benches under flickering lamps.",
                "note_text": "Cut scene candidate",
            },
        ).raise_for_status()
        client.post(
            "/api/shots",
            json={
                "version_id": v1_id,
                "scene_id": s1_id,
                "shot_number": "1A",
                "focal_length_mm": 50.0,
                "description": "Medium shot on Arjun",
            },
        ).raise_for_status()

        # Lock scene 1
        lock_res = client.patch(f"/api/scenes/{s1_id}/lock", json={"is_locked": True})
        assert lock_res.json()["is_locked"] == 1

        # Locked scene rejects shot edits at server level
        blocked = client.post(
            "/api/shots",
            json={"version_id": v1_id, "scene_id": s1_id, "shot_number": "1B"},
        )
        assert blocked.status_code == 409

        # Upload v2: insert a new scene BEFORE Tea Shop, modify Arjun's line, and remove Station Platform!
        v2_script = (
            "1 EXT. HIGHWAY - NIGHT\n"
            "Headlights cut through fog.\n\n"
            "2 INT. TEA SHOP - NIGHT\n"
            "Rain pounds the metal roof.\n\n"
            "ARJUN\nWe missed the final train.\n"
        )
        v2_res = client.post(
            f"/api/projects/{pid}/versions",
            json={"raw_text": v2_script, "label": "Blue Revisions"},
        ).json()
        v2_id = v2_res["version"]["id"]
        assert v2_res["version"]["revision_color"] == "Blue"
        assert v2_res["migration"]["matched_scenes"] == 1
        assert v2_res["migration"]["annotations_changed"] == 1
        assert v2_res["migration"]["annotations_archived"] == 1
        assert v2_res["migration"]["shot_cards_migrated"] == 1

        # Verify v2 annotations reflect changed sticky badge + deleted archive
        v2_anns = client.get(f"/api/versions/{v2_id}/annotations").json()
        statuses = {a["status"] for a in v2_anns}
        assert statuses == {"changed", "deleted_archive"}

        # Compare v1 vs v2
        diff = client.get(f"/api/projects/{pid}/compare?from_version_id={v1_id}&to_version_id={v2_id}").json()
        assert diff["summary"]["modified"] == 1
        assert diff["summary"]["added"] == 1
        assert diff["summary"]["removed"] == 1

        # Restore v1 -> creates v3 (Pink) with ALL scenes UNLOCKED!
        v3_res = client.post(f"/api/projects/{pid}/versions/{v1_id}/restore").json()
        v3_id = v3_res["version"]["id"]
        assert v3_res["version"]["version_number"] == 3
        assert v3_res["version"]["revision_color"] == "Pink"
        v3_detail = client.get(f"/api/projects/{pid}/versions/{v3_id}").json()
        assert all(sc["is_locked"] == 0 for sc in v3_detail["scenes"])

        # Actor sides for ARJUN
        sides = client.get(f"/api/projects/{pid}/versions/{v3_id}/actor-sides?character=ARJUN").json()
        assert sides["scene_count"] == 1

        # Delete project with confirmation and verify zero orphaned rows across all tables
        del_res = client.delete(f"/api/projects/{pid}?confirm_title=Test%20Cinema")
        assert del_res.status_code == 200
        with get_connection() as conn:
            for tbl in (
                "projects",
                "screenplay_versions",
                "scenes",
                "characters",
                "annotation_layers",
                "annotations",
                "shot_cards",
                "playground_layouts",
                "facing_pages",
                "beat_cards",
                "breakdown_elements",
            ):
                count = conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
                assert count == 0, f"Orphaned rows left in {tbl}"


def test_story_to_screenplay_english_and_tamil():
    with TestClient(app) as client:
        en_res = client.post(
            "/api/draft-assist",
            json={"prose": "Rain hits the street outside. Arjun asks: \"Did you lock the gate?\"", "title": "Night Gate"},
        )
        assert en_res.status_code == 200
        assert "INT." in en_res.json()["draft_text"] or "EXT." in en_res.json()["draft_text"]

        ta_res = client.post(
            "/api/draft-assist",
            json={"prose": "மழை இரவில் தெருவில் பெய்கிறது. அர்ஜுன் கேட்டார்: \"கடைசி ரயில் போய்விட்டதா?\"", "title": "மழை"},
        )
        assert ta_res.status_code == 200
        assert "மழை" in ta_res.json()["draft_text"]


def test_facing_pages_layer_merge_file_upload_and_custom_optics():
    from app.services.optics import compute_dof

    custom = compute_dof("custom", 50.0, 2.0, 2.5, custom_width_mm=18.0, custom_height_mm=12.0)
    assert custom["crop_factor"] == 2.0
    assert custom["equiv_35mm_mm"] == 100.0

    with TestClient(app) as client:
        proj = client.post(
            "/api/projects",
            json={"title": "Master Features Test", "initial_screenplay": "1 INT. CAFE - DAY\nCoffee steams.\n"},
        ).json()
        pid = proj["id"]
        v1 = client.get(f"/api/projects/{pid}/versions").json()[0]
        s1 = client.get(f"/api/projects/{pid}/versions/{v1['id']}").json()["scenes"][0]

        # Save facing page on v1
        fp_res = client.put(
            f"/api/versions/{v1['id']}/scenes/{s1['id']}/facing-page",
            json={
                "template_type": "overhead",
                "notes_text": "Dolly track along window",
                "drawing_json": '[{"tool":"pen","points":[{"x":10,"y":10}]}]',
                "continuity_json": '[{"take":"1","lens":"35mm","notes":"Good"}]',
            },
        )
        assert fp_res.status_code == 200

        # Layer recolor & merge
        layers = client.get(f"/api/projects/{pid}/layers").json()
        l1, l2 = layers[0], layers[1]
        client.patch(f"/api/layers/{l2['id']}", json={"color_hex": "#10b981"}).raise_for_status()
        client.post(
            f"/api/projects/{pid}/layers/merge",
            json={"source_layer_id": l2["id"], "target_layer_id": l1["id"]},
        ).raise_for_status()
        assert len(client.get(f"/api/projects/{pid}/layers").json()) == len(layers) - 1

        # Upload file -> v2 should carry facing page forward
        up = client.post(
            f"/api/projects/{pid}/upload-file",
            files={"file": ("rev2.fountain", b"1 INT. CAFE - DAY\nFresh coffee steams.\n", "text/plain")},
            data={"label": "File Upload v2"},
        )
        assert up.status_code == 201
        v2_id = up.json()["version"]["id"]
        v2_s1 = client.get(f"/api/projects/{pid}/versions/{v2_id}").json()["scenes"][0]
        fp_v2 = client.get(f"/api/versions/{v2_id}/scenes/{v2_s1['id']}/facing-page").json()
        assert fp_v2["template_type"] == "overhead"
        assert fp_v2["notes_text"] == "Dolly track along window"


def test_proofscript_analyzer_roast_beat_board_and_breakdown():
    with TestClient(app) as client:
        seeded = client.post("/api/demo-seed").json()
        pid = seeded["id"]
        v1 = client.get(f"/api/projects/{pid}/versions").json()[0]

        # Analyze normal + Roast mode
        report = client.post(f"/api/projects/{pid}/analyze", json={"roast_mode": False}).json()
        assert report["metrics"]["total_scenes"] == 3
        assert len(report["beats"]) == 6
        assert len(report["certificate"]["sha256"]) == 64

        roast = client.post(f"/api/projects/{pid}/analyze", json={"roast_mode": True}).json()
        assert len(roast["roast_notes"]) >= 1

        # AI Beat Board Generator + Expand Beat
        beats = client.post(
            f"/api/projects/{pid}/beats/generate",
            json={"logline": "Two strangers race a monsoon storm to catch a ferry.", "genre": "Thriller"},
        ).json()
        assert len(beats) == 6
        expanded = client.post(
            "/api/beats/expand-scene",
            json={"title": beats[0]["title"], "summary": beats[0]["summary"]},
        ).json()
        assert "INT." in expanded["scene_text"] or "EXT." in expanded["scene_text"]

        # StudioBinder Auto-Breakdown
        elements = client.post(f"/api/versions/{v1['id']}/breakdown/auto").json()
        assert len(elements) >= 2


def _make_minimal_pdf(text_lines: list[str]) -> bytes:
    """Create a valid minimal single-page PDF 1.4 containing literal screenplay text."""
    stream_cmds = ["BT", "/F1 12 Tf", "72 720 Td"]
    for idx, line in enumerate(text_lines):
        escaped = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if idx > 0:
            stream_cmds.append("0 -18 Td")
        stream_cmds.append(f"({escaped}) Tj")
    stream_cmds.append("ET")
    stream = "\n".join(stream_cmds).encode("latin-1")

    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("latin-1") + stream + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Courier >> endobj\n",
    ]
    header = b"%PDF-1.4\n"
    offsets = []
    body = bytearray(header)
    for o in objs:
        offsets.append(len(body))
        body.extend(o)
    xref_pos = len(body)
    body.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets:
        body.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    body.extend(f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1"))
    return bytes(body)


def test_pdf_upload_serving_visual_bible_and_ai_copilot():
    pdf_bytes = _make_minimal_pdf([
        "1 INT. HARBOR OFFICE - NIGHT",
        "Rain lashes the glass window.",
        "ARJUN",
        "We have five minutes left.",
    ])
    with TestClient(app) as client:
        proj = client.post("/api/projects", json={"title": "PDF Studio Test"}).json()
        pid = proj["id"]

        up = client.post(
            f"/api/projects/{pid}/upload-file",
            files={"file": ("harbor.pdf", pdf_bytes, "application/pdf")},
            data={"label": "PDF Shooting Script"},
        )
        assert up.status_code == 201
        ver = up.json()["version"]
        assert ver["pdf_path"]

        pdf_resp = client.get(f"/api/versions/{ver['id']}/pdf")
        assert pdf_resp.status_code == 200
        assert pdf_resp.headers["content-type"] == "application/pdf"

        # Visual Bible populated characters & locations
        bible = client.get(f"/api/projects/{pid}/bible").json()
        assert any(c["name"] == "ARJUN" for c in bible["characters"])
        assert any("HARBOR OFFICE" in loc["name"] for loc in bible["locations"])

        cid = bible["characters"][0]["id"]
        upd = client.patch(f"/api/characters/{cid}", json={"wardrobe_notes": "Wet wool trenchcoat"}).json()
        assert upd["wardrobe_notes"] == "Wet wool trenchcoat"

        # AI Copilot
        cop = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "doctor_qa", "question": "Does scene 1 have tension?"},
        ).json()
        assert "reply" in cop and len(cop["reply"]) > 10

        # Cascade delete cleans up DB and PDF file
        client.delete(f"/api/projects/{pid}?confirm_title=PDF%20Studio%20Test").raise_for_status()
        assert client.get(f"/api/versions/{ver['id']}/pdf").status_code == 404


def test_unified_ai_across_story_dp_shots_lining_and_bible():
    with TestClient(app) as client:
        # 1. Story -> Full Production Package (Screenplay + Beats + Breakdown)
        created = client.post(
            "/api/projects/from-story",
            json={
                "title": "Rain Signal",
                "director": "A. Nair",
                "story_text": 'Rain hits the lonely railway station at night. Arjun asks: "Did the signal fail?"',
            },
        )
        assert created.status_code == 201
        pid = created.json()["id"]
        vid = created.json()["version_id"]

        beats = client.get(f"/api/projects/{pid}/beats").json()
        assert len(beats) >= 6

        scenes = client.get(f"/api/projects/{pid}/versions/{vid}").json()["scenes"]
        sid = scenes[0]["id"]

        # 2. AI DP Lens & Lighting Advisor
        dp = client.post(
            f"/api/projects/{pid}/ai-dp-advisor",
            json={"scene_heading": scenes[0]["heading"], "mood_prompt": "tense noir night"},
        ).json()
        assert dp["lighting_preset"] == "noir"
        assert dp["focal_length_mm"] == 50.0

        # 3. AI Shot List Generator
        shots = client.post(f"/api/versions/{vid}/scenes/{sid}/ai-shots").json()
        assert len(shots) == 3

        # 4. AI Auto-Line Coverage
        linings = client.post(f"/api/versions/{vid}/scenes/{sid}/ai-line").json()
        assert len(linings) == 3

        # 5. AI Enrich Visual Bible
        bible = client.post(f"/api/projects/{pid}/ai-bible").json()
        assert any(loc["lighting_notes"] for loc in bible["locations"])


def test_docx_upload_15_beat_framework_and_creative_craftmind_modes():
    import io
    from docx import Document

    doc = Document()
    doc.add_paragraph("INT. LIGHTHOUSE - NIGHT")
    doc.add_paragraph("Storm waves slam the stone steps. MEERA checks the brass lamp.")
    buf = io.BytesIO()
    doc.save(buf)
    docx_bytes = buf.getvalue()

    with TestClient(app) as client:
        created = client.post(
            "/api/projects/from-story-file",
            data={"title": "Docx Storm", "director": "K. Rao"},
            files={
                "file": (
                    "story.docx",
                    docx_bytes,
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert created.status_code == 201
        pid = created.json()["id"]

        # 15-Beat Hero Arc framework
        beats_15 = client.post(
            f"/api/projects/{pid}/beats/generate",
            json={
                "logline": "A lighthouse keeper protects a stranded stranger during a cyclone.",
                "genre": "Drama Thriller",
                "framework": "15_beat",
                "replace_existing": True,
            },
        ).json()
        assert len(beats_15) == 15

        # Creative CraftMind modes: show_dont_tell & escalate_tension
        show_res = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "show_dont_tell", "scene_text": "INT. ROOM - NIGHT\nMeera really felt nervous.\n"},
        ).json()
        assert show_res["rewritten_text"] and ("INT." in show_res["rewritten_text"] or "brass key" in show_res["rewritten_text"])

        esc_res = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "escalate_tension", "scene_text": "INT. ROOM - NIGHT\nMeera waits.\n"},
        ).json()
        assert esc_res["rewritten_text"] and ("INT." in esc_res["rewritten_text"] or "Five seconds" in esc_res["rewritten_text"])

        # Film-industry CraftMind modes: scene_turn, visual_punch, blocking_cue + StoryPulse cinema metrics
        turn_res = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "scene_turn", "scene_text": "INT. ROOM - NIGHT\nMeera waits.\n"},
        ).json()
        assert turn_res["rewritten_text"] and ("INT." in turn_res["rewritten_text"] or "envelope" in turn_res["rewritten_text"])

        vis_res = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "visual_punch", "scene_text": "INT. ROOM - NIGHT\nMeera feels afraid.\n"},
        ).json()
        assert vis_res["rewritten_text"] and ("INT." in vis_res["rewritten_text"] or "neon glare" in vis_res["rewritten_text"])

        blk_res = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "blocking_cue", "scene_text": "INT. ROOM - NIGHT\nMeera waits.\n"},
        ).json()
        assert blk_res["rewritten_text"] and ("INT." in blk_res["rewritten_text"] or "[BLOCKING:" in blk_res["rewritten_text"])

        pulse = client.post(f"/api/projects/{pid}/analyze", json={"roast_mode": False}).json()
        assert "action_pct" in pulse["metrics"] and "show_dont_tell" in pulse["scores"]


def test_auth_pdf_export_schedule_pitch_and_tanglish():
    with TestClient(app) as client:
        # 1. User Register, Login, Me
        reg = client.post(
            "/api/auth/register",
            json={"name": "Karthik", "email": "karthik@example.com", "password": "secret123", "role": "Director"},
        )
        assert reg.status_code == 201
        token = reg.json()["token"]
        headers = {"Authorization": f"Bearer {token}"}

        me_res = client.get("/api/auth/me", headers=headers)
        assert me_res.status_code == 200 and me_res.json()["email"] == "karthik@example.com"

        login_res = client.post(
            "/api/auth/login",
            json={"email": "karthik@example.com", "password": "secret123"},
        )
        assert login_res.status_code == 200

        # 2. User-scoped project + Version PDF Export with Watermark
        proj = client.post(
            "/api/projects",
            headers=headers,
            json={
                "title": "Harbor Night",
                "director": "Karthik",
                "initial_screenplay": "1 INT. TEA STALL - NIGHT\nRain falls.\n\nARJUN\nmazhai peyyuthu.\n",
            },
        ).json()
        pid = proj["id"]
        ver = client.get(f"/api/projects/{pid}/versions").json()[0]

        pdf_res = client.get(f"/api/versions/{ver['id']}/export-pdf?watermark=CAMERA%20DEPT")
        assert pdf_res.status_code == 200
        assert pdf_res.content[:4] == b"%PDF"

        # 3. Shooting Schedule Stripboard
        sched = client.get(f"/api/versions/{ver['id']}/schedule").json()
        assert sched["total_days"] >= 1 and len(sched["days"]) >= 1

        # 4. 1-Page Producer Pitch Deck
        pitch = client.post(f"/api/projects/{pid}/pitch-deck").json()
        assert pitch["title"] == "Harbor Night" and pitch["synopsis"]

        # 5. Tanglish -> Tamil Cinema conversion + RAG Context + LLM Gateway Engines
        tang = client.post(
            f"/api/projects/{pid}/ai-copilot",
            json={"mode": "translate_tanglish_ta", "scene_text": "INT. TEA STALL - NIGHT\n\nARJUN\nmazhai peyyuthu, vaanga!\n"},
        ).json()
        assert any("\u0b80" <= ch <= "\u0bff" for ch in (tang["rewritten_text"] or ""))
        assert "rag_context" in tang and tang["rag_context"]["characters"] >= 1

        engines = client.get("/api/ai/engines").json()
        assert any(p["id"] == "ollama" for p in engines["providers"])

        test_conn = client.post(
            "/api/ai/test-connection",
            json={"provider": "auto", "endpoint": "", "model": "", "api_key": ""},
        ).json()
        assert "engine" in test_conn and "sample" in test_conn

        mentor = client.post(f"/api/projects/{pid}/story-mentor").json()
        assert mentor["structure_match"]["framework"]
        assert mentor["craft_tier"]["badge"] and mentor["conflict_ecosystem"]["core_goal"]
        assert len(mentor["pacing_curve"]) >= 1
        assert len(mentor["strengths"]) >= 1 and len(mentor["beat_coaching"]) >= 5
        assert "review_body" in mentor["critic_report"]

        # Final Draft (.fdx) export/import, CinemaLab, and Draft Seal PDF Certificate
        fdx_res = client.get(f"/api/versions/{ver['id']}/export-fdx")
        assert fdx_res.status_code == 200 and b"<FinalDraft" in fdx_res.content

        up_fdx = client.post(
            f"/api/projects/{pid}/upload-file",
            files={"file": ("script.fdx", fdx_res.content, "application/xml")},
            data={"label": "FDX Import"},
        )
        assert up_fdx.status_code == 201

        lab = client.post(f"/api/projects/{pid}/cinema-lab").json()
        assert len(lab["dream_cast"]) >= 1 and len(lab["ott_platforms"]) >= 1

        seal_pdf = client.get(f"/api/projects/{pid}/seal-certificate")
        assert seal_pdf.status_code == 200 and seal_pdf.content[:4] == b"%PDF"
        cert_code = seal_pdf.headers.get("X-Seal-Code", "")
        assert cert_code.startswith("DS-2026-")

        ver_seal = client.post("/api/verify-seal", json={"query": cert_code}).json()
        assert ver_seal["verified"] is True and ver_seal["certificate"]["cert_code"] == cert_code

        lab_run = client.post(
            "/api/lab/run",
            json={"tool": "synopsis", "text": "A prisoner drives poisoned cops through a storm.", "industry": "Tamil"},
        ).json()
        assert lab_run["score"] >= 50 and len(lab_run["bullets"]) >= 2

        samples = client.get("/api/sample-reports").json()
        assert len(samples) >= 1 and len(samples[0]["report"]["radar_9"]) == 9
        assert len(samples[0]["report"]["beat_sheet_15"]) == 15

        # Dual Report File (Creator Critic + Producer Pitch) JSON & PDF downloads
        bundle = client.get(f"/api/projects/{pid}/report-bundle").json()
        assert "creator_report" in bundle and "producer_pitch" in bundle
        assert bundle["producer_pitch"]["movie_name"] == "Harbor Night"

        creator_pdf = client.get(f"/api/projects/{pid}/report-pdf?kind=creator")
        assert creator_pdf.status_code == 200 and creator_pdf.content[:4] == b"%PDF"

        producer_pdf = client.get(f"/api/projects/{pid}/report-pdf?kind=producer")
        assert producer_pdf.status_code == 200 and producer_pdf.content[:4] == b"%PDF"

        # Story Blueprint (Audience/Market -> Gripping Scene Count) + 4-Option Co-Writer
        bp_proj = client.post(
            "/api/projects/from-story",
            json={
                "title": "Blueprint Test",
                "director": "KGR",
                "story_text": "A night watchman discovers a smuggling tunnel beneath an old cinema hall.",
                "target_format": "commercial_feature",
                "target_audience": "Pan-Indian / Regional Theatrical",
            },
        ).json()
        assert "story_blueprint" in bp_proj
        assert "58" in bp_proj["story_blueprint"]["recommended_scenes"]

        co_opts = client.post(
            f"/api/projects/{pid}/co-write-options",
            json={
                "weak_area": "Act II Escalation",
                "finding": "Middle tension needs a sharper turn.",
                "user_idea": "a power outage traps both rivals",
                "scene_text": "INT. ROOM - NIGHT\nARJUN waits.\n",
            },
        ).json()
        assert len(co_opts["examples"]) >= 3 and len(co_opts["options"]) == 4


def test_writing_streak_story_bible_engine_status_and_production_binder():
    with TestClient(app) as client:
        # 1. Writing streak & heatmap
        logged = client.post("/api/writing/log", json={"words_total": 320})
        assert logged.status_code == 200
        stats = logged.json()
        assert stats["today_words"] >= 320
        assert stats["current_streak"] >= 1
        assert len(stats["heatmap"]) == 84

        # 2. Engine status + test
        st = client.get("/api/ai/engine-status")
        assert st.status_code == 200
        assert "active_engine" in st.json()
        tested = client.post("/api/ai/engine-test", json={})
        assert tested.status_code == 200
        assert tested.json()["sample_output"]

        # 3. Story Bible + Call Sheet PDF + Production Binder ZIP + Hero_12 / Seven-Point Beats
        seeded = client.post("/api/demo-seed").json()
        pid = seeded["id"]

        saved_bible = client.put(
            f"/api/projects/{pid}/bible",
            json={
                "logline": "A harbor inspector races a cyclone ferry to stop a rigged manifest.",
                "synopsis": "Act I setup, Act II storm escalation, Act III dockside showdown.",
                "writers_notes": "Shoot on anamorphic 40mm in monsoon rain.",
            },
        )
        assert saved_bible.status_code == 200
        assert "cyclone ferry" in saved_bible.json()["logline"]

        hero_beats = client.post(
            f"/api/projects/{pid}/beats/generate",
            json={"logline": "Harbor chase", "genre": "Thriller", "framework": "hero_12", "replace_existing": True},
        )
        assert hero_beats.status_code == 201 and len(hero_beats.json()) == 12

        seven_beats = client.post(
            f"/api/projects/{pid}/beats/generate",
            json={"logline": "Harbor chase", "genre": "Thriller", "framework": "seven_point", "replace_existing": True},
        )
        assert seven_beats.status_code == 201 and len(seven_beats.json()) == 7

        call_sheet = client.get(f"/api/projects/{pid}/call-sheet-pdf")
        assert call_sheet.status_code == 200 and call_sheet.content[:4] == b"%PDF"

        binder = client.get(f"/api/projects/{pid}/production-binder.zip")
        assert binder.status_code == 200 and binder.content[:2] == b"PK"

        # 4. Beat reorder + Beats-to-Script + Shareable Pitch Link
        beat_ids = [b["id"] for b in seven_beats.json()]
        reordered = client.post(f"/api/projects/{pid}/beats/reorder", json={"beat_ids": list(reversed(beat_ids))})
        assert reordered.status_code == 200 and reordered.json()[0]["id"] == beat_ids[-1]

        converted = client.post(f"/api/projects/{pid}/beats/to-script")
        assert converted.status_code == 200 and converted.json()["scenes_count"] == 7

        share = client.post(f"/api/projects/{pid}/share-link")
        assert share.status_code == 200 and share.json()["token"]
        shared_view = client.get(f"/api/share/{share.json()['token']}")
        assert shared_view.status_code == 200 and shared_view.json()["project"]["id"] == pid

        # 5. Persistent Writer Memory + Odysseus-style StoryArena A/B
        mem = client.put(
            "/api/writer-memory",
            json={
                "preferred_genres": "Tamil Neo-Noir",
                "visual_style": "Anamorphic rain neon",
                "dialogue_tone": "Terse subtext",
                "custom_rules": "Keep scenes under 2 pages",
            },
        )
        assert mem.status_code == 200 and mem.json()["preferred_genres"] == "Tamil Neo-Noir"

        arena = client.post(
            "/api/ai/arena",
            json={"project_id": pid, "scene_text": "INT. HARBOR - NIGHT\nARJUN checks the ledger."},
        )
        assert arena.status_code == 200
        assert arena.json()["take_a"]["text"] and arena.json()["take_b"]["text"]

        # 6. Tamil Unicode PDF + Shoot Budget + WebSocket Co-Writing Room
        tamil_ver = client.post(
            f"/api/projects/{pid}/versions",
            json={
                "raw_text": "1 INT. TEA STALL - NIGHT\n\nARJUN\nமழை பெய்யுது!\n",
                "label": "Tamil Unicode Draft",
            },
        )
        assert tamil_ver.status_code == 201
        tvid = tamil_ver.json()["version"]["id"]
        tamil_pdf = client.get(f"/api/versions/{tvid}/export-pdf")
        assert tamil_pdf.status_code == 200 and tamil_pdf.content[:4] == b"%PDF"

        budget = client.get(f"/api/versions/{tvid}/budget-estimate?tier=indie")
        assert budget.status_code == 200 and budget.json()["total_inr"] > 0 and len(budget.json()["line_items"]) == 6

        with client.websocket_connect(f"/ws/cowrite/{pid}") as ws1:
            msg1 = ws1.receive_json()
            assert msg1["type"] == "peers" and msg1["peers"] == 1
            with client.websocket_connect(f"/ws/cowrite/{pid}") as ws2:
                _ = ws2.receive_json()
                ws1.send_json({"type": "edit", "sender": "A", "text": "INT. HARBOR - NIGHT"})
                synced = ws2.receive_json()
                assert synced["type"] == "sync" and "HARBOR" in synced["text"]

        # 7. Cinema Style project + Personal Cinema Vault
        vault = client.post(
            "/api/cinema-vault",
            json={"title": "Interval Block", "style_tag": "Tamil / South Indian Commercial", "notes": "End Act II-A on a moral reversal."},
        )
        assert vault.status_code == 201
        styled = client.post(
            "/api/projects",
            json={
                "title": "Kaveri Noir",
                "director": "G. R.",
                "language": "mix",
                "cinema_style": "Tamil / Indian Indie & Neo-Noir",
            },
        )
        assert styled.status_code == 201 and styled.json()["cinema_style"] == "Tamil / Indian Indie & Neo-Noir"

        # 8. Kino AI Teaching Pet settings + live craft watchdog + interactive coach
        pet_s = client.put(
            "/api/pet/settings",
            json={"persona": "custom", "custom_prompt": "Blunt co-director who challenges weak scenes", "hidden": False},
        )
        assert pet_s.status_code == 200 and pet_s.json()["persona"] == "custom"

        audit = client.post(
            "/api/pet/audit-live",
            json={"stage": "writer", "scene_text": "Arjun felt nervous inside the room."},
        )
        assert audit.status_code == 200 and len(audit.json()["issues"]) >= 2

        coach = client.post(
            "/api/pet/coach",
            json={
                "stage": "writer",
                "persona": "nerd_mentor",
                "project_id": pid,
                "scene_text": "Arjun felt nervous inside the room.",
                "mistake_title": "Telling Emotion Instead of Showing",
                "mistake_rule": "Show a physical action or prop instead.",
                "user_thought": "he keeps clicking an empty lighter",
            },
        )
        assert coach.status_code == 200 and coach.json()["reply"]






