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
def starbie():
    a = Art()
    cx, cy = 40, 24
    ground(a, 40, 45.5, 20, 2.0)
    pts = []
    for k in range(10):
        ang = -math.pi / 2 + k * math.pi / 5 + 0.04
        r = 21.5 if k % 2 == 0 else 10
        pts.append((cx + r * math.cos(ang) * 1.05, cy + r * math.sin(ang)))
    star = polygon(pts)
    a.shape(star, GREEN, "slab", thick=2)
    # copper traces (lighter green under the mask) from tip pads toward the screen
    tips = []
    for k in range(5):
        ang = -math.pi / 2 + k * 2 * math.pi / 5 + 0.04
        tips.append((int(round(cx + 14 * math.cos(ang) * 1.05)), int(round(cy + 14 * math.sin(ang)))))
    for (x, y) in tips:
        pad2(a, x - 1, y - 1)
    line(a, tips[4][0] + 1, tips[4][1], 32, 19, GREEN.li)
    line(a, 32, 19, 33, 19, GREEN.li)
    line(a, tips[1][0] - 2, tips[1][1] + 1, 48, 25, GREEN.li)
    line(a, tips[2][0], tips[2][1] - 2, 46, 30, GREEN.li)
    line(a, tips[3][0], tips[3][1] - 2, 35, 30, GREEN.li)
    # via holes
    for (x, y) in ((37, 14), (29, 28), (51, 21)):
        a.put(x, y, GOLD.sh)
    # OLED screen with the face, sunk into the board
    recess(a, 34, 20, 13, 9, SCREEN, GREEN.li)
    face = from_rows(35, 21, [
        "...........",
        ".ii.....ii.",
        ".ii.....ii.",
        "...........",
        "....i.i....",
        ".....i.....",
        "...........",
    ], {"i": BLUE.li})
    a.layer(face)
    a.put(45, 21, INK)            # glass glint
    a.put(44, 21, BLUE.sh)
    # two little status LEDs on the side arms
    for (x, y) in ((24, 18), (56, 18)):
        a.put(x, y, BLUE.li)
        for dx, dy in N4:
            a.put(x + dx, y + dy, BLUE.base)
    a.put(40, 5, GREEN.li)        # bright tip of the top arm
    return a


def devruler():
    a = Art()
    x0, y0, w, h = 9, 17, 63, 13
    ground(a, 41, 35.5, 33, 1.8)
    body = rrect(x0, y0, w, h, 2)
    a.shape(body, GREEN, "slab", thick=2)
    # USB-C on the left end
    a.shape(rect(x0 - 3, 21, 3, 6), GREY, "slab")
    a.put(x0 - 3, 23, OUT); a.put(x0 - 3, 24, OUT)
    # tick marks along the top edge (gold silkscreen)
    for i in range(0, 55):
        x = x0 + 3 + i
        n = 5 if i % 10 == 0 else (3 if i % 5 == 0 else (1 if i % 2 == 0 else 0))
        for k in range(n):
            a.put(x, y0 + 1 + k, GOLD.base if k else GOLD.li)
    # IC chip with gold legs
    cxp, cyp = 25, 24
    for i in range(0, 8, 2):
        a.put(cxp + 1 + i, cyp - 1, GOLD.base)
        a.put(cxp + 1 + i, cyp + 4, GOLD.sh)
    a.layer(rect(cxp, cyp, 9, 4, SCREEN))
    for x in range(cxp, cxp + 9):
        a.put(x, cyp, GREY.sh)
    a.put(cxp + 1, cyp + 1, GREY.base)  # pin-1 dot
    # little footprint pads + resistor
    for (px, py) in ((14, 24), (17, 24), (14, 27), (17, 27)):
        a.put(px, py, GOLD.base); a.put(px + 1, py, GOLD.sh)
    pad2(a, 38, 25); pad2(a, 42, 25)
    a.layer(rect(40, 25, 2, 2, SCREEN))
    # traces
    line(a, 34, 26, 37, 26, GREEN.li)
    line(a, 44, 26, 49, 26, GREEN.li)
    line(a, 49, 26, 51, 28, GREEN.li)
    line(a, 19, 25, 24, 25, GREEN.li)
    # glowing status LED
    a.put(54, 26, INK)
    for dx, dy in N4:
        a.put(54 + dx, 26 + dy, GREEN.li)
    # hanging hole: gold ring, see-through middle
    a.layer(from_rows(62, 22, [
        "..lb..",
        ".lbbs.",
        "lbhhbs",
        "bbhHss",
        ".bsss.",
        "..ss..",
    ], {"l": GOLD.li, "b": GOLD.base, "s": GOLD.sh, "h": BG_DD, "H": BG}))
    a.put(x0 + 2, y0 + 1, INK)    # glint on the board corner
    return a


