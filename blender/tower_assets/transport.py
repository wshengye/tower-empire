"""Transport pieces: elevator shaft/doors/cabins, stairs, escalator."""

import math

from . import materials
from .props import clip_poly

D = 8.0


# =====================================================================
# Elevator shaft: one floor, 4 W x 8 D x 4 H, stacks every 4 m
# =====================================================================
def elevator_shaft(b):
    W, H = 4.0, 4.0
    # nothing that touches z = 0 or z = 4 is bevelled across those planes,
    # so stacked copies meet without seams
    b.box("concrete", 0.0, 0.0, 0.0, 0.2, D, H, bevel=0.015, axes="z")
    b.box("concrete", W - 0.2, 0.0, 0.0, W, D, H, bevel=0.015, axes="z")
    b.box("concrete_dark", 0.2, 7.8, 0.0, W - 0.2, D, H, bevel=0)
    # slab-edge bands at the game's floor-slab height (z 3.7 - 4.0)
    # (kept 5 mm clear of z = 4 so only continuous parts touch the stacking plane)
    b.box("concrete", 0.2, 7.74, 3.7, W - 0.2, 7.8, H - 0.005, bevel=0.01, axes="x")
    b.box("concrete", 0.2, 0.0, 3.7, 0.26, 7.74, H - 0.005, bevel=0.01, axes="y")
    b.box("concrete", W - 0.26, 0.0, 3.7, W - 0.2, 7.74, H - 0.005, bevel=0.01, axes="y")
    # car guide rails (T-section) at mid cabin depth
    ry = 2.75
    for side in (-1, 1):
        xw = 0.2 if side < 0 else W - 0.2
        s = -side  # direction into the shaft
        fx0, fx1 = sorted((xw, xw + s * 0.04))
        bx0, bx1 = sorted((xw + s * 0.04, xw + s * 0.17))
        b.box("steel_rail", fx0, ry - 0.08, 0.0, fx1, ry + 0.08, H, bevel=0.006, axes="z")
        b.box("steel_rail", bx0, ry - 0.016, 0.0, bx1, ry + 0.016, H, bevel=0.006, axes="z")
        for z in (1.0, 3.0):
            b.box("metal_dark", fx0 - 0.0, ry - 0.14, z - 0.08, fx1, ry + 0.14, z + 0.08, bevel=0.008)
            for dy in (-0.1, 0.1):
                b.cyl("metal_brushed", fx0 if side > 0 else fx1, ry + dy, z, 0.018, 0.03 * s, n=6, axis="x")
        # guide lights + vertical LED line on the front edge of the shaft wall
        gx0, gx1 = sorted((xw, xw + s * 0.06))
        for y in (0.7, 7.1):
            b.box("metal_dark", gx0, y - 0.09, 1.86, gx1, y + 0.09, 2.14, bevel=0.01)
            ex0, ex1 = sorted((xw + s * 0.06, xw + s * 0.07))
            b.box("EMIT_guide", ex0, y - 0.06, 1.89, ex1, y + 0.06, 2.11, bevel=0)
        lx0, lx1 = sorted((xw, xw + s * 0.015))
        b.box("EMIT_strip", lx0, 0.05, 0.0, lx1, 0.1, H, bevel=0)
    # counterweight rails + ropes behind the cabin space
    for x in (1.45, 2.55):
        b.box("steel_rail", x - 0.03, 6.3, 0.0, x + 0.03, 6.46, H, bevel=0.005, axes="z")
        b.box("steel_rail", x - 0.012 + (0.04 if x < 2 else -0.04), 6.35, 0.0,
              x + 0.012 + (0.04 if x < 2 else -0.04), 6.41, H, bevel=0)
        for z in (1.0, 3.0):
            b.box("metal_dark", x - 0.05, 6.46, z - 0.06, x + 0.05, 7.8, z + 0.06, bevel=0.008)
    for k in range(4):
        x = 1.86 + k * 0.09
        b.cyl("metal_dark", x, 6.6, 0.0, 0.011, H, n=6, caps=False)
    # maintenance ladder on the back wall (rung pitch 0.4 repeats every 4 m)
    for x in (3.2, 3.6):
        b.box("metal_brushed", x - 0.02, 7.62, 0.0, x + 0.02, 7.66, H, bevel=0)
    for k in range(10):
        z = 0.2 + 0.4 * k
        b.cyl("metal_brushed", 3.18, 7.64, z, 0.012, 0.44, n=6, axis="x")
    # cable tray down the right wall
    b.box("metal_brushed", W - 0.32, 7.2, 0.0, W - 0.2, 7.5, H, bevel=0)


