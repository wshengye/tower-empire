"""Person, car and metro train."""

import math

from mathutils import Vector

from .geo import rounded_rect


# =====================================================================
# Person: 1.75 m, origin at the feet, facing -Y
# =====================================================================
# '_part' vertex attribute (exported as glTF attribute _PART, three.js
# geometry.attributes._part):
PART_BODY, PART_LEG_NEG_X, PART_LEG_POS_X, PART_ARM_NEG_X, PART_ARM_POS_X = 0, 1, 2, 3, 4
HIP_Z = 0.9
SHOULDER = (0.19, 0.0, 1.40)


def _hring(cx, cy, cz, rx, ry, n=8, phase=0.0):
    return [(cx + rx * math.cos(phase + 2 * math.pi * k / n),
             cy + ry * math.sin(phase + 2 * math.pi * k / n), cz) for k in range(n)]


def _aring(c, d, r, n=8, squash=1.0):
    """Ring of radius r around axis d at centre c (squash scales the second axis)."""
    c, d = Vector(c), Vector(d).normalized()
    ref = Vector((1, 0, 0)) if abs(d.x) < 0.8 else Vector((0, 1, 0))
    u = d.cross(ref).normalized()
    v = d.cross(u).normalized()
    return [tuple(c + u * (r * math.cos(2 * math.pi * k / n)) + v * (r * squash * math.sin(2 * math.pi * k / n)))
            for k in range(n)]


def person(b):
    b.part = float(PART_BODY)
    # --- legs (entirely below z = 0.9) and shoes -------------------------
    for side, part in ((-1, PART_LEG_NEG_X), (1, PART_LEG_POS_X)):
        x = side * 0.094
        with b.as_part(part):
            b.loft("TINT_bottom", [
                _hring(x + side * 0.002, 0.01, 0.075, 0.047, 0.05),
                _hring(x + side * 0.001, 0.008, 0.3, 0.054, 0.058),
                _hring(x, 0.0, 0.5, 0.057, 0.062),
                _hring(x - side * 0.002, -0.004, 0.72, 0.074, 0.082),
                _hring(x - side * 0.004, 0.0, HIP_Z, 0.083, 0.09),
            ], cap0=False, cap1=False)
            rings = []
            for (y, w, h, z0) in ((0.075, 0.07, 0.085, 0.0), (0.0, 0.094, 0.095, 0.0),
                                  (-0.12, 0.096, 0.06, 0.0), (-0.185, 0.06, 0.032, 0.002)):
                rings.append(rounded_rect(x + side * 0.004, z0 + h / 2, w, h, min(w, h) * 0.35, n=1, y=y))
            b.loft("shoes", rings)
    # --- pelvis and torso ------------------------------------------------------
    b.loft("TINT_bottom", [
        _hring(0, 0.0, HIP_Z, 0.176, 0.104, n=10),
        _hring(0, 0.0, 0.965, 0.172, 0.104, n=10),
        _hring(0, 0.0, 1.035, 0.158, 0.097, n=10),
    ])
    b.loft("TINT_top", cap0=False, rings=[
        _hring(0, 0.0, 0.99, 0.163, 0.101, n=10),
        _hring(0, 0.0, 1.1, 0.152, 0.092, n=10),
        _hring(0, -0.006, 1.26, 0.172, 0.106, n=10),
        _hring(0, -0.002, 1.38, 0.188, 0.1, n=10),
        _hring(0, 0.004, 1.44, 0.168, 0.088, n=10),
        _hring(0, 0.006, 1.485, 0.092, 0.062, n=10),
    ])
    # --- neck, head, hair --------------------------------------------------------
    b.cyl("skin", 0, 0.008, 1.45, 0.047, 0.13, n=8, caps=False)
    b.sphere("skin", 0, -0.008, 1.622, 1.0, u=10, v=6, scale=(0.081, 0.097, 0.104))
    b.sphere("skin", 0, -0.101, 1.6, 1.0, u=5, v=4, scale=(0.013, 0.016, 0.024))
    b.sphere("hair", 0, 0.014, 1.645, 1.0, u=10, v=6, scale=(0.092, 0.108, 0.105))
    # --- arms: elbows slightly bent so the whole arm stays above z = 0.9 ------
    for side, part in ((-1, PART_ARM_NEG_X), (1, PART_ARM_POS_X)):
        S = Vector((side * SHOULDER[0], SHOULDER[1], SHOULDER[2]))
        E = Vector((side * 0.232, 0.035, 1.14))
        a = math.radians(52)
        fdir = Vector((side * 0.03, -math.sin(a), -math.cos(a))).normalized()
        Wr = E + fdir * 0.24
        udir = (E - S).normalized()
        with b.as_part(part):
            b.loft("TINT_top", [
                _aring(S + Vector((-side * 0.016, 0, 0.032)), udir, 0.026),
                _aring(S + Vector((0, 0, 0.008)), udir, 0.048),
                _aring(S.lerp(E, 0.5), udir, 0.046),
                _aring(E, (udir + fdir).normalized(), 0.041),
                _aring(Wr, fdir, 0.034),
            ])
            b.loft("skin", [
                _aring(Wr - fdir * 0.01, fdir, 0.03, n=6),
                _aring(Wr + fdir * 0.045, fdir, 0.042, n=6, squash=0.55),
                _aring(Wr + fdir * 0.09, fdir, 0.022, n=6, squash=0.7),
            ])
    _check_person(b)


