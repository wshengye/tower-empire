"""Milestone 10 kids: a primary school, an after-school club and a playground.

Rooms use the frame of rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back
from the open front, z in [0, 3.7]. tower_school and kids_club are indoor rooms with the
usual shell (side walls, ceiling, painted back wall); playground is open-air like
dog_run (rooms_pets.py) and pocket_park (rooms_outdoor.py): no ceiling, no back or side
walls and no backdrop, a low fence (under 1 m) all round, and two lamp posts that top out at
exactly 3.7 m so the size check sees the full height. No text, letters, numbers or logos
anywhere: the children's pictures, the boards and the wall murals are plain shapes (suns,
houses, flowers, stars, dots). Kids are drawn at 0.6 scale (KID_SCALE in verify_assets.py)
and their furniture is sized for that, like daycare in rooms_wellness.py (chair seats at
0.28 m, desks and tables at 0.5 m).

    tower_school  (12 tiles) two classrooms either side of a glass-topped partition. In
                  each one a mobile whiteboard of drawings stands at the LEFT end, facing
                  +X but turned 40 deg toward the camera (like the open-air cinema's
                  screen), and the pupils' desks sit in two staggered rows, each desk aimed
                  at the board, so the pupils are seen side-on rather than from behind. A
                  teacher's desk with an apple (and a globe in the left room), tray units
                  under pinboards of children's paintings, a blank-faced clock, an abstract
                  map, coat pegs with coats and backpacks on the left wall by the entrance,
                  an easel, and a reading corner at the right end: a rug, low bookcases, a
                  face-out picture-book rack, floor cushions and a beanbag
    kids_club     (6 tiles) after-school and holiday club: a games nook at the back left (a
                  low TV unit angled toward the beanbags and the camera, a console), a long
                  craft table with little chairs, paper, paint pots and crayons, a toy
                  cubby unit under a washing line of paintings, a soft-play corner on foam
                  mats (a ball pit, foam blocks, steps up to a platform with a foam slide),
                  coat hooks and a shoe bench by the entrance, a bright wall mural
    playground    (8 tiles, open-air: street level or a roof terrace) rubber safety surface
                  in green with blue and red play zones and a hopscotch of plain squares, a
                  rainbow-barred fence with a gate at the front, a swing frame with three
                  seats, a climbing tower (a climbing wall up the left, a step deck in
                  front, a pitched roof) with a slide down to the right, an arch climber,
                  two spring riders, a sandpit with a sandcastle, bucket and spade, two
                  benches, two trees in round planters, two lamp posts and a litter bin

Anchor tags (b.anchor, see rooms.py for the types; tag KID = a 0.6-scale child):
    tower_school  seat KID (pupils at their desks, plus one on the reading-corner beanbag),
                  stand KID (at a board, at the coat pegs, at the bookcases), staff teacher
                  (beside each board, facing the class), stand parent (by the coat pegs at
                  the entrance)
    kids_club     seat KID (craft table, beanbags in the games nook), stand KID (soft play,
                  on the mats and the platform), staff carer (behind the craft table),
                  stand parent (by the coat hooks at the entrance)
    playground    stand KID (on the tower deck and step deck, by the slide, the swings, the
                  spring riders and the arch climber), seat KID (on two swings and on the
                  sandpit's back edge), seat bench (parents), stand parent (pushing a swing,
                  watching the sandpit)
"""

import math

from . import materials
from .props import clip_poly, desk, pendant, plant, side_chair
from .rooms import BACK, CEIL, D, H, WALL, panel_grid, shell
from .rooms_destinations import _garden_bench, _tree
from .rooms_outdoor import BEAN_HIP, _bean_bag, _lamp_post, _setup
from .rooms_pets import _decal, _ellipse, _strip
from .rooms_retail import book_row
from .rooms_wellness import HIP_KID_CHAIR, _star

R = materials.register
# --- tower school -----------------------------------------------------------------------
R("sc_floor", "#D9CDB6", 0.55)            # warm lino
R("sc_wall", "#F4EEE2", 0.85)             # cream side walls, partition base
R("sc_back", "#A9D3E7", 0.85)             # sky-blue back wall
R("sc_cork", "#C99B68", 0.95)             # pinboards
R("sc_rug", "#6DB5A6", 1.0)               # reading-corner rug
R("sc_red", "#E04A3F", 0.55)
R("sc_blue", "#3C7DD0", 0.55)
R("sc_yellow", "#F5C433", 0.55)
R("sc_green", "#58B05A", 0.55)
R("sc_orange", "#F08A35", 0.55)
# --- kids' club -------------------------------------------------------------------------
R("kc_floor", "#E8DCC5", 0.6)
R("kc_wall", "#FFF3D9", 0.85)
R("kc_back", "#55C2C5", 0.8)              # turquoise back wall with the mural
R("kc_red", "#EF5B4E", 0.5)
R("kc_blue", "#4B8FE2", 0.5)
R("kc_yellow", "#FFD23F", 0.5)
R("kc_green", "#6CC24A", 0.5)
R("kc_pink", "#F48FB6", 0.5)
R("kc_purple", "#9A6FD8", 0.5)
# --- playground -------------------------------------------------------------------------
R("pg_rubber", "#5E9E58", 0.95)           # wet-pour safety surface
R("pg_rubber_blue", "#4C8CCB", 0.95)      # play zones
R("pg_rubber_red", "#C9604A", 0.95)
R("pg_red", "#DB4B3B", 0.45)              # equipment
R("pg_blue", "#2F73C2", 0.45)
R("pg_yellow", "#F4C22F", 0.45)
R("pg_green", "#2F7D4F", 0.5)             # fence rails, posts, frames
R("pg_sand", "#E3CC93", 1.0)

SC_COLS = ("sc_red", "sc_blue", "sc_yellow", "sc_green", "sc_orange")
KC_COLS = ("kc_red", "kc_blue", "kc_yellow", "kc_green", "kc_pink", "kc_purple")
PG_BARS = ("pg_red", "pg_yellow", "pg_blue")
KID_BEAN = 0.6                            # the kids' beanbag is the cinema's scaled down
HIP_KID_BEAN = tuple(v * KID_BEAN for v in BEAN_HIP)