# =====================================================================
# Elevator doors (landing), stacked on the shaft at served floors
# =====================================================================
def elevator_doors(b):
    yf = 0.86          # front face of the portal
    yb = 1.0           # back face, = front of the cabin space
    xo0, xo1 = 0.86, 3.14
    zo = 2.26
    # stone portal
    b.box("stone_dark", 0.55, yf, 0.0, 0.82, yb, 2.6, bevel=0.012)
    b.box("stone_dark", 3.18, yf, 0.0, 3.45, yb, 2.6, bevel=0.012)
    b.box("stone_dark", 0.82, yf, 2.3, 3.18, yb, 2.6, bevel=0.012, axes="xy")
    # brushed metal frame and sill
    b.box("metal_brushed", 0.82, yf - 0.01, 0.0, xo0, yb - 0.02, 2.3, bevel=0.004)
    b.box("metal_brushed", xo1, yf - 0.01, 0.0, 3.18, yb - 0.02, 2.3, bevel=0.004)
    b.box("metal_brushed", 0.82, yf - 0.01, zo, 3.18, yb - 0.02, 2.3, bevel=0.004)
    b.box("metal_brushed", 0.82, yf - 0.02, 0.0, 3.18, yb, 0.015, bevel=0.003)
    # two sliding leaves, meeting in the middle
    mid = (xo0 + xo1) / 2
    for (x0, x1) in ((xo0, mid - 0.004), (mid + 0.004, xo1)):
        b.box("metal_brushed", x0, 0.9, 0.015, x1, 0.94, zo, bevel=0.006)
        b.box("metal_dark", x0 + 0.02, 0.897, 1.0, x1 - 0.02, 0.9, 1.03, bevel=0)
    # floor indicator above the doors
    b.box("screen_bezel", 1.55, yf - 0.012, 2.36, 2.45, yf, 2.54, bevel=0.005)
    b.box("EMIT_indicator", 1.58, yf - 0.016, 2.39, 2.42, yf - 0.012, 2.51, bevel=0)
    for (cx, up) in ((1.7, True), (2.3, False)):
        z0, z1 = (2.415, 2.485) if up else (2.485, 2.415)
        b.poly("screen_bezel", [(cx - 0.045, yf - 0.018, z0), (cx + 0.045, yf - 0.018, z0),
                                (cx, yf - 0.018, z1)][::1 if up else -1])
    b.box("screen_bezel", 1.9, yf - 0.018, 2.42, 2.1, yf - 0.016, 2.48, bevel=0)
    # call buttons on the right jamb
    b.box("metal_brushed", 3.26, yf - 0.012, 1.0, 3.37, yf, 1.32, bevel=0.004)
    for z in (1.1, 1.22):
        b.cyl("EMIT_indicator", 3.315, yf - 0.018, z, 0.022, 0.006, n=10, axis="y")