def pocket_gravity_lab():
    a = Art()
    ground(a, 40, 43, 25, 1.8)
    body = rrect(15, 8, 50, 31, 2)
    a.shape(body, GREY, "slab", depth=2)
    # screen
    recess(a, 26, 12, 28, 20, SCREEN, GREY.li)
    for (x, y) in ((28, 14), (50, 16), (31, 29), (47, 29), (36, 13), (52, 26)):
        a.put(x, y, GREY.sh)
    orb = thin(ellipse_pts(40, 22, 10, 5.2, steps=140, tilt=-0.18))
    for i, (p, t) in enumerate(orb):
        if i % 4 != 3:
            a.put(p[0], p[1], BLUE.sh)
    # the sun
    a.layer(from_rows(39, 21, [".g.", "ggg", ".g."], {"g": GOLD.base}))
    a.put(39, 21, GOLD.li); a.put(40, 21, GOLD.li); a.put(41, 23, GOLD.sh)
    a.put(40, 22, GOLD.li)
    # planet with a fading motion trail along the orbit
    k0 = int(len(orb) * 0.37)
    for i, c in ((5, BLUE.sh), (4, BLUE.sh), (3, BLUE.base), (2, BLUE.base)):
        a.put(*orb[(k0 - i * 2) % len(orb)][0], c)
    px, py = orb[k0 % len(orb)][0]
    a.layer({(px, py): BLUE.li, (px + 1, py): BLUE.base, (px, py + 1): BLUE.base, (px + 1, py + 1): BLUE.sh})
    # glass glint top right of the screen
    a.put(51, 13, GREY.li); a.put(52, 13, GREY.li); a.put(52, 14, GREY.base)
    # d-pad
    dpad = from_rows(18, 19, ["..xx..", "..xx..", "xxxxxx", "xxxxxx", "..xx..", "..xx.."], {"x": 1})
    a.shape(dpad, Mat(OUT, SCREEN, GREY.sh), "slab")
    a.put(20, 21, SCREEN); a.put(21, 22, SCREEN)
    # A / B buttons
    for bx, by in ((58, 16), (55, 20)):
        a.shape(rrect(bx, by, 4, 4, 1), GOLD, "sphere")
        a.put(bx + 1, by + 1, INK)
    # start / select
    for x in (55, 59):
        a.put(x, 28, GREY.sh); a.put(x + 1, 28, GREY.sh)
    # speaker grille
    for (x, y) in ((58, 32), (60, 32), (57, 34), (59, 34), (61, 34)):
        a.put(x, y, GREY.sh)
    # power LED
    a.put(18, 12, BLUE.li); a.put(19, 12, BLUE.base)
    a.put(17, 9, INK)
    return a


def marbew():
    a = Art()
    ground(a, 40, 46, 19, 1.6)
    a.shape(rect(25, 40, 30, 3), TEAL, "slab", thick=1)
    # helix track: back half first, then the column, then the front half
    back, front = set(), set()
    n = 600
    for k in range(n):
        t = k / n * 4 * math.pi + 0.3
        y = 13 + k / n * 24
        x = 39.5 + 13 * math.cos(t)
        p = (int(math.floor(x)), int(round(y)))
        if math.sin(t) < 0:
            back.add(p); back.add((p[0], p[1] + 1))
        else:
            front.update({p, (p[0], p[1] + 1), (p[0], p[1] + 2)})
    a.layer({p: ORANGE.sh for p in back}, outline=True)
    a.shape(rect(36, 11, 8, 29), TEAL, "cyl")
    # one more marble waiting in the funnel, half hidden by its lip
    a.shape(disc(41, 4.5, 1.6), GOLD, "sphere")
    a.put(40, 3, GOLD.li)
    a.shape(polygon([(28, 5), (52, 5), (44, 11), (36, 11)]), TEAL, "cyl")
    # the funnel mouth: a lit lip and a dark opening
    a.layer(rect(29, 5, 22, 1, TEAL.li))
    a.layer(rect(31, 6, 18, 1, TEAL.sh))
    a.put(41, 6, GOLD.sh); a.put(40, 6, GOLD.base)
    # front track: lit top lip, base face, shadowed underside
    ft = {}
    for (x, y) in front:
        if (x, y - 1) not in front:
            ft[(x, y)] = ORANGE.li
        elif (x, y + 1) not in front:
            ft[(x, y)] = ORANGE.sh
        else:
            ft[(x, y)] = ORANGE.base
    a.layer(ft, outline=True)
    for (x, y), c in ft.items():
        a.put(x, y, c)
    # marble rolling down the front run, with a dotted motion trail behind it
    mx = 31
    top = min(y for (x, y) in front if x == mx)
    for i, dx in enumerate((4, 6, 8)):
        tt = min(y for (x, y) in front if x == mx + dx)
        a.put(mx + dx, tt - 2 + (1 if i else 0), GOLD.base if i == 0 else GOLD.sh)
    ball(a, mx + 0.5, top - 2.0, 2.4, GOLD)
    a.put(37, 13, TEAL.li)
    return a