def _kid_chair(b, color, legs="oak_light"):
    """Kid's chair facing -Y, seat top 0.28 (hips at HIP_KID_CHAIR): daycare's chair with
    plain square legs to save triangles."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(legs, sx * 0.12 - 0.015, sy * 0.12 - 0.015, 0.0, sx * 0.12 + 0.015, sy * 0.12 + 0.015, 0.25,
                  bevel=0)
    b.box(color, -0.15, -0.15, 0.25, 0.15, 0.15, 0.28, bevel=0.012)
    b.box(color, -0.14, 0.115, 0.3, 0.14, 0.145, 0.52, bevel=0.014)
    for sx in (-1, 1):
        b.box(legs, sx * 0.12 - 0.012, 0.118, 0.28, sx * 0.12 + 0.012, 0.142, 0.32, bevel=0)


def _face(x, y, tx, ty):
    """rz (= the game yaw) that turns a prop at (x, y), front -Y, toward (tx, ty)."""
    return math.degrees(math.atan2(tx - x, -(ty - y)))


def _rect(x0, z0, x1, z1):
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def _flat(b, mat, pts, z):
    """Flat polygon on the floor at height z, (x, y) points counter-clockwise from above."""
    b.poly(mat, [(x, y, z) for (x, y) in pts])


def _round_rect(x0, y0, x1, y1, r, n=4):
    """Rounded rectangle (x, y), counter-clockwise from above."""
    pts = []
    for (cx, cy, a0) in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


# =====================================================================
# children's pictures (shared by the school and the club)
# =====================================================================
def _picture(b, kind, cx, cz, w, h, y, cols, paper="paint_white"):
    """A child's painting on a sheet facing -Y with its face at depth y: one plain picture
    (0 sun over a hill, 1 house, 2 flower, 3 tree, 4 fish, 5 star and dots)."""
    b.box(paper, cx - w / 2, y, cz - h / 2, cx + w / 2, y + 0.004, cz + h / 2, bevel=0)
    yd = y - 0.001
    yd2 = y - 0.002
    c0, c1, c2 = cols[0], cols[1 % len(cols)], cols[2 % len(cols)]
    s = min(w, h)
    x0, z0 = cx - w / 2, cz - h / 2
    if kind == 0:
        _decal(b, c1, [_ellipse(cx, z0, w * 0.48, h * 0.38, n=12)[:7]], yd)          # hill (top half)
        _decal(b, c0, [_ellipse(cx + w * 0.22, cz + h * 0.2, s * 0.15, s * 0.15, n=10)], yd)
    elif kind == 1:
        _decal(b, c0, [_rect(cx - w * 0.22, z0 + h * 0.12, cx + w * 0.22, cz + h * 0.05)], yd)
        _decal(b, c1, [[(cx - w * 0.3, cz + h * 0.05), (cx + w * 0.3, cz + h * 0.05), (cx, cz + h * 0.38)]], yd)
        _decal(b, c2, [_rect(cx - w * 0.05, z0 + h * 0.12, cx + w * 0.06, z0 + h * 0.36)], yd2)
    elif kind == 2:
        _strip(b, "sc_green" if "sc_green" in cols else c1, (cx, z0 + h * 0.08), (cx, cz + h * 0.1), s * 0.06,
               y - 0.0006)
        fx, fz = cx, cz + h * 0.14
        for k in range(5):
            a = 2 * math.pi * k / 5 + 0.3
            _decal(b, c0, [_ellipse(fx + s * 0.13 * math.cos(a), fz + s * 0.13 * math.sin(a), s * 0.09, s * 0.09,
                                    n=8)], yd - 0.0002 * k)
        _decal(b, c2, [_ellipse(fx, fz, s * 0.08, s * 0.08, n=8)], yd2 - 0.0005)
    elif kind == 3:
        _decal(b, "sc_orange" if "sc_orange" in cols else c2,
               [_rect(cx - w * 0.04, z0 + h * 0.08, cx + w * 0.04, cz)], y - 0.0006)
        _decal(b, c1, [_ellipse(cx, cz + h * 0.12, w * 0.24, h * 0.3, n=10)], yd)
        _decal(b, c0, [_ellipse(cx - w * 0.08, cz + h * 0.18, s * 0.04, s * 0.04, n=6),
                       _ellipse(cx + w * 0.1, cz + h * 0.05, s * 0.04, s * 0.04, n=6)], yd2)
    elif kind == 4:
        _decal(b, c0, [_ellipse(cx - w * 0.04, cz, w * 0.26, h * 0.2, n=12)], yd)
        _decal(b, c0, [[(cx + w * 0.18, cz), (cx + w * 0.38, cz - h * 0.18), (cx + w * 0.38, cz + h * 0.18)]],
               y - 0.0006)
        _decal(b, c2, [_ellipse(cx - w * 0.18, cz + h * 0.05, s * 0.035, s * 0.035, n=6)], yd2)
        _decal(b, c1, [_rect(x0 + w * 0.06, z0 + h * 0.05, x0 + w * 0.94, z0 + h * 0.12)], yd)
    else:
        _decal(b, c0, [_star(cx - w * 0.12, cz + h * 0.1, s * 0.28, s * 0.12)], yd)
        for k in range(3):
            _decal(b, (c1, c2, c0)[k], [_ellipse(cx + w * 0.26, cz + h * (0.28 - 0.24 * k), s * 0.06, s * 0.06, n=8)],
                   yd)


def _pegged_line(b, x0, x1, y, z, rng, cols, sheets, sag=0.08, peg="kc_yellow"):
    """Washing line of paintings along X near a wall plane at depth y (facing -Y)."""
    zs = lambda x: z - sag * (1 - (2 * (x - x0) / (x1 - x0) - 1) ** 2)
    m = 6
    for k in range(m):
        xa, xb = x0 + (x1 - x0) * k / m, x0 + (x1 - x0) * (k + 1) / m
        b.rod("metal_black", (xa, y, zs(xa)), (xb, y, zs(xb)), 0.004, n=3, caps=False)
    for i in range(sheets):
        x = x0 + (i + 0.5) * (x1 - x0) / sheets
        zt = zs(x) - 0.01
        w, h = 0.36, 0.44
        _picture(b, (i * 2 + 1) % 6, x, zt - h / 2, w, h, y - 0.004, [cols[(i + k) % len(cols)] for k in range(3)])
        b.box(peg, x - 0.015, y - 0.02, zt - 0.05, x + 0.015, y - 0.004, zt + 0.02, bevel=0)


# =====================================================================
# Tower School (12 tiles)
# =====================================================================
def _pupil_desk(b, chair, book):
    """Pupil's desk and chair in a local frame where the pupil faces -Y: the chair at the
    origin (hips at HIP_KID_CHAIR), a desk top 0.6 x 0.38 at 0.5 m whose near edge is
    0.15 in front of the hips (clear of the arms), legs outside the shins."""
    _kid_chair(b, chair)
    b.anchor("seat", *HIP_KID_CHAIR, tag="KID")
    b.box("oak_light", -0.3, -0.51, 0.475, 0.3, -0.13, 0.5, bevel=0.01)
    b.box("metal_brushed", -0.28, -0.49, 0.44, 0.28, -0.15, 0.475, bevel=0)          # book tray rim
    for sx in (-0.26, 0.26):
        for sy in (-0.17, -0.47):
            b.box("metal_brushed", sx - 0.014, sy - 0.014, 0.0, sx + 0.014, sy + 0.014, 0.44, bevel=0)
    b.box("paint_white", -0.13, -0.38, 0.5, 0.11, -0.21, 0.505, bevel=0)              # open exercise book
    b.box(book, -0.005, -0.385, 0.5, 0.005, -0.205, 0.507, bevel=0)                   # its spine
    b.box(book, 0.14, -0.45, 0.5, 0.26, -0.3, 0.52, bevel=0)                          # a closed book
    b.rod("sc_yellow", (-0.2, -0.3, 0.505), (-0.17, -0.42, 0.505), 0.005, n=4)       # pencil


def _class_board(b, w=2.0, z0=0.62, z1=1.72, frame="sc_blue"):
    """Mobile whiteboard in a local frame, writing face toward -Y: two uprights on wheeled
    feet, a metal frame, a pen tray, drawings and two pictures held up by magnets."""
    for sx in (-1, 1):
        x = sx * (w / 2 + 0.05)
        b.box(frame, x - 0.03, -0.03, 0.08, x + 0.03, 0.03, z1 + 0.12, bevel=0.008, axes="z")
        b.box(frame, x - 0.035, -0.32, 0.05, x + 0.035, 0.32, 0.11, bevel=0.012)
        for sy in (-0.27, 0.27):
            b.cyl("metal_black", x, sy, 0.0, 0.035, 0.05, n=6)
        b.box(frame, x - 0.04, -0.04, z1 + 0.12, x + 0.04, 0.04, z1 + 0.15, bevel=0.01)
    b.box("metal_brushed", -w / 2 - 0.03, -0.03, z0 - 0.03, w / 2 + 0.03, 0.03, z1 + 0.03, bevel=0.008)
    b.box("plastic_white", -w / 2, -0.036, z0, w / 2, 0.036, z1, bevel=0)
    b.box("metal_brushed", -w / 2 + 0.1, -0.1, z0 - 0.04, w / 2 - 0.1, -0.03, z0 - 0.015, bevel=0.004)
    for k, m in enumerate(("sc_red", "sc_blue", "sc_green")):
        b.cyl(m, -0.3 + k * 0.08, -0.085, z0 - 0.015, 0.01, 0.012, n=6, axis="x")
    y = -0.037
    # a sun with rays at the top left
    sx, sz = -w / 2 + 0.3, z1 - 0.26
    _decal(b, "sc_yellow", [_ellipse(sx, sz, 0.12, 0.12, n=12)], y)
    for k in range(8):
        a = 2 * math.pi * k / 8
        _strip(b, "sc_orange", (sx + 0.16 * math.cos(a), sz + 0.16 * math.sin(a)),
               (sx + 0.23 * math.cos(a), sz + 0.23 * math.sin(a)), 0.03, y)
    # a house on a green hill in the middle
    _decal(b, "sc_green", [_ellipse(-0.05, z0, 0.62, 0.2, n=14)[:8]], y)
    hx, hz = -0.12, z0 + 0.1
    _decal(b, "sc_red", [_rect(hx - 0.2, hz, hx + 0.2, hz + 0.3)], y - 0.001)
    _decal(b, "sc_blue", [[(hx - 0.27, hz + 0.3), (hx + 0.27, hz + 0.3), (hx, hz + 0.52)]], y - 0.001)
    _decal(b, "sc_yellow", [_rect(hx - 0.05, hz, hx + 0.05, hz + 0.17)], y - 0.002)
    # a row of counting dots and a big star on the right
    for k, m in enumerate(("sc_red", "sc_blue", "sc_green", "sc_orange")):
        _decal(b, m, [_ellipse(0.28 + k * 0.13, z1 - 0.16, 0.05, 0.05, n=10)], y)
    _decal(b, "sc_orange", [_star(0.62, z0 + 0.42, 0.2, 0.085)], y)
    # two pictures held by magnets at the right edge
    for k, (pz, kind) in enumerate(((z1 - 0.48, 2), (z0 + 0.26, 4))):
        px = w / 2 - 0.22 - 0.0 * k
        _picture(b, kind, px, pz, 0.3, 0.36, y - 0.005, (SC_COLS[k + 1], SC_COLS[k + 3], SC_COLS[k]))
        b.cyl(SC_COLS[k], px, y - 0.02, pz + 0.17, 0.02, 0.014, n=8, axis="y")


def _tray_unit(b, x0, x1, h=0.84, depth=0.42, rows=3, frame="plastic_white", cols=SC_COLS):
    """Low unit of pull-out trays against the back wall, front -Y; a top to put things on."""
    n = max(1, round((x1 - x0) / 0.38))
    pitch = (x1 - x0) / n
    y0 = BACK - depth
    b.box(frame, x0, y0, 0.0, x1, BACK, 0.06, bevel=0)
    b.box("oak_light", x0 - 0.01, y0 - 0.01, h - 0.03, x1 + 0.01, BACK, h, bevel=0.008, axes="xy")
    for i in range(n + 1):
        x = x0 + i * pitch
        b.box(frame, x - 0.012, y0, 0.06, x + 0.012, BACK, h - 0.03, bevel=0)
    ph = (h - 0.1) / rows
    for i in range(n):
        for r in range(rows):
            z = 0.07 + r * ph
            b.box(cols[(i * 2 + r) % len(cols)], x0 + i * pitch + 0.025, y0 - 0.012, z + 0.01,
                  x0 + (i + 1) * pitch - 0.025, y0 + 0.25, z + ph - 0.02, bevel=0)


def _pinboard(b, x0, x1, z0, z1, rng, cols=SC_COLS, step=0.62, y=BACK):
    """Cork pinboard with a wooden edge on the back wall, children's paintings pinned on it."""
    b.box("sc_cork", x0, y - 0.016, z0, x1, y, z1, bevel=0)
    for (a0, a1, c0, c1) in ((x0 - 0.03, x1 + 0.03, z0 - 0.03, z0), (x0 - 0.03, x1 + 0.03, z1, z1 + 0.03),
                             (x0 - 0.03, x0, z0, z1), (x1, x1 + 0.03, z0, z1)):
        b.box("oak_light", a0, y - 0.024, c0, a1, y, c1, bevel=0)
    n = max(1, int((x1 - x0) / step))
    pw = (x1 - x0) / n
    for i in range(n):
        cx = x0 + (i + 0.5) * pw + rng.uniform(-0.04, 0.04)
        for j, (cz, w, h) in enumerate(((z0 + (z1 - z0) * 0.29, 0.42, 0.33), (z0 + (z1 - z0) * 0.73, 0.34, 0.4))):
            if (i + j) % 5 == 4:
                continue
            k = (i * 3 + j * 2) % 6
            _picture(b, k, cx + (0.05 if j else -0.04), cz + rng.uniform(-0.03, 0.03), w, h, y - 0.021,
                     [cols[(i + j + m) % len(cols)] for m in (0, 2, 4)])
            b.cyl(cols[(i + j) % len(cols)], cx + (0.05 if j else -0.04), y - 0.03, cz + h / 2 - 0.03, 0.012, 0.01,
                  n=6, axis="y")


