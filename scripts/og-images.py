"""Share preview images (1200 by 630) for public pages: public/og/<name>.png.

Static on purpose: link previewers fetch an image URL and do not run code, and
the page's own title, author and rating go in the preview text (worker/og.ts).
Run once after changing a design or adding a badge:  python scripts/og-images.py
Uses the app's light look: white, warm yellow (#f2b33d) and ink (#111111).
"""
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "og")
FONTS = os.path.join(ROOT, "node_modules", "@fontsource", "inter", "files")
W, H = 1200, 630
WHITE, HONEY, INK, SOFT, BAND = (255, 255, 255), (242, 179, 61), (17, 17, 17), (95, 95, 95), (255, 248, 236)


def font(weight: int, size: int) -> ImageFont.FreeTypeFont:
    for path in (os.path.join(FONTS, f"inter-latin-{weight}-normal.woff2"), "C:/Windows/Fonts/segoeuib.ttf" if weight >= 600 else "C:/Windows/Fonts/segoeui.ttf"):
        try:
            return ImageFont.truetype(path, size)
        except OSError:
            continue
    raise SystemExit("No font found")


def card(name: str, eyebrow: str, title: str, line: str, mark: str) -> None:
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, W, 14], fill=HONEY)
    # The mark on the right: a warm yellow disc with the badge or page symbol.
    d.ellipse([800, 165, 1100, 465], fill=BAND, outline=HONEY, width=10)
    d.text((950, 315), mark, font=font(600, 120), fill=INK, anchor="mm")
    d.text((80, 120), eyebrow.upper(), font=font(600, 30), fill=SOFT)
    y = 175
    for part in title.split("\n"):
        d.text((80, y), part, font=font(600, 72), fill=INK)
        y += 88
    d.text((80, y + 20), line, font=font(400, 34), fill=SOFT)
    d.rounded_rectangle([80, 520, 420, 580], radius=30, fill=HONEY)
    d.text((250, 550), "Takudzidza by Taku", font=font(600, 28), fill=INK, anchor="mm")
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, f"{name}.png"), optimize=True)
    print("wrote", name)


card("notebook", "Notes on Takudzidza", "Study notes,\nchecked and rated", "Read a preview, then study with Taku", "Aa")
card("profile", "Takudzidza seller", "Notes from\na real learner", "Free and paid notebooks, rated by readers", "T")

# Badges (convex/market/badgeRules.ts). Keep the names in step with that file.
BADGES = {
    "top_seller": ("Top seller", "1"),
    "highly_rated": ("Highly rated", "5"),
    "open_contributor": ("Open contributor", "+"),
    "rising_star": ("Rising star", "R"),
    "top_contributor": ("Top contributor", "T"),
}
for slug, (label, mark) in BADGES.items():
    card(f"badge-{slug.replace('_', '-')}", "Badge earned on Takudzidza", label, "Few people earn this. It is hard to get.", mark)