def obsidian():
    a = Art()
    ground(a, 40, 41.5, 31, 1.8)
    body = rrect(9, 14, 62, 23, 2)
    a.shape(body, SLATE, "slab", thick=2)
    layout = [
        (18, [4] * 11),
        (22, [6] + [4] * 8 + [7]),
        (26, [8] + [4] * 7 + [10]),
        (30, [5, 5, 4, 25, 5, 5]),
    ]
    for r, (y, widths) in enumerate(layout):
        x = 13
        for i, kw in enumerate(widths):
            accent = (r == 0 and i == 0) or (r == 2 and i == len(widths) - 1)
            pressed = (r == 1 and i == 5)
            m = PURPLE if accent else KEY
            for xx in range(x, x + kw):
                last = xx == x + kw - 1
                if pressed:
                    a.put(xx, y, SLATE.sh)
                    a.put(xx, y + 1, m.base)
                else:
                    a.put(xx, y, m.base if last else m.li)
                    a.put(xx, y + 1, m.sh if last else m.base)
                a.put(xx, y + 2, m.sh)
            x += kw + 1
    a.put(13, 18, INK)              # glint on the purple Esc key
    # status LED
    a.put(66, 16, PURPLE.li); a.put(65, 16, PURPLE.base); a.put(67, 16, PURPLE.base)
    return a


def sound_galaxy():
    a = Art()
    stars(a, [(9, 7, "+"), (68, 9, "."), (14, 40, "."), (72, 38, "o"), (22, 5, "."), (60, 4, "."), (6, 26, "o"), (75, 22, ".")])
    ground(a, 40, 46.5, 13, 1.4)
    orbit = ellipse_pts(40, 23, 22, 6.5, steps=220, tilt=-0.2)
    for (p, t) in orbit:
        if math.sin(t) < 0 and int(t * 9) % 2 == 0:
            a.put(p[0], p[1], PURPLE.sh)
    # stand and base
    a.shape(rect(39, 21, 3, 21), GREY, "cyl")
    a.shape(rrect(31, 41, 19, 3, 1), GREY, "slab", thick=1)
    # clamp ring on the neck
    a.shape(rrect(37, 25, 7, 3, 1), GREY, "slab")
    # mic head (capsule), round shading with grille holes one step darker
    head = from_rows(34, 6, [
        "...ttttt...",
        ".ttttttttt.",
        ".ttttttttt.",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        "ttttttttttt",
        ".ttttttttt.",
        ".ttttttttt.",
        "..ttttttt..",
        "....ttt....",
    ], {"t": 1})
    tones = a.shape(head, GREY, "sphere", center=(39.5, 12.5), rad=(5.8, 7.6))
    down = {GREY.li: GREY.base, GREY.base: GREY.sh, GREY.sh: GREY.sh}
    for (x, y), c in tones.items():
        if x % 2 == 1 and y % 2 == 0 and 7 <= y <= 16 and (x - 1, y) in tones and (x + 1, y) in tones:
            a.put(x, y, down[c])
    # collar band
    for x in range(34, 45):
        a.put(x, 17, GREY.base if x < 41 else GREY.sh)
        a.put(x, 18, GREY.sh)
    a.put(37, 8, INK)
    # orbit in front
    for (p, t) in orbit:
        if math.sin(t) >= 0 and int(t * 9) % 2 == 0 and a.empty(*p):
            a.put(p[0], p[1], PURPLE.base)
    # sound "planets" riding the orbit, each with a short trail
    L = len(orbit)
    for f, m in ((0.62, GOLD), (0.16, GOLD)):
        k = int(f * L)
        (px, py), _ = orbit[k]
        for i, c in ((3, m.sh), (6, PURPLE.sh)):
            q = orbit[(k + i * 2) % len(orbit)][0]
            if a.empty(*q):
                a.put(q[0], q[1], c)
        a.shape(rrect(px - 1, py - 1, 4, 4, 1), m, "sphere")
        a.put(px, py, INK)
    q = orbit[int(0.4 * L)][0]
    a.layer({q: PURPLE.li}, outline=True)
    return a


