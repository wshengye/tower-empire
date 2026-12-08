"""Structure rooms (data/structure.ts): what keeps a tall tower steady.

outrigger: a storey-high steel truss across the back of the room, chunky yellow
    members in two X-braced bays with bolted gusset plates, risers threaded
    through it, a safety rail in front and an inspection walkway.
wind_damper: a huge polished steel ball hung from a ceiling frame on cables,
    hydraulic dampers holding it from the floor, a painted safety ring and a
    railing around it, and a monitoring desk showing the sway.

Same conventions as rooms.py: Blender axes, x in [0, W], y in [0, 8] going back
from the open front, z up, no front wall. A stand anchor marks where an
engineer checks things.
"""

import math

from . import materials
from .rooms import BACK, CEIL, WALL, linear_light, shell
from .rooms_utility import _cable_tray, _hazard_line, _sign

R = materials.register
R("truss_yellow", "#D9A92E", 0.45, metal=0.55)
R("gusset_dark", "#5A5346", 0.5, metal=0.6)
R("damper_steel", "#D6B676", 0.2, metal=0.95)
R("EMIT_sway", "#60E0B0", 0.4, emit="#60E0B0", strength=3.0)


def _beam(b, mat, x0, z0, x1, z1, t, y0, y1, bevel=0.012):
    """A straight member of square-ish section between two points in an XZ plane."""
    dx, dz = x1 - x0, z1 - z0
    L = math.hypot(dx, dz)
    nx, nz = -dz / L * t / 2, dx / L * t / 2
    pts = [(x0 + nx, z0 + nz), (x1 + nx, z1 + nz), (x1 - nx, z1 - nz), (x0 - nx, z0 - nz)]
    b.prism(mat, pts, y0, y1, axis="y", bevel=bevel)


def _gusset(b, cx, cz, y, s=0.42):
    """A bolted plate where members meet, on the truss's front face."""
    b.box("gusset_dark", cx - s, y - 0.03, cz - s, cx + s, y, cz + s, bevel=0.006)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            if i == 0 and j == 0:
                continue
            b.cyl("metal_brushed", cx + i * s * 0.62, y - 0.03, cz + j * s * 0.62, 0.035, 0.04, n=6, axis="y")


# =====================================================================
# Outrigger Truss (4 tiles, 8 m)
# =====================================================================
def outrigger(b):
    W = 8.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", back="concrete", ceiling="concrete", skirting="metal_black")
    y0, y1 = 4.3, 4.9            # the truss's depth
    t = 0.36                     # member size
    lo, hi = 0.0, CEIL           # chords sit on the slab and under the ceiling
    posts = ((WALL, WALL + t), (W / 2 - t / 2, W / 2 + t / 2), (W - WALL - t, W - WALL))
    # chords (with hazard stripes along the bottom one)
    b.box("truss_yellow", WALL, y0, lo, W - WALL, y1, lo + t, bevel=0.015)
    b.box("truss_yellow", WALL, y0, hi - t, W - WALL, y1, hi, bevel=0.015)
    for k in range(int((W - 2 * WALL) / 0.5)):
        if k % 2:
            x = WALL + k * 0.5
            b.poly("metal_black", [(x, y0 - 0.005, lo + 0.05), (x + 0.25, y0 - 0.005, lo + 0.05), (x + 0.45, y0 - 0.005, lo + t - 0.05), (x + 0.2, y0 - 0.005, lo + t - 0.05)])
    # posts at each end and in the middle
    for xa, xb in posts:
        b.box("truss_yellow", xa, y0, lo + t, xb, y1, hi - t, bevel=0.015)
    # X-bracing in each bay
    bays = ((posts[0][1], posts[1][0]), (posts[1][1], posts[2][0]))
    for a, c in bays:
        _beam(b, "truss_yellow", a, lo + t, c, hi - t, t * 0.85, y0 + 0.06, y1 - 0.06)
        _beam(b, "truss_yellow", a, hi - t, c, lo + t, t * 0.85, y0 + 0.06, y1 - 0.06)
    # gusset plates where the members meet
    for xa, xb in posts:
        x = min(max((xa + xb) / 2, WALL + 0.45), W - WALL - 0.45)
        _gusset(b, x, lo + t + 0.25, y0)
        _gusset(b, x, hi - t - 0.25, y0)
    for a, c in bays:
        _gusset(b, (a + c) / 2, (lo + hi) / 2, y0, s=0.32)
    # risers threaded behind the truss: water (blue), sprinklers (red), and a big grey duct
    for x, mat, r in ((1.0, "pipe_blue", 0.11), (1.4, "pipe_red", 0.08), (1.75, "pipe_blue", 0.07)):
        b.cyl(mat, x, 6.9, 0.0, r, CEIL, n=12)
        b.cyl("metal_dark", x, 6.9, 1.2, r + 0.025, 0.06, n=12)
    b.box("switch_grey", 5.6, 6.4, 0.0, 6.9, 7.6, CEIL, bevel=0.02)
    for z in (0.8, 1.8, 2.8):
        b.box("metal_dark", 5.58, 6.38, z, 6.92, 7.62, z + 0.05, bevel=0)
    # a safety rail in front of the truss, with a gate post and a sign
    ry = 3.5
    for x in (0.5, 2.3, 4.1, 5.9, 7.5):
        b.cyl("tactile_yellow", x, ry, 0.0, 0.04, 1.05, n=8)
    for z in (0.55, 1.05):
        b.rod("tactile_yellow", (0.5, ry, z), (7.5, ry, z), 0.03, n=8)
    _sign(b, 4.1, ry - 0.05, 0.8)
    # an inspection walkway marked out at the front, and the load-reading box
    _hazard_line(b, 0.4, W - 0.4, 3.2)
    b.box("switch_grey", 6.6, 3.52, 0.9, 7.3, 3.65, 1.5, bevel=0.01)
    b.box("EMIT_sway", 6.7, 3.5, 1.1, 7.2, 3.52, 1.35, bevel=0)
    _cable_tray(b, 0.6, W - 0.6, 2.4, CEIL - 0.3)
    for y in (1.4, 6.2):
        linear_light(b, 0.8, W - 0.8, y)
    b.anchor("stand", 6.0, 2.8, 0.0, facing=180, tag="check")


