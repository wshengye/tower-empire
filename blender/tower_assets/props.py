"""Reusable furniture and fixtures.

Every function builds at the local origin of the Builder's transform stack:
origin on the floor at the item's centre, front facing -Y. Place items with
`with b.at(x, y, z, rz=deg): props.thing(b)`.
"""

import math

from mathutils import Vector


# ----------------------------------------------------------------- seating
# Where a seated person's hips go on each seat, in the seat's local frame
# (sitter faces -Y): (x, y, seat-surface z). The game poses a sitter with an
# upright torso (back of the body ~0.14 m behind the hips), thighs 0.43 m
# forward and shins hanging straight down from the knee, so the hips sit just
# in front of the backrest AND far enough forward that the shins clear the
# seat front. On deep lounge seats that second rule wins (people perch).
HIP_OFFICE_CHAIR = (0.0, 0.035, 0.525)   # back post starts at y 0.18
HIP_SIDE_CHAIR = (0.0, 0.04, 0.49)
HIP_ARMCHAIR = (0.0, -0.045, 0.52)


def hip_stool(h=0.46):
    return (0.0, 0.0, h)


def sofa_hips(w=2.3, d=0.92, seats=3):
    """Hip points on each sofa seat cushion (see sofa())."""
    cw = (w - 0.36) / seats
    y = -d / 2 + 0.355          # shins clear the sofa front (-d/2)
    return [(-w / 2 + 0.18 + (i + 0.5) * cw, y, 0.55) for i in range(seats)]


def office_chair(b, fabric="fabric_charcoal", frame="metal_black"):
    for i in range(5):
        with b.at(rz=90 + 72 * i):
            b.box(frame, 0.0, -0.018, 0.04, 0.31, 0.018, 0.075, bevel=0.008, axes="x")
            b.box("rubber", 0.27, -0.022, 0.0, 0.32, 0.022, 0.045, bevel=0)
    b.cyl("metal_brushed", 0, 0, 0.07, 0.028, 0.36, n=8)
    b.box("plastic_dark", -0.21, -0.2, 0.42, 0.21, 0.2, 0.45, bevel=0.01, axes="xy")
    b.box(fabric, -0.245, -0.235, 0.445, 0.245, 0.225, 0.525, bevel=0.03, seg=2)
    b.box(frame, -0.02, 0.18, 0.44, 0.02, 0.27, 0.62, bevel=0.008)
    with b.at(0, 0.25, 0.58, rx=-9):
        b.box(fabric, -0.22, -0.035, 0.0, 0.22, 0.035, 0.52, bevel=0.03, seg=2)
    for sx in (-1, 1):
        b.box(frame, sx * 0.235 - 0.012, -0.02, 0.45, sx * 0.235 + 0.012, 0.04, 0.66, bevel=0.006)
        b.box("plastic_dark", sx * 0.235 - 0.03, -0.12, 0.66, sx * 0.235 + 0.03, 0.12, 0.69, bevel=0.012)


def side_chair(b, seat="fabric_blue", frame="metal_black", wood=None):
    """Simple dining/meeting chair; seat at 0.46 m."""
    legs = wood or frame
    r = 0.016 if wood is None else 0.02
    for sx in (-1, 1):
        for sy in (-1, 1):
            top = 0.44
            b.rod(legs, (sx * 0.19, sy * 0.19, 0.0), (sx * 0.2, sy * 0.2, top), r, n=6)
    b.box(seat, -0.23, -0.23, 0.43, 0.23, 0.23, 0.49, bevel=0.025)
    with b.at(0, 0.215, 0.5, rx=-6):
        b.box(seat, -0.22, -0.025, 0.0, 0.22, 0.025, 0.42, bevel=0.02)
    for sx in (-1, 1):
        b.rod(legs, (sx * 0.2, 0.2, 0.44), (sx * 0.2, 0.25, 0.92), r * 0.9, n=6)