def _coat_pegs(b, y0, y1, cols=SC_COLS, pitch=0.34):
    """Coat pegs on the left wall (facing +X) from y0 to y1: a peg rail, coats and
    backpacks, a low bench with wellies underneath."""
    with b.at(WALL, 0, 0, rz=90):          # local x = +Y along the wall, local -y = into the room
        b.box("oak_light", y0, -0.025, 1.0, y1, 0.0, 1.12, bevel=0.006)
        n = int((y1 - y0) / pitch)
        for i in range(n):
            u = y0 + (i + 0.5) * (y1 - y0) / n
            b.rod("metal_brushed", (u, -0.025, 1.06), (u, -0.11, 1.09), 0.01, n=5)
            c = cols[i % len(cols)]
            if i % 3 == 0:            # a coat with its hood up on the peg
                b.box(c, u - 0.14, -0.13, 0.56, u + 0.14, -0.035, 1.0, bevel=0.03)
                b.box(c, u - 0.18, -0.12, 0.62, u - 0.13, -0.04, 0.96, bevel=0.02)
                b.box(c, u + 0.13, -0.12, 0.62, u + 0.18, -0.04, 0.96, bevel=0.02)
                b.ico(c, u, -0.085, 1.04, 0.075, subdiv=1, scale=(1.0, 0.75, 0.9))
            elif i % 3 == 1:          # a backpack
                b.box(c, u - 0.13, -0.15, 0.72, u + 0.13, -0.03, 1.02, bevel=0.035)
                b.box(cols[(i + 2) % len(cols)], u - 0.09, -0.18, 0.76, u + 0.09, -0.14, 0.9, bevel=0.015)
            # i % 3 == 2: an empty peg
        b.box("oak_light", y0, -0.34, 0.3, y1, 0.0, 0.34, bevel=0.01)
        for u in (y0 + 0.06, y1 - 0.06):
            b.box("oak_light", u - 0.025, -0.32, 0.0, u + 0.025, -0.02, 0.3, bevel=0)
        for i in range(int((y1 - y0) / 0.42)):
            u = y0 + 0.25 + i * 0.42
            c = cols[(i + 1) % len(cols)]
            for du in (-0.05, 0.05):
                b.cyl(c, u + du, -0.18, 0.0, 0.04, 0.2, n=8)
                b.box(c, u + du - 0.04, -0.27, 0.0, u + du + 0.04, -0.18, 0.06, bevel=0.01)


def _clock(b, x, z, y=BACK, r=0.2):
    """Wall clock with a blank face (four tick marks, two hands; no numbers)."""
    b.cyl("sc_red", x, y - 0.04, z, r, 0.04, n=20, axis="y")
    b.cyl("paint_white", x, y - 0.045, z, r - 0.028, 0.006, n=20, axis="y")
    for k in range(4):
        a = math.pi / 2 * k
        _strip(b, "metal_black", (x + (r - 0.07) * math.cos(a), z + (r - 0.07) * math.sin(a)),
               (x + (r - 0.04) * math.cos(a), z + (r - 0.04) * math.sin(a)), 0.014, y - 0.046)
    _strip(b, "metal_black", (x, z), (x + 0.02, z + r * 0.68), 0.016, y - 0.047)
    _strip(b, "metal_black", (x, z), (x + r * 0.45, z - 0.06), 0.02, y - 0.047)
    b.cyl("sc_red", x, y - 0.05, z, 0.015, 0.004, n=6, axis="y")


def _map_poster(b, x0, x1, z0, z1, rng, y=BACK):
    """An abstract world map: a blue sea with green and yellow blobs of land, framed."""
    b.box("oak_light", x0 - 0.03, y - 0.02, z0 - 0.03, x1 + 0.03, y, z1 + 0.03, bevel=0.004)
    b.box("sc_blue", x0, y - 0.024, z0, x1, y - 0.02, z1, bevel=0)
    w, h = x1 - x0, z1 - z0
    for (fx, fz, rx, rz, m) in ((0.2, 0.62, 0.13, 0.22, "sc_green"), (0.27, 0.25, 0.07, 0.17, "sc_green"),
                                (0.52, 0.66, 0.1, 0.14, "sc_yellow"), (0.56, 0.32, 0.08, 0.2, "sc_green"),
                                (0.78, 0.6, 0.15, 0.17, "sc_green"), (0.85, 0.22, 0.07, 0.08, "sc_yellow")):
        _decal(b, m, [_ellipse(x0 + fx * w, z0 + fz * h, rx * w, rz * h, n=9, tilt=rng.uniform(-30, 30))], y - 0.025)


def _globe(b, x, y, z, r=0.15):
    """Desk globe: a round base, a stem, a tilted blue globe with green land, a half meridian."""
    b.cyl("oak_light", x, y, z, 0.09, 0.025, n=12, bevel=0.006)
    b.cyl("metal_brushed", x, y, z + 0.025, 0.012, 0.07, n=6)
    gz = z + 0.1 + r
    with b.at(x, y, gz, ry=23):
        b.sphere("sc_blue", 0, 0, 0, r, u=12, v=8)
        for (lon, lat, s) in ((20, 25, 1.0), (140, -10, 0.85), (-60, 35, 0.9), (-120, -35, 0.7), (75, 55, 0.6),
                              (-10, -40, 0.65)):
            with b.at(0, 0, 0, rz=lon, ry=-lat):
                b.ico("sc_green", r * 0.95, 0, 0, r * 0.42 * s, subdiv=1, scale=(0.3, 1.25, 0.9), jitter=0.15)
        b.rod("metal_brushed", (0, 0, -r - 0.035), (0, 0, r + 0.035), 0.005, n=4)
        pts = [(-(r + 0.025) * math.sin(math.pi * k / 8), 0.0, -(r + 0.025) * math.cos(math.pi * k / 8))
               for k in range(9)]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.rod("metal_brushed", p0, p1, 0.007, n=4, caps=False)


def _teacher_desk(b, x, y, globe=False):
    """Teacher's desk facing the camera with a chair behind it, books, an apple, a mug."""
    with b.at(x, y, 0):
        desk(b, 1.25, 0.62, top="oak_light", frame="metal_black", h=0.72)
        b.box("oak_light", -0.6, -0.27, 0.12, 0.6, -0.25, 0.68, bevel=0)                  # modesty panel
    with b.at(x + 0.1, y + 0.6, 0, rz=8):
        side_chair(b, seat="sc_blue", frame="metal_black")
    zt = 0.72
    z0 = zt
    for k, (m, t) in enumerate((("sc_green", 0.04), ("sc_red", 0.03), ("sc_blue", 0.045))):
        b.box(m, x + 0.15 + 0.01 * k, y - 0.12, z0, x + 0.42 - 0.01 * k, y + 0.08, z0 + t, bevel=0.003)
        z0 += t
    b.sphere("sc_red", x - 0.05, y - 0.12, zt + 0.045, 0.045, u=8, v=6)
    b.rod("oak_light", (x - 0.05, y - 0.12, zt + 0.085), (x - 0.045, y - 0.12, zt + 0.11), 0.005, n=4)
    b.cyl("ceramic", x - 0.25, y + 0.05, zt, 0.04, 0.09, n=10)
    b.box("paint_white", x - 0.52, y - 0.18, zt, x - 0.3, y + 0.12, zt + 0.006, bevel=0)
    if globe:
        _globe(b, x - 0.42, y + 0.12, zt)


def _easel(b, x, y, rz, kind, cols):
    """Painting easel facing -Y (turned rz): three legs, a ledge, a painting."""
    with b.at(x, y, 0, rz=rz):
        for fx in (-0.3, 0.3):
            b.rod("oak_light", (fx, -0.16, 0.0), (fx * 0.35, 0.04, 1.55), 0.018, n=5)
        b.rod("oak_light", (0.0, 0.5, 0.0), (0.0, 0.07, 1.45), 0.016, n=5)
        b.box("oak_light", -0.36, -0.17, 0.6, 0.36, -0.07, 0.63, bevel=0)
        b.box("oak_light", -0.36, -0.17, 0.63, 0.36, -0.15, 0.67, bevel=0)
        with b.at(0, -0.1, 0.63, rx=-8):
            _picture(b, kind, 0.0, 0.34, 0.62, 0.66, -0.016, cols)


def _picture_rack(b, x0, x1, rng, levels=(0.18, 0.5, 0.82), cols=SC_COLS):
    """Face-out picture-book rack (local frame, back at y 0, front -Y): sloping ledges of
    picture books with plain coloured covers."""
    for x in (x0, x1 - 0.03):
        b.prism("oak_light", [(0.0, 0.0), (-0.3, 0.0), (-0.12, 1.0), (0.0, 1.0)], x, x + 0.03, axis="x", bevel=0)
    b.box("oak_light", x0, -0.015, 0.0, x1, 0.0, 1.0, bevel=0)
    for j, z in enumerate(levels):
        d = 0.3 - 0.18 * z
        b.box("oak_light", x0 + 0.03, -d, z - 0.02, x1 - 0.03, -d + 0.08, z, bevel=0)
        b.box("oak_light", x0 + 0.03, -d, z, x1 - 0.03, -d + 0.015, z + 0.05, bevel=0)
        n = int((x1 - x0 - 0.06) / 0.27)
        for i in range(n):
            bx = x0 + 0.03 + (i + 0.5) * (x1 - x0 - 0.06) / n
            c = cols[(i * 2 + j) % len(cols)]
            with b.at(bx, -d + 0.03, z, rx=-14):
                b.box(c, -0.11, 0.0, 0.0, 0.11, 0.015, 0.26, bevel=0)
                if (i + j) % 2 == 0:
                    _decal(b, cols[(i + j + 2) % len(cols)], [_ellipse(0.0, 0.15, 0.055, 0.055, n=8)], -0.001)
                else:
                    _decal(b, "paint_white", [_star(0.0, 0.14, 0.07, 0.03)], -0.001)


