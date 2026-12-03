"""Milestone 5 future transit: maglev shaft and cabin, drone port, drone, cargo hub.

    maglev_shaft  one floor (4 m) of a twin ropeless shaft, 8 m W x 8 m D, origin
                  front-bottom-left like elevator_shaft. Left shaft (cabin centred at
                  x = 2) runs up, right shaft (x = 6) runs down; cabin space in each:
                  x centre +-1.6, y 1.0 - 4.5 (same as the elevator). Linear-motor
                  stator rails on the shaft walls, cyan accent light, and a glass front
                  (side lites and a transom with direction chevrons) around a landing
                  opening in each 4 m half that takes a stock elevator_doors at x 0 / 4.
                  Stacks every 4 m like elevator_shaft.
    maglev_cabin  3.2 W x 3.5 D x 2.8 H pod, origin bottom-centre of the open front edge
                  (same as elevator_cabin): rounded two-tone shell, side windows, a
                  glowing front ring, guide shoes instead of cables. Floor top at 0.12 m.
    drone_port    (10 tiles) air-taxi terminal: a glazed lounge with back-to-back seats,
                  a departures board and a gate desk on the left; an open-air deck on the
                  right with a raised landing pad (markings on its top surface, pad top
                  0.15 m, centre x 14.3, y 4.0), edge lights, a charger and a windsock.
    drone         passenger air taxi, ~4.1 m across, four ducted rotors, a cabin for
                  four; long axis along X (nose +X), origin bottom-centre (skids at z 0).
                  TINT_paint body like the car.
    cargo_hub     (8 tiles) automated basement sorting hub: pneumatic tube receivers,
                  a conveyor with a sorting robot arm, chutes into bins, an AGV, crates
                  and a tote rack, an operator console and a packing table.

Anchor tags: drone_port  seat waiting, stand view, stand queue, staff gate, staff crew
             cargo_hub   staff operator, staff sorter, staff loader
"""

import math

from . import materials
from .props import plant
from .rooms import BACK, CEIL, D, H, ROOM_ALIAS, WALL, linear_light, shell
from .rooms_destinations import _counter, _day_view, _hanging_sign, _robot_arm
from .rooms_homes import downlights

R = materials.register
R("tf_shaft", "#30353C", 0.45, metal=0.3)        # graphite composite shaft lining
R("tf_shaft_panel", "#454B54", 0.4, metal=0.3)
R("tf_stator", "#1C1F24", 0.3, metal=0.7)        # linear-motor rails
R("GLASS_tf_front", "#86BCC8", 0.05, alpha=0.26)
R("EMIT_tf_cyan", "#BDF2F8", 0.3, emit="#4FE8FF", strength=3.5)
R("tf_pod_shell", "#E9ECEE", 0.25, metal=0.2)    # pearl white pod
R("tf_pod_trim", "#262A30", 0.3, metal=0.4)
R("tf_pod_inner", "#F2F2EF", 0.5)
R("GLASS_tf_pod", "#CFE9F0", 0.05, alpha=0.3)
R("EMIT_tf_cabin", "#EEF6F8", 0.4, emit="#E8FAFF", strength=3.0)
R("GLASS_tf_rotor", "#D7DEE3", 0.05, alpha=0.25)
R("tf_carbon", "#26292D", 0.35, metal=0.3)
R("EMIT_tf_red", "#B5302A", 0.3, emit="#FF3A2E", strength=4.0)
R("EMIT_tf_green", "#3CA35A", 0.3, emit="#3CFF78", strength=4.0)
R("tf_deck", "#4B5057", 0.85)
R("tf_pad", "#3A3E44", 0.8)
R("tf_mark_yellow", "#E6B92E", 0.6)
R("tf_mark_white", "#EEEEEA", 0.6)
R("tf_windsock", "#E2672E", 0.8)
R("tf_capsule", "#E58A2E", 0.35, metal=0.3)
R("GLASS_tf_tube", "#D4ECEF", 0.05, alpha=0.3)
R("tf_bin_blue", "#2F6DB5", 0.5)
R("tf_bin_green", "#3E9A5C", 0.5)


# =====================================================================
# Maglev shaft: one floor of two side-by-side ropeless shafts, 8 W x 8 D x 4 H
# =====================================================================
MAG_W, MAG_H = 8.0, 4.0
MAG_GLASS_Y = 0.84        # glass front with the landing doors (cabin space starts at y 1.0)


