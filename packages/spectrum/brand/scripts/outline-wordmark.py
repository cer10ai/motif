#!/usr/bin/env python3
"""Outline the "cer10.ai" wordmark in Space Grotesk Medium (wght 500) into the brand SVGs.

Every logo / marketing SVG draws the wordmark as eight consecutive <path> glyphs
(c e r 1 0 . a i) positioned with `translate(x y) scale(s -s)`. This script
rewrites that first eight-glyph run in place. Tagline text (later glyph runs,
intentionally Inter) and the original hero (marketing/cer10ai-hero.svg,
patterns/spectrum-wave.svg) are never touched.

Layout rules, derived from the existing run so the script is idempotent:
  * font size  = existing scale * 2048 (outlines are emitted on a 2048 em grid)
  * baseline   = existing translate y
  * left x     = existing first-glyph translate x (lockups with a mark on the left)
  * centred    = logos/stacked-* and logos/wordmark-* centre the ink box on the
                 viewBox midline
  * tracking   = brand.config.json wordmark.letterSpacing per 100 units of font
                 size (-3 -> -0.03 em), plus GPOS kerning from the font
  * fills      = kept per glyph position

Usage (from anywhere):
    python brand/scripts/outline-wordmark.py            # rewrite the SVGs
    python brand/scripts/outline-wordmark.py --check    # exit 1 if any SVG is stale

Requirements (install in a throwaway venv, they are not repo dependencies):
    pip install fonttools brotli uharfbuzz
Font: ../node_modules/@fontsource-variable/space-grotesk (SIL OFL 1.1, outlining
is permitted). Run `pnpm install` in packages/spectrum first.
"""

from __future__ import annotations

import argparse
import io
import json
import re
import sys
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

BRAND = Path(__file__).resolve().parent.parent
FONT = (
    BRAND.parent
    / "node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2"
)
TEXT = "cer10.ai"
EM = 2048
HERO_FILES = {"marketing/cer10ai-hero.svg", "patterns/spectrum-wave.svg"}
CENTERED_PREFIXES = ("logos/stacked-", "logos/wordmark-")

GLYPH = (
    r'<path fill="(?P<fill{i}>#[0-9A-Fa-f]{{6}})" d="[^"]*" '
    r'transform="translate\((?P<x{i}>[\d.]+) (?P<y{i}>[\d.]+)\) '
    r'scale\((?P<s{i}>[\d.]+) -[\d.]+\)"/>'
)
RUN = re.compile("".join(GLYPH.format(i=i) for i in range(len(TEXT))))
VIEWBOX = re.compile(r'viewBox="0 0 ([\d.]+) ([\d.]+)"')


class Wordmark:
    """Shaped, outlined wordmark in 2048-em units."""

    def __init__(self, weight: int, tracking_em: float) -> None:
        font = TTFont(str(FONT))
        font = instancer.instantiateVariableFont(font, {"wght": weight})
        font.flavor = None  # HarfBuzz needs plain sfnt data, not WOFF2
        buf = io.BytesIO()
        font.save(buf)
        data = buf.getvalue()
        font = TTFont(io.BytesIO(data))
        k = EM / font["head"].unitsPerEm
        glyph_set = font.getGlyphSet()

        shaper = hb.Font(hb.Face(data))
        hb_buf = hb.Buffer()
        hb_buf.add_str(TEXT)
        hb_buf.guess_segment_properties()
        hb.shape(shaper, hb_buf, {"kern": True, "liga": False})
        if len(hb_buf.glyph_infos) != len(TEXT):
            raise SystemExit("unexpected glyph count after shaping")

        self.paths: list[str] = []
        self.bounds: list[tuple[float, float, float, float]] = []
        self.offsets: list[float] = []
        pen_x = 0.0
        for info, pos in zip(hb_buf.glyph_infos, hb_buf.glyph_positions):
            name = font.getGlyphName(info.codepoint)
            self.offsets.append(pen_x + pos.x_offset * k)
            matrix = (k, 0, 0, k, 0, 0)
            svg = SVGPathPen(glyph_set, ntos=lambda v: str(round(v)))
            glyph_set[name].draw(TransformPen(svg, matrix))
            self.paths.append(svg.getCommands())
            bounds = BoundsPen(glyph_set)
            glyph_set[name].draw(TransformPen(bounds, matrix))
            self.bounds.append(bounds.bounds)
            pen_x += pos.x_advance * k + tracking_em * EM

    def ink_x(self) -> tuple[float, float]:
        left = min(o + b[0] for o, b in zip(self.offsets, self.bounds))
        right = max(o + b[2] for o, b in zip(self.offsets, self.bounds))
        return left, right


def rewrite(text: str, rel: str, wm: Wordmark) -> str:
    m = RUN.search(text)
    scale_str = m["s0"]
    scale = float(scale_str)
    y_str = m["y0"]
    vb_w = float(VIEWBOX.search(text)[1])
    left, right = wm.ink_x()
    if rel.startswith(CENTERED_PREFIXES):
        x0 = vb_w / 2 - (left + right) / 2 * scale
    else:
        x0 = float(m["x0"])
    ink_l, ink_r = x0 + left * scale, x0 + right * scale
    if ink_l < 0 or ink_r > vb_w:
        raise SystemExit(f"{rel}: wordmark ink {ink_l:.1f}..{ink_r:.1f} clips viewBox width {vb_w}")

    glyphs = "".join(
        f'<path fill="{m[f"fill{i}"]}" d="{d}" '
        f'transform="translate({x0 + off * scale:.5f} {y_str}) '
        f'scale({scale_str} -{scale_str})"/>'
        for i, (d, off) in enumerate(zip(wm.paths, wm.offsets))
    )
    return text[: m.start()] + glyphs + text[m.end() :]


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="report stale SVGs without writing")
    args = ap.parse_args()

    config = json.loads((BRAND / "brand.config.json").read_text(encoding="utf-8"))["wordmark"]
    wm = Wordmark(config["fontWeight"], config["letterSpacing"] / 100)

    stale = []
    for path in sorted(BRAND.rglob("*.svg")):
        rel = path.relative_to(BRAND).as_posix()
        old = path.read_text(encoding="utf-8")
        if rel in HERO_FILES or not RUN.search(old):
            continue
        new = rewrite(old, rel, wm)
        if old != new:
            stale.append(rel)
            if not args.check:
                path.write_text(new, encoding="utf-8")
    verb = "stale" if args.check else "updated"
    print(f"{len(stale)} SVG(s) {verb}" + "".join(f"\n  {r}" for r in stale))
    return 1 if args.check and stale else 0


if __name__ == "__main__":
    sys.exit(main())