def particle_physics():
    a = Art()
    stars(a, [(8, 8, "."), (70, 6, "+"), (74, 30, "."), (5, 34, "o"), (24, 44, "."), (58, 45, "."), (40, 3, ".")])
    ground(a, 40, 45.5, 10, 1.2)
    cx, cy = 40, 24
    specs = [(BLUE, 0.2, 22), (PURPLE, 2.3, 20), (BLUE, 4.2, 21), (PURPLE, 5.4, 14)]
    for m, start, r0 in specs:
        last, path = None, []
        for k in range(64):
            f = k / 64
            ang = start + f * 2.4
            r = r0 * (1 - 0.55 * f)
            p = (int(round(cx + r * math.cos(ang) * 1.4)), int(round(cy + r * math.sin(ang) * 0.9)))
            if p != last:
                path.append(p)
            last = p
        n = len(path)
        for i, p in enumerate(path[:-2]):
            f = i / n
            if f < 0.55:
                if i % 4 == 0:
                    a.put(p[0], p[1], GREY.sh)
            elif f < 0.8:
                if i % 2 == 0:
                    a.put(p[0], p[1], m.sh)
            else:
                a.put(p[0], p[1], m.sh if i % 2 else m.base)
        px, py = path[-1]
        a.shape(rrect(px - 1, py - 1, 4, 4, 1), m, "sphere")
        a.put(px, py, INK)
    core = from_rows(36, 20, ["..xxxxx..", ".xxxxxxx.", "xxxxxxxxx", "xxxxxxxxx", "xxxxxxxxx",
                              "xxxxxxxxx", "xxxxxxxxx", ".xxxxxxx.", "..xxxxx.."], {"x": 1})
    a.shape(core, GOLD, "sphere")
    a.put(38, 22, INK)
    # soft glow ring around the core (dithered, only on empty background)
    for (x, y) in disc(40.5, 24.5, 7.4):
        d = math.hypot(x + 0.5 - 40.5, y + 0.5 - 24.5)
        if d > 6.4 and (x + y) % 2 == 0 and a.empty(x, y):
            a.put(x, y, GOLD.sh)
    return a


def cjp():
    a = Art()
    ground(a, 40, 47, 15, 1.4)
    # antennae
    for p in ((37, 9), (36, 8), (35, 7), (34, 6), (33, 5), (32, 5), (31, 4), (30, 4), (29, 5)):
        a.put(*p, ROACH.sh)
    for p in ((43, 9), (44, 8), (45, 7), (46, 6), (47, 6), (48, 5), (49, 4), (50, 4), (51, 5)):
        a.put(*p, ROACH.sh)
    a.put(29, 5, ROACH.base); a.put(51, 5, ROACH.base)
    # wings, each shaded as its own glossy shell
    lw = from_rows(31, 17, [
        "....rrrrr",
        "..rrrrrrr",
        ".rrrrrrrr",
        ".rrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
        "rrrrrrrrr",
    ], {"r": 1})
    rw = {(80 - 1 - x, y): 1 for (x, y) in lw}
    a.shape(lw, ROACH, "sphere", center=(36, 22), rad=(6, 9))
    a.shape(rw, ROACH, "sphere", center=(45, 22), rad=(6, 9))
    line(a, 40, 17, 40, 31, OUT)
    line(a, 39, 17, 39, 31, OUT)
    a.put(33, 20, INK); a.put(34, 21, ROACH.li); a.put(34, 19, ROACH.li)  # wing shine
    # head
    head = from_rows(34, 10, [
        "..hhhhhhhh..",
        ".hhhhhhhhhh.",
        "hhhhhhhhhhhh",
        "hhhhhhhhhhhh",
        "hhhhhhhhhhhh",
        "hhhhhhhhhhhh",
        ".hhhhhhhhhh.",
    ], {"h": 1})
    a.shape(head, ROACH, "sphere")
    for ex in (35, 42):
        a.layer({(ex, 12): INK, (ex + 1, 12): INK, (ex, 13): INK, (ex + 1, 13): OUT})
    a.layer({(38, 14): OUT, (39, 15): OUT, (40, 15): OUT, (41, 14): OUT})  # smile
    # podium
    pod = polygon([(26, 32), (54, 32), (50, 47), (30, 47)])
    a.shape(pod, GREY, "slab", depth=1)
    a.shape(rect(24, 30, 32, 3), GREY, "slab", thick=1)
    # party emblem on the front
    emblem = from_rows(37, 37, ["...i...", "..iii..", ".iiiii.", "iiiiiii", ".ii.ii."], {"i": INK})
    a.layer(emblem)
    for (x, y) in ((37, 40), (38, 41), (41, 41), (43, 40)):
        a.put(x, y, GREY.base)
    # microphone on a gooseneck, aimed at the speaker
    for (x, y) in ((50, 29), (50, 28), (49, 27), (49, 26), (48, 25)):
        a.put(x, y, GREY.base); a.put(x + 1, y, OUT)
    a.layer({(46, 22): GREY.li, (47, 22): GREY.base, (46, 23): GREY.base, (47, 23): GREY.sh,
             (46, 24): GREY.sh, (47, 24): GREY.sh}, outline=True)
    a.put(47, 25, OUT)
    # hands gripping the lectern
    for hx, rows in ((26, [".xx", "xxx"]), (52, ["xx.", "xxx"])):
        a.shape(from_rows(hx, 28, rows, {"x": 1}), ROACH, "slab")
    return a


