"""Build a cinema instruction-tuning JSONL dataset from Fountain/text scripts and Dr.Screenplay tasks."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

SYSTEM_PROMPT = (
    "You are Dr.Screenplay CraftMind, an elite Cinema Writer and Script Doctor. "
    "Write in clean Fountain format with visual action, subtext-rich dialogue, and sharp scene turns."
)

STARTER_EXAMPLES = [
    {
        "user": "Convert Tanglish to Cinema Tamil Fountain:\n1 INT. TEA STALL - NIGHT\n\nARJUN\nmazhai peyyuthu, vaanga.\n",
        "assistant": "1 INT. TEA STALL - NIGHT\n\nARJUN\nமழை பெய்கிறது, வாங்க.\n",
    },
    {
        "user": "Apply Show, Don't Tell:\nINT. OFFICE - NIGHT\nMeera really felt nervous about the missing file.\n",
        "assistant": "INT. OFFICE - NIGHT\n\nMeera's thumb taps the brass latch twice before she slides the empty folder across the desk.\n",
    },
    {
        "user": "Audit Scene Turn & add conflict:\nINT. HARBOR OFFICE - DAWN\nARJUN\nGive me the manifest.\nCLERK\nSure, here it is.\n",
        "assistant": "INT. HARBOR OFFICE - DAWN\n\nARJUN\nGive me the manifest.\n\nThe CLERK slides the ledger — two pages are freshly torn.\n\nCLERK\nThe harbor master already cleared the ferry.\n",
    },
]


def extract_scene_chunks(text: str) -> list[str]:
    parts = re.split(r"(?=^\s*(?:[0-9]+[A-Za-z]?\s+)?(?:INT\.|EXT\.|INT\./EXT\.))", text, flags=re.MULTILINE)
    return [p.strip() for p in parts if len(p.strip()) > 80]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="training/raw_scripts")
    parser.add_argument("--output", default="training/dataset.jsonl")
    args = parser.parse_args()

    records: list[dict] = [
        {
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": ex["user"]},
                {"role": "assistant", "content": ex["assistant"]},
            ]
        }
        for ex in STARTER_EXAMPLES
    ]

    in_dir = Path(args.input)
    if in_dir.exists():
        for file in sorted(in_dir.glob("*")):
            if file.suffix.lower() not in {".fountain", ".txt", ".md"}:
                continue
            scenes = extract_scene_chunks(file.read_text(encoding="utf-8", errors="replace"))
            for sc in scenes:
                heading = sc.splitlines()[0]
                records.append(
                    {
                        "messages": [
                            {"role": "system", "content": SYSTEM_PROMPT},
                            {"role": "user", "content": f"Write a cinematic Fountain scene for heading: {heading}"},
                            {"role": "assistant", "content": sc},
                        ]
                    }
                )

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as fh:
        for r in records:
            fh.write(json.dumps(r, ensure_ascii=False) + "\n")
    print(f"Wrote {len(records)} training records to {out_path}")


if __name__ == "__main__":
    main()