def bar_stool(b, seat="leather_tan", frame="metal_black", h=0.76):
    b.cyl(seat, 0, 0, h - 0.06, 0.19, 0.07, n=16, bevel=0.025, seg=2)
    for i in range(4):
        a = math.radians(45 + 90 * i)
        b.rod(frame, (0.08 * math.cos(a), 0.08 * math.sin(a), h - 0.06),
              (0.2 * math.cos(a), 0.2 * math.sin(a), 0.0), 0.013, n=6)
    b.cyl(frame, 0, 0, 0.27, 0.17, 0.02, n=12, r2=0.17)
    b.cyl("rubber", 0, 0, 0.27, 0.165, 0.022, n=12)


def low_stool(b, seat="oak", frame="metal_black", h=0.46):
    b.cyl(seat, 0, 0, h - 0.04, 0.17, 0.04, n=14, bevel=0.012)
    for i in range(3):
        a = math.radians(90 + 120 * i)
        b.rod(frame, (0.07 * math.cos(a), 0.07 * math.sin(a), h - 0.04),
              (0.17 * math.cos(a), 0.17 * math.sin(a), 0.0), 0.012, n=6)


def sofa(b, w=2.3, d=0.92, fabric="fabric_grey", legs="walnut", seats=3):
    b.box(fabric, -w / 2, -d / 2, 0.1, w / 2, d / 2, 0.42, bevel=0.03, seg=2)
    cw = (w - 0.36) / seats
    for i in range(seats):
        x0 = -w / 2 + 0.18 + i * cw
        b.box(fabric, x0 + 0.005, -d / 2 + 0.02, 0.42, x0 + cw - 0.005, d / 2 - 0.2, 0.55, bevel=0.045, seg=2)
        b.box(fabric, x0 + 0.01, d / 2 - 0.24, 0.42, x0 + cw - 0.01, d / 2 - 0.05, 0.86, bevel=0.06, seg=2)
    b.box(fabric, -w / 2, d / 2 - 0.18, 0.1, w / 2, d / 2, 0.8, bevel=0.03, seg=2)
    for sx in (-1, 1):
        b.box(fabric, sx * w / 2 - 0.18 * (sx > 0), -d / 2, 0.1,
              sx * w / 2 + 0.18 * (sx < 0), d / 2, 0.64, bevel=0.04, seg=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl(legs, sx * (w / 2 - 0.08), sy * (d / 2 - 0.08), 0.0, 0.025, 0.1, n=8, r2=0.018)


def armchair(b, fabric="fabric_mustard", legs="walnut"):
    b.box(fabric, -0.42, -0.4, 0.14, 0.42, 0.4, 0.42, bevel=0.035, seg=2)
    b.box(fabric, -0.3, -0.38, 0.42, 0.3, 0.2, 0.52, bevel=0.04, seg=2)
    with b.at(0, 0.3, 0.38, rx=-10):
        b.box(fabric, -0.42, -0.1, 0.0, 0.42, 0.1, 0.55, bevel=0.05, seg=2)
    for sx in (-1, 1):
        b.box(fabric, sx * 0.36 - 0.06, -0.4, 0.14, sx * 0.36 + 0.06, 0.38, 0.66, bevel=0.04, seg=2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.rod(legs, (sx * 0.33, sy * 0.31, 0.15), (sx * 0.37, sy * 0.35, 0.0), 0.02, n=6)


def bench_seat(b, w=1.6, d=0.4, top="oak", frame="metal_black", h=0.45):
    b.box(top, -w / 2, -d / 2, h - 0.045, w / 2, d / 2, h, bevel=0.01, seg=1)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.15)
        b.box(frame, x - 0.02, -d / 2 + 0.03, 0.0, x + 0.02, d / 2 - 0.03, 0.03, bevel=0.005)
        b.box(frame, x - 0.02, -0.02, 0.03, x + 0.02, 0.02, h - 0.045, bevel=0.005)


# ------------------------------------------------------------------ tables
def desk(b, w=1.5, d=0.75, top="oak", frame="metal_black", h=0.74):
    b.box(top, -w / 2, -d / 2, h - 0.025, w / 2, d / 2, h, bevel=0.008)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.06)
        b.box(frame, x - 0.025, -d / 2 + 0.05, 0.0, x + 0.025, d / 2 - 0.05, 0.03, bevel=0.006)
        b.box(frame, x - 0.02, -0.03, 0.03, x + 0.02, 0.03, h - 0.025, bevel=0.006)
    b.box(frame, -w / 2 + 0.06, -0.015, h - 0.1, w / 2 - 0.06, 0.015, h - 0.025, bevel=0.005)