def tapdish():
    a = Art()
    ground(a, 40, 47.5, 30, 1.4)
    tray = polygon([(9, 37), (71, 37), (67, 44), (13, 44)])
    a.shape(tray, PURPLE, "slab", thick=1)
    a.layer(rect(14, 42, 52, 1, PURPLE.sh))
    # burger, built bottom up
    a.shape(rrect(15, 31, 22, 4, 1), ORANGE, "slab")
    patty = rect(14, 28, 24, 3, ROACH.base)
    for x in range(14, 38):
        patty[(x, 30)] = ORANGE.sh
        if x % 3 == 1:
            patty[(x, 29)] = ORANGE.sh
    a.layer(patty, outline=True)
    cheese = {**rect(15, 27, 22, 1, GOLD.base), (16, 28): GOLD.base, (23, 28): GOLD.base,
              (24, 28): GOLD.base, (31, 28): GOLD.base, (24, 29): GOLD.base}
    for x in range(15, 21):
        cheese[(x, 27)] = GOLD.li
    a.layer(cheese)
    dome = disc(26, 27, 12, ry=11)
    dome = {p for p in dome if p[1] <= 26}
    a.shape(dome, ORANGE, "sphere", center=(26, 23), rad=(13, 9))
    for (x, y) in ((20, 19), (25, 18), (30, 19), (22, 22), (28, 22), (33, 22), (18, 23)):
        a.put(x, y, ORANGE.li); a.put(x + 1, y, ORANGE.li)
    a.put(19, 18, INK)
    # steam wisps rising off the hot bun: dense and bright low, thin and dim higher up
    for bx, top in ((22, 6), (29, 8)):
        for y in range(top, 15):
            x = bx + int(round(math.sin(y * 0.7 + bx) * 1.2))
            if y >= 11:
                a.put(x, y, INK)
            elif y % 2 == 0:
                a.put(x, y, GREY.sh)
    # cup
    cup = polygon([(45, 16), (61, 16), (59, 37), (47, 37)])
    a.shape(cup, BLUE, "cyl")
    a.layer({(x, 36): BLUE.sh for x in range(47, 59)})
    band = {(x, y): (PURPLE.li if y == 24 else PURPLE.base) for (x, y) in cup if 24 <= y <= 27}
    for (x, y) in list(band):
        if (x + 1, y) not in cup:
            band[(x, y)] = PURPLE.sh
    a.layer(band)
    a.shape(rrect(44, 13, 18, 3, 1), BLUE, "slab")
    # straw
    straw = {}
    for k, (x, y) in enumerate([(52, 12), (52, 11), (53, 10), (53, 9), (54, 8), (54, 7), (55, 6), (55, 5), (56, 4)]):
        straw[(x, y)] = GOLD.li
        straw[(x + 1, y)] = GOLD.base if k % 3 else ORANGE.base
    a.layer(straw, outline=True)
    # glint and condensation drop on the cup
    for y in range(18, 23):
        a.put(47, y, INK)
    a.put(48, 30, BLUE.li); a.put(48, 31, BLUE.li)
    return a


