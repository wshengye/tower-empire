"""Milestone 6 twin tower: the sky bridge segment and the sky pavilion.

    sky_bridge_segment  1 tile (2 m), tiles seamlessly in X like the lobby segments:
                        an enclosed glass walkway with no back wall: a glazed back,
                        a shallow glass barrel roof on steel ribs (half ribs on the tile
                        edges), a timber runner down the walk, a planter strip along the
                        glass with a warm under-glow.
    sky_pavilion        (20 tiles) glass crown pavilion: a diagrid glass back over a dusk
                        panorama, a sculptural canopy of undulating white fins with warm
                        cove light, a viewing lounge, a small bar, a twisting brass
                        sculpture and a host stand at the entry end.

Anchor tags: sky_pavilion  stand view, stand drinks, seat lounge, seat bar,
                           staff bartender, staff host
"""

import math

from . import materials, props
from .props import HIP_ARMCHAIR, plant
from .rooms import CEIL, D, H, ROOM_ALIAS, WALL
from .rooms_destinations import _ellipse_xz, _open_shell
from .rooms_homes import downlights

R = materials.register
R("tt_dusk_top", "#3A4F8E", 0.9)            # dusk panorama
R("tt_dusk_mid", "#9A80B2", 0.9)
R("tt_dusk_low", "#F2A673", 0.9)
R("tt_cloud", "#EBB9A4", 0.9)
R("tt_city", "#2D3245", 0.9)
R("tt_city_far", "#5A5876", 0.9)
R("EMIT_tt_glow", "#F2B07A", 0.5, emit="#FFB36B", strength=2.6)
R("EMIT_tt_city", "#F0C48E", 0.5, emit="#FFC47F", strength=3.0)
R("EMIT_tt_amber", "#E9A35A", 0.4, emit="#FF9A48", strength=2.6)


# =====================================================================
# Sky bridge segment (1 tile)
# =====================================================================
ARCH_Z0 = 3.08            # springing line of the glass barrel roof (front and back eaves)
ARCH_TOP = H              # the glass at the crown (top of the tile)
ARCH_Y1 = 7.82            # back eave = the glazed back


def _arch_z(y):
    return ARCH_Z0 + (ARCH_TOP - ARCH_Z0) * math.sin(math.pi * y / ARCH_Y1)