def _check_person(b):
    """Contract: legs entirely below 0.9 m, arms and body entirely above."""
    for mat, bm in b.bms.items():
        lay = bm.verts.layers.float.get("_part")
        if lay is None:
            raise RuntimeError(f"person material {mat} lacks the _part attribute")
        for v in bm.verts:
            p = int(round(v[lay]))
            if p in (PART_LEG_NEG_X, PART_LEG_POS_X) and v.co.z > HIP_Z + 1e-4:
                raise RuntimeError(f"leg vertex above {HIP_Z}: {v.co.z:.3f} ({mat})")
            if p not in (PART_LEG_NEG_X, PART_LEG_POS_X) and v.co.z < HIP_Z - 1e-4:
                raise RuntimeError(f"non-leg vertex below {HIP_Z}: {v.co.z:.3f} ({mat}, part {p})")


# =====================================================================
# Car: ~4.6 m EV sedan, long axis along X (front at +X), origin bottom-centre
# =====================================================================
_CAR_KEYS = [
    # x,     zb,   belt, top,  hw,    hr
    (-2.30, 0.38, 0.84, 0.88, 0.80, 0.62),
    (-2.22, 0.27, 0.93, 0.97, 0.89, 0.70),
    (-1.95, 0.21, 0.96, 1.02, 0.92, 0.72),
    (-1.55, 0.20, 0.965, 1.17, 0.93, 0.68),
    (-1.05, 0.19, 0.96, 1.37, 0.93, 0.645),
    (-0.40, 0.19, 0.95, 1.45, 0.93, 0.635),
    (-0.30, 0.19, 0.949, 1.45, 0.93, 0.635),   # B-pillar (painted)
    (-0.18, 0.19, 0.948, 1.45, 0.93, 0.635),
    (0.30, 0.19, 0.94, 1.44, 0.93, 0.635),
    (0.80, 0.19, 0.925, 1.29, 0.93, 0.66),
    (1.22, 0.20, 0.885, 0.95, 0.93, 0.76),
    (1.90, 0.22, 0.80, 0.84, 0.91, 0.75),
    (2.20, 0.26, 0.70, 0.74, 0.86, 0.70),
    (2.30, 0.34, 0.60, 0.64, 0.76, 0.60),
]
WHEELS_X = (-1.42, 1.43)
WHEEL_R = 0.345
ARCH_R = 0.405


def _interp_keys(x):
    keys = _CAR_KEYS
    for k0, k1 in zip(keys[:-1], keys[1:]):
        if k0[0] <= x <= k1[0]:
            t = (x - k0[0]) / (k1[0] - k0[0])
            return [a + (c - a) * t for a, c in zip(k0[1:], k1[1:])]
    return list(keys[0][1:] if x < keys[0][0] else keys[-1][1:])


def _car_ring(x, zb, belt, top, hw, hr):
    z3 = min(zb + 0.12, (zb + belt) / 2)
    z4 = max(belt - 0.1, z3 + 0.006)
    gh = top - belt
    right = [
        (hw * 0.82, zb),
        (hw * 0.965, zb + min(0.04, (z3 - zb) * 0.5)),
        (hw, z3),
        (hw, z4),
        (hw * 0.985, belt),
        (hw + (hr - hw) * 0.55, belt + gh * 0.6),
        (hr, top - min(0.05, gh * 0.3)),
        (hr * 0.6, top),
    ]
    ring = [(0.0, zb)] + right + [(0.0, top)] + [(-y, z) for (y, z) in reversed(right)]
    return [(x, y, z) for (y, z) in ring]


