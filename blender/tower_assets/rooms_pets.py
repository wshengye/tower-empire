"""Pets update: rooms for pets and their owners, and the pets themselves.

Rooms use the frame of rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back
from the open front, z in [0, 3.7]. The indoor ones get the usual shell (walls,
ceiling, painted back wall); dog_run is open-air like rooms_outdoor.py (no ceiling,
back/side walls or backdrop, edges 1.1 m at most, the lamp posts top out at exactly
3.7 m so the size check sees the full height). No text anywhere: paw prints and
dog bones are the icons.

    pet_relief  (2 tiles, indoor) tiled room with an artificial-turf patch, a channel
                drain and a grate, a red fire hydrant and a short post on the turf, a
                poop-bag dispenser over a lidded bin, a hose reel, a raised dog-wash tub
                with steps and a hand shower, a trail of paw prints on the back wall
    dog_run     (8 tiles, open-air: street level or a roof terrace) turf with a bark-chip
                corner, a low black fence all round (gate gap at the front, gate swung
                open), weave poles, a jump bar, an A-frame, a tunnel, a drinking fountain
                with a dog bowl, two benches, two trees, a poop-bag station, two lamp posts
                with festoon lights
    pet_shop    (4 tiles, indoor) a wall of glowing fish tanks, pet-food shelving (sacks,
                bags, tins), a slatwall of leashes, collars and toys, a toy table, a bird
                cage, a cat scratching tower, a counter with a till
    vet         (4 tiles, indoor) reception desk and a waiting bench at the front; behind a
                half-height partition a stainless exam table, wall cabinets with a sink,
                an X-ray light box, a floor scale, an instrument trolley
    pet_groomer (3 tiles, indoor) two grooming tables with grooming arms, a raised bath
                with a hand shower, a stand dryer, shampoo shelves, a waiting bench, a
                little display of bows and collars

Anchor tags (b.anchor, see rooms.py for the types):
    pet_relief   stand owner (on the tiles at the front), stand dog (on the turf)
    dog_run      stand owner, seat bench, stand dog (on the turf / bark)
    pet_shop     browse shelf, staff counter, stand queue (front of the queue first)
    vet          seat waiting, stand PATIENT (the owner, beside the exam table),
                 staff vet (across the table), staff desk (behind reception)
    pet_groomer  stand CLIENT (beside each table), staff groomer, seat waiting
"dog" spots are checked by verify_assets.py with a full person's body, so they are
always clear for a dog.

Props (origin bottom-centre):
    dog       ~0.77 m nose to tail, head top ~0.5 m, standing, FACING +X (the game
              draws it with yaw 0 walking toward +x, like cleaning_cart). Coat TINT_coat.
    cat       ~0.5 m nose to tail, standing with its tail up, facing +X. Coat TINT_coat.
    pet_sign  A-frame "pets welcome" board, 0.5 x 0.35 x 0.86 m, paw print and dog bone
              on both faces; the front faces -Y (the camera).
"""

import math

from . import materials
from .props import cabinet, keyboard, monitor, pendant, plant, round_table, wall_art
from .rooms import BACK, CEIL, D, H, WALL, linear_light, panel_grid, shell
from .rooms_destinations import _garden_bench, _tree
from .rooms_leisure import _string_lights
from .rooms_outdoor import _lamp_post, _setup, _torus   # also registers od_turf, od_lawn, od_aqua ...
from .rooms_retail import case, till
from .rooms_wellness import _backed_bench           # also registers clinic_floor

R = materials.register
# --- pets -------------------------------------------------------------------------
R("TINT_coat", "#D6D6D6", 0.8)            # fur: the game tints each dog / cat
R("pet_eye", "#141416", 0.2)              # eyes, noses, pupils
R("pet_red", "#D0372D", 0.45)             # collars, the fire hydrant
R("pet_pink", "#E7A0A0", 0.5)             # tongue, cat's nose
R("pet_cat_eye", "#C7C23A", 0.25)         # cat's yellow-green eyes
# --- icons and signs ----------------------------------------------------------------
R("pet_paw", "#3C8C86", 0.6)              # teal paw prints, trims, grooming mats
R("pet_bone", "#E8963A", 0.55)            # orange dog bones
R("pet_board", "#F2ECDD", 0.7)            # A-frame board face
# --- rooms ---------------------------------------------------------------------------
R("pet_tile", "#D9D4CB", 0.4)             # relief room / groomer floor tiles
R("pet_tile_wall", "#BFE2DA", 0.3)        # mint wall tiles
R("pet_sunny", "#F2D27E", 0.85)           # relief room back wall
R("pet_green", "#4E9A5A", 0.5)            # bag dispensers, bins, hose reel
R("pet_bark", "#7B5232", 1.0)             # bark chips
R("pet_bark_light", "#A3754A", 1.0)
R("pet_sand", "#D9C38F", 0.9)             # aquarium gravel, bird-cage floor
R("pet_sisal", "#C9A877", 0.95)           # scratching-post rope
R("pet_shop_teal", "#7CC0B5", 0.8)        # pet shop back wall
R("EMIT_aquarium", "#2C8FB0", 0.3, emit="#2AA6D8", strength=3.2)
R("EMIT_xray", "#E2EEF8", 0.4, emit="#D4E8FF", strength=3.0)
R("vet_film", "#26303A", 0.3)
R("vet_mint", "#CFE8DF", 0.85)
R("vet_teal", "#2F8A80", 0.6)
R("groom_pink", "#F3C9D1", 0.85)

TURF = 0.03        # turf top (low enough that the body boxes' 3 cm floor grace clears it)
BARK_Z = 0.045     # bark-chip top in the dog run
FOOD = ("prod_red", "prod_blue", "prod_green", "prod_yellow", "prod_white")


# =====================================================================
# icons and small shared pieces
# =====================================================================
def _rot2(polys, ang, cx, cz):
    a = math.radians(ang)
    c, s = math.cos(a), math.sin(a)
    return [[(cx + x * c - z * s, cz + x * s + z * c) for (x, z) in p] for p in polys]


def _ellipse(cx, cz, rx, rz, n=8, tilt=0.0):
    t = math.radians(tilt)
    out = []
    for i in range(n):
        a = 2 * math.pi * i / n
        x, z = rx * math.cos(a), rz * math.sin(a)
        out.append((cx + x * math.cos(t) - z * math.sin(t), cz + x * math.sin(t) + z * math.cos(t)))
    return out


def _paw_polys(s, ang=0.0, cx=0.0, cz=0.0):
    """Paw print as 2D polygons (u, v), counter-clockwise: a main pad and four toes.
    s is the print's overall height, centred about (cx, cz); ang turns it (deg, CCW)."""
    k = s / 0.8
    pad = []
    for i in range(12):
        t = 2 * math.pi * i / 12
        pad.append((0.30 * k * math.cos(t) * (1.0 - 0.22 * math.sin(t)),
                    0.23 * k * math.sin(t) - 0.15 * k))
    polys = [pad]
    for (dx, dz, r, tilt) in ((-0.34, 0.13, 0.095, 25), (-0.125, 0.28, 0.105, 8),
                              (0.125, 0.28, 0.105, -8), (0.34, 0.13, 0.095, -25)):
        polys.append(_ellipse(dx * k, dz * k, r * k, 1.28 * r * k, n=8, tilt=tilt))
    return _rot2(polys, ang, cx, cz)


def _bone_polys(L, w, ang=0.0, cx=0.0, cz=0.0):
    """Cartoon dog bone (a bar with two knobs at each end), L long and w tall."""
    r = w * 0.3
    e = L / 2 - r
    polys = [[(-e, -w * 0.18), (e, -w * 0.18), (e, w * 0.18), (-e, w * 0.18)]]
    for sx in (-1, 1):
        for sz in (-1, 1):
            polys.append(_ellipse(sx * e, sz * (w / 2 - r), r, r, n=8))
    return _rot2(polys, ang, cx, cz)


def _decal(b, mat, polys, y=0.0, depth=0.0):
    """2D polygons drawn in the local XZ plane facing -Y at depth y: flat faces, or
    prisms `depth` thick behind y (for free-standing boards)."""
    for p in polys:
        if depth:
            b.prism(mat, p, y, y + depth, axis="y", bevel=0)
        else:
            b.poly(mat, [(u, y, v) for (u, v) in p])


def _paw(b, mat, cx, cz, s, ang=0.0, y=0.0, depth=0.0):
    _decal(b, mat, _paw_polys(s, ang, cx, cz), y, depth)


def _bone(b, mat, cx, cz, L, w, ang=0.0, y=0.0, depth=0.0):
    _decal(b, mat, _bone_polys(L, w, ang, cx, cz), y, depth)


def _quad_x(b, mat, y0, z0, y1, z1, x, facing=1):
    """Rectangle in a YZ plane at x, facing +X (facing=1) or -X."""
    if facing > 0:
        b.poly(mat, [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)])
    else:
        b.poly(mat, [(x, y1, z0), (x, y0, z0), (x, y0, z1), (x, y1, z1)])