def sky_bridge_segment(b):
    """Everything that crosses x = 0 or x = 2 is a plain extrusion along X, or a half
    member mirrored on the two edges, so tiles repeat seamlessly."""
    W = 2.0
    b.alias.update(ROOM_ALIAS)
    # floor: pale stone with joints, a timber runner down the walk, the front nosing
    b.box("stone_pale", 0, 0, 0, W, ARCH_Y1, 0.01, bevel=0)
    for y in (1.3, 6.2):
        b.box("stone_light", 0, y - 0.004, 0.01, W, y + 0.004, 0.0105, bevel=0)
    for (x0, x1) in ((0.0, 0.004), (W - 0.004, W)):
        b.box("stone_light", x0, 0.06, 0.01, x1, ARCH_Y1, 0.0105, bevel=0)
    b.box("stone_dark", 0, 0.0, 0.0, W, 0.06, 0.012, bevel=0)
    b.box("oak", 0, 2.5, 0.01, W, 5.1, 0.016, bevel=0)
    for k in range(11):
        y = 2.5 + k * 0.26
        b.box("walnut", 0, y - 0.006, 0.016, W, y + 0.006, 0.0165, bevel=0)
    # glazed back with half mullions on the tile edges, sill and eave beams
    b.box("GLASS_window", 0, ARCH_Y1 - 0.008, 0.0, W, ARCH_Y1 + 0.008, ARCH_Z0, bevel=0)
    for (x0, x1) in ((0.0, 0.03), (W - 0.03, W)):
        b.box("metal_frame", x0, ARCH_Y1 - 0.04, 0.0, x1, ARCH_Y1 + 0.03, ARCH_Z0, bevel=0)
    b.box("metal_frame", 0, ARCH_Y1 - 0.05, 0.0, W, ARCH_Y1 + 0.04, 0.08, bevel=0)
    b.box("metal_frame", 0, ARCH_Y1 - 0.1, ARCH_Z0 - 0.12, W, D, ARCH_Z0, bevel=0)
    b.box("metal_frame", 0, 0.0, ARCH_Z0 - 0.12, W, 0.14, ARCH_Z0, bevel=0)
    b.box("EMIT_warm", 0, 0.03, ARCH_Z0 - 0.126, W, 0.11, ARCH_Z0 - 0.12, bevel=0)     # eave downlight line
    # glass barrel roof: a ribbon of quads (seen from both sides in the game)
    n = 18
    ys = [ARCH_Y1 * i / n for i in range(n + 1)]
    for y0, y1 in zip(ys[:-1], ys[1:]):
        z0, z1 = _arch_z(y0), _arch_z(y1)
        b.poly("GLASS_window", [(0, y0, z0), (W, y0, z0), (W, y1, z1), (0, y1, z1)])
    # steel ribs: half ribs on each tile edge, each a curved band under the glass
    outer = [(y, _arch_z(y)) for y in ys]
    inner = [(y, _arch_z(y) - 0.09) for y in reversed(ys)]
    for (x0, x1) in ((0.0, 0.035), (W - 0.035, W)):
        b.prism("metal_frame", outer + inner, x0, x1, axis="x", bevel=0)
    # purlins along the walk
    for y in (ARCH_Y1 * 0.25, ARCH_Y1 * 0.5, ARCH_Y1 * 0.75):
        z = _arch_z(y)
        b.box("metal_frame", 0, y - 0.025, z - 0.06, W, y + 0.025, z - 0.004, bevel=0)
    # planter strip along the glass with an under-glow line
    b.box("stone_light", 0, 7.12, 0.0, W, ARCH_Y1 - 0.06, 0.42, bevel=0.012, axes="x")
    b.box("soil", 0, 7.17, 0.42, W, ARCH_Y1 - 0.11, 0.425, bevel=0)
    b.box("oak", 0, 6.82, 0.42, W, 7.16, 0.46, bevel=0.012, axes="x")      # bench ledge along the planter
    b.box("stone_light", 0, 6.86, 0.0, W, 7.12, 0.42, bevel=0)
    b.box("EMIT_warm", 0, 6.845, 0.04, W, 6.86, 0.06, bevel=0)
    for (x, s) in ((0.45, 1.0), (1.05, 0.8), (1.6, 0.95)):
        b.ico("plant", x, 7.45, 0.55 + 0.1 * s, 0.24 * s, jitter=0.2, scale=(1.1, 0.8, 1.0))
    b.ico("plant_dark", 0.8, 7.5, 0.62, 0.2, jitter=0.2, scale=(1.2, 0.8, 1.1))
    b.rod("bark", (1.05, 7.45, 0.42), (1.08, 7.45, 1.05), 0.02, n=5)
    b.ico("plant", 1.08, 7.45, 1.2, 0.26, jitter=0.18, scale=(1.0, 0.9, 1.1))