def car(b):
    # stations: keyframes outside the wheel arches + dense arch stations
    xs = set()
    for k in _CAR_KEYS:
        if all(abs(k[0] - wx) > ARCH_R + 0.02 for wx in WHEELS_X):
            xs.add(round(k[0], 4))
    arch_dx = (-0.415, -ARCH_R, -0.28, 0.0, 0.28, ARCH_R, 0.415)
    for wx in WHEELS_X:
        for dx in arch_dx:
            xs.add(round(wx + dx, 4))
    xs = sorted(xs)
    rings, gh = [], []
    for x in xs:
        zb, belt, top, hw, hr = _interp_keys(x)
        for wx in WHEELS_X:
            dx = x - wx
            if abs(dx) <= ARCH_R + 1e-6:
                zb = max(zb, WHEEL_R + math.sqrt(max(0.0, ARCH_R ** 2 - dx * dx)) - 0.0)
        rings.append(_car_ring(x, zb, belt, top, hw, hr))
        gh.append(top - belt > 0.12)

    tops = [r[9][2] for r in rings]   # roof-centre height per station

    def face_mat(i, j):
        if not (5 <= j <= 12) or not (gh[i] or gh[i + 1]):
            return "TINT_paint"
        sloped = abs(tops[i] - tops[i + 1]) > 0.035     # windscreen / rear glass bands
        if 8 <= j <= 9:                                  # roof centre: glass only where sloped
            return "GLASS_windows" if sloped else "TINT_paint"
        if j in (7, 10) and not sloped:                  # roof edges = cant rails
            return "TINT_paint"
        if abs(xs[i] + 0.3) < 1e-6:                      # B-pillar band
            return "TINT_paint"
        return "GLASS_windows"

    b.loft_multi(rings, face_mat, cap0="TINT_paint", cap1="TINT_paint")

    # interior mass (seats, dash) seen through the tinted glass
    b.box("trim_black", -1.35, -0.7, 0.45, 0.85, 0.7, 0.95, bevel=0.03)
    for y in (-0.38, 0.38):
        b.box("trim_black", -0.17, y - 0.22, 0.9, 0.01, y + 0.22, 1.18, bevel=0)
    b.box("trim_black", -1.1, -0.62, 0.9, -0.92, 0.62, 1.12, bevel=0)
    b.box("trim_black", 0.55, -0.72, 0.85, 0.9, 0.72, 0.98, bevel=0.03)
    # underbody shadow block
    b.box("trim_black", -1.9, -0.78, 0.14, 1.95, 0.78, 0.24, bevel=0)
    # lights
    b.box("EMIT_lights", 2.2, -0.74, 0.64, 2.285, 0.74, 0.665, bevel=0.008)
    for s in (-1, 1):
        b.box("EMIT_lights", 2.13, s * 0.6 - 0.16, 0.66, 2.255, s * 0.6 + 0.16, 0.7, bevel=0)
    b.box("EMIT_tail", -2.312, -0.66, 0.74, -2.296, 0.66, 0.79, bevel=0)
    b.box("trim_black", -2.32, -0.7, 0.38, -2.2, 0.7, 0.5, bevel=0.02)
    b.box("trim_black", 2.2, -0.62, 0.36, 2.32, 0.62, 0.46, bevel=0.02)
    # mirrors, handles, sills
    for s in (-1, 1):
        b.box("TINT_paint", 0.78, s * 0.9, 0.96, 0.92, s * 1.03, 1.06, bevel=0.025)
        b.box("trim_black", 0.82, s * 0.88, 0.94, 0.86, s * 0.93, 0.98, bevel=0)
        for x in (-0.35, 0.5):
            b.box("chrome", x - 0.1, s * 0.932, 0.86, x + 0.1, s * 0.938, 0.885, bevel=0)
        b.box("trim_black", -0.98, s * 0.9, 0.2, 0.99, s * 0.935, 0.28, bevel=0.012, axes="x")
        b.box("chrome", -1.45, s * 0.86, 0.955, 0.85, s * 0.9, 0.97, bevel=0)
    # wheels
    for wx in WHEELS_X:
        for s in (-1, 1):
            y_in, y_out = (0.69, 0.92) if s > 0 else (-0.92, -0.69)
            b.cyl("tyre", wx, y_in, WHEEL_R, WHEEL_R, 0.23, n=16, axis="y", bevel=0.05, seg=1)
            face = y_out + s * 0.004
            b.cyl("metal_dark", wx, face - (0.01 if s > 0 else 0.0), WHEEL_R, 0.235, 0.01, n=14, axis="y")
            b.cyl("chrome", wx, face - (0.014 if s > 0 else -0.004), WHEEL_R, 0.05, 0.01, n=6, axis="y")
            for k in range(4):
                a = 2 * math.pi * k / 4 + 0.4
                with b.at(wx, face + s * 0.002, WHEEL_R, ry=math.degrees(a)):
                    b.box("chrome", 0.05, -0.006, -0.022, 0.22, 0.006, 0.022, bevel=0)


