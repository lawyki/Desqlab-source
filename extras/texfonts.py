#!/usr/bin/env python3
"""Makes public/fonts/tex-main.woff2 and tex-italic.woff2 (Desq TeX) from the TeX fonts of MathJax.

    pip install fonttools brotli
    python3 extras/texfonts.py MathJax_Main-Regular.otf public/fonts/tex-main.woff2 Regular
    python3 extras/texfonts.py MathJax_Math-Italic.otf public/fonts/tex-italic.woff2 Italic

The originals have PostScript (CFF) outlines. Windows thickens those at the size of running text, so a formula looked
bold beside its sentence. Here the same shapes are TrueType outlines, with the same instruction as in Inter (smooth at
every size, never moved to whole pixels), so formula and text are drawn alike.
"""
import sys

from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont, newTable
from fontTools.ttLib.tables import ttProgram


def convert(src, dst, style):
    font = TTFont(src)
    order = font.getGlyphOrder()
    shapes = font.getGlyphSet()
    glyphs = {}
    for name in order:
        pen = TTGlyphPen(shapes)
        shapes[name].draw(Cu2QuPen(pen, 0.3, reverse_direction=True))  # within 0.3 of 1000 units
        glyphs[name] = pen.glyph()
    font['loca'] = newTable('loca')
    glyf = font['glyf'] = newTable('glyf')
    glyf.glyphOrder = order
    glyf.glyphs = glyphs
    del font['CFF ']
    for name in order:
        glyphs[name].recalcBounds(glyf)
        font['hmtx'][name] = (font['hmtx'][name][0], getattr(glyphs[name], 'xMin', 0) or 0)

    maxp = font['maxp']
    maxp.tableVersion = 0x00010000
    maxp.maxZones = 1
    maxp.maxStackElements = 512
    for k in ('maxTwilightPoints', 'maxStorage', 'maxFunctionDefs', 'maxInstructionDefs', 'maxSizeOfInstructions', 'maxComponentElements'):
        setattr(maxp, k, 0)
    post = font['post']
    post.formatType = 2.0
    post.extraNames = []
    post.mapping = {}
    post.glyphOrder = order

    gasp = font['gasp'] = newTable('gasp')
    gasp.version = 1
    gasp.gaspRange = {0xFFFF: 0x000F}
    prep = font['prep'] = newTable('prep')
    prep.program = ttProgram.Program()
    prep.program.fromAssembly(['PUSHW[]', '511', 'SCANCTRL[]', 'PUSHB[]', '4', 'SCANTYPE[]'])

    # the licence asks a changed font to have a name of its own
    names = {1: 'Desq TeX', 2: style, 3: f'Desq TeX {style}', 4: f'Desq TeX {style}', 6: f'DesqTeX-{style}'}
    for rec in font['name'].names:
        if rec.nameID in names:
            rec.string = names[rec.nameID]
    font.sfntVersion = '\0\1\0\0'
    font.flavor = 'woff2'
    font.save(dst)


if __name__ == '__main__':
    convert(*sys.argv[1:4])