# =====================================================================
# Dusk panorama (the pavilion's view)
# =====================================================================
def _dusk_view(b, x0, x1, horizon=1.2):
    """Sunset panorama painted on the back plane (y = 7.97 .. 8): sky bands from deep
    blue to peach, lit clouds, a low sun in the glow, silhouetted towers and city blocks
    with warm windows coming on."""
    yp = D - 0.03
    rng = b.rng
    b.box("tt_city_far", x0, yp, 0.0, x1, D, horizon, bevel=0)
    b.box("tt_dusk_low", x0, yp, horizon, x1, D, 1.95, bevel=0)
    b.box("tt_dusk_mid", x0, yp, 1.95, x1, D, 2.75, bevel=0)
    b.box("tt_dusk_top", x0, yp, 2.75, x1, D, H, bevel=0)
    b.quad_y("EMIT_tt_glow", x0, horizon - 0.02, x1, horizon + 0.16, yp - 0.001)
    sx = x0 + (x1 - x0) * 0.62
    b.poly("EMIT_tt_glow", _ellipse_xz(sx, horizon + 0.12, 0.42, 0.42, yp - 0.0015, n=20))
    x = x0 + rng.uniform(0.2, 1.5)
    while True:
        a = rng.uniform(0.8, 1.8)
        c = a * rng.uniform(0.07, 0.11)
        cx = x + a
        if cx + a * 1.3 > x1:
            break
        z = rng.uniform(1.9, 3.3)
        b.poly("tt_cloud", _ellipse_xz(cx, z, a, c, yp - 0.002))
        b.poly("tt_cloud", _ellipse_xz(cx + a * 0.4, z + c * 0.6, a * 0.5, c * 1.1, yp - 0.003))
        x = cx + a + rng.uniform(1.4, 4.0)
    # neighbouring supertalls in silhouette, a few lit windows
    n = max(2, int((x1 - x0) / 6.0))
    for k in range(n):
        cx = x0 + (k + rng.uniform(0.25, 0.75)) * (x1 - x0) / n
        if abs(cx - sx) < 0.8:
            cx += 1.6
        w = rng.uniform(0.3, 0.6)
        top = rng.uniform(1.8, 2.9)
        y = yp - 0.009
        b.quad_y("tt_city", cx - w / 2, 0.0, cx + w / 2, top, y)
        b.poly("tt_city", [(cx - w / 2, y, top), (cx + w / 2, y, top), (cx + w * 0.15, y, top + w * 0.8),
                           (cx - w * 0.15, y, top + w * 0.8)])
        b.quad_y("tt_city", cx - 0.012, top + w * 0.8, cx + 0.012, top + w * 0.8 + 0.3, y)
        b.quad_y("EMIT_tt_city", cx - 0.01, top + w * 0.8 + 0.27, cx + 0.01, top + w * 0.8 + 0.3, y - 0.001)
        for r in range(int(top / 0.14)):
            if rng.random() < 0.4:
                wx = rng.uniform(cx - w / 2 + 0.04, cx + w / 2 - 0.1)
                b.quad_y("EMIT_tt_city", wx, 0.1 + r * 0.14, wx + 0.06, 0.14 + r * 0.14, y - 0.001)
    for li, (dy, (d0, d1), (w0, w1), mat) in enumerate((
            (0.012, (0.05, 0.35), (0.3, 0.9), "tt_city_far"),
            (0.018, (0.4, 0.95), (0.5, 1.4), "tt_city"))):
        y = yp - dy
        x = x0
        while x < x1 - 0.05:
            w = min(rng.uniform(w0, w1), x1 - x)
            top = horizon - rng.uniform(d0, d1)
            b.quad_y(mat, x, 0.0, x + w, top, y)
            if li == 1:
                for r in range(int(top / 0.13)):
                    for _ in range(2):
                        if rng.random() < 0.3:
                            wx = rng.uniform(x + 0.04, x + w - 0.1)
                            zz = 0.06 + r * 0.13
                            b.quad_y("EMIT_tt_city", wx, zz, wx + 0.06, zz + 0.04, y - 0.0007)
            x += w + rng.uniform(0.0, 0.08)


# =====================================================================
# Sky pavilion (20 tiles)
# =====================================================================
GLASS_Y = 7.7             # the crown's glass plane
SILL_Y0 = 7.45            # front of the stone sill under the glass
CANOPY_X0, CANOPY_X1 = 7.6, 32.4


def _flat_bar(b, mat, p0, p1, y, w=0.06, t=0.04):
    """Flat bar from p0 to p1 (x, z) in the plane at depth y."""
    (xa, za), (xb, zb) = p0, p1
    L = math.hypot(xb - xa, zb - za)
    with b.at((xa + xb) / 2, y, (za + zb) / 2, ry=-math.degrees(math.atan2(zb - za, xb - xa))):
        b.box(mat, -L / 2, -t / 2, -w / 2, L / 2, t / 2, w / 2, bevel=0)