def blob(a, x, y, m, w=10):
    """A slime: domed top, flat-ish bottom, round shading, two eyes, one glint."""
    hgt = 8 if w == 10 else 9
    cx = x + w / 2
    cells = set()
    for j in range(hgt):
        for i in range(w):
            px, py = x + i + 0.5, y + j + 0.5
            if j < hgt - 3:
                if ((px - cx) / (w / 2)) ** 2 + ((py - (y + hgt - 3)) / (hgt - 3)) ** 2 <= 1.05:
                    cells.add((x + i, y + j))
            else:
                if not (j == hgt - 1 and i in (0, w - 1)):
                    cells.add((x + i, y + j))
    ground(a, cx, y + hgt + 0.4, w / 2 + 0.5, 1.4)
    a.shape(cells, m, "sphere", center=(cx, y + hgt * 0.62), rad=(w / 2 + 0.6, hgt * 0.62))
    mid = int(cx)
    for ex in (mid - 3, mid + 1):
        a.layer({(ex, y + 3): INK, (ex + 1, y + 3): INK, (ex, y + 4): INK, (ex + 1, y + 4): OUT})
    a.put(x + 2, y + 1, INK)


def evogen():
    a = Art()
    # family tree lines (drawn first so the blobs sit on top)
    tl = BLUE.sh
    line(a, 40, 16, 40, 22, tl)
    line(a, 19, 22, 61, 22, tl)
    line(a, 19, 22, 19, 28, tl)
    line(a, 40, 22, 40, 28, tl)
    line(a, 61, 22, 61, 28, tl)
    for x in (19, 40, 61):
        a.put(x, 22, BLUE.base)
    a.put(40, 22, BLUE.li)
    blob(a, 33, 7, BLUE, w=14)
    blob(a, 14, 29, BLUE)
    blob(a, 35, 29, PURPLE)
    blob(a, 56, 29, BLUE)
    # the third kid picked up a purple patch
    for p in ((63, 33), (64, 33), (64, 34), (60, 35)):
        a.put(*p, PURPLE.base)
    a.put(63, 34, PURPLE.sh)
    a.put(43, 13, PURPLE.base); a.put(44, 13, PURPLE.sh)  # parent carries a hint of it
    # sparkle over the mutant
    for (x, y, c) in ((47, 26, PURPLE.li), (46, 26, PURPLE.base), (48, 26, PURPLE.base),
                      (47, 25, PURPLE.base), (47, 27, PURPLE.base)):
        a.put(x, y, c)
    return a


def edge_dist(cells):
    """Steps from each cell to the outside of the shape (1 = on the edge)."""
    dist, front = {}, []
    for (x, y) in cells:
        if any((x + dx, y + dy) not in cells for dx, dy in N4):
            dist[(x, y)] = 1; front.append((x, y))
    k = 1
    while front:
        k += 1
        nxt = []
        for (x, y) in front:
            for dx, dy in N4:
                n = (x + dx, y + dy)
                if n in cells and n not in dist:
                    dist[n] = k; nxt.append(n)
        front = nxt
    return dist


