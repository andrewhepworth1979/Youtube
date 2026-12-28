#!/usr/bin/env python3
"""Draw clean, branded ADI Communications explainer frames with Pillow.

    python tools/adi_frames.py <brief.json> <out-dir>

Writes scene01.png ... at 1080x1920 in ADI colours (navy, orange, white).
No internet, no keys, no watermark. Each frame has the brand line, a simple
illustration chosen from the scene text, the on-screen text and the phone number.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "vendor" / "studio"))

W, H = 1080, 1920
NAVY = (11, 31, 58)
NAVY_2 = (21, 53, 96)
ORANGE = (244, 122, 32)
WHITE = (246, 249, 253)
MUTED = (166, 188, 214)
DARK = (8, 22, 42)
RED = (214, 58, 48)
GREEN = (58, 160, 92)
BLUE = (64, 145, 220)
def f(size: int) -> ImageFont.FreeTypeFont:
    """Use the studio's bundled display font (Aileron), with a safe fallback."""
    try:
        from ytauto import fonts
        return fonts.font(size, "display")
    except Exception:
        return ImageFont.load_default()


def background() -> Image.Image:
    img = Image.new("RGB", (W, H), NAVY)
    d = ImageDraw.Draw(img)
    for y in range(H):
        t = y / H
        d.line([(0, y), (W, y)], fill=tuple(int(NAVY[i] * (1 - t) + NAVY_2[i] * t) for i in range(3)))
    # soft orange glow bottom-right
    for r in range(420, 0, -12):
        a = int(38 * (1 - r / 420))
        d.ellipse([W - r, H - 520 - r, W + r, H - 520 + r], fill=(NAVY[0] + a, NAVY[1] + a // 2, NAVY[2]))
    return img


def centre(d: ImageDraw.ImageDraw, text: str, y: int, font, fill=WHITE):
    w = d.textlength(text, font=font)
    d.text(((W - w) / 2, y), text, font=font, fill=fill)


def wrap(d: ImageDraw.ImageDraw, text: str, font, max_w: int) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        test = (cur + " " + w).strip()
        if d.textlength(test, font=font) <= max_w:
            cur = test
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:3]


def brand(d: ImageDraw.ImageDraw):
    d.rounded_rectangle([70, 78, 96, 104], radius=6, fill=ORANGE)
    d.text((116, 68), "ADI COMMUNICATIONS", font=f(36), fill=WHITE)
    d.text((72, 126), "CCTV  ·  STARLINK  ·  AERIALS  ·  ALARMS  ·  CABLING", font=f(21), fill=MUTED)


def footer(d: ImageDraw.ImageDraw):
    d.rounded_rectangle([70, H - 250, W - 70, H - 160], radius=45, fill=ORANGE)
    centre(d, "CALL OR TEXT GARY  07860 244 274", H - 228, f(37), NAVY)
    centre(d, "adicommunications.co.uk", H - 128, f(28), MUTED)


# ---------------- icons ----------------
def icon_camera(d, cx, cy):
    d.ellipse([cx - 250, cy + 60, cx + 250, cy + 130], fill=(16, 40, 72))
    d.rectangle([cx - 18, cy - 150, cx + 18, cy + 90], fill=MUTED)  # bracket
    d.rounded_rectangle([cx - 190, cy - 70, cx + 250, cy + 70], radius=28, fill=WHITE)  # body
    d.polygon([(cx + 250, cy - 70), (cx + 330, cy - 40), (cx + 330, cy + 40), (cx + 250, cy + 70)], fill=(210, 222, 238))
    d.ellipse([cx - 190, cy - 46, cx - 98, cy + 46], fill=DARK)
    d.ellipse([cx - 164, cy - 24, cx - 122, cy + 20], fill=(70, 120, 180))
    d.ellipse([cx + 186, cy - 26, cx + 214, cy + 2], fill=GREEN)
    d.rounded_rectangle([cx - 60, cy - 30, cx + 120, cy + 30], radius=16, fill=(224, 232, 242))


def icon_split(d, cx, cy):
    top, bot = cy - 290, cy + 290
    d.rounded_rectangle([cx - 320, top, cx - 8, bot], radius=26, fill=(120, 128, 138))  # B/W
    d.rectangle([cx - 300, cy + 50, cx - 28, bot - 30], fill=(160, 166, 174))
    d.polygon([(cx - 300, cy + 50), (cx - 200, cy - 130), (cx - 100, cy + 50)], fill=(96, 102, 110))
    centre_x = cx - 164
    d.text((centre_x - 44, top + 28), "B/W", font=f(54), fill=(235, 235, 235))
    d.rounded_rectangle([cx + 8, top, cx + 320, bot], radius=26, fill=BLUE)  # colour
    d.rectangle([cx + 8, cy + 60, cx + 320, bot - 30], fill=(150, 156, 162))
    d.rounded_rectangle([cx + 8, cy - 20, cx + 320, cy + 70], radius=0, fill=GREEN)
    d.rounded_rectangle([cx + 150, cy - 110, cx + 290, cy - 10], radius=22, fill=RED)  # car
    d.text((cx + 96, top + 28), "COLOUR", font=f(50), fill=WHITE)
    d.rectangle([cx - 8, top, cx + 8, bot], fill=ORANGE)


def icon_phone(d, cx, cy):
    d.rounded_rectangle([cx - 190, cy - 330, cx + 190, cy + 330], radius=46, fill=DARK)
    d.rounded_rectangle([cx - 160, cy - 290, cx + 160, cy + 290], radius=26, fill=(28, 68, 118))
    d.rectangle([cx - 160, cy - 110, cx + 160, cy + 120], fill=(150, 156, 162))  # drive
    d.rounded_rectangle([cx - 160, cy - 250, cx + 160, cy - 110], radius=0, fill=BLUE)  # sky
    d.rounded_rectangle([cx + 30, cy - 40, cx + 120, cy + 40], radius=14, fill=RED)  # red coat
    d.ellipse([cx + 58, cy - 76, cx + 94, cy - 40], fill=(240, 210, 180))
    d.rectangle([cx - 160, cy + 140, cx + 160, cy + 290], fill=(120, 128, 138))
    d.rounded_rectangle([cx - 50, cy - 366, cx + 50, cy - 350], radius=8, fill=(60, 76, 98))


def icon_drive(d, cx, cy):
    d.rounded_rectangle([cx - 310, cy - 60, cx + 60, cy + 170], radius=26, fill=(30, 38, 52))  # recorder
    d.ellipse([cx - 280, cy + 70, cx - 244, cy + 106], fill=GREEN)
    d.ellipse([cx - 236, cy + 70, cx - 200, cy + 106], fill=ORANGE)
    d.rounded_rectangle([cx + 100, cy - 30, cx + 310, cy + 150], radius=22, fill=(58, 70, 92))  # drive
    d.rounded_rectangle([cx + 100, cy + 90, cx + 310, cy + 150], radius=22, fill=(42, 52, 70))
    d.rounded_rectangle([cx - 60, cy - 330, cx + 160, cy - 130], radius=40, fill=(60, 82, 116))  # padlock
    d.arc([cx - 24, cy - 410, cx + 124, cy - 260], 180, 360, fill=(60, 82, 116), width=26)
    d.ellipse([cx + 34, cy - 248, cx + 66, cy - 216], fill=NAVY)
    # cloud with red cross
    d.ellipse([cx - 310, cy - 270, cx - 170, cy - 130], fill=MUTED)
    d.ellipse([cx - 230, cy - 310, cx - 90, cy - 170], fill=MUTED)
    d.rectangle([cx - 290, cy - 200, cx - 130, cy - 130], fill=MUTED)
    d.line([(cx - 260, cy - 280), (cx - 140, cy - 160)], fill=RED, width=18)
    d.line([(cx - 140, cy - 280), (cx - 260, cy - 160)], fill=RED, width=18)


def icon_van(d, cx, cy):
    d.rounded_rectangle([cx - 340, cy - 40, cx + 340, cy + 150], radius=34, fill=WHITE)  # body
    d.rounded_rectangle([cx + 90, cy - 140, cx + 340, cy + 150], radius=34, fill=(224, 232, 244))
    d.rectangle([cx + 140, cy - 100, cx + 300, cy - 20], fill=BLUE)  # window
    d.rounded_rectangle([cx - 340, cy + 70, cx + 340, cy + 110], radius=8, fill=ORANGE)
    d.ellipse([cx - 240, cy + 100, cx - 100, cy + 240], fill=DARK)
    d.ellipse([cx - 210, cy + 130, cx - 130, cy + 210], fill=MUTED)
    d.ellipse([cx + 110, cy + 100, cx + 250, cy + 240], fill=DARK)
    d.ellipse([cx + 140, cy + 130, cx + 220, cy + 210], fill=MUTED)
    d.text((cx - 300, cy - 10), "ADI", font=f(80), fill=NAVY)


def icon_dish(d, cx, cy):
    d.polygon([(cx - 360, cy + 220), (cx, cy - 60), (cx + 360, cy + 220)], fill=(30, 58, 96))  # roof
    d.rectangle([cx - 360, cy + 220, cx + 360, cy + 250], fill=ORANGE)
    d.ellipse([cx - 120, cy - 260, cx + 150, cy + 20], fill=WHITE)  # dish
    d.ellipse([cx - 90, cy - 230, cx + 120, cy - 10], fill=(206, 218, 234))
    d.line([(cx + 15, cy - 140), (cx + 120, cy - 300)], fill=MUTED, width=18)
    for i, r in enumerate((90, 150, 210)):
        d.arc([cx + 60 - r, cy - 330 - r, cx + 60 + r, cy - 330 + r], 250, 350, fill=ORANGE, width=14)


def icon_alarm(d, cx, cy):
    d.rounded_rectangle([cx - 180, cy - 330, cx + 180, cy + 330], radius=46, fill=DARK)
    d.rounded_rectangle([cx - 150, cy - 290, cx + 150, cy + 290], radius=26, fill=(28, 68, 118))
    pts = []
    for i in range(24):
        import math
        ang = i * math.pi / 12
        r = 130 if i % 2 == 0 else 62
        pts.append((cx + r * math.cos(ang), cy - 90 + r * math.sin(ang)))
    d.polygon(pts, fill=ORANGE)
    d.ellipse([cx - 40, cy - 130, cx + 40, cy - 50], fill=WHITE)
    d.text((cx - 96, cy + 30), "ALERT", font=f(54), fill=WHITE)
    d.arc([cx - 300, cy - 380, cx - 150, cy - 230], 300, 30, fill=ORANGE, width=16)


def icon_smoke(d, cx, cy):
    d.ellipse([cx - 220, cy - 220, cx + 220, cy + 220], fill=WHITE)
    d.ellipse([cx - 150, cy - 150, cx + 150, cy + 150], fill=(212, 224, 240))
    d.ellipse([cx - 40, cy - 60, cx + 40, cy + 20], fill=ORANGE)
    for i, r in enumerate((80, 140, 200)):
        d.arc([cx + 220 - r, cy - 40 - r, cx + 220 + r, cy - 40 + r], 290, 70, fill=ORANGE, width=16)


def icon_cable(d, cx, cy):
    d.rounded_rectangle([cx - 340, cy - 40, cx - 40, cy + 40], radius=20, fill=WHITE)
    d.rounded_rectangle([cx + 40, cy - 40, cx + 340, cy + 40], radius=20, fill=WHITE)
    d.rounded_rectangle([cx - 60, cy - 80, cx - 30, cy + 80], radius=10, fill=ORANGE)
    d.rounded_rectangle([cx + 30, cy - 80, cx + 60, cy + 80], radius=10, fill=ORANGE)
    for i, x in enumerate(range(-330, -40, 26)):
        d.line([(cx + x, cy - 14 + (i % 2) * 20), (cx + x, cy + 14 + (i % 2) * 20)], fill=ORANGE, width=6)
    d.polygon([(cx, cy - 280), (cx + 90, cy - 120), (cx - 90, cy - 120)], fill=ORANGE)
    d.text((cx - 14, cy - 230), "!", font=f(90), fill=NAVY)


def icon_wifi(d, cx, cy):
    d.rounded_rectangle([cx - 230, cy + 80, cx + 230, cy + 190], radius=30, fill=WHITE)
    d.ellipse([cx - 190, cy + 110, cx - 160, cy + 140], fill=GREEN)
    for i, r in enumerate((150, 240, 330)):
        d.arc([cx - r, cy + 80 - r, cx + r, cy + 80 + r], 220, 320, fill=ORANGE, width=22)
    d.ellipse([cx - 24, cy + 56, cx + 24, cy + 104], fill=ORANGE)


def icon_tv(d, cx, cy):
    d.rounded_rectangle([cx - 360, cy - 220, cx + 360, cy + 180], radius=22, fill=DARK)
    d.rounded_rectangle([cx - 336, cy - 196, cx + 336, cy + 156], radius=14, fill=BLUE)
    d.rectangle([cx - 336, cy + 40, cx + 336, cy + 156], fill=GREEN)
    d.rounded_rectangle([cx - 60, cy + 180, cx + 60, cy + 210], radius=8, fill=MUTED)
    d.text((cx - 150, cy - 120), "NO WIRES", font=f(64), fill=WHITE)


def icon_aerial(d, cx, cy):
    d.line([(cx, cy - 260), (cx, cy + 220)], fill=MUTED, width=16)
    for i, y in enumerate((-220, -140, -60, 20)):
        half = 140 + i * 34
        d.line([(cx - half, y), (cx + half, y)], fill=WHITE, width=14)
    d.polygon([(cx - 240, cy + 220), (cx, cy + 60), (cx + 140, cy + 220)], fill=(30, 58, 96))
    for i, r in enumerate((120, 190, 260)):
        d.arc([cx - r, cy - 260 - r, cx + r, cy - 260 + r], 215, 325, fill=ORANGE, width=16)


def icon_block(d, cx, cy):
    d.rounded_rectangle([cx - 280, cy - 120, cx + 280, cy + 290], radius=12, fill=(206, 218, 234))
    for row in range(4):
        for col in range(5):
            x = cx - 250 + col * 102
            y = cy - 80 + row * 88
            d.rounded_rectangle([x, y, x + 66, y + 54], radius=6, fill=BLUE if (row + col) % 3 else ORANGE)
    d.ellipse([cx - 90, cy - 250, cx + 60, cy - 110], fill=WHITE)
    d.line([(cx - 15, cy - 180), (cx + 30, cy - 300)], fill=MUTED, width=12)


def icon_socket(d, cx, cy):
    d.rounded_rectangle([cx - 170, cy - 170, cx + 170, cy + 170], radius=28, fill=WHITE)
    d.rounded_rectangle([cx - 120, cy - 110, cx + 120, cy + 110], radius=16, fill=(214, 224, 238))
    d.ellipse([cx - 26, cy - 80, cx + 26, cy - 28], fill=DARK)
    d.rectangle([cx - 52, cy - 110, cx - 22, cy - 96], fill=DARK)
    d.rectangle([cx + 22, cy - 110, cx + 52, cy - 96], fill=DARK)
    d.line([(cx, cy + 170), (cx, cy + 320)], fill=ORANGE, width=22)


def icon_doorbell(d, cx, cy):
    d.rounded_rectangle([cx - 240, cy - 320, cx + 240, cy + 300], radius=16, fill=(30, 58, 96))
    d.rounded_rectangle([cx - 190, cy - 270, cx + 190, cy + 250], radius=12, fill=(21, 53, 96))
    d.ellipse([cx - 150, cy - 60, cx + 150, cy + 240], fill=(40, 84, 140))
    d.ellipse([cx + 54, cy - 10, cx + 110, cy + 46], fill=ORANGE)
    d.rectangle([cx - 110, cy + 160, cx + 20, cy + 200], radius=6, fill=MUTED)


def icon_generic(d, cx, cy):
    d.ellipse([cx - 200, cy - 200, cx + 200, cy + 200], outline=ORANGE, width=24)
    d.ellipse([cx - 80, cy - 80, cx + 80, cy + 80], fill=WHITE)


ICONS = {
    "camera": icon_camera, "split": icon_split, "phone": icon_phone, "drive": icon_drive, "van": icon_van,
    "dish": icon_dish, "alarm": icon_alarm, "smoke": icon_smoke, "cable": icon_cable, "wifi": icon_wifi,
    "tv": icon_tv, "aerial": icon_aerial, "block": icon_block, "socket": icon_socket, "doorbell": icon_doorbell,
}


def pick_icon(scene: dict, index: int) -> str:
    if scene.get("icon") in ICONS:
        return scene["icon"]
    text = " ".join(str(scene.get(k, "")) for k in ("visual", "text")).lower()
    full = text + " " + str(scene.get("line", "")).lower()
    if index == len(scene.get("_all", [])) - 1 or "van" in text or "adi communications" in full or "call or text" in full:
        return "van"
    rules = [
        (r"split", "split"),
        (r"recorder|hard drive|cloud|padlock", "drive"),
        (r"smartphone|phone|app screen", "phone"),
        (r"multiswitch|\birs\b|block of flats|flats", "block"),
        (r"doorbell|chime|porch", "doorbell"),
        (r"master socket|extension socket|phone socket|nte5|faceplate", "socket"),
        (r"smoke|fire alarm|heat alarm|detector", "smoke"),
        (r"motioncam|ajax|alarm|pir|siren", "alarm"),
        (r"hotbird|astra|multi-lnb|satellite|\blnb\b", "dish"),
        (r"starlink|dish|beam|sky", "dish"),
        (r"wi-?fi|booster|access point|router|mesh", "wifi"),
        (r"aerial|emley|4g filter|freeview|signal meter", "aerial"),
        (r"ethernet|cable|joint|splice|rewire|coax|swa|fluke|tdr", "cable"),
        (r"\btv\b|television|plasterboard|bracket|anchor", "tv"),
    ]
    for pat, name in rules:
        if re.search(pat, text):
            return name
    return "camera" if index == 0 else "generic"


def draw_scene(scene: dict, index: int, total: int, out: Path) -> None:
    img = background()
    d = ImageDraw.Draw(img)
    brand(d)
    icon = ICONS.get(pick_icon(scene, index), icon_generic)
    icon(d, W // 2, 720)
    label = (scene.get("text") or "").strip().upper()
    if label:
        size = 132 if len(label) <= 9 else 104 if len(label) <= 14 else 84
        font = f(size)
        lines = wrap(d, label, font, W - 150)
        y = 1130 if len(lines) == 1 else 1090
        for line in lines:
            centre(d, line, y, font, WHITE)
            y += size + 8
        d.rounded_rectangle([W // 2 - 90, y + 22, W // 2 + 90, y + 36], radius=7, fill=ORANGE)
    footer(d)
    img.save(out)


def render_brief(brief: dict, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    scenes = brief["scenes"]
    paths = []
    for i, sc in enumerate(scenes):
        sc = dict(sc)
        sc["_all"] = scenes
        p = out_dir / f"scene{i + 1:02d}.png"
        draw_scene(sc, i, len(scenes), p)
        paths.append(p)
    return paths


if __name__ == "__main__":
    if len(sys.argv) < 3:
        raise SystemExit("Usage: python tools/adi_frames.py <brief.json> <out-dir>")
    brief = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    for p in render_brief(brief, Path(sys.argv[2])):
        print(p)