# =====================================================================
# Elevator cabins: 3.2 W x 3.5 D x 2.8 H, origin bottom-centre of the
# open front edge
# =====================================================================
def _cabin(b, express):
    frame = "metal_dark" if express else "metal_brushed"
    accent = "gold" if express else "metal_brushed"
    floor = "marble" if express else "stone_dark"
    hw, dp, hc = 1.6, 3.5, 2.8
    b.box(frame, -hw, 0.0, 0.0, hw, dp, 0.1, bevel=0.012)
    b.box(floor, -hw + 0.06, 0.03, 0.1, hw - 0.06, dp - 0.06, 0.115, bevel=0.004)
    if express:
        b.box("gold", -hw + 0.06, 0.03, 0.115, hw - 0.06, 0.08, 0.12, bevel=0)
    b.box(frame, -hw, 0.0, hc - 0.1, hw, dp, hc, bevel=0.012)
    b.box(frame, -hw, 0.0, hc - 0.28, hw, 0.08, hc - 0.1, bevel=0.01)          # front header
    b.box("metal_brushed" if not express else "metal_black", -hw + 0.08, 0.08, hc - 0.115, hw - 0.08, dp - 0.08,
          hc - 0.1, bevel=0)
    b.box("EMIT_cabin", -hw + 0.3, 0.35, hc - 0.13, hw - 0.3, dp - 0.35, hc - 0.115, bevel=0)
    if express:
        b.box("gold", -hw + 0.26, 0.31, hc - 0.125, hw - 0.26, 0.35, hc - 0.115, bevel=0)
        b.box("gold", -hw + 0.26, dp - 0.35, hc - 0.125, hw - 0.26, dp - 0.31, hc - 0.115, bevel=0)
    # posts
    for x in (-hw + 0.04, hw - 0.04):
        for y in (0.04, dp / 2, dp - 0.04):
            b.box(frame, x - 0.04, y - 0.04, 0.1, x + 0.04, y + 0.04, hc - 0.1, bevel=0.01)
    b.box(frame, -0.04, dp - 0.08, 0.1, 0.04, dp, hc - 0.1, bevel=0.01)
    # glass sides and back
    for x in (-hw + 0.04, hw - 0.04):
        for (y0, y1) in ((0.08, dp / 2 - 0.04), (dp / 2 + 0.04, dp - 0.08)):
            b.box("GLASS_cabin", x - 0.008, y0, 0.3, x + 0.008, y1, hc - 0.1, bevel=0)
    for (x0, x1) in ((-hw + 0.08, -0.04), (0.04, hw - 0.08)):
        b.box("GLASS_cabin", x0, dp - 0.048, 0.3, x1, dp - 0.032, hc - 0.1, bevel=0)
    # kick plates
    b.box(accent, -hw + 0.0, 0.08, 0.1, -hw + 0.08, dp - 0.08, 0.3, bevel=0.006)
    b.box(accent, hw - 0.08, 0.08, 0.1, hw, dp - 0.08, 0.3, bevel=0.006)
    b.box(accent, -hw + 0.08, dp - 0.08, 0.1, hw - 0.08, dp, 0.3, bevel=0.006)
    # handrails
    rail = "gold" if express else "chrome"
    z = 0.95
    yi = dp - 0.16
    pts = [(-hw + 0.16, 0.35, z), (-hw + 0.16, yi, z), (hw - 0.16, yi, z), (hw - 0.16, 0.35, z)]
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod(rail, p0, p1, 0.02, n=8)
    for p in pts:
        b.sphere(rail, *p, 0.022, u=8, v=5)
    for (x, y, dx, dy) in ((-hw + 0.16, 0.9, -1, 0), (-hw + 0.16, 2.6, -1, 0), (hw - 0.16, 0.9, 1, 0),
                           (hw - 0.16, 2.6, 1, 0), (-0.8, yi, 0, 1), (0.8, yi, 0, 1)):
        b.rod(rail, (x, y, z), (x + dx * 0.11, y + dy * 0.11, z), 0.01, n=6)
    # control panel on the front-right post
    b.box(frame, hw - 0.3, 0.06, 0.95, hw - 0.1, 0.1, 1.6, bevel=0.006)
    for k in range(6):
        zz = 1.08 + k * 0.08
        b.cyl("EMIT_cabin", hw - 0.2, 0.1, zz, 0.014, 0.006, n=8, axis="y")
    if express:
        for x in (-hw + 0.04, hw - 0.04):
            for y in (0.04, dp / 2, dp - 0.04):
                b.box("gold", x - 0.042, y - 0.042, 1.4, x + 0.042, y + 0.042, 1.43, bevel=0)
        b.box("gold", -hw, -0.002, hc - 0.2, hw, 0.0, hc - 0.18, bevel=0)