def _strip(b, mat, p0, p1, w, y):
    """Flat strip from p0 to p1 (x, z) in the XZ plane at depth y, facing -Y."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz) or 1.0
    nx, nz = -dz / L * w / 2, dx / L * w / 2
    pts = [(p0[0] - nx, p0[1] - nz), (p1[0] - nx, p1[1] - nz), (p1[0] + nx, p1[1] + nz), (p0[0] + nx, p0[1] + nz)]
    b.poly(mat, [(u, y, v) for (u, v) in pts])


def _hydrant(b, x, y, z0=0.0, mat="pet_red", cap="metal_brushed"):
    """Classic fire hydrant, about 0.62 m tall; the big outlet faces -Y."""
    b.cyl(mat, x, y, z0, 0.12, 0.05, n=12, bevel=0.01)
    b.cyl(mat, x, y, z0 + 0.05, 0.085, 0.42, n=12)
    b.cyl(mat, x, y, z0 + 0.45, 0.105, 0.045, n=12, bevel=0.01)
    b.sphere(mat, x, y, z0 + 0.49, 0.088, u=12, v=6, scale=(1, 1, 0.8))
    b.cyl(cap, x, y, z0 + 0.55, 0.026, 0.06, n=5)
    for sx in (-1, 1):                                       # side outlets with caps
        x0 = x + (0.07 if sx > 0 else -0.13)
        b.cyl(mat, x0, y, z0 + 0.33, 0.038, 0.06, n=8, axis="x")
        b.cyl(cap, x + sx * 0.13 - (0.0 if sx > 0 else 0.022), y, z0 + 0.33, 0.044, 0.022, n=6, axis="x")
    b.cyl(mat, x, y - 0.145, z0 + 0.28, 0.055, 0.07, n=10, axis="y")   # front outlet
    b.cyl(cap, x, y - 0.165, z0 + 0.28, 0.062, 0.022, n=6, axis="y")


def _wash_tub(b, x0, x1, y0, y1, base=0.5, top=0.95, steps=None):
    """Raised stainless dog-wash tub on legs with a rubber mat inside; steps=(xa, xb)
    adds a two-step stool against its left side."""
    t = 0.03
    for x in (x0 + 0.06, x1 - 0.1):
        for y in (y0 + 0.06, y1 - 0.1):
            b.box("metal_brushed", x, y, 0.0, x + 0.04, y + 0.04, base, bevel=0.006)
    b.box("metal_brushed", x0 + 0.08, y0 + 0.08, 0.16, x1 - 0.08, y1 - 0.08, 0.19, bevel=0.004)   # shelf
    b.box("metal_brushed", x0, y0, base, x1, y1, base + 0.04, bevel=0.01)
    b.box("metal_brushed", x0, y0, base, x1, y0 + t, top, bevel=0.01)
    b.box("metal_brushed", x0, y1 - t, base, x1, y1, top, bevel=0.01)
    b.box("metal_brushed", x0, y0, base, x0 + t, y1, top, bevel=0.01)
    b.box("metal_brushed", x1 - t, y0, base, x1, y1, top, bevel=0.01)
    b.box("screen_bezel", x0 + t + 0.03, y0 + t + 0.03, base + 0.04, x1 - t - 0.03, y1 - t - 0.03, base + 0.05, bevel=0)
    b.cyl("metal_dark", (x0 + x1) / 2, (y0 + y1) / 2, base + 0.05, 0.04, 0.004, n=8)
    if steps:
        xa, xb = steps
        b.box("metal_brushed", xa, y0 + 0.07, 0.0, xb, y1 - 0.07, 0.3, bevel=0.01)
        b.box("metal_brushed", (xa + xb) / 2, y0 + 0.07, 0.3, xb, y1 - 0.07, 0.6, bevel=0.01)
        b.box("screen_bezel", xa + 0.02, y0 + 0.09, 0.3, (xa + xb) / 2 - 0.02, y1 - 0.09, 0.31, bevel=0)
        b.box("screen_bezel", (xa + xb) / 2 + 0.02, y0 + 0.09, 0.6, xb - 0.02, y1 - 0.09, 0.61, bevel=0)


def _hand_shower(b, x, y=BACK, z=1.2, hose="screen_bezel"):
    """Wall mixer with a spout, a riser rail and a hand shower on a hose (wall at y)."""
    b.box("metal_brushed", x - 0.08, y - 0.05, z - 0.06, x + 0.08, y, z + 0.06, bevel=0.012)
    b.rod("metal_brushed", (x - 0.03, y - 0.05, z + 0.02), (x - 0.1, y - 0.09, z + 0.04), 0.01, n=5)
    b.rod("metal_brushed", (x, y - 0.04, z - 0.05), (x, y - 0.17, z - 0.12), 0.014, n=6)
    rx = x + 0.26
    b.rod("metal_brushed", (rx, y - 0.045, z + 0.05), (rx, y - 0.045, z + 0.8), 0.012, n=6)
    for zz in (z + 0.05, z + 0.8):
        b.box("metal_brushed", rx - 0.02, y - 0.05, zz - 0.02, rx + 0.02, y, zz + 0.02, bevel=0.004)
    hz = z + 0.65                                             # the head, clipped on the rail
    b.rod("metal_brushed", (rx, y - 0.07, hz - 0.16), (rx, y - 0.09, hz), 0.016, n=6)
    b.cyl("metal_brushed", rx, y - 0.12, hz, 0.045, 0.05, n=10, axis="y")
    b.rod(hose, (x + 0.06, y - 0.04, z - 0.06), (x + 0.16, y - 0.1, z - 0.32), 0.011, n=5)
    b.rod(hose, (x + 0.16, y - 0.1, z - 0.32), (rx, y - 0.09, z - 0.2), 0.011, n=5)
    b.rod(hose, (rx, y - 0.09, z - 0.2), (rx, y - 0.07, hz - 0.16), 0.011, n=5)


def _tiny_bag_box(b, x, y, z, front=-1, paw="paint_white"):
    """Poop-bag dispenser box (front facing -Y), a bag poking out, a paw on it."""
    b.box("pet_green", x - 0.13, y - 0.09, z, x + 0.13, y + 0.05, z + 0.32, bevel=0.02)
    b.box("metal_dark", x - 0.06, y - 0.093, z + 0.03, x + 0.06, y - 0.088, z + 0.05, bevel=0)
    b.box("screen_bezel", x - 0.03, y - 0.098, z - 0.07, x + 0.03, y - 0.09, z + 0.04, bevel=0)
    _paw(b, paw, x, z + 0.19, 0.13, y=y - 0.0905)


# =====================================================================
# Pet relief room (2 tiles)
# =====================================================================
def pet_relief(b):
    """Small tiled room where dogs do their business on a turf patch."""
    W = 4.0
    shell(b, W, floor="pet_tile", wall="paint_white", back="pet_sunny", skirting=None)
    TH = 1.2
    # mint wall tiles to 1.2 m with white grout and a teal trim
    b.box("pet_tile_wall", WALL, BACK - 0.012, 0.01, W - WALL, BACK, TH, bevel=0)
    b.box("pet_tile_wall", WALL, 0.0, 0.01, WALL + 0.012, BACK - 0.012, TH, bevel=0)
    b.box("pet_tile_wall", W - WALL - 0.012, 0.0, 0.01, W - WALL, BACK - 0.012, TH, bevel=0)
    b.box("pet_paw", WALL, BACK - 0.022, TH, W - WALL, BACK, TH + 0.05, bevel=0.005, axes="x")
    b.box("pet_paw", WALL, 0.0, TH, WALL + 0.022, BACK - 0.022, TH + 0.05, bevel=0.005, axes="y")
    b.box("pet_paw", W - WALL - 0.022, 0.0, TH, W - WALL, BACK - 0.022, TH + 0.05, bevel=0.005, axes="y")
    yb = BACK - 0.0125
    for z in (0.3, 0.6, 0.9):
        b.quad_y("paint_white", WALL + 0.012, z - 0.004, W - WALL - 0.012, z + 0.004, yb)
        _quad_x(b, "paint_white", 0.0, z - 0.004, BACK - 0.012, z + 0.004, WALL + 0.0125, 1)
        _quad_x(b, "paint_white", 0.0, z - 0.004, BACK - 0.012, z + 0.004, W - WALL - 0.0125, -1)
    for i in range(1, 13):
        x = WALL + i * 0.3
        if x < W - WALL - 0.05:
            b.quad_y("paint_white", x - 0.004, 0.01, x + 0.004, TH, yb)
    for i in range(1, 26):
        y = i * 0.3
        _quad_x(b, "paint_white", y - 0.004, 0.01, y + 0.004, TH, WALL + 0.0125, 1)
        _quad_x(b, "paint_white", y - 0.004, 0.01, y + 0.004, TH, W - WALL - 0.0125, -1)
    # floor tile joints (the turf covers the middle ones)
    for i in range(1, 20):
        b.quad_z("grout", WALL, i * 0.4 - 0.004, W - WALL, i * 0.4 + 0.004, 0.0105)
    for i in range(1, 10):
        b.quad_z("grout", WALL + i * 0.4 - 0.004, 0.0, WALL + i * 0.4 + 0.004, BACK, 0.0105)

    # the turf patch with a rubber edging and mowing stripes
    tx0, tx1, ty0, ty1 = 0.32, W - 0.32, 1.78, 6.72
    E = 0.05
    for (a0, b0, a1, b1) in ((tx0 - E, ty0 - E, tx1 + E, ty0), (tx0 - E, ty1, tx1 + E, ty1 + E),
                             (tx0 - E, ty0, tx0, ty1), (tx1, ty0, tx1 + E, ty1)):
        b.box("rubber", a0, b0, 0.0, a1, b1, 0.045, bevel=0.008)
    b.box("od_turf", tx0, ty0, 0.0, tx1, ty1, TURF, bevel=0)
    sw = (tx1 - tx0) / 4
    for i in (1, 3):
        b.quad_z("od_lawn", tx0 + i * sw, ty0, tx0 + (i + 1) * sw, ty1, TURF + 0.0015)
    # channel drain along the front of the turf, a square grate in it
    b.box("metal_brushed", 0.45, 1.5, 0.0, W - 0.45, 1.62, 0.012, bevel=0)
    for i in range(22):
        x = 0.52 + i * (W - 1.04) / 21
        b.quad_z("metal_dark", x - 0.018, 1.52, x + 0.018, 1.6, 0.0125)
    gx, gy = 2.4, 5.55
    b.box("metal_brushed", gx - 0.15, gy - 0.15, 0.0, gx + 0.15, gy + 0.15, TURF + 0.004, bevel=0.004)
    for k in range(5):
        y = gy - 0.1 + k * 0.05
        b.quad_z("metal_dark", gx - 0.11, y - 0.012, gx + 0.11, y + 0.012, TURF + 0.0045)
    # fire hydrant and a short post for the dogs
    _hydrant(b, 1.05, 5.3, TURF)
    b.cyl("oak", 2.95, 3.05, TURF, 0.065, 0.5, n=10, bevel=0.012)
    b.cyl("pet_paw", 2.95, 3.05, TURF + 0.38, 0.068, 0.06, n=10)
    b.cyl("metal_brushed", 2.95, 3.05, TURF + 0.5, 0.07, 0.02, n=10, bevel=0.006)

    # poop-bag dispenser on the left wall by the entrance, lidded pedal bin under it
    with b.at(WALL + 0.012, 0.52, 0, rz=90):          # local -Y points into the room (+X)
        _tiny_bag_box(b, 0.0, -0.05, 1.05)
        b.cyl("pet_green", 0.0, -0.2, 0.0, 0.15, 0.5, n=14, r2=0.16)
        b.cyl("metal_dark", 0.0, -0.2, 0.5, 0.168, 0.035, n=14, bevel=0.008)
        b.sphere("metal_dark", 0.0, -0.2, 0.535, 0.15, u=12, v=5, scale=(1, 1, 0.25))
        b.box("metal_dark", -0.06, -0.39, 0.0, 0.06, -0.33, 0.04, bevel=0.008)      # pedal

    # hose reel on the right wall, the hose hanging down to a nozzle
    with b.at(W - WALL - 0.012, 5.95, 0, rz=-90):     # local -Y points into the room (-X)
        z = 1.2
        b.box("metal_brushed", -0.13, -0.02, z - 0.22, 0.13, 0.0, z + 0.22, bevel=0.01)
        b.cyl("metal_brushed", 0.0, -0.3, z, 0.025, 0.28, n=8, axis="y")
        for yy in (-0.08, -0.28):
            b.cyl("pet_green", 0.0, yy - 0.012, z, 0.21, 0.024, n=16, axis="y", bevel=0.006)
        for k in range(3):
            with b.at(0.0, -0.12 - k * 0.05, z, rx=90):
                _torus(b, ("prod_yellow",), 0.14, 0.024, nu=14, nv=4, band=14)
        b.rod("prod_yellow", (0.12, -0.17, z - 0.08), (0.16, -0.2, z - 0.55), 0.022, n=6)
        b.rod("prod_yellow", (0.16, -0.2, z - 0.55), (0.08, -0.22, z - 0.72), 0.022, n=6)
        b.rod("pet_green", (0.08, -0.22, z - 0.72), (0.05, -0.22, z - 0.88), 0.03, n=8, r2=0.022)

    # raised dog-wash tub with a step stool in the back right corner, hand shower over it
    _wash_tub(b, 2.72, W - WALL - 0.03, 6.98, BACK - 0.02, steps=(2.22, 2.72))
    _hand_shower(b, 3.05, BACK, 1.25)
    with b.at(3.75, BACK, 1.55, rx=90):                # restraint ring on the wall
        _torus(b, ("metal_brushed",), 0.04, 0.007, nu=10, nv=3, band=10)
    # towel cabinet at the back left, rolled towels and a spray bottle on it
    with b.at(0.95, BACK - 0.23, 0):
        cabinet(b, 1.4, 0.44, 0.85, body="paint_white", top="oak", doors=2, handle="metal_brushed")
    for i, (x, z, m) in enumerate(((0.45, 0.91, "prod_blue"), (0.6, 0.91, "prod_yellow"),
                                   (0.75, 0.91, "prod_blue"), (0.525, 1.03, "prod_white"),
                                   (0.675, 1.03, "prod_yellow"))):
        b.cyl(m, x, BACK - 0.4, z, 0.06, 0.32, n=10, axis="y", bevel=0.01)
    b.cyl("pet_green", 1.25, BACK - 0.25, 0.85, 0.035, 0.18, n=8)
    b.box("prod_white", 1.23, BACK - 0.29, 1.03, 1.27, BACK - 0.21, 1.1, bevel=0.008)
    b.box("pet_green", 1.45, BACK - 0.33, 0.85, 1.6, BACK - 0.13, 1.05, bevel=0.01)       # spare bag rolls
    # a trail of paw prints walking up the back wall
    a = math.radians(52)
    for i in range(6):
        side = 1 if i % 2 else -1
        x = 0.62 + i * 0.38 * math.cos(a) - side * 0.08 * math.sin(a)
        z = 1.62 + i * 0.38 * math.sin(a) + side * 0.08 * math.cos(a)
        _paw(b, "pet_paw", x, z, 0.21, ang=52 - 90 + side * 6, y=BACK - 0.002)

    # extractor grille and lights
    b.box("metal_brushed", 1.0, 6.75, CEIL - 0.02, 1.6, 7.35, CEIL, bevel=0.004)
    for k in range(5):
        y = 6.83 + k * 0.11
        b.quad_z("metal_dark", 1.06, y - 0.02, 1.54, y + 0.02, CEIL - 0.0205, facing=-1)
    linear_light(b, 0.6, W - 0.6, 2.4)
    linear_light(b, 0.6, W - 0.6, 5.0)

    # people: owners waiting on the tiles at the front, dogs on the turf
    for (x, y, f) in ((1.0, 1.0, 155), (2.05, 0.85, 180), (3.15, 1.05, 205)):
        b.anchor("stand", x, y, 0.0, facing=f, tag="owner")
    for (x, y, f) in ((1.35, 3.1, 60), (2.55, 4.45, -120), (1.95, 6.05, 100)):
        b.anchor("stand", x, y, TURF, facing=f, tag="dog")


# =====================================================================
# Dog run (8 tiles, open-air)
# =====================================================================
FENCE_H = 1.0          # top rail; posts and caps reach 1.06, the gate finials 1.09


def _fence(b, a0, a1, c, along="x", gaps=(), h=FENCE_H, pitch=0.15, post_step=2.0):
    """Low black metal fence from a0 to a1 along `along`, centred at c on the other
    axis: square posts with caps, top and bottom rails and slim vertical bars."""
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
            s = s0 + i * L / n
            B("metal_black", s - 0.03, s + 0.03, c - 0.03, c + 0.03, 0.0, h + 0.03)
            B("metal_black", s - 0.04, s + 0.04, c - 0.04, c + 0.04, h + 0.03, h + 0.06)
        B("metal_black", s0, s1, c - 0.012, c + 0.012, 0.1, 0.13)
        B("metal_black", s0, s1, c - 0.015, c + 0.015, h - 0.04, h)
        nb = max(1, int(round(L / pitch)))
        for k in range(1, nb):
            s = s0 + k * L / nb
            b.rod("metal_black", P(s, TURF), P(s, h - 0.02), 0.008, n=4, caps=False)


def _gate(b, x0, x1, y, swing=75):
    """Gate posts with ball finials at x0 and x1 and a gate leaf hinged on x0, swung
    `swing` degrees into the run."""
    for x in (x0, x1):
        b.box("metal_black", x - 0.045, y - 0.045, 0.0, x + 0.045, y + 0.045, FENCE_H + 0.02, bevel=0.008)
        b.sphere("metal_black", x, y, FENCE_H + 0.05, 0.04, u=10, v=6)
    L = x1 - x0 - 0.1
    with b.at(x0 + 0.05, y, 0, rz=swing):
        for z0, z1 in ((0.1, 0.13), (FENCE_H - 0.09, FENCE_H - 0.06)):
            b.box("metal_black", 0.0, -0.015, z0, L, 0.015, z1, bevel=0)
        for x in (0.0, L - 0.04):
            b.box("metal_black", x, -0.02, 0.08, x + 0.04, 0.02, FENCE_H - 0.04, bevel=0.004)
        nb = int(L / 0.15)
        for k in range(1, nb):
            s = k * L / nb
            b.rod("metal_black", (s, 0, 0.13), (s, 0, FENCE_H - 0.09), 0.008, n=4, caps=False)
        b.box("metal_brushed", L - 0.06, -0.04, 0.55, L - 0.02, 0.04, 0.62, bevel=0.005)    # latch


def _bag_station(b, x, y, top=1.25):
    """Poop-bag station: a post with a dispenser box (facing -Y) and a lidded bin."""
    b.box("metal_black", x - 0.03, y - 0.03, 0.0, x + 0.03, y + 0.03, top - 0.25, bevel=0.006)
    b.box("metal_black", x - 0.12, y - 0.12, 0.0, x + 0.12, y + 0.12, TURF + 0.015, bevel=0.006)
    _tiny_bag_box(b, x, y, top - 0.32)
    bx = x + 0.34
    b.cyl("pet_green", bx, y, 0.0, 0.15, 0.62, n=12, r2=0.16)
    b.cyl("metal_black", bx, y, 0.62, 0.17, 0.05, n=12, bevel=0.01)
    b.box("metal_black", bx - 0.05, y - 0.17, 0.5, bx + 0.05, y - 0.15, 0.58, bevel=0)        # flap
    _paw(b, "paint_white", bx, 0.3, 0.14, y=y - 0.158)


def _dog_fountain(b, x, y):
    """Pedestal drinking fountain with a dog bowl at its foot (bowl on the -X side)."""
    b.box("stone_warm", x - 0.24, y - 0.24, 0.0, x + 0.24, y + 0.24, TURF + 0.05, bevel=0.012)
    b.cyl("metal_brushed", x, y, TURF + 0.05, 0.1, 0.7, n=12, r2=0.085)
    b.cyl("metal_brushed", x, y, 0.78, 0.1, 0.1, n=14, r2=0.2, bevel=0.008)
    b.cyl("od_aqua", x, y, 0.875, 0.17, 0.006, n=14)
    b.rod("metal_brushed", (x + 0.08, y, 0.86), (x + 0.03, y, 0.95), 0.012, n=5)
    _paw(b, "paint_white", x, 0.45, 0.12, y=y - 0.093)
    bx, by = x - 0.42, y - 0.08
    b.cyl("metal_brushed", bx, by, TURF, 0.12, 0.1, n=14, r2=0.16)
    b.cyl("od_aqua", bx, by, TURF + 0.085, 0.14, 0.006, n=14)
    b.rod("metal_brushed", (x - 0.08, y - 0.03, 0.32), (bx + 0.05, by + 0.02, 0.32), 0.015, n=6)
    b.rod("metal_brushed", (bx + 0.05, by + 0.02, 0.32), (bx + 0.05, by + 0.02, 0.22), 0.015, n=6)


def _weave(b, x0, y, n=6, pitch=0.6, h=0.95):
    """Weave poles along X on a base bar; red / blue tops."""
    xa, xb = x0 - 0.15, x0 + (n - 1) * pitch + 0.15
    b.box("paint_white", xa, y - 0.02, TURF, xb, y + 0.02, TURF + 0.03, bevel=0.004)
    for x in (xa, xb - 0.06):
        b.box("paint_white", x, y - 0.15, TURF, x + 0.06, y + 0.15, TURF + 0.03, bevel=0.004)
    for i in range(n):
        x = x0 + i * pitch
        b.cyl("paint_white", x, y, TURF + 0.03, 0.016, h * 0.5, n=8)
        b.cyl(("od_red", "od_blue")[i % 2], x, y, TURF + 0.03 + h * 0.5, 0.016, h * 0.5, n=8)
        b.sphere(("od_red", "od_blue")[i % 2], x, y, TURF + 0.03 + h, 0.02, u=8, v=4)


def _jump(b, x0, x1, y, bar_z=0.5, h=0.95):
    """Jump: two striped uprights on feet and a striped bar across them (along X)."""
    for x in (x0, x1):
        b.box("paint_white", x - 0.035, y - 0.035, TURF, x + 0.035, y + 0.035, h, bevel=0.006, axes="z")
        b.box("paint_white", x - 0.04, y - 0.25, TURF, x + 0.04, y + 0.25, TURF + 0.04, bevel=0.006)
        for k in range(3):
            z = 0.2 + k * 0.28
            b.box("od_red", x - 0.038, y - 0.038, z, x + 0.038, y + 0.038, z + 0.12, bevel=0.004, axes="z")
        b.box("prod_yellow", x - 0.045, y - 0.05, bar_z - 0.04, x + 0.045, y + 0.02, bar_z - 0.015, bevel=0)
    n = 6
    xa, xb = x0 + 0.04, x1 - 0.04
    for i in range(n):
        p = xa + (xb - xa) * i / n
        q = xa + (xb - xa) * (i + 1) / n
        b.rod(("od_red", "paint_white")[i % 2], (p, y, bar_z), (q, y, bar_z), 0.018, n=8, caps=(i in (0, n - 1)))


def _a_frame(b, xc, yc, half=1.3, apex=1.0, w=0.8):
    """A-frame ramp along X: two blue boards with yellow contact zones and slats."""
    ang = math.degrees(math.atan2(apex, half))
    L = math.hypot(half, apex)
    for side in (-1, 1):
        with b.at(xc + side * half, yc, 0, rz=0 if side < 0 else 180, ry=-ang):
            b.box("od_blue", 0.0, -w / 2, -0.04, L, w / 2, 0.0, bevel=0.01)
            b.box("prod_yellow", 0.0, -w / 2 - 0.002, -0.035, 0.75, w / 2 + 0.002, 0.003, bevel=0)
            for k in range(6):
                s = 0.12 + k * (L - 0.25) / 5
                b.box("paint_white", s, -w / 2 + 0.03, 0.0, s + 0.03, w / 2 - 0.03, 0.014, bevel=0)
            for sy in (-1, 1):                               # side rails underneath
                b.box("paint_white", 0.05, sy * (w / 2 - 0.04) - 0.02, -0.1, L - 0.05, sy * (w / 2 - 0.04) + 0.02, -0.04,
                      bevel=0.004)
    b.rod("metal_brushed", (xc, yc - w / 2 - 0.02, apex - 0.01), (xc, yc + w / 2 + 0.02, apex - 0.01), 0.025, n=8)
    for sy in (-1, 1):                                       # spreader bars
        zz = 0.35 * apex / half
        b.rod("metal_brushed", (xc - half + 0.4, yc + sy * (w / 2 - 0.06), zz),
              (xc + half - 0.4, yc + sy * (w / 2 - 0.06), zz), 0.012, n=5)


def _tunnel(b, x0, x1, y, r=0.32, t=0.03, bands=6, mats=("od_blue", "prod_yellow")):
    """Agility tunnel along X: banded tube with an inner lining and rolled rims, two sandbags."""
    zc = r + 0.005
    for i in range(bands):
        xa = x0 + (x1 - x0) * i / bands
        b.cyl(mats[i % 2], xa, y, zc, r, (x1 - x0) / bands, n=14, axis="x", caps=False)
    with b.at(0, y, zc, s=(1, 1, -1)):                     # mirrored: the lining faces inward
        b.cyl("od_blue", x0, 0, 0, r - t, x1 - x0, n=14, axis="x", caps=False)
    for x in (x0, x1):
        with b.at(x, y, zc, ry=90):
            _torus(b, ("od_blue",), r - t / 2, t / 2 + 0.012, nu=14, nv=4, band=14)
    for x in (x0 + 0.45, x1 - 0.45):
        for sy in (-1, 1):
            b.box("pet_bark", x - 0.15, y + sy * (r + 0.02) - 0.08, 0.0, x + 0.15, y + sy * (r + 0.02) + 0.08, 0.14,
                  bevel=0.04)
        b.box("pet_bark", x - 0.06, y - r - 0.04, 0.12, x + 0.06, y + r + 0.04, 0.16, bevel=0.01)
        b.cyl("pet_bark", x - 0.06, y, zc, r + 0.012, 0.12, n=14, axis="x", caps=False)


def dog_run(b):
    """Dog run (8 tiles, 16 m): fenced turf with agility kit; street level or a roof terrace."""
    W = 16.0
    _setup(b, extra={"metal_dark": "metal_black", "screen_bezel": "metal_black", "wood_dark": "bark"})
    b.smooth_mats |= {"pet_bark"}
    rng = b.rng
    b.box("od_turf", 0.0, 0.0, 0.0, W, D, TURF, bevel=0)
    for i in range(8):
        b.quad_z("od_lawn", i * 2.0 + 1.0, 0.0, i * 2.0 + 2.0, D, TURF + 0.0015)
    # bark-chip corner at the back left with log edging; chips scattered on it
    bx0, by0, bx1, by1 = 0.25, 4.55, 4.95, 7.75
    b.box("pet_bark", bx0, by0, 0.0, bx1, by1, BARK_Z, bevel=0)
    b.box("wood_dark", bx0, by0 - 0.07, 0.0, bx1 + 0.07, by0, 0.08, bevel=0.025)
    b.box("wood_dark", bx1, by0, 0.0, bx1 + 0.07, by1, 0.08, bevel=0.025)
    for k in range(110):
        x, y = rng.uniform(bx0 + 0.05, bx1 - 0.05), rng.uniform(by0 + 0.05, by1 - 0.05)
        a = rng.uniform(0, math.pi)
        l, w = rng.uniform(0.03, 0.06), rng.uniform(0.012, 0.022)
        ca, sa = math.cos(a), math.sin(a)
        pts = [(x - l * ca + w * sa, y - l * sa - w * ca), (x + l * ca + w * sa, y + l * sa - w * ca),
               (x + l * ca - w * sa, y + l * sa + w * ca), (x - l * ca - w * sa, y - l * sa + w * ca)]
        b.poly("pet_bark_light", [(px, py, BARK_Z + 0.001) for (px, py) in pts])
    # mulch ring round the right-hand tree
    b.cyl("pet_bark", 14.75, 5.2, 0.0, 0.75, BARK_Z, n=16)

    # low fence all round, the gate gap at the front left
    g0, g1 = 1.9, 3.1
    _fence(b, 0.1, W - 0.1, 0.1, "x", gaps=((g0, g1),))
    _fence(b, 0.1, D - 0.1, 0.1, "y")
    _fence(b, 0.1, D - 0.1, W - 0.1, "y")
    _fence(b, 0.1, W - 0.1, D - 0.1, "x")
    _gate(b, g0, g1, 0.1)
    for (x, y) in ((2.5, 0.55), (2.62, 1.15), (2.8, 1.75), (3.02, 2.33)):      # stepping stones
        b.cyl("od_paving", x, y, 0.0, 0.22, TURF + 0.012, n=10, bevel=0.006)
    _bag_station(b, 4.1, 1.0)

    # agility kit
    _weave(b, 5.5, 2.7)
    _jump(b, 10.0, 11.3, 2.9)
    _a_frame(b, 7.3, 5.65)
    _tunnel(b, 9.4, 11.2, 5.7)

    # trees, benches, fountain, lamp posts (they set the 3.7 m height) with festoon lights
    _tree(b, 1.35, 6.6, h=3.05, r=0.85, leaf="leaves", leaf2="leaves_dark")
    _tree(b, 14.75, 5.2, h=3.1, r=0.8, leaf="leaves_dark", leaf2="leaves")
    for (x, z0) in ((3.0, BARK_Z), (13.6, TURF)):
        with b.at(x, 6.95, z0):
            _garden_bench(b, w=1.7)
            for dx in (-0.42, 0.42):
                b.anchor("seat", dx, 0.04, 0.45, tag="bench")
    _dog_fountain(b, 14.6, 1.75)
    _lamp_post(b, 5.45, 7.25)
    _lamp_post(b, 11.9, 7.25)
    _string_lights(b, (5.45, 7.25, 3.05), (11.9, 7.25, 3.05), sag=0.45, spans=1, bulbs_per_span=16)

    # people: owners watching, dogs round the kit
    for (x, y, f) in ((4.0, 2.1, 60), (9.3, 1.9, 120), (12.4, 3.4, -100), (13.7, 2.4, 140), (5.5, 4.2, 100)):
        b.anchor("stand", x, y, TURF, facing=f, tag="owner")
    for (x, y, z, f) in ((4.9, 3.0, TURF, 90), (7.0, 3.45, TURF, -90), (5.5, 5.65, TURF, 90),
                         (11.6, 5.7, TURF, 90), (2.1, 5.3, BARK_Z, 20), (13.75, 1.25, TURF, 60),
                         (10.65, 3.55, TURF, 180), (12.6, 5.3, TURF, -45)):
        b.anchor("stand", x, y, z, facing=f, tag="dog")


# =====================================================================
# Pet shop (4 tiles)
# =====================================================================
def _pet_stock(b, x0, x1, z, front_y, depth, rng, **_kw):
    """Pet food on a shelf (front edge at front_y, facing -Y; the case() stock hook):
    big sacks low down, bags at waist height, stacked tins higher up. Runs of 2-4
    identical facings, each bag with a white label."""
    x = x0 + 0.02
    if z > 1.2:                                           # tins, stacked one or two high
        r, h = 0.045, 0.088
        while True:
            m = FOOD[rng.randrange(len(FOOD))]
            k = rng.randint(1, 2)
            full = False
            for _ in range(rng.randint(3, 5)):
                if x + 2 * r > x1 - 0.02:
                    full = True
                    break
                b.cyl(m, x + r, front_y + 0.03 + r, z, r, k * h, n=8)
                x += 2 * r + 0.008
            if full:
                break
            x += 0.025
        return
    big = z < 0.5
    w, hh = (0.34, 0.38) if big else (0.22, 0.3)
    d = depth * (0.85 if big else 0.7)
    while x + w <= x1 - 0.02:
        m = FOOD[rng.randrange(len(FOOD) - 1)]
        for _ in range(rng.randint(2, 3)):
            if x + w > x1 - 0.02:
                break
            ya = front_y + 0.02
            b.box(m, x, ya, z, x + w, ya + d, z + hh * 0.9, bevel=0.015, axes="z")
            b.box(m, x + 0.012, ya + d * 0.3, z + hh * 0.9, x + w - 0.012, ya + d * 0.7, z + hh, bevel=0)
            b.quad_y("prod_white", x + 0.035, z + hh * 0.25, x + w - 0.035, z + hh * 0.66, ya - 0.002)
            if big:
                _paw(b, m, x + w / 2, z + hh * 0.455, 0.1, y=ya - 0.003)
            x += w + 0.012
        x += 0.02


def _fish(b, mat, x, z, y, s=0.06, flip=False):
    """Little fish silhouette (body + tail) on the XZ plane at depth y, facing -Y."""
    d = -1.0 if flip else 1.0
    body = _ellipse(x, z, s * 0.5, s * 0.28, n=8)
    tail = [(x - d * s * 0.42, z), (x - d * s * 0.8, z - s * 0.24), (x - d * s * 0.8, z + s * 0.24)]
    if flip:
        tail = [tail[0], tail[2], tail[1]]
    _decal(b, mat, [body, tail], y)


def _fish_tanks(b, x0, x1, rows=((0.88, 1.46), (1.56, 2.14)), cols=3):
    """Wall of aquariums on a cabinet: glowing water, gravel, weed and fish behind glass."""
    rng = b.rng
    yf = BACK - 0.45                                     # glass front
    b.box("oak", x0, yf - 0.03, 0.0, x1, BACK, 0.82, bevel=0.01)
    b.box("wood_dark", x0 + 0.02, yf - 0.035, 0.08, x1 - 0.02, yf - 0.03, 0.74, bevel=0)
    for k in range(1, cols):
        x = x0 + k * (x1 - x0) / cols
        b.box("oak", x - 0.004, yf - 0.04, 0.1, x + 0.004, yf - 0.03, 0.72, bevel=0)
    b.box("oak", x0, yf - 0.03, rows[-1][1] + 0.02, x1, BACK, rows[-1][1] + 0.2, bevel=0.01)     # hood
    b.box("EMIT_aquarium", x0 + 0.05, yf - 0.032, rows[-1][1] + 0.06, x1 - 0.05, yf - 0.03, rows[-1][1] + 0.075,
          bevel=0)
    tw = (x1 - x0) / cols
    fish_mats = ("prod_red", "prod_yellow", "prod_blue", "pet_bone")
    for (z0, z1) in rows:
        b.box("metal_black", x0, yf, z0 - 0.06, x1, BACK, z0, bevel=0.004)
        for c in range(cols):
            tx0, tx1 = x0 + c * tw, x0 + (c + 1) * tw
            b.box("metal_black", tx0, yf, z1 - 0.025, tx1, BACK, z1, bevel=0)
            b.box("metal_black", tx0, yf, z0, tx0 + 0.025, BACK, z1, bevel=0)
            b.box("metal_black", tx1 - 0.025, yf, z0, tx1, BACK, z1, bevel=0)
            b.box("EMIT_aquarium", tx0 + 0.025, yf + 0.03, z0, tx1 - 0.025, BACK - 0.01, z1 - 0.025, bevel=0)
            b.box("pet_sand", tx0 + 0.025, yf + 0.02, z0, tx1 - 0.025, BACK - 0.01, z0 + 0.06, bevel=0)
            yd = yf + 0.018
            for k in range(4):                                   # weed
                px = tx0 + 0.12 + k * (tw - 0.24) / 3 + rng.uniform(-0.03, 0.03)
                hgt = rng.uniform(0.18, 0.36)
                lean = rng.uniform(-0.05, 0.05)
                _decal(b, "plant", [[(px - 0.025, z0 + 0.05), (px + 0.025, z0 + 0.05), (px + lean, z0 + 0.05 + hgt)]], yd)
            for k in range(3):                                   # fish
                fx = tx0 + 0.2 + k * (tw - 0.4) / 2 + rng.uniform(-0.05, 0.05)
                fz = z0 + 0.17 + rng.uniform(0.0, 0.25)
                _fish(b, fish_mats[(c + k) % 4], fx, fz, yd - 0.002, s=rng.uniform(0.08, 0.11), flip=bool((c + k) % 2))
        b.box("GLASS_case", x0 + 0.025, yf - 0.006, z0, x1 - 0.025, yf, z1 - 0.025, bevel=0)


def _slatwall(b, y0, y1):
    """Accessory slatwall on the left wall (faces +X): leashes, collars and toys on hooks,
    a low shelf of dog beds and a basket of balls underneath."""
    rng = b.rng
    L = y1 - y0
    with b.at(WALL, y0, 0, rz=90):                        # local -Y = +X (into the room)
        b.box("oak", 0.0, -0.03, 0.55, L, 0.0, 2.2, bevel=0.006)
        for k in range(1, 11):
            z = 0.55 + k * 0.15
            b.quad_y("wood_dark", 0.02, z - 0.007, L - 0.02, z, -0.0305)
        cols = ("pet_red", "prod_blue", "prod_green", "prod_yellow", "pet_paw", "prod_red")

        def hook(x, z):
            b.rod("metal_brushed", (x, -0.03, z), (x, -0.17, z + 0.03), 0.006, n=4)

        n = 8
        for i in range(n):                                       # leashes
            x = 0.25 + i * (L - 0.5) / (n - 1)
            m = cols[i % len(cols)]
            hook(x, 1.98)
            b.cyl(m, x, -0.15, 1.98 - 0.05, 0.05, 0.016, n=10, axis="y", caps=False)
            b.box(m, x - 0.012, -0.155, 1.45, x + 0.012, -0.14, 1.93, bevel=0)
            b.box("metal_brushed", x - 0.018, -0.16, 1.4, x + 0.018, -0.135, 1.45, bevel=0.004)
        for i in range(n):                                       # collars
            x = 0.25 + i * (L - 0.5) / (n - 1)
            hook(x, 1.32)
            b.cyl(cols[(i + 2) % len(cols)], x, -0.16, 1.32 - 0.07, 0.065, 0.022, n=10, axis="y", caps=False)
            b.box("brass", x - 0.012, -0.165, 1.17, x + 0.012, -0.155, 1.2, bevel=0)
        for i in range(7):                                       # toys on backing cards
            x = 0.3 + i * (L - 0.6) / 6
            hook(x, 0.98)
            b.box("plastic_white", x - 0.08, -0.16, 0.7, x + 0.08, -0.15, 0.96, bevel=0)
            if i % 3 == 0:
                b.ico(cols[i % len(cols)], x, -0.19, 0.8, 0.05, subdiv=1)
            elif i % 3 == 1:
                _bone(b, "pet_bone", x, 0.82, 0.13, 0.05, ang=30, y=-0.17, depth=0.012)
            else:
                b.rod(cols[(i + 1) % len(cols)], (x - 0.05, -0.17, 0.75), (x + 0.05, -0.17, 0.9), 0.014, n=5)
                b.ico(cols[(i + 1) % len(cols)], x - 0.05, -0.17, 0.75, 0.025, subdiv=1)
                b.ico(cols[(i + 1) % len(cols)], x + 0.05, -0.17, 0.9, 0.025, subdiv=1)
        # low shelf: dog beds and a basket of tennis balls
        b.box("oak", 0.0, -0.42, 0.33, L, 0.0, 0.37, bevel=0.008)
        for x in (0.05, L / 2 - 0.02, L - 0.09):
            b.box("oak", x, -0.4, 0.0, x + 0.04, -0.02, 0.33, bevel=0.004)
        for (x, m) in ((0.45, "prod_blue"), (1.15, "pet_red"), (2.45, "pet_paw")):
            b.cyl(m, x, -0.2, 0.37, 0.18, 0.05, n=14)
            with b.at(x, -0.2, 0.43):
                _torus(b, (m,), 0.17, 0.045, nu=12, nv=4, band=12)
        b.cyl("oak", 3.2, -0.2, 0.37, 0.14, 0.16, n=12, r2=0.17)
        for k in range(6):
            a = 2 * math.pi * k / 6
            b.ico("prod_yellow", 3.2 + 0.08 * math.cos(a), -0.2 + 0.08 * math.sin(a), 0.55, 0.035, subdiv=1)
        b.ico("prod_yellow", 3.2, -0.2, 0.58, 0.035, subdiv=1)


def _cat_tree(b, x, y):
    """Cat scratching tower: carpeted base and platforms on sisal posts, a cube den,
    a round top bed and a dangling toy."""
    C, S = "fabric_cream", "pet_sisal"
    b.box(C, x - 0.36, y - 0.3, 0.0, x + 0.36, y + 0.3, 0.06, bevel=0.02)
    b.box(C, x + 0.0, y - 0.27, 0.06, x + 0.34, y + 0.27, 0.42, bevel=0.03)
    b.cyl("screen_bezel", x + 0.17, y - 0.274, 0.22, 0.09, 0.006, n=12, axis="y")
    b.cyl(S, x - 0.2, y - 0.1, 0.06, 0.055, 0.6, n=10)
    b.cyl(S, x + 0.17, y + 0.05, 0.42, 0.055, 0.6, n=10)
    b.cyl(S, x - 0.12, y + 0.12, 0.69, 0.05, 0.62, n=10)
    b.box(C, x - 0.38, y - 0.28, 0.66, x + 0.02, y + 0.26, 0.69, bevel=0.015)
    b.box(C, x - 0.06, y - 0.22, 1.02, x + 0.38, y + 0.26, 1.05, bevel=0.015)
    b.cyl(C, x - 0.12, y + 0.06, 1.31, 0.26, 0.05, n=16, bevel=0.01)
    with b.at(x - 0.12, y + 0.06, 1.38):
        _torus(b, (C,), 0.22, 0.045, nu=14, nv=4, band=14)
    b.rod("metal_black", (x + 0.3, y - 0.15, 1.02), (x + 0.3, y - 0.15, 0.8), 0.003, n=3, caps=False)
    b.ico("prod_red", x + 0.3, y - 0.15, 0.77, 0.035, subdiv=1)


def _bird_cage(b, x, y):
    """Domed wire bird cage on a pedestal stand, a yellow bird on a perch."""
    M = "metal_brushed"
    b.cyl("metal_black", x, y, 0.0, 0.24, 0.03, n=14, bevel=0.008)
    b.cyl(M, x, y, 0.03, 0.022, 0.97, n=8)
    b.cyl(M, x, y, 1.0, 0.24, 0.05, n=16, bevel=0.01)
    b.cyl("pet_sand", x, y, 1.05, 0.22, 0.008, n=14)
    Rc, z0, z1 = 0.22, 1.05, 1.48
    n = 14
    for i in range(n):
        a = 2 * math.pi * i / n
        px, py = x + Rc * math.cos(a), y + Rc * math.sin(a)
        mid = (x + Rc * 0.72 * math.cos(a), y + Rc * 0.72 * math.sin(a), z1 + 0.13)
        b.rod(M, (px, py, z0), (px, py, z1), 0.004, n=4, caps=False)
        b.rod(M, (px, py, z1), mid, 0.004, n=4, caps=False)
        b.rod(M, mid, (x, y, z1 + 0.19), 0.004, n=4, caps=False)
    for z in (z0 + 0.01, 1.27, z1):
        with b.at(x, y, z):
            _torus(b, (M,), Rc, 0.006, nu=16, nv=3, band=16)
    with b.at(x, y, z1 + 0.23, rx=90):
        _torus(b, (M,), 0.035, 0.006, nu=10, nv=3, band=10)
    b.rod("oak", (x - 0.19, y, 1.24), (x + 0.19, y, 1.24), 0.008, n=5)
    b.ico("prod_yellow", x, y, 1.3, 0.05, subdiv=2, scale=(1.2, 0.75, 0.85))
    b.ico("prod_yellow", x + 0.05, y, 1.345, 0.028, subdiv=1)
    b.cyl("pet_bone", x + 0.075, y, 1.345, 0.01, 0.025, n=4, r2=0.0, axis="x")
    b.prism("prod_yellow", [(x - 0.05, 1.29), (x - 0.11, 1.25), (x - 0.1, 1.29)], y - 0.012, y + 0.012, axis="y",
            bevel=0)
    b.ico("pet_eye", x + 0.062, y - 0.02, 1.352, 0.006, subdiv=1)


def pet_shop(b):
    """Pet shop (4 tiles): fish tanks, pet food, accessories, a bird cage, a cat tree."""
    W = 8.0
    rng = b.rng
    shell(b, W, floor="wood_floor", wall="paint_white", back="pet_shop_teal", skirting="oak")
    b.alias.update({"pet_red": "prod_red", "pet_paw": "pet_shop_teal", "brass": "pet_bone", "wood_dark": "metal_black",
                    "pet_eye": "metal_black", "pet_sand": "pet_sisal"})
    # glowing fish-tank wall at the back left, pet-food shelving at the back right
    _fish_tanks(b, 0.3, 3.9)
    with b.at(4.1, BACK, 0):
        case(b, 3.6, 0.45, 2.05, (0.12, 0.56, 1.0, 1.4, 1.72), rng, bays=3, frame="metal_frame",
             shelf="plastic_white", stock=_pet_stock)
    # paw badge over the shelving, bones either side
    b.cyl("plastic_white", 5.9, BACK - 0.04, 2.78, 0.36, 0.04, n=24, axis="y", bevel=0.01)
    _paw(b, "prod_red", 5.9, 2.78, 0.46, y=BACK - 0.041)
    for x, a in ((4.95, 20), (6.85, -20)):
        _bone(b, "prod_yellow", x, 2.78, 0.42, 0.15, ang=a, y=BACK - 0.003)
    # accessories slatwall on the left wall
    _slatwall(b, 2.0, 5.6)
    # cat scratching tower and the bird cage in the middle
    _cat_tree(b, 2.35, 3.7)
    _bird_cage(b, 4.9, 4.5)
    # toy table near the front
    with b.at(3.55, 2.35, 0):
        round_table(b, r=0.45, h=0.74, top="oak", frame="metal_black")
    b.cyl("pet_sisal", 3.55, 2.35, 0.74, 0.2, 0.14, n=14, r2=0.23)
    for k in range(5):
        a = 2 * math.pi * k / 5
        b.ico(("prod_yellow", "prod_red", "prod_blue")[k % 3], 3.55 + 0.1 * math.cos(a), 2.35 + 0.1 * math.sin(a),
              0.9, 0.05, subdiv=1)
    for k, (dx, dy, a) in enumerate(((-0.3, -0.18, 15), (0.3, -0.12, -25), (0.22, 0.28, 60))):
        with b.at(3.55 + dx, 2.35 + dy, 0.74, rz=a):
            b.rod(("prod_blue", "pet_red", "prod_green")[k], (-0.1, 0, 0.025), (0.1, 0, 0.025), 0.02, n=6)
            b.ico(("prod_blue", "pet_red", "prod_green")[k], -0.11, 0, 0.03, 0.03, subdiv=1)
            b.ico(("prod_blue", "pet_red", "prod_green")[k], 0.11, 0, 0.03, 0.03, subdiv=1)

    # counter with a till at the front right; the shop assistant stands by the wall
    b.box("oak", 6.2, 1.5, 0.0, 6.8, 3.3, 0.98, bevel=0.01)
    b.box("pet_shop_teal", 6.17, 1.54, 0.1, 6.2, 3.26, 0.9, bevel=0.006)
    b.box("plastic_white", 6.14, 1.46, 0.98, 6.84, 3.34, 1.02, bevel=0.008)
    with b.at(6.168, 2.4, 0, rz=-90):
        _paw(b, "paint_white", 0.0, 0.5, 0.42, y=-0.001)
    till(b, 6.58, 2.65, 1.02, rz=90)
    for i in range(3):                                          # treat jars
        y = 1.68 + i * 0.2
        b.cyl("GLASS_case", 6.4, y, 1.02, 0.07, 0.2, n=10)
        b.cyl(FOOD[i], 6.4, y, 1.02, 0.06, 0.12, n=8)
        b.cyl("prod_red", 6.4, y, 1.22, 0.075, 0.03, n=10, bevel=0.008)
    for k in range(3):                                          # chew sticks
        b.box("pet_bone", 6.33, 2.95 + k * 0.09, 1.02, 6.53, 3.0 + k * 0.09, 1.045, bevel=0.01)
    with b.at(W - WALL, 2.4, 0, rz=-90):                     # treats shelf over the assistant
        b.box("oak", -0.8, -0.25, 1.88, 0.8, 0.0, 1.92, bevel=0.006)
        x = -0.75
        while x < 0.65:
            w = rng.uniform(0.1, 0.18)
            b.box(FOOD[rng.randrange(5)], x, -0.2, 1.92, x + w, -0.05, 1.92 + rng.uniform(0.14, 0.24), bevel=0.008)
            x += w + 0.03
    with b.at(7.45, 0.85, 0):
        plant(b, h=1.25, pot_r=0.2, pot="pot_dark", style="blades")

    panel_grid(b, [2.0, 6.0], [2.0, 4.6])
    linear_light(b, 4.3, 7.5, 6.9)

    # people
    b.anchor("staff", 7.3, 2.4, 0, facing=-90, tag="counter")
    b.anchor("stand", 5.7, 2.55, 0, facing=90, tag="queue")
    b.anchor("stand", 5.7, 1.85, 0, facing=90, tag="queue")
    b.anchor("browse", 2.1, 6.8, 0, facing=180, tag="shelf")
    b.anchor("browse", 5.0, 6.85, 0, facing=180, tag="shelf")
    b.anchor("browse", 6.85, 6.85, 0, facing=180, tag="shelf")
    b.anchor("browse", 0.88, 2.9, 0, facing=-90, tag="shelf")
    b.anchor("browse", 0.88, 4.7, 0, facing=-90, tag="shelf")


# =====================================================================
# Vet clinic (4 tiles)
# =====================================================================
def _exam_table(b, cx, cy, L=1.25, w=0.62, top=0.9):
    """Stainless exam table on a pedestal, with a lipped top and a teal rubber mat."""
    b.box("metal_brushed", cx - 0.3, cy - 0.22, 0.0, cx + 0.3, cy + 0.22, 0.05, bevel=0.012)
    b.box("metal_brushed", cx - 0.09, cy - 0.09, 0.05, cx + 0.09, cy + 0.09, top - 0.12, bevel=0.01)
    b.box("plastic_white", cx - 0.22, cy - 0.17, top - 0.14, cx + 0.22, cy + 0.17, top - 0.06, bevel=0.012)
    b.box("metal_brushed", cx - L / 2, cy - w / 2, top - 0.06, cx + L / 2, cy + w / 2, top - 0.02, bevel=0.012)
    for (x0, y0, x1, y1) in ((cx - L / 2, cy - w / 2, cx + L / 2, cy - w / 2 + 0.02),
                             (cx - L / 2, cy + w / 2 - 0.02, cx + L / 2, cy + w / 2),
                             (cx - L / 2, cy - w / 2, cx - L / 2 + 0.02, cy + w / 2),
                             (cx + L / 2 - 0.02, cy - w / 2, cx + L / 2, cy + w / 2)):
        b.box("metal_brushed", x0, y0, top - 0.02, x1, y1, top, bevel=0.004)
    b.box("vet_teal", cx - L / 2 + 0.05, cy - w / 2 + 0.05, top - 0.02, cx + L / 2 - 0.05, cy + w / 2 - 0.05, top - 0.012,
          bevel=0)
    b.box("metal_dark", cx - 0.05, cy - w / 2 - 0.02, 0.06, cx + 0.05, cy - w / 2 + 0.02, 0.09, bevel=0.005)  # pedal


def _xray_box(b, x0, x1, z0, z1, y=BACK):
    """Wall X-ray light box with two films: a dog's skeleton side-on, a paw."""
    b.box("plastic_white", x0, y - 0.06, z0, x1, y, z1, bevel=0.01)
    b.box("EMIT_xray", x0 + 0.04, y - 0.065, z0 + 0.04, x1 - 0.04, y - 0.06, z1 - 0.04, bevel=0)
    fy, by = y - 0.068, y - 0.0695
    fw = (x1 - x0 - 0.2) / 2
    fz0, fz1 = z0 + 0.08, z1 - 0.08
    for i in range(2):
        fx0 = x0 + 0.07 + i * (fw + 0.06)
        b.box("vet_film", fx0, fy, fz0, fx0 + fw, y - 0.065, fz1, bevel=0)
        b.box("metal_dark", fx0 + fw / 2 - 0.04, y - 0.07, fz1 - 0.02, fx0 + fw / 2 + 0.04, y - 0.064, fz1 + 0.03,
              bevel=0)
        cx, cz = fx0 + fw / 2, (fz0 + fz1) / 2
        if i == 0:     # side-on skeleton, head to the right
            s = fw / 0.7
            _strip(b, "EMIT_xray", (cx - 0.25 * s, cz + 0.05 * s), (cx + 0.18 * s, cz + 0.07 * s), 0.02 * s, by)
            for k in range(6):
                rx = cx - 0.08 * s + k * 0.045 * s
                _strip(b, "EMIT_xray", (rx, cz + 0.055 * s), (rx - 0.02 * s, cz - 0.07 * s), 0.012 * s, by)
            _decal(b, "EMIT_xray", [_ellipse(cx + 0.24 * s, cz + 0.1 * s, 0.07 * s, 0.045 * s, n=10, tilt=-15)], by)
            for lx in (cx - 0.2 * s, cx + 0.12 * s):
                _strip(b, "EMIT_xray", (lx, cz + 0.04 * s), (lx + 0.02 * s, cz - 0.2 * s), 0.016 * s, by)
            _strip(b, "EMIT_xray", (cx - 0.25 * s, cz + 0.05 * s), (cx - 0.33 * s, cz + 0.14 * s), 0.01 * s, by)
        else:          # a front paw: four toe bones fanning out
            s = fw / 0.7
            _strip(b, "EMIT_xray", (cx, cz - 0.22 * s), (cx, cz - 0.05 * s), 0.035 * s, by)
            for k in range(4):
                a = math.radians(-24 + k * 16)
                p0 = (cx + 0.04 * s * math.sin(a), cz - 0.03 * s)
                p1 = (cx + 0.2 * s * math.sin(a), cz + 0.18 * s * math.cos(a))
                _strip(b, "EMIT_xray", p0, p1, 0.022 * s, by)