def _cushion(b, x, y, z, mat, w=0.4, h=0.12):
    """Square floor cushion, top at z + h (a kid sits on its middle)."""
    b.box(mat, x - w / 2, y - w / 2, z, x + w / 2, y + w / 2, z + h, bevel=0.04, seg=2)


def _partition_wall(b, x, y0, y1=BACK, solid=1.05):
    """Classroom partition along Y at x: a solid painted lower wall with an oak cap, glass
    above to the ceiling between white mullions."""
    t = 0.06
    b.box("sc_wall", x - t, y0, 0.0, x + t, y1, solid, bevel=0.01)
    b.box("oak_light", x - t - 0.02, y0 - 0.02, solid, x + t + 0.02, y1, solid + 0.04, bevel=0.008)
    b.box("GLASS_partition", x - 0.006, y0 + 0.03, solid + 0.04, x + 0.006, y1, CEIL - 0.06, bevel=0)
    n = 3
    for i in range(n + 1):
        y = y0 + 0.03 + i * (y1 - y0 - 0.06) / n
        b.box("plastic_white", x - 0.03, y - 0.03, solid + 0.04, x + 0.03, y + 0.03, CEIL, bevel=0.004)
    b.box("plastic_white", x - 0.03, y0, CEIL - 0.06, x + 0.03, y1, CEIL, bevel=0.004)
    b.box("plastic_white", x - 0.035, y0, solid + 0.04, x + 0.035, y0 + 0.06, CEIL, bevel=0.004)


def _classroom(b, xb, xs_front, xs_back, rng, teacher_desk_x, globe=False, kid_at_board=False):
    """One classroom: a board centred at (xb, BOARD_Y) at the left end, turned toward the
    class and the camera; pupils in two staggered rows, each desk aimed at the board; the
    teacher beside the board; the teacher's desk at the back."""
    by = BOARD_Y
    with b.at(xb, by, 0, rz=BOARD_RZ):
        _class_board(b)
    n = (math.sin(math.radians(BOARD_RZ)), -math.cos(math.radians(BOARD_RZ)))     # the way the board faces
    k = 0
    for (row_y, xs) in ((ROW_FRONT, xs_front), (ROW_BACK, xs_back)):
        for x in xs:
            rz = _face(x, row_y, xb, by)
            with b.at(x, row_y, 0, rz=rz):
                _pupil_desk(b, SC_COLS[k % 5], SC_COLS[(k + 2) % 5])
            k += 1
    # the teacher stands at the board's back end, facing the class and the camera a little
    b.anchor("staff", xb + 1.1, by + 1.25, 0, facing=60, tag="teacher")
    if kid_at_board:     # a pupil drawing on the board
        b.anchor("stand", xb + 0.5 * n[0], by + 0.5 * n[1], 0, facing=BOARD_RZ + 180, tag="KID")
    _teacher_desk(b, teacher_desk_x, 6.75, globe=globe)


BOARD_Y, BOARD_RZ = 4.3, 50.0           # boards face +X turned 40 deg toward the camera
ROW_FRONT, ROW_BACK = 3.0, 5.2


def tower_school(b):
    """Tower School (12 tiles): two classrooms with boards, desks in rows facing them,
    pinboards of paintings, coat pegs at the entrance and a reading corner."""
    W = 24.0
    rng = b.rng
    shell(b, W, floor="sc_floor", wall="sc_wall", back="sc_back", ceiling="paint_white", skirting="sc_blue")
    b.alias.update({"oak": "oak_light", "walnut": "oak_light", "wood_dark": "oak_light", "brass": "metal_brushed",
                    "metal_dark": "metal_black", "screen_bezel": "metal_black", "plastic_dark": "metal_black",
                    "rubber": "metal_black", "prod_white": "paint_white", "fabric_cream": "paint_white"})
    b.smooth_mats |= {"sc_rug"}
    # a band of colour along the bottom of the back wall, the partition between the rooms
    b.box("sc_blue", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 0.14, bevel=0)
    _partition_wall(b, 12.0, 1.9)

    # --- left classroom, with the coat pegs at the entrance ------------------------------
    _coat_pegs(b, 0.75, 3.1)
    _classroom(b, 1.55, (4.3, 6.0, 7.7, 9.4), (5.15, 6.85, 8.55, 10.25), rng, 3.05, globe=True)
    _tray_unit(b, 4.3, 11.65)
    _pinboard(b, 4.5, 11.45, 1.18, 2.3, rng)
    _clock(b, 7.95, 2.6)
    _map_poster(b, 0.55, 2.35, 1.95, 2.7, rng)
    _easel(b, 11.15, 1.75, -18, 0, ("sc_yellow", "sc_green", "sc_blue"))
    with b.at(11.45, 6.9, 0):
        plant(b, h=1.25, pot_r=0.19, pot="sc_orange", style="ficus")
    # a child hanging up a coat, two parents by the pegs at the entrance (placed so that
    # from the game's front camera they stand clear of the board and of the child)
    b.anchor("stand", 0.8, 2.0, 0, facing=-90, tag="KID")
    b.anchor("stand", 1.15, 0.8, 0, facing=-110, tag="parent")
    b.anchor("stand", 1.9, 1.0, 0, facing=-130, tag="parent")

    # --- right classroom and the reading corner ------------------------------------------
    _classroom(b, 13.6, (15.8, 17.3, 18.8), (16.55, 18.05, 19.55), rng, 15.15, kid_at_board=True)
    _tray_unit(b, 16.2, 19.9)
    _pinboard(b, 16.35, 19.75, 1.18, 2.3, rng)
    _clock(b, 18.05, 2.6)
    # reading corner: rug, a low bookcase on the back wall with a globe-free top of plants and
    # books, a face-out picture-book rack on the right wall, floor cushions and a beanbag
    b.box("sc_rug", 20.4, 2.1, 0.01, 23.8, BACK - 0.05, 0.022, bevel=0.006)
    for k in range(3):
        b.quad_z("sc_yellow", 20.6, 2.45 + k * 0.12, 23.6, 2.5 + k * 0.12, 0.0225)
    bx0, bx1, bd, bh = 20.5, 23.0, 0.34, 0.9
    b.box("oak_light", bx0, BACK - bd, 0.0, bx1, BACK, 0.05, bevel=0)
    for x in (bx0, bx1 - 0.025):
        b.box("oak_light", x, BACK - bd, 0.0, x + 0.025, BACK, bh, bevel=0)
    b.box("oak_light", bx0 - 0.01, BACK - bd - 0.01, bh - 0.025, bx1 + 0.01, BACK, bh, bevel=0.006)
    b.box("oak_light", bx0, BACK - bd, 0.45, bx1, BACK, 0.47, bevel=0)
    for z in (0.05, 0.47):
        book_row(b, bx0 + 0.03, bx1 - 0.03, z, BACK - bd, bd - 0.04, rng, mats=SC_COLS + ("paint_white",), hmax=0.3)
    with b.at(21.0, BACK - 0.17, bh):
        plant(b, h=0.45, pot_r=0.09, pot="sc_yellow", style="bush")
    b.ico("sc_red", 22.55, BACK - 0.17, bh + 0.09, 0.09, subdiv=1)              # a ball
    b.box("sc_blue", 21.6, BACK - 0.28, bh, 22.0, BACK - 0.06, bh + 0.05, bevel=0.004)
    b.box("sc_green", 21.62, BACK - 0.27, bh + 0.05, 21.98, BACK - 0.07, bh + 0.09, bevel=0.004)
    with b.at(W - WALL, 4.85, 0, rz=-90):
        _picture_rack(b, -1.35, 1.35, rng)
    with b.at(23.35, 7.3, 0):
        plant(b, h=1.5, pot_r=0.2, pot="sc_blue", style="ficus")
    for (x, y, m) in ((21.0, 3.1, "sc_orange"), (21.75, 2.75, "sc_blue")):
        _cushion(b, x, y, 0.022, m)
    with b.at(22.55, 3.15, 0.022, rz=-20, s=KID_BEAN):
        _bean_bag(b, "sc_red")
        b.anchor("seat", *BEAN_HIP, tag="KID")
    b.anchor("seat", 21.0, 3.1, 0.142, facing=0, tag="KID")
    b.anchor("stand", 21.75, 6.95, 0.022, facing=180, tag="KID")
    b.anchor("stand", 22.95, 4.4, 0.022, facing=90, tag="KID")

    panel_grid(b, [2.0, 6.0, 10.0, 14.0, 18.0, 22.0], [2.3, 5.4])


# =====================================================================
# Kids' Club (6 tiles)
# =====================================================================
def _tv_unit(b, screen_mat="EMIT_screen"):
    """Low TV cabinet with coloured doors, a TV on a stand and a games console; local
    frame, front -Y, footprint 1.3 x 0.38."""
    b.box("kc_purple", -0.62, -0.17, 0.0, 0.62, 0.17, 0.06, bevel=0)
    b.box("plastic_white", -0.65, -0.19, 0.06, 0.65, 0.19, 0.42, bevel=0.012)
    for (x0, x1, m) in ((-0.61, -0.02, "kc_blue"), (0.02, 0.61, "kc_green")):
        b.box(m, x0, -0.2, 0.1, x1, -0.188, 0.38, bevel=0)
        kx = x1 - 0.06 if x0 < 0 else x0 + 0.06
        b.box("plastic_white", kx - 0.015, -0.215, 0.2, kx + 0.015, -0.2, 0.28, bevel=0)
    b.box("screen_bezel", -0.14, -0.09, 0.42, 0.14, 0.07, 0.44, bevel=0.004)
    b.box("screen_bezel", -0.03, -0.0, 0.44, 0.03, 0.04, 0.56, bevel=0)
    b.box("screen_bezel", -0.52, -0.03, 0.52, 0.52, 0.02, 1.12, bevel=0.01)
    b.box(screen_mat, -0.49, -0.034, 0.55, 0.49, -0.03, 1.09, bevel=0)
    b.box("plastic_white", 0.25, -0.13, 0.42, 0.52, 0.05, 0.47, bevel=0.008)          # console
    b.box("kc_blue", 0.27, -0.134, 0.44, 0.33, -0.13, 0.45, bevel=0)