def _fin_depth(x, y, y0, y1):
    """How far a canopy fin hangs below the ceiling: deepest at the front, where the cut
    ends of the fins draw a wave across the room, rising toward the glass."""
    t = (y - y0) / (y1 - y0)
    wave = 0.5 + 0.5 * math.sin(2 * math.pi * (x - CANOPY_X0) / 12.4 - 2 * math.pi * t * 0.55)
    return 0.12 + (0.2 + 0.68 * wave) * (1.0 - t) ** 1.4


def _sculpture(b, x, y):
    """'The crown': stacked brass frames twisting up round a glowing core."""
    b.cyl("stone_light", x, y, 0.0, 0.7, 0.3, n=24, bevel=0.02)
    b.cyl("EMIT_warm", x, y, 0.3, 0.06, 2.15, n=10)
    n = 10
    for k in range(n):
        z = 0.42 + k * 0.22
        s = (0.62 + 0.36 * abs(k - (n - 1) / 2) / ((n - 1) / 2)) / 2
        with b.at(x, y, z, rz=11 * k):
            for (x0, y0, x1, y1) in ((-s, -s, s, -s + 0.04), (-s, s - 0.04, s, s), (-s, -s + 0.04, -s + 0.04, s - 0.04),
                                     (s - 0.04, -s + 0.04, s, s - 0.04)):
                b.box("brass", x0, y0, -0.02, x1, y1, 0.02, bevel=0)
            b.box("brass", -s + 0.04, -0.012, -0.012, s - 0.04, 0.012, 0.012, bevel=0)   # cross bar through the core


def _armchair(b, fabric="fabric_cream", legs="walnut"):
    """props.armchair's shape (so HIP_ARMCHAIR fits) with single-segment bevels."""
    b.box(fabric, -0.42, -0.4, 0.14, 0.42, 0.4, 0.42, bevel=0.035)
    b.box(fabric, -0.3, -0.38, 0.42, 0.3, 0.2, 0.52, bevel=0.04)
    with b.at(0, 0.3, 0.38, rx=-10):
        b.box(fabric, -0.42, -0.1, 0.0, 0.42, 0.1, 0.55, bevel=0.05)
    for sx in (-1, 1):
        b.box(fabric, sx * 0.36 - 0.06, -0.4, 0.14, sx * 0.36 + 0.06, 0.38, 0.66, bevel=0.04)
        for sy in (-1, 1):
            b.rod(legs, (sx * 0.33, sy * 0.31, 0.15), (sx * 0.37, sy * 0.35, 0.0), 0.02, n=5)