def maglev_shaft(b):
    W, Hs = MAG_W, MAG_H
    # Anything touching z = 0 or z = 4 runs the full height without bevels across
    # those planes, so stacked copies join without seams (verify checks this).
    b.box("tf_shaft", 0.0, 0.0, 0.0, 0.2, D, Hs, bevel=0.015, axes="z")
    b.box("tf_shaft", W - 0.2, 0.0, 0.0, W, D, Hs, bevel=0.015, axes="z")
    b.box("tf_shaft", 3.85, 0.0, 0.0, 4.15, D, Hs, bevel=0.015, axes="z")
    b.box("tf_shaft_panel", 0.2, 7.8, 0.0, W - 0.2, D, Hs, bevel=0)
    # slab-edge bands at the game's floor-slab height (kept 5 mm clear of z = 4)
    for (x0, x1) in ((0.2, 3.85), (4.15, W - 0.2)):
        b.box("concrete", x0, 7.74, 3.7, x1, 7.8, Hs - 0.005, bevel=0.01, axes="x")
    for x0, s in ((0.2, 1), (3.85, -1), (4.15, 1), (W - 0.2, -1)):
        xa, xb = sorted((x0, x0 + s * 0.06))
        b.box("concrete", xa, MAG_GLASS_Y + 0.1, 3.7, xb, 7.74, Hs - 0.005, bevel=0.01, axes="y")
    for shaft, (xw0, xw1) in enumerate(((0.2, 3.85), (4.15, W - 0.2))):
        xc = (xw0 + xw1) / 2 + (0.025 if shaft == 0 else -0.025)   # = 2.0 and 6.0
        # linear-motor stators on both side walls at mid cabin depth, with a cyan core
        ry = 2.75
        for xw, s in ((xw0, 1), (xw1, -1)):
            xa, xb = sorted((xw, xw + s * 0.12))
            b.box("tf_stator", xa, ry - 0.18, 0.0, xb, ry + 0.18, Hs, bevel=0.008, axes="z")
            ea, eb = sorted((xw + s * 0.12, xw + s * 0.125))
            b.box("EMIT_tf_cyan", ea, ry - 0.02, 0.0, eb, ry + 0.02, Hs, bevel=0)
            for k in range(8):   # coil segments, 0.5 m pitch (repeats every floor)
                z = 0.23 + 0.5 * k
                ca, cb = sorted((xw + s * 0.12, xw + s * 0.135))
                b.box("metal_brushed", ca, ry - 0.16, z, cb, ry - 0.04, z + 0.04, bevel=0)
                b.box("metal_brushed", ca, ry + 0.04, z, cb, ry + 0.16, z + 0.04, bevel=0)
            # a second, thinner guide rail near the back of the cabin space
            ga, gb = sorted((xw, xw + s * 0.07))
            b.box("tf_stator", ga, 4.3, 0.0, gb, 4.38, Hs, bevel=0.005, axes="z")
            # vertical accent line on the front edge of the wall
            la, lb = sorted((xw, xw + s * 0.015))
            b.box("EMIT_tf_cyan", la, 0.05, 0.0, lb, 0.09, Hs, bevel=0)
        # back wall: panel joints and a cyan line down the middle of each shaft
        b.box("EMIT_tf_cyan", xc - 0.02, 7.79, 0.0, xc + 0.02, 7.8, Hs, bevel=0)
        for z in (1.0, 2.0, 3.0):
            b.box("tf_shaft", xw0, 7.785, z - 0.008, xw1, 7.8, z + 0.008, bevel=0)
        # glass front: full-height side lites and a transom over the landing opening. The game
        # stacks elevator_doors on each 4 m half at every stop (portal x 0.55 - 3.45 of the half,
        # z 0 - 2.6, y 0.86 - 1.0), so the opening is left clear for it; between stops it shows
        # into the shaft like the open elevator shaft does. Only full-height parts touch z = 0 / 4.
        hx = 4.0 * shaft
        ox0, ox1 = hx + 0.5, hx + 3.5                       # opening between the inner mullions
        gy0, gy1 = MAG_GLASS_Y, MAG_GLASS_Y + 0.016
        for (g0, g1) in ((xw0 + 0.05, ox0), (ox1, xw1 - 0.05)):
            b.box("GLASS_tf_front", g0, gy0, 0.0, g1, gy1, Hs, bevel=0)
        b.box("GLASS_tf_front", ox0 + 0.05, gy0, 2.65, ox1 - 0.05, gy1, Hs - 0.005, bevel=0)
        for xm in (xw0, ox0, ox1 - 0.05, xw1 - 0.05):
            b.box("metal_brushed", xm, MAG_GLASS_Y - 0.02, 0.0, xm + 0.05, MAG_GLASS_Y + 0.036, Hs, bevel=0)
        b.box("metal_brushed", ox0 + 0.05, MAG_GLASS_Y - 0.02, 2.6, ox1 - 0.05, MAG_GLASS_Y + 0.036, 2.65,
              bevel=0.004)                                  # transom bar, sitting on the door portal
        b.box("EMIT_tf_cyan", ox0 + 0.05, MAG_GLASS_Y - 0.026, 2.66, ox1 - 0.05, MAG_GLASS_Y - 0.02, 2.675, bevel=0)
        # direction chevrons on the transom: up on the left shaft, down on the right
        up = shaft == 0
        yy = MAG_GLASS_Y - 0.006
        for k in range(3):
            cz = 2.85 + k * 0.17
            # tip at the centre: up = (0, 0.1) above the arm ends, down = arm ends above the tip
            lo, hi = (0.0, 0.1) if up else (0.1, 0.0)
            for s in (-1, 1):
                arm = [(xc + s * 0.2, cz + lo), (xc, cz + hi), (xc, cz + hi + 0.05), (xc + s * 0.2, cz + lo + 0.05)]
                if s > 0:
                    arm = arm[::-1]
                b.poly("EMIT_tf_cyan", [(px, yy, pz) for (px, pz) in arm])


# =====================================================================
# Maglev cabin: rounded ropeless pod, 3.2 W x 3.5 D x 2.8 H, CABIN origin
# =====================================================================
POD_HW, POD_H, POD_T = 1.52, 2.8, 0.06
POD_RB, POD_RT = 0.25, 0.7
WIN_Z0, WIN_Z1 = 0.95, 2.0


def _pod_profile(hw, z0, z1, rb, rt, nb=3, nt=8):
    """Rounded-rectangle cross-section (x, z), counter-clockwise seen from -Y,
    starting at the bottom centre. Returns (points, kind per segment) where kind
    is 'low', 'win' or 'high' (for two-tone paint and the window band)."""
    pts = [(0.0, z0)]
    # bottom-right corner
    for i in range(nb + 1):
        a = math.radians(-90 + 90 * i / nb)
        pts.append((hw - rb + rb * math.cos(a), z0 + rb + rb * math.sin(a)))
    pts += [(hw, WIN_Z0), (hw, WIN_Z1)]
    for i in range(nt + 1):
        a = math.radians(90 * i / nt)
        pts.append((hw - rt + rt * math.cos(a), z1 - rt + rt * math.sin(a)))
    pts.append((0.0, z1))
    right = pts[1:-1]
    full = pts[:-1] + [(0.0, z1)] + [(-x, z) for (x, z) in reversed(right)]
    kinds = []
    for (xa, za), (xb, zb) in zip(full, full[1:] + full[:1]):
        zm = (za + zb) / 2
        if abs(abs(xa) - hw) < 1e-6 and abs(abs(xb) - hw) < 1e-6 and WIN_Z0 - 1e-6 <= min(za, zb) and \
                max(za, zb) <= WIN_Z1 + 1e-6:
            kinds.append("win")
        elif zm < WIN_Z0:
            kinds.append("low")
        else:
            kinds.append("high")
    return full, kinds


def _ring(profile, y, scale=1.0, zc=1.4):
    return [(x * scale, y, zc + (z - zc) * scale) for (x, z) in profile]


def _band(b, mat_of, ra, rb, outward=True):
    """Quads between two rings (same point count). outward: normals away from the axis."""
    n = len(ra)
    for j in range(n):
        k = (j + 1) % n
        m = mat_of(j)
        if m is None:
            continue
        if outward:
            b.poly(m, [ra[j], rb[j], rb[k], ra[k]])
        else:
            b.poly(m, [ra[j], ra[k], rb[k], rb[j]])


