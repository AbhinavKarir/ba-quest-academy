#!/usr/bin/env python3
"""Build public/ba-quest-cheat-sheet.pdf, a one-page cheat sheet, from the content JSON.

Run from anywhere:  python3 scripts/cheatsheet.py
Needs reportlab (build time only). Exits 1 if the content does not fit on one page.

Fonts: reportlab's built-in Helvetica (stands in for Public Sans) and Times (stands in for
Source Serif). Nothing is embedded, so the file stays small and needs no font conversion.
"""
import hashlib
import json
import re
import sys
from pathlib import Path
from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import Frame, KeepTogether, Paragraph, Spacer

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "ba-quest-cheat-sheet.pdf"
# Everything the sheet is built from. Their SHA-256 goes into the PDF Subject, and
# src/content/cheatsheet.test.ts recomputes it (same files, same order) to catch a stale PDF.
# The disclaimer lives in src/layout/footerText.ts, not Footer.tsx, so other footer edits leave the PDF alone.
INPUTS = ["content/templates.json", "content/glossary.json", "src/layout/footerText.ts", "scripts/cheatsheet.py"]

# Daylight tokens (src/theme/tokens.css)
GROUND = HexColor("#F7F2E8")
PANEL = HexColor("#FFFFFF")
LINE = HexColor("#1F1F27")
INK = HexColor("#17171E")
INK_SOFT = HexColor("#45454F")
ACTION = HexColor("#C2410C")

BASE = 8.8  # pt; the brief's floor is 8.5
# The disclaimer is the site footer's text, read from src/layout/footerText.ts so the two cannot drift.
FOOTER_SRC = (ROOT / "src" / "layout" / "footerText.ts").read_text(encoding="utf-8")
DISCLAIMER = re.search(r"'(BA Quest Academy is an independent[^']*)'", FOOTER_SRC).group(1)

HIGHLIGHTS = [
    "User story", "Acceptance criteria", "Epic", "Vertical slice",
    "Spike", "MoSCoW", "Definition of done", "Backlog",
]
INVEST = ["Independent", "Negotiable", "Valuable", "Estimable", "Small", "Testable"]


def input_hash():
    """SHA-256 of INPUTS in order, read as UTF-8 with LF line endings (a CRLF checkout hashes the same)."""
    h = hashlib.sha256()
    for name in INPUTS:
        h.update((ROOT / name).read_text(encoding="utf-8").replace("\r\n", "\n").encode("utf-8"))
    return h.hexdigest()


def load(name):
    return json.loads((ROOT / "content" / name).read_text(encoding="utf-8"))


def first_sentence(text):
    m = re.match(r"(.+?[.!?])(\s|$)", text)
    return m.group(1) if m else text


def pattern(template):
    """The pattern line: the first line of a template body."""
    return template["body"].split("\n")[0]


def first_hint(template):
    """The note's first sentence, used as the hint under a pattern."""
    return first_sentence(template["note"])


def example(template):
    """The first line after "Example" in a template body."""
    after = template["body"].split("Example\n", 1)[1]
    return after.split("\n")[0]


def p(text, style):
    return Paragraph(escape(text), style)


def build_styles():
    body = ParagraphStyle("body", fontName="Helvetica", fontSize=BASE, leading=BASE * 1.32, textColor=INK)
    return {
        "body": body,
        "soft": ParagraphStyle("soft", parent=body, textColor=INK_SOFT),
        "h": ParagraphStyle("h", parent=body, fontName="Helvetica-Bold", fontSize=11.5, leading=14,
                            textColor=ACTION, spaceBefore=7, spaceAfter=3),
        "pattern": ParagraphStyle("pattern", parent=body, fontName="Times-Roman", fontSize=BASE + 0.7,
                               leading=(BASE + 0.7) * 1.3),
        "bullet": ParagraphStyle("bullet", parent=body, leftIndent=9, bulletIndent=0, spaceAfter=1.2),
        "term": ParagraphStyle("term", parent=body, spaceAfter=2.5),
    }


