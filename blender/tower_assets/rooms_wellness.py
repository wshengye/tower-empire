"""Batch D rooms: services and wellness.

gym, salon, clinic, laundromat, daycare, spa. Same frame and rules as
rooms.py: x in [0, W], y in [0, 8] going back from the open front, z up,
no front wall. People anchors (b.anchor) go to manifest.json; see rooms.py
for the types. Tag KID = a 0.6-scale person (kid chairs have their seat at
0.28 m); BIKE seats have the hips on the saddle.
"""

import math
import random

from . import materials
from .props import (HIP_SIDE_CHAIR, coffee_table, desk, downlight, keyboard, monitor, pendant,
                    plant, side_chair, tv)
from .rooms import BACK, CEIL, WALL, linear_light, panel_grid, shell

R = materials.register
# gym: dark rubber, lime energy accents
R("gym_rubber", "#25272A", 0.95)
R("gym_lime", "#A4D03C", 0.45)
R("EMIT_gym", "#D4F57A", 0.4, emit="#B6F03E", strength=3.0)
R("well_mirror", "#DCE2E6", 0.04, metal=1.0)
# salon: blush, marble, brass, black leather
R("salon_blush", "#E3BFB6", 0.85)
R("salon_floor", "#EEE8E1", 0.35)
# clinic: clean white and blue
R("clinic_floor", "#D3DCE3", 0.45)
R("clinic_blue", "#3D79AF", 0.5)
# laundromat: retro mint, checker floor, orange chairs
R("laundry_mint", "#A3D9CB", 0.7)
R("laundry_tile_light", "#ECE9E1", 0.35)
R("laundry_tile_dark", "#2E3A40", 0.35)
R("laundry_orange", "#E8873A", 0.45)
# daycare: soft pastels
R("dc_floor", "#E8DCC6", 0.6)
R("dc_yellow", "#F4D77E", 0.7)
R("dc_mint", "#A2DBC5", 0.65)
R("dc_pink", "#F2B2C1", 0.65)
R("dc_blue", "#92C5E9", 0.65)
R("dc_coral", "#F0A082", 0.65)
R("dc_lilac", "#C6B4E6", 0.65)
# spa: warm stone, linen, wood
R("spa_floor", "#8C8174", 0.6)
R("spa_stone", "#6F665C", 0.85)
R("spa_linen", "#E8E0D2", 0.95)
R("GLASS_frosted_spa", "#F1F0EA", 0.5, alpha=0.4)


# ===================================================================== helpers
def _partition(b, x0, x1, y, posts, glass="GLASS_partition", frame="metal_brushed", doors=()):
    """Glass wall along X at depth y. posts: x positions of the mullions
    (x0 and x1 included). doors: (xa, xb) spans drawn as doors with a handle."""
    b.box(frame, x0, y - 0.03, CEIL - 0.06, x1, y + 0.03, CEIL, bevel=0.005)
    for x in posts:
        b.box(frame, x - 0.025, y - 0.03, 0.0, x + 0.025, y + 0.03, CEIL - 0.06, bevel=0.005)
    for xa, xb in zip(posts[:-1], posts[1:]):
        b.box(glass, xa + 0.025, y - 0.006, 0.0, xb - 0.025, y + 0.006, CEIL - 0.06, bevel=0)
    for (xa, xb) in doors:
        b.box(frame, xa, y - 0.02, 2.2, xb, y + 0.02, 2.25, bevel=0.004)
        b.box(frame, xb - 0.12, y - 0.05, 0.85, xb - 0.09, y + 0.05, 1.45, bevel=0.006)


def _slats(b, mat, x0, x1, y0, y1, z0, z1, pitch=0.12, w=0.04):
    """Row of vertical slats along X (wood screens and cladding)."""
    n = max(1, int(round((x1 - x0 - w) / pitch)))
    step = (x1 - x0 - w) / n
    for i in range(n + 1):
        x = x0 + i * step
        b.box(mat, x, y0, z0, x + w, y1, z1, bevel=0)


def _star(cx, cz, ro, ri, n=5):
    pts = []
    for k in range(2 * n):
        r = ro if k % 2 == 0 else ri
        a = math.pi / 2 + math.pi * k / n
        pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def _crescent(cx, cz, ro, ri, off, n=14):
    """Crescent moon (x, z) opening to +X: outer circle minus a circle shifted by off."""
    xi = (ro * ro - ri * ri + off * off) / (2 * off)
    zi = math.sqrt(max(ro * ro - xi * xi, 1e-6))
    ao, ai = math.atan2(zi, xi), math.atan2(zi, xi - off)
    pts = []
    for k in range(n + 1):
        a = ao + (2 * math.pi - 2 * ao) * k / n
        pts.append((cx + ro * math.cos(a), cz + ro * math.sin(a)))
    for k in range(1, n):
        a = (2 * math.pi - ai) - (2 * math.pi - 2 * ai) * k / n
        pts.append((cx + off + ri * math.cos(a), cz + ri * math.sin(a)))
    return pts