def _cube_storage(b, x0, x1, rng, h=0.9, depth=0.4, cols=KC_COLS):
    """Cube storage against the back wall (front -Y): two rows of open cubes holding
    fabric bins, some with a toy poking out; an oak top."""
    n = max(1, round((x1 - x0) / 0.42))
    pitch = (x1 - x0) / n
    y0 = BACK - depth
    b.box("plastic_white", x0, y0, 0.0, x1, BACK, 0.05, bevel=0)
    b.box("plastic_white", x0, y0, h / 2 - 0.015, x1, BACK, h / 2 + 0.015, bevel=0)
    b.box("oak_light", x0 - 0.01, y0 - 0.01, h - 0.03, x1 + 0.01, BACK, h, bevel=0.008, axes="xy")
    for i in range(n + 1):
        x = x0 + i * pitch
        b.box("plastic_white", x - 0.013, y0, 0.05, x + 0.013, BACK, h - 0.03, bevel=0)
    for i in range(n):
        for r, z in enumerate((0.05, h / 2 + 0.015)):
            c = cols[(i * 2 + r * 3) % len(cols)]
            xa, xb = x0 + i * pitch + 0.035, x0 + (i + 1) * pitch - 0.035
            b.box(c, xa, y0 + 0.01, z + 0.01, xb, BACK - 0.03, z + 0.3, bevel=0.012)
            if (i + r) % 3 == 0:
                b.ico(cols[(i + 4) % len(cols)], (xa + xb) / 2 - 0.05, y0 + 0.17, z + 0.33, 0.07, subdiv=1)
            elif (i + r) % 3 == 1:
                with b.at((xa + xb) / 2 + 0.04, y0 + 0.16, z + 0.27, rz=rng.uniform(-30, 30)):
                    b.box(cols[(i + 2) % len(cols)], -0.06, -0.06, 0.0, 0.06, 0.06, 0.12, bevel=0.006)


def _craft_table(b, cx, cy, L=2.4, d=0.8, h=0.5, top="kc_yellow", legs="kc_blue"):
    """Long low craft table along X with four kids along the back (facing the camera) and
    one at each end; sheets of paper with pictures in progress, paint pots, crayons."""
    b.box(top, cx - L / 2, cy - d / 2, h - 0.035, cx + L / 2, cy + d / 2, h, bevel=0.015)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(legs, cx + sx * (L / 2 - 0.08) - 0.025, cy + sy * (d / 2 - 0.08) - 0.025, 0.0,
                  cx + sx * (L / 2 - 0.08) + 0.025, cy + sy * (d / 2 - 0.08) + 0.025, h - 0.035, bevel=0)
    seats = [(cx + dx, cy + d / 2 + 0.12 - HIP_KID_CHAIR[1], 0.0) for dx in (-0.975, -0.325, 0.325, 0.975)]
    seats += [(cx - L / 2 - 0.12 + HIP_KID_CHAIR[1], cy, 90.0), (cx + L / 2 + 0.12 - HIP_KID_CHAIR[1], cy, -90.0)]
    for k, (x, y, rz) in enumerate(seats):
        with b.at(x, y, 0, rz=rz):
            _kid_chair(b, KC_COLS[k % len(KC_COLS)])
            b.anchor("seat", *HIP_KID_CHAIR, tag="KID")
        # the kid's sheet of paper with a picture on it, just in front of them
        with b.at(x, y, h, rz=rz):
            b.quad_z("paint_white", -0.15, -0.5, 0.15, -0.28, 0.002)
            c = KC_COLS[(k + 2) % len(KC_COLS)]
            if k % 3 == 0:
                _flat(b, c, [(0.06 * math.cos(a), -0.39 + 0.06 * math.sin(a)) for a in
                             (2 * math.pi * i / 10 for i in range(10))], 0.0035)
            elif k % 3 == 1:
                _flat(b, c, [(-0.08, -0.46), (0.08, -0.46), (0.0, -0.32)], 0.0035)
            else:
                _flat(b, c, [(-0.07, -0.45), (0.07, -0.45), (0.07, -0.33), (-0.07, -0.33)], 0.0035)
    # paint pots on a tray, a crayon pot, a glue stick, a pot of brushes
    b.box("plastic_white", cx - 0.25, cy - 0.12, h, cx + 0.25, cy + 0.12, h + 0.015, bevel=0.004)
    for i, m in enumerate(("kc_red", "kc_blue", "kc_yellow", "kc_green")):
        x = cx - 0.18 + i * 0.12
        b.cyl("plastic_white", x, cy, h + 0.015, 0.04, 0.05, n=8)
        b.cyl(m, x, cy, h + 0.06, 0.034, 0.006, n=8)
    for (px, py, cols) in ((cx - 0.75, cy - 0.05, ("kc_red", "kc_green", "kc_purple", "kc_yellow")),
                           (cx + 0.7, cy + 0.02, ("kc_blue", "kc_pink", "kc_red"))):
        b.cyl("kc_blue" if px < cx else "kc_pink", px, py, h, 0.045, 0.1, n=8)
        for j, m in enumerate(cols):
            a = 2 * math.pi * j / len(cols)
            b.rod(m, (px + 0.02 * math.cos(a), py + 0.02 * math.sin(a), h + 0.05),
                  (px + 0.035 * math.cos(a), py + 0.035 * math.sin(a), h + 0.17), 0.006, n=4)
    b.rod("kc_purple", (cx + 0.35, cy - 0.2, h + 0.012), (cx + 0.47, cy - 0.15, h + 0.012), 0.012, n=6)


def _arch_block(b, x, y, depth, mat, ro=0.45, ri=0.25, n=8, z0=0.04, rz=0.0):
    """Foam arch (a half ring standing on the mats), extruded `depth` along local Y."""
    pts = [(ro * math.cos(math.pi * k / n), z0 + ro * math.sin(math.pi * k / n)) for k in range(n + 1)]
    pts += [(ri * math.cos(math.pi * k / n), z0 + ri * math.sin(math.pi * k / n)) for k in range(n, -1, -1)]
    with b.at(x, y, 0, rz=rz):
        b.prism(mat, pts, -depth / 2, depth / 2, axis="y", bevel=0)


def _ball_pit(b, x0, y0, x1, y1, rng, z0=0.04, wall_h=0.48, t=0.15, r=0.08, pitch=0.155):
    """Padded ball pit: four soft walls with round top rolls, filled with coloured balls."""
    zt = z0 + wall_h
    for (a0, a1, c0, c1) in ((x0, x1, y0, y0 + t), (x0, x1, y1 - t, y1), (x0, x0 + t, y0 + t, y1 - t),
                             (x1 - t, x1, y0 + t, y1 - t)):
        b.box("kc_blue", a0, c0, z0, a1, c1, zt - 0.06, bevel=0.03)
        b.box("kc_yellow", a0, c0, zt - 0.07, a1, c1, zt, bevel=0.035, seg=2)
    b.box("kc_red", x0 + t, y0 + t, z0, x1 - t, y1 - t, zt - 0.2, bevel=0)
    zb = zt - 0.2 + r * 0.6
    x = x0 + t + r
    i = 0
    while x < x1 - t - r * 0.6:
        y = y0 + t + r + (pitch / 2 if i % 2 else 0.0)
        while y < y1 - t - r * 0.6:
            b.ico(KC_COLS[rng.randrange(len(KC_COLS))], x + rng.uniform(-0.02, 0.02), y + rng.uniform(-0.02, 0.02),
                  zb + rng.uniform(0.0, 0.07), r, subdiv=1)
            y += pitch
        x += pitch * 0.88
        i += 1


def _mural_kite(b, cx, cz, y, s=1.0):
    """A kite on the back wall: a diamond in four colours with a ribbon tail of bows."""
    top, bot, lt, rt = (cx, cz + 0.36 * s), (cx, cz - 0.42 * s), (cx - 0.26 * s, cz + 0.04 * s), (cx + 0.26 * s, cz + 0.04 * s)
    c = (cx, cz + 0.04 * s)
    for (p, q, m) in ((lt, top, "kc_red"), (top, rt, "kc_yellow"), (rt, bot, "kc_red"), (bot, lt, "kc_yellow")):
        _decal(b, m, [[p, c, q]], y)
    pts = [bot] + [(cx + 0.12 * s * math.sin(1.6 * k) + 0.08 * s * k, cz - 0.42 * s - 0.17 * s * k) for k in range(1, 6)]
    for k, (p0, p1) in enumerate(zip(pts[:-1], pts[1:])):
        _strip(b, "screen_bezel", p0, p1, 0.012, y - 0.001 - 0.0003 * (k % 2))
    for k, p in enumerate(pts[1:]):
        m = KC_COLS[k % len(KC_COLS)]
        _decal(b, m, [[(p[0] - 0.06 * s, p[1] - 0.035 * s), (p[0], p[1]), (p[0] - 0.06 * s, p[1] + 0.035 * s)],
                      [(p[0] + 0.06 * s, p[1] + 0.035 * s), (p[0], p[1]), (p[0] + 0.06 * s, p[1] - 0.035 * s)]],
               y - 0.002)


def _cloud(b, cx, cz, y, s=1.0, mat="paint_white"):
    """A cloud on a wall plane facing -Y: four puffs and a flat base, each at its own depth
    (coplanar overlaps shade black in the Cycles thumbnails)."""
    polys = [_ellipse(cx + dx * s, cz + dz * s, r * s, r * s, n=12) for (dx, dz, r) in
             ((-0.28, 0.0, 0.16), (-0.08, 0.08, 0.22), (0.17, 0.04, 0.18), (0.36, -0.02, 0.12))]
    polys.append(_rect(cx - 0.28 * s, cz - 0.16 * s, cx + 0.36 * s, cz))
    for k, p in enumerate(polys):
        _decal(b, mat, [p], y - 0.0004 * k)