# =====================================================================
# Metro train: 3 cars, 40 m along X, ~2.95 m wide, 3.48 m tall,
# doors on the -Y side, origin bottom-centre (wheel bottom = rail top)
# =====================================================================
_TRAIN_HALF = [
    (1.30, 0.42), (1.42, 0.50), (1.46, 0.62), (1.47, 1.12), (1.47, 1.24),
    (1.465, 1.50), (1.40, 2.60), (1.34, 2.85), (1.15, 3.32), (0.75, 3.45),
]
TRAIN_ZB = 0.42
TRAIN_TOP = 3.48
_NOSE = [  # distance from car end, width scale, height scale
    (2.6, 1.0, 1.0), (1.8, 0.99, 0.97), (1.1, 0.96, 0.9), (0.55, 0.9, 0.79), (0.2, 0.8, 0.66), (0.0, 0.64, 0.53)]


def _train_ring(x, sy=1.0, sz=1.0):
    def Z(z):
        return TRAIN_ZB + (z - TRAIN_ZB) * sz
    right = [(y * sy, Z(z)) for (y, z) in _TRAIN_HALF]
    ring = [(0.0, TRAIN_ZB)] + right + [(0.0, Z(TRAIN_TOP))] + [(-y, z) for (y, z) in reversed(right)]
    return [(x, y, z) for (y, z) in ring]


def _train_face(i, j):
    if j in (4, 17):
        return "EMIT_stripe"
    if j in (6, 15):
        return "GLASS_windows"
    return "train_body"


