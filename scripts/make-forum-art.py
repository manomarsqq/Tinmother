"""Draws the pictures the forum look uses: a night skyline per theme, the
emblem and the small icons. Output goes to public/forum/v1, which the site
serves at https://manomarsqq.github.io/Tinmother/forum/v1/.

Published chapters and AO3 work skins link to these files, so never rename or
delete them. To change the art, write it to a new folder (v2) and point
FORUM_ASSETS in app/utils/forum-format.js at that.

    py scripts/make-forum-art.py path/to/fontawesome-webfont.ttf

Needs Pillow. The icons are Font Awesome 4 glyphs (SIL OFL 1.1).
"""
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'forum', 'v1')

# sky top, sky middle, horizon glow, far buildings, near buildings, windows
THEMES = {
    'midnight': ('#10151c', '#43336b', '#d98a8f', '#2b2848', '#11121e', '#ffcf94'),
    'graphite': ('#141414', '#3a332b', '#b5834a', '#2c2823', '#121110', '#ffd08a'),
    'blackgreen': ('#070b08', '#14382a', '#4f9a6a', '#12271d', '#060c08', '#c9f5a8'),
    'ocean': ('#0a1214', '#134049', '#4fb0b5', '#113036', '#071013', '#bff3ea'),
    'violet': ('#100d17', '#3b2769', '#b377d8', '#291e48', '#0e0a17', '#f3c5ff'),
    'crimson': ('#120c0d', '#541a28', '#d8664f', '#33131c', '#100809', '#ffc08a'),
    'ember': ('#14110e', '#553016', '#e09a4a', '#34200f', '#110c08', '#ffdc9a'),
    'daylight': ('#185886', '#4d8fbd', '#c3def0', '#3f7daa', '#174a70', '#e9f6ff'),
}
W, H = 1400, 200
SS = 2


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, t):
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def skyline(name, colors):
    top, mid, glow, far, near, lit = map(rgb, colors)
    w, h = W * SS, H * SS
    img = Image.new('RGB', (w, h))
    d = ImageDraw.Draw(img)
    for y in range(h):
        t = y / h
        d.line([(0, y), (w, y)], fill=mix(top, mid, t / 0.55) if t < 0.55 else mix(mid, glow, (t - 0.55) / 0.45))
    rnd = random.Random(29)
    # Soft cloud bands.
    clouds = Image.new('L', (w, h), 0)
    cd = ImageDraw.Draw(clouds)
    for _ in range(26):
        x, y = rnd.randrange(w), rnd.randrange(int(h * 0.1), int(h * 0.65))
        cw, ch = rnd.randrange(200, 620), rnd.randrange(8, 26)
        cd.ellipse([x - cw, y - ch, x + cw, y + ch], fill=rnd.randrange(25, 65))
    clouds = clouds.filter(ImageFilter.GaussianBlur(22))
    img.paste(Image.new('RGB', (w, h), mix(mid, glow, 0.75)), (0, 0), clouds)
    d = ImageDraw.Draw(img)

    def row(color, base, lo, hi, wmin, wmax, seed, window, chance):
        r = random.Random(seed)
        x = -20
        while x < w:
            bw = r.randrange(wmin, wmax) * SS
            bh = r.randrange(lo, hi) * SS
            y0 = base * SS - bh
            d.rectangle([x, y0, x + bw, h], fill=color)
            kind = r.random()
            cx = x + bw // 2
            if kind < 0.22:
                d.rectangle([x + bw // 4, y0 - 12 * SS, x + bw * 3 // 4, y0], fill=color)
                d.line([(cx, y0 - 30 * SS), (cx, y0)], fill=color, width=2 * SS)
            elif kind < 0.36:
                d.polygon([(x, y0), (cx, y0 - 18 * SS), (x + bw, y0)], fill=color)
            elif kind < 0.46:
                d.rectangle([x + bw // 5, y0 - 7 * SS, x + bw // 2, y0], fill=color)
            step = 7 * SS
            for wy in range(y0 + 5 * SS, h, step):
                for wx in range(x + 4 * SS, x + bw - 4 * SS, 6 * SS):
                    if r.random() < chance:
                        d.rectangle([wx, wy, wx + 2 * SS, wy + 3 * SS], fill=mix(color, window, r.uniform(0.35, 1)))
            x += bw + r.randrange(-4, 7) * SS
    row(mix(far, glow, 0.22), 200, 60, 118, 20, 48, 3, lit, 0.05)
    row(far, 200, 42, 104, 24, 58, 8, lit, 0.13)

    # A suspension bridge in the middle distance, on the right.
    bridge = mix(near, far, 0.35)
    deck = 152 * SS
    towers = [940 * SS, 1230 * SS]
    d.rectangle([790 * SS, deck, w, deck + 5 * SS], fill=bridge)
    for tx in towers:
        for off in (-9, 5):
            d.rectangle([tx + off * SS, 66 * SS, tx + (off + 5) * SS, h], fill=bridge)
        for ty in (72, 98, 126):
            d.rectangle([tx - 9 * SS, ty * SS, tx + 10 * SS, (ty + 4) * SS], fill=bridge)
        d.ellipse([tx - 2 * SS, 60 * SS, tx + 2 * SS, 64 * SS], fill=(255, 110, 90))

    def cable(x0, y0, x1, y1, sag):
        pts = []
        for i in range(81):
            t = i / 80
            pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)))
        d.line(pts, fill=bridge, width=3 * SS)
        for px, py in pts[::4]:
            d.line([(px, py), (px, deck)], fill=bridge, width=SS)
    cable(towers[0], 68 * SS, towers[1], 68 * SS, 72 * SS)
    cable(790 * SS, deck, towers[0], 68 * SS, 14 * SS)
    cable(towers[1], 68 * SS, w + 60 * SS, deck, 14 * SS)
    row(near, 200, 8, 52, 26, 70, 15, lit, 0.17)

    img = img.resize((W, H), Image.LANCZOS)
    # Fade in from the left, out of the theme's header colour (the sky's top
    # colour is that colour). Baked in rather than alpha, so it can be a JPEG.
    alpha = Image.new('L', (W, H))
    ad = ImageDraw.Draw(alpha)
    for x in range(W):
        t = min(1, max(0, (x - 40) / 620))
        ad.line([(x, 0), (x, H)], fill=round(255 * t * t * (3 - 2 * t)))
    out = Image.new('RGB', (W, H), top)
    out.paste(img, (0, 0), alpha)
    out.save(os.path.join(OUT, 'skyline-%s.jpg' % name), quality=90, subsampling=0, optimize=True)


def emblem():
    s = 4
    n = 128 * s
    img = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = n // 2
    white = (232, 237, 243, 255)

    def diamond(r, fill):
        d.polygon([(c, c - r), (c + r, c), (c, c + r), (c - r, c)], fill=fill)
    # A split diamond around three signal bars.
    diamond(62 * s, white)
    diamond(52 * s, (0, 0, 0, 0))
    d.rectangle([0, c - 5 * s, n, c + 5 * s], fill=(0, 0, 0, 0))
    for off, half in ((-19, 20), (0, 37), (19, 20)):
        d.rectangle([c + (off - 5) * s, c - half * s, c + (off + 5) * s, c + half * s], fill=white)
    for side in (-1, 1):
        x = c + side * 55 * s
        d.polygon([(x - 6 * s, c), (x, c - 6 * s), (x + 6 * s, c), (x, c + 6 * s)], fill=white)
    img.resize((128, 128), Image.LANCZOS).save(os.path.join(OUT, 'emblem.png'), optimize=True)


ICONS = {
    'user': (0xF007, 'grey'), 'clock': (0xF017, 'grey'), 'eye': (0xF06E, 'grey'), 'comments': (0xF0E6, 'grey'),
    'search': (0xF002, 'grey'), 'reply': (0xF112, 'grey'), 'quote': (0xF10E, 'grey'), 'download': (0xF019, 'grey'),
    'envelope': (0xF003, 'light'), 'bell': (0xF0A2, 'light'),
}


def icons(font_path):
    colors = {'grey': (150, 162, 176, 255), 'light': (232, 237, 243, 255)}
    for name, (code, color) in ICONS.items():
        size = 48
        big = Image.new('RGBA', (size * 4, size * 4), (0, 0, 0, 0))
        font = ImageFont.truetype(font_path, size * 3)
        ImageDraw.Draw(big).text((size * 2, size * 2), chr(code), font=font, fill=colors[color], anchor='mm')
        box = big.getbbox()
        glyph = big.crop(box)
        side = max(glyph.size)
        sq = Image.new('RGBA', (side, side), (0, 0, 0, 0))
        sq.paste(glyph, ((side - glyph.width) // 2, (side - glyph.height) // 2))
        sq.resize((size, size), Image.LANCZOS).save(os.path.join(OUT, 'icon-%s.png' % name), optimize=True)


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for theme, palette in THEMES.items():
        skyline(theme, palette)
    emblem()
    icons(sys.argv[1])
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))