def sky_pavilion(b):
    W = 40.0
    _open_shell(b, W, floor="stone_warm", wall="paint_charcoal", ceiling="plaster_dark", ceil_to=GLASS_Y + 0.05,
                floor_to=GLASS_Y + 0.05, skirting=None)
    b.alias.update({"rubber": "metal_black", "bottle_clear": "bottle_green", "plant_dark": "plant",
                    "metal_brushed": "brass", "tt_city_far": "tt_dusk_mid"})
    rng = b.rng

    # --- the crown: diagrid glass back over the dusk view ------------------------------------
    _dusk_view(b, WALL, W - WALL)
    b.box("GLASS_window", WALL, GLASS_Y, 0.12, W - WALL, GLASS_Y + 0.012, CEIL, bevel=0)
    b.box("stone_dark", WALL, SILL_Y0, 0.0, W - WALL, GLASS_Y + 0.05, 0.12, bevel=0.01, axes="x")
    b.box("EMIT_tt_amber", WALL, SILL_Y0 - 0.004, 0.085, W - WALL, SILL_Y0, 0.1, bevel=0)
    b.box("brass", WALL, GLASS_Y - 0.08, CEIL - 0.08, W - WALL, GLASS_Y, CEIL, bevel=0)
    m = (W - 2 * WALL) / 16
    z0, z1 = 0.12, CEIL - 0.04
    for i in range(16):
        xa = WALL + i * m
        _flat_bar(b, "brass", (xa, z0), (xa + m, z1), GLASS_Y - 0.035)
        _flat_bar(b, "brass", (xa + m, z0), (xa, z1), GLASS_Y - 0.035)
    for i in range(17):                       # uplights at the diagrid's foot nodes
        xa = min(max(WALL + i * m, WALL + 0.12), W - WALL - 0.12)
        b.box("metal_black", xa - 0.1, GLASS_Y - 0.2, 0.12, xa + 0.1, GLASS_Y - 0.08, 0.15, bevel=0.01)
        b.box("EMIT_warm", xa - 0.08, GLASS_Y - 0.18, 0.15, xa + 0.08, GLASS_Y - 0.1, 0.153, bevel=0)

    # --- sculptural canopy: undulating white fins with cove light between ----------------------
    fy0, fy1 = 0.35, 7.3
    nb = 9
    x = CANOPY_X0
    while x <= CANOPY_X1 + 1e-6:
        bottom = []
        for k in range(nb + 1):
            y = fy1 - (fy1 - fy0) * k / nb
            bottom.append((y, CEIL - _fin_depth(x, y, fy0, fy1)))
        b.prism("paint_white", [(fy0, CEIL), (fy1, CEIL)] + bottom, x - 0.02, x + 0.02, axis="x", bevel=0)
        x += 0.5
    for y in (1.9, 3.9, 5.9):
        b.box("EMIT_warm", CANOPY_X0, y - 0.07, CEIL - 0.006, CANOPY_X1, y + 0.07, CEIL - 0.002, bevel=0)

    # --- the bar (left end) ------------------------------------------------------------------------
    # back bar on the left wall: cabinet, backlit panel, brass shelves of bottles
    b.box("walnut", WALL, 1.2, 0.0, 0.62, 6.8, 0.95, bevel=0.01)
    b.box("stone_light", WALL, 1.18, 0.95, 0.66, 6.82, 0.99, bevel=0.008)
    b.box("EMIT_tt_amber", WALL, 1.4, 1.15, WALL + 0.012, 6.6, 2.95, bevel=0)
    for y in (1.3, 6.5):
        b.box("walnut", WALL, y, 0.99, 0.42, y + 0.1, 3.1, bevel=0.008)
    b.box("walnut", WALL, 1.3, 2.95, 0.42, 6.6, 3.1, bevel=0.008)
    bottles = ("bottle_green", "bottle_amber", "bottle_amber")
    for z in (1.15, 1.6, 2.05, 2.5):
        b.box("brass", WALL, 1.4, z - 0.015, 0.4, 6.5, z, bevel=0.004)
        for i in range(9):
            y = 1.65 + i * 0.58 + rng.uniform(-0.05, 0.05)
            props.bottle(b, 0.26, y, z, bottles[rng.randrange(3)], h=rng.uniform(0.26, 0.34), r=0.035)
    # the counter, parallel to the wall, a fluted walnut front facing the room
    cx0, cx1, cy0, cy1 = 2.0, 2.6, 1.6, 6.2
    b.box("walnut", cx0, cy0, 0.0, cx1, cy1, 1.04, bevel=0.012)
    for k in range(18):
        y = cy0 + 0.06 + k * (cy1 - cy0 - 0.12) / 17
        b.cyl("walnut", cx1, y, 0.12, 0.03, 0.85, n=8)
    b.box("EMIT_tt_amber", cx1 + 0.01, cy0 + 0.05, 0.98, cx1 + 0.02, cy1 - 0.05, 1.0, bevel=0)
    b.box("stone_light", cx0 - 0.05, cy0 - 0.05, 1.04, cx1 + 0.06, cy1 + 0.05, 1.08, bevel=0.012, seg=2)
    b.rod("brass", (cx1 + 0.1, cy0 + 0.1, 0.22), (cx1 + 0.1, cy1 - 0.1, 0.22), 0.022, n=8)
    for y in (cy0 + 0.3, (cy0 + cy1) / 2, cy1 - 0.3):
        b.rod("brass", (cx1 + 0.1, y, 0.22), (cx1, y, 0.22), 0.012, n=6)
    for i in range(3):
        b.cyl("bottle_green", 2.3, 2.6 + i * 1.3, 1.08, 0.035, 0.12, n=8)
    for k, y in enumerate((2.4, 3.4, 4.4, 5.4)):
        with b.at(cx1 + 0.62, y, 0, rz=-90):
            props.bar_stool(b, seat="leather_black", frame="brass", h=0.76)
            b.anchor("seat", 0, 0, 0.77, tag="bar")          # stools face the bar
    b.anchor("staff", 1.3, 3.9, 0, facing=90, tag="bartender")
    for y in (2.4, 3.9, 5.4):
        with b.at(2.3, y, 0):
            props.pendant(b, drop=1.25, ceiling=CEIL, shade="brass", style="globe", r=0.13)
    with b.at(6.9, 6.95, 0):
        plant(b, h=1.7, pot_r=0.26, style="ficus", pot="pot_dark")

    # --- viewing lounge under the canopy ------------------------------------------------------------
    for cx in (12.0, 20.0, 28.0):
        for sx in (-1, 1):
            with b.at(cx + sx * 0.7, 5.1, 0, rz=180):
                _armchair(b)
                b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
        with b.at(cx, 5.15, 0):
            props.round_table(b, r=0.2, h=0.5, top="marble", frame="brass")
        b.cyl("EMIT_warm", cx, 5.15, 0.5, 0.025, 0.06, n=8)
    for k in range(12):
        b.anchor("stand", 9.0 + 2.0 * k, 6.95, 0, facing=180, tag="view")
    _sculpture(b, 20.0, 2.9)

    # --- entry end: host stand and high tables ----------------------------------------------------
    with b.at(35.2, 2.4, 0):
        b.box("walnut", -0.45, -0.25, 0.0, 0.45, 0.25, 1.05, bevel=0.015)
        b.box("brass", -0.48, -0.28, 1.05, 0.48, 0.28, 1.09, bevel=0.008)
        b.box("EMIT_tt_amber", -0.4, -0.255, 0.06, 0.4, -0.25, 0.09, bevel=0)
        b.cyl("brass", 0.3, 0.05, 1.09, 0.06, 0.02, n=10)
        b.cyl("brass", 0.3, 0.05, 1.11, 0.012, 0.25, n=6)
        b.cyl("EMIT_warm", 0.3, 0.05, 1.32, 0.07, 0.1, n=10, r2=0.05)
    b.anchor("staff", 35.2, 3.05, 0, facing=0, tag="host")
    for (tx, ty) in ((34.2, 5.4), (37.6, 4.8)):
        with b.at(tx, ty, 0):
            props.round_table(b, r=0.35, h=1.05, top="marble", frame="brass")
            b.cyl("brass", 0, 0, 0.0, 0.24, 0.025, n=16)
        b.cyl("EMIT_warm", tx, ty, 1.05, 0.03, 0.07, n=8)
        b.anchor("stand", tx - 0.62, ty, 0, facing=90, tag="drinks")
        b.anchor("stand", tx + 0.62, ty, 0, facing=-90, tag="drinks")
    with b.at(39.25, 6.95, 0):
        plant(b, h=1.8, pot_r=0.28, style="ficus", pot="pot_dark")
    with b.at(32.9, 6.95, 0):
        plant(b, h=1.3, pot_r=0.22, style="blades", pot="pot_dark")
    downlights(b, (34.0, 36.5, 38.6), (1.8, 4.4), trim="brass", mat="EMIT_warm")
    downlights(b, (4.2, 6.0), (1.8, 4.4), trim="brass", mat="EMIT_warm")