def elevator_cabin(b):
    _cabin(b, express=False)


def elevator_cabin_express(b):
    materials.override("EMIT_cabin", strength=5.0, emit="#FFF3E0")
    _cabin(b, express=True)


def elevator_cabin_service(b):
    """A plain freight car for staff: steel walls hung with blue padding, timber bumper
    rails, a ribbed steel floor with a hazard-striped sill, and a caged work light."""
    materials.override("EMIT_cabin", strength=3.5, emit="#E8F4FF")
    hw, dp, hc = 1.6, 3.5, 2.8
    t = 0.04
    # floor: base frame, ribbed steel plate, yellow/black sill at the doors
    b.box("metal_dark", -hw, 0.0, 0.0, hw, dp, 0.1, bevel=0.012)
    b.box("metal_brushed", -hw + 0.06, 0.03, 0.1, hw - 0.06, dp - 0.06, 0.112, bevel=0)
    y = 0.4
    while y < dp - 0.2:
        b.box("metal_frame", -hw + 0.12, y, 0.112, hw - 0.12, y + 0.04, 0.12, bevel=0)
        y += 0.28
    n = 10
    seg = (2 * hw - 0.12) / n
    for k in range(n):
        x0 = -hw + 0.06 + k * seg
        b.box("paint_yellow" if k % 2 == 0 else "metal_black", x0, 0.03, 0.112, x0 + seg, 0.2, 0.122, bevel=0)
    # roof and front header
    b.box("metal_dark", -hw, 0.0, hc - 0.1, hw, dp, hc, bevel=0.012)
    b.box("metal_dark", -hw, 0.0, hc - 0.3, hw, 0.08, hc - 0.1, bevel=0.01)
    b.box("paint_yellow", -hw + 0.1, -0.004, hc - 0.26, hw - 0.1, 0.0, hc - 0.2, bevel=0)
    b.box("metal_frame", -hw + 0.06, 0.08, hc - 0.115, hw - 0.06, dp - 0.06, hc - 0.1, bevel=0)
    # solid steel side and back walls
    for sx in (-1, 1):
        x0 = sx * hw - (t if sx > 0 else 0)
        b.box("metal_brushed", x0, 0.08, 0.1, x0 + t, dp, hc - 0.1, bevel=0)
    b.box("metal_brushed", -hw + t, dp - t, 0.1, hw - t, dp, hc - 0.1, bevel=0)
    # front corner posts
    for x in (-hw + 0.05, hw - 0.05):
        b.box("metal_dark", x - 0.05, 0.0, 0.1, x + 0.05, 0.1, hc - 0.1, bevel=0.01)
    # quilted blue pads hung from a top rail: three per side, three across the back
    pz0, pz1 = 0.5, 2.38
    inset = 0.025
    for sx in (-1, 1):
        xw = sx * (hw - t)
        xi = xw - sx * inset
        b.box("metal_frame", min(xw, xi) - 0.005, 0.2, pz1 + 0.04, max(xw, xi) + 0.005, dp - 0.12, pz1 + 0.08, bevel=0)
        for (y0, y1) in ((0.24, 1.26), (1.3, 2.32), (2.36, dp - 0.14)):
            b.box("fabric_blue", min(xw, xi), y0, pz0, max(xw, xi), y1, pz1, bevel=0.01)
            for zz in (0.97, 1.44, 1.91):
                b.box("fabric_charcoal", min(xi, xi - sx * 0.006), y0 + 0.03, zz - 0.008, max(xi, xi - sx * 0.006), y1 - 0.03, zz + 0.008, bevel=0)
            for hy in (y0 + 0.15, y1 - 0.15):
                b.cyl("chrome", xi - sx * 0.02, hy, pz1 + 0.05, 0.016, 0.04, n=6, axis="x")
    yb = dp - t
    b.box("metal_frame", -hw + 0.12, yb - 0.035, pz1 + 0.04, hw - 0.12, yb, pz1 + 0.08, bevel=0)
    for (x0, x1) in ((-hw + 0.1, -0.53), (-0.49, 0.49), (0.53, hw - 0.1)):
        b.box("fabric_blue", x0, yb - inset, pz0, x1, yb, pz1, bevel=0.01)
        for zz in (0.97, 1.44, 1.91):
            b.box("fabric_charcoal", x0 + 0.03, yb - inset - 0.006, zz - 0.008, x1 - 0.03, yb - inset, zz + 0.008, bevel=0)
    # timber bumper rails: a kick board low down and a rail at trolley height
    for (z0, z1) in ((0.14, 0.42), (0.98, 1.1)):
        d = 0.05
        for sx in (-1, 1):
            xw = sx * (hw - t)
            b.box("wood_dark", min(xw, xw - sx * d), 0.14, z0, max(xw, xw - sx * d), dp - t - d, z1, bevel=0.008)
        b.box("wood_dark", -hw + t + d, dp - t - d, z0, hw - t - d, dp - t, z1, bevel=0.008)
    # caged work light
    b.box("metal_dark", -0.7, 1.25, hc - 0.16, 0.7, 2.25, hc - 0.115, bevel=0.005)
    b.box("EMIT_cabin", -0.62, 1.33, hc - 0.18, 0.62, 2.17, hc - 0.16, bevel=0)
    for k in range(5):
        xx = -0.6 + k * 0.3
        b.rod("metal_dark", (xx, 1.3, hc - 0.165), (xx, 2.2, hc - 0.165), 0.008, n=5)
    b.rod("metal_dark", (-0.66, 1.75, hc - 0.21), (0.66, 1.75, hc - 0.21), 0.008, n=5)
    # control panel on the front-right post, with a key switch
    b.box("metal_dark", hw - 0.34, 0.08, 0.95, hw - 0.12, 0.12, 1.7, bevel=0.006)
    for k in range(6):
        b.cyl("EMIT_cabin", hw - 0.23, 0.12, 1.1 + k * 0.08, 0.016, 0.006, n=8, axis="y")
    b.cyl("paint_yellow", hw - 0.23, 0.12, 1.6, 0.022, 0.01, n=8, axis="y")
    # capacity plate by the doors
    b.box("paint_white", -hw + 0.14, 0.08, 1.55, -hw + 0.42, 0.095, 1.72, bevel=0.003)