def ember():
    a = Art()
    ground(a, 33.5, 37.2, 12, 1.4)
    ground(a, 61, 44, 11, 1.2)
    flame = set(from_rows(22, 7, [
        ".........o..............",
        ".........oo.............",
        "........ooo.............",
        "........oooo............",
        ".......ooooo............",
        ".......oooooo...........",
        "......ooooooo.......o...",
        "......oooooooo.....oo...",
        ".....ooooooooo....ooo...",
        ".....oooooooooo..oooo...",
        "....ooooooooooo.ooooo...",
        "....oooooooooooooooo....",
        "...ooooooooooooooooo....",
        "...oooooooooooooooooo...",
        "..ooooooooooooooooooo...",
        "..oooooooooooooooooooo..",
        ".ooooooooooooooooooooo..",
        ".oooooooooooooooooooooo.",
        ".oooooooooooooooooooooo.",
        ".oooooooooooooooooooooo.",
        ".oooooooooooooooooooooo.",
        ".oooooooooooooooooooooo.",
        "..oooooooooooooooooooo..",
        "..oooooooooooooooooooo..",
        "...oooooooooooooooooo...",
        "....oooooooooooooooo....",
        "......oooooooooooo......",
        "........oooooooo........",
    ], {"o": 1}))
    dist = edge_dist(flame)
    hx, hy = 33.5, 27.5
    tones = {}
    for (x, y) in flame:
        e = dist[(x, y)]
        d = math.hypot((x + 0.5 - hx) / 7.5, (y + 0.5 - hy) / 9.5)
        right = (x + 1, y) not in flame or (x, y + 1) not in flame or (x + 2, y) not in flame
        if d < 0.66 and e > 2:
            t = GOLD.li if d < 0.42 else GOLD.base
        elif d < 0.9 and e > 2:
            t = ORANGE.li
        elif e <= 2 and (right or (x, y + 2) not in flame) and x + 0.5 > hx - 6:
            t = ORANGE.sh
        else:
            t = ORANGE.base
        tones[(x, y)] = t
    tones = despeckle(tones)
    for (x, y) in flame:
        for dx, dy in N4:
            o = (x + dx, y + dy)
            if o not in flame:
                lit = (o[0] + 1, o[1]) in flame or (o[0], o[1] + 1) in flame
                dark = (o[0] - 1, o[1]) in flame or (o[0], o[1] - 1) in flame
                a.put(*o, ORANGE.sh if lit and not dark else OUT)
    a.layer(tones)
    # play triangle cut out of the core
    tri = {}
    for y in range(23, 33):
        span = 5.0 - abs(y - 27.5)
        for x in range(31, 31 + int(round(span * 1.3)) + 1):
            tri[(x, y)] = OUT
    a.layer(tri)
    # embers drifting up off the tips
    for (x, y, c) in ((28, 4, ORANGE.li), (35, 2, GOLD.base), (25, 10, ORANGE.base), (44, 6, ORANGE.li), (40, 9, GOLD.li)):
        a.put(x, y, c)
    a.put(28, 17, INK)
    # equalizer bars with floating peak caps
    for i, hgt in enumerate((6, 11, 8, 14, 5)):
        x = 52 + i * 4
        m = GOLD if i % 2 else ORANGE
        a.shape(rect(x, 42 - hgt, 3, hgt), m, "cyl")
        a.put(x, 42 - hgt - 3, m.li); a.put(x + 1, 42 - hgt - 3, m.base); a.put(x + 2, 42 - hgt - 3, m.sh)
    # music notes
    note = from_rows(56, 4, [
        "...xxxxxx",
        "...x....x",
        "...x....x",
        "...x....x",
        ".xxx..xxx",
        "xxxx.xxxx",
        ".xx...xx.",
    ], {"x": 1})
    a.shape(note, GREY, "slab")
    a.shape(from_rows(10, 11, ["..x..", "..xx.", "..x.x", "..x..", ".xx..", "xxx..", "xx..."], {"x": 1}), GREY, "slab")
    return a


def non_linear_thinkers():
    a = Art()
    ground(a, 40, 44.5, 34, 1.5)
    # the straight track: one rail, one direction
    a.shape(rect(6, 38, 68, 2), SLATE, "slab", thick=1)
    for x in range(8, 72, 4):
        a.put(x, 38, KEY.li)
    # identical grey blocks marching along it, one gap where a thinker jumped off
    gap = 33
    for x in (8, 18, 28, 38, 48, 58):
        if x == gap - 5:
            continue
        a.shape(rrect(x, 31, 6, 6, 1), GREY, "slab", depth=1)
        a.put(x + 1, 32, INK) if x == 8 else None
    # outline of the empty slot, dotted
    for i in range(6):
        if i % 2 == 0:
            a.put(28 + i, 31, GREY.sh); a.put(28 + i, 36, GREY.sh)
            a.put(28, 31 + i, GREY.sh); a.put(33, 31 + i, GREY.sh)
    # arrow at the end of the rail
    a.shape(from_rows(67, 31, ["x..", "xx.", "xxx", "xx.", "x.."], {"x": 1}), KEY, "slab")
    # the winding path: up out of the slot, two loops, then to the bulb
    path, last = [], None
    n = 1400
    for k in range(n):
        t = k / n
        th = t * 4 * math.pi
        x = 31 + 22 * t - 5.5 * math.sin(th)
        y = 26.5 - 13 * t - 4.2 * (1 - math.cos(th))
        p = (int(round(x)), int(round(y)))
        if p != last:
            path.append(p)
        last = p
    m = len(path)
    for i, (x, y) in enumerate(path):
        f = i / m
        if f < 0.06:
            continue
        if i % 2 == 0 and a.empty(x, y):
            a.put(x, y, PURPLE.sh if f < 0.5 else PURPLE.base)
    # side quests branching off the path, each ending in a little idea dot
    for (i, dx, dy, mat) in ((0.40, -1, -1, BLUE), (0.66, 1, 1, TEAL), (0.88, -1, -1, BLUE)):
        x, y = path[int(i * m)]
        for s in range(1, 5):
            if s % 2:
                a.put(x + dx * s, y + dy * s, mat.sh)
        a.shape(rrect(x + dx * 6 - 1, y + dy * 6 - 1, 3, 3, 1), mat, "sphere")
    # the thinker: a gold ball partway along the path
    bx, by = path[int(0.03 * m)]
    ball(a, bx + 0.5, by + 0.5, 2.4, GOLD)
    # the bulb it is heading to
    ex, ey = path[-1]
    cx, cy = 61, 11
    bulb = disc(cx, cy, 5.2, ry=5.6)
    a.shape(bulb, GOLD, "sphere")
    a.put(cx - 3, cy - 3, INK); a.put(cx - 2, cy - 3, INK); a.put(cx - 3, cy - 2, INK)
    # filament
    a.layer({(59, 12): ORANGE.base, (60, 11): ORANGE.base, (61, 12): ORANGE.base, (62, 11): ORANGE.base, (63, 12): ORANGE.base})
    a.shape(rect(58, 17, 6, 3), GREY, "cyl")
    for x in range(58, 64):
        a.put(x, 18, GREY.sh)
    a.shape(rect(59, 20, 4, 1), SLATE, "flat")
    # rays
    for (x0, y0, dx, dy) in ((61, 2, 0, -1), (53, 6, -1, -1), (69, 6, 1, -1), (51, 12, -1, 0), (71, 12, 1, 0)):
        a.put(x0, y0, GOLD.li); a.put(x0 + dx, y0 + dy, GOLD.base)
    return a


