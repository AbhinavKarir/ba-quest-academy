#!/usr/bin/env python3
"""Build the share image and the favicon set in public/.

Run from anywhere:  python3 scripts/brand_assets.py
Needs Pillow (build time only). Writes:
  public/og-image.png          1200x630 Open Graph and Twitter card image
  public/favicon.svg           the pixel mark, crisp at any size
  public/favicon-32.png        32x32 for browsers that skip SVG icons
  public/apple-touch-icon.png  180x180, opaque, for iOS home screens

Everything is original and drawn here in the Daylight style: cream ground, near-black
outlines and hard shadows, burnt-orange action, Public Sans, Source Serif 4 and Silkscreen from the
project's own self-hosted font files. No photo and no IIBA marks.
"""
import json
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
FONTS = ROOT / "node_modules" / "@fontsource"

# Daylight tokens, read from src/theme/tokens.css so the two cannot drift.
TOKENS = dict(re.findall(r"--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6});", (ROOT / "src/theme/tokens.css").read_text("utf-8")))
GROUND, PANEL, PANEL_2 = TOKENS["ground"], TOKENS["panel"], TOKENS["panel-2"]
LINE, INK, INK_SOFT = TOKENS["line"], TOKENS["ink"], TOKENS["ink-soft"]
ACTION, HINT, FIX, SHADOW, ON_ACTION = TOKENS["action"], TOKENS["hint"], TOKENS["fix"], TOKENS["shadow"], TOKENS["on-action"]

# The home page's sample story (src/zones/home/Home.tsx), so the card shows what the site shows.
SAMPLE_STORY = re.search(r"SAMPLE_STORY =\s*'([^']+)'", (ROOT / "src/zones/home/Home.tsx").read_text("utf-8")).group(1)
RULES = {r["id"]: r for r in json.loads((ROOT / "content/rules.json").read_text("utf-8"))}


def font(family: str, weight: int, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(FONTS / family / "files" / f"{family}-latin-{weight}-normal.woff"), size)


def wrap(draw: ImageDraw.ImageDraw, text: str, f: ImageFont.FreeTypeFont, width: int) -> list[str]:
    lines, line = [], ""
    for word in text.split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=f) <= width:
            line = trial
        else:
            lines.append(line)
            line = word
    return lines + [line]


def box(draw, x0, y0, x1, y1, fill, outline=LINE, width=3, shadow=0):
    """A square-cornered box with a hard offset shadow, as on the site."""
    if shadow:
        draw.rectangle((x0 + shadow, y0 + shadow, x1 + shadow, y1 + shadow), fill=SHADOW)
    draw.rectangle((x0, y0, x1, y1), fill=fill, outline=outline, width=width)


def og_image() -> Image.Image:
    W, H = 1200, 630
    img = Image.new("RGB", (W, H), GROUND)
    d = ImageDraw.Draw(img)

    # Wordmark: Silkscreen, "Quest" in the action colour (Shell.module.css .mark).
    mark = font("silkscreen", 700, 34)
    x = 72
    for word, colour in (("BA", INK), ("Quest", ACTION), ("Academy", INK)):
        d.text((x, 58), word, font=mark, fill=colour)
        x += d.textlength(word, font=mark) + 22
    d.rectangle((72, 118, 1128, 120), fill=LINE)

    # Headline and lede, as on the home page.
    h1 = font("public-sans", 800, 68)
    y = 162
    for line in ("Write user", "stories that ship."):
        d.text((72, y), line, font=h1, fill=INK)
        y += 78
    lede = font("public-sans", 400, 30)
    y += 20
    for line in wrap(d, "A free practice game for aspiring business analysts.", lede, 520):
        d.text((72, y), line, font=lede, fill=INK_SOFT)
        y += 42

    # Seven level tiles: two done, the third next up, the rest locked (LevelTile).
    num = font("silkscreen", 400, 26)
    for i in range(7):
        x0, y0, s = 72 + i * 70, 500, 56
        state = "done" if i < 2 else "active" if i == 2 else "locked"
        fill = ACTION if state == "done" else PANEL
        outline = ACTION if state != "locked" else LINE
        box(d, x0, y0, x0 + s, y0 + s, fill, outline=outline, width=3)
        colour = ON_ACTION if state == "done" else ACTION if state == "active" else INK_SOFT
        n = str(i + 1)
        tw = d.textlength(n, font=num)
        d.text((x0 + (s - tw) / 2 + 1, y0 + 9), n, font=num, fill=colour)

    # The live Story Lab sample: a panel with the story and one coach card, as tall as its content.
    px0, py0, px1 = 676, 162, 1120
    serif = font("source-serif-4", 400, 24)
    lines = wrap(d, SAMPLE_STORY, serif, px1 - px0 - 80)
    rule = RULES["so-that"]
    body = font("public-sans", 400, 20)
    message = wrap(d, rule["message"], body, px1 - px0 - 80)[:2]
    sy0 = py0 + 82
    sy1 = sy0 + 24 + 34 * len(lines)
    cy0 = sy1 + 18
    cy1 = cy0 + 92 + 28 * len(message)
    py1 = cy1 + 22
    box(d, px0, py0, px1, py1, PANEL, width=3, shadow=12)
    head = font("public-sans", 700, 22)
    d.text((px0 + 22, py0 + 18), "Story Lab", font=head, fill=HINT)
    right = "The coach is reading"
    d.text((px1 - 22 - d.textlength(right, font=head), py0 + 18), right, font=head, fill=HINT)
    d.rectangle((px0, py0 + 58, px1, py0 + 60), fill=LINE)

    box(d, px0 + 22, sy0, px1 - 22, sy1, GROUND, width=3)
    for i, line in enumerate(lines):
        d.text((px0 + 40, sy0 + 12 + 34 * i), line, font=serif, fill=INK)

    box(d, px0 + 22, cy0, px1 - 22, cy1, PANEL_2, outline=FIX, width=3)
    tag = font("public-sans", 700, 20)
    d.text((px0 + 40, cy0 + 14), "Fix this before saving", font=tag, fill=FIX)
    crit = font("public-sans", 700, 24)
    d.text((px0 + 40, cy0 + 44), rule["criterion"], font=crit, fill=INK)
    for i, line in enumerate(message):
        d.text((px0 + 40, cy0 + 80 + 28 * i), line, font=body, fill=INK_SOFT)
    return img