def kids_club(b):
    """Kids' Club (6 tiles): games nook, craft table, toy cubbies under a line of paintings,
    soft play with a ball pit, coat hooks by the entrance."""
    W = 12.0
    rng = b.rng
    shell(b, W, floor="kc_floor", wall="kc_wall", back="kc_back", ceiling="paint_white", skirting="kc_purple")
    b.alias.update({"oak": "oak_light", "walnut": "oak_light", "wood_dark": "oak_light", "brass": "metal_brushed",
                    "metal_dark": "screen_bezel", "metal_black": "screen_bezel", "prod_white": "paint_white",
                    "fabric_cream": "paint_white", "rubber": "screen_bezel"})
    b.smooth_mats |= set(KC_COLS)
    yb = BACK - 0.003

    # --- back wall mural: a night-sky corner over the games nook, sky and hills over the
    # soft play, a kite, dots along the top --------------------------------------------
    _decal(b, "kc_yellow", [_ellipse(0.95, 2.3, 0.3, 0.3, n=16)], yb)
    _decal(b, "kc_purple", [_ellipse(2.55, 1.75, 0.2, 0.2, n=14)], yb)
    ring = [(2.55 + 0.36 * math.cos(2 * math.pi * k / 14), 1.75 + 0.09 * math.sin(2 * math.pi * k / 14)) for k in
            range(15)]
    for k, (p0, p1) in enumerate(zip(ring[:-1], ring[1:])):
        if not (3 <= k <= 4):          # the ring passes behind the planet at the top
            _strip(b, "kc_pink", p0, p1, 0.035, yb - 0.001 - 0.0003 * (k % 2))
    for (x, z, r) in ((1.9, 2.6, 0.09), (0.45, 1.6, 0.07), (3.2, 2.45, 0.08), (1.6, 1.45, 0.06), (3.35, 1.35, 0.05)):
        _decal(b, "paint_white", [_star(x, z, r, r * 0.45)], yb)
    for (cx, cz, rx, rz, n, y) in ((9.3, 0.0, 1.6, 1.45, 20, yb), (11.4, 0.2, 1.2, 1.1, 16, yb - 0.001)):
        _decal(b, "kc_green", [clip_poly(_ellipse(cx, cz, rx, rz, n=n)[:n // 2 + 1], WALL, W - WALL, 0.0, H)], y)
    _cloud(b, 8.9, 2.45, yb)
    _cloud(b, 10.9, 2.2, yb, s=0.8)
    _mural_kite(b, 10.1, 1.95, yb - 0.002, s=0.9)
    for i in range(9):
        x = 3.9 + i * 0.47
        _decal(b, KC_COLS[i % 6], [_ellipse(x, 2.62 + 0.06 * (i % 2), 0.075, 0.075, n=10)], yb)

    # --- entrance: coat hooks and the shoe bench on the left wall; parents dropping off ---
    _coat_pegs(b, 0.7, 2.75, cols=KC_COLS)
    b.anchor("stand", 1.3, 0.9, 0, facing=-120, tag="parent")
    b.anchor("stand", 2.05, 1.25, 0, facing=-140, tag="parent")

    # --- games nook: a TV unit angled toward the beanbags (and the camera), a rug, a shelf
    tvx, tvy, tvrz = 0.98, 5.6, 65.0
    b.cyl("kc_purple", 2.1, 5.75, 0.0, 1.3, 0.012, n=24)
    with b.at(tvx, tvy, 0, rz=tvrz):
        _tv_unit(b)
    for k, (bx, by) in enumerate(((2.6, 4.75), (2.86, 5.9), (2.42, 6.95))):
        with b.at(bx, by, 0.012, rz=_face(bx, by, tvx, tvy), s=KID_BEAN):
            _bean_bag(b, ("kc_red", "kc_green", "kc_blue")[k])
            b.anchor("seat", *BEAN_HIP, tag="KID")
    for (x, y, rz) in ((2.05, 5.3, 30), (2.25, 6.35, -20)):
        with b.at(x, y, 0.012, rz=rz):
            b.box("screen_bezel", -0.07, -0.045, 0.0, 0.07, 0.045, 0.025, bevel=0.01)
    b.box("oak_light", 0.25, BACK - 0.36, 0.0, 1.95, BACK, 0.04, bevel=0)
    for x in (0.25, 1.92):
        b.box("oak_light", x, BACK - 0.36, 0.0, x + 0.03, BACK, 0.62, bevel=0)
    b.box("oak_light", 0.24, BACK - 0.37, 0.6, 1.96, BACK, 0.63, bevel=0.005)
    book_row(b, 0.3, 1.9, 0.04, BACK - 0.36, 0.3, rng, mats=KC_COLS, hmax=0.22)
    b.ico("kc_yellow", 0.6, BACK - 0.18, 0.72, 0.09, subdiv=1)
    b.box("kc_green", 1.2, BACK - 0.3, 0.63, 1.7, BACK - 0.08, 0.71, bevel=0.008)

    # --- craft corner: the table, toy cubbies on the back wall, a line of paintings ------
    _craft_table(b, 6.0, 3.25)
    b.anchor("staff", 6.0, 4.6, 0, facing=0, tag="carer")
    _cube_storage(b, 3.4, 7.6, rng)
    _pegged_line(b, 3.55, 7.45, BACK - 0.02, 2.12, rng, KC_COLS, 7)
    _easel(b, 3.55, 6.6, 25, 3, ("kc_red", "kc_green", "kc_yellow"))

    # --- soft play: foam mats, foam blocks, steps up to a platform with a foam slide, a
    # ball pit in the back corner --------------------------------------------------------
    mx0, mx1, my0, my1 = 7.95, W - WALL, 1.6, BACK
    nx, ny = 4, 6
    for i in range(nx):
        for j in range(ny):
            xa, xb = mx0 + i * (mx1 - mx0) / nx, mx0 + (i + 1) * (mx1 - mx0) / nx
            ya, yb2 = my0 + j * (my1 - my0) / ny, my0 + (j + 1) * (my1 - my0) / ny
            b.box(KC_COLS[(i + 2 * j) % 6], xa + 0.004, ya + 0.004, 0.0, xb - 0.004, yb2 - 0.004, 0.04, bevel=0.012)
    _ball_pit(b, 9.95, 5.85, 11.85, 7.8, rng)
    for (x, y, m) in ((9.6, 5.5, "kc_red"), (9.75, 5.25, "kc_yellow"), (11.4, 5.45, "kc_blue")):
        b.ico(m, x, y, 0.12, 0.08, subdiv=1)
    # steps and platform with a slide down toward the front
    for i, h in enumerate((0.2, 0.4)):
        b.box("kc_green", 8.1 + i * 0.25, 6.05, 0.04, 8.35 + i * 0.25, 6.95, 0.04 + h, bevel=0.03)
    b.box("kc_purple", 8.6, 6.0, 0.04, 9.35, 7.0, 0.62, bevel=0.035)
    b.prism("kc_pink", [(6.02, 0.62), (4.55, 0.04), (6.02, 0.04)], 8.68, 9.27, axis="x", bevel=0)
    for x0 in (8.6, 9.27):
        b.prism("kc_yellow", [(6.02, 0.7), (4.5, 0.04), (4.62, 0.04), (6.02, 0.62)], x0, x0 + 0.08, axis="x",
                bevel=0)
    # foam blocks at the front of the mats
    b.cyl("kc_red", 8.3, 2.55, 0.24, 0.2, 0.62, n=14, axis="x", bevel=0.03)
    for k, m in enumerate(("kc_blue", "kc_yellow", "kc_green")):
        with b.at(10.95 + (0.04 if k == 1 else 0.0), 2.75, 0.04 + 0.35 * k, rz=(0, 12, -6)[k]):
            b.box(m, -0.175, -0.175, 0.0, 0.175, 0.175, 0.35, bevel=0.03)
    with b.at(9.6, 3.3, 0):
        b.prism("kc_blue", [(-0.35, 0.04), (0.35, 0.04), (0.35, 0.36)], -0.28, 0.28, axis="y", bevel=0.02)
    _arch_block(b, 10.0, 2.2, 0.4, "kc_purple")
    for (x, y, f) in ((8.55, 3.35, 70), (8.97, 4.15, 0), (8.97, 6.5, 0), (10.8, 5.25, -10), (10.35, 3.45, -60)):
        b.anchor("stand", x, y, 0.62 if y > 6 else 0.04, facing=f, tag="KID")

    panel_grid(b, [2.0, 6.0, 10.0], [2.3, 5.4])
    for (x, shade) in ((5.4, "kc_pink"), (6.6, "kc_blue")):
        with b.at(x, 3.25, 0):
            pendant(b, drop=1.25, ceiling=CEIL, shade=shade, style="drum", r=0.26)


# =====================================================================
# Playground (8 tiles, open-air)
# =====================================================================
SURF = 0.03          # rubber safety surface top: people stand at this height
PG_FENCE_H = 0.85    # fence top rail; posts and their caps reach 0.93


def _pg_fence(b, a0, a1, c, along="x", gaps=(), ends=True, h=PG_FENCE_H, pitch=0.22, post_step=2.0):
    """Low playground fence from a0 to a1 along `along`, centred at c on the other axis:
    green posts with yellow pyramid caps, green rails, round bars in red, yellow and blue.
    ends=False leaves out the posts at a0 and a1 (where another run already has them)."""
    def B(mat, s0, s1, t0, t1, z0, z1, bevel=0.0):
        if along == "x":
            b.box(mat, s0, t0, z0, s1, t1, z1, bevel=bevel)
        else:
            b.box(mat, t0, s0, z0, t1, s1, z1, bevel=bevel)

    def P(s, z):
        return (s, c, z) if along == "x" else (c, s, z)

    segs, cur = [], a0
    for (g0, g1) in sorted(gaps):
        segs.append((cur, g0))
        cur = g1
    segs.append((cur, a1))
    for (s0, s1) in segs:
        L = s1 - s0
        n = max(1, round(L / post_step))
        for i in range(n + 1):
            sp = s0 + i * L / n
            if not ends and ((i == 0 and abs(sp - a0) < 1e-6) or (i == n and abs(sp - a1) < 1e-6)):
                continue
            B("pg_green", sp - 0.035, sp + 0.035, c - 0.035, c + 0.035, 0.0, h, bevel=0.006)
            with b.at(*P(sp, h), rz=45):
                b.cyl("pg_yellow", 0, 0, 0, 0.055, 0.08, n=4, r2=0.0)
        B("pg_green", s0, s1, c - 0.015, c + 0.015, 0.1, 0.14)
        B("pg_green", s0, s1, c - 0.02, c + 0.02, h - 0.08, h - 0.03)
        nb = max(1, int(round(L / pitch)))
        for k in range(1, nb):
            sp = s0 + k * L / nb
            b.rod(PG_BARS[k % 3], P(sp, SURF), P(sp, h - 0.08), 0.012, n=4, caps=False)


def _pg_gate(b, x0, x1, y, swing=70, h=PG_FENCE_H):
    """Gate posts with ball tops at x0 and x1 and a leaf hinged on x0, swung into the playground."""
    for x in (x0, x1):
        b.box("pg_green", x - 0.045, y - 0.045, 0.0, x + 0.045, y + 0.045, h + 0.04, bevel=0.008)
        b.sphere("pg_yellow", x, y, h + 0.09, 0.05, u=8, v=5)
    L = x1 - x0 - 0.1
    with b.at(x0 + 0.05, y, 0, rz=swing):
        for z0, z1 in ((0.12, 0.16), (h - 0.1, h - 0.05)):
            b.box("pg_green", 0.0, -0.018, z0, L, 0.018, z1, bevel=0)
        for x in (0.0, L - 0.045):
            b.box("pg_green", x, -0.022, 0.1, x + 0.045, 0.022, h - 0.03, bevel=0.004)
        nb = int(L / 0.16)
        for k in range(1, nb):
            sx = k * L / nb
            b.rod("pg_blue", (sx, 0, 0.16), (sx, 0, h - 0.1), 0.012, n=4, caps=False)
        b.box("pg_yellow", L - 0.08, -0.045, 0.52, L - 0.02, 0.045, 0.6, bevel=0.006)        # latch


def _swing_set(b, x0, x1, y, seats, h=2.3, seat_z=SURF + 0.4, frame="pg_blue"):
    """A-frame swing set along X: splayed legs and a brace at each end, a top beam, chains
    down to flat seats at seat_z. seats: (x, material) per seat."""
    for x in (x0, x1):
        for sy in (-1, 1):
            b.rod(frame, (x, y, h), (x, y + sy * 0.85, 0.0), 0.045, n=8)
        b.rod(frame, (x, y - 0.5, 0.95), (x, y + 0.5, 0.95), 0.025, n=6)
        b.sphere("pg_yellow", x, y, h, 0.075, u=10, v=6)
    b.rod(frame, (x0, y, h), (x1, y, h), 0.055, n=10)
    for (sx, mat) in seats:
        for dx in (-0.21, 0.21):
            b.rod("metal_brushed", (sx + dx, y, h - 0.05), (sx + dx, y, seat_z - 0.005), 0.008, n=4, caps=False)
            b.box("metal_brushed", sx + dx - 0.018, y - 0.018, h - 0.07, sx + dx + 0.018, y + 0.018, h - 0.04, bevel=0)
        b.box(mat, sx - 0.24, y - 0.09, seat_z - 0.035, sx + 0.24, y + 0.09, seat_z, bevel=0.012)


def _play_tower(b, x0, y0, s=1.4, deck=1.0, eave=2.2, ridge=2.8, step=0.5):
    """Climbing tower: four yellow posts, a deck at `deck`, a red gable roof (ridge along
    X), a blue back panel with a porthole, a front rail, a climbing wall up the front with
    coloured holds, a lower step deck on the left with steps and rungs up to the deck."""
    x1, y1 = x0 + s, y0 + s
    ym = (y0 + y1) / 2
    for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        b.box("pg_yellow", x - 0.05, y - 0.05, 0.0, x + 0.05, y + 0.05, eave, bevel=0.012, axes="z")
    b.box("oak", x0 - 0.02, y0 - 0.02, deck - 0.06, x1 + 0.02, y1 + 0.02, deck, bevel=0.01)
    b.prism("pg_red", [(y0 - 0.2, eave), (y1 + 0.2, eave), (ym, ridge)], x0 - 0.2, x1 + 0.2, axis="x", bevel=0.01)
    b.box("pg_blue", x0 + 0.05, y1 - 0.04, deck, x1 - 0.05, y1 - 0.01, deck + 0.82, bevel=0.008)
    b.cyl("pg_yellow", (x0 + x1) / 2, y1 - 0.05, deck + 0.45, 0.2, 0.01, n=16, axis="y")
    b.cyl("pg_blue", (x0 + x1) / 2, y1 - 0.055, deck + 0.45, 0.13, 0.006, n=16, axis="y")
    for z in (deck + 0.4, deck + 0.78):
        b.rod("pg_green", (x0 + 0.05, y0, z), (x1 - 0.05, y0, z), 0.025, n=6)
    for x in (x0 + 0.47, x0 + 0.93):
        b.rod("pg_green", (x, y0, deck), (x, y0, deck + 0.78), 0.02, n=6)
    # climbing wall up the front, leaning back onto the deck edge
    lean = math.degrees(math.atan2(0.42, deck))
    with b.at(0, y0 - 0.42, 0, rx=lean):        # local +z climbs toward +Y
        L = math.hypot(0.42, deck)
        b.box("pg_blue", x0 + 0.12, -0.05, 0.0, x1 - 0.12, 0.0, L - 0.04, bevel=0.01)
        rng = b.rng
        for k in range(9):
            hx = x0 + 0.25 + (k % 3) * 0.45 + rng.uniform(-0.08, 0.08)
            hz = 0.15 + (k // 3) * 0.32 + rng.uniform(-0.05, 0.05)
            b.ico(PG_BARS[k % 3], hx, -0.06, hz, 0.05, subdiv=1, scale=(1.2, 0.6, 0.9))
    # step deck on the left: two steps up from the ground, rungs from it to the deck
    sx0 = x0 - 0.8
    b.box("oak", sx0, y0 + 0.2, step - 0.05, x0, y1 - 0.2, step, bevel=0.01)
    for (x, yy) in ((sx0 + 0.05, y0 + 0.25), (sx0 + 0.05, y1 - 0.25)):
        b.box("pg_yellow", x - 0.045, yy - 0.045, 0.0, x + 0.045, yy + 0.045, step + 0.55, bevel=0.01, axes="z")
    b.rod("pg_green", (sx0 + 0.05, y0 + 0.25, step + 0.5), (sx0 + 0.05, y1 - 0.25, step + 0.5), 0.022, n=6)
    b.box("oak", sx0 - 0.35, y0 + 0.25, step * 0.5 - 0.04, sx0, y1 - 0.25, step * 0.5, bevel=0.01)
    for x in (sx0 - 0.3, sx0 - 0.05):
        b.box("pg_yellow", x - 0.03, y0 + 0.3, 0.0, x + 0.03, y0 + 0.36, step * 0.5 - 0.04, bevel=0)
        b.box("pg_yellow", x - 0.03, y1 - 0.36, 0.0, x + 0.03, y1 - 0.3, step * 0.5 - 0.04, bevel=0)
    for k in range(3):
        z = step + 0.12 + k * 0.13
        b.rod("pg_green", (x0 - 0.04, ym - 0.2, z), (x0 - 0.04, ym + 0.2, z), 0.018, n=6)


def _slide(b, x, y, z_top, run=1.8, z_end=0.28, out=0.45, w=0.5, mat="pg_yellow"):
    """Slide going down toward +X from (x, y, z_top): a chute with side walls, a flat
    run-out at z_end on two legs, grab bars at the top."""
    drop = z_top - z_end
    ang = math.degrees(math.atan2(drop, run))
    L = math.hypot(run, drop)
    with b.at(x, y, z_top, ry=ang):
        b.box(mat, 0.0, -w / 2, -0.05, L, w / 2, 0.0, bevel=0.01)
        for sy in (-1, 1):
            b.box(mat, 0.0, sy * w / 2 - 0.025, -0.05, L, sy * w / 2 + 0.025, 0.17, bevel=0.012)
    xe = x + run
    b.box(mat, xe, y - w / 2, z_end - 0.05, xe + out, y + w / 2, z_end, bevel=0.01)
    for sy in (-1, 1):
        b.box(mat, xe, y + sy * w / 2 - 0.025, z_end - 0.05, xe + out, y + sy * w / 2 + 0.025, z_end + 0.17,
              bevel=0.012)
        b.box("pg_green", xe + out - 0.12, y + sy * (w / 2 - 0.06) - 0.03, 0.0, xe + out - 0.06,
              y + sy * (w / 2 - 0.06) + 0.03, z_end - 0.05, bevel=0)
        b.rod("pg_green", (x - 0.02, y + sy * (w / 2 + 0.03), z_top), (x + 0.08, y + sy * (w / 2 + 0.03), z_top + 0.6),
              0.02, n=6)


def _arch_climber(b, cx, y, R=0.95, w=0.6, n=10, frame="pg_red", rung="pg_yellow"):
    """Rainbow arch climber: two half-circle rails across X with rungs between them."""
    for sy in (-1, 1):
        pts = [(cx + R * math.cos(math.pi * k / n), y + sy * w / 2, R * math.sin(math.pi * k / n)) for k in
               range(n + 1)]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.rod(frame, p0, p1, 0.035, n=6)
    for k in range(1, n):
        x, z = cx + R * math.cos(math.pi * k / n), R * math.sin(math.pi * k / n)
        b.rod(rung, (x, y - w / 2, z), (x, y + w / 2, z), 0.02, n=6)


def _spring_rider(b, x, y, body, accent, rz=0.0, spots=False):
    """Spring rider facing +X (turned rz): a base plate, a coil spring, a round bug-like
    body with a seat, a head with eyes, a grab bar and footrests."""
    with b.at(x, y, 0, rz=rz):
        b.cyl("pg_green", 0, 0, 0.0, 0.26, 0.04, n=12, bevel=0.01)
        turns, segs, r, z0, z1 = 4, 8, 0.075, 0.04, 0.44
        pts = [(r * math.cos(2 * math.pi * k / segs), r * math.sin(2 * math.pi * k / segs),
                z0 + (z1 - z0) * k / (turns * segs)) for k in range(turns * segs + 1)]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.rod("metal_brushed", p0, p1, 0.013, n=4, caps=False)
        b.ico(body, 0.0, 0.0, 0.6, 0.28, subdiv=2, scale=(1.35, 0.78, 0.62))
        if spots:
            for (sx, sy) in ((-0.15, 0.12), (0.05, -0.15), (-0.2, -0.1), (0.1, 0.16)):
                b.ico("metal_black", sx, sy, 0.7, 0.05, subdiv=1, scale=(1, 1, 0.5))
        b.sphere(accent, 0.38, 0.0, 0.74, 0.15, u=10, v=7)
        for sy in (-0.065, 0.065):
            b.sphere("metal_black", 0.5, sy, 0.79, 0.025, u=6, v=4)
        b.box(accent, -0.22, -0.13, 0.7, 0.06, 0.13, 0.76, bevel=0.025)
        b.rod(accent, (0.22, 0.0, 0.76), (0.22, 0.0, 0.92), 0.02, n=6)
        b.rod(accent, (0.22, -0.15, 0.92), (0.22, 0.15, 0.92), 0.02, n=6)
        b.rod(accent, (0.12, -0.26, 0.42), (0.12, 0.26, 0.42), 0.018, n=6)


def _sandpit(b, x0, y0, x1, y1, rng, top=SURF + 0.28, t=0.15, sand=0.045):
    """Timber-edged sandpit (edge top `top`, wide enough to sit on), sand a little above
    the ground, a sandcastle, a bucket and spade, a mound, all clear of the back edge
    where children sit with their feet in the sand."""
    for (a0, a1, c0, c1) in ((x0, x1, y0, y0 + t), (x0, x1, y1 - t, y1), (x0, x0 + t, y0 + t, y1 - t),
                             (x1 - t, x1, y0 + t, y1 - t)):
        b.box("oak", a0, c0, 0.0, a1, c1, top, bevel=0.015)
    b.box("pg_sand", x0 + t, y0 + t, 0.0, x1 - t, y1 - t, sand, bevel=0)
    cx, cy = x0 + 0.65, y0 + 0.5
    b.cyl("pg_sand", cx, cy, sand, 0.2, 0.12, n=12, r2=0.17)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        tx, ty = cx + 0.15 * math.cos(a), cy + 0.15 * math.sin(a)
        b.cyl("pg_sand", tx, ty, sand + 0.12, 0.05, 0.1, n=8)
        b.cyl("pg_red", tx, ty, sand + 0.22, 0.05, 0.06, n=8, r2=0.0)
    b.cyl("pg_sand", cx, cy, sand + 0.12, 0.08, 0.16, n=10)
    b.ico("pg_sand", x1 - 0.6, y0 + 0.5, sand, 0.28, subdiv=1, scale=(1.2, 1.0, 0.35))
    bx, by = x0 + 1.25, y0 + 0.42
    b.cyl("pg_blue", bx, by, sand, 0.065, 0.14, n=10, r2=0.085)
    b.rod("pg_yellow", (bx - 0.085, by, sand + 0.14), (bx, by, sand + 0.22), 0.006, n=4)
    b.rod("pg_yellow", (bx, by, sand + 0.22), (bx + 0.085, by, sand + 0.14), 0.006, n=4)
    with b.at(bx + 0.32, by + 0.05, sand, rz=35):
        b.box("pg_yellow", -0.06, -0.05, 0.0, 0.06, 0.07, 0.012, bevel=0)
        b.rod("pg_red", (0.0, 0.07, 0.008), (0.0, 0.3, 0.06), 0.012, n=5)


def _tree_planter(b, x, y, r=0.5, h=0.45, mat="stone_warm", leaf=("leaves", "leaves_dark"), th=3.05):
    """A small tree in a round planter."""
    b.cyl(mat, x, y, 0.0, r, h, n=16, bevel=0.02)
    b.cyl("soil", x, y, h - 0.02, r - 0.05, 0.03, n=16)
    _tree(b, x, y, h=th, r=0.8, leaf=leaf[0], leaf2=leaf[1])


def playground(b):
    """Playground (8 tiles, 16 m, open-air): swings, a climbing tower with a slide, an
    arch climber, spring riders, a sandpit, benches and trees inside a low fence."""
    W = 16.0
    _setup(b, extra={"metal_dark": "metal_black", "screen_bezel": "metal_black", "wood_dark": "oak",
                     "concrete_dark": "stone_warm"})
    b.smooth_mats |= {"pg_sand"}
    rng = b.rng
    # rubber safety surface with coloured play zones and a hopscotch of plain squares
    b.box("pg_rubber", 0.0, 0.0, 0.0, W, D, SURF, bevel=0)
    _flat(b, "pg_rubber_blue", _round_rect(0.45, 3.35, 5.05, 5.95, 0.6), SURF + 0.002)
    _flat(b, "pg_rubber_red", _round_rect(4.9, 4.2, 10.75, 7.15, 0.6), SURF + 0.0025)
    _flat(b, "pg_rubber_blue", [(12.0 + 1.35 * math.cos(a), 5.6 + 0.85 * math.sin(a)) for a in
                                (2 * math.pi * k / 20 for k in range(20))], SURF + 0.002)
    hop = [(0, 0), (0, 1), (-0.5, 2), (0.5, 2), (0, 3), (-0.5, 4), (0.5, 4), (0, 5)]
    for i, (u, v) in enumerate(hop):
        hx, hy = 9.0 + u * 0.82, 0.75 + v * 0.42
        _flat(b, "pg_yellow" if i % 2 == 0 else "pg_rubber_blue", [(hx - 0.19, hy - 0.19), (hx + 0.19, hy - 0.19),
                                                                    (hx + 0.19, hy + 0.19), (hx - 0.19, hy + 0.19)],
              SURF + 0.002)

    # fence all round, the gate at the front right swung open into the playground
    g0, g1 = 10.75, 11.95
    _pg_fence(b, 0.1, W - 0.1, 0.1, "x", gaps=((g0, g1),))
    _pg_fence(b, 0.1, W - 0.1, D - 0.1, "x")
    _pg_fence(b, 0.1, D - 0.1, 0.1, "y", ends=False, pitch=0.3)
    _pg_fence(b, 0.1, D - 0.1, W - 0.1, "y", ends=False, pitch=0.3)
    _pg_gate(b, g0, g1, 0.1)

    # swings: the left and right seats taken, a parent pushing the left one
    sy = 4.6
    _swing_set(b, 0.8, 4.6, sy, ((1.45, "pg_red"), (2.7, "pg_yellow"), (3.95, "pg_red")))
    for x in (1.45, 3.95):
        b.anchor("seat", x, sy, SURF + 0.4, facing=0, tag="KID")
    b.anchor("stand", 1.45, 5.45, SURF, facing=0, tag="parent")
    b.anchor("stand", 5.2, 4.0, SURF, facing=-100, tag="KID")

    # climbing tower with the slide down to the right
    tx0, ty0, deck = 6.4, 5.0, 1.0
    _play_tower(b, tx0, ty0, deck=deck)
    _slide(b, tx0 + 1.4 + 0.02, ty0 + 0.7, deck - 0.01)
    b.anchor("stand", tx0 + 0.7, ty0 + 0.75, deck, facing=30, tag="KID")
    b.anchor("stand", tx0 - 0.4, ty0 + 0.7, 0.5, facing=60, tag="KID")
    b.anchor("stand", 10.5, ty0 + 0.7, SURF, facing=-90, tag="KID")

    # arch climber and spring riders on the right
    _arch_climber(b, 12.0, 5.6)
    b.anchor("stand", 12.0, 4.85, SURF, facing=-20, tag="KID")
    _spring_rider(b, 12.55, 2.75, "pg_red", "pg_yellow", rz=0, spots=True)
    _spring_rider(b, 14.3, 2.55, "pg_blue", "pg_yellow", rz=15)
    b.anchor("stand", 11.95, 2.75, SURF, facing=90, tag="KID")
    b.anchor("stand", 13.7, 2.4, SURF, facing=80, tag="KID")

    # sandpit at the front with three children on its back edge, a parent watching
    sx0, sy0, sx1, sy1 = 4.75, 0.85, 7.35, 2.35
    _sandpit(b, sx0, sy0, sx1, sy1, rng)
    for x in (5.35, 6.05, 6.75):
        b.anchor("seat", x, sy1 - 0.075, SURF + 0.28, facing=0, tag="KID")
    b.anchor("stand", 4.3, 1.35, SURF, facing=70, tag="parent")

    # benches for parents along the back, trees in planters in the corners, lamp posts, a bin
    for bx in (3.05, 13.0):
        with b.at(bx, 7.15, SURF):
            _garden_bench(b, w=1.9)
            for dx in (-0.6, 0.0, 0.6):
                b.anchor("seat", dx, 0.04, 0.45, tag="bench")
    _tree_planter(b, 1.3, 6.95)
    _tree_planter(b, 14.75, 6.95, leaf=("leaves_dark", "leaves"), th=3.15)
    _lamp_post(b, 5.0, 7.45)
    _lamp_post(b, 10.9, 7.45)
    b.cyl("pg_green", 11.55, 7.35, 0.0, 0.2, 0.75, n=12, r2=0.21)
    b.cyl("metal_black", 11.55, 7.35, 0.75, 0.22, 0.05, n=12, bevel=0.01)
