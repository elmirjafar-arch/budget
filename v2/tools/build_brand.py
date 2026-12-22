#!/usr/bin/env python3
"""Budce brand: every logo, icon and favicon is generated here from ONE geometry.

    python3 tools/build_brand.py        (from v2/; needs rsvg-convert and `pip install fonttools brotli`)

The mark: a lowercase b made of two parts that never touch — a tall pill (the plan) and a half-disc
(everyday life) — two people, one budget. Writes v2/brand/*.svg and *.png; the app, the public pages,
the manifest and the service worker only ever point at these files.
"""
import os, subprocess
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

FOREST, SAGE, LINEN = '#18342b', '#a9cba4', '#f3f1ea'   # Forest & Linen
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'brand')
FONT = os.path.join(HERE, '..', 'app', 'fonts', 'inter-tight-latin-wght-normal.woff2')

# ---- the symbol, in its own units: 84 tall ----
H = 84            # height of the stem
STEM = 24         # stem width (pill)
BOWL = 56         # bowl height = 2 × radius
FLAT = 8          # straight part of the bowl before it turns round


def symbol_d(gap=6):
    """Path data of the symbol; returns (d, width). gap = the space between the two parts."""
    r = STEM / 2; R = BOWL / 2; x = STEM + gap
    stem = f'M0 {r}a{r} {r} 0 0 1 {STEM} 0V{H - r}a{r} {r} 0 0 1 {-STEM} 0z'
    bowl = f'M{x} {H - BOWL}h{FLAT}a{R} {R} 0 0 1 0 {BOWL}h{-FLAT}z'
    return stem + bowl, x + FLAT + R


def svg(w, h, body, vb=None):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb or f"0 0 {w:g} {h:g}"}" width="{w:g}" height="{h:g}">{body}</svg>\n'


# ---- the wordmark: "budce" in Inter Tight 620, as outlines (no font needed to show it) ----
WORD_W, TRACK = 620, -0.022


def wordmark():
    """Returns (path d in font units with y down, baseline-relative bounds, top of the b)."""
    f = instantiateVariableFont(TTFont(FONT), {'wght': WORD_W})
    gs, cmap, hmtx = f.getGlyphSet(), f.getBestCmap(), f['hmtx']
    track = TRACK * f['head'].unitsPerEm
    pen, bp, x = SVGPathPen(gs), BoundsPen(gs), 0
    for ch in 'budce':
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (1, 0, 0, -1, x, 0))); gs[g].draw(TransformPen(bp, (1, 0, 0, -1, x, 0)))
        x += hmtx[g][0] + track
    b = BoundsPen(gs); gs[cmap[ord('b')]].draw(b)
    return pen.getCommands(), bp.bounds, b.bounds[3]


def main():
    os.makedirs(OUT, exist_ok=True)
    W = lambda n, t: open(os.path.join(OUT, n), 'w').write(t)
    d, sw = symbol_d(6)
    ds, sws = symbol_d(11)                  # small-size cut: wider gap so it survives 16–32 px
    W('symbol.svg', svg(sw, H, f'<path fill="{FOREST}" d="{d}"/>'))
    W('symbol-small.svg', svg(sws, H, f'<path fill="{FOREST}" d="{ds}"/>'))

    wd, (x0, y0, x1, y1), asc = wordmark()
    # the b's ascender is 80% of the symbol's height; the word sits on the symbol's baseline
    s = 0.80 * H / asc
    ww, top, bot = (x1 - x0) * s, y0 * s, y1 * s          # y0 is negative (above the baseline)
    word = lambda c, dx=0, dy=0: f'<path fill="{c}" transform="translate({dx - x0 * s:.2f} {dy:.2f}) scale({s:.5f})" d="{wd}"/>'
    W('wordmark.svg', svg(round(ww, 1), round(bot - top, 1), word(FOREST, 0, -top)))

    # ---- lockups: symbol + wordmark ----
    gap = 0.30 * H; lw = sw + gap + ww; lh = max(H, H + bot)
    lock = lambda cs, cw: f'<path fill="{cs}" d="{d}"/>{word(cw, sw + gap, H)}'
    W('logo-light.svg', svg(round(lw, 1), round(lh, 1), lock(FOREST, FOREST)))          # on light backgrounds
    W('logo-dark.svg', svg(round(lw, 1), round(lh, 1), lock(SAGE, LINEN)))       # on dark backgrounds
    W('logo-mono-forest.svg', svg(round(lw, 1), round(lh, 1), lock(FOREST, FOREST)))
    W('logo-mono-linen.svg', svg(round(lw, 1), round(lh, 1), lock(LINEN, LINEN)))

    # ---- app icon: optically centred, the symbol ~54% of the tile height ----
    def icon(bg, fg, size=1024, rx=0, h=0.54, small=False):
        dd, ww_ = (ds, sws) if small else (d, sw)
        k = size * h / H
        # bbox centre → halfway towards the shapes' centre of mass (the bowl is heavy, bottom-right)
        ox = (size - ww_ * k) / 2 + 2.6 * k; oy = (size - H * k) / 2 - 3.3 * k
        tile = f'<rect width="{size}" height="{size}" rx="{rx:g}" fill="{bg}"/>'
        return svg(size, size, f'{tile}<path fill="{fg}" transform="translate({ox:.2f} {oy:.2f}) scale({k:.5f})" d="{dd}"/>')
    W('app-icon.svg', icon(FOREST, SAGE))                       # the icon: sage b on forest (square — iOS/Android round it)
    W('app-icon-sage.svg', icon(SAGE, FOREST))               # alternate: forest b on sage
    W('app-icon-rounded.svg', icon(FOREST, SAGE, rx=230))       # for showing the icon inside the app / pages
    # favicon: a larger small-cut b; in a dark browser the tile turns sage so it doesn't vanish on a dark tab
    fav = icon(FOREST, SAGE, size=64, rx=14, h=0.70, small=True).replace(f'fill="{FOREST}"', f'class="t" fill="{FOREST}"', 1).replace(f'fill="{SAGE}"', f'class="b" fill="{SAGE}"', 1)
    W('favicon.svg', fav.replace('<rect', f'<style>@media (prefers-color-scheme: dark){{.t{{fill:{SAGE}}}.b{{fill:{FOREST}}}}}</style><rect', 1))
    W('badge.svg', svg(96, 96, f'<path fill="#ffffff" transform="translate({(96 - sws * 0.8) / 2:.2f} {(96 - H * 0.8) / 2:.2f}) scale(.8)" d="{ds}"/>'))

    png = lambda src, px, out: subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), os.path.join(OUT, src), '-o', os.path.join(OUT, out)], check=True)
    png('app-icon.svg', 180, 'apple-touch-icon.png')
    png('app-icon.svg', 192, 'icon-192.png')
    png('app-icon.svg', 512, 'icon-512.png')
    W('_maskable.svg', icon(FOREST, SAGE, h=0.50))              # Android may cut to a circle: a little more room
    png('_maskable.svg', 512, 'icon-maskable-512.png'); os.remove(os.path.join(OUT, '_maskable.svg'))
    png('favicon.svg', 32, 'favicon-32.png')
    png('badge.svg', 96, 'badge-96.png')
    print('brand: wrote', len(os.listdir(OUT)), 'files to v2/brand/')


if __name__ == '__main__':
    main()