def monitor(b, w=0.6, h=0.36, z=0.95):
    """Screen faces -Y."""
    b.box("screen_bezel", -w / 2, -0.012, z, w / 2, 0.012, z + h, bevel=0.006)
    b.box("EMIT_screen", -w / 2 + 0.015, -0.016, z + 0.015, w / 2 - 0.015, -0.011, z + h - 0.03, bevel=0)
    b.box("screen_bezel", -0.03, 0.012, z - 0.17, 0.03, 0.04, z + h * 0.5, bevel=0.005)
    b.box("screen_bezel", -0.11, -0.06, z - 0.2, 0.11, 0.1, z - 0.188, bevel=0.004)


def keyboard(b):
    b.box("plastic_white", -0.21, -0.065, 0.0, 0.21, 0.065, 0.015, bevel=0.004)


def round_table(b, r=0.36, h=0.74, top="marble", frame="metal_black"):
    b.cyl(top, 0, 0, h - 0.03, r, 0.03, n=20, bevel=0.008)
    b.cyl(frame, 0, 0, 0.02, 0.03, h - 0.05, n=8)
    b.cyl(frame, 0, 0, 0.0, 0.22, 0.025, n=16, bevel=0.006)


def dining_table(b, w=1.3, d=0.8, h=0.75, top="walnut", frame="metal_black"):
    b.box(top, -w / 2, -d / 2, h - 0.035, w / 2, d / 2, h, bevel=0.012)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(frame, sx * (w / 2 - 0.07) - 0.025, sy * (d / 2 - 0.07) - 0.025, 0.0,
                  sx * (w / 2 - 0.07) + 0.025, sy * (d / 2 - 0.07) + 0.025, h - 0.035, bevel=0.006, axes="z")