def maglev_cabin(b):
    outer, kinds = _pod_profile(POD_HW, 0.0, POD_H, POD_RB, POD_RT)
    inner, _ = _pod_profile(POD_HW - POD_T, POD_T, POD_H - POD_T, POD_RB - POD_T, POD_RT - POD_T)
    ys = (0.0, 0.08, 0.45, 2.95, 3.2)

    def outer_mat(i):
        def f(j):
            if i == 0:
                return "tf_pod_trim"
            if i == 2 and kinds[j] == "win":
                return "GLASS_tf_pod"
            return "tf_pod_trim" if kinds[j] == "low" else "tf_pod_shell"
        return f

    def inner_mat(i):
        def f(j):
            if i == 0:
                return "tf_pod_trim"
            if i == 2 and kinds[j] == "win":
                return "GLASS_tf_pod"
            return "tf_pod_inner"
        return f

    for i in range(len(ys) - 1):
        _band(b, outer_mat(i), _ring(outer, ys[i]), _ring(outer, ys[i + 1]), outward=True)
    # inner surface, with a glowing ring just behind the front trim
    iy = (0.0, 0.08, 0.12, 0.45, 2.95, 3.2)
    for i in range(len(iy) - 1):
        if i == 1:
            f = (lambda j: "EMIT_tf_cyan")
        else:
            f = inner_mat(i if i == 0 else i - 1)
        _band(b, f, _ring(inner, iy[i]), _ring(inner, iy[i + 1]), outward=False)
    # front rim (faces the camera)
    ro, ri = _ring(outer, 0.0), _ring(inner, 0.0)
    n = len(ro)
    for j in range(n):
        k = (j + 1) % n
        b.poly("tf_pod_trim", [ro[j], ro[k], ri[k], ri[j]])
    # back: the inner wall (faces the inside) and a domed outer cap
    b.poly("tf_pod_inner", list(_ring(inner, 3.2)))
    caps = ((3.2, 1.0), (3.36, 0.95), (3.46, 0.86), (3.5, 0.74))
    for (ya, sa), (yb, sb) in zip(caps[:-1], caps[1:]):
        _band(b, lambda j: "tf_pod_shell" if kinds[j] != "low" else "tf_pod_trim", _ring(outer, ya, sa),
              _ring(outer, yb, sb), outward=True)
    b.poly("tf_pod_shell", list(reversed(_ring(outer, 3.5, 0.74))))
    # floor deck (top at 0.12 like the elevator cabins), ceiling light, handrails
    b.box("tf_pod_trim", -1.3, 0.08, POD_T, 1.3, 3.18, 0.12, bevel=0.01)
    b.box("EMIT_tf_cyan", -1.3, 0.08, 0.115, 1.3, 0.12, 0.122, bevel=0)
    b.box("EMIT_tf_cabin", -0.7, 0.55, POD_H - POD_T - 0.03, 0.7, 2.85, POD_H - POD_T - 0.005, bevel=0)
    for sx in (-1, 1):
        x = sx * 1.3
        b.rod("metal_brushed", (x, 0.55, 0.95), (x, 2.95, 0.95), 0.02, n=8)
        for y in (0.7, 2.8):
            b.rod("metal_brushed", (x, y, 0.95), (sx * (POD_HW - POD_T), y, 0.95), 0.012, n=6)
    b.rod("metal_brushed", (-1.3, 2.95, 0.95), (1.3, 2.95, 0.95), 0.02, n=8)
    for p in ((-1.3, 2.95, 0.95), (1.3, 2.95, 0.95)):
        b.sphere("metal_brushed", *p, 0.022, u=8, v=5)
    # touch panel on the back wall, beside the rail
    b.box("tf_pod_trim", 0.75, 3.16, 1.1, 1.1, 3.2, 1.6, bevel=0.01)
    b.box("EMIT_screen", 0.78, 3.155, 1.14, 1.07, 3.16, 1.56, bevel=0)
    # guide shoes (magnetic, no cables) and an under-glow line on each side
    for sx in (-1, 1):
        x0, x1 = sorted((sx * (POD_HW - 0.01), sx * 1.595))
        b.box("tf_carbon", x0, 1.3, 0.32, x1, 2.2, 0.82, bevel=0.015)
        e0, e1 = sorted((sx * 1.595, sx * 1.6))
        b.box("EMIT_tf_cyan", e0, 1.4, 0.54, e1, 2.1, 0.6, bevel=0)
        g0, g1 = sorted((sx * (POD_HW - 0.005), sx * (POD_HW + 0.003)))
        b.box("EMIT_tf_cyan", g0, 0.45, 0.89, g1, 2.95, 0.925, bevel=0)


# =====================================================================
# Drone: passenger air taxi, ~4.1 m across, origin bottom-centre, nose +X
# =====================================================================
_DRONE_STATIONS = (  # x, half width (y), half height (z), centre z
    (-1.55, 0.2, 0.2, 1.2), (-1.25, 0.5, 0.46, 1.17), (-0.65, 0.74, 0.66, 1.17), (0.15, 0.78, 0.71, 1.18),
    (0.85, 0.7, 0.62, 1.12), (1.3, 0.5, 0.44, 1.03), (1.55, 0.22, 0.2, 0.96),
)
DRONE_ROTORS = ((1.42, 1.48), (1.42, -1.48), (-1.42, 1.48), (-1.42, -1.48))
DUCT_R, DUCT_Z = 0.62, 1.6


def _drone_ring(x, w, h, c, n=16, p=2.6):
    pts = []
    for k in range(n):
        a = 2 * math.pi * k / n
        ca, sa = math.cos(a), math.sin(a)
        y = w * math.copysign(abs(ca) ** (2 / p), ca)
        z = c + h * math.copysign(abs(sa) ** (2 / p), sa)
        pts.append((x, y, z))
    return pts


