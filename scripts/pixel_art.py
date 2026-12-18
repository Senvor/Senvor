"""Pixel art for the project cards on senvor.dev.

Every image is placed pixel by pixel on an 80x50 grid, then scaled up 16x
(nearest neighbour) to 1280x800 and saved as lossless webp.

House style for the whole series:
  * one light source, top left, on every piece
  * a 3-step ramp per material (shadow, base, light), hue shifted:
    shadows lean cool/purple, lights lean warm
  * selective outline: the lit side is outlined in the material's own
    shadow tone, the shadow side in the near-black OUT
  * a dithered contact shadow under every subject, in background shades
  * a dark background with a light dithered vignette (stars on space pieces)

    python3 scripts/pixel_art.py            # writes assets/pixel/*.webp
    python3 scripts/pixel_art.py --sheet    # also writes /tmp/pixel_sheet.png
"""
import math
import os
import sys
from collections import namedtuple

from PIL import Image

W, H = 80, 50
SCALE = 16
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT_DIR = os.path.join(ROOT, "assets", "pixel")

# palette ---------------------------------------------------------------
BG = "#18181d"
BG_D = "#131317"      # vignette dither, contact-shadow rim
BG_DD = "#0e0e12"     # contact-shadow core
OUT = "#0b0a12"       # outline on the shadow side
INK = "#f6f1e4"       # warm white: glints, eyes
SCREEN = "#0e1022"    # glass / dark plastic

Mat = namedtuple("Mat", "sh base li")
GREEN = Mat("#1e4a40", "#3a8a3c", "#86c24a")
GOLD = Mat("#b0581c", "#f5a524", "#ffe08a")
ORANGE = Mat("#a63a2c", "#ff8a3d", "#ffc38a")
BLUE = Mat("#2c3f9a", "#4a9bff", "#a6e6ff")
PURPLE = Mat("#3f2a8f", "#8b5cf6", "#d4a8ff")
TEAL = Mat("#1c4e6e", "#2bb3a3", "#8fe6b4")
GREY = Mat("#55557a", "#a8a8bc", "#ebe6da")
SLATE = Mat("#1d1d2a", "#2f2f3d", "#4a4a5c")
KEY = Mat("#3a3a4e", "#5c5c6e", "#8c8898")
ROACH = Mat("#5a2626", "#a8582a", "#e0964e")
PAPER = Mat("#b8a27e", "#e6d8b8", "#f6f1e4")

N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))