# The favicon mark on a 16-pixel grid: an action-orange tile with a dark outline, a 1-pixel hard
# shadow and a white pixel "Q" (for Quest, the orange word in the wordmark), centred in the tile.
GLYPH = [
    ".#####.",
    "#.....#",
    "#.....#",
    "#.....#",
    "#...#.#",
    "#....#.",
    ".####.#",
]
GRID = 16


def mark_pixels() -> list[tuple[int, int, str]]:
    px = {}
    for y in range(1, 16):
        for x in range(1, 16):
            px[(x, y)] = SHADOW
    for y in range(15):
        for x in range(15):
            px[(x, y)] = LINE if x in (0, 14) or y in (0, 14) else ACTION
    for gy, row in enumerate(GLYPH):
        for gx, c in enumerate(row):
            if c == "#":
                px[(4 + gx, 4 + gy)] = ON_ACTION
    return [(x, y, c) for (x, y), c in sorted(px.items(), key=lambda k: (k[0][1], k[0][0]))]


def favicon_svg() -> str:
    # One rect per run of same-colour pixels in a row keeps the file small.
    runs: list[tuple[int, int, int, str]] = []
    for x, y, c in mark_pixels():
        last = runs[-1] if runs else None
        if last and last[1] == y and last[3] == c and last[0] + last[2] == x:
            runs[-1] = (last[0], y, last[2] + 1, c)
        else:
            runs.append((x, y, 1, c))
    rects = "".join(f'<rect x="{x}" y="{y}" width="{w}" height="1" fill="{c}"/>' for x, y, w, c in runs)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {GRID} {GRID}" shape-rendering="crispEdges">'
        f"<title>BA Quest Academy</title>{rects}</svg>\n"
    )


def mark_png(size: int, pad: int = 0, background: str | None = None) -> Image.Image:
    """The mark scaled by whole pixels (nearest neighbour), centred on `background` with `pad` around it."""
    small = Image.new("RGBA", (GRID, GRID), (0, 0, 0, 0))
    for x, y, c in mark_pixels():
        small.putpixel((x, y), Image.new("RGB", (1, 1), c).getpixel((0, 0)) + (255,))
    inner = size - 2 * pad
    scale = inner // GRID
    big = small.resize((GRID * scale, GRID * scale), Image.NEAREST)
    out = Image.new("RGBA", (size, size), background or (0, 0, 0, 0))
    offset = (size - GRID * scale) // 2
    out.alpha_composite(big, (offset, offset))
    return out if background is None else out.convert("RGB")


def main() -> None:
    og_image().save(PUBLIC / "og-image.png", optimize=True)
    (PUBLIC / "favicon.svg").write_text(favicon_svg(), encoding="utf-8")
    mark_png(32).save(PUBLIC / "favicon-32.png", optimize=True)
    # iOS draws a home-screen icon on black when it is transparent, so this one is opaque.
    mark_png(180, pad=18, background=GROUND).save(PUBLIC / "apple-touch-icon.png", optimize=True)
    for name in ("og-image.png", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"):
        print(f"wrote public/{name} ({(PUBLIC / name).stat().st_size} bytes)")


if __name__ == "__main__":
    main()
