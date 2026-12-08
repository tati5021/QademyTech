"""Build Qademy brand assets: woff2 web fonts (Latin subset) and SVG logos with outlined wordmark.

Usage: python build_assets.py <fonts-download-dir> <brand-package-dir>
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

src = Path(sys.argv[1])
out = Path(sys.argv[2])
(out / "fonts").mkdir(parents=True, exist_ok=True)
(out / "logos").mkdir(parents=True, exist_ok=True)

# ---------- 1. Web fonts: variable woff2, Latin + Latin-ext + rupee/euro/arrows ----------
UNICODES = (
    "U+0000-024F,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,"
    "U+1E00-1EFF,U+2000-206F,U+20AC,U+20B9,U+2122,U+2190-2199,U+2212,U+2215,U+FEFF,U+FFFD"
)
for name, outname in [("PlusJakartaSans.ttf", "PlusJakartaSans-Variable.woff2"), ("Inter.ttf", "Inter-Variable.woff2")]:
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.name_IDs = ["*"]
    opts.notdef_outline = True
    font = TTFont(src / name)
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=subset.parse_unicodes(UNICODES))
    sub.subset(font)
    font.flavor = "woff2"
    font.save(out / "fonts" / outname)
    print("font", outname, (out / "fonts" / outname).stat().st_size, "bytes")

# ---------- 2. Logos ----------
TEAL = "#0D6B63"      # teal-600, primary
AMBER = "#F5B331"     # amber-400, accent
INK = "#16191D"       # gray-900
WHITE = "#FFFFFF"

jak = instancer.instantiateVariableFont(TTFont(src / "PlusJakartaSans.ttf"), {"wght": 800})
gs = jak.getGlyphSet()
cmap = jak.getBestCmap()
upm = jak["head"].unitsPerEm


def wordmark_path(text: str, size: float, x0: float, baseline: float, tracking_em: float = -0.02):
    """Outline `text` at `size` units, origin x0/baseline (SVG y-down). Returns (path d, end x)."""
    scale = size / upm
    pen = SVGPathPen(gs)
    x = x0
    for ch in text:
        g = cmap[ord(ch)]
        # font y-up -> svg y-down
        tp = TransformPen(pen, (scale, 0, 0, -scale, x, baseline))
        gs[g].draw(tp)
        x += gs[g].width * scale + tracking_em * size
    return pen.getCommands(), x - tracking_em * size


def mark(x: float = 0, y: float = 0) -> str:
    """64x64 tile: teal rounded square, white Q ring, amber rising tail."""
    return (
        f'<g transform="translate({x} {y})">'
        f'<rect width="64" height="64" rx="15" fill="{TEAL}"/>'
        f'<circle cx="29.5" cy="29.5" r="14" fill="none" stroke="{WHITE}" stroke-width="7.5"/>'
        f'<path d="M33 33 L47.5 47.5" stroke="{AMBER}" stroke-width="7.5" stroke-linecap="round"/>'
        "</g>"
    )


def svg(w, h, body, title):
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:.0f} {h:.0f}" width="{w:.0f}" height="{h:.0f}" '
        f'role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n'
    )


# mark alone (also the favicon)
(out / "logos" / "qademy-mark.svg").write_text(svg(64, 64, mark(), "Qademy"), encoding="utf-8")

# horizontal lockup: mark + wordmark
d, end = wordmark_path("qademy", 50, 78, 45)
W = end + 2
for fname, ink in [("qademy-logo.svg", INK), ("qademy-logo-reversed.svg", WHITE)]:
    body = mark() + f'<path d="{d}" fill="{ink}"/>'
    (out / "logos" / fname).write_text(svg(W, 64, body, "Qademy"), encoding="utf-8")

# wordmark alone
d2, end2 = wordmark_path("qademy", 50, 0, 45)
(out / "logos" / "qademy-wordmark.svg").write_text(
    svg(end2 + 2, 64, f'<path d="{d2}" fill="{INK}"/>', "Qademy"), encoding="utf-8"
)
print("logos written; lockup width", round(W))