def _bunting(b, y, x0, x1, supports, z=3.45, sag=0.28, pitch=0.42, cols=("prod_red",)):
    """Flag garland along X at depth y, sagging between the support xs."""
    for xa, xb in zip(supports[:-1], supports[1:]):
        span = xb - xa
        zs = lambda x: z - sag * (1 - ((x - xa) / (span / 2) - 1) ** 2)
        m = 6
        for k in range(m):
            xp, xq = xa + span * k / m, xa + span * (k + 1) / m
            b.rod("metal_black", (xp, y, zs(xp)), (xq, y, zs(xq)), 0.005, n=4, caps=False)
        nf = int(span // pitch)
        for k in range(nf):
            x = xa + (k + 0.5) * span / nf
            zt = zs(x)
            b.prism(cols[(k + int(xa)) % len(cols)], [(x - 0.11, zt), (x + 0.11, zt), (x, zt - 0.26)],
                    y - 0.003, y + 0.003, axis="y", bevel=0)
    for x in supports:
        if x0 < x < x1:
            b.rod("metal_black", (x, y, z), (x, y, CEIL), 0.006, n=4, caps=False)


def _shelf_unit(b, x0, x1, y0, y1, h, levels, frame="metal_black", shelf=None):
    """Open shelving unit, front toward -Y."""
    shelf = shelf or frame
    for x in (x0, x1 - 0.035):
        b.box(frame, x, y0, 0.0, x + 0.035, y1, h, bevel=0.004)
    b.box(frame, x0, y1 - 0.02, 0.0, x1, y1, h, bevel=0)
    for z in levels:
        b.box(shelf, x0, y0, z - 0.025, x1, y1, z, bevel=0.004, axes="x")


# ===================================================================== gym
def _treadmill(b, accent="gym_lime"):
    """Runner faces -Y (console at the -Y end); belt top at 0.205."""
    b.box("metal_black", -0.42, -0.85, 0.0, 0.42, 0.95, 0.05, bevel=0.01)
    b.box("plastic_dark", -0.42, -0.75, 0.05, 0.42, 0.95, 0.19, bevel=0.02, seg=2)
    b.box("metal_black", -0.26, -0.62, 0.19, 0.26, 0.88, 0.205, bevel=0.003)
    for sx in (-1, 1):
        b.box("metal_brushed", sx * 0.26, -0.75, 0.19, sx * 0.41, 0.95, 0.21, bevel=0.004)
    b.box(accent, -0.42, -0.98, 0.05, 0.42, -0.7, 0.3, bevel=0.04, seg=2)
    for sx in (-1, 1):
        b.rod("metal_brushed", (sx * 0.38, -0.86, 0.28), (sx * 0.36, -0.68, 1.14), 0.028, n=8)
        b.rod("metal_brushed", (sx * 0.37, -0.7, 1.06), (sx * 0.38, -0.22, 0.99), 0.02, n=8)
    with b.at(0, -0.74, 1.12, rx=25):
        b.box("plastic_dark", -0.38, -0.06, 0.0, 0.38, 0.06, 0.3, bevel=0.025, seg=2)
        b.box("EMIT_screen", -0.2, 0.06, 0.07, 0.2, 0.066, 0.23, bevel=0)


def _bike(b, accent="gym_lime"):
    """Upright exercise bike, rider faces -Y; saddle top at 0.94."""
    b.box("metal_black", -0.04, -0.6, 0.0, 0.04, 0.5, 0.06, bevel=0.01)
    for y in (-0.55, 0.45):
        b.box("metal_black", -0.27, y - 0.04, 0.0, 0.27, y + 0.04, 0.05, bevel=0.01)
    b.cyl(accent, -0.035, -0.4, 0.38, 0.25, 0.07, n=20, axis="x", bevel=0.012)
    b.cyl("metal_brushed", -0.045, -0.4, 0.38, 0.06, 0.09, n=10, axis="x")
    b.rod("metal_black", (0, 0.4, 0.06), (0, 0.12, 0.87), 0.035, n=8)
    b.rod("metal_black", (0, 0.25, 0.48), (0, -0.4, 0.38), 0.03, n=8)
    b.rod("metal_black", (0, -0.48, 0.25), (0, -0.5, 1.02), 0.03, n=8)
    b.box("leather_black", -0.09, 0.02, 0.88, 0.09, 0.28, 0.94, bevel=0.025, seg=2)
    b.rod("metal_black", (-0.24, -0.52, 1.06), (0.24, -0.52, 1.06), 0.018, n=8)
    for sx in (-1, 1):
        b.rod("metal_black", (sx * 0.24, -0.52, 1.06), (sx * 0.24, -0.62, 1.1), 0.018, n=8)
    b.box("plastic_dark", -0.09, -0.56, 1.02, 0.09, -0.46, 1.16, bevel=0.015)
    b.cyl("metal_dark", -0.07, 0.02, 0.33, 0.06, 0.14, n=10, axis="x")
    for sx in (-1, 1):
        py, pz = 0.02 + 0.09 * sx, 0.33 - 0.12 * sx
        b.rod("metal_black", (sx * 0.08, 0.02, 0.33), (sx * 0.08, py, pz), 0.012, n=6)
        b.box("plastic_dark", sx * 0.08 - 0.05 + 0.04 * sx, py - 0.05, pz - 0.015,
              sx * 0.08 + 0.05 + 0.04 * sx, py + 0.05, pz + 0.015, bevel=0.006)


def _dumbbells(b, x0, x1, y0, y1):
    """Two-tier dumbbell rack against the back wall."""
    for x in (x0, x1 - 0.05):
        b.box("metal_black", x, y0, 0.0, x + 0.05, y1, 0.86, bevel=0.006)
    yc = (y0 + y1) / 2
    for k, z in enumerate((0.42, 0.8)):
        b.box("metal_black", x0, y0, z - 0.03, x1, y1, z, bevel=0.005, axes="x")
        n = int((x1 - x0 - 0.1) // 0.3)
        for i in range(n):
            x = x0 + 0.05 + (i + 0.5) * (x1 - x0 - 0.1) / n
            r = 0.045 + 0.006 * i + (0.02 if k == 0 else 0.0)
            for dy in (-0.15, 0.1):
                b.cyl("metal_dark", x, yc + dy, z + r, r, 0.05, n=6, axis="y")
            b.rod("metal_brushed", (x, yc - 0.1, z + r), (x, yc + 0.1, z + r), 0.014, n=6)


def gym(b):
    W = 16.0
    shell(b, W, floor="gym_rubber", wall="concrete", back="paint_charcoal", ceiling="paint_charcoal",
          skirting=None)
    # energy: lime band and sign on the back wall, diagonal stripes on the left wall
    b.box("EMIT_gym", WALL, BACK - 0.02, 2.6, 9.45, BACK, 2.65, bevel=0)
    b.text("EMIT_gym", "FITNESS", 6.15, BACK - 0.025, 3.05, 0.46, depth=0.02)
    for i in range(3):
        with b.at(WALL + 0.006, 5.2 + i * 0.55, 0.35, rx=35):
            b.box("gym_lime", -0.006, -0.1, 0.0, 0.006, 0.1, 3.0, bevel=0)
    # mirror wall behind the free-weights and mats
    b.box("metal_black", 9.6, BACK - 0.04, 0.2, W - WALL, BACK, 2.5, bevel=0.005)
    b.box("well_mirror", 9.65, BACK - 0.05, 0.25, W - WALL - 0.05, BACK - 0.03, 2.45, bevel=0)
    for i in range(1, 5):
        x = 9.65 + i * (W - WALL - 9.7) / 5
        b.box("metal_black", x - 0.01, BACK - 0.055, 0.25, x + 0.01, BACK - 0.04, 2.45, bevel=0)

    # front desk with towel shelf behind
    b.box("plastic_white", 0.5, 2.2, 0.0, 2.6, 2.8, 1.02, bevel=0.015)
    b.box("gym_lime", 0.52, 2.17, 0.1, 2.58, 2.2, 0.92, bevel=0.008)
    b.box("metal_black", 0.46, 2.14, 1.02, 2.64, 2.84, 1.06, bevel=0.008)
    with b.at(1.05, 2.62, 1.06, rz=180):
        monitor(b, 0.36, 0.24, z=0.18)
    b.anchor("staff", 1.55, 3.3, 0, facing=0, tag="desk")
    _shelf_unit(b, 0.35, 2.75, 4.15, 4.55, 1.9, (0.45, 0.9, 1.35, 1.8))
    for k, z in enumerate((0.45, 0.9, 1.35)):
        for i in range(7):
            x = 0.55 + i * 0.3
            if k == 2:
                b.cyl("prod_blue", x, 4.33, z, 0.04, 0.22, n=8)
            else:
                for j in range(2):
                    b.cyl("plastic_white" if (i + k) % 3 else "gym_lime", x - 0.08, 4.35, z + 0.065 + j * 0.12,
                          0.06, 0.16, n=8, axis="x")

    # three treadmills side-on (runners face +X), two bikes facing the camera
    for cx in (3.95, 6.15, 8.35):
        with b.at(cx, 5.95, 0, rz=90):
            _treadmill(b)
            b.anchor("stand", 0, 0.15, 0.205, facing=0, tag="TREADMILL")
    for x in (5.05, 7.25):
        with b.at(x, BACK, 0):
            tv(b, 1.0, 0.56, z=1.98)
    for cx in (5.05, 7.25):
        with b.at(cx, 3.7, 0):
            _bike(b)
            b.anchor("seat", 0, 0.15, 0.94, facing=0, tag="BIKE")

    # free weights: dumbbell rack in front of the mirror, bench, kettlebells
    _dumbbells(b, 10.0, 12.9, BACK - 0.6, BACK - 0.05)
    b.anchor("stand", 10.65, 6.45, 0, facing=0, tag="WEIGHTS")
    b.anchor("stand", 12.25, 6.45, 0, facing=0, tag="WEIGHTS")
    b.box("leather_black", 10.85, 4.96, 0.38, 12.05, 5.24, 0.46, bevel=0.03, seg=2)
    for x in (11.0, 11.9):
        b.box("metal_black", x - 0.03, 5.06, 0.0, x + 0.03, 5.14, 0.38, bevel=0.006)
        b.box("metal_black", x - 0.04, 4.9, 0.0, x + 0.04, 5.3, 0.04, bevel=0.006)
    for i, x in enumerate((9.8, 9.8, 13.25)):
        y = 6.75 + 0.35 * (i % 2)
        b.sphere("metal_dark", x, y, 0.12, 0.11, u=10, v=7)
        b.rod("metal_black", (x - 0.07, y, 0.2), (x - 0.06, y, 0.3), 0.015, n=6)
        b.rod("metal_black", (x + 0.07, y, 0.2), (x + 0.06, y, 0.3), 0.015, n=6)
        b.rod("metal_black", (x - 0.06, y, 0.3), (x + 0.06, y, 0.3), 0.015, n=6)

    # stretching mats, ball, rollers; the trainer watches from the side
    for i, (x, mat) in enumerate(((13.55, "gym_lime"), (14.4, "prod_blue"), (15.25, "fabric_charcoal"))):
        b.box(mat, x - 0.31, 3.4, 0.0, x + 0.31, 5.2, 0.022, bevel=0.008)
        b.anchor("stand", x, 4.3, 0, facing=0, tag="MAT")
    b.sphere("prod_blue", 15.25, 6.35, 0.33, 0.32, u=16, v=10)
    for i in range(2):
        b.cyl("gym_lime" if i else "fabric_charcoal", 13.3, 5.75 + i * 0.25, 0.08, 0.075, 0.6, n=10, axis="x")
    b.anchor("staff", 12.6, 4.15, 0, facing=90, tag="trainer")
    # heavy bag and plyo boxes fill the front right
    b.rod("metal_brushed", (10.9, 2.5, 1.68), (10.9, 2.5, CEIL), 0.012, n=6)
    b.cyl("prod_red", 10.9, 2.5, 0.62, 0.19, 1.0, n=16, bevel=0.04, seg=2)
    b.cyl("metal_black", 10.9, 2.5, 1.62, 0.12, 0.06, n=12, r2=0.04)
    for (x0, y0, z0, w, h, mat) in ((14.2, 2.0, 0.0, 0.6, 0.6, "gym_lime"),
                                    (14.95, 2.05, 0.0, 0.6, 0.45, "fabric_charcoal"),
                                    (14.25, 2.02, 0.6, 0.5, 0.3, "fabric_charcoal")):
        b.box(mat, x0, y0, z0, x0 + w, y0 + w * 0.8, z0 + h, bevel=0.025, seg=2)

    with b.at(0.55, 0.9, 0):
        plant(b, h=1.2, pot_r=0.2, pot="pot_dark", style="blades")
    for y in (1.7, 4.3, 6.6):
        linear_light(b, 0.6, W - 0.6, y, mat="EMIT_ceiling", housing="metal_black")


# ===================================================================== salon
HIP_STYLING = (0.0, 0.07, 0.52)


def _styling_chair(b, leather="leather_black"):
    """Hydraulic styling chair, sitter faces -Y; seat top 0.52."""
    b.cyl("metal_brushed", 0, 0, 0.0, 0.27, 0.035, n=20, bevel=0.01)
    b.cyl("metal_brushed", 0, 0, 0.035, 0.05, 0.36, n=10)
    b.box("metal_black", -0.2, -0.2, 0.38, 0.2, 0.2, 0.42, bevel=0.01)
    b.box(leather, -0.26, -0.25, 0.42, 0.26, 0.22, 0.52, bevel=0.035, seg=2)
    with b.at(0, 0.27, 0.5, rx=-8):
        b.box(leather, -0.24, -0.05, 0.0, 0.24, 0.05, 0.62, bevel=0.04, seg=2)
        b.box(leather, -0.13, -0.04, 0.68, 0.13, 0.05, 0.82, bevel=0.035, seg=2)
        b.box("metal_brushed", -0.02, 0.0, 0.6, 0.02, 0.03, 0.7, bevel=0)
    for sx in (-1, 1):
        b.box("metal_brushed", sx * 0.28 - 0.012, -0.06, 0.42, sx * 0.28 + 0.012, 0.06, 0.62, bevel=0.004)
        b.box(leather, sx * 0.28 - 0.035, -0.22, 0.62, sx * 0.28 + 0.035, 0.16, 0.67, bevel=0.015)


def _arch(cx, z0, w, h, n=12):
    """Arch outline (x, z): rectangle w x h with a semicircular top."""
    r = w / 2
    pts = [(cx - r, z0), (cx + r, z0)]
    for i in range(n + 1):
        a = math.pi * i / n
        pts.append((cx + r * math.cos(a), z0 + h - r + r * math.sin(a)))
    return pts


def _backed_bench(b, w, fabric, wood="walnut", h=0.46):
    """Upholstered bench with a back, sitter faces -Y; hips at (x, 0.07, h)."""
    b.box(wood, -w / 2, -0.25, 0.0, w / 2, 0.32, 0.36, bevel=0.012)
    b.box(fabric, -w / 2 + 0.01, -0.25, 0.36, w / 2 - 0.01, 0.22, h, bevel=0.035, seg=2)
    b.box(fabric, -w / 2 + 0.01, 0.22, 0.36, w / 2 - 0.01, 0.32, h + 0.5, bevel=0.04, seg=2)


def salon(b):
    W = 8.0
    shell(b, W, floor="salon_floor", wall="paint_white", back="salon_blush", skirting="metal_black")
    b.text("brass", "SALON", 4.5, BACK - 0.02, 2.78, 0.36, depth=0.02)
    # three stations on the mirror wall; stylists stand beside the chairs
    for c in (2.6, 4.5, 6.4):
        b.prism("EMIT_warm", _arch(c, 0.95, 0.94, 1.32), BACK - 0.02, BACK, axis="y", bevel=0)
        b.prism("well_mirror", _arch(c, 1.0, 0.84, 1.22), BACK - 0.04, BACK - 0.02, axis="y", bevel=0)
        b.box("marble", c - 0.6, BACK - 0.38, 0.78, c + 0.6, BACK, 0.82, bevel=0.008)
        b.box("walnut", c - 0.32, BACK - 0.36, 0.45, c + 0.32, BACK, 0.78, bevel=0.01)
        b.box("brass", c - 0.06, BACK - 0.375, 0.6, c + 0.06, BACK - 0.36, 0.62, bevel=0)
        for i, x in enumerate((c - 0.48, c - 0.4, c + 0.42)):
            b.cyl(("prod_pink", "prod_white", "metal_black")[i], x, BACK - 0.2, 0.82, 0.03, 0.16 + 0.04 * i, n=8)
        b.rod("metal_black", (c + 0.2, BACK - 0.2, 0.86), (c + 0.32, BACK - 0.24, 0.86), 0.04, n=8)
        with b.at(c, 6.6, 0, rz=180):
            _styling_chair(b)
            b.anchor("seat", *HIP_STYLING, tag="CLIENT")
        b.anchor("staff", c - 0.65, 6.55, 0, facing=90, tag="STYLIST")
        with b.at(c, 6.75, 0):
            pendant(b, drop=1.2, ceiling=CEIL, shade="brass", style="globe", r=0.13)

    # reception at the front right, waiting bench along the left wall
    b.box("walnut", 6.1, 1.8, 0.0, 7.5, 2.3, 1.0, bevel=0.015)
    for i in range(7):
        x = 6.12 + i * 0.2
        b.box("salon_blush", x + 0.01, 1.76, 0.1, x + 0.17, 1.81, 0.92, bevel=0.012, axes="z")
    b.box("marble", 6.05, 1.72, 1.0, 7.55, 2.35, 1.04, bevel=0.01)
    with b.at(7.0, 2.15, 1.04, rz=180):
        monitor(b, 0.32, 0.22, z=0.16)
    b.cyl("ceramic", 6.3, 2.05, 1.04, 0.06, 0.18, n=10)
    b.sphere("prod_pink", 6.3, 2.05, 1.28, 0.1, u=10, v=6)
    b.anchor("staff", 6.75, 2.75, 0, facing=0, tag="reception")
    with b.at(0.45, 3.75, 0, rz=90):
        _backed_bench(b, 1.6, "velvet_green")
        for x in (-0.42, 0.42):
            b.anchor("seat", x, 0.07, 0.46, facing=0, tag="waiting")
    b.cyl("brass", 0.42, 4.9, 0.0, 0.18, 0.5, n=14, r2=0.15)
    b.box("prod_pink", 0.32, 4.82, 0.5, 0.52, 4.98, 0.52, bevel=0)
    # product wall on the right, behind reception
    for z in (1.0, 1.4, 1.8):
        b.box("walnut", W - WALL - 0.32, 3.3, z - 0.03, W - WALL, 5.7, z, bevel=0.006)
        for i in range(8):
            y = 3.45 + i * 0.29
            b.cyl(("prod_pink", "prod_white", "brass")[(i + int(z * 10)) % 3], W - WALL - 0.16, y, z,
                  0.035, 0.14 + 0.04 * (i % 2), n=8)
    with b.at(W - 0.45, 7.3, 0):
        plant(b, h=1.6, pot_r=0.2, pot="pot_white", style="blades")
    with b.at(0.55, 7.25, 0):
        plant(b, h=1.3, pot_r=0.2, pot="pot_dark", style="ficus")
    for x in (1.5, 4.0, 6.5):
        for y in (1.6, 4.2):
            downlight(b, x, y, z=CEIL, trim="brass")


# ===================================================================== clinic
def _exam_bed(b, x0, x1, y0, y1, top=0.72):
    """Examination couch along X; the front edge (y0) overhangs the base."""
    b.box("plastic_white", x0 + 0.1, y0 + 0.2, 0.0, x1 - 0.1, y1 - 0.05, top - 0.1, bevel=0.012)
    b.box("clinic_blue", x0, y0, top - 0.1, x1, y1, top, bevel=0.03, seg=2)
    b.prism("clinic_blue", [(x0, top), (x0 + 0.6, top), (x0 + 0.6, top + 0.04), (x0, top + 0.28)],
            y0 + 0.03, y1 - 0.03, axis="y", bevel=0.02)
    b.box("plastic_white", x0 + 0.62, y0 + 0.05, top, x1 - 0.05, y1 - 0.05, top + 0.005, bevel=0)
    b.cyl("plastic_white", x1 - 0.02, y0 + 0.08, top - 0.06, 0.05, y1 - y0 - 0.16, n=10, axis="y")


def _wheelchair(b):
    """Folded-up wheelchair, faces -Y; big wheels on the sides."""
    for sx in (-1, 1):
        b.cyl("metal_black", sx * 0.3 - 0.015, 0.05, 0.3, 0.3, 0.03, n=20, axis="x")
        b.cyl("metal_brushed", sx * 0.322 - 0.004, 0.05, 0.3, 0.25, 0.008, n=16, axis="x")
        b.rod("metal_brushed", (sx * 0.24, -0.3, 0.1), (sx * 0.24, 0.2, 0.48), 0.014, n=6)
        b.rod("metal_brushed", (sx * 0.24, 0.2, 0.48), (sx * 0.24, 0.24, 0.98), 0.014, n=6)
        b.rod("metal_black", (sx * 0.24, 0.24, 0.98), (sx * 0.24, 0.36, 0.98), 0.02, n=6)
        b.cyl("metal_black", sx * 0.2 - 0.015, -0.32, 0.06, 0.06, 0.03, n=10, axis="x")
    b.box("clinic_blue", -0.23, -0.2, 0.46, 0.23, 0.2, 0.5, bevel=0.01)
    b.box("clinic_blue", -0.23, 0.2, 0.55, 0.23, 0.23, 0.9, bevel=0.01)


def clinic(b):
    W = 12.0
    shell(b, W, floor="clinic_floor", wall="paint_white", skirting="clinic_blue")
    # reception at the back of the waiting area
    b.box("clinic_blue", WALL, BACK - 0.02, 0.95, 4.65, BACK, 1.15, bevel=0)
    b.box("plastic_white", 0.7, 5.7, 0.0, 3.9, 6.3, 1.02, bevel=0.015)
    b.box("clinic_blue", 0.72, 5.67, 0.12, 3.88, 5.7, 0.9, bevel=0.008)
    b.box("ceramic", 0.65, 5.62, 1.02, 3.95, 6.35, 1.06, bevel=0.01)
    for x in (1.4, 3.0):
        with b.at(x, 6.15, 1.06, rz=180):
            monitor(b, 0.4, 0.26, z=0.18)
    b.anchor("staff", 2.2, 6.9, 0, facing=0, tag="nurse")
    # medical cross + sign behind the nurse
    b.box("EMIT_sign_blue", 1.95, BACK - 0.03, 1.85, 2.45, BACK, 2.85, bevel=0.01)
    b.box("EMIT_sign_blue", 1.7, BACK - 0.03, 2.1, 2.7, BACK, 2.6, bevel=0.01)
    b.text("clinic_blue", "CLINIC", 3.6, BACK - 0.02, 2.35, 0.3, depth=0.02)
    _shelf_unit(b, 3.2, 4.5, BACK - 0.35, BACK - 0.02, 1.9, (0.5, 0.95, 1.4, 1.85), frame="plastic_white")
    for z in (0.5, 0.95, 1.4):
        for i in range(4):
            b.box(("clinic_blue", "plastic_white", "prod_green")[(i + int(z * 10)) % 3],
                  3.3 + i * 0.29, BACK - 0.3, z, 3.52 + i * 0.29, BACK - 0.06, z + 0.3, bevel=0.01)
    # waiting chairs along the left wall, coffee table, plant, water cooler
    for y in (2.0, 2.65, 3.3, 3.95, 4.6):
        with b.at(0.55, y, 0, rz=90):
            side_chair(b, seat="clinic_blue", frame="metal_brushed")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="waiting")
    with b.at(1.65, 3.3, 0, rz=90):
        coffee_table(b, 1.3, 0.5, h=0.42, top="oak_light", frame="metal_brushed")
    for i in range(3):
        b.box(("prod_blue", "prod_green", "plastic_white")[i], 1.55, 2.9 + i * 0.3, 0.42, 1.78, 3.12 + i * 0.3,
              0.43 + 0.01 * i, bevel=0)
    with b.at(0.5, 5.3, 0):
        plant(b, h=1.3, pot_r=0.2, pot="pot_white", style="ficus")
    b.box("plastic_white", 4.15, 4.9, 0.0, 4.45, 5.2, 1.0, bevel=0.02, seg=2)
    b.cyl("GLASS_partition", 4.3, 5.05, 1.0, 0.12, 0.36, n=12, bevel=0.02)

    # two consultation rooms behind glass
    b.box("paint_white", 4.65, 3.6, 0.0, 4.75, BACK, CEIL, bevel=0.01, axes="z")
    b.box("paint_white", 8.3, 3.6, 0.0, 8.4, BACK, CEIL, bevel=0.01, axes="z")
    for x0 in (4.65, 8.3):
        b.box("clinic_blue", x0 - 0.002, 3.6, 1.05, x0 + 0.102, BACK, 1.15, bevel=0)
    _partition(b, 4.75, W - WALL, 3.6, [4.75, 5.75, 6.85, 8.35, 9.4, 10.5, W - WALL],
               doors=((4.75, 5.75), (8.35, 9.4)))
    b.box("clinic_blue", 4.75, 3.59, 1.95, W - WALL, 3.61, 2.02, bevel=0)
    for n, x in (("1", 5.25), ("2", 8.875)):
        b.box("clinic_blue", x - 0.17, 3.555, 2.2, x + 0.17, 3.57, 2.54, bevel=0.01)
        b.text("plastic_white", n, x, 3.55, 2.37, 0.24, depth=0.005)
    with b.at(11.35, 2.4, 0, rz=-90):
        _wheelchair(b)
    for (xl, xr) in ((4.75, 8.3), (8.4, W - WALL)):
        _exam_bed(b, xl + 0.35, xl + 2.25, 6.55, 7.2)
        b.anchor("seat", xl + 1.45, 6.67, 0.725, facing=0, tag="PATIENT")
        b.box("plastic_white", xl + 0.5, 6.1, 0.0, xl + 0.9, 6.4, 0.22, bevel=0.02)
        # desk with monitor; the doctor stands behind it facing the room
        with b.at(xr - 0.8, 4.65, 0):
            desk(b, 1.2, 0.6, top="plastic_white", frame="metal_brushed", h=0.75)
        with b.at(xr - 0.95, 4.8, 0.75, rz=180):
            monitor(b, 0.48, 0.3, z=0.2)
        with b.at(xr - 0.95, 4.55, 0.75):
            keyboard(b)
        with b.at(xr - 0.8, 4.0, 0, rz=180):
            side_chair(b, seat="clinic_blue", frame="metal_brushed")
        b.anchor("staff", xr - 0.8, 5.4, 0, facing=0, tag="doctor")
        # sink cabinet, lightbox, wall chart
        b.box("plastic_white", xr - 1.15, BACK - 0.55, 0.0, xr - 0.1, BACK, 0.9, bevel=0.01)
        b.box("ceramic", xr - 1.17, BACK - 0.57, 0.9, xr - 0.08, BACK, 0.93, bevel=0.006)
        b.box("plastic_white", xr - 1.15, BACK - 0.35, 1.5, xr - 0.1, BACK, 2.2, bevel=0.01)
        b.rod("metal_brushed", (xr - 0.6, BACK - 0.08, 0.93), (xr - 0.6, BACK - 0.08, 1.15), 0.012, n=6)
        b.rod("metal_brushed", (xr - 0.6, BACK - 0.08, 1.15), (xr - 0.6, BACK - 0.25, 1.15), 0.012, n=6)
        b.box("metal_brushed", xl + 0.75, BACK - 0.03, 1.35, xl + 1.85, BACK, 2.05, bevel=0.005)
        b.box("EMIT_ceiling", xl + 0.8, BACK - 0.035, 1.4, xl + 1.8, BACK - 0.03, 2.0, bevel=0)
        ceiling_c = (xl + xr) / 2
        panel_grid(b, [ceiling_c], [5.7], w=1.2, d=0.6)
    panel_grid(b, [1.4, 3.2], [2.2, 5.0], w=1.2, d=0.6)
    panel_grid(b, [6.5, 10.15], [1.8], w=1.2, d=0.6)


# ===================================================================== laundromat
def _machine(b, x0, x1, z0, z1, y0=BACK - 0.65, load=None):
    """Front-loading washer or dryer, round glass door facing -Y."""
    b.box("plastic_white", x0 + 0.01, y0, z0, x1 - 0.01, BACK, z1 - 0.01, bevel=0.02, seg=2)
    b.box("metal_brushed", x0 + 0.03, y0 - 0.01, z1 - 0.15, x1 - 0.03, y0 + 0.02, z1 - 0.04, bevel=0.006)
    b.box("EMIT_indicator", x1 - 0.2, y0 - 0.015, z1 - 0.12, x1 - 0.08, y0, z1 - 0.07, bevel=0)
    cx, cz = (x0 + x1) / 2, z0 + (z1 - z0) * 0.44
    b.cyl("metal_brushed", cx, y0 - 0.05, cz, 0.215, 0.05, n=18, axis="y", bevel=0.01)
    b.cyl("metal_dark", cx, y0 - 0.052, cz, 0.17, 0.004, n=16, axis="y")
    if load:
        b.cyl(load, cx, y0 - 0.056, cz - 0.05, 0.12, 0.004, n=10, axis="y")
    b.cyl("GLASS_door", cx, y0 - 0.075, cz, 0.175, 0.012, n=16, axis="y")


def laundromat(b):
    W = 6.0
    shell(b, W, floor="laundry_tile_light", wall="laundry_mint", back="paint_white",
          skirting="laundry_tile_dark")
    # retro checker floor
    t = 0.5
    for i in range(12):
        for j in range(16):
            if (i + j) % 2:
                continue
            x0, y0 = WALL + i * t, j * t
            x1, y1 = min(W - WALL, x0 + t), min(BACK, y0 + t)
            if x1 > x0 and y1 > y0:
                b.quad_z("laundry_tile_dark", x0, y0, x1, y1, 0.0105)
    # washers below, dryers stacked above, along the back wall
    loads = ("prod_red", None, "prod_blue", None, None, "prod_yellow", None, "prod_red")
    n = 8
    w = (W - 0.6) / n
    for i in range(n):
        x0 = 0.3 + i * w
        _machine(b, x0, x0 + w, 0.0, 0.9, load=loads[i])
        _machine(b, x0, x0 + w, 0.9, 1.8, load=loads[(i + 3) % n])
    b.box("laundry_tile_dark", 0.28, BACK - 0.67, 1.8, W - 0.28, BACK, 1.86, bevel=0.008)
    b.box("laundry_orange", WALL, BACK - 0.01, 2.0, W - WALL, BACK, 2.08, bevel=0)
    b.box("laundry_mint", WALL, BACK - 0.01, 2.11, W - WALL, BACK, 2.15, bevel=0)
    b.text("EMIT_sign_blue", "LAUNDRY", 2.6, BACK - 0.02, 2.55, 0.42, depth=0.02)
    b.cyl("laundry_tile_dark", 5.0, BACK - 0.04, 2.55, 0.24, 0.04, n=20, axis="y")
    b.cyl("paint_white", 5.0, BACK - 0.045, 2.55, 0.2, 0.006, n=20, axis="y")
    b.box("laundry_tile_dark", 4.994, BACK - 0.05, 2.55, 5.006, BACK - 0.046, 2.7, bevel=0)
    b.box("laundry_tile_dark", 5.0, BACK - 0.05, 2.545, 5.12, BACK - 0.046, 2.555, bevel=0)

    # folding table with folded clothes and a basket
    b.box("plastic_white", 1.6, 4.2, 0.86, 4.4, 5.0, 0.9, bevel=0.01)
    for x in (1.7, 4.3):
        for y in (4.3, 4.9):
            b.box("metal_brushed", x - 0.02, y - 0.02, 0.0, x + 0.02, y + 0.02, 0.86, bevel=0.004)
    for i, mat in enumerate(("prod_blue", "prod_white", "prod_pink", "laundry_orange", "prod_yellow")):
        x = 1.85 + i * 0.32
        for k in range(1 + i % 3):
            b.box(mat if k % 2 == 0 else "prod_white", x, 4.35, 0.9 + k * 0.05, x + 0.26, 4.6, 0.95 + k * 0.05,
                  bevel=0.012)
    b.box("prod_blue", 3.55, 4.4, 0.9, 4.2, 4.85, 1.18, bevel=0.02)
    b.box("prod_white", 3.6, 4.45, 1.0, 4.15, 4.8, 1.2, bevel=0.03, seg=2)
    b.anchor("stand", 3.0, 5.45, 0, facing=0, tag="folding")
    b.anchor("stand", 4.4, 6.6, 0, facing=180, tag="washer")
    # wire laundry cart
    cx, cy = 1.4, 6.55
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.rod("metal_brushed", (cx + sx * 0.3, cy + sy * 0.22, 0.06), (cx + sx * 0.3, cy + sy * 0.22, 0.9),
                  0.012, n=6)
            b.sphere("metal_black", cx + sx * 0.3, cy + sy * 0.22, 0.04, 0.04, u=8, v=5)
    b.box("metal_brushed", cx - 0.31, cy - 0.23, 0.45, cx + 0.31, cy + 0.23, 0.47, bevel=0)
    b.box("prod_white", cx - 0.28, cy - 0.2, 0.47, cx + 0.28, cy + 0.2, 0.62, bevel=0.03, seg=2)
    b.rod("metal_brushed", (cx - 0.3, cy + 0.22, 0.9), (cx + 0.3, cy + 0.22, 0.9), 0.012, n=6)
    # orange plastic chairs on the left wall, attendant counter + change machine on the right
    for y in (2.3, 3.0, 3.7):
        with b.at(0.55, y, 0, rz=90):
            side_chair(b, seat="laundry_orange", frame="metal_brushed")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="waiting")
    b.box("plastic_white", 4.6, 2.3, 0.0, W - WALL, 2.85, 1.0, bevel=0.012)
    b.box("laundry_orange", 4.62, 2.27, 0.1, W - WALL, 2.3, 0.9, bevel=0.01)
    b.box("laundry_tile_dark", 4.55, 2.26, 1.0, W - WALL, 2.88, 1.04, bevel=0.008)
    b.box("EMIT_indicator", 4.7, 2.5, 1.04, 4.95, 2.7, 1.2, bevel=0.006)
    b.anchor("staff", 5.2, 3.3, 0, facing=0, tag="attendant")
    b.box("metal_brushed", W - WALL - 0.4, 4.0, 0.0, W - WALL, 4.65, 1.65, bevel=0.02)
    b.box("EMIT_sign_blue", W - WALL - 0.405, 4.1, 1.2, W - WALL - 0.4, 4.55, 1.5, bevel=0)
    # detergent shelf on the left wall
    b.box("laundry_tile_dark", WALL, 4.4, 1.55, WALL + 0.25, 6.2, 1.58, bevel=0.005)
    for i in range(6):
        b.cyl(("prod_blue", "laundry_orange", "prod_green")[i % 3], WALL + 0.13, 4.6 + i * 0.28, 1.58,
              0.06, 0.24, n=8)
    with b.at(W - 0.5, 1.0, 0):
        plant(b, h=1.1, pot_r=0.18, pot="pot_white", style="bush")
    for y in (2.2, 4.8):
        linear_light(b, 0.8, W - 0.8, y, mat="EMIT_ceiling", housing="metal_black")