def drone(b):
    n = 16
    rings = [_drone_ring(*st, n=n) for st in _DRONE_STATIONS]

    def face(i, j):
        # ring point k sits at angle 22.5 k deg from +Y (k = 4 is the top, 12 the bottom);
        # face j spans points j .. j + 1, face i stations i .. i + 1
        if 2 <= i <= 4 and 2 <= j <= 5:
            return "GLASS_windows"                      # canopy over the cabin
        if 2 <= i <= 3 and j in (0, 1, 6, 7):
            return "GLASS_windows"                      # side windows by the doors
        if 1 <= i <= 4 and 10 <= j <= 13:
            return "tf_carbon"                          # dark belly
        return "TINT_paint"

    b.loft_multi(rings, face, cap0="TINT_paint", cap1="TINT_paint")
    # cabin: two rows of two seats seen through the canopy, a door seam on each side
    for x in (-0.35, 0.45):
        for y in (-0.33, 0.33):
            b.box("trim_black", x - 0.22, y - 0.22, 0.75, x + 0.18, y + 0.22, 0.98, bevel=0.03)
            b.box("trim_black", x - 0.22, y - 0.22, 0.98, x - 0.12, y + 0.22, 1.5, bevel=0.03)
    b.box("trim_black", 0.95, -0.45, 0.98, 1.15, 0.45, 1.12, bevel=0.02)
    for s in (-1, 1):
        b.box("trim_black", -0.75, s * 0.775 - 0.01, 0.62, -0.72, s * 0.775 + 0.01, 1.55, bevel=0)
    # lights: headlight, cyan under-glow, nav lights (red port = +Y, green starboard), tail strobe
    b.box("EMIT_lights", 1.52, -0.12, 0.9, 1.57, 0.12, 0.98, bevel=0.01)
    b.box("EMIT_tf_cyan", -0.9, -0.45, 0.5, 0.9, 0.45, 0.52, bevel=0)
    b.sphere("EMIT_lights", -1.56, 0.0, 1.22, 0.05, u=6, v=4)
    # arms out to the four ducted rotors
    for (rx, ry) in DRONE_ROTORS:
        sx, sy = math.copysign(1, rx), math.copysign(1, ry)
        b.rod("tf_carbon", (sx * 0.45, sy * 0.5, 1.45), (rx, ry, DUCT_Z + 0.02), 0.07, n=6, r2=0.05)
        # duct: a closed ring (outer and inner walls, lips top and bottom)
        segs = 16

        def ring(r, z):
            return [(rx + r * math.cos(2 * math.pi * k / segs), ry + r * math.sin(2 * math.pi * k / segs), z)
                    for k in range(segs)]
        z0, z1 = DUCT_Z - 0.12, DUCT_Z + 0.14
        b.loft("TINT_paint", [ring(DUCT_R, z0), ring(DUCT_R, z1), ring(DUCT_R - 0.07, z1 + 0.01),
                              ring(DUCT_R - 0.08, z0 + 0.03), ring(DUCT_R, z0)], cap0=False, cap1=False)
        b.cyl("tf_carbon", rx, ry, DUCT_Z - 0.08, 0.1, 0.2, n=12, bevel=0.02)       # motor
        for k in range(3):                                                         # stator struts
            a = math.radians(30 + 120 * k)
            b.rod("tf_carbon", (rx, ry, DUCT_Z - 0.02), (rx + (DUCT_R - 0.07) * math.cos(a),
                  ry + (DUCT_R - 0.07) * math.sin(a), DUCT_Z - 0.02), 0.018, n=4, caps=False)
        phase = 25 + 40 * (rx > 0) + 20 * (ry > 0)
        for k in range(2):                                                         # blades
            with b.at(rx, ry, DUCT_Z + 0.1, rz=phase + 180 * k):
                b.box("tf_carbon", 0.06, -0.045, -0.008, DUCT_R - 0.1, 0.045, 0.008, bevel=0)
        b.cyl("GLASS_tf_rotor", rx, ry, DUCT_Z + 0.115, DUCT_R - 0.09, 0.01, n=16)  # blur disc
        b.cyl("tf_carbon", rx, ry, DUCT_Z + 0.09, 0.07, 0.05, n=10)                 # spinner
        nav = "EMIT_tf_red" if ry > 0 else "EMIT_tf_green"
        b.sphere(nav, rx + sx * 0.15, ry + sy * (DUCT_R + 0.01), DUCT_Z, 0.045, u=6, v=4)
    # landing skids
    for s in (-1, 1):
        y = s * 0.62
        b.rod("metal_dark", (-0.95, y, 0.04), (0.95, y, 0.04), 0.04, n=8)
        for x in (-0.95, 0.95):
            b.sphere("metal_dark", x, y, 0.04, 0.04, u=6, v=4)
        b.rod("metal_dark", (0.95, y, 0.04), (1.15, y, 0.16), 0.035, n=8)
        for x in (-0.6, 0.6):
            b.rod("metal_dark", (x, y, 0.04), (x * 0.9, s * 0.42, 0.58), 0.03, n=6)


# =====================================================================
# Drone port (10 tiles): lounge on the left, open-air landing deck on the right
# =====================================================================
PAD_X, PAD_Y, PAD_Z = 14.3, 4.0, 0.15     # landing pad centre and top (Blender axes)
LOUNGE_X1 = 8.6                          # glass partition between lounge and deck


def _beam_seats(b, x0, y, n, facing_back=False, pitch=0.65, tag="waiting"):
    """Row of linked airport seats on a beam; seats face -Y (or +Y)."""
    rz = 180 if facing_back else 0
    with b.at(x0 + (n - 1) * pitch / 2, y, 0, rz=rz):
        L = (n - 1) * pitch + 0.6
        b.box("metal_brushed", -L / 2, -0.03, 0.3, L / 2, 0.05, 0.36, bevel=0.01)
        for sx in (-1, 1):
            x = sx * (L / 2 - 0.25)
            b.box("metal_black", x - 0.03, -0.25, 0.0, x + 0.03, 0.25, 0.03, bevel=0.006)
            b.box("metal_black", x - 0.025, -0.02, 0.03, x + 0.025, 0.04, 0.3, bevel=0.005)
        for k in range(n):
            x = -(n - 1) * pitch / 2 + k * pitch
            b.box("tf_pod_trim", x - 0.25, -0.22, 0.38, x + 0.25, 0.2, 0.46, bevel=0.025)
            b.box("tf_pod_trim", x - 0.25, 0.2, 0.44, x + 0.25, 0.27, 0.86, bevel=0.025)
            b.anchor("seat", x, 0.0, 0.46, tag=tag)