# =====================================================================
# Stairs: 2 tiles, 4 m W x 8 m D, rising 4 m left to right
# =====================================================================
def _room_back(b, W):
    b.box("stone_light", 0.0, 0.0, 0.0, W, 7.85, 0.01, bevel=0)
    b.box("paint_white", 0.0, 7.85, 0.0, W, D, 3.7, bevel=0)
    b.box("paint_charcoal", 0.0, 7.835, 0.01, W, 7.85, 0.09, bevel=0.003, axes="x")


def stairs(b):
    W, H = 4.0, 4.0
    _room_back(b, W)
    n = 20
    rise = H / n
    x_start, going = 0.2, 0.19
    y0, y1 = 0.45, 1.95
    pitch = rise / going

    def nose(x):
        return (x - x_start) * pitch

    # treads and risers
    for k in range(1, n):
        xa = x_start + (k - 1) * going
        z = k * rise
        b.box("oak", xa - 0.02, y0 + 0.04, z - 0.05, xa + going, y1 - 0.04, z, bevel=0.008, seg=1)
        b.box("metal_dark", xa - 0.012, y0 + 0.06, z - rise, xa, y1 - 0.06, z - 0.05, bevel=0)
    xl = x_start + (n - 1) * going
    b.box("oak", xl - 0.02, y0 + 0.04, H - 0.05, W, y1 - 0.04, H, bevel=0.008, axes="yz")
    b.box("metal_dark", xl - 0.012, y0 + 0.06, H - rise, xl, y1 - 0.06, H - 0.05, bevel=0)
    # stringers (clipped to the 4 x 4 frame)
    band = [(-1.0, nose(-1.0) - 0.42), (6.0, nose(6.0) - 0.42), (6.0, nose(6.0) + 0.06), (-1.0, nose(-1.0) + 0.06)]
    poly = clip_poly(band, 0.0, W, 0.0, H)
    for (ya, yb) in ((y0, y0 + 0.04), (y1 - 0.04, y1)):
        b.prism("metal_dark", poly, ya, yb, axis="y", bevel=0.008)
    # glass balustrades on both sides, in panels, top clipped at z = 4
    gx = [0.0, 1.0, 2.0, 3.0, 3.6]
    for (yg, yr) in ((y0 - 0.01, y0 - 0.03), (y1 + 0.01, y1 + 0.03)):
        for xa, xb in zip(gx[:-1], gx[1:]):
            pp = [(xa + 0.01, nose(xa + 0.01) + 0.08), (xb - 0.01, nose(xb - 0.01) + 0.08),
                  (xb - 0.01, nose(xb - 0.01) + 0.92), (xa + 0.01, nose(xa + 0.01) + 0.92)]
            pp = clip_poly(pp, 0.0, W, 0.0, H - 0.03)
            if len(pp) >= 3:
                b.prism("GLASS_rail", pp, yg - 0.006, yg + 0.006, axis="y", bevel=0)
            for xc in (xa + 0.12, xb - 0.12):
                if nose(xc) + 0.15 < H:
                    b.box("metal_brushed", xc - 0.015, yg - 0.02, nose(xc) - 0.02, xc + 0.015, yg + 0.02,
                          nose(xc) + 0.16, bevel=0.004)
        # handrail along the pitch, ending where it meets the upper floor
        xe = x_start + (H - 0.03 - 0.95) / pitch
        b.rod("metal_brushed", (0.03, yg, nose(0.03) + 0.95), (xe, yg, H - 0.03), 0.022, n=8)
    b.box("metal_brushed", 0.0, y0 - 0.05, 0.0, 0.25, y1 + 0.05, 0.012, bevel=0.003)


