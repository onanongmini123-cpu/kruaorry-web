"""Builds the fonts used to draw Thai text in link-preview images (opengraph-image).

The image renderer (next/og) draws each glyph without the font's mark-positioning
rules, so Thai tone marks over upper vowels or tall consonants collide. Anuphan already
has the shifted glyphs it uses for those cases (.narrow, .small, .less, .short and the
nikhahit + tone ligatures). This script gives them private-use code points so
src/lib/thaiOgShaping.ts can pick them, the same way the font's own rules would.

Input:  src/fonts/anuphan-{thai,latin}-variable.woff2 (unchanged)
Output: src/fonts/og/anuphan-og-{thai,latin}-700.ttf (bold instance; Thai file has the extra code points)
Needs:  python3 -m pip install fonttools brotli
Run:    python3 scripts/og-font/build_og_font.py
"""
import json
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphComponent
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src" / "fonts"
OUT = SRC / "og"
MAP = json.loads((ROOT / "src" / "lib" / "thaiOgGlyphs.json").read_text(encoding="utf-8"))
FAMILY = "Anuphan OG"


def bold(name: str) -> TTFont:
    font = instancer.instantiateVariableFont(TTFont(SRC / name), {"wght": 700})
    font.flavor = None
    return font


def rename(font: TTFont) -> None:
    for record in font["name"].names:
        if record.nameID in (1, 16):
            record.string = FAMILY
        elif record.nameID in (4,):
            record.string = f"{FAMILY} Bold"
        elif record.nameID == 6:
            record.string = "AnuphanOG-Bold"


def narrow_shift(font: TTFont) -> int:
    """How far the .narrow marks sit left of the plain ones (mark anchors in the GPOS table)."""
    gpos = font["GPOS"].table
    for lookup in gpos.LookupList.Lookup:
        if lookup.LookupType != 4:
            continue
        table = lookup.SubTable[0]
        anchors = {g: r.MarkAnchor.XCoordinate for g, r in zip(table.MarkCoverage.glyphs, table.MarkArray.MarkRecord)}
        if "uni0E48" in anchors and "uni0E48.narrow" in anchors:
            return anchors["uni0E48.narrow"] - anchors["uni0E48"]
    raise SystemExit("narrow anchors not found")


def build_thai() -> None:
    font = bold("anuphan-thai-variable.woff2")
    glyf, hmtx = font["glyf"], font["hmtx"]
    order = list(font.getGlyphOrder())
    shift = narrow_shift(font)
    new_names = []
    for name, spec in MAP["composites"].items():
        if name.startswith("_"):
            continue
        component = GlyphComponent()
        component.glyphName = spec["base"]
        component.x, component.y = shift, 0
        component.flags = 0x4  # ROUND_XY_TO_GRID
        glyph = Glyph()
        glyph.numberOfContours = -1
        glyph.components = [component]
        glyf[name] = glyph
        new_names.append(name)
    # Zero-width space: shapeThaiForOg puts one between Thai words so long titles can wrap.
    empty = Glyph()
    empty.numberOfContours = 0
    glyf["uni200B"] = empty
    new_names.append("uni200B")
    font.setGlyphOrder(order + new_names)
    glyf.glyphOrder = font.getGlyphOrder()
    for name in new_names:
        glyph = glyf[name]
        if name == "uni200B":
            hmtx[name] = (0, 0)
            continue
        glyph.recalcBounds(glyf)
        hmtx[name] = (0, glyph.xMin)
    font["maxp"].numGlyphs = len(font.getGlyphOrder())
    codes = {int(code, 16): name for name, code in MAP["glyphs"].items()}
    codes.update({int(spec["code"], 16): name for name, spec in MAP["composites"].items() if not name.startswith("_")})
    codes[0x200B] = "uni200B"
    known = set(font.getGlyphOrder())
    missing = [name for name in codes.values() if name not in known]
    if missing:
        raise SystemExit(f"glyphs not in font: {missing}")
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap.update(codes)
    rename(font)
    font.save(OUT / "anuphan-og-thai-700.ttf")
    print("thai: narrow shift", shift, "· code points", len(codes))


def build_latin() -> None:
    font = bold("anuphan-latin-variable.woff2")
    rename(font)
    font.save(OUT / "anuphan-og-latin-700.ttf")
    print("latin: ok")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    build_thai()
    build_latin()