def drone_port(b):
    W = 20.0
    b.alias.update(ROOM_ALIAS)
    b.alias.update({"dest_tower_dark": "dest_tower", "dest_sky_mid": "dest_sky_top", "EMIT_dest_city": "EMIT_dest_haze",
                    "dest_haze": "dest_tower", "paint_warm": "oak_light"})
    # floors: stone in the lounge, anti-slip deck outside
    b.box("stone_light", WALL, 0.0, 0.0, LOUNGE_X1, 7.57, 0.01, bevel=0)
    b.box("tf_deck", WALL, 7.57, 0.0, LOUNGE_X1, 7.9, 0.01, bevel=0)     # ledge outside the lounge window
    b.box("tf_deck", LOUNGE_X1, 0.0, 0.0, W - WALL, 7.9, 0.01, bevel=0)
    for k in range(1, 12):   # deck panel joints
        x = LOUNGE_X1 + k * (W - WALL - LOUNGE_X1) / 12
        b.box("tf_pad", x - 0.01, 0.0, 0.01, x + 0.01, 7.9, 0.012, bevel=0)
    # walls: full-height left wall, right wall; lounge ceiling only (the deck is open to the sky)
    b.box("paint_warm", 0.0, 0.0, 0.0, WALL, D, H, bevel=0.012, axes="z")
    b.box("concrete", W - WALL, 0.0, 0.0, W, D, H, bevel=0.012, axes="z")
    b.box("oak_light", WALL, 0.0, CEIL, LOUNGE_X1 + 0.1, 7.6, H, bevel=0)
    b.box("tf_pod_trim", LOUNGE_X1, 0.0, CEIL - 0.3, LOUNGE_X1 + 0.12, 7.6, H, bevel=0.01, axes="y")   # roof edge
    b.box("EMIT_tf_cyan", LOUNGE_X1 + 0.12, 0.0, CEIL - 0.06, LOUNGE_X1 + 0.13, 7.6, CEIL - 0.03, bevel=0)
    # the sky behind everything
    _day_view(b, WALL, W - WALL, horizon=1.2)

    # --- lounge -------------------------------------------------------------------------
    # back window onto the view
    b.box("tf_pod_trim", WALL, 7.57, 0.0, LOUNGE_X1, 7.63, 0.08, bevel=0)
    b.box("tf_pod_trim", WALL, 7.57, CEIL - 0.06, LOUNGE_X1, 7.63, CEIL, bevel=0)
    for k in range(5):
        x = WALL + k * (LOUNGE_X1 - WALL) / 4
        x = min(max(x, WALL + 0.025), LOUNGE_X1 - 0.025)
        b.box("tf_pod_trim", x - 0.025, 7.57, 0.08, x + 0.025, 7.63, CEIL - 0.06, bevel=0)
    b.box("GLASS_window", WALL, 7.594, 0.08, LOUNGE_X1, 7.606, CEIL - 0.06, bevel=0)
    # glass partition to the deck, with a sliding gate door
    gx = LOUNGE_X1
    dy0, dy1 = 4.2, 5.6
    for (y0, y1) in ((0.0, dy0), (dy1, 7.6)):
        b.box("GLASS_window", gx, y0, 0.0, gx + 0.012, y1, CEIL - 0.3, bevel=0)
    b.box("GLASS_window", gx, dy0, 2.3, gx + 0.012, dy1, CEIL - 0.3, bevel=0)
    for y in (0.03, 2.1, dy0, dy1, 7.57):
        b.box("tf_pod_trim", gx - 0.03, y - 0.03, 0.0, gx + 0.04, y + 0.03, CEIL - 0.3, bevel=0.005)
    b.box("tf_pod_trim", gx - 0.03, dy0, 2.26, gx + 0.04, dy1, 2.32, bevel=0.005)
    b.box("GLASS_window", gx - 0.06, dy1 - 0.02, 0.0, gx - 0.048, dy1 + 0.6, 2.26, bevel=0)   # door slid open
    b.box("EMIT_tf_cyan", gx + 0.04, dy0, 2.33, gx + 0.05, dy1, 2.38, bevel=0)
    # yellow walkway chevrons from the door to the pad
    for k in range(3):
        x, y, z = gx + 0.3 + k * 0.4, 4.9, 0.012
        b.poly("tf_mark_yellow", [(x, y - 0.35, z), (x + 0.12, y - 0.35, z), (x + 0.32, y, z), (x + 0.2, y, z)])
        b.poly("tf_mark_yellow", [(x + 0.2, y, z), (x + 0.32, y, z), (x + 0.12, y + 0.35, z), (x, y + 0.35, z)])
    # walnut slat feature wall on the left with a route-map screen
    b.box("walnut", WALL, 0.4, 0.0, WALL + 0.04, 7.4, CEIL, bevel=0)
    for k in range(29):
        y = 0.5 + k * 0.24
        b.box("screen_bezel", WALL + 0.04, y, 0.0, WALL + 0.07, y + 0.07, CEIL, bevel=0)
    with b.at(WALL + 0.1, 5.0, 0, rz=90):
        b.box("screen_bezel", -1.0, 0.0, 1.25, 1.0, 0.04, 2.45, bevel=0.01)
        b.box("EMIT_screen", -0.96, -0.005, 1.29, 0.96, 0.0, 2.41, bevel=0)
        b.text("EMIT_tf_cyan", "SKY TAXI", 0.0, -0.006, 2.2, 0.16, depth=0.003)
        for k, (ax, az) in enumerate(((-0.7, 1.5), (-0.2, 1.85), (0.3, 1.6), (0.7, 1.95))):
            b.cyl("EMIT_dest_glow", ax, -0.006, az, 0.04, 0.004, n=8, axis="y")
            if k:
                px, pz = ((-0.7, 1.5), (-0.2, 1.85), (0.3, 1.6), (0.7, 1.95))[k - 1]
                L = math.hypot(ax - px, az - pz)
                with b.at((ax + px) / 2, -0.007, (az + pz) / 2, ry=-math.degrees(math.atan2(az - pz, ax - px))):
                    b.box("EMIT_tf_cyan", -L / 2, -0.001, -0.008, L / 2, 0.0, 0.008, bevel=0)
    b.box("rug", 0.6, 2.25, 0.01, 4.4, 4.55, 0.016, bevel=0)
    # back-to-back seating: one row faces the camera, the other the view
    _beam_seats(b, 1.2, 3.1, 5)
    _beam_seats(b, 1.2, 3.72, 5, facing_back=True)
    for x in (0.7, 4.65):
        b.cyl("tf_pod_trim", x, 3.4, 0.0, 0.18, 0.5, n=12)
        b.cyl("EMIT_tf_cyan", x, 3.4, 0.5, 0.18, 0.02, n=12)
    with b.at(0.6, 6.9, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus", pot="pot_dark")
    with b.at(0.6, 0.9, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="pot_dark")
    # departures board hung over the seats
    b.box("screen_bezel", 1.2, 3.38, 2.45, 4.8, 3.44, 3.25, bevel=0.01)
    b.box("EMIT_screen", 1.25, 3.375, 2.5, 4.75, 3.38, 3.2, bevel=0)
    b.text("EMIT_tf_cyan", "DEPARTURES", 3.0, 3.372, 3.08, 0.12, depth=0.003)
    for r in range(4):
        z = 2.62 + r * 0.11
        b.box("EMIT_dest_glow", 1.4, 3.37, z, 2.6, 3.372, z + 0.05, bevel=0)
        b.box("EMIT_tf_cyan", 3.9, 3.37, z, 4.55, 3.372, z + 0.05, bevel=0)
    for x in (2.0, 4.0):
        b.rod("metal_black", (x, 3.41, 3.25), (x, 3.41, CEIL), 0.006, n=4, caps=False)
    # gate desk by the door
    _counter(b, 7.2, 2.7, 1.5, 0.55, body="tf_pod_trim", top="stone_light", glow="EMIT_tf_cyan")
    with b.at(7.0, 2.85, 1.05, rz=180):
        b.box("screen_bezel", -0.18, -0.015, 0.0, 0.18, 0.015, 0.26, bevel=0.005)
        b.box("EMIT_screen", -0.165, -0.02, 0.02, 0.165, -0.015, 0.24, bevel=0)
    b.anchor("staff", 7.2, 3.4, 0, facing=0, tag="gate")
    _hanging_sign(b, 7.4, 4.9, "GATE 1", w=1.5, size=0.2, face="EMIT_tf_cyan")
    for x in (7.85, 7.05):
        b.anchor("stand", x, 4.9, 0, facing=90, tag="queue")
    b.anchor("stand", 8.15, 1.3, 0, facing=90, tag="view")
    b.anchor("stand", 8.15, 6.6, 0, facing=90, tag="view")
    b.anchor("stand", 2.2, 7.1, 0, facing=180, tag="view")
    b.anchor("stand", 5.6, 7.1, 0, facing=180, tag="view")
    downlights(b, (1.6, 3.2, 4.8, 6.4), (1.4, 5.6), mat="EMIT_dest_glow")
    linear_light(b, 1.0, 7.8, 4.5, mat="EMIT_ceiling")

    # --- the landing deck -----------------------------------------------------------------
    px0, px1, py0, py1 = PAD_X - 4.2, PAD_X + 4.2, PAD_Y - 3.3, PAD_Y + 3.3
    b.box("tf_pad", px0, py0, 0.0, px1, py1, PAD_Z, bevel=0.02)
    t = PAD_Z + 0.002
    lw = 0.12
    for (x0, y0, x1, y1) in ((px0 + 0.2, py0 + 0.2, px1 - 0.2, py0 + 0.2 + lw), (px0 + 0.2, py1 - 0.2 - lw, px1 - 0.2, py1 - 0.2),
                             (px0 + 0.2, py0 + 0.2, px0 + 0.2 + lw, py1 - 0.2), (px1 - 0.2 - lw, py0 + 0.2, px1 - 0.2, py1 - 0.2)):
        b.box("tf_mark_white", x0, y0, PAD_Z, x1, y1, t, bevel=0)
    segs = 40
    for k in range(segs):   # touchdown circle
        a0, a1 = 2 * math.pi * k / segs, 2 * math.pi * (k + 1) / segs
        r0, r1 = 2.55, 2.75
        b.poly("tf_mark_yellow", [(PAD_X + r0 * math.cos(a0), PAD_Y + r0 * math.sin(a0), t),
                                  (PAD_X + r1 * math.cos(a0), PAD_Y + r1 * math.sin(a0), t),
                                  (PAD_X + r1 * math.cos(a1), PAD_Y + r1 * math.sin(a1), t),
                                  (PAD_X + r0 * math.cos(a1), PAD_Y + r0 * math.sin(a1), t)])
    for (x0, y0, x1, y1) in ((-0.9, -1.2, -0.55, 1.2), (0.55, -1.2, 0.9, 1.2), (-0.55, -0.17, 0.55, 0.17)):
        b.box("tf_mark_white", PAD_X + x0, PAD_Y + y0, PAD_Z, PAD_X + x1, PAD_Y + y1, t, bevel=0)
    # edge lights round the pad
    for k in range(8):
        for (x, y) in ((px0 + 0.08 + k * (px1 - px0 - 0.16) / 7, py0 + 0.08),
                       (px0 + 0.08 + k * (px1 - px0 - 0.16) / 7, py1 - 0.08)):
            b.cyl("EMIT_tf_green" if k % 2 == 0 else "EMIT_tf_cyan", x, y, PAD_Z, 0.05, 0.05, n=8)
    for k in range(1, 5):
        for x in (px0 + 0.08, px1 - 0.08):
            b.cyl("EMIT_tf_green" if k % 2 == 0 else "EMIT_tf_cyan", x, py0 + k * (py1 - py0) / 5, PAD_Z, 0.05, 0.05, n=8)
    # glass balustrade along the back of the deck
    for k in range(9):
        x = LOUNGE_X1 + 0.1 + k * (W - WALL - LOUNGE_X1 - 0.2) / 8
        b.box("metal_black", x - 0.025, 7.55, 0.0, x + 0.025, 7.6, 1.1, bevel=0)
    b.box("GLASS_rail", LOUNGE_X1 + 0.1, 7.567, 0.05, W - WALL - 0.1, 7.583, 1.05, bevel=0)
    b.box("metal_brushed", LOUNGE_X1 + 0.1, 7.53, 1.06, W - WALL - 0.1, 7.62, 1.11, bevel=0.01)
    # charging post with a cable reel, and a windsock
    b.box("tf_pod_trim", 19.0, 1.2, 0.0, 19.6, 1.7, 1.25, bevel=0.03)
    b.box("EMIT_tf_cyan", 18.995, 1.3, 0.85, 19.0, 1.6, 1.15, bevel=0)
    b.cyl("tf_pad", 18.97, 1.45, 0.65, 0.22, 0.03, n=14, axis="x")
    b.cyl("metal_brushed", 19.4, 6.9, 0.0, 0.035, 2.7, n=8)
    with b.at(19.4, 6.9, 2.6, rz=200):
        for k in range(4):
            b.cyl("tf_windsock" if k % 2 == 0 else "tf_mark_white", 0.04 + k * 0.22, 0.0, -0.05 * k, 0.17 - 0.02 * k,
                  0.22, n=10, r2=0.15 - 0.02 * k, axis="x")
    b.anchor("staff", 18.95, 3.3, 0, facing=-20, tag="crew")


# =====================================================================
# Cargo hub (8 tiles, basement)
# =====================================================================
def _capsule(b, x, y, z, r=0.2, L=0.7, axis="z", mat="tf_capsule"):
    """Pneumatic carrier: a cylinder with rounded ends; (x, y, z) is the start."""
    b.cyl(mat, x, y, z, r, L, n=12, axis=axis, bevel=0.06, seg=2)
    if axis == "z":
        b.cyl("metal_dark", x, y, z + L * 0.3, r + 0.005, 0.04, n=12)
        b.cyl("metal_dark", x, y, z + L * 0.7, r + 0.005, 0.04, n=12)


def cargo_hub(b):
    W = 16.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", back="paint_white", ceiling="concrete",
          skirting="metal_black")
    b.alias.update({"rubber": "metal_black", "trim_black": "screen_bezel"})
    # floor markings: walkway lines and a hatched zone around the robot
    for y in (2.15, 3.55):
        b.box("paint_yellow", WALL, y - 0.04, 0.01, W - WALL, y + 0.04, 0.014, bevel=0)
    for (x0, y0, x1, y1) in ((7.2, 5.0, 9.8, 5.08), (7.2, 7.0, 9.8, 7.08), (7.2, 5.0, 7.28, 7.08), (9.72, 5.0, 9.8, 7.08)):
        b.box("paint_yellow", x0, y0, 0.01, x1, y1, 0.014, bevel=0)
    for k in range(5):
        x = 7.4 + k * 0.4
        b.poly("paint_yellow", [(x, 5.1, 0.013), (x + 0.12, 5.1, 0.013), (x + 0.32, 5.4, 0.013), (x + 0.2, 5.4, 0.013)])
    b.text("paint_yellow", "CARGO", 8.6, BACK - 0.012, 2.85, 0.55)
    # sort-status wall screen over the belt
    b.box("screen_bezel", 4.9, BACK - 0.05, 1.55, 7.5, BACK, 2.75, bevel=0.01)
    b.box("EMIT_screen", 4.95, BACK - 0.055, 1.6, 7.45, BACK - 0.05, 2.7, bevel=0)
    for r in range(5):
        z = 1.75 + r * 0.18
        w = (1.6, 1.1, 1.9, 0.8, 1.4)[r]
        b.box("EMIT_tf_cyan" if r % 2 == 0 else "EMIT_tf_green", 5.1, BACK - 0.058, z, 5.1 + w, BACK - 0.055, z + 0.07,
              bevel=0)
    b.box("paint_stripe", WALL, BACK - 0.01, 0.95, W - WALL, BACK, 1.15, bevel=0)

    # --- pneumatic tube receivers at the back-left ---------------------------------------
    for k, x in enumerate((1.1, 2.3, 3.5)):
        y = 6.95
        # receiver cabinet with a glass hatch and a status light
        b.box("metal_brushed", x - 0.45, y - 0.42, 0.0, x + 0.45, y + 0.42, 1.25, bevel=0.02)
        b.box("metal_dark", x - 0.32, y - 0.425, 0.6, x + 0.32, y - 0.42, 1.12, bevel=0.005)
        b.box("GLASS_tf_tube", x - 0.27, y - 0.432, 0.65, x + 0.27, y - 0.425, 1.07, bevel=0)
        b.box("EMIT_tf_cyan" if k != 1 else "EMIT_tf_green", x - 0.3, y - 0.43, 0.38, x - 0.15, y - 0.425, 0.46, bevel=0)
        b.text("paint_yellow", f"T{k + 1}", x + 0.2, y - 0.425, 0.42, 0.1)
        # the glass tube rising into the ceiling, with clamp rings and a carrier inside
        b.cyl("GLASS_tf_tube", x, y, 1.25, 0.24, CEIL - 0.45 - 1.25, n=16, caps=False)
        for z in (1.3, 1.95, 2.6):
            b.cyl("metal_dark", x, y, z, 0.27, 0.06, n=16)
        if k != 1:
            _capsule(b, x, y, 1.45 + 0.6 * k, r=0.19, L=0.6)
        # junction box where it meets the horizontal run along the ceiling
        b.box("metal_dark", x - 0.3, y - 0.3, CEIL - 0.48, x + 0.3, y + 0.3, CEIL - 0.04, bevel=0.02)
    b.cyl("GLASS_tf_tube", WALL, 6.95, CEIL - 0.27, 0.2, 5.0 - WALL, n=16, axis="x", caps=False)
    b.box("metal_dark", 4.75, 6.65, CEIL - 0.48, 5.3, 7.25, CEIL - 0.04, bevel=0.02)   # elbow up into the slab
    _capsule(b, 4.0, 6.95, CEIL - 0.27, r=0.16, L=0.55, axis="x")
    for x in (1.7, 2.9, 4.2):
        b.cyl("metal_dark", x, 6.95, CEIL - 0.27, 0.23, 0.05, n=16, axis="x")
    # a capsule waiting in the outlet tray of tube 1
    b.box("metal_dark", 0.7, 6.0, 0.7, 1.5, 6.53, 0.76, bevel=0.01)
    _capsule(b, 0.75, 6.27, 0.92, r=0.15, L=0.65, axis="x")
    b.anchor("staff", 2.4, 5.95, 0, facing=-50, tag="loader")

    # --- conveyor with a sorting arm -------------------------------------------------------
    cy, cz = 4.6, 0.8
    cx0, cx1 = 4.4, 13.2
    b.box("metal_dark", cx0, cy - 0.38, cz - 0.16, cx1, cy + 0.38, cz - 0.02, bevel=0.01)
    b.box("metal_black", cx0 + 0.05, cy - 0.33, cz - 0.02, cx1 - 0.05, cy + 0.33, cz, bevel=0)
    b.box("EMIT_tf_cyan", cx0, cy - 0.385, cz - 0.1, cx1, cy - 0.38, cz - 0.07, bevel=0)
    for x in (cx0, cx1):
        b.cyl("metal_brushed", x, cy - 0.33, cz - 0.09, 0.08, 0.66, n=12, axis="y")
    x = cx0 + 0.6
    while x < cx1 - 0.3:
        for s in (-1, 1):
            b.box("metal_dark", x - 0.03, cy + s * 0.32 - 0.03, 0.0, x + 0.03, cy + s * 0.32 + 0.03, cz - 0.16, bevel=0)
        x += 1.6
    rng = b.rng
    for x in (5.0, 6.3, 7.4, 10.6, 11.9):
        w, d, h = rng.uniform(0.3, 0.5), rng.uniform(0.3, 0.45), rng.uniform(0.2, 0.4)
        b.box("cardboard", x - w / 2, cy - d / 2, cz, x + w / 2, cy + d / 2, cz + h, bevel=0.01)
        b.box("paint_white", x - w / 2 + 0.05, cy - d / 2 - 0.002, cz + h * 0.5, x - w / 2 + 0.17, cy - d / 2,
              cz + h * 0.8, bevel=0)
    with b.at(8.5, 6.05, 0.12, rz=-90):
        b.box("metal_dark", -0.4, -0.4, -0.12, 0.4, 0.4, 0.0, bevel=0.01)
        _robot_arm(b, 0.0, 0.0, 0.0)
    # a split chute off the end of the belt into two coloured bins
    for mat, y in (("tf_bin_blue", 4.25), ("tf_bin_green", 4.95)):
        with b.at(13.75, y, 0):
            b.box(mat, -0.4, -0.3, 0.0, 0.4, 0.3, 0.55, bevel=0.02)
            b.box("metal_black", -0.36, -0.26, 0.5, 0.36, 0.26, 0.55, bevel=0)
            b.box("cardboard", -0.2, -0.15, 0.4, 0.15, 0.12, 0.62, bevel=0.01)
    b.prism("metal_brushed", [(13.15, 0.78), (13.22, 0.8), (13.62, 0.6), (13.55, 0.58)], 4.0, 5.2, axis="y", bevel=0)
    for y in (4.0, 4.6, 5.2):
        b.prism("metal_brushed", [(13.15, 0.78), (13.55, 0.58), (13.55, 0.7), (13.15, 0.9)], y - 0.01, y + 0.01,
                axis="y", bevel=0)
    # an AGV carrying a tote
    with b.at(10.4, 2.85, 0, rz=8):
        b.box("tf_pod_trim", -0.45, -0.32, 0.0, 0.45, 0.32, 0.22, bevel=0.03)
        b.box("EMIT_tf_cyan", -0.46, -0.32, 0.12, 0.46, 0.32, 0.15, bevel=0)
        b.box("tf_bin_blue", -0.3, -0.22, 0.22, 0.3, 0.22, 0.5, bevel=0.015)
        b.box("cardboard", -0.2, -0.15, 0.3, 0.1, 0.12, 0.58, bevel=0.01)

    # --- operator console ------------------------------------------------------------------
    b.box("metal_dark", 2.5, 3.0, 0.0, 4.3, 3.45, 0.95, bevel=0.01)
    b.box("tf_pod_trim", 2.45, 2.95, 0.95, 4.35, 3.5, 0.99, bevel=0.006)
    for k, x in enumerate((2.95, 3.85)):
        with b.at(x, 3.3, 0.99, rz=180):
            b.box("screen_bezel", -0.3, -0.015, 0.12, 0.3, 0.015, 0.48, bevel=0.005)
            b.box("EMIT_screen", -0.285, -0.02, 0.135, 0.285, -0.015, 0.465, bevel=0)
            b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.14, bevel=0.004)
    b.anchor("staff", 3.4, 3.95, 0, facing=0, tag="operator")

    # --- packing table and the tote rack -----------------------------------------------------
    b.box("metal_brushed", 13.0, 2.4, 0.86, 15.0, 3.0, 0.9, bevel=0.006)
    for x in (13.1, 14.9):
        for y in (2.5, 2.9):
            b.box("metal_dark", x - 0.025, y - 0.025, 0.0, x + 0.025, y + 0.025, 0.86, bevel=0)
    b.box("cardboard", 13.3, 2.5, 0.9, 13.8, 2.9, 1.15, bevel=0.01)
    b.cyl("metal_black", 14.4, 2.7, 0.9, 0.1, 0.12, n=10)          # tape roll
    b.anchor("staff", 14.6, 3.6, 0, facing=0, tag="sorter")
    for k in range(4):   # rack along the back-right wall
        z = 0.1 + k * 0.6
        b.box("metal_dark", 10.6, 7.25, z, 15.8, 7.85, z + 0.04, bevel=0)
        for i in range(8):
            x = 10.75 + i * 0.63
            if (i + k) % 5 == 3:
                continue
            b.box(("tf_bin_blue", "tf_bin_green", "tf_bin_blue", "paint_yellow")[(i * 3 + k) % 4], x, 7.32, z + 0.04,
                  x + 0.5, 7.82, z + 0.32, bevel=0.015)
    for x in (10.6, 13.2, 15.75):
        b.box("paint_stripe", x - 0.03, 7.25, 0.0, x + 0.03, 7.31, 2.6, bevel=0)
    # stacked crates on a pallet by the front
    b.box("oak", 5.5, 1.0, 0.0, 6.7, 1.8, 0.14, bevel=0.01)
    for (x0, y0, z0, h, m) in ((5.55, 1.05, 0.14, 0.5, "oak"), (6.15, 1.05, 0.14, 0.5, "cardboard"),
                               (5.55, 1.05, 0.64, 0.45, "cardboard"), (6.15, 1.05, 0.64, 0.4, "oak")):
        b.box(m, x0, y0, z0, x0 + 0.55, y0 + 0.7, z0 + h, bevel=0.015)

    # --- lighting ----------------------------------------------------------------------------
    for y in (1.6, 4.6, 6.2):
        linear_light(b, 1.0, 7.0, y, mat="EMIT_ceiling")
        linear_light(b, 9.0, 15.0, y, mat="EMIT_ceiling")
    b.box("EMIT_tf_cyan", WALL, BACK - 0.012, 0.5, W - WALL, BACK, 0.53, bevel=0)
