"""Side-by-side and inline screenplay comparison engine (Scriptation Compare Scripts)."""

from __future__ import annotations

import difflib
import sqlite3

from app.services.screenplay_parser import ParsedScene
from app.services.version_migration import match_scenes


def compare_version_scenes(
    scenes_a: list[sqlite3.Row],
    scenes_b: list[sqlite3.Row],
) -> dict:
    """Compare two screenplay versions scene-by-scene and line-by-line."""
    parsed_b = [
        ParsedScene(
            scene_index=int(s["scene_index"]),
            scene_number=s["scene_number"],
            heading=s["heading"],
            int_ext=s["int_ext"],
            location=s["location"],
            time_of_day=s["time_of_day"],
            body_text=s["body_text"],
            content_hash=s["content_hash"],
        )
        for s in scenes_b
    ]
    mapping, unmatched_a = match_scenes(scenes_a, parsed_b, threshold=0.52)
    matched_b_indices = set(mapping.values())
    b_by_index = {int(s["scene_index"]): s for s in scenes_b}
    a_by_id = {int(s["id"]): s for s in scenes_a}

    scene_diffs: list[dict] = []
    counts = {"unchanged": 0, "modified": 0, "added": 0, "removed": 0}

    for a_id, b_idx in mapping.items():
        sa = a_by_id[a_id]
        sb = b_by_index[b_idx]
        a_lines = f"{sa['heading']}\n{sa['body_text']}".splitlines()
        b_lines = f"{sb['heading']}\n{sb['body_text']}".splitlines()

        if a_lines == b_lines:
            counts["unchanged"] += 1
            scene_diffs.append(
                {
                    "status": "unchanged",
                    "scene_number_a": sa["scene_number"],
                    "scene_number_b": sb["scene_number"],
                    "heading_a": sa["heading"],
                    "heading_b": sb["heading"],
                    "hunks": [{"op": "equal", "line": ln} for ln in b_lines],
                }
            )
        else:
            counts["modified"] += 1
            hunks: list[dict] = []
            for d_line in difflib.ndiff(a_lines, b_lines):
                code = d_line[:2]
                text = d_line[2:]
                if code == "  ":
                    hunks.append({"op": "equal", "line": text})
                elif code == "- ":
                    hunks.append({"op": "delete", "line": text})
                elif code == "+ ":
                    hunks.append({"op": "insert", "line": text})
            scene_diffs.append(
                {
                    "status": "modified",
                    "scene_number_a": sa["scene_number"],
                    "scene_number_b": sb["scene_number"],
                    "heading_a": sa["heading"],
                    "heading_b": sb["heading"],
                    "hunks": hunks,
                }
            )

    for sa in unmatched_a:
        counts["removed"] += 1
        lines = f"{sa['heading']}\n{sa['body_text']}".splitlines()
        scene_diffs.append(
            {
                "status": "removed",
                "scene_number_a": sa["scene_number"],
                "scene_number_b": None,
                "heading_a": sa["heading"],
                "heading_b": None,
                "hunks": [{"op": "delete", "line": ln} for ln in lines],
            }
        )

    for sb in scenes_b:
        if int(sb["scene_index"]) not in matched_b_indices:
            counts["added"] += 1
            lines = f"{sb['heading']}\n{sb['body_text']}".splitlines()
            scene_diffs.append(
                {
                    "status": "added",
                    "scene_number_a": None,
                    "scene_number_b": sb["scene_number"],
                    "heading_a": None,
                    "heading_b": sb["heading"],
                    "hunks": [{"op": "insert", "line": ln} for ln in lines],
                }
            )

    return {"summary": counts, "scenes": scene_diffs}
