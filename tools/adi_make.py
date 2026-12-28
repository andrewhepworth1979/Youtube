#!/usr/bin/env python3
"""Build an ADI Communications animated Short from a brief file (free providers).

    python tools/adi_make.py out/adi/brief-cctv-animation.json [--image-dir DIR]

Creates a studio project with the brief's script, runs images -> voice -> edit ->
thumbnail -> review using the free local providers, writes an ADI SEO block
(title, description, tags, target page, phone), and prints the project id.
It never uploads. Run ./yt gate <project> after it finishes.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
sys.path.insert(0, str(ROOT / "vendor" / "studio"))

from ytauto import pipeline, projects, thumbnail  # noqa: E402


def make(brief: dict, image_dir: str | None) -> dict:
    title = brief["title"]
    hook = brief["hook"]
    scenes_in = brief["scenes"]
    idea = {
        "title": title,
        "premise": brief.get("description", "").split("\n\n")[0],
        "hook": hook,
        "hook_options": [hook],
        "source": "ADI brief",
        "format": "short",
    }
    p = projects.create(title, "short", idea=idea)
    pid = p["id"]

    scenes = []
    for i, sc in enumerate(scenes_in, 1):
        scenes.append({
            "n": i,
            "setting": "explainer",
            "visual": sc["visual"],
            "camera": "steady, clean framing",
            "action": "Simple animated explainer beat.",
            "on_screen_text": sc.get("text", ""),
            "dialogue": [{
                "character": "narrator",
                "line": sc["line"],
                "emotion": "neutral",
                "delivery": "clear, friendly, Yorkshire engineer explaining to a customer",
            }],
            "sfx": [],
        })
    p["script"] = {
        "title": title,
        "logline": brief.get("description", "").split("\n\n")[0],
        "hook": hook,
        "format": "short",
        "target_seconds": 35,
        "characters": ["narrator"],
        "music_mood": "uplifting",
        "ending_twist": "",
        "scenes": scenes,
        "source": "ADI brief",
        "hook_options": [hook],
    }
    p["seo"] = {
        "title": title,
        "title_options": [{"title": title}],
        "description": brief.get("description", ""),
        "tags": brief.get("keywords", [])[:15],
        "hashtags": ["#ADICommunications", "#Yorkshire", "#HomeTech"],
        "thumbnail_text": brief.get("thumb", ""),
        "chapters": {"valid": False, "chapters": []},
        "category_id": "28",
        "category_name": "Science & Technology",
        "made_for_kids": False,
        "contains_synthetic_media": True,
        "default_language": "en",
        "search_queries": brief.get("keywords", [])[:3],
        "source": "ADI brief",
    }
    projects.save(p)

    def use_supplied_images(p, force=False, progress=None, **kw):
        d = Path(image_dir)
        p.setdefault("assets", {}).setdefault("images", {})
        missing = []
        for sc in p["script"]["scenes"]:
            key = str(sc["n"])
            cand = [d / f"scene{sc['n']:02d}.png", d / f"scene{sc['n']:02d}.jpg", d / f"scene{sc['n']:02d}.jpeg"]
            src = next((c for c in cand if c.exists()), None)
            if not src:
                missing.append(key)
                continue
            dst = projects.project_dir(p["id"]) / "images" / f"scene{sc['n']:02d}.png"
            dst.write_bytes(src.read_bytes())
            p["assets"]["images"][key] = projects.rel(p["id"], dst)
        projects.save(p)
        if missing:
            raise SystemExit(f"Missing images in {image_dir} for scenes: {', '.join(missing)} (expected scene01.jpg ...)")

    if not image_dir:
        # Default: draw clean branded ADI frames locally (no internet, no watermark).
        import adi_frames
        image_dir = str(ROOT / "out" / "adi" / "frames" / pid)
        adi_frames.render_brief(brief, Path(image_dir))

    original = pipeline.FUNCS["images"]
    pipeline.FUNCS["images"] = use_supplied_images
    try:
        stages = ["characters", "images", "video", "voice", "edit", "thumbnail", "review"]
        result = pipeline.run(pid, stages)
    finally:
        pipeline.FUNCS["images"] = original
    if result.get("needs_approval"):
        raise SystemExit("Stopped: a paid provider is selected. Switch to the free providers first.")
    if not result.get("ok"):
        raise SystemExit(f"Build failed: {result.get('error')}")

    # Use the brief's exact thumbnail text, not a random suggestion.
    p = projects.load(pid)
    if brief.get("thumb"):
        bg = thumbnail.best_scene_image(p)
        res = thumbnail.make(projects.abspath(pid, bg) if bg else None, brief["thumb"], projects.project_dir(pid) / "thumbnail", title=title, style="clean")
        res["png"], res["jpg"] = projects.rel(pid, res["png"]), projects.rel(pid, res["jpg"])
        p["thumbnail"] = res
        projects.save(p)

    out = (p.get("render") or {}).get("outputs") or {}
    first = next(iter(out.values()), {})
    summary = {
        "project": pid,
        "title": p["seo"]["title"],
        "hook": p["script"]["hook"],
        "video": str(projects.abspath(pid, first["file"])) if first.get("file") else None,
        "thumbnail": str(projects.abspath(pid, p["thumbnail"]["jpg"])) if p.get("thumbnail") else None,
    }
    print(json.dumps(summary, indent=2))
    return p


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("brief")
    ap.add_argument("--image-dir", help="folder with scene01.png/jpg ... to use instead of generated frames")
    a = ap.parse_args()
    brief = json.loads(Path(a.brief).read_text(encoding="utf-8"))
    if brief.get("format") != "animation":
        raise SystemExit("Only animation briefs have scenes to build here.")
    make(brief, a.image_dir)


if __name__ == "__main__":
    main()