# =====================================================================
# Wind Damper (6 tiles, 12 m)
# =====================================================================
def wind_damper(b):
    W = 12.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", back="concrete", ceiling="concrete", skirting="metal_black")
    cx, cy, r = 5.4, 4.7, 1.32
    cz = r + 0.32
    # the painted safety ring on the floor
    b.cyl("tactile_yellow", cx, cy, 0.0, 2.75, 0.006, n=40)
    b.cyl("concrete_floor", cx, cy, 0.0, 2.55, 0.009, n=40)
    # a bumper ring the ball would hit if it swung too far
    for k in range(10):
        a = k / 10 * math.tau
        b.boxc("metal_black", cx + math.cos(a) * 1.85, cy + math.sin(a) * 1.85, 0.12, 0.5, 0.5, 0.24)
    # the frame under the ceiling it hangs from
    fx0, fx1, fy0, fy1 = cx - 2.2, cx + 2.2, cy - 2.0, cy + 2.0
    for y in (fy0, fy1):
        b.box("metal_dark", fx0, y - 0.15, CEIL - 0.35, fx1, y + 0.15, CEIL, bevel=0.01)
    for x in (fx0, fx1):
        b.box("metal_dark", x - 0.15, fy0, CEIL - 0.35, x + 0.15, fy1, CEIL, bevel=0.01)
    # the ball, its collar, and the cables up to the frame
    b.sphere("damper_steel", cx, cy, cz, r, u=28, v=18)
    b.cyl("metal_dark", cx, cy, cz - 0.08, r * 1.005, 0.16, n=28)
    for k in range(8):
        a = (k + 0.5) / 8 * math.tau
        top = (cx + math.cos(a) * r * 0.6, cy + math.sin(a) * r * 0.6, cz + r * 0.8)
        up = (cx + math.cos(a) * 2.0, cy + math.sin(a) * 1.8, CEIL - 0.35)
        b.rod("metal_black", top, up, 0.03, n=6)
        b.cyl("metal_brushed", top[0], top[1], top[2] - 0.04, 0.07, 0.1, n=8)
    # hydraulic dampers from the collar out to brackets on the floor
    for k in range(4):
        a = (k + 0.5) / 4 * math.tau
        ca, sa = math.cos(a), math.sin(a)
        p0 = (cx + ca * r, cy + sa * r, cz)
        p2 = (cx + ca * 2.45, cy + sa * 2.2, 0.35)
        pm = tuple(p0[i] + (p2[i] - p0[i]) * 0.45 for i in range(3))
        b.rod("metal_brushed", p0, pm, 0.045, n=8)
        b.rod("pipe_red", pm, p2, 0.11, n=10)
        b.boxc("metal_dark", p2[0], p2[1], 0.17, 0.4, 0.4, 0.34)
    # the railing around it
    rr = 2.95
    posts = [(cx + math.cos(k / 14 * math.tau) * rr, cy + math.sin(k / 14 * math.tau) * rr * 0.95) for k in range(14)]
    posts = [p for p in posts if 0.25 < p[1] < BACK - 0.2]
    for (x, y) in posts:
        b.cyl("tactile_yellow", x, y, 0.0, 0.04, 1.05, n=8)
    for z in (0.55, 1.05):
        for i in range(len(posts)):
            pa, pb = posts[i], posts[(i + 1) % len(posts)]
            if math.hypot(pa[0] - pb[0], pa[1] - pb[1]) < 1.6:
                b.rod("tactile_yellow", (pa[0], pa[1], z), (pb[0], pb[1], z), 0.03, n=6)
    # the monitoring desk: a sway trace on the screen
    dx0, dx1 = 9.3, W - WALL - 0.4
    b.box("switch_grey", dx0, 5.9, 0.0, dx1, 6.6, 0.95, bevel=0.02)
    b.box("screen_bezel", dx0 + 0.3, 6.25, 0.95, dx1 - 0.3, 6.35, 1.75, bevel=0.01)
    b.box("EMIT_sway", dx0 + 0.36, 6.24, 1.0, dx1 - 0.36, 6.25, 1.7, bevel=0)
    b.box("EMIT_led_green", dx0 + 0.2, 5.89, 0.75, dx0 + 0.3, 5.9, 0.82, bevel=0)
    b.box("switch_grey", W - WALL - 0.7, BACK - 0.5, 0.0, W - WALL - 0.05, BACK - 0.05, 2.2, bevel=0.015)
    _sign(b, 9.6, BACK - 0.01, 2.4)
    _cable_tray(b, 8.6, W - 0.5, BACK - 0.6, CEIL - 0.35)
    for y in (1.3, 7.2):
        linear_light(b, 0.6, W - 0.6, y)
    b.anchor("stand", 10.3, 5.2, 0.0, facing=180, tag="check")