# ===================================================================== daycare
HIP_KID_CHAIR = (0.0, 0.02, 0.28)


def _kid_chair(b, color):
    """Kid chair (sitter faces -Y), seat top 0.28."""
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box("oak_light", sx * 0.12 - 0.015, sy * 0.12 - 0.015, 0.0, sx * 0.12 + 0.015, sy * 0.12 + 0.015,
                  0.25, bevel=0.005, axes="z")
    b.box(color, -0.15, -0.15, 0.25, 0.15, 0.15, 0.28, bevel=0.012)
    b.box(color, -0.14, 0.115, 0.3, 0.14, 0.145, 0.52, bevel=0.014)
    for sx in (-1, 1):
        b.box("oak_light", sx * 0.12 - 0.012, 0.118, 0.28, sx * 0.12 + 0.012, 0.142, 0.32, bevel=0)


def _kid_table(b, color, w=1.2, d=0.6, h=0.5):
    b.box(color, -w / 2, -d / 2, h - 0.03, w / 2, d / 2, h, bevel=0.02, seg=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl("oak_light", sx * (w / 2 - 0.05), sy * (d / 2 - 0.05), 0.0, 0.025, h - 0.03, n=8)


def _cot(b, blanket):
    """Low nap cot along X."""
    for sy in (-1, 1):
        b.rod("metal_brushed", (-0.65, sy * 0.27, 0.1), (0.65, sy * 0.27, 0.1), 0.015, n=6)
        for sx in (-1, 1):
            b.box("metal_brushed", sx * 0.6 - 0.02, sy * 0.27 - 0.02, 0.0, sx * 0.6 + 0.02, sy * 0.27 + 0.02, 0.1,
                  bevel=0)
    b.box("dc_blue", -0.65, -0.27, 0.09, 0.65, 0.27, 0.11, bevel=0.008)
    b.box(blanket, -0.25, -0.28, 0.11, 0.62, 0.28, 0.15, bevel=0.02, seg=2)
    b.box("fabric_cream", -0.6, -0.2, 0.11, -0.32, 0.2, 0.18, bevel=0.03, seg=2)


def daycare(b):
    W = 16.0
    shell(b, W, floor="dc_floor", wall="paint_warm", back="dc_yellow", skirting="dc_mint")
    b.smooth_mats.update({"fabric_cream"})
    kid_cols = ("dc_coral", "dc_mint", "dc_blue", "dc_lilac", "dc_pink", "dc_yellow")

    # drop-off: sign-in counter, coat cubbies on the left wall; parents at the front
    b.box("plastic_white", 0.5, 2.2, 0.0, 2.4, 2.7, 0.95, bevel=0.015)
    b.box("dc_coral", 0.52, 2.17, 0.08, 2.38, 2.2, 0.88, bevel=0.008)
    b.box("oak_light", 0.45, 2.15, 0.95, 2.45, 2.75, 0.99, bevel=0.01)
    b.box("dc_mint", 1.7, 2.35, 0.99, 2.1, 2.6, 1.0, bevel=0)
    b.anchor("staff", 1.45, 3.15, 0, facing=0, tag="carer")
    b.anchor("stand", 1.1, 1.75, 0, facing=180, tag="parent")
    b.anchor("stand", 2.95, 1.5, 0, facing=-90, tag="parent")
    b.anchor("stand", 1.85, 1.3, 0, facing=180, tag="KID")
    for i in range(5):
        y = 3.8 + i * 0.6
        b.box("oak_light", WALL, y, 0.0, WALL + 0.35, y + 0.02, 1.3, bevel=0)
        b.box(kid_cols[i], WALL + 0.02, y + 0.06, 0.55, WALL + 0.3, y + 0.54, 0.95, bevel=0.03, seg=2)
        b.rod("metal_brushed", (WALL, y + 0.3, 1.15), (WALL + 0.12, y + 0.3, 1.15), 0.012, n=6)
    b.box("oak_light", WALL, 3.8, 1.3, WALL + 0.35, 6.82, 1.33, bevel=0.005)
    b.box("oak_light", WALL, 3.8, 0.0, WALL + 0.35, 6.82, 0.05, bevel=0)

    # two kid tables: 2 kids on the back side facing the camera, 1 at each end
    for (cx, cy, top) in ((4.6, 3.8, "dc_mint"), (7.0, 3.8, "dc_coral")):
        with b.at(cx, cy, 0):
            _kid_table(b, top)
        for k, sx in enumerate((-0.31, 0.31)):
            with b.at(cx + sx, cy + 0.42 - HIP_KID_CHAIR[1], 0):
                _kid_chair(b, kid_cols[(k + int(cx)) % 6])
                b.anchor("seat", *HIP_KID_CHAIR, tag="KID")
        for side in (-1, 1):
            with b.at(cx + side * 0.78, cy, 0, rz=-90 * side):
                _kid_chair(b, kid_cols[(side + 3 + int(cx)) % 6])
                b.anchor("seat", *HIP_KID_CHAIR, tag="KID")
        for i in range(3):
            b.box(kid_cols[(i + 2) % 6], cx - 0.4 + i * 0.3, cy - 0.12, 0.5, cx - 0.22 + i * 0.3, cy + 0.08, 0.505,
                  bevel=0)
        b.cyl("dc_blue", cx + 0.15, cy - 0.15, 0.5, 0.04, 0.09, n=8)
    b.anchor("staff", 5.8, 4.9, 0, facing=0, tag="carer")

    # toy cubbies along the back wall
    x0, x1 = 3.4, 8.4
    b.box("oak_light", x0, BACK - 0.4, 0.0, x1, BACK, 0.04, bevel=0)
    for z in (0.47, 0.92):
        b.box("oak_light", x0, BACK - 0.4, z - 0.03, x1, BACK, z, bevel=0.005, axes="x")
    for i in range(7):
        x = x0 + i * (x1 - x0) / 6
        b.box("oak_light", x - 0.015, BACK - 0.4, 0.0, x + 0.015, BACK, 0.92, bevel=0.004)
    for i in range(6):
        for k, z in enumerate((0.04, 0.47)):
            xa = x0 + i * (x1 - x0) / 6 + 0.06
            b.box(kid_cols[(i + 2 * k) % 6], xa, BACK - 0.36, z + 0.02, xa + 0.68, BACK - 0.05, z + 0.3,
                  bevel=0.02)
    b.anchor("stand", 7.6, 6.95, 0, facing=180, tag="KID")
    for i, x in enumerate((3.8, 5.0, 6.9, 7.9)):
        b.sphere(kid_cols[i], x, BACK - 0.2, 1.02, 0.09, u=10, v=6)
    b.box("dc_blue", 5.6, BACK - 0.3, 0.92, 6.1, BACK - 0.1, 1.18, bevel=0.03)
    # kids' drawings above the cubbies
    for i in range(7):
        x = 3.75 + i * 0.7
        z = 1.42 + 0.06 * (i % 2)
        b.box("prod_white", x - 0.21, BACK - 0.008, z, x + 0.21, BACK, z + 0.5, bevel=0)
        b.cyl(kid_cols[(i + 1) % 6], x - 0.04 + 0.05 * (i % 3), BACK - 0.012, z + 0.3, 0.09, 0.004, n=12, axis="y")
        b.box(kid_cols[(i + 3) % 6], x - 0.17, BACK - 0.012, z + 0.05, x + 0.17, BACK - 0.008, z + 0.12, bevel=0)

    # soft play: foam mats, blocks, rainbow on the wall
    for i in range(4):
        for j in range(3):
            x, y = 8.8 + i * 0.9, 2.4 + j * 0.9
            b.box(kid_cols[(i + j) % 6], x + 0.005, y + 0.005, 0.0, x + 0.895, y + 0.895, 0.04, bevel=0.012)
    b.prism("dc_coral", [(9.0, 0.04), (9.7, 0.04), (9.7, 0.08), (9.0, 0.46)], 4.6, 5.1, axis="y", bevel=0.02)
    b.cyl("dc_blue", 9.85, 4.85, 0.24, 0.2, 0.65, n=16, axis="x", bevel=0.03)
    # little slide: soft tower, steps on the right, chute down to the left
    b.box("dc_blue", 11.75, 4.45, 0.04, 12.35, 4.95, 0.8, bevel=0.04, seg=2)
    for i, h in enumerate((0.6, 0.4, 0.2)):
        b.box("dc_mint", 12.35 + i * 0.15, 4.5, 0.0, 12.5 + i * 0.15, 4.9, h, bevel=0.02)
    for y in (4.48, 4.92):
        b.rod("dc_coral", (11.78, y, 1.1), (12.32, y, 1.1), 0.02, n=6)
        for x in (11.78, 12.32):
            b.rod("dc_coral", (x, y, 0.8), (x, y, 1.1), 0.018, n=6)
    bed = [(10.55, 0.04), (10.8, 0.06), (11.75, 0.76), (11.75, 0.8), (10.8, 0.11), (10.55, 0.09)]
    b.prism("dc_yellow", bed, 4.5, 4.9, axis="y", bevel=0)
    side = [(10.55, 0.04), (10.8, 0.06), (11.75, 0.76), (11.75, 0.94), (10.8, 0.24), (10.55, 0.22)]
    for y0 in (4.47, 4.9):
        b.prism("dc_coral", side, y0, y0 + 0.03, axis="y", bevel=0)
    for (x, y, f) in ((9.35, 3.05, 20), (10.65, 2.95, 0), (11.95, 3.25, -30)):
        b.anchor("stand", x, y, 0.04, facing=f, tag="KID")
    b.anchor("staff", 10.15, 5.6, 0, facing=0, tag="carer")
    cxr, czr = 10.6, 1.35
    for i, mat in enumerate(("dc_coral", "dc_yellow", "dc_mint", "dc_blue")):
        ro = 1.25 - i * 0.17
        ri = ro - 0.15
        pts = [(cxr + ro * math.cos(math.pi * k / 16), czr + ro * math.sin(math.pi * k / 16)) for k in range(17)]
        pts += [(cxr + ri * math.cos(math.pi * k / 16), czr + ri * math.sin(math.pi * k / 16))
                for k in range(16, -1, -1)]
        b.prism(mat, pts, BACK - 0.012 - 0.002 * i, BACK, axis="y", bevel=0)

    # nap corner: cots, a soft rug, a bookshelf
    b.box("dc_lilac", 12.85, 5.0, 0.0, W - 0.15, BACK - 0.15, 0.018, bevel=0.006)
    for (x, y, k) in ((13.6, 5.65, 0), (15.1, 5.65, 1), (13.6, 6.95, 2), (15.1, 6.95, 3)):
        with b.at(x, y, 0.018):
            _cot(b, kid_cols[(k + 4) % 6])
    # night sky above the cots
    b.cyl("dc_blue", 14.35, BACK - 0.012, 2.3, 0.85, 0.012, n=32, axis="y")
    b.prism("prod_white", _crescent(14.15, 2.35, 0.36, 0.3, 0.15), BACK - 0.02, BACK - 0.012, axis="y", bevel=0)
    for (x, z, r) in ((14.75, 2.8, 0.1), (14.85, 2.05, 0.07), (13.85, 1.85, 0.06), (14.5, 1.7, 0.05)):
        b.prism("prod_white", _star(x, z, r, r * 0.45), BACK - 0.02, BACK - 0.012, axis="y", bevel=0)
    with b.at(W - WALL, 2.95, 0, rz=-90):
        _shelf_unit(b, -0.75, 0.75, -0.35, 0.0, 0.95, (0.45, 0.92), frame="oak_light")
        for i in range(9):
            b.box(kid_cols[i % 6], -0.65 + i * 0.15, -0.25, 0.45, -0.55 + i * 0.15, -0.05, 0.68 + 0.04 * (i % 3),
                  bevel=0.005)
    with b.at(W - 0.5, 4.3, 0):
        plant(b, h=1.3, pot_r=0.2, pot="pot_white", style="ficus")
    for x in (2.0, 5.8, 10.6, 14.2):
        for y in (2.0, 5.2):
            downlight(b, x, y, r=0.22, z=CEIL, mat="EMIT_warm", trim="plastic_white")
    for (x, shade) in ((4.6, "dc_pink"), (7.0, "dc_blue")):
        with b.at(x, 3.8, 0):
            pendant(b, drop=1.35, ceiling=CEIL, shade=shade, style="drum", r=0.3)
    _bunting(b, 2.3, WALL, W - WALL, [WALL, 4.05, 8.0, 11.95, W - WALL], cols=kid_cols)


# ===================================================================== spa
def _massage_table(b, x0, x1, y0, y1, top=0.75):
    """Massage table along X; open legs, so legs can hang over the front edge."""
    b.box("spa_linen", x0, y0, top - 0.09, x1, y1, top, bevel=0.04, seg=2)
    for x in (x0 + 0.1, x1 - 0.1):
        for y in (y0 + 0.08, y1 - 0.08):
            b.box("walnut", x - 0.03, y - 0.03, 0.0, x + 0.03, y + 0.03, top - 0.09, bevel=0.006)
        b.box("walnut", x - 0.025, y0 + 0.08, 0.15, x + 0.025, y1 - 0.08, 0.2, bevel=0.004)
    b.box("fabric_cream", x0 + 0.05, y0 + 0.08, top, x0 + 0.35, y1 - 0.08, top + 0.06, bevel=0.02, seg=2)


def _lounger(b, fabric="spa_linen", wood="walnut"):
    """Low relaxation chair with a reclined back, sitter faces -Y; hips (0, 0.02, 0.44)."""
    b.box(wood, -0.39, -0.33, 0.06, 0.39, 0.42, 0.3, bevel=0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(wood, sx * 0.33 - 0.03, sy * 0.33 - 0.03, 0.0, sx * 0.33 + 0.03, sy * 0.33 + 0.03, 0.06, bevel=0)
    b.box(fabric, -0.35, -0.33, 0.3, 0.35, 0.3, 0.44, bevel=0.05, seg=2)
    with b.at(0, 0.36, 0.3, rx=-16):
        b.box(fabric, -0.35, -0.08, 0.0, 0.35, 0.08, 0.78, bevel=0.06, seg=2)
    for sx in (-1, 1):
        b.box(wood, min(sx * 0.35, sx * 0.41), -0.3, 0.3, max(sx * 0.35, sx * 0.41), 0.36, 0.52, bevel=0.015)


HIP_LOUNGER = (0.0, 0.02, 0.44)


def spa(b):
    W = 16.0
    shell(b, W, floor="spa_floor", wall="paint_warm", back="spa_stone", ceiling="paint_warm", skirting="walnut")
    # warm cove light along the back wall
    b.box("walnut", WALL, BACK - 0.22, CEIL - 0.12, 8.5, BACK, CEIL, bevel=0.008, axes="x")
    b.box("EMIT_warm", WALL + 0.05, BACK - 0.2, CEIL - 0.128, 8.45, BACK - 0.08, CEIL - 0.12, bevel=0)

    # reception at the front left, product shelves, water wall
    b.box("spa_stone", 0.6, 2.2, 0.0, 2.9, 2.8, 0.98, bevel=0.02)
    _slats(b, "walnut", 0.62, 2.88, 2.16, 2.2, 0.06, 0.94, pitch=0.09, w=0.035)
    b.box("walnut", 0.55, 2.15, 0.98, 2.95, 2.85, 1.03, bevel=0.012)
    b.cyl("EMIT_warm", 0.85, 2.5, 1.03, 0.04, 0.08, n=10)
    b.cyl("EMIT_warm", 0.98, 2.42, 1.03, 0.035, 0.06, n=10)
    with b.at(2.2, 2.62, 1.03, rz=180):
        monitor(b, 0.32, 0.22, z=0.16)
    b.anchor("staff", 1.75, 3.25, 0, facing=0, tag="reception")
    for z in (1.0, 1.4, 1.8):
        b.box("walnut", WALL, 3.9, z - 0.03, WALL + 0.3, 5.7, z, bevel=0.006)
        for i in range(6):
            b.cyl(("ceramic", "spa_linen", "brass")[(i + int(z * 10)) % 3], WALL + 0.15, 4.05 + i * 0.28, z,
                  0.045, 0.1 + 0.03 * (i % 2), n=8)
    b.box("stone_dark", 1.2, BACK - 0.12, 0.0, 3.0, BACK, 2.7, bevel=0.01)
    rng = random.Random(11)
    z = 0.32
    row = 0
    while z < 2.62:
        hz = 0.07 + 0.05 * rng.random()
        x = 1.22 - 0.25 * (row % 2) * rng.random()
        while x < 2.98:
            x2 = min(2.98, x + 0.3 + 0.35 * rng.random())
            if x2 - max(x, 1.22) > 0.08:
                d = 0.03 + 0.04 * rng.random()
                b.box(("spa_stone", "stone_warm", "stone_dark")[rng.randrange(3)], max(x, 1.22), BACK - 0.12 - d,
                      z, x2 - 0.01, BACK - 0.12, min(z + hz, 2.68) - 0.008, bevel=0)
            x = x2
        z += hz
        row += 1
    b.box("spa_stone", 1.1, BACK - 0.55, 0.0, 3.1, BACK - 0.12, 0.3, bevel=0.03)
    b.box("EMIT_warm", 1.2, BACK - 0.24, 0.3, 3.0, BACK - 0.2, 0.31, bevel=0)
    for i in range(7):
        b.sphere("stone_light", 1.3 + i * 0.27, BACK - 0.38, 0.31, 0.08, u=8, v=5, scale=(1.2, 1, 0.5))
    with b.at(0.6, 7.2, 0):
        plant(b, h=1.7, pot_r=0.24, pot="pot_dark", style="blades")

    # relaxation lounge: four loungers facing the camera, tea table between the pairs
    b.box("rug", 3.7, 4.4, 0.01, 8.2, 6.2, 0.02, bevel=0.005)
    _slats(b, "walnut", 3.6, 8.4, BACK - 0.03, BACK, 0.12, CEIL - 0.13, pitch=0.13, w=0.045)
    for x in (4.3, 5.25, 6.85, 7.8):
        with b.at(x, 5.35, 0.02):
            _lounger(b)
            b.anchor("seat", *HIP_LOUNGER, tag="lounge")
    b.cyl("walnut", 6.05, 5.35, 0.02, 0.24, 0.42, n=16, r2=0.2, bevel=0.01)
    b.cyl("ceramic", 6.0, 5.3, 0.44, 0.05, 0.08, n=10)
    b.cyl("EMIT_warm", 6.12, 5.42, 0.44, 0.035, 0.06, n=10)
    for x in (3.9, 8.1):
        with b.at(x, 6.9, 0):
            plant(b, h=1.5, pot_r=0.22, pot="pot_dark", style="blades" if x < 5 else "ficus")
    with b.at(6.05, 5.35, 0):
        pendant(b, drop=1.6, ceiling=CEIL, shade="spa_linen", style="drum", r=0.3)

    # two treatment rooms behind frosted glass
    b.box("walnut", 8.5, 3.9, 0.0, 8.6, BACK, CEIL, bevel=0.01, axes="z")
    b.box("walnut", 12.2, 3.9, 0.0, 12.3, BACK, CEIL, bevel=0.01, axes="z")
    b.box("walnut", 8.6, 3.85, 2.4, W - WALL, 3.95, 2.5, bevel=0.01)
    b.box("GLASS_frosted_spa", 8.6, 3.895, 2.5, W - WALL, 3.905, CEIL, bevel=0)
    for x in (10.9, 14.6):
        b.box("walnut", x - 0.02, 3.88, 2.5, x + 0.02, 3.92, CEIL, bevel=0)
    for (xl, xr) in ((8.6, 12.2), (12.3, W - WALL)):
        c = (xl + xr) / 2
        _slats(b, "walnut", xl, c - 0.85, 3.87, 3.93, 0.0, 2.4, pitch=0.12, w=0.04)
        _slats(b, "walnut", c + 0.95, xr, 3.87, 3.93, 0.0, 2.4, pitch=0.12, w=0.04)
        for x0 in (c - 0.85, c + 0.75):
            for k in range(3):
                b.cyl("spa_linen", x0 + 0.035 + k * 0.065, 4.0 + 0.03 * (k % 2), 0.02, 0.04, 2.36, n=8)
        _massage_table(b, c - 0.95, c + 0.95, 5.5, 6.2)
        b.anchor("seat", c - 0.3, 5.62, 0.75, facing=0, tag="TREATMENT")
        b.anchor("staff", c + 0.6, 6.6, 0, facing=0, tag="therapist")
        b.box("walnut", xl + 0.3, BACK - 0.4, 0.0, xr - 0.3, BACK, 0.75, bevel=0.012)
        b.box("spa_stone", xl + 0.28, BACK - 0.42, 0.75, xr - 0.28, BACK, 0.79, bevel=0.008)
        for i in range(3):
            b.box("fabric_cream", xl + 0.5 + i * 0.32, BACK - 0.35, 0.79, xl + 0.78 + i * 0.32, BACK - 0.08,
                  0.87 + 0.04 * (i % 2), bevel=0.02)
        for i in range(3):
            b.cyl("EMIT_warm", xr - 0.9 + i * 0.18, BACK - 0.2, 0.79, 0.035, 0.06 + 0.03 * i, n=10)
        b.cyl("ceramic", xr - 0.45, BACK - 0.2, 0.79, 0.12, 0.08, n=14, r2=0.15)
        with b.at(c, 5.85, 0):
            pendant(b, drop=1.25, ceiling=CEIL, shade="spa_linen", style="drum", r=0.25)
        with b.at(xr - 0.4, 4.4, 0):
            plant(b, h=1.1, pot_r=0.18, pot="pot_dark", style="bush")
        b.cyl("walnut", xl + 0.55, 4.6, 0.0, 0.17, 0.45, n=14, bevel=0.01)
    for x in (2.0, 6.0):
        for y in (1.8, 4.2):
            downlight(b, x, y, z=CEIL, r=0.06, trim="brass")
    for x in (10.4, 14.1):
        downlight(b, x, 4.5, z=CEIL, r=0.06, trim="brass")


def medical_bay(b):
    """Medical Bay (4 tiles, 8 m): the tower's first-aid room with two medics on call. A treatment
    couch behind a curtain rail, a response bag and defibrillator by the door, an oxygen cylinder,
    a carry chair and a stretcher trolley, a sink and supply shelves, and a desk."""
    W = 8.0
    shell(b, W, floor="clinic_floor", wall="paint_white", skirting="clinic_blue")
    # green cross on the back wall (a generic first-aid sign)
    b.box("EMIT_sign_green", 3.65, BACK - 0.03, 2.0, 4.05, BACK, 2.8, bevel=0.01)
    b.box("EMIT_sign_green", 3.45, BACK - 0.03, 2.2, 4.25, BACK, 2.6, bevel=0.01)
    # treatment couch on the left, with a curtain on a ceiling rail around it
    _exam_bed(b, 0.6, 2.6, BACK - 1.6, BACK - 0.9)
    b.box("metal_brushed", 0.3, BACK - 2.25, CEIL - 0.08, 3.0, BACK - 2.2, CEIL - 0.04, bevel=0)
    b.box("metal_brushed", 2.95, BACK - 2.25, CEIL - 0.08, 3.0, BACK - 0.1, CEIL - 0.04, bevel=0)
    for k in range(6):                                       # gathered curtain folds, pulled back to the wall
        y = BACK - 2.2 + k * 0.09
        b.box("clinic_blue", 2.9, y, 0.3, 2.98, y + 0.07, CEIL - 0.1, bevel=0.01)
    # monitor on a stand by the couch, an oxygen cylinder
    b.rod("metal_brushed", (2.85, BACK - 0.6, 0.0), (2.85, BACK - 0.6, 1.5), 0.02, n=6)
    b.box("screen_bezel", 2.7, BACK - 0.7, 1.5, 3.0, BACK - 0.5, 1.75, bevel=0.01)
    b.box("EMIT_screen", 2.72, BACK - 0.71, 1.53, 2.98, BACK - 0.7, 1.72, bevel=0)
    b.cyl("prod_white", 0.45, BACK - 0.4, 0.0, 0.11, 1.0, n=12)
    b.sphere("prod_white", 0.45, BACK - 0.4, 1.0, 0.11, u=12, v=6)
    b.cyl("metal_dark", 0.45, BACK - 0.4, 1.1, 0.03, 0.1, n=6)
    # sink and supply shelves on the back wall, right of the cross
    b.box("plastic_white", 4.6, BACK - 0.6, 0.0, 5.8, BACK - 0.02, 0.88, bevel=0.01)
    b.box("ceramic", 4.55, BACK - 0.65, 0.88, 5.85, BACK - 0.02, 0.92, bevel=0.01)
    b.box("metal_brushed", 4.85, BACK - 0.55, 0.86, 5.25, BACK - 0.2, 0.92, bevel=0.005)
    b.rod("metal_brushed", (5.05, BACK - 0.08, 0.92), (5.05, BACK - 0.3, 1.15), 0.015, n=6)
    _shelf_unit(b, 6.0, 7.6, BACK - 0.35, BACK - 0.02, 2.0, (0.4, 0.9, 1.4, 1.9), frame="plastic_white")
    for z in (0.4, 0.9, 1.4):
        for i in range(5):
            b.box(("clinic_blue", "plastic_white", "prod_green", "prod_white", "prod_red")[(i + int(z * 10)) % 5],
                  6.08 + i * 0.3, BACK - 0.3, z, 6.32 + i * 0.3, BACK - 0.06, z + 0.26, bevel=0.01)
    # stretcher trolley in the middle, ready to go
    b.box("metal_brushed", 3.4, 3.2, 0.62, 5.4, 3.85, 0.66, bevel=0.01)
    b.box("spa_linen", 3.45, 3.25, 0.66, 5.35, 3.8, 0.74, bevel=0.03)
    b.box("spa_linen", 3.5, 3.3, 0.74, 3.85, 3.75, 0.82, bevel=0.03)                     # pillow
    for x in (3.5, 5.3):
        for y in (3.28, 3.77):
            b.rod("metal_brushed", (x, y, 0.1), (x, y, 0.62), 0.015, n=5)
            b.cyl("metal_black", x - 0.04, y, 0.05, 0.05, 0.08, n=8, axis="x")
    # by the door (front right): the defibrillator cabinet and the response bag, a carry chair
    b.box("prod_green", W - WALL - 0.12, 1.2, 1.2, W - WALL, 1.6, 1.65, bevel=0.01)
    b.box("prod_white", W - WALL - 0.125, 1.32, 1.35, W - WALL - 0.12, 1.48, 1.5, bevel=0)
    b.box("prod_red", W - WALL - 0.7, 2.1, 0.0, W - WALL - 0.2, 2.45, 0.35, bevel=0.04)
    b.box("prod_white", W - WALL - 0.5, 2.09, 0.12, W - WALL - 0.4, 2.1, 0.24, bevel=0)
    with b.at(W - WALL - 0.55, 3.2, 0, rz=-90):
        _wheelchair(b)
    # a desk with a computer on the left, near the front
    b.box("plastic_white", 0.4, 1.4, 0.72, 2.2, 2.1, 0.76, bevel=0.008)
    for x in (0.45, 2.1):
        b.box("metal_brushed", x, 1.45, 0.0, x + 0.05, 2.05, 0.72, bevel=0)
    with b.at(1.3, 1.95, 0.76, rz=180):
        monitor(b, 0.45, 0.28, z=0.18)
    with b.at(1.3, 1.6, 0.76):
        keyboard(b)
    for y in (2.4, 5.4):
        linear_light(b, 0.6, W - 0.6, y)
    # the two medics: one at the stretcher, one by the response bag
    b.anchor("staff", 4.4, 2.6, 0, facing=0, tag="trolley")
    b.anchor("staff", W - WALL - 1.2, 2.0, 0, facing=0, tag="bag")