class Art:
    def __init__(self):
        self.px = {}

    # basic placing -------------------------------------------------------
    def put(self, x, y, c):
        if 0 <= x < W and 0 <= y < H:
            self.px[(x, y)] = c

    def get(self, x, y):
        return self.px.get((x, y))

    def empty(self, x, y):
        return (x, y) not in self.px

    def layer(self, cells, outline=False):
        """Stamp a dict (x,y)->colour as is, optionally with a plain OUT outline."""
        keys = set(cells)
        if outline:
            for (x, y) in keys:
                for dx, dy in N4:
                    n = (x + dx, y + dy)
                    if n not in keys:
                        self.put(n[0], n[1], OUT)
        for (x, y), c in cells.items():
            self.put(x, y, c)

    def shape(self, mask, m, form="slab", outline=True, thick=0, center=None, rad=None, depth=1):
        """Shade a mask with material m and stamp it.

        form: 'slab'   flat face, lit top/left rim, shadow bottom/right rim
              'sphere' round form, ramp falls off from a top-left hot spot
              'cyl'    upright cylinder, light column on the left
              'flat'   base only
        thick: rows of side face (in m.sh) under the shape, for boards and slabs.
        Outline is selective: lit side in m.sh, shadow side and any edge that
        overlaps an earlier object in OUT.  Returns the tone dict."""
        mask = set(mask)
        side = set()
        if thick:
            side = {(x, y + k) for (x, y) in mask for k in range(1, thick + 1)} - mask
        full = mask | side
        xs = [p[0] for p in mask]
        ys = [p[1] for p in mask]
        x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
        tones = {}
        if form == "sphere":
            cx, cy = center or ((x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2)
            rx, ry = rad or ((x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2)
            lx, ly = cx - 0.36 * rx, cy - 0.40 * ry
            for (x, y) in mask:
                d = math.hypot((x + 0.5 - lx) / rx, (y + 0.5 - ly) / ry)
                t = m.li if d < 0.5 else (m.base if d < 1.02 else m.sh)
                if (x + 1, y) not in full or (x, y + 1) not in full:
                    t = m.sh if t != m.li else m.base
                tones[(x, y)] = t
        elif form == "cyl":
            rows = {}
            for (x, y) in mask:
                rows.setdefault(y, []).append(x)
            for y, r in rows.items():
                a, b = min(r), max(r)
                for x in r:
                    f = (x - a + 0.5) / (b - a + 1)
                    tones[(x, y)] = m.li if f < 0.3 else (m.base if f < 0.7 else m.sh)
        elif form == "slab":
            for (x, y) in mask:
                s = 0
                if (x, y - 1) not in mask:
                    s += 1
                if (x - 1, y) not in mask:
                    s += 1
                if any((x, y + k) not in full for k in range(1, depth + 1)):
                    s -= 2
                if (x + 1, y) not in full:
                    s -= 1
                tones[(x, y)] = m.li if s > 0 else (m.sh if s < 0 else m.base)
        else:
            tones = {p: m.base for p in mask}
        if form in ("sphere", "cyl"):
            tones = despeckle(tones)
        for p in side:
            tones[p] = m.sh
        if outline:
            for (x, y) in full:
                for dx, dy in N4:
                    o = (x + dx, y + dy)
                    if o in full or not (0 <= o[0] < W and 0 <= o[1] < H):
                        continue
                    lit = (o[0] + 1, o[1]) in full or (o[0], o[1] + 1) in full
                    dark = (o[0] - 1, o[1]) in full or (o[0], o[1] - 1) in full
                    if lit and not dark and self.empty(*o):
                        self.put(*o, m.sh)
                    else:
                        self.put(*o, OUT)
        for p, c in tones.items():
            self.put(p[0], p[1], c)
        return tones

    def save(self, name):
        im = Image.new("RGB", (W, H), BG)
        for y in range(H):
            for x in range(W):
                c = self.px.get((x, y))
                if c is None:
                    c = vignette(x, y)
                im.putpixel((x, y), hexrgb(c))
        big = im.resize((W * SCALE, H * SCALE), Image.NEAREST)
        path = os.path.join(OUT_DIR, name)
        big.save(path, "WEBP", lossless=True)
        return path


def despeckle(tones, rounds=2):
    """Pixel-art cleanup: a tone pixel with no same-tone 4-neighbour is a stray
    speck; give it the tone most of its neighbours have."""
    for _ in range(rounds):
        out = dict(tones)
        for (x, y), c in tones.items():
            ns = [tones[(x + dx, y + dy)] for dx, dy in N4 if (x + dx, y + dy) in tones]
            if ns and c not in ns:
                out[(x, y)] = max(set(ns), key=ns.count)
        tones = out
    return tones


def hexrgb(c):
    return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def vignette(x, y):
    """Calm background: flat in the middle, a light dither creeping in at the corners."""
    dx = (x + 0.5 - W / 2) / (W / 2)
    dy = (y + 0.5 - H / 2) / (H / 2)
    d = math.hypot(dx * 0.85, dy)
    if d > 1.18:
        return BG_D
    if d > 1.04 and (x + y) % 2 == 0:
        return BG_D
    if d > 0.94 and x % 2 == 0 and y % 2 == 0:
        return BG_D
    return BG


# shape helpers (all return sets or dicts of cells) ------------------------
def rect(x0, y0, w, h, c=None):
    return {(x, y): c for x in range(x0, x0 + w) for y in range(y0, y0 + h)}


def rrect(x0, y0, w, h, r=1):
    """Rectangle with stepped (pixel) rounded corners of radius 1 or 2."""
    cells = set(rect(x0, y0, w, h))
    cut = [(0, 0)] if r == 1 else [(0, 0), (1, 0), (0, 1)]
    for (i, j) in cut:
        cells -= {(x0 + i, y0 + j), (x0 + w - 1 - i, y0 + j),
                  (x0 + i, y0 + h - 1 - j), (x0 + w - 1 - i, y0 + h - 1 - j)}
    return cells


def from_rows(x0, y0, rows, key):
    """Paint from little text rows; '.' is empty."""
    out = {}
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != "." and ch != " ":
                out[(x0 + i, y0 + j)] = key[ch]
    return out


def polygon(pts, c=None):
    ys = [p[1] for p in pts]
    out = {}
    for y in range(int(min(ys)), int(max(ys)) + 1):
        yc = y + 0.5
        xs = []
        for i in range(len(pts)):
            (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % len(pts)]
            if (y1 <= yc < y2) or (y2 <= yc < y1):
                xs.append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for a, b in zip(xs[0::2], xs[1::2]):
            for x in range(int(math.ceil(a - 0.5)), int(math.floor(b - 0.5)) + 1):
                out[(x, y)] = c
    return out


def disc(cx, cy, r, c=None, ry=None):
    ry = ry or r
    return {(x, y): c for x in range(int(cx - r - 1), int(cx + r + 2))
            for y in range(int(cy - ry - 1), int(cy + ry + 2))
            if ((x + 0.5 - cx) / r) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1}


def line(a, x0, y0, x1, y1, c, every=1):
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err, i = dx + dy, 0
    while True:
        if i % every == 0:
            a.put(x0, y0, c)
        i += 1
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy; x0 += sx
        if e2 <= dx:
            err += dx; y0 += sy


def ellipse_pts(cx, cy, rx, ry, steps=90, tilt=0.0):
    seen, pts = set(), []
    for k in range(steps):
        t = 2 * math.pi * k / steps
        x = rx * math.cos(t)
        y = ry * math.sin(t)
        xr = x * math.cos(tilt) - y * math.sin(tilt)
        yr = x * math.sin(tilt) + y * math.cos(tilt)
        p = (int(round(cx + xr)), int(round(cy + yr)))
        if p not in seen:
            seen.add(p); pts.append((p, t))
    return pts


def thin(pts):
    """Drop the corner pixel of every L-step in a closed pixel path so the
    line stays one pixel wide (no doubled corners)."""
    pts = list(pts)
    changed = True
    while changed:
        changed = False
        for i in range(len(pts)):
            p0, p1, p2 = pts[i - 1][0], pts[i][0], pts[(i + 1) % len(pts)][0]
            if abs(p0[0] - p2[0]) == 1 and abs(p0[1] - p2[1]) == 1:
                pts.pop(i); changed = True
                break
    return pts


def ground(a, cx, cy, rx, ry=1.6):
    """Soft contact shadow: solid BG_DD core, checker-dithered rim. Draw it first."""
    for x in range(int(cx - rx - 3), int(cx + rx + 4)):
        for y in range(int(cy - ry - 2), int(cy + ry + 3)):
            d = math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
            if not a.empty(x, y):
                continue
            if d < 0.72:
                a.put(x, y, BG_DD)
            elif d < 1.0:
                a.put(x, y, BG_DD if (x + y) % 2 == 0 else BG_D)
            elif d < 1.25 and (x + y) % 2 == 0:
                a.put(x, y, BG_D)


def stars(a, pts):
    """'.' dim dot, 'o' brighter dot, '+' small cross star with a warm core."""
    for x, y, k in pts:
        if k == "+":
            for dx, dy in N4:
                if a.empty(x + dx, y + dy):
                    a.put(x + dx, y + dy, GREY.sh)
            a.put(x, y, INK)
        elif a.empty(x, y):
            a.put(x, y, GREY.sh if k == "." else GREY.base)


def ball(a, cx, cy, r, m, glint=True, outline=True):
    """A small shaded sphere; glint is a single warm-white pixel top left."""
    cells = disc(cx, cy, r)
    a.shape(cells, m, "sphere", outline=outline)
    if glint and r >= 1.5:
        a.put(int(cx - r * 0.45), int(cy - r * 0.5), INK)


def pad2(a, x, y, m=GOLD):
    """2x2 solder pad / button: light, base, base, shadow."""
    a.put(x, y, m.li); a.put(x + 1, y, m.base)
    a.put(x, y + 1, m.base); a.put(x + 1, y + 1, m.sh)


def recess(a, x0, y0, w, h, fill, lit):
    """Sunken window: dark lip top/left, lit lip bottom/right (light from top left)."""
    for x in range(x0 - 1, x0 + w + 1):
        a.put(x, y0 - 1, OUT); a.put(x, y0 + h, lit)
    for y in range(y0 - 1, y0 + h + 1):
        a.put(x0 - 1, y, OUT); a.put(x0 + w, y, lit)
    a.put(x0 + w, y0 - 1, OUT); a.put(x0 - 1, y0 + h, OUT)
    a.layer(rect(x0, y0, w, h, fill))


# drawings ------------------------------------------------------------------
def window(a, x0, y0, w, h, m=SLATE, dots=True):
    """App window: slab frame, darker title strip with three traffic-light dots."""
    a.shape(rrect(x0, y0, w, h, 2), m, "slab", thick=1)
    for x in range(x0 + 2, x0 + w - 2):
        a.put(x, y0 + 4, m.sh)
    if dots:
        for i, c in enumerate((ORANGE.base, GOLD.base, GREEN.li)):
            a.put(x0 + 3 + i * 3, y0 + 2, c)


def arrow_r(a, x, y, c, cs=None):
    """Small right-pointing arrowhead, 3 tall."""
    a.put(x, y - 1, c); a.put(x, y, c); a.put(x, y + 1, c); a.put(x + 1, y, c)


def flame_icon(a, x, y):
    a.layer(from_rows(x, y, [
        "...o....",
        "...oo...",
        "..ooo.o.",
        "..oogoo.",
        ".oogggoo",
        ".ogglgoo",
        ".ogglgo.",
        "..oggo..",
    ], {"o": ORANGE.base, "g": GOLD.base, "l": GOLD.li}))


def ember():
    a = Art()
    ground(a, 40, 46.5, 33, 1.4)
    window(a, 5, 3, 70, 41)
    # album art: square cover with the ember flame on it
    recess(a, 10, 11, 18, 18, ORANGE.sh, SLATE.li)
    for y in range(11, 29):
        for x in range(10, 28):
            d = (x - 10) + (y - 11)
            c = ORANGE.base if d < 14 else (ORANGE.sh if d > 22 or (d > 17 and (x + y) % 2) else ORANGE.base)
            if d < 6 or (d < 9 and (x + y) % 2 == 0):
                c = ORANGE.li
            a.put(x, y, c)
    big = from_rows(13, 13, [
        "......o.....",
        "......oo....",
        ".....ooo....",
        ".....oooo...",
        "....oooooo..",
        "...ooooooo.o",
        "...oooggoooo",
        "..ooogggoooo",
        "..oogglggoo.",
        "..ooglllgoo.",
        "..ooglllgo..",
        "...oogllgo..",
        "....oogoo...",
        "......o.....",
    ], {"o": OUT, "g": GOLD.base, "l": GOLD.li})
    # flame silhouette: dark outline cells become flame body tones
    for (x, y), c in big.items():
        a.put(x, y, GOLD.li if c == GOLD.li else (GOLD.base if c == GOLD.base else "#fff2c0" if False else ORANGE.li if c == OUT and (x + y) % 3 else ORANGE.li))
    flame_mask = set(big)
    for (x, y) in flame_mask:
        for dx, dy in N4:
            n = (x + dx, y + dy)
            if n not in flame_mask and 10 <= n[0] < 28 and 11 <= n[1] < 29:
                a.put(*n, ORANGE.sh)
    a.put(11, 12, INK)
    # synced lyrics: past lines dim, the current line lit orange, next lines grey
    lyr = [(13, 22, SLATE.li), (17, 30, SLATE.li), (25, 26, GREY.sh), (29, 33, GREY.sh)]
    for y, w, c in lyr:
        for x in range(33, 33 + w):
            a.put(x, y, c); a.put(x, y + 1, c)
    for x in range(33, 33 + 36):
        a.put(x, 21, ORANGE.li if x < 33 + 20 else ORANGE.base)
        a.put(x, 22, ORANGE.base if x < 33 + 20 else ORANGE.sh)
    arrow_r(a, 30, 21, ORANGE.li)
    a.put(30, 22, ORANGE.base); a.put(31, 22, ORANGE.base); a.put(31, 21, ORANGE.li)
    a.put(30, 20, OUT) if False else None
    # progress bar with a knob
    for x in range(10, 70):
        a.put(x, 34, ORANGE.base if x < 34 else SLATE.li)
    a.shape(disc(34.5, 34.5, 1.6), GOLD, "sphere")
    # transport: prev, play, next
    a.shape(disc(40, 40, 4.1), ORANGE, "sphere")
    a.layer(from_rows(39, 38, ["x..", "xx.", "xxx", "xx.", "x.."], {"x": INK}))
    a.layer(from_rows(27, 38, ["x..x..x", "x.xx.xx", "xxxxxxx", "x.xx.xx", "x..x..x"], {"x": GREY.base}))
    a.layer(from_rows(47, 38, ["x..x..x", "xx.xx.x", "xxxxxxx", "xx.xx.x", "x..x..x"], {"x": GREY.base}))
    # notes drifting out of the window
    a.shape(from_rows(68, 8, ["..x.", "..xx", "..x.", "xxx.", "xx.."], {"x": 1}), GOLD, "slab")
    a.shape(from_rows(62, 11, ["..x", "..x", "xxx", "xx."], {"x": 1}), GOLD, "slab")
    return a


def purge():
    a = Art()
    ground(a, 25, 45, 21, 1.4)
    ground(a, 64, 45.5, 10, 1.3)
    window(a, 2, 4, 46, 38)
    recess(a, 5, 11, 40, 28, SCREEN, SLATE.li)
    # prompt  >_
    a.layer(from_rows(7, 13, ["x..", ".x.", "x.."], {"x": GREEN.li}))
    a.put(11, 15, GREY.li); a.put(12, 15, GREY.li)
    # one row per drive: drive icon, then the bar: what is left (solid) and
    # what was freed (dotted outline of the old size)
    for row, (used, was) in enumerate(((7, 30), (12, 28), (5, 24))):
        y = 19 + row * 6
        a.layer(from_rows(7, y, ["xxxx", "xxxx", "xxlx"], {"x": GREY.base, "l": GREEN.li}))
        for x in range(7, 11):
            a.put(x, y, GREY.li)
        x0 = 13
        for x in range(x0, x0 + used):
            a.put(x, y, TEAL.li); a.put(x, y + 1, TEAL.base); a.put(x, y + 2, TEAL.sh)
        for x in range(x0 + used, x0 + was):
            a.put(x, y, SLATE.li if x % 2 == 0 else None) if x % 2 == 0 else None
            if x % 2 == 0:
                a.put(x, y + 2, SLATE.li)
        a.put(x0 + was - 1, y, SLATE.li); a.put(x0 + was - 1, y + 1, SLATE.li); a.put(x0 + was - 1, y + 2, SLATE.li)
        # arrow pointing back at the bar: it is shrinking
        ax = x0 + used + 2
        a.layer(from_rows(ax, y, [".x...", "xxxxx", ".x..."], {"x": ORANGE.li}))
    # recycle bin with its lid tipped open
    bin_ = polygon([(55, 28), (73, 28), (71, 45), (57, 45)])
    a.shape(bin_, GREY, "cyl")
    for x in (59, 64, 69):
        for y in range(31, 43):
            a.put(x, y, GREY.sh)
    a.layer({(x, 44): GREY.sh for x in range(58, 71)})
    arrows = from_rows(61, 33, [
        "..xxx..",
        ".x...x.",
        "xx...x.",
        ".....xx",
        "x......",
        "x...x..",
        ".xxx...",
    ], {"x": GREEN.base})
    for p in arrows:
        a.layer({p: GREEN.li if p[1] < 36 else GREEN.base})
    lid = polygon([(54, 24), (71, 19), (72, 21), (55, 27)])
    a.shape(lid, GREY, "slab")
    a.shape(rect(61, 20, 4, 2), KEY, "slab")
    # junk files leaving the terminal and dropping into the bin
    path = []
    for k in range(60):
        t = k / 59
        x = 45 + (64 - 45) * t
        y = 14 - 12 * math.sin(math.pi * t * 0.9) + 14 * t * t
        path.append((int(round(x)), int(round(y))))
    for i, p in enumerate(path):
        if i % 3 == 0 and a.empty(*p):
            a.put(*p, GREY.sh)
    for f, m in ((0.12, ORANGE), (0.42, PURPLE), (0.72, GOLD), (0.95, ORANGE)):
        x, y = path[int(f * (len(path) - 1))]
        a.shape(from_rows(x - 1, y - 2, ["xx.", "xxx", "xxx", "xxx"], {"x": 1}), m, "slab")
        a.put(x + 1, y - 2, m.sh)
    for (x, y) in ((76, 12), (50, 40)):
        for dx, dy in N4:
            if a.empty(x + dx, y + dy):
                a.put(x + dx, y + dy, GREY.sh)
        a.put(x, y, INK)
    return a


def food(a, x, y, kind):
    """3x3 dish icons for menu rows."""
    if kind == "burger":
        a.layer(from_rows(x, y, [".o.", "ooo", "rrr", "ooo"][1:], {"o": ORANGE.base, "r": ROACH.sh}))
        a.put(x, y, ORANGE.li)
    elif kind == "pizza":
        a.layer(from_rows(x, y, ["ggg", ".rg", "..g"], {"g": GOLD.base, "r": ORANGE.sh}))
        a.put(x, y, ORANGE.base)
    elif kind == "bowl":
        a.layer(from_rows(x, y, ["ooo", "www", ".w."], {"o": ORANGE.base, "w": GREY.li}))
    else:
        a.layer(from_rows(x, y, [".b.", "bbb", ".b."][0:0] or ["b.b", "bbb", "bbb"], {"b": BLUE.base}))
        a.put(x + 1, y, BLUE.li)


def tapdish():
    a = Art()
    ground(a, 22, 47, 13, 1.2)
    ground(a, 60, 46.5, 15, 1.2)
    # phone
    a.shape(rrect(9, 2, 26, 44, 2), SLATE, "slab", thick=1)
    recess(a, 11, 6, 22, 37, GREY.li, SLATE.li)
    a.put(21, 3, SLATE.sh); a.put(22, 3, SLATE.sh); a.put(23, 3, SLATE.sh)
    for x in range(11, 33):           # app header
        for y in range(6, 9):
            a.put(x, y, ORANGE.base if y < 8 else ORANGE.sh)
    a.put(12, 7, INK); a.put(13, 7, INK)
    # menu rows: dish, name line, price line, add button
    kinds = ("burger", "pizza", "bowl", "drink")
    for i, k in enumerate(kinds):
        y = 11 + i * 8
        a.layer(rect(12, y - 1, 5, 5, GREY.base))
        food(a, 13, y, k)
        for x in range(19, 27):
            a.put(x, y, GREY.sh)
        for x in range(19, 23):
            a.put(x, y + 2, GREY.base)
        bm = GREEN if i == 1 else ORANGE
        a.shape(rrect(27, y - 1, 5, 5, 1), bm, "slab")
        a.put(29, y, INK); a.put(28, y + 1, INK); a.put(29, y + 1, INK); a.put(30, y + 1, INK); a.put(29, y + 2, INK)
        if i < 3:
            for x in range(12, 32):
                a.put(x, y + 5, GREY.base)
    # pointer tapping the pizza's add button
    a.layer(from_rows(30, 21, ["x.....", "xx....", "xix...", "xiix..", "xiiix.", "xiixxx", "x.xx.."], {"x": OUT, "i": INK}))
    # pizza slice flying into the cart along a dotted arc
    for k in range(0, 30):
        t = k / 29
        x = 34 + 20 * t
        y = 17 - 9 * math.sin(math.pi * t) + 0 * t
        if k % 3 == 0 and a.empty(int(x), int(y)):
            a.put(int(round(x)), int(round(y)), GREY.sh)
    a.shape(from_rows(44, 3, ["xxxx", ".xxx", "..xx", "...x"], {"x": 1}), GOLD, "slab")
    a.put(46, 4, ORANGE.base)
    # cart with a count badge
    cart = from_rows(48, 14, [
        "xx..............",
        ".x..............",
        ".xxxxxxxxxxxxxx.",
        ".xxxxxxxxxxxxxx.",
        "..xxxxxxxxxxxx..",
        "..xxxxxxxxxxxx..",
        "...xxxxxxxxxx...",
        "...x........x...",
        "..xxx......xxx..",
    ], {"x": 1})
    cart_body = {p for p in cart if 16 <= p[1] <= 20}
    a.shape(cart_body, BLUE, "slab")
    for p in cart:
        if p not in cart_body:
            a.put(*p, GREY.base)
    for x in (53, 56, 59):
        for y in (17, 18, 19):
            a.put(x, y, BLUE.sh)
    a.shape(disc(63.5, 13.5, 2.6), ORANGE, "sphere", outline=True)
    a.put(63, 12, INK); a.put(63, 13, INK); a.put(63, 14, INK)
    # order ticket with a check: the order went through
    a.layer(from_rows(56, 23, [".x.", ".x.", ".x.", "xxx", ".x."], {"x": GREY.sh}))
    a.layer(from_rows(55, 26, ["xxxxx", ".xxx.", "..x.."], {"x": GREY.base}))
    tk = rect(50, 30, 16, 14)
    for x in range(50, 66):
        if x % 2:
            tk.pop((x, 43), None)
    a.shape(tk, GREY, "slab")
    for y, w in ((33, 10), (35, 7), (37, 9)):
        for x in range(52, 52 + w):
            a.put(x, y, GREY.sh)
    a.shape(disc(66, 39, 4.2), GREEN, "sphere")
    a.layer(from_rows(63, 37, [".....x", "....x.", "x..x..", ".xx...", "..x..."][0:5], {"x": INK}))
    return a


def cjp():
    a = Art()
    ground(a, 40, 47, 33, 1.3)
    window(a, 5, 2, 70, 42)
    # address bar
    a.layer(rect(16, 3, 30, 3, SLATE.sh))
    for x in range(18, 30):
        a.put(x, 4, SLATE.li)
    # papery page
    page = rect(8, 8, 64, 33)
    pg = {}
    for (x, y) in page:
        c = PAPER.base
        if (x * 7 + y * 13) % 17 == 0:
            c = PAPER.sh if (x + y) % 2 else PAPER.li
        pg[(x, y)] = c
    a.layer(pg)
    # masthead: the roach mascot, then a bold headline bar
    head = from_rows(11, 10, [
        "x......x..",
        ".x....x...",
        "..hhhhh...",
        ".hhhhhhh..",
        ".heh.heh..",
        ".hhhhhhh..",
        "..wwwwww..",
        ".wwwwwwww.",
        ".wwwwwwww.",
        ".wwwwwwww.",
        "..wwwwww..",
    ], {"x": ROACH.sh, "h": ROACH.base, "e": INK, "w": ROACH.base})
    a.layer(head)
    for y in range(16, 21):
        a.put(15, y, ROACH.sh)
    a.put(13, 17, ROACH.li); a.put(13, 18, ROACH.li); a.put(17, 17, ROACH.li)
    for x in range(23, 50):
        a.put(x, 12, ROACH.sh); a.put(x, 13, ROACH.sh)
    for x in range(23, 40):
        a.put(x, 16, PAPER.sh)
    # body text and a photo block
    for y in (24, 27, 30, 33):
        for x in range(11, 40 - (6 if y == 33 else 0)):
            a.put(x, y, PAPER.sh)
    a.layer(rect(46, 18, 22, 12, KEY.sh))
    for i, hx in enumerate(range(47, 66, 4)):
        hy = 24 + (i % 2)
        a.layer({(hx + 1, hy): KEY.li, (hx + 2, hy): KEY.base, (hx + 1, hy + 1): KEY.base, (hx + 2, hy + 1): KEY.base})
        a.layer(rect(hx, hy + 3, 4, 30 - hy - 3, KEY.base))
        a.put(hx, hy + 3, KEY.li)
    for y in range(19, 25):
        a.put(56, y, GREY.li)
    a.layer(rect(57, 19, 5, 3, ORANGE.base))
    a.put(57, 19, ORANGE.li); a.put(58, 19, ORANGE.li)
    # petition button, with a pointer clicking it
    a.shape(rrect(46, 33, 22, 5, 1), ORANGE, "slab")
    for x in range(50, 62):
        a.put(x, 35, ORANGE.li if x < 56 else ORANGE.li)
    ptr = from_rows(60, 36, [
        "x.....",
        "xx....",
        "xix...",
        "xiix..",
        "xiiix.",
        "xiixxx",
        "x.xx..",
    ], {"x": OUT, "i": INK})
    a.layer(ptr)
    for (x, y) in ((57, 36), (58, 35), (66, 36)):
        pass
    return a


def curved_arrow(a, cx, cy, r, a0, a1, m, head_at_end=True):
    """Arc from angle a0 to a1 (radians, screen coords) with an arrowhead."""
    pts = []
    n = 60
    for k in range(n + 1):
        t = a0 + (a1 - a0) * k / n
        p = (int(round(cx + r * math.cos(t))), int(round(cy + r * math.sin(t))))
        if not pts or pts[-1] != p:
            pts.append(p)
    for i, p in enumerate(pts):
        a.put(*p, m.base if i > len(pts) // 2 else m.sh)
    end = pts[-1] if head_at_end else pts[0]
    t = a1 if head_at_end else a0
    s = 1 if (a1 > a0) == head_at_end else -1
    tx, ty = -math.sin(t) * s, math.cos(t) * s        # tangent direction of travel
    nx, ny = math.cos(t), math.sin(t)
    for k in range(1, 3):
        for side in (-1, 1):
            q = (int(round(end[0] - tx * k + nx * k * side)), int(round(end[1] - ty * k + ny * k * side)))
            a.put(*q, m.li)
    a.put(*end, m.li)


def starbie():
    a = Art()
    cx, cy = 40, 27
    ground(a, 40, 46.5, 17, 1.6)
    tilt = -0.16
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5 + tilt
        r = 18.5 if k % 2 == 0 else 8.8
        pts.append((cx + r * math.cos(ang) * 1.05, cy + r * math.sin(ang)))
    star = polygon(pts)
    a.shape(star, GREEN, "slab", thick=2)
    tips = []
    for k in range(5):
        ang = -math.pi / 2 + k * 2 * math.pi / 5 + tilt
        tips.append((int(round(cx + 12 * math.cos(ang) * 1.05)), int(round(cy + 12 * math.sin(ang)))))
    # the two key switches on the lower arms, the LED on the top arm
    for (x, y) in (tips[2], tips[3]):
        a.shape(rrect(x - 2, y - 2, 4, 4, 1), GOLD, "slab")
        a.put(x - 1, y - 1, INK)
    tx, ty = tips[0]
    a.put(tx, ty, BLUE.li)
    for dx, dy in N4:
        a.put(tx + dx, ty + dy, BLUE.base)
    for (x, y) in (tips[1], tips[4]):
        pad2(a, x - 1, y - 1)
    # OLED: the pet's face and a joy bar under it
    recess(a, 33, 22, 15, 11, SCREEN, GREEN.li)
    a.layer(from_rows(34, 23, [
        ".............",
        "..ii.....ii..",
        "..ii.....ii..",
        ".............",
        ".....i.i.....",
        "......i......",
        ".............",
        ".............",
        ".bbbbbbbb....",
    ], {"i": BLUE.li, "b": GREEN.li}))
    for x in range(43, 47):
        a.put(x, 31, SLATE.li)
    a.put(47, 23, INK)
    # a rocking arc over the top, arrowheads at both ends: tilt it to steer
    arc = []
    for k in range(121):
        t = math.pi * (1.13 + 0.74 * k / 120)
        p = (int(round(40 + 33 * math.cos(t))), int(round(27 + 24 * math.sin(t))))
        if not arc or arc[-1] != p:
            arc.append(p)
    for i, p in enumerate(arc):
        if a.empty(*p):
            a.put(*p, BLUE.base if 0.2 < i / len(arc) < 0.8 else BLUE.li)
    (lx, ly), (rx, ry) = arc[0], arc[-1]
    a.layer(from_rows(lx - 2, ly, ["xxxxx", ".xxx.", "..x.."], {"x": BLUE.li}))
    a.layer(from_rows(rx - 2, ry, ["xxxxx", ".xxx.", "..x.."], {"x": BLUE.li}))
    for p in arc:
        q = (p[0], p[1] + 1)
        if a.empty(*q):
            a.put(*q, BLUE.sh)
    # a little heart: it likes the attention
    a.layer(from_rows(53, 12, [".x.x.", "xxxxx", "xxxxx", ".xxx.", "..x.."], {"x": ORANGE.base}))
    a.put(54, 12, ORANGE.li); a.put(53, 13, ORANGE.li)
    return a


def devruler():
    a = Art()
    x0, y0, w, h = 3, 20, 74, 20
    ground(a, 40, 45.5, 36, 1.6)
    a.shape(rrect(x0, y0, w, h, 2), GREEN, "slab", thick=2)
    # mm ticks along the top edge
    for i in range(0, 64):
        x = x0 + 3 + i
        n = 5 if i % 10 == 0 else (3 if i % 5 == 0 else 1)
        for k in range(n):
            a.put(x, y0 + 1 + k, INK if k == 0 and n == 5 else GREY.li)
    # footprints: SOIC chip, two resistor pad pairs, a through-hole row, a QFN
    for i in range(4):
        pad2(a, 7 + i * 3, 29); pad2(a, 7 + i * 3, 35)
    a.layer(rect(7, 32, 11, 2, GREEN.sh))   # courtyard between pad rows
    for (px, sz) in ((23, 1), (29, 2)):
        for dy in range(sz + 1):
            for dx in range(sz):
                a.put(px + dx, 31 + dy, GOLD.base); a.put(px + dx + sz + 2, 31 + dy, GOLD.base)
        a.put(px, 31, GOLD.li)
    for i in range(4):
        x = 37 + i * 4
        a.layer(from_rows(x, 30, [".s.", "sHs", ".s."], {"s": GOLD.base, "H": BG_DD}))
        a.put(x + 1, 30, GOLD.li)
    for i in range(4):
        x = 37 + i * 4
        a.layer(from_rows(x, 34, [".s.", "sHs", ".s."], {"s": GOLD.base, "H": BG_DD}))
    # cheat-sheet lines (commands / conversions)
    for y, wl in ((29, 9), (31, 7), (33, 10), (35, 6)):
        for xx in range(55, 55 + wl):
            if (xx - 55) % 4 != 3:
                a.put(xx, y, GREY.li)
    # mounting hole
    a.layer(from_rows(69, 30, [".bb.", "bHHb", "bHHb", ".bb."], {"b": GOLD.base, "H": BG_DD}))
    a.put(70, 30, GOLD.li)
    # a real SOIC chip hovering over its footprint, showing the size match
    chip = rect(7, 8, 11, 6)
    a.layer({p: SCREEN for p in chip})
    for x in range(7, 18):
        a.put(x, 8, SLATE.li)
    a.put(8, 9, GREY.base)
    for i in range(4):
        a.put(7 + i * 3, 7, GREY.li); a.put(8 + i * 3, 7, GREY.base)
        a.put(7 + i * 3, 14, GREY.base); a.put(8 + i * 3, 14, GREY.sh)
    for y in range(16, 27, 2):
        a.put(6, y, GOLD.sh); a.put(18, y, GOLD.sh)
    a.layer(from_rows(10, 16, ["xxxxx", ".xxx.", "..x.."], {"x": GOLD.base}))
    a.put(x0 + 2, y0 + 1, INK)
    return a


def track_run(a, xa, ya, xb, yb, joints, m=ORANGE):
    """A sloped marble track run: 3 px profile (lit lip, face, shadow), with
    peg joints between modules drawn as a darker seam plus a peg dot."""
    cells = {}
    n = abs(xb - xa)
    sx = 1 if xb > xa else -1
    for i in range(n + 1):
        x = xa + i * sx
        y = int(round(ya + (yb - ya) * i / n))
        cells[(x, y)] = m.li; cells[(x, y + 1)] = m.base; cells[(x, y + 2)] = m.sh
    a.layer(cells, outline=True)
    for (x, y), c in cells.items():
        a.put(x, y, c)
    for f in joints:
        x = int(round(xa + (xb - xa) * f))
        y = int(round(ya + (yb - ya) * f))
        a.put(x, y, OUT); a.put(x, y + 1, OUT); a.put(x, y + 2, OUT)
        a.put(x + sx, y + 1, GREY.li)
    return cells


def marbew():
    a = Art()
    ground(a, 40, 46, 36, 1.4)
    a.shape(rect(4, 42, 72, 2), TEAL, "slab", thick=1)
    # pillars first so tracks sit on them
    for (x, ytop) in ((16, 10), (66, 18), (13, 28)):
        a.shape(rect(x - 1, ytop, 3, 42 - ytop), TEAL, "cyl")
    # funnel on top of the tower
    a.shape(polygon([(7, 4), (25, 4), (19, 10), (13, 10)]), TEAL, "cyl")
    a.layer(rect(8, 4, 16, 1, TEAL.li))
    a.layer(rect(10, 5, 12, 1, TEAL.sh))
    # three runs zigzagging down, each built from snap-in modules
    track_run(a, 18, 10, 68, 17, (0.33, 0.66))
    track_run(a, 66, 21, 15, 28, (0.33, 0.66))
    track_run(a, 15, 32, 60, 38, (0.5,))
    # finish bowl
    bowl = polygon([(60, 35), (76, 35), (73, 41), (63, 41)])
    a.shape(bowl, TEAL, "cyl")
    a.layer(rect(61, 35, 14, 1, TEAL.sh))
    ball(a, 68.5, 33.6, 1.6, GREY, glint=False)
    # one module floating above its slot, pegs down, about to snap in
    # (the marble): a 12 mm steel ball rolling down the top run, with speed lines
    mx = 40
    my = 10 + (17 - 10) * (mx - 18) / 50
    ball(a, mx + 0.5, my - 2.2, 2.6, GREY)
    for i, dx in enumerate((-5, -8, -11)):
        yy = int(round(10 + (17 - 10) * (mx + dx - 18) / 50)) - 3
        a.put(mx + dx, yy, GREY.base if i == 0 else GREY.sh)
        a.put(mx + dx - 1, yy, GREY.sh) if i == 0 else None
    # snap-fit callout: a peg dropping into a socket
    a.layer(from_rows(40, 44, [], {}))
    return a


def obsidian():
    a = Art()
    ground(a, 40, 46.5, 34, 1.6)
    body = rrect(5, 23, 70, 19, 2)
    a.shape(body, SLATE, "slab", thick=2)
    OBS = Mat("#141220", "#262236", "#3d3656")
    layout = [
        (26, [4] * 12),
        (30, [6] + [4] * 9 + [6]),
        (34, [8] + [4] * 8 + [9]),
        (38, [5, 5, 5, 24, 5, 5, 5]),
    ]
    hole = (1, 5)
    for r, (y, widths) in enumerate(layout):
        x = 9
        for i, kw in enumerate(widths):
            if (r, i) == hole:
                sx = x
                a.layer(rect(x - 1, y, kw + 2, 3, OUT))
                x += kw + 1
                continue
            accent = (r == 0 and i == 0) or (r == 3 and i == 3)
            for xx in range(x, x + kw):
                last = xx == x + kw - 1
                top = PURPLE.sh if accent else OBS.li
                a.put(xx, y, OBS.base if last else top)
                a.put(xx, y + 1, OBS.sh if last else OBS.base)
                a.put(xx, y + 2, OBS.sh)
            x += kw + 1
    # the bare switch in the empty slot: housing plus purple cross stem
    a.shape(rect(sx, 27, 4, 3), GREY, "slab")
    a.layer({(sx + 1, 28): PURPLE.base, (sx + 2, 28): PURPLE.base, (sx + 1, 27): PURPLE.li, (sx + 2, 29): PURPLE.sh})
    # its keycap lifted off: a glassy obsidian shard with a purple sheen
    kx = sx + 2
    cap = polygon([(kx - 6, 7), (kx + 6, 7), (kx + 8, 17), (kx - 8, 17)])
    a.shape(cap, Mat(OBS.sh, OBS.base, OBS.li), "slab", thick=2)
    for (x, y) in ((kx - 4, 9), (kx - 3, 9), (kx - 2, 9), (kx - 5, 10), (kx - 4, 10), (kx + 2, 13), (kx + 3, 13), (kx + 4, 12), (kx + 3, 12)):
        a.put(x, y, PURPLE.base)
    a.put(kx - 4, 8, PURPLE.li); a.put(kx - 5, 8, INK)
    # drop guide and arrowhead into the slot
    for y in (21, 23):
        a.put(kx, y, GREY.base)
    a.layer(from_rows(kx - 1, 24, ["xxx"], {"x": GREY.base}))
    return a


def pocket_gravity_lab():
    a = Art()
    ground(a, 40, 44.5, 28, 1.6)
    a.shape(rrect(10, 6, 60, 34, 2), GREY, "slab", depth=2)
    sx0, sy0, sw, sh = 22, 10, 36, 25
    recess(a, sx0, sy0, sw, sh, SCREEN, GREY.li)
    cx, cy = 40, 22.5
    # spacetime grid bending down into the well around the star
    for gy in range(sy0 + 2, sy0 + sh, 4):
        for gx in range(sx0 + 2, sx0 + sw, 4):
            dx, dy = gx - cx, gy - cy
            r = math.hypot(dx * 0.8, dy)
            pull = 3.2 / (1 + (r / 6) ** 2)
            x = int(round(gx - dx / max(r, 0.1) * pull * 0.6))
            y = int(round(gy + pull))
            if sx0 <= x < sx0 + sw and sy0 <= y < sy0 + sh:
                a.put(x, y, SLATE.li if r > 8 else PURPLE.sh)
    # orbit with a moon riding it, trail fading behind
    orb = thin(ellipse_pts(cx, cy, 13, 7.5, steps=160, tilt=-0.12))
    k0 = int(len(orb) * 0.30)
    for j in range(1, 22):
        p = orb[(k0 - j) % len(orb)][0]
        a.put(*p, BLUE.li if j < 8 else (BLUE.base if j < 16 else BLUE.sh))
    for j in range(22, len(orb) - 2, 2):
        p = orb[(k0 - j) % len(orb)][0]
        if a.empty(*p) or True:
            a.put(*p, BLUE.sh)
    px, py = orb[k0][0]
    a.shape(disc(px + 0.5, py + 0.5, 2.2), TEAL, "sphere")
    # the star at the bottom of the well
    a.shape(disc(cx, cy, 3.3), GOLD, "sphere")
    a.put(int(cx) - 2, int(cy) - 2, INK)
    # left: a gravity knob with a pointer and a tick arc
    a.shape(disc(16, 17, 3.6), KEY, "sphere")
    a.put(16, 14, INK); a.put(16, 15, INK)
    for (x, y) in ((11, 19), (11, 16), (12, 13), (15, 12), (18, 12)):
        a.put(x, y, GREY.sh)
    a.put(20, 13, ORANGE.base)
    # left: d-pad below the knob
    dpad = from_rows(13, 26, ["..xx..", "..xx..", "xxxxxx", "xxxxxx", "..xx..", "..xx.."], {"x": 1})
    a.shape(dpad, Mat(OUT, SCREEN, GREY.sh), "slab")
    # right: a slider (mass) and two buttons
    for y in range(12, 26):
        a.put(63, y, GREY.sh); a.put(64, y, SLATE.sh)
    a.shape(rect(61, 16, 6, 3), ORANGE, "slab")
    for bx, by in ((60, 29), (64, 31)):
        a.shape(rrect(bx, by, 4, 4, 1), GOLD, "sphere")
        a.put(bx + 1, by + 1, INK)
    a.put(13, 8, BLUE.li); a.put(12, 7, INK)
    return a


def sound_galaxy():
    a = Art()
    stars(a, [(8, 4, "+"), (30, 3, "."), (76, 6, "."), (6, 44, "."), (74, 44, "o"), (46, 44, "."), (28, 40, ".")])
    ground(a, 15, 46.5, 8, 1.2)
    # mic on a short stand, left
    a.shape(rect(14, 24, 3, 20), GREY, "cyl")
    a.shape(rrect(9, 43, 13, 3, 1), GREY, "slab")
    head = from_rows(10, 9, [
        "..ttttt..", ".ttttttt.", "ttttttttt", "ttttttttt", "ttttttttt", "ttttttttt",
        "ttttttttt", "ttttttttt", "ttttttttt", ".ttttttt.", "..ttttt..",
    ], {"t": 1})
    tones = a.shape(head, GREY, "sphere")
    down = {GREY.li: GREY.base, GREY.base: GREY.sh, GREY.sh: GREY.sh}
    for (x, y), c in tones.items():
        if x % 2 == 1 and y % 2 == 0 and 10 <= y <= 18 and (x - 1, y) in tones and (x + 1, y) in tones:
            a.put(x, y, down[c])
    for x in range(10, 19):
        a.put(x, 20, GREY.base if x < 15 else GREY.sh); a.put(x, 21, GREY.sh)
    a.shape(rect(13, 22, 5, 2), GREY, "slab")
    a.put(12, 10, INK)
    # sound waves: arcs leaving the mic that break up into particles
    for i, r in enumerate((6, 10, 14, 18)):
        for k in range(-14, 15):
            t = k / 14 * 0.75
            x = int(round(15 + r * math.cos(t) + 4))
            y = int(round(14.5 + r * 1.15 * math.sin(t)))
            if i < 2:
                a.put(x, y, PURPLE.base if i == 0 else PURPLE.sh)
            elif (k + i) % (2 if i == 2 else 3) == 0:
                a.put(x, y, PURPLE.base if i == 2 else BLUE.base)
    # the galaxy: a gold core and two spiral arms of particles
    gx, gy = 56, 24
    for arm in (0, math.pi):
        for k in range(110):
            f = k / 110
            th = arm + f * 3.3
            r = 2.5 + f * 16
            x = gx + r * math.cos(th) * 1.15
            y = gy + r * math.sin(th) * 0.75
            p = (int(round(x)), int(round(y)))
            if not (0 < p[0] < 79 and 0 < p[1] < 49):
                continue
            if f < 0.35:
                c = GOLD.base if k % 2 else ORANGE.li
            elif f < 0.7:
                c = PURPLE.li if k % 3 else BLUE.li
            else:
                c = PURPLE.base if k % 2 else BLUE.base
            if f < 0.75 or k % 2 == 0:
                a.put(*p, c)
                if 0.15 < f < 0.6:
                    nx, ny = -math.sin(th), math.cos(th)
                    q = (int(round(x + nx * 1.2)), int(round(y + ny * 0.9)))
                    if a.empty(*q):
                        a.put(*q, PURPLE.base if k % 2 else BLUE.base)
            if f < 0.8 and k % 2 == 0:
                q = (p[0], p[1] + 1)
                if a.empty(*q):
                    a.put(*q, PURPLE.sh)
    a.shape(disc(gx + 0.5, gy + 0.5, 2.8), GOLD, "sphere")
    a.put(gx - 1, gy - 1, INK)
    # a few loose particles drifting from the waves into the arms
    for (x, y, c) in ((37, 9, PURPLE.base), (39, 21, BLUE.base), (38, 15, PURPLE.li), (36, 26, BLUE.base),
                      (44, 12, PURPLE.sh), (46, 30, BLUE.sh), (68, 34, PURPLE.base), (72, 14, BLUE.sh), (52, 36, PURPLE.sh), (62, 12, BLUE.base)):
        a.put(x, y, c)
    return a


def particle_physics():
    a = Art()
    stars(a, [(8, 7, "."), (70, 5, "+"), (75, 30, "."), (5, 36, "o"), (22, 45, "."), (60, 46, "."), (38, 3, ".")])
    # a heavy pair circling each other, plus light particles being pulled in
    cx, cy = 40, 24
    def trail(path, m):
        n = len(path)
        for i, p in enumerate(path[:-1]):
            f = i / n
            if f < 0.45:
                if i % 3 == 0:
                    a.put(*p, GREY.sh)
            elif f < 0.75:
                if i % 2 == 0:
                    a.put(*p, m.sh)
            else:
                a.put(*p, m.base if f > 0.88 else m.sh)
    def path_of(fn, n=160):
        out, last = [], None
        for k in range(n):
            p = fn(k / (n - 1))
            p = (int(round(p[0])), int(round(p[1])))
            if p != last:
                out.append(p)
            last = p
        return out
    # inward spirals: particles falling toward the big body
    specs = [(BLUE, 0.3, 26, 1.0), (PURPLE, 2.5, 24, 1.0), (TEAL, 4.4, 25, 1.0)]
    ends = []
    for m, st, r0, s in specs:
        pth = path_of(lambda f: (cx + r0 * (1 - 0.62 * f) * math.cos(st + f * 3.0) * 1.35,
                                 cy + r0 * (1 - 0.62 * f) * math.sin(st + f * 3.0) * 0.75))
        trail(pth, m)
        ends.append((pth[-1], m))
    # a slingshot: one particle whips round the core and flies off
    sl = path_of(lambda f: (cx - 30 + 60 * f, cy + 14 - 30 * (f - 0.5) ** 2 * 4 * 0 - 18 * math.exp(-((f - 0.5) / 0.18) ** 2)))
    trail(sl, ORANGE)
    ends.append((sl[-1], ORANGE))
    core = disc(40.5, 24.5, 4.6)
    a.shape(core, GOLD, "sphere")
    a.put(38, 22, INK)
    for (x, y) in disc(40.5, 24.5, 7.2):
        d = math.hypot(x + 0.5 - 40.5, y + 0.5 - 24.5)
        if d > 6.0 and (x + y) % 2 == 0 and a.empty(x, y):
            a.put(x, y, GOLD.sh)
    for (px, py), m in ends:
        a.shape(rrect(px - 1, py - 1, 4, 4, 1), m, "sphere")
        a.put(px, py, INK)
    return a


def creature(a, x, y, w, h, m, eyes=True, horn=False, patch=None):
    cx = x + w / 2
    cells = set()
    for j in range(h):
        for i in range(w):
            px, py = x + i + 0.5, y + j + 0.5
            top = y + h * 0.55
            if py < top:
                if ((px - cx) / (w / 2)) ** 2 + ((py - top) / (h * 0.55)) ** 2 <= 1.05:
                    cells.add((x + i, y + j))
            elif not (j == h - 1 and i in (0, w - 1)):
                cells.add((x + i, y + j))
    ground(a, cx, y + h + 0.4, w / 2 + 0.5, 1.3)
    if horn:
        for hx in (int(cx) - w // 4 - 1, int(cx) + w // 4):
            a.layer({(hx, y - 1): GOLD.li, (hx + 1, y - 1): GOLD.base, (hx, y - 2): GOLD.li, (hx, y): GOLD.base, (hx + 1, y): GOLD.sh}, outline=True)
    tones = a.shape(cells, m, "sphere", center=(cx, y + h * 0.6), rad=(w / 2 + 0.6, h * 0.62))
    if patch:
        for (dx, dy) in patch:
            p = (x + dx, y + dy)
            if p in tones:
                a.put(*p, PURPLE.base)
    mid = int(cx)
    ey = y + max(2, h // 3)
    gap = max(1, w // 5)
    if w >= 10:
        for ex in (mid - gap - 2, mid + gap):
            a.layer({(ex, ey): INK, (ex + 1, ey): INK, (ex, ey + 1): INK, (ex + 1, ey + 1): OUT})
    else:
        for ex in (mid - 2, mid + 1):
            a.layer({(ex, ey): INK, (ex, ey + 1): OUT})
    a.put(x + 1 + w // 8, y + 1, INK)


def evogen():
    a = Art()
    # tile-map ground strip
    for x in range(2, 78):
        for y in range(40, 45):
            c = GREEN.base if y == 40 else (GREEN.sh if y > 41 else GREEN.base)
            if y == 40 and x % 2 == 0:
                c = GREEN.li
            if x % 8 == 1 and y > 40:
                c = GREEN.sh if y == 41 else "#163a33"
            a.put(x, y, c)
    for x in range(2, 78):
        a.put(x, 45, OUT)
    # generation 1 -> 2 -> 3: each one bigger, each passing its purple trait on
    creature(a, 6, 32, 8, 7, BLUE)
    creature(a, 25, 27, 13, 12, BLUE, patch=[(8, 7), (9, 7), (9, 8)])
    creature(a, 50, 19, 21, 20, BLUE, horn=True, patch=[(13, 11), (14, 11), (15, 11), (14, 12), (15, 12), (16, 12), (15, 13), (6, 15), (7, 15)])
    # arrows between generations
    for (x0, x1, y) in ((16, 22, 33), (40, 47, 30)):
        for x in range(x0, x1):
            a.put(x, y, GREY.base); a.put(x, y + 1, GREY.sh)
        a.layer(from_rows(x1 - 1, y - 2, ["x..", "xx.", "xxx", "xx.", "x.."][0:5], {"x": GREY.li}))
    # generation pips above each one: 1, 2, 3
    for (cx, y, n) in ((10, 27, 1), (31, 21, 2), (60, 11, 3)):
        for i in range(n):
            x = cx - (n - 1) * 2 + i * 4
            a.put(x, y, GOLD.li); a.put(x + 1, y, GOLD.base); a.put(x, y + 1, GOLD.base); a.put(x + 1, y + 1, GOLD.sh)
    a.put(57, 15, OUT) if False else None
    return a


def non_linear_thinkers():
    a = Art()
    ground(a, 40, 46, 36, 1.3)
    a.shape(rect(2, 42, 76, 2), SLATE, "slab", thick=1)
    kid = [
        "..hh........",
        ".hhhh.......",
        ".hhhh.......",
        "c.hh........",
        "c.bb..tttttt",
        "c.bbbbbtttTt",
        "c.bbb.....l.",
        "cssss.....l.",
        "c..s......l.",
        "c..s......l.",
    ]
    def desk(x, ybot, head, dm):
        a.layer(from_rows(x, ybot - 9, kid, {"h": head.base, "b": head.sh, "t": dm.li, "T": dm.base,
                                              "l": dm.sh, "c": dm.sh, "s": dm.sh}))
        a.put(x + 2, ybot - 9, head.li); a.put(x + 1, ybot - 8, head.li)
    for x in range(9, 66, 11):
        desk(x, 31, Mat(SLATE.li, SLATE.li, SLATE.li) if False else Mat(SLATE.sh, SLATE.li, KEY.sh), SLATE)
    for x in range(3, 70, 12):
        desk(x, 41, GOLD if x == 27 else GREY, KEY)
    # one kid's path breaks off the line and wanders up to the bulb
    path, last = [], None
    n = 900
    for k in range(n):
        t = k / n
        th = t * 3 * math.pi
        x = 29 + 29 * t + 5 * math.sin(th)
        y = 30 - 21 * t + 1.5 * (1 - math.cos(th)) * (1 - t)
        p = (int(round(x)), int(round(y)))
        if p != last:
            path.append(p)
        last = p
    for i, (x, y) in enumerate(path):
        if i % 2 == 0 and a.empty(x, y):
            a.put(x, y, ORANGE.li if i / len(path) > 0.5 else ORANGE.base)
    # bulb
    bcx, bcy = 64, 9
    a.shape(disc(bcx, bcy, 4.8, ry=5.2), GOLD, "sphere")
    a.put(bcx - 3, bcy - 3, INK); a.put(bcx - 2, bcy - 3, INK)
    a.layer({(bcx - 2, bcy + 1): ORANGE.base, (bcx - 1, bcy): ORANGE.base, (bcx, bcy + 1): ORANGE.base, (bcx + 1, bcy): ORANGE.base})
    a.shape(rect(bcx - 2, bcy + 5, 5, 3), GREY, "cyl")
    for (x0, y0, dx, dy) in ((bcx, bcy - 7, 0, -1), (bcx - 7, bcy - 4, -1, -1), (bcx + 7, bcy - 4, 1, -1), (bcx - 8, bcy + 1, -1, 0), (bcx + 8, bcy + 1, 1, 0)):
        a.put(x0, y0, GOLD.li); a.put(x0 + dx, y0 + dy, GOLD.base)
    return a


IMAGES = [
    ("starbie-card.webp", starbie),
    ("devruler-card.webp", devruler),
    ("pocket-gravity-lab.webp", pocket_gravity_lab),
    ("marbew.webp", marbew),
    ("obsidian.webp", obsidian),
    ("sound-galaxy.webp", sound_galaxy),
    ("particle-physics.webp", particle_physics),
    ("cjp.webp", cjp),
    ("tapdish.webp", tapdish),
    ("evogen.webp", evogen),
    ("ember.webp", ember),
    ("nonlinearthinkers.webp", non_linear_thinkers),
    ("purge.webp", purge),
]
COPIES = {"starbie-card.webp": "starbie.webp", "devruler-card.webp": "devruler.webp"}


def main():
    paths = []
    for name, fn in IMAGES:
        art = fn()
        paths.append(art.save(name))
        if name in COPIES:
            art.save(COPIES[name])
        cols = {c for c in art.px.values()} | {BG, BG_D}
        print(f"{name}: {len(cols)} colours")
    if "--sheet" in sys.argv:
        cw, ch = 320, 200
        sheet = Image.new("RGB", (cw * 4 + 50, ch * 3 + 40), "#000000")
        for i, p in enumerate(paths):
            im = Image.open(p).convert("RGB").resize((cw, ch), Image.NEAREST)
            sheet.paste(im, (10 + (i % 4) * (cw + 10), 10 + (i // 4) * (ch + 10)))
        sheet.save("/tmp/pixel_sheet.png")
        print("sheet: /tmp/pixel_sheet.png")


if __name__ == "__main__":
    main()