def vet(b):
    """Vet clinic (4 tiles): reception and waiting at the front, exam room behind a
    half-height partition."""
    W = 8.0
    shell(b, W, floor="clinic_floor", wall="paint_white", back="vet_mint", skirting="vet_teal")
    b.alias.update({"ceramic": "plastic_white", "metal_dark": "metal_black", "prod_blue": "vet_teal"})
    # half partition: a low wall with an oak cap and clear glass above it, an opening
    py, pw = 4.3, 0.78
    for (x0, x1) in ((WALL, 4.55), (5.65, W - WALL)):
        b.box("paint_white", x0, py - 0.06, 0.0, x1, py + 0.06, pw, bevel=0.01, axes="z")
        b.box("oak", x0, py - 0.08, pw, x1, py + 0.08, pw + 0.04, bevel=0.008)
        b.box("vet_teal", x0, py - 0.063, 0.0, x1, py + 0.063, 0.1, bevel=0)
        n = max(1, round((x1 - x0) / 1.1))
        posts = [x0 + 0.02 + i * (x1 - x0 - 0.04) / n for i in range(n + 1)]
        for x in posts:
            b.box("metal_brushed", x - 0.02, py - 0.02, pw + 0.04, x + 0.02, py + 0.02, 1.95, bevel=0.004)
        b.box("metal_brushed", x0, py - 0.025, 1.92, x1, py + 0.025, 1.97, bevel=0.004)
        for xa, xb in zip(posts[:-1], posts[1:]):
            b.box("GLASS_partition", xa + 0.02, py - 0.005, pw + 0.04, xb - 0.02, py + 0.005, 1.92, bevel=0)
    with b.at(6.8, py - 0.062, 0):
        _paw(b, "vet_teal", 0.0, 0.44, 0.3, y=-0.001)

    # reception desk at the front right; the receptionist stands behind it
    b.box("plastic_white", 5.15, 2.2, 0.0, 7.55, 2.75, 1.05, bevel=0.012)
    b.box("vet_teal", 5.17, 2.17, 0.12, 7.53, 2.2, 0.95, bevel=0.006)
    b.box("oak", 5.1, 2.12, 1.05, 7.6, 2.8, 1.09, bevel=0.008)
    with b.at(6.35, 2.17, 0):
        _paw(b, "paint_white", 0.0, 0.56, 0.4, y=-0.001)
    b.box("oak", 5.2, 2.75, 0.72, 7.5, 2.95, 0.75, bevel=0.006)
    with b.at(6.0, 2.62, 1.09, rz=180):
        monitor(b, 0.42, 0.28, z=0.17)
    with b.at(6.0, 2.88, 0.75, rz=180):
        keyboard(b)
    b.cyl("GLASS_case", 7.05, 2.45, 1.09, 0.07, 0.18, n=10)
    b.cyl("pet_bone", 7.05, 2.45, 1.09, 0.06, 0.1, n=8)
    b.cyl("vet_teal", 7.05, 2.45, 1.27, 0.075, 0.03, n=10, bevel=0.008)
    b.box("vet_teal", 5.4, 2.4, 1.09, 5.65, 2.6, 1.12, bevel=0.006)                   # leaflets

    # waiting bench with its back to the partition, a water bowl and a plant
    with b.at(1.45, py - 0.06 - 0.32 - 0.005, 0):
        _backed_bench(b, 1.9, "vet_teal", wood="oak")
        for dx in (-0.6, 0.0, 0.6):
            b.anchor("seat", dx, 0.07, 0.46, facing=0, tag="waiting")
    b.cyl("metal_brushed", 2.85, 3.55, 0.0, 0.11, 0.07, n=12, r2=0.14)
    b.cyl("od_aqua", 2.85, 3.55, 0.06, 0.12, 0.004, n=12)
    with b.at(0.5, 1.0, 0):
        plant(b, h=1.3, pot_r=0.2, pot="pot_dark", style="ficus")
    with b.at(WALL, 2.0, 0, rz=90):
        wall_art(b, 0.7, 0.9, z=1.35, frame="oak", art="vet_teal", art2="pet_bone")

    # exam area: table, the vet's side, cabinets with a sink, X-ray box, scale, trolley
    tx, ty = 3.0, 5.85
    _exam_table(b, tx, ty)
    with b.at(tx, ty, 0):
        pendant(b, drop=1.05, ceiling=CEIL, shade="plastic_white", bulb="EMIT_ceiling", style="cone", r=0.22)
    with b.at(5.8, BACK - 0.3, 0):
        cabinet(b, 3.6, 0.6, 0.9, body="plastic_white", top="oak", doors=6, handle="vet_teal")
    b.box("ceramic", 4.55, BACK - 0.52, 0.9, 5.15, BACK - 0.12, 0.905, bevel=0)
    b.box("metal_brushed", 4.6, BACK - 0.48, 0.86, 5.1, BACK - 0.16, 0.9, bevel=0.004)
    b.rod("metal_brushed", (4.85, BACK - 0.08, 0.9), (4.85, BACK - 0.08, 1.15), 0.012, n=6)
    b.rod("metal_brushed", (4.85, BACK - 0.08, 1.15), (4.85, BACK - 0.26, 1.12), 0.012, n=6)
    for i in range(3):
        b.cyl(("prod_white", "vet_teal", "prod_blue")[i], 6.4 + i * 0.12, BACK - 0.3, 0.9, 0.035, 0.16 + 0.03 * i, n=8)
    for k in range(4):                                        # wall cabinets
        x0 = 4.1 + k * 0.88
        b.box("plastic_white", x0, BACK - 0.35, 1.55, x0 + 0.86, BACK, 2.3, bevel=0.008)
        b.box("vet_teal", x0 + (0.76 if k % 2 == 0 else 0.07), BACK - 0.37, 1.62, x0 + (0.79 if k % 2 == 0 else 0.1),
              BACK - 0.35, 1.85, bevel=0.003)
    _xray_box(b, 0.45, 2.25, 1.35, 2.15)
    # vet sign over the table: a teal cross with a white paw
    sx, sz = tx, 2.85
    b.box("vet_teal", sx - 0.17, BACK - 0.025, sz - 0.45, sx + 0.17, BACK, sz + 0.45, bevel=0.01)
    b.box("vet_teal", sx - 0.45, BACK - 0.025, sz - 0.17, sx + 0.45, BACK, sz + 0.17, bevel=0.01)
    _paw(b, "paint_white", sx, sz, 0.32, y=BACK - 0.026)
    # floor scale by the left wall
    b.box("metal_brushed", 0.4, 5.15, 0.0, 1.35, 5.75, 0.06, bevel=0.012)
    b.box("screen_bezel", 0.45, 5.2, 0.06, 1.3, 5.7, 0.066, bevel=0)
    b.box("metal_brushed", WALL, 5.35, 0.0, 0.3, 5.55, 0.06, bevel=0.006)
    b.box("metal_brushed", WALL + 0.02, 5.38, 0.06, 0.2, 5.52, 1.0, bevel=0.006)
    b.box("screen_bezel", WALL + 0.02, 5.32, 1.0, 0.24, 5.58, 1.18, bevel=0.01)
    b.box("EMIT_screen", 0.241, 5.36, 1.04, 0.246, 5.54, 1.14, bevel=0)
    # instrument trolley beside the table
    for sx_ in (-1, 1):
        for sy_ in (-1, 1):
            b.rod("metal_brushed", (4.3 + sx_ * 0.18, 5.85 + sy_ * 0.15, 0.05), (4.3 + sx_ * 0.18, 5.85 + sy_ * 0.15, 0.88),
                  0.01, n=5)
            b.cyl("screen_bezel", 4.3 + sx_ * 0.18, 5.85 + sy_ * 0.15, 0.0, 0.025, 0.05, n=6)
    for z in (0.3, 0.88):
        b.box("metal_brushed", 4.1, 5.68, z, 4.5, 6.02, z + 0.02, bevel=0.004)
    for i in range(3):
        b.cyl(("prod_white", "prod_blue", "vet_teal")[i], 4.2 + i * 0.1, 5.8, 0.9, 0.025, 0.1, n=6)
    b.box("prod_white", 4.2, 5.9, 0.32, 4.45, 6.0, 0.4, bevel=0.01)

    panel_grid(b, [2.0, 6.0], [1.8], w=1.2, d=0.6)
    panel_grid(b, [1.5, 6.0], [5.9], w=1.2, d=0.6)

    # people: the owner beside the table, the vet across it, the receptionist
    b.anchor("stand", tx, ty - 0.8, 0, facing=180, tag="PATIENT")
    b.anchor("staff", tx, ty + 0.85, 0, facing=0, tag="vet")
    b.anchor("staff", 6.35, 3.25, 0, facing=0, tag="desk")