def _train_car(b, x0, x1, nose_at=None):
    """nose_at: None, '+' (nose at x1) or '-' (nose at x0)."""
    if nose_at is None:
        rings = [_train_ring(x0), _train_ring(x1)]
        b.loft_multi(rings, _train_face, cap0="train_dark", cap1="train_dark")
    else:
        L = x1 - x0
        stations = [(0.0, 1.0, 1.0)] + [(L - d, sy, sz) for (d, sy, sz) in _NOSE]
        rings = [_train_ring(x0 + t, sy, sz) for (t, sy, sz) in stations] if nose_at == "+" else \
            [_train_ring(x1 - t, sy, sz) for (t, sy, sz) in reversed(stations)]
        b.loft_multi(rings, _train_face, cap0="train_dark", cap1="train_dark")
        tip = x1 if nose_at == "+" else x0
        s = 1 if nose_at == "+" else -1
        for yy in (-0.62, 0.62):
            b.box("EMIT_lights", tip - s * 0.06, yy - 0.2, 0.7, tip + s * 0.012, yy + 0.2, 0.8, bevel=0.01)
        b.box("trim_black", tip - s * 0.2, -0.9, 0.42, tip + s * 0.02, 0.9, 0.62, bevel=0.03)
    straight0 = x0 + (2.6 if nose_at == "-" else 0.3)
    straight1 = x1 - (2.6 if nose_at == "+" else 0.3)
    span = straight1 - straight0
    # doors on the -Y side (tilted to follow the tumblehome)
    tilt = math.degrees(math.atan2(1.465 - 1.40, 2.6 - 1.5))
    doors = [straight0 + span * f for f in (0.17, 0.5, 0.83)]
    for dx in doors:
        with b.at(dx, -1.468, 1.5, rx=-tilt):
            b.box("train_dark", -0.72, -0.012, -0.5, 0.72, 0.012, 1.32, bevel=0.01)
            for sx in (-1, 1):
                b.box("train_body", sx * 0.66 if sx < 0 else 0.008, -0.022, -0.46,
                      -0.008 if sx < 0 else 0.66, -0.008, 1.28, bevel=0.008)
                xa, xb = (-0.56, -0.1) if sx < 0 else (0.1, 0.56)
                b.box("GLASS_windows", xa, -0.026, 0.05, xb, -0.02, 1.1, bevel=0)
            b.box("EMIT_stripe", -0.25, -0.026, 1.34, 0.25, -0.012, 1.38, bevel=0)
    # window piers on both sides
    for side in (-1, 1):
        x = straight0 + 1.0
        while x < straight1 - 0.8:
            if side > 0 or all(abs(x - d) > 1.0 for d in doors):
                with b.at(x, side * 1.468, 1.5, rx=side * tilt if side > 0 else -tilt):
                    b.box("train_body", -0.09, -0.012, -0.02, 0.09, 0.012, 1.12, bevel=0.006)
            x += 2.15
    # interior: floor, seats, light strip (glow through the windows)
    b.box("train_dark", straight0, -1.38, 0.95, straight1, 1.38, 1.0, bevel=0)
    b.box("EMIT_interior", straight0 + 0.3, -0.35, 2.92, straight1 - 0.3, 0.35, 2.95, bevel=0)
    x = straight0 + 0.6
    while x < straight1 - 1.0:
        if all(abs(x + 0.7 - d) > 1.0 for d in doors):
            for yy in (-1.15, 1.15):
                b.box("fabric_blue", x, yy - 0.22, 1.0, x + 1.4, yy + 0.22, 1.45, bevel=0.03)
                b.box("fabric_blue", x, yy + (0.16 if yy > 0 else -0.22), 1.45, x + 1.4,
                      yy + (0.22 if yy > 0 else -0.16), 2.0, bevel=0.03)
        x += 2.2
    for dx in doors:
        b.cyl("metal_brushed", dx, -0.7, 1.0, 0.02, 1.92, n=6, caps=False)
        b.cyl("metal_brushed", dx, 0.7, 1.0, 0.02, 1.92, n=6, caps=False)
    # roof units
    for f in (0.25, 0.75):
        cx = straight0 + span * f
        b.box("train_body", cx - 1.4, -0.8, TRAIN_TOP - 0.1, cx + 1.4, 0.8, TRAIN_TOP, bevel=0.04, seg=2)
        b.box("metal_dark", cx - 1.1, -0.55, TRAIN_TOP - 0.02, cx + 1.1, 0.55, TRAIN_TOP, bevel=0.01)
    # underframe, bogies and wheels
    b.box("train_dark", straight0 + 0.6, -1.25, 0.28, straight1 - 0.6, 1.25, TRAIN_ZB + 0.02, bevel=0.02)
    for bx in (x0 + 2.4 + (0.6 if nose_at == "-" else 0), x1 - 2.4 - (0.6 if nose_at == "+" else 0)):
        b.box("metal_dark", bx - 1.35, -1.0, 0.3, bx + 1.35, 1.0, 0.6, bevel=0.03)
        for ax in (-0.95, 0.95):
            for s in (-1, 1):
                y0 = 0.68 if s > 0 else -0.8
                b.cyl("steel_rail", bx + ax, y0, 0.42, 0.42, 0.12, n=16, axis="y", bevel=0.01)
                b.cyl("metal_dark", bx + ax, y0 + (0.12 if s > 0 else -0.012), 0.42, 0.16, 0.012, n=10, axis="y")
    for (bx0, bx1) in ((straight0 + 4.2, straight0 + 5.6), (straight1 - 5.6, straight1 - 4.2)):
        b.box("metal_dark", bx0, -1.1, 0.32, bx1, 1.1, 0.44, bevel=0.02)


def metro_train(b):
    gap = 0.6
    L = (40.0 - 2 * gap) / 3
    cars = [(-20.0, -20.0 + L, "-"), (-L / 2, L / 2, None), (20.0 - L, 20.0, "+")]
    for (x0, x1, nose) in cars:
        _train_car(b, x0, x1, nose)
    for (xa, xb) in ((-20.0 + L, -L / 2), (L / 2, 20.0 - L)):
        b.box("rubber", xa - 0.05, -1.05, 0.62, xb + 0.05, 1.05, 3.12, bevel=0.03)
        b.box("metal_dark", xa - 0.05, -0.15, 0.5, xb + 0.05, 0.15, 0.62, bevel=0.01)