def coffee_table(b, w=1.1, d=0.6, h=0.4, top="walnut", frame="metal_black"):
    b.box(top, -w / 2, -d / 2, h - 0.04, w / 2, d / 2, h, bevel=0.015)
    b.box(top, -w / 2 + 0.05, -d / 2 + 0.05, 0.12, w / 2 - 0.05, d / 2 - 0.05, 0.14, bevel=0.006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(frame, sx * (w / 2 - 0.05) - 0.015, sy * (d / 2 - 0.05) - 0.015, 0,
                  sx * (w / 2 - 0.05) + 0.015, sy * (d / 2 - 0.05) + 0.015, h - 0.04, bevel=0)


# ------------------------------------------------------------------ plants
def plant(b, h=1.3, pot_r=0.22, pot="pot_white", leaf="plant", style="ficus"):
    ph = pot_r * 1.6
    b.cyl(pot, 0, 0, 0, pot_r * 0.82, ph, n=12, r2=pot_r, bevel=0.01)
    b.cyl("soil", 0, 0, ph - 0.03, pot_r * 0.93, 0.02, n=12)
    rng = b.rng
    if style == "ficus":
        b.rod("bark", (0, 0, ph - 0.05), (0.02, 0.01, h * 0.62), 0.02, n=5)
        blobs = [(0.0, 0.0, h * 0.8, 0.31), (0.13, 0.05, h * 0.6, 0.23),
                 (-0.12, -0.05, h * 0.66, 0.23)]
        for (x, y, z, r) in blobs:
            k = r * h / 1.3
            b.ico(leaf, x, y, z, k, jitter=0.18, scale=(1, 1, 0.85))
    elif style == "blades":
        n = 9
        for i in range(n):
            a = 2 * math.pi * i / n + rng.uniform(-0.2, 0.2)
            tilt = rng.uniform(6, 16)
            L = h - ph + rng.uniform(-0.15, 0.1)
            with b.at(0.05 * math.cos(a), 0.05 * math.sin(a), ph - 0.04, rz=math.degrees(a) + 90, rx=tilt):
                b.loft(leaf, [
                    [(-0.035, 0, 0.0), (0, 0.012, 0.0), (0.035, 0, 0.0), (0, -0.012, 0.0)],
                    [(-0.05, 0, L * 0.5), (0, 0.012, L * 0.5), (0.05, 0, L * 0.5), (0, -0.012, L * 0.5)],
                    [(-0.002, 0, L), (0, 0.002, L), (0.002, 0, L), (0, -0.002, L)],
                ], cap0=True, cap1=True)
    else:  # bush
        for i in range(2):
            a = math.pi * i
            b.ico(leaf, 0.07 * math.cos(a), 0.03 * math.sin(a), ph + 0.12 + 0.07 * i,
                  pot_r * 0.95, jitter=0.15, scale=(1, 1, 0.8))


def planter_box(b, w, d, h=0.5, box="concrete_dark", leaf="plant", n=3):
    b.box(box, -w / 2, -d / 2, 0, w / 2, d / 2, h, bevel=0.02)
    b.box("soil", -w / 2 + 0.04, -d / 2 + 0.04, h - 0.04, w / 2 - 0.04, d / 2 - 0.04, h - 0.01, bevel=0)
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        r = min(d * 0.55, w / n * 0.6)
        b.ico(leaf, x, 0, h + r * 0.55, r, jitter=0.2, scale=(1.1, 1, 0.8))


# ----------------------------------------------------------------- lights
def pendant(b, drop=0.9, ceiling=3.66, shade="metal_black", bulb="EMIT_warm", style="cone", r=0.18):
    """Hanging lamp centred at the local origin; hangs `drop` from the ceiling."""
    zb = ceiling - drop
    b.cyl(shade, 0, 0, ceiling - 0.03, 0.05, 0.03, n=10)
    b.rod("metal_black", (0, 0, zb + 0.15), (0, 0, ceiling - 0.03), 0.004, n=4, caps=False)
    if style == "cone":
        b.cyl(shade, 0, 0, zb, r, 0.2, n=16, r2=0.035)
        b.cyl(bulb, 0, 0, zb - 0.006, r * 0.82, 0.01, n=16)
    elif style == "globe":
        b.sphere(bulb, 0, 0, zb, r * 0.8, u=12, v=8)
        b.cyl(shade, 0, 0, zb + r * 0.65, 0.05, 0.08, n=10)
    elif style == "drum":
        b.cyl(shade, 0, 0, zb, r, 0.16, n=16, caps=False)
        b.cyl(shade, 0, 0, zb + 0.15, r, 0.01, n=16)
        b.cyl(bulb, 0, 0, zb + 0.005, r * 0.95, 0.01, n=16)


def downlight(b, x, y, r=0.08, z=3.66, mat="EMIT_warm", trim="metal_brushed"):
    b.cyl(trim, x, y, z - 0.006, r + 0.015, 0.006, n=12)
    b.cyl(mat, x, y, z - 0.01, r, 0.006, n=12)


def ceiling_panel(b, x, y, w=1.2, d=0.6, z=3.66, mat="EMIT_ceiling", trim="metal_brushed"):
    b.box(trim, x - w / 2 - 0.02, y - d / 2 - 0.02, z - 0.012, x + w / 2 + 0.02, y + d / 2 + 0.02, z, bevel=0)
    b.box(mat, x - w / 2, y - d / 2, z - 0.02, x + w / 2, y + d / 2, z - 0.012, bevel=0)


def table_lamp(b, z=0.0):
    b.cyl("brass", 0, 0, z, 0.07, 0.02, n=10)
    b.cyl("brass", 0, 0, z + 0.02, 0.01, 0.3, n=6)
    b.cyl("EMIT_warm", 0, 0, z + 0.28, 0.13, 0.2, n=14, r2=0.1)


def floor_lamp(b):
    b.cyl("metal_black", 0, 0, 0, 0.16, 0.025, n=14, bevel=0.006)
    b.cyl("metal_black", 0, 0, 0.025, 0.012, 1.35, n=6)
    b.cyl("EMIT_warm", 0, 0, 1.35, 0.2, 0.28, n=16, r2=0.16)


# --------------------------------------------------------------- storage
def cabinet(b, w, d, h, body="plastic_white", top=None, doors=2, handle="metal_brushed", gap=0.004):
    """Floor cabinet with door seams; front faces -Y."""
    b.box(body, -w / 2, -d / 2 + 0.02, 0.0, w / 2, d / 2, 0.08, bevel=0)
    dw = w / doors
    for i in range(doors):
        x0 = -w / 2 + i * dw
        b.box(body, x0 + gap, -d / 2, 0.08, x0 + dw - gap, d / 2, h - (0.03 if top else 0), bevel=0.006)
        hx = x0 + dw - 0.06 if i % 2 == 0 else x0 + 0.06
        b.box(handle, hx - 0.008, -d / 2 - 0.025, h * 0.55, hx + 0.008, -d / 2, h * 0.55 + min(0.3, h * 0.3), bevel=0.003)
    if top:
        b.box(top, -w / 2 - 0.01, -d / 2 - 0.02, h - 0.03, w / 2 + 0.01, d / 2, h, bevel=0.006)


def tv(b, w=1.5, h=0.86, z=1.2):
    """Wall TV, screen facing -Y, back at y=0."""
    b.box("screen_bezel", -w / 2, -0.045, z, w / 2, 0.0, z + h, bevel=0.008)
    b.box("EMIT_screen", -w / 2 + 0.02, -0.05, z + 0.02, w / 2 - 0.02, -0.044, z + h - 0.02, bevel=0)


def wall_art(b, w=0.9, h=0.6, z=1.5, frame="metal_black", art="paint_terracotta", art2="fabric_mustard"):
    """Framed abstract print on a wall (back at y=0, facing -Y)."""
    b.box(frame, -w / 2, -0.03, z, w / 2, 0.0, z + h, bevel=0.005)
    b.box("paint_white", -w / 2 + 0.03, -0.034, z + 0.03, w / 2 - 0.03, -0.03, z + h - 0.03, bevel=0)
    b.box(art, -w / 2 + 0.08, -0.038, z + 0.08, w * 0.1, -0.034, z + h - 0.08, bevel=0)
    b.box(art2, w * 0.1, -0.038, z + 0.08, w / 2 - 0.08, -0.034, z + h * 0.5, bevel=0)


def bottle(b, x, y, z, mat, h=0.3, r=0.04):
    b.cyl(mat, x, y, z, r, h * 0.65, n=6)
    b.cyl(mat, x, y, z + h * 0.65, r, h * 0.35, n=6, r2=r * 0.3)


def railing_post_line(b, mat, pts, r=0.02, n=6):
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod(mat, p0, p1, r, n=n)


def clip_poly(poly, xmin, xmax, zmin, zmax):
    """Sutherland-Hodgman clip of a 2D polygon to a rectangle."""
    def clip(pts, inside, inter):
        out = []
        for i in range(len(pts)):
            cur, prev = pts[i], pts[i - 1]
            if inside(cur):
                if not inside(prev):
                    out.append(inter(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(inter(prev, cur))
        return out

    def ix(x):
        return lambda p, q: (x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]))

    def iz(z):
        return lambda p, q: (p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]), z)

    pts = list(poly)
    for inside, inter in ((lambda p: p[0] >= xmin, ix(xmin)), (lambda p: p[0] <= xmax, ix(xmax)),
                          (lambda p: p[1] >= zmin, iz(zmin)), (lambda p: p[1] <= zmax, iz(zmax))):
        if not pts:
            break
        pts = clip(pts, inside, inter)
    # drop near-duplicates
    res = []
    for p in pts:
        if not res or (abs(p[0] - res[-1][0]) > 1e-6 or abs(p[1] - res[-1][1]) > 1e-6):
            res.append(p)
    if len(res) > 1 and abs(res[0][0] - res[-1][0]) < 1e-6 and abs(res[0][1] - res[-1][1]) < 1e-6:
        res.pop()
    return res