def main():
    templates = {t["id"]: t for t in load("templates.json")["templates"]}
    terms = {t["term"]: t for t in load("glossary.json")["terms"]}
    st = build_styles()

    # ---- left column
    left = [p("BA Quest cheat sheet", ParagraphStyle(
        "title", parent=st["body"], fontName="Helvetica-Bold", fontSize=16, leading=19))]
    left.append(p("User stories and acceptance criteria on one page.", st["soft"]))

    left.append(p("Story pattern", st["h"]))
    left.append(p(pattern(templates["story"]), st["pattern"]))
    left.append(Spacer(1, 2))
    left.append(p("Example: " + example(templates["story"]), st["pattern"]))
    left.append(Spacer(1, 2))
    left.append(p(first_hint(templates["story"]), st["soft"]))

    left.append(p("Acceptance criteria (Given/When/Then)", st["h"]))
    left.append(p(pattern(templates["given-when-then"]), st["pattern"]))
    left.append(Spacer(1, 2))
    left.append(p("Example: " + example(templates["given-when-then"]), st["pattern"]))
    left.append(Spacer(1, 2))
    left.append(p(first_hint(templates["given-when-then"]), st["soft"]))

    left.append(p("INVEST: six questions for a good story", st["h"]))
    for name in INVEST:
        d = terms[name]["definition"]
        line = re.sub(r"^An INVEST property:\s*", "", d)
        line = first_sentence(line)
        line = line[0].upper() + line[1:]
        left.append(Paragraph(f"<b>{escape(name[0])}</b>{escape(name[1:])}: {escape(line)}", st["bullet"], bulletText="\u2022"))

    # ---- right column
    right = [p("Splitting checklist", ParagraphStyle("h0", parent=st["h"], spaceBefore=0))]
    body = templates["split-checklist"]["body"].split("\n")
    for line in body:
        line = line.rstrip()
        if not line:
            continue
        if line.startswith("- "):
            right.append(Paragraph(escape(line[2:]), st["bullet"], bulletText="\u2022"))
        else:
            right.append(Paragraph(f"<b>{escape(line)}</b>", ParagraphStyle(
                "sub", parent=st["body"], spaceBefore=3.5, spaceAfter=1.5)))

    right.append(p("Glossary highlights", st["h"]))
    for name in HIGHLIGHTS:
        d = first_sentence(terms[name]["definition"])
        right.append(Paragraph(f"<b>{escape(name)}.</b> {escape(d)}", st["term"]))

    # ---- page: A4 wide, content kept inside 210 x 279 mm so Letter paper also holds it
    W, H = A4
    SAFE_H = 279 * mm
    top = H  # content hangs from the top edge of the sheet
    M = 13 * mm
    c = canvas.Canvas(str(OUT), pagesize=A4)
    c.setTitle("BA Quest Academy cheat sheet")
    c.setAuthor("Abhinav Karir")
    c.setSubject("content-sha256:" + input_hash())
    c.setFillColor(GROUND)
    c.rect(0, 0, W, H, stroke=0, fill=1)

    gap = 7 * mm
    col_w = (W - 2 * M - gap) / 2
    y1 = top - M
    ch = 216 * mm
    y0 = y1 - ch
    pad = 4 * mm
    overflow = []
    for x, flow in ((M, left), (M + col_w + gap, right)):
        c.setFillColor(PANEL)
        c.setStrokeColor(LINE)
        c.setLineWidth(1.4)
        c.rect(x, y0, col_w, ch, stroke=1, fill=1)
        f = Frame(x, y0, col_w, ch, leftPadding=pad, rightPadding=pad, topPadding=pad,
                  bottomPadding=pad, showBoundary=0)
        rest = list(flow)
        f.addFromList(rest, c)
        if rest:
            overflow.append(len(rest))

    # footer
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawString(M, y0 - 7 * mm, "BA Quest Academy \u00b7 Built by Abhinav Karir")
    fs = ParagraphStyle("fs", parent=st["soft"], fontSize=8.5, leading=11)
    foot_h = 17 * mm
    foot_y = y0 - 9 * mm - foot_h
    if foot_y < top - SAFE_H:
        print("cheatsheet: footer falls below the Letter-safe area", file=sys.stderr)
        sys.exit(1)
    ff = Frame(M, foot_y, W - 2 * M, foot_h, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    rest = [p(DISCLAIMER, fs)]
    ff.addFromList(rest, c)
    if rest:
        overflow.append(len(rest))

    if overflow:
        print(f"cheatsheet: content does not fit on one page ({overflow} flowables left over)", file=sys.stderr)
        sys.exit(1)
    c.showPage()
    c.save()
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