def purge():
    a = Art()
    ground(a, 25, 44.5, 19, 1.4)
    ground(a, 63, 44.5, 10, 1.3)
    # monitor on a stand
    a.shape(rect(21, 33, 8, 7), KEY, "cyl")
    a.shape(rrect(14, 40, 22, 3, 1), SLATE, "slab", thick=1)
    a.shape(rrect(4, 5, 42, 29, 2), SLATE, "slab", thick=1)
    recess(a, 7, 8, 36, 22, SCREEN, SLATE.li)
    # terminal: prompt, one bar per drive showing space freed, then the total
    a.layer(from_rows(9, 10, ["x.x...", "x....x", "x.x..x"], {"x": GREY.base}))
    for x in range(16, 30, 2):
        a.put(x, 11, GREY.sh)
    for row, (w, m) in enumerate(((22, TEAL), (14, TEAL), (8, TEAL))):
        y = 15 + row * 4
        a.layer(from_rows(9, y, ["xx", "x.", "xx"], {"x": GREY.li}))
        a.put(12, y + 1, GREY.li)
        for x in range(14, 14 + w):
            a.put(x, y, m.li if x < 14 + w // 2 else m.base)
            a.put(x, y + 1, m.base if x < 14 + w // 2 else m.sh)
        for x in range(14 + w, 37):
            if x % 2 == 0:
                a.put(x, y + 1, SLATE.li)
    for x in range(9, 31):
        a.put(x, 27, GOLD.li if x < 20 else GOLD.base)
    a.put(32, 27, INK); a.put(33, 27, INK)
    # glare in the top-left of the glass
    for k in range(3):
        a.put(38 + k, 9 + k, SLATE.base)
    # power LED
    a.put(41, 32, GREEN.li)
    # recycle bin with its lid tipped open
    bin_ = polygon([(54, 26), (72, 26), (70, 44), (56, 44)])
    a.shape(bin_, GREY, "cyl")
    for x in (58, 63, 68):
        for y in range(29, 42):
            a.put(x, y, GREY.sh)
    a.layer({(x, 43): GREY.sh for x in range(57, 70)})
    arrows = from_rows(60, 31, [
        "..xxx..",
        ".x...x.",
        "xx...x.",
        ".....xx",
        "x......",
        "x...x..",
        ".xxx...",
    ], {"x": GREEN.base})
    for p in arrows:
        a.layer({p: GREEN.li if p[1] < 34 else GREEN.base})
    lid = polygon([(53, 22), (70, 17), (71, 19), (54, 25)])
    a.shape(lid, GREY, "slab")
    a.shape(rect(60, 18, 4, 2), KEY, "slab")
    # junk files arcing from the screen into the bin, trailing dots behind them
    files = ((47, 10, ORANGE), (54, 6, PURPLE), (62, 7, GOLD), (67, 13, ORANGE))
    for (x, y, m) in files:
        a.shape(from_rows(x, y, ["xx.", "xxx", "xxx", "xxx"], {"x": 1}), m, "slab")
        a.put(x + 2, y, m.sh)
    for (x, y) in ((44, 14), (45, 12), (50, 8), (52, 7), (58, 6), (60, 6), (66, 10)):
        if a.empty(x, y):
            a.put(x, y, GREY.sh)
    # sparkles: a freshly cleaned drive
    for (x, y) in ((2, 3), (49, 30), (75, 24)):
        for dx, dy in N4:
            if a.empty(x + dx, y + dy):
                a.put(x + dx, y + dy, GREY.sh)
        a.put(x, y, INK)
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
