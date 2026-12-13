"""Makes the pictures shown when the site is shared, plus the PNG icons:

    assets/img/og-image.png           page 1 (1200 x 630, the size social sites expect)
    assets/img/og-image-response.png  page 2
    assets/img/icon-32.png            browser tab and Slack
    assets/img/apple-touch-icon.png   iMessage and iPhone home screen (180 x 180)

Title and subtitle come from content/site.json. Run it again only if you
change the title or subtitle:

    python3 scripts/make_og_image.py

Needs Pillow (pip install pillow) and the Georgia and Arial fonts that ship
with macOS.

The bottom 110 pixels of each image are left empty: X lays the page title
over the bottom-left corner of the picture.
"""
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "assets" / "img"
FONTS = Path("/System/Library/Fonts/Supplemental")
W, H = 1200, 630
SAFE_BOTTOM = H - 110
BG, TEXT, MUTED, RULE = "#fbfaf7", "#1c1c1c", "#545454", "#d8d3c8"
ACCENT = "#1d4a7a"                     # "proposed" blue
AMBER, AMBER_EDGE = "#f5d79a", "#8a5300"  # "suggested"

site = json.loads((ROOT / "content" / "site.json").read_text())["site"]


def font(name, size):
    return ImageFont.truetype(str(FONTS / name), size)


def wrap(draw, text, fnt, max_width):
    """Breaks at spaces, and after a hyphen if a word is too long."""
    pieces = []
    for word in text.split(" "):
        parts = word.split("-")
        pieces.append([p + "-" for p in parts[:-1]] + [parts[-1]])
    lines, line = [], ""
    for parts in pieces:
        candidate = (line + " " if line else "") + "".join(parts)
        if draw.textlength(candidate, font=fnt) <= max_width or not line:
            line = candidate
            continue
        # Try to keep part of a hyphenated word on this line.
        head = ""
        for i, p in enumerate(parts[:-1]):
            if draw.textlength(line + " " + head + p, font=fnt) <= max_width:
                head += p
            else:
                break
        if head:
            lines.append(line + " " + head)
            line = "".join(parts)[len(head):]
        else:
            lines.append(line)
            line = "".join(parts)
    if line:
        lines.append(line)
    return lines


def dashed_circle(draw, cx, cy, r, colour, width=4, dash_deg=14):
    for start in range(0, 360, dash_deg * 2):
        draw.arc([cx - r, cy - r, cx + r, cy + r], start, start + dash_deg, fill=colour, width=width)


def base():
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 18, H], fill=ACCENT)
    return img, d


def footer(d, y, text):
    d.line([90, y, W - 90, y], fill=RULE, width=2)
    d.text((90, y + 22), text, font=font("Georgia.ttf", 30), fill=TEXT)


# ---- Page 1: the proposal -------------------------------------------------
img, d = base()
d.text((W - 90, 64), "Ψ", font=font("Georgia.ttf", 120), fill=ACCENT, anchor="mt")
bold = font("Georgia Bold.ttf", 68)
y = 80
for line in wrap(d, site["title"], bold, 880):
    d.text((90, y), line, font=bold, fill=TEXT)
    y += 84
y += 18
d.text((90, y), site["subtitle"], font=font("Georgia Italic.ttf", 38), fill=MUTED)
footer(d, SAFE_BOTTOM - 84, f"By {site['author']}  ·  Sign with your ORCID iD  ·  Suggest a problem")
assert y < SAFE_BOTTOM - 130
img.save(IMG / "og-image.png", optimize=True)

# ---- Page 2: the response -------------------------------------------------
img, d = base()
# A small bubble board on the right: blue = proposed, amber = suggested.
def pack(radii, centre, box, gap=8, steps=600):
    """Packs circles around `centre` without overlaps (same idea as the site's board)."""
    pts = [[centre[0] + math.cos(i * 2.4) * 40 * math.sqrt(i), centre[1] + math.sin(i * 2.4) * 40 * math.sqrt(i)]
           for i in range(len(radii))]
    for step in range(steps):
        pull = 0.02 * (1 - step / steps)
        for p in pts:
            p[0] += (centre[0] - p[0]) * pull
            p[1] += (centre[1] - p[1]) * pull
        for i in range(len(pts)):
            for j in range(i + 1, len(pts)):
                dx, dy = pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]
                dist = math.hypot(dx, dy) or 0.01
                overlap = radii[i] + radii[j] + gap - dist
                if overlap > 0:
                    ux, uy = dx / dist, dy / dist
                    pts[i][0] -= ux * overlap / 2; pts[i][1] -= uy * overlap / 2
                    pts[j][0] += ux * overlap / 2; pts[j][1] += uy * overlap / 2
        for p, r in zip(pts, radii):
            p[0] = min(max(p[0], box[0] + r), box[2] - r)
            p[1] = min(max(p[1], box[1] + r), box[3] - r)
    return [(round(x), round(y)) for x, y in pts]


# A small bubble board on the right: blue = proposed, amber = suggested.
kinds = [("p", 96), ("p", 66), ("s", 58), ("p", 54), ("s", 48), ("p", 44), ("s", 40), ("s", 34), ("p", 30), ("s", 28), ("s", 24)]
spots = pack([r for _, r in kinds], centre=(965, 260), box=(740, 36, W - 44, SAFE_BOTTOM - 44))
bubbles = [(x, y, r, k) for (x, y), (k, r) in zip(spots, kinds)]
for x, yy, r, kind in bubbles:
    if kind == "p":
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=ACCENT)
    else:
        d.ellipse([x - r, yy - r, x + r, yy + r], fill=AMBER)
        dashed_circle(d, x, yy, r - 2, AMBER_EDGE, width=4, dash_deg=max(8, int(360 / (2 * math.pi * r / 14))))
d.text((90, 84), "THE RESPONSE", font=font("Arial Bold.ttf", 28), fill=ACCENT)
bold = font("Georgia Bold.ttf", 58)
y = 132
for line in wrap(d, site["title"], bold, 620):
    d.text((90, y), line, font=bold, fill=TEXT)
    y += 72
y += 16
italic = font("Georgia Italic.ttf", 34)
for line in wrap(d, "Who has signed, and which problems they back", italic, 620):
    d.text((90, y), line, font=italic, fill=MUTED)
    y += 46
assert y < SAFE_BOTTOM - 40, y
for x, yy, r, _ in bubbles:
    assert yy + r < SAFE_BOTTOM - 40 and x + r < W - 40, (x, yy, r)
for i, (x1, y1, r1, _) in enumerate(bubbles):
    for x2, y2, r2, _ in bubbles[i + 1:]:
        assert math.dist((x1, y1), (x2, y2)) >= r1 + r2 + 6, ((x1, y1), (x2, y2))
img.save(IMG / "og-image-response.png", optimize=True)

# ---- Icons ------------------------------------------------------------------
for size, name in [(180, "apple-touch-icon.png"), (32, "icon-32.png")]:
    big = 512
    icon = Image.new("RGB", (big, big), ACCENT)
    di = ImageDraw.Draw(icon)
    di.text((big / 2, big * 0.53), "Ψ", font=font("Georgia.ttf", int(big * 0.72)), fill=BG, anchor="mm")
    icon.resize((size, size), Image.LANCZOS).save(IMG / name, optimize=True)

print("Wrote og-image.png, og-image-response.png, apple-touch-icon.png, icon-32.png")