# =====================================================================
# Escalator: 3 tiles, 6 m W x 1.6 m D, rising 4 m left to right. It runs in the
# front atrium over the walkway, in front of the shopfronts (building depth),
# so it has no floor or back wall of its own: the shop behind shows through.
# =====================================================================
def escalator(b):
    W, H = 6.0, 4.0
    xa, xb = 0.5, 5.5            # foot / head of the incline
    slope = H / (xb - xa)
    y0, y1 = 0.0, 1.6

    def line(x):
        return min(H, max(0.0, (x - xa) * slope))

    def offset_poly(dz0, dz1, x0=-0.5, x1=6.5, steps=None):
        xs = [x0, xa, xb, x1]
        top = [(x, line(x) + dz1) for x in xs]
        bot = [(x, line(x) + dz0) for x in reversed(xs)]
        return top + bot

    # truss cladding (brushed side panels)
    depth = 0.75
    clad = [(0.0, 0.0), (xa + depth / slope, 0.0), (xb, H - depth), (W, H - depth), (W, H),
            (xb - 0.1 / slope, H), (xa, 0.12), (0.0, 0.12)]
    clad = clip_poly(clad, 0.0, W, 0.0, H)
    for (ya, yb_) in ((y0, y0 + 0.04), (y1 - 0.04, y1)):
        b.prism("metal_brushed", clad, ya, yb_, axis="y", bevel=0.01)
    b.prism("metal_brushed", clip_poly(clad, 0.0, W, 0.0, H - 0.31), y0 + 0.04, y1 - 0.04, axis="y", bevel=0)
    # upper landing block, flush with the next floor
    b.box("metal_brushed", xb - 0.02, y0, H - 0.3, W, y1, H, bevel=0.006, axes="y")
    # deck / skirt tops
    deck = clip_poly(offset_poly(0.08, 0.14), 0.0, W, 0.0, H)
    for (ya, yb_) in ((y0, y0 + 0.2), (y1 - 0.2, y1)):
        b.prism("metal_brushed", deck, ya, yb_, axis="y", bevel=0.006)
    # LED strip along the handrail base (inner edge of each deck)
    strip = clip_poly(offset_poly(0.14, 0.155), 0.0, W, 0.0, H)
    for (ya, yb_) in ((y0 + 0.17, y0 + 0.19), (y1 - 0.19, y1 - 0.17)):
        b.prism("EMIT_strip", strip, ya, yb_, axis="y", bevel=0)
    outer = clip_poly(offset_poly(0.095, 0.125), 0.0, W, 0.0, H - 0.31)
    b.prism("EMIT_strip", outer, y0 - 0.004, y0 + 0.001, axis="y", bevel=0)
    b.prism("EMIT_strip", outer, y1 - 0.001, y1 + 0.004, axis="y", bevel=0)
    # steps (sawtooth) between the skirts
    nst = 13
    run = (xb - xa) / nst
    rise = run * slope
    # one prism per step keeps every cap convex
    ys0, ys1 = y0 + 0.2, y1 - 0.2
    b.box("metal_dark", 0.0, ys0, 0.0, xa, ys1, 0.004, bevel=0)
    for k in range(nst):
        x = xa + k * run
        zt = (k + 1) * rise
        pp = [(x, zt - rise - 0.12 if k else 0.0), (x + run, zt - 0.12 if k < nst - 1 else zt - rise),
              (x + run, zt), (x, zt)]
        pp = clip_poly(pp, 0.0, W, 0.0, H)
        b.prism("metal_dark", pp, ys0, ys1, axis="y", bevel=0)
        b.box("paint_yellow", x, ys0, zt - 0.004, x + 0.04, ys1, zt + 0.002, bevel=0)
        b.box("paint_yellow", x, ys0, zt, x + run, ys0 + 0.03, zt + 0.002, bevel=0)
        b.box("paint_yellow", x, ys1 - 0.03, zt, x + run, ys1, zt + 0.002, bevel=0)
    # comb plates at the landings
    b.box("metal_brushed", 0.0, ys0, 0.0, xa, ys1, 0.012, bevel=0.003)
    b.box("paint_yellow", xb, ys0, H - 0.004, xb + 0.05, ys1, H, bevel=0)
    # glass balustrade panels and the black handrail
    for yg in (y0 + 0.1, y1 - 0.1):
        gp = clip_poly(offset_poly(0.14, 0.95), 0.08, W, 0.0, H - 0.02)
        b.prism("GLASS_rail", gp, yg - 0.008, yg + 0.008, axis="y", bevel=0)
        # handrail: newel arc at the foot, then along the pitch until it meets z = 4
        r = 0.42
        cxn, czn = 0.46, 0.55
        pts = [(cxn + r * math.cos(math.radians(a)), czn + r * math.sin(math.radians(a)))
               for a in range(-90, -271, -30)]
        pts.append((xa, line(xa) + 0.97))
        xe = xa + (H - 0.04 - 0.97) / slope
        pts.append((xe, H - 0.04))
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.rod("rubber", (p0[0], yg, p0[1]), (p1[0], yg, p1[1]), 0.035, n=8)
        for p in pts[1:-1]:
            b.sphere("rubber", p[0], yg, p[1], 0.035, u=8, v=5)
