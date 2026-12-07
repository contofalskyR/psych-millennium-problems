"""Makes src/assets/img/og-image.png: the picture shown when the site is shared
(1200 x 630, the size social sites expect). Title and subtitle come from
content/site.json. Run it again only if you change the title:

    python3 scripts/make_og_image.py

Needs Pillow (pip install pillow) and the Georgia font that ships with macOS.
"""
import json
import textwrap
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = Path("/System/Library/Fonts/Supplemental")
W, H = 1200, 630
BG, TEXT, MUTED, ACCENT = "#fbfaf7", "#1c1c1c", "#545454", "#1d4a7a"

site = json.loads((ROOT / "content" / "site.json").read_text())["site"]

img = Image.new("RGB", (W, H), BG)
d = ImageDraw.Draw(img)
bold = ImageFont.truetype(str(FONTS / "Georgia Bold.ttf"), 68)
italic = ImageFont.truetype(str(FONTS / "Georgia Italic.ttf"), 38)
regular = ImageFont.truetype(str(FONTS / "Georgia.ttf"), 30)
psi = ImageFont.truetype(str(FONTS / "Georgia.ttf"), 120)

d.rectangle([0, 0, 18, H], fill=ACCENT)
d.text((W - 90, 70), "Ψ", font=psi, fill=ACCENT, anchor="mt")

y = 90
for line in textwrap.wrap(site["title"], width=24):
    d.text((90, y), line, font=bold, fill=TEXT)
    y += 84
y += 20
for line in textwrap.wrap(site["subtitle"], width=48):
    d.text((90, y), line, font=italic, fill=MUTED)
    y += 50

d.line([90, H - 120, W - 90, H - 120], fill="#d8d3c8", width=2)
d.text((90, H - 95), f"By {site['author']}  ·  Sign with your ORCID iD  ·  Nominate a problem",
       font=regular, fill=TEXT)

out = ROOT / "src" / "assets" / "img" / "og-image.png"
img.save(out, optimize=True)
print(f"Wrote {out}")