# =====================================================================
# Pet groomer (3 tiles)
# =====================================================================
def _groom_table(b, cx, cy, arm=-1, L=0.95, w=0.56, top=0.82):
    """Grooming table with a teal non-slip top and a grooming arm (post at the back
    corner on the `arm` side, the arm reaching over the table, a loop hanging from it)."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box("metal_brushed", cx + sx * (L / 2 - 0.06) - 0.018, cy + sy * (w / 2 - 0.06) - 0.018, 0.0,
                  cx + sx * (L / 2 - 0.06) + 0.018, cy + sy * (w / 2 - 0.06) + 0.018, top - 0.04, bevel=0.004)
    b.box("metal_brushed", cx - L / 2 + 0.06, cy - 0.015, 0.2, cx + L / 2 - 0.06, cy + 0.015, 0.23, bevel=0.004)
    b.box("metal_brushed", cx - L / 2, cy - w / 2, top - 0.04, cx + L / 2, cy + w / 2, top, bevel=0.01)
    b.box("pet_paw", cx - L / 2 + 0.02, cy - w / 2 + 0.02, top, cx + L / 2 - 0.02, cy + w / 2 - 0.02, top + 0.008,
          bevel=0.004)
    px, py = cx + arm * (L / 2 - 0.04), cy + w / 2 - 0.04
    b.box("metal_brushed", px - 0.035, py - 0.03, top - 0.06, px + 0.035, py + 0.03, top + 0.04, bevel=0.005)
    b.cyl("metal_brushed", px, py, top + 0.04, 0.022, 0.88, n=8)
    ax = cx - arm * 0.05
    b.rod("metal_brushed", (px, py, top + 0.9), (ax, py, top + 0.9), 0.018, n=8)
    b.box("metal_brushed", px - 0.035, py - 0.035, top + 0.86, px + 0.035, py + 0.035, top + 0.94, bevel=0.008)
    b.box("pet_red", ax - 0.03, py - 0.03, top + 0.87, ax + 0.03, py + 0.03, top + 0.93, bevel=0.008)
    b.rod("pet_red", (ax, py, top + 0.87), (ax, py - 0.02, top + 0.6), 0.008, n=4)
    with b.at(ax, py - 0.02, top + 0.55, rx=90):
        _torus(b, ("pet_red",), 0.055, 0.009, nu=10, nv=3, band=10)


def _stand_dryer(b, x, y, nozzle):
    """Stand dryer: five-star base on casters, pole, a blue motor head and a hose to
    a nozzle at `nozzle` (x, y, z)."""
    for i in range(5):
        with b.at(x, y, 0, rz=90 + 72 * i):
            b.box("metal_brushed", 0.0, -0.016, 0.05, 0.27, 0.016, 0.08, bevel=0.006, axes="x")
            b.cyl("screen_bezel", 0.25, 0.0, 0.0, 0.025, 0.05, n=6)
    b.cyl("metal_brushed", x, y, 0.05, 0.03, 0.12, n=8)
    b.cyl("metal_brushed", x, y, 0.17, 0.018, 1.1, n=8)
    hz = 1.27
    b.box("prod_blue", x - 0.13, y - 0.11, hz, x + 0.13, y + 0.11, hz + 0.24, bevel=0.04, seg=2)
    for k in range(3):
        b.box("screen_bezel", x - 0.08, y - 0.114, hz + 0.06 + k * 0.05, x + 0.08, y - 0.11, hz + 0.08 + k * 0.05,
              bevel=0)
    p0 = (x - 0.1, y - 0.02, hz + 0.18)
    mid = ((x + nozzle[0]) / 2, (y + nozzle[1]) / 2, max(hz, nozzle[2]) + 0.2)
    b.rod("screen_bezel", p0, mid, 0.03, n=8)
    b.rod("screen_bezel", mid, nozzle, 0.03, n=8)
    d = (nozzle[0] - mid[0], nozzle[1] - mid[1], nozzle[2] - mid[2])
    L = math.sqrt(sum(c * c for c in d)) or 1.0
    tip = tuple(nozzle[i] + d[i] / L * 0.14 for i in range(3))
    b.rod("prod_blue", nozzle, tip, 0.035, n=8, r2=0.02)


def _wire_crate(b, x0, y0, z0, x1, y1, z1, cushion=None):
    """Wire dog crate: black wire frame and bars (door on the +X side), a tray, a cushion."""
    M = "metal_black"
    for (xa, ya, xb, yb) in ((x0, y0, x1, y0), (x0, y1, x1, y1), (x0, y0, x0, y1), (x1, y0, x1, y1)):
        for z in (z0 + 0.03, z1):
            b.rod(M, (xa, ya, z), (xb, yb, z), 0.008, n=4, caps=False)
    for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        b.rod(M, (x, y, z0 + 0.03), (x, y, z1), 0.008, n=4, caps=False)
    n = int((y1 - y0) / 0.09)
    for k in range(1, n):                                     # door side (+X)
        y = y0 + k * (y1 - y0) / n
        b.rod(M, (x1, y, z0 + 0.03), (x1, y, z1), 0.005, n=4, caps=False)
    n = int((x1 - x0) / 0.09)
    for k in range(1, n):                                     # front end (-Y) and top
        x = x0 + k * (x1 - x0) / n
        b.rod(M, (x, y0, z0 + 0.03), (x, y0, z1), 0.005, n=4, caps=False)
        b.rod(M, (x, y0, z1), (x, y1, z1), 0.005, n=4, caps=False)
    b.box("plastic_white", x0 + 0.01, y0 + 0.01, z0, x1 - 0.01, y1 - 0.01, z0 + 0.04, bevel=0.006)
    b.box("metal_brushed", x1 - 0.01, (y0 + y1) / 2 - 0.03, (z0 + z1) / 2 - 0.04, x1 + 0.015, (y0 + y1) / 2 + 0.03,
          (z0 + z1) / 2 + 0.04, bevel=0.004)
    if cushion:
        b.box(cushion, x0 + 0.05, y0 + 0.05, z0 + 0.04, x1 - 0.05, y1 - 0.05, z0 + 0.1, bevel=0.025)


def pet_groomer(b):
    """Pet groomer (3 tiles): two grooming tables, a raised bath, waiting bench."""
    W = 6.0
    rng = b.rng
    shell(b, W, floor="pet_tile", wall="paint_white", back="groom_pink", skirting="plastic_white")
    b.box("pet_tile_wall", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 1.2, bevel=0)
    b.box("pet_paw", WALL, BACK - 0.02, 1.2, W - WALL, BACK, 1.24, bevel=0.004, axes="x")

    # raised bath at the back right, hand shower on the wall, shampoo shelves over it
    _wash_tub(b, 3.95, W - WALL - 0.03, 6.98, BACK - 0.02)
    _hand_shower(b, 4.2, BACK, 1.25)
    for z in (1.5, 1.88):
        b.box("plastic_white", 4.65, BACK - 0.22, z - 0.025, W - WALL - 0.05, BACK, z, bevel=0.005, axes="x")
        x = 4.72
        while x < W - WALL - 0.15:
            r = rng.uniform(0.028, 0.04)
            h = rng.uniform(0.14, 0.22)
            m = ("prod_pink", "prod_blue", "prod_white", "prod_yellow", "pet_paw")[rng.randrange(5)]
            b.cyl(m, x + r, BACK - 0.11, z, r, h, n=8)
            if rng.random() < 0.5:
                b.cyl("prod_white", x + r, BACK - 0.11, z + h, 0.01, 0.04, n=5)
            x += 2 * r + 0.02
    # supplies cabinet along the back left, towels shelf above, paw + bone on the wall
    with b.at(1.75, BACK - 0.25, 0):
        cabinet(b, 2.9, 0.5, 0.86, body="plastic_white", top="oak", doors=4, handle="metal_brushed")
    for i, m in enumerate(("prod_blue", "prod_white", "prod_pink", "prod_yellow")):
        b.cyl(m, 0.6 + i * 0.16, BACK - 0.42, 0.92, 0.065, 0.34, n=10, axis="y", bevel=0.01)
    b.box("prod_pink", 1.5, BACK - 0.35, 0.86, 1.62, BACK - 0.25, 1.0, bevel=0.01)          # clippers on charge
    b.box("screen_bezel", 1.7, BACK - 0.38, 0.86, 2.0, BACK - 0.2, 0.9, bevel=0.008)
    for k in range(3):
        b.box("metal_brushed", 2.2 + k * 0.12, BACK - 0.36, 0.86, 2.26 + k * 0.12, BACK - 0.2, 0.88, bevel=0)
    b.box("oak", 0.4, BACK - 0.3, 1.48, 2.8, BACK, 1.52, bevel=0.006)
    for i in range(8):
        b.cyl(("prod_white", "pet_paw", "groom_pink")[i % 3], 0.55 + i * 0.29, BACK - 0.3, 1.52, 0.06, 0.28,
              n=10, axis="y", bevel=0.01)
    _paw(b, "pet_paw", 1.15, 2.6, 0.62, ang=-12, y=BACK - 0.002)
    _bone(b, "pet_bone", 2.35, 2.45, 0.56, 0.2, ang=24, y=BACK - 0.002)

    # two grooming tables; the groomers stand behind them, the owners beside
    tables = ((1.3, 5.15, -1), (3.1, 5.15, 1))
    for (cx, cy, arm) in tables:
        _groom_table(b, cx, cy, arm=arm)
    _stand_dryer(b, 4.4, 5.35, nozzle=(3.75, 5.2, 1.18))
    _wire_crate(b, WALL + 0.03, 5.9, 0.0, 0.78, 6.95, 0.62, cushion="groom_pink")
    _wire_crate(b, WALL + 0.03, 5.95, 0.62, 0.74, 6.9, 1.18, cushion="pet_paw")

    # waiting bench along the left wall (sitters face +X)
    with b.at(0.45, 2.55, 0, rz=90):
        _backed_bench(b, 1.3, "pet_paw", wood="oak")
        for dx in (-0.32, 0.32):
            b.anchor("seat", dx, 0.07, 0.46, facing=0, tag="waiting")
    # a dog bed and a water bowl by the waiting bench
    b.cyl("groom_pink", 1.2, 1.25, 0.0, 0.3, 0.06, n=16)
    with b.at(1.2, 1.25, 0.1):
        _torus(b, ("pet_paw",), 0.27, 0.05, nu=14, nv=4, band=14)
    b.cyl("metal_brushed", 1.75, 1.0, 0.0, 0.1, 0.07, n=12, r2=0.13)
    # little display of bows and collars at the front right
    b.box("oak", 4.95, 1.35, 0.0, W - WALL - 0.02, 1.95, 0.85, bevel=0.012)
    b.box("groom_pink", 4.93, 1.33, 0.1, W - WALL - 0.04, 1.35, 0.75, bevel=0.004)
    for k, (z, y0) in enumerate(((0.85, 1.35), (0.95, 1.55), (1.05, 1.75))):
        b.box("plastic_white", 5.0, y0, z, W - WALL - 0.07, 1.95, z + 0.1, bevel=0.006)
        for i in range(4):
            x = 5.12 + i * 0.2
            yy = y0 + 0.1
            if (i + k) % 2:
                with b.at(x, yy, z + 0.1):                     # bow
                    m = ("prod_pink", "pet_red", "prod_blue", "prod_yellow")[(i + k) % 4]
                    b.prism(m, [(-0.06, 0.0), (0.0, 0.03), (-0.06, 0.06)], -0.008, 0.008, axis="y", bevel=0)
                    b.prism(m, [(0.06, 0.0), (0.06, 0.06), (0.0, 0.03)], -0.008, 0.008, axis="y", bevel=0)
                    b.box(m, -0.015, -0.012, 0.015, 0.015, 0.012, 0.045, bevel=0)
            else:
                b.cyl(("pet_red", "prod_blue", "pet_paw", "prod_pink")[(i + k) % 4], x, yy, z + 0.1, 0.05, 0.02,
                      n=10, caps=False)
                b.box("brass", x - 0.01, yy - 0.06, z + 0.1, x + 0.01, yy - 0.045, z + 0.12, bevel=0)
    for i, m in enumerate(("pet_red", "prod_blue", "prod_pink", "pet_paw")):     # leashes on the wall
        y = 1.45 + i * 0.14
        b.rod("metal_brushed", (W - WALL, y, 1.9), (W - WALL - 0.08, y, 1.92), 0.006, n=4)
        b.box(m, W - WALL - 0.075, y - 0.012, 1.35, W - WALL - 0.06, y + 0.012, 1.88, bevel=0)

    linear_light(b, 0.6, W - 0.6, 2.3)
    linear_light(b, 0.6, W - 0.6, 5.0)

    # people
    for (cx, cy, arm) in tables:
        b.anchor("stand", cx - 0.85, cy, 0, facing=90, tag="CLIENT")
        b.anchor("staff", cx, cy + 0.8, 0, facing=0, tag="groomer")


# =====================================================================
# props: dog, cat, A-frame sign
# =====================================================================
def dog(b):
    """Friendly little dog, ~0.77 m nose to tail, head top ~0.5 m, facing +X.
    Coat TINT_coat (the game tints it); eyes / nose pet_eye, red collar, brass tag."""
    b.smooth_mats |= {"TINT_coat", "pet_eye", "pet_pink"}
    C = "TINT_coat"
    with b.at(-0.015, 0, 0):
        for x in (0.15, -0.16):                                  # legs
            for y in (-0.065, 0.065):
                b.cyl(C, x, y, 0.0, 0.037, 0.31, n=8, r2=0.03)
        b.sphere(C, 0.0, 0.0, 0.33, 1.0, u=8, v=6, scale=(0.23, 0.11, 0.115))       # body
        b.rod(C, (0.13, 0.0, 0.34), (0.25, 0.0, 0.43), 0.065, n=8, r2=0.052, caps=False)   # neck
        b.sphere(C, 0.27, 0.0, 0.44, 0.072, u=8, v=6, scale=(1.05, 0.95, 0.9))        # head
        b.sphere(C, 0.335, 0.0, 0.415, 1.0, u=8, v=5, scale=(0.065, 0.042, 0.036))   # muzzle
        b.ico("pet_eye", 0.398, 0.0, 0.425, 0.018, subdiv=1)                         # nose
        for y in (-0.036, 0.036):
            b.ico("pet_eye", 0.318, y, 0.458, 0.011, subdiv=1)                       # eyes
        for sy in (-1, 1):                                                           # floppy ears
            with b.at(0.255, sy * 0.066, 0.43, rx=sy * 14):
                b.sphere(C, 0.0, 0.0, 0.0, 1.0, u=6, v=4, scale=(0.036, 0.013, 0.06))
        b.rod(C, (-0.2, 0.0, 0.37), (-0.29, 0.0, 0.43), 0.02, n=8, r2=0.016, caps=False)   # tail, wagging up
        b.rod(C, (-0.29, 0.0, 0.43), (-0.355, 0.0, 0.51), 0.016, n=8, r2=0.01)
        b.rod("pet_red", (0.175, 0.0, 0.375), (0.19, 0.0, 0.39), 0.07, n=10, caps=False)  # collar
        b.ico("brass", 0.215, 0.0, 0.335, 0.016, subdiv=1, scale=(0.5, 1, 1))
        b.ico("pet_pink", 0.37, 0.0, 0.39, 0.022, subdiv=1, scale=(0.9, 0.7, 0.3))  # tongue


def cat(b):
    """Cat standing with its tail up, ~0.5 m nose to tail, facing +X. Coat TINT_coat;
    yellow-green eyes with slit pupils, pink nose."""
    b.smooth_mats |= {"TINT_coat", "pet_cat_eye", "pet_pink"}
    C = "TINT_coat"
    with b.at(0.0, 0, 0):
        for x in (0.09, -0.1):
            for y in (-0.034, 0.034):
                b.cyl(C, x, y, 0.0, 0.02, 0.17, n=8, r2=0.018)
        b.sphere(C, -0.01, 0.0, 0.185, 1.0, u=10, v=6, scale=(0.15, 0.062, 0.068))   # body
        b.sphere(C, 0.11, 0.0, 0.215, 1.0, u=8, v=5, scale=(0.065, 0.055, 0.065))    # chest
        b.sphere(C, 0.165, 0.0, 0.275, 0.05, u=8, v=6, scale=(1.0, 1.08, 0.92))       # head
        b.sphere(C, 0.205, 0.0, 0.258, 1.0, u=6, v=4, scale=(0.024, 0.03, 0.02))     # muzzle
        b.ico("pet_pink", 0.228, 0.0, 0.266, 0.008, subdiv=1)
        for sy in (-1, 1):
            b.ico("pet_cat_eye", 0.2, sy * 0.022, 0.284, 0.011, subdiv=1)
            b.box("pet_eye", 0.208, sy * 0.022 - 0.0018, 0.277, 0.2115, sy * 0.022 + 0.0018, 0.291, bevel=0)
            with b.at(0.155, sy * 0.03, 0.305, rx=sy * 14):                         # ears
                b.cyl(C, 0.0, 0.0, 0.0, 0.024, 0.045, n=4, r2=0.0)
        tail = ((-0.13, 0.0, 0.2), (-0.205, 0.0, 0.26), (-0.225, 0.0, 0.34), (-0.2, 0.0, 0.41))
        for i in range(3):                                    # starts inside the body; capped joints
            b.rod(C, tail[i], tail[i + 1], 0.016 - 0.002 * i, n=8, r2=0.014 - 0.002 * i, caps=i > 0)
        b.ico(C, *tail[-1], 0.011, subdiv=1)


def pet_sign(b):
    """A-frame 'pets welcome' board (no text): a teal paw print and an orange dog bone
    on a cream panel in an oak frame, on both faces. 0.5 wide, 0.35 deep, ~0.86 tall;
    the front faces -Y."""
    Wd, Dp, Ht = 0.5, 0.35, 0.85
    th = math.degrees(math.atan2(Dp / 2, Ht))
    L = math.hypot(Dp / 2, Ht)
    for side in (-1, 1):
        with b.at(0, side * Dp / 2, 0, rz=0 if side < 0 else 180, rx=-th):
            # local: the board rises along +Z, its face at y = 0 looks out (-Y)
            b.box("oak", -Wd / 2, 0.0, 0.0, Wd / 2, 0.022, L - 0.012, bevel=0.006)
            b.box("pet_board", -Wd / 2 + 0.035, -0.003, 0.08, Wd / 2 - 0.035, 0.0, L - 0.06, bevel=0)
            _paw(b, "pet_paw", 0.0, 0.53, 0.3, y=-0.0045)
            _bone(b, "pet_bone", 0.0, 0.22, 0.22, 0.08, ang=-12, y=-0.0045)
            b.box("pet_paw", -Wd / 2 + 0.035, -0.0045, L - 0.12, Wd / 2 - 0.035, -0.003, L - 0.1, bevel=0)
    b.cyl("metal_black", -Wd / 2 + 0.01, 0.0, Ht - 0.012, 0.014, Wd - 0.02, n=8, axis="x")
    zz = 0.36
    yy = Dp / 2 - zz * (Dp / 2) / Ht
    for x in (-Wd / 2 + 0.03, Wd / 2 - 0.03):
        b.rod("metal_black", (x, -yy + 0.02, zz), (x, yy - 0.02, zz), 0.004, n=4)
