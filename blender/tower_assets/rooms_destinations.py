"""Milestone 4 destination rooms: observation deck, sky garden, expo hall, sky arena.

Same frame as rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back
from the open front, z in [0, 3.7]; side walls 0.1 m thick inside the
footprint, no front wall. People anchors use b.anchor() (see rooms.py).

    observation_deck (12 tiles) ticketed viewing deck: outward-leaning glass over a
                                daytime city panorama, coin-op viewers, a glass-floor
                                "sky walk" bay, benches, ticket desk and souvenir shop
    sky_garden       (16 tiles) indoor garden: a winding stone path through lawn,
                                small trees, planters, a pond with a stone cascade,
                                timber benches, a living wall and skylights
    expo_hall        (30 tiles) exhibition hall: registration desk at the left end,
                                a row of exhibitor booths along the back, island stands
                                in the middle (concept car, robot arm, VR, energy),
                                hanging banners and two open aisles
    sky_arena        (40 tiles) single-floor arena: a stage with an LED wall, a thrust
                                runway and a lighting truss at the centre; shallow
                                tiered stands rising to both ends and behind the court;
                                a food & drink concourse on the left, merch on the right

Anchor tags (the game reads them, see src/render/roomlife.ts):
    observation_deck  stand view, stand telescope, seat bench, stand queue,
                      browse souvenir, staff tickets, staff shop
    sky_garden        stand stroll, stand pond, seat bench
    expo_hall         browse booth, stand aisle, stand queue, staff exhibitor,
                      staff registration
    sky_arena         seat table (audience, named like the ballroom's guest seats),
                      stand dance (standing crowd on the floor), stand drinks
                      (concession queue), staff band, staff speaker, staff bar,
                      staff usher, staff merch
"""

import math

from . import materials
from .props import HIP_SIDE_CHAIR, bar_stool, hip_stool, plant, side_chair
from .rooms import BACK, CEIL, D, H, ROOM_ALIAS, WALL, hung_linear, linear_light
from .rooms_homes import downlights

R = materials.register

# --- palette ------------------------------------------------------------------------
# daytime panorama (matte bands; the game lights them like any other surface)
R("dest_sky_top", "#6AA3DC", 1.0)
R("dest_sky_mid", "#98C2EA", 1.0)
R("dest_sky_low", "#CBE0F0", 1.0)
R("dest_haze", "#C3CFD6", 1.0)
R("dest_cloud", "#F4F6F8", 1.0)
R("dest_tower", "#8296A8", 0.6, metal=0.1)
R("dest_tower_dark", "#566A7C", 0.6, metal=0.1)
R("EMIT_dest_haze", "#F6E7D2", 0.6, emit="#FFE2BC", strength=2.0)   # sunlit haze on the horizon
R("EMIT_dest_city", "#F3E2C4", 0.5, emit="#FFD08A", strength=3.0)
# interiors
R("dest_leather", "#8C5B3B", 0.5)            # tan leather upholstery
R("dest_scope", "#2F5D7C", 0.35, metal=0.4)   # viewer housings
R("EMIT_dest_glow", "#F2E3C8", 0.4, emit="#FFD9A0", strength=3.0)
R("EMIT_dest_day", "#F6F1E6", 0.4, emit="#FFF2DC", strength=3.0)   # skylights
R("EMIT_dest_cyan", "#BDEFF5", 0.3, emit="#5EEBFF", strength=3.5)
# garden
R("dest_lawn", "#5F7F45", 0.95)
R("dest_path", "#D6CBB6", 0.6)
R("dest_stone", "#8E8A82", 0.7)
R("dest_water", "#2E6476", 0.08)
R("GLASS_dest_water", "#A6D3E0", 0.05, alpha=0.3)
R("dest_livewall", "#3B5A33", 0.9)
R("dest_canopy", "#83A752", 0.7)            # sunlit tree canopies
# expo
R("dest_carpet", "#666C74", 1.0)
R("dest_aisle", "#2F4C78", 1.0)
R("dest_booth_a", "#E3E1DC", 0.6)            # light booth walls
R("dest_booth_b", "#2C3440", 0.5)            # dark booth walls
R("dest_accent_teal", "#2E9C9A", 0.5)
R("dest_accent_coral", "#E0654F", 0.5)
R("dest_accent_violet", "#6A55B8", 0.5)
R("dest_accent_lime", "#9CC444", 0.5)
R("dest_car", "#E6E8EA", 0.2, metal=0.6)     # concept car paint
R("GLASS_dest_car", "#202A33", 0.05, alpha=0.4)
R("dest_robot", "#E9A23B", 0.4, metal=0.2)   # industrial robot orange
R("dest_solar", "#1E2B44", 0.15, metal=0.5)
# arena
R("dest_court", "#B88A5A", 0.35)
R("dest_court_line", "#F1EEE6", 0.5)
R("dest_tier", "#555B64", 0.8)
R("dest_seat", "#24477E", 0.45)
R("dest_seat_b", "#B8353B", 0.45)
R("dest_stage", "#16171A", 0.5)
R("EMIT_dest_led", "#F5D2E8", 0.3, emit="#FF5FC8", strength=3.5)


# =====================================================================
# shared helpers
# =====================================================================
def _open_shell(b, W, floor, wall="paint_white", ceiling="paint_white", ceil_to=BACK, floor_to=BACK,
                skirting="paint_charcoal"):
    """Floor, side walls (running the full 8 m) and ceiling, but no back wall."""
    b.alias.update(ROOM_ALIAS)
    if floor:
        b.box(floor, WALL, 0, 0, W - WALL, floor_to, 0.01, bevel=0)
    b.box(wall, 0, 0, 0, WALL, D, H, bevel=0.012, axes="z")
    b.box(wall, W - WALL, 0, 0, W, D, H, bevel=0.012, axes="z")
    if ceiling:
        b.box(ceiling, WALL, 0, CEIL, W - WALL, ceil_to, H, bevel=0)
    if skirting:
        b.box(skirting, WALL, 0.0, 0.01, WALL + 0.015, floor_to, 0.09, bevel=0)
        b.box(skirting, W - WALL - 0.015, 0.0, 0.01, W - WALL, floor_to, 0.09, bevel=0)


def _ellipse_xz(cx, cz, a, c, y, n=10):
    """Flat ellipse in an XZ plane at depth y, facing -Y."""
    return [(cx + a * math.cos(2 * math.pi * k / n), y, cz + c * math.sin(2 * math.pi * k / n))
            for k in range(n)]


def _day_view(b, x0, x1, horizon=1.3, towers=True, clouds=True):
    """Daytime panorama seen from high up the tower, painted on the back plane
    (y = 7.97 .. 8): sky bands and clouds over a hazy horizon, city blocks below it
    (nearer blocks lower, each with a pale roof strip as if seen from above) and a
    few neighbouring supertalls rising past the horizon."""
    yp = D - 0.03
    b.box("dest_haze", x0, yp, 0.0, x1, D, horizon, bevel=0)
    b.box("dest_sky_low", x0, yp, horizon, x1, D, 2.15, bevel=0)
    b.box("dest_sky_mid", x0, yp, 2.15, x1, D, 2.95, bevel=0)
    b.box("dest_sky_top", x0, yp, 2.95, x1, D, H, bevel=0)
    b.quad_y("EMIT_dest_haze", x0, horizon - 0.02, x1, horizon + 0.12, yp - 0.001)
    rng = b.rng
    if clouds:
        x = x0 + rng.uniform(0.2, 1.5)
        while True:
            a = rng.uniform(0.7, 1.5)
            c = a * rng.uniform(0.12, 0.18)
            cx = x + a
            if cx + a * 1.3 > x1:
                break
            z = rng.uniform(2.2, 3.35)
            b.poly("dest_cloud", _ellipse_xz(cx, z, a, c, yp - 0.002))
            b.poly("dest_cloud", _ellipse_xz(cx + a * 0.35, z + c * 0.7, a * 0.55, c * 1.15, yp - 0.003))
            x = cx + a + rng.uniform(1.6, 4.5)
    if towers:
        n = max(2, int((x1 - x0) / 6.5))
        for k in range(n):
            cx = x0 + (k + rng.uniform(0.25, 0.75)) * (x1 - x0) / n
            w = rng.uniform(0.3, 0.6)
            top = rng.uniform(1.85, 2.9)
            y = yp - 0.009
            b.quad_y("dest_tower", cx - w / 2, 0.0, cx + w / 2, top, y)
            b.poly("dest_tower", [(cx - w / 2, y, top), (cx + w / 2, y, top), (cx + w * 0.18, y, top + w * 0.7),
                                  (cx - w * 0.18, y, top + w * 0.7)])
            b.quad_y("dest_tower", cx - 0.012, top + w * 0.7, cx + 0.012, top + w * 0.7 + 0.25, y)
            for r in range(int((top - horizon) / 0.12)):
                zz = horizon + 0.06 + r * 0.12
                b.quad_y("dest_cloud", cx - w / 2 + 0.03, zz, cx + w / 2 - 0.03, zz + 0.02, y - 0.001)
    layers = (  # depth offset, how far below the horizon the tops are, widths, colour
        (0.006, (0.04, 0.2), (0.25, 0.7), "dest_tower"),
        (0.012, (0.22, 0.55), (0.4, 1.0), "dest_tower"),
        (0.018, (0.55, 1.0), (0.6, 1.5), "dest_tower_dark"),
    )
    for li, (dy, (d0, d1), (w0, w1), mat) in enumerate(layers):
        y = yp - dy
        x = x0
        while x < x1 - 0.05:
            w = min(rng.uniform(w0, w1), x1 - x)
            top = horizon - rng.uniform(d0, d1)
            b.quad_y(mat, x, 0.0, x + w, top, y)
            b.quad_y("dest_cloud", x, top - 0.02 - 0.02 * li, x + w, top, y - 0.0005)
            if li == 2:
                for r in range(int(top / 0.16)):
                    if rng.random() < 0.35:
                        wx = rng.uniform(x + 0.05, x + w - 0.12)
                        zz = 0.08 + r * 0.16
                        b.quad_y("EMIT_dest_city", wx, zz, wx + 0.07, zz + 0.05, y - 0.0007)
            x += w + rng.uniform(0.0, 0.1)


def _stadium(cx, cy, w, d, n=6):
    """Rounded-end rectangle (long side along x) as 2D points, CCW from above."""
    r = d / 2
    pts = []
    for (ox, a0) in ((cx + w / 2 - r, -90), (cx - w / 2 + r, 90)):
        for i in range(n + 1):
            a = math.radians(a0 + 180 * i / n)
            pts.append((ox + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def _counter(b, cx, cy, w, d, h=1.05, body="walnut", top="stone_light", glow="EMIT_dest_glow"):
    """Free-standing counter with rounded ends, a stone top and a glowing kick line."""
    b.prism(body, _stadium(cx, cy, w - 0.06, d - 0.06), 0.0, h - 0.04, axis="z", bevel=0.01)
    b.prism(top, _stadium(cx, cy, w, d), h - 0.04, h, axis="z", bevel=0.01)
    if glow:
        b.prism(glow, _stadium(cx, cy, w - 0.04, d - 0.04), 0.03, 0.055, axis="z", bevel=0)


def _bench(b, w=1.7, d=0.46, h=0.45, top="dest_leather", base="metal_black"):
    """Backless upholstered bench on a recessed plinth; seat surface at h."""
    b.box(top, -w / 2, -d / 2, h - 0.1, w / 2, d / 2, h, bevel=0.03, seg=2)
    b.box(base, -w / 2 + 0.12, -d / 2 + 0.08, 0.0, w / 2 - 0.12, d / 2 - 0.08, h - 0.1, bevel=0.01)


def _hanging_sign(b, x, y, text, w=2.2, h=0.42, z=2.95, size=0.2, face="EMIT_dest_glow", panel="metal_black"):
    """Panel hung from the ceiling with glowing letters facing the camera."""
    b.box(panel, x - w / 2, y - 0.03, z, x + w / 2, y + 0.03, z + h, bevel=0.01)
    b.text(face, text, x, y - 0.032, z + h / 2, size, depth=0.006)
    for sx in (-1, 1):
        b.rod("metal_black", (x + sx * (w / 2 - 0.15), y, z + h), (x + sx * (w / 2 - 0.15), y, CEIL), 0.006, n=4,
              caps=False)


# =====================================================================
# Observation deck (12 tiles)
# =====================================================================
GY0, GZ0 = 7.3, 0.14      # foot of the leaning glass
GY1, GZ1 = 7.72, 3.48     # head (leans out toward the view)


def _telescope(b, x, y):
    """Coin-op binocular viewer: base, post and a head tilted down at the city;
    the eyepieces face -Y (toward whoever is looking)."""
    b.cyl("metal_black", x, y, 0.0, 0.2, 0.03, n=12, bevel=0.008)
    b.cyl("metal_brushed", x, y, 0.03, 0.045, 1.1, n=10)
    b.cyl("metal_black", x, y, 1.08, 0.07, 0.08, n=10)
    with b.at(x, y, 1.28, rx=-8):
        b.box("dest_scope", -0.22, -0.15, -0.11, 0.22, 0.15, 0.11, bevel=0.05, seg=2)
        b.box("metal_black", -0.23, -0.05, -0.04, 0.23, 0.05, 0.04, bevel=0.01)
        for sx in (-0.08, 0.08):
            b.cyl("metal_black", sx, -0.25, 0.03, 0.04, 0.1, n=10, axis="y")
            b.cyl("metal_black", sx, 0.15, 0.0, 0.07, 0.07, n=12, axis="y")
            b.cyl("GLASS_window", sx, 0.22, 0.0, 0.06, 0.005, n=12, axis="y")
        b.box("EMIT_dest_cyan", -0.1, -0.152, -0.08, 0.1, -0.15, -0.06, bevel=0)


def _tower_model(b, x, y):
    """Scale model of a supertall in a glass case on a plinth."""
    b.box("walnut", x - 0.32, y - 0.32, 0.0, x + 0.32, y + 0.32, 0.9, bevel=0.012)
    b.box("EMIT_dest_glow", x - 0.3, y - 0.3, 0.9, x + 0.3, y + 0.3, 0.92, bevel=0)
    b.box("GLASS_window", x - 0.28, y - 0.28, 0.92, x + 0.28, y + 0.28, 2.0, bevel=0)
    b.box("metal_black", x - 0.29, y - 0.29, 2.0, x + 0.29, y + 0.29, 2.03, bevel=0.005)
    b.cyl("dest_tower", x, y, 0.92, 0.11, 0.8, n=4, r2=0.07)
    b.cyl("dest_tower", x, y, 1.72, 0.07, 0.15, n=4, r2=0.03)
    b.rod("metal_brushed", (x, y, 1.87), (x, y, 1.98), 0.006, n=4)
    for k in range(6):
        b.cyl("GLASS_window", x, y, 1.0 + k * 0.12, 0.115 - k * 0.006, 0.02, n=4)


def observation_deck(b):
    W = 24.0
    _open_shell(b, W, floor=None, wall="paint_white", ceiling="paint_white", ceil_to=GY1, skirting="stone_dark")
    # pale stone floor with a glass-floor "sky walk" bay near the window
    sx0, sx1, sy0, sy1 = 10.3, 13.7, 5.75, 7.1
    for (x0, y0, x1, y1) in ((WALL, 0.0, W - WALL, sy0), (WALL, sy0, sx0, BACK), (sx1, sy0, W - WALL, BACK),
                             (sx0, sy1, sx1, BACK)):
        b.box("terrazzo", x0, y0, 0.0, x1, y1, 0.01, bevel=0)
    b.box("dest_tower_dark", sx0, sy0, 0.0, sx1, sy1, 0.002, bevel=0)   # the city far below
    rng = b.rng
    for k in range(5):
        b.box("dest_cloud", sx0, sy0 + 0.2 + k * 0.27, 0.002, sx1, sy0 + 0.23 + k * 0.27, 0.003, bevel=0)
    for k in range(6):
        b.box("dest_cloud", sx0 + 0.25 + k * 0.6, sy0, 0.002, sx0 + 0.28 + k * 0.6, sy1, 0.003, bevel=0)
    for _ in range(26):
        px, py = rng.uniform(sx0 + 0.1, sx1 - 0.1), rng.uniform(sy0 + 0.1, sy1 - 0.1)
        b.quad_z("EMIT_dest_city", px - 0.025, py - 0.025, px + 0.025, py + 0.025, 0.0035)
    b.box("GLASS_window", sx0, sy0, 0.006, sx1, sy1, 0.012, bevel=0)
    for (x0, y0, x1, y1) in ((sx0 - 0.05, sy0 - 0.05, sx1 + 0.05, sy0), (sx0 - 0.05, sy1, sx1 + 0.05, sy1 + 0.05),
                             (sx0 - 0.05, sy0, sx0, sy1), (sx1, sy0, sx1 + 0.05, sy1)):
        b.box("metal_black", x0, y0, 0.0, x1, y1, 0.014, bevel=0)
    b.box("EMIT_dest_cyan", sx0, sy0 - 0.012, 0.011, sx1, sy0, 0.014, bevel=0)
    # dark inlay line parallel to the glass
    b.box("stone_dark", WALL, 6.3, 0.0, sx0 - 0.05, 6.36, 0.0105, bevel=0)
    b.box("stone_dark", sx1 + 0.05, 6.3, 0.0, W - WALL, 6.36, 0.0105, bevel=0)

    # --- the leaning window wall over the panorama -----------------------------------
    _day_view(b, WALL, W - WALL)
    b.box("stone_dark", WALL, 7.1, 0.0, W - WALL, D - 0.04, GZ0, bevel=0.01, axes="x")       # sill
    b.box("EMIT_dest_glow", WALL, 7.096, GZ0 - 0.035, W - WALL, 7.1, GZ0 - 0.015, bevel=0)
    t = 0.006
    b.prism("GLASS_window", [(GY0 - t, GZ0), (GY0 + t, GZ0), (GY1 + t, GZ1), (GY1 - t, GZ1)],
            WALL, W - WALL, axis="x", bevel=0)
    n = 12
    for i in range(n + 1):
        x = WALL + i * (W - 2 * WALL) / n
        x0, x1 = max(WALL, x - 0.03), min(W - WALL, x + 0.03)
        b.prism("metal_black", [(GY0 - 0.035, GZ0), (GY0 + 0.025, GZ0), (GY1 + 0.025, GZ1), (GY1 - 0.035, GZ1)],
                x0, x1, axis="x", bevel=0)
    # glass head: a soffit sloping from the ceiling out to the top of the glass
    b.box("paint_white", WALL, GY1 - 0.12, GZ1, W - WALL, D - 0.04, H, bevel=0)
    b.box("metal_black", WALL, GY1 - 0.06, GZ1 - 0.03, W - WALL, GY1 + 0.04, GZ1, bevel=0)
    b.box("EMIT_dest_glow", WALL, GY1 - 0.2, CEIL - 0.012, W - WALL, GY1 - 0.13, CEIL - 0.004, bevel=0)

    # --- coin-op viewers and the people along the glass ---------------------------
    scopes = (6.6, 9.6, 14.6, 17.6)
    for x in scopes:
        _telescope(b, x, 6.9)
        b.anchor("stand", x, 6.38, 0, facing=180, tag="telescope")
    views = (1.2, 2.0, 3.4, 4.1, 5.2, 7.9, 8.55, 10.8, 11.5, 12.2, 13.1, 15.9, 16.55, 18.9, 20.3, 21.4)
    for x in views:
        b.anchor("stand", x, 6.9, 0, facing=180, tag="view")
    # benches facing the view
    for x in (8.2, 15.8):
        with b.at(x, 4.35, 0, rz=180):
            _bench(b, w=1.9)
            for dx in (-0.45, 0.45):
                b.anchor("seat", dx, 0.0, 0.45, tag="bench")

    # --- ticket desk (left) ---------------------------------------------------------
    _counter(b, 2.4, 2.75, 2.9, 0.62, body="walnut", top="stone_light")
    with b.at(1.75, 2.65, 1.05):
        b.box("screen_bezel", -0.18, -0.015, 0.0, 0.18, 0.015, 0.26, bevel=0.005)
        b.box("EMIT_screen", -0.165, -0.02, 0.02, 0.165, -0.015, 0.24, bevel=0)
    with b.at(3.05, 2.85, 1.05, rz=180):
        b.box("screen_bezel", -0.2, -0.015, 0.06, 0.2, 0.015, 0.32, bevel=0.005)
        b.box("EMIT_screen", -0.185, -0.02, 0.08, 0.185, -0.015, 0.3, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.08, bevel=0.004)
    b.anchor("staff", 2.4, 3.55, 0, facing=0, tag="tickets")
    for (x, y) in ((2.0, 2.05), (2.25, 1.2)):
        b.anchor("stand", x, y, 0, facing=180, tag="queue")
    _hanging_sign(b, 2.4, 2.75, "TICKETS", w=2.0)
    # an altitude display on the left wall and the tower model by the entrance
    with b.at(WALL, 5.4, 0, rz=90):
        b.box("screen_bezel", -1.2, -0.04, 0.95, 1.2, 0.0, 2.75, bevel=0.008)
        b.box("EMIT_screen", -1.16, -0.045, 0.99, 1.16, -0.04, 2.71, bevel=0)
        b.box("EMIT_dest_cyan", -0.06, -0.05, 1.12, 0.06, -0.045, 2.5, bevel=0)
        for k in range(6):
            z = 1.2 + k * 0.24
            b.box("EMIT_dest_glow", 0.15, -0.05, z, 0.15 + 0.2 + 0.08 * (k % 3), -0.045, z + 0.04, bevel=0)
        b.text("EMIT_dest_glow", "412 M", -0.55, -0.05, 2.45, 0.2, depth=0.004)
    _tower_model(b, 4.7, 4.3)
    with b.at(0.6, 0.8, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus", pot="pot_dark")

    # --- souvenir shop (right) ------------------------------------------------------
    _counter(b, 20.7, 2.85, 2.4, 0.6, body="walnut", top="stone_light")
    with b.at(20.2, 2.75, 1.05):
        b.box("screen_bezel", -0.15, -0.015, 0.0, 0.15, 0.015, 0.22, bevel=0.005)
        b.box("EMIT_screen", -0.135, -0.02, 0.02, 0.135, -0.015, 0.2, bevel=0)
    for k in range(4):   # gift bags on the counter
        b.box(("dest_scope", "prod_white", "dest_scope", "fabric_mustard")[k], 20.85 + k * 0.17, 2.72, 1.05,
              20.98 + k * 0.17, 2.82, 1.28, bevel=0.006)
    b.anchor("staff", 20.7, 3.65, 0, facing=0, tag="shop")
    b.anchor("stand", 20.45, 2.15, 0, facing=180, tag="queue")
    _hanging_sign(b, 20.7, 2.85, "GIFTS", w=1.6)
    with b.at(W - WALL, 3.6, 0, rz=-90):   # shelves on the right wall, front faces -X
        L = 5.2
        b.box("walnut", -L / 2, -0.42, 0.0, L / 2, 0.0, 0.12, bevel=0.006)
        b.box("walnut", -L / 2, -0.03, 0.12, L / 2, 0.0, 2.3, bevel=0)
        for k in range(5):
            xx = -L / 2 + k * L / 4
            b.box("walnut", xx - 0.02, -0.42, 0.12, xx + 0.02, 0.0, 2.3, bevel=0.004)
        for z in (0.6, 1.1, 1.6, 2.1):
            b.box("walnut", -L / 2, -0.4, z - 0.03, L / 2, 0.0, z, bevel=0.004)
            b.box("EMIT_dest_glow", -L / 2 + 0.05, -0.38, z - 0.032, L / 2 - 0.05, -0.36, z - 0.03, bevel=0)
            x = -L / 2 + 0.12
            while x < L / 2 - 0.2:
                kind = rng.randrange(4)
                if kind == 0:     # little tower models
                    b.cyl("metal_brushed", x + 0.05, -0.2, z, 0.03, rng.uniform(0.2, 0.36), n=4, r2=0.012)
                    x += 0.13
                elif kind == 1:   # snow globes
                    b.cyl("walnut", x + 0.06, -0.2, z, 0.05, 0.04, n=8)
                    b.sphere("GLASS_window", x + 0.06, -0.2, z + 0.1, 0.06, u=8, v=6)
                    x += 0.16
                elif kind == 2:   # boxed gifts
                    m = ("dest_scope", "fabric_mustard", "prod_white", "dest_leather")[rng.randrange(4)]
                    b.box(m, x, -0.32, z, x + 0.22, -0.1, z + rng.uniform(0.12, 0.3), bevel=0.006)
                    x += 0.27
                else:             # plush toys
                    m = ("prod_white", "fabric_mustard", "dest_leather")[rng.randrange(3)]
                    b.ico(m, x + 0.09, -0.2, z + 0.09, 0.09, subdiv=1, scale=(1, 0.9, 1))
                    b.ico(m, x + 0.09, -0.2, z + 0.22, 0.06, subdiv=1)
                    x += 0.22
        b.anchor("browse", 1.55, -0.8, 0, facing=180, tag="souvenir")
        b.anchor("browse", -1.6, -0.8, 0, facing=180, tag="souvenir")
    # postcard spinner by the shop
    b.cyl("metal_black", 18.9, 1.0, 0.0, 0.18, 0.02, n=10)
    b.cyl("metal_brushed", 18.9, 1.0, 0.02, 0.015, 1.6, n=6)
    for k in range(4):
        with b.at(18.9, 1.0, 0, rz=45 + 90 * k):
            b.box("metal_brushed", -0.18, -0.2, 0.7, 0.18, -0.19, 1.55, bevel=0)
            for r in range(3):
                b.box(("dest_scope", "fabric_mustard", "prod_white")[(r + k) % 3], -0.15, -0.21, 0.78 + r * 0.26,
                      0.15, -0.2, 0.98 + r * 0.26, bevel=0)
    with b.at(W - 0.6, 0.8, 0):
        plant(b, h=1.4, pot_r=0.22, style="blades", pot="pot_dark")

    # --- lighting ---------------------------------------------------------------------
    for y in (1.6, 4.3):
        linear_light(b, 0.6, 11.6, y, mat="EMIT_ceiling")
        linear_light(b, 12.4, 23.4, y, mat="EMIT_ceiling")
    downlights(b, (1.6, 3.2, 19.9, 21.5), (2.75,), mat="EMIT_dest_glow")
    downlights(b, [2.0 + 2.0 * i for i in range(11)], (6.3,), r=0.06, mat="EMIT_dest_glow")


# =====================================================================
# Sky garden (16 tiles)
# =====================================================================
def _path_y(x):
    """Centre line of the garden's winding path."""
    return 3.0 + 1.1 * math.sin(2 * math.pi * (x - 2.0) / 14.0)


PATH_HW = 0.7


def _tree(b, x, y, h=3.1, r=0.95, leaf="dest_canopy", leaf2="leaves"):
    """Small multi-stem tree with a rounded canopy (top stays below the ceiling)."""
    b.cyl("bark", x, y, 0.0, 0.1, 0.12, n=8, r2=0.08)
    b.rod("bark", (x, y, 0.1), (x + 0.04, y + 0.02, h * 0.5), 0.07, n=7, r2=0.05)
    b.rod("bark", (x + 0.03, y, h * 0.35), (x + 0.42, y + 0.12, h * 0.62), 0.035, n=6)
    b.rod("bark", (x, y + 0.01, h * 0.4), (x - 0.38, y - 0.1, h * 0.66), 0.035, n=6)
    rng = b.rng
    blobs = ((0.0, 0.0, h - r * 0.75, r), (0.45, 0.1, h - r * 1.05, r * 0.72),
             (-0.42, -0.12, h - r * 1.0, r * 0.7), (0.1, -0.35, h - r * 1.15, r * 0.6))
    for i, (dx, dy, z, rr) in enumerate(blobs):
        b.ico(leaf if i % 2 == 0 else leaf2, x + dx, y + dy, z, rr, subdiv=2, jitter=0.16,
              scale=(1.0, 0.9, 0.78), rng=rng)


def _bed(b, x0, y0, x1, y1, h=0.42, edge="oak", rng=None, n=None, flowers=True):
    """Raised planting bed: timber edge, soil, shrubs and flowers."""
    rng = rng or b.rng
    b.box(edge, x0, y0, 0.0, x1, y1, h, bevel=0.015)
    b.box("soil", x0 + 0.06, y0 + 0.06, h, x1 - 0.06, y1 - 0.06, h + 0.015, bevel=0)
    L = x1 - x0
    n = n or max(2, int(L / 0.75))
    for i in range(n):
        cx = x0 + (i + 0.5) * L / n + rng.uniform(-0.1, 0.1)
        cy = (y0 + y1) / 2 + rng.uniform(-0.08, 0.08)
        r = min(0.42, (y1 - y0) * 0.55) * rng.uniform(0.8, 1.1)
        b.ico(("plant", "leaves_dark", "leaves")[i % 3], cx, cy, h + r * 0.6, r, subdiv=1, jitter=0.18,
              scale=(1.15, 1.0, 0.8), rng=rng)
        if flowers and i % 2 == 0:
            m = ("prod_pink", "prod_yellow", "prod_white", "prod_pink")[rng.randrange(4)]
            for k in range(3):
                b.ico(m, cx + rng.uniform(-0.25, 0.25), cy - (y1 - y0) * 0.3 + rng.uniform(-0.05, 0.05),
                      h + r * 0.75 + rng.uniform(-0.1, 0.1), 0.06, subdiv=1)


def _garden_bench(b, w=1.7):
    """Timber slat bench with a back, facing -Y; seat surface 0.45 m."""
    for k in range(4):
        y = -0.21 + k * 0.11
        b.box("oak", -w / 2, y, 0.41, w / 2, y + 0.09, 0.45, bevel=0.008)
    for k in range(3):
        z = 0.55 + k * 0.11
        b.box("oak", -w / 2, 0.23, z, w / 2, 0.27, z + 0.08, bevel=0.008)
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.12)
        b.box("metal_black", x - 0.03, -0.2, 0.0, x + 0.03, 0.2, 0.41, bevel=0.006)
        b.box("metal_black", x - 0.03, 0.22, 0.0, x + 0.03, 0.28, 0.88, bevel=0.006)


def sky_garden(b):
    W = 32.0
    b.alias.update(ROOM_ALIAS)
    b.alias.pop("bark", None)
    b.alias.pop("soil", None)
    b.smooth_mats |= {"dest_canopy", "dest_stone", "prod_pink", "prod_yellow", "prod_white"}
    # the small sky window shares a few colours (keeps the material count down)
    b.alias.update({"dest_tower_dark": "dest_tower", "EMIT_dest_city": "EMIT_dest_haze",
                    "dest_sky_mid": "dest_sky_top", "dest_haze": "dest_tower"})
    # lawn, warm side walls, timber-and-skylight ceiling
    b.box("dest_lawn", WALL, 0, 0, W - WALL, BACK, 0.01, bevel=0)
    for x0 in (0.0, W - WALL):
        b.box("paint_warm", x0, 0, 0, x0 + WALL, BACK, H, bevel=0.012, axes="z")
    b.box("paint_warm", WALL, 0, CEIL, W - WALL, BACK, H, bevel=0)
    nb = 16
    for i in range(nb + 1):
        x = WALL + i * (W - 2 * WALL) / nb
        x0, x1 = max(WALL, x - 0.08), min(W - WALL, x + 0.08)
        b.box("oak", x0, 0.0, CEIL - 0.22, x1, BACK, CEIL, bevel=0.01, axes="y")
        if i < nb:
            xn = WALL + (i + 1) * (W - 2 * WALL) / nb
            b.box("EMIT_dest_day", x + 0.2, 0.6, CEIL - 0.012, xn - 0.2, 7.2, CEIL - 0.004, bevel=0)
    for y in (0.6, 3.9, 7.2):
        b.box("oak", WALL, y - 0.05, CEIL - 0.14, W - WALL, y + 0.05, CEIL - 0.012, bevel=0.008, axes="x")

    # living wall along the back between slim timber fins; the two middle bays are
    # glazed onto the sky, behind the pond
    bay = (W - 0.5) / 10
    gx0, gx1 = 0.25 + 4 * bay, 0.25 + 6 * bay
    b.box("dest_livewall", 0, BACK, 0, gx0, D, H, bevel=0)
    b.box("dest_livewall", gx1, BACK, 0, W, D, H, bevel=0)
    _day_view(b, gx0, gx1, horizon=1.15, towers=False)
    b.box("GLASS_window", gx0, BACK + 0.03, 0.0, gx1, BACK + 0.042, CEIL, bevel=0)
    b.box("stone_warm", gx0, BACK - 0.1, 0.0, gx1, BACK + 0.1, 0.12, bevel=0.01, axes="x")
    b.box("oak", gx0, BACK - 0.06, CEIL - 0.3, gx1, BACK + 0.1, CEIL, bevel=0.01, axes="x")
    rng = b.rng
    for i in range(11):
        x = 0.25 + i * bay
        b.box("oak", x - 0.05, BACK - 0.14, 0.0, x + 0.05, BACK + (0.1 if i in (4, 5, 6) else 0.0), CEIL - 0.22,
              bevel=0.01, axes="z")
    for i in range(10):
        if i in (4, 5):
            continue
        xa, xb = 0.25 + i * bay + 0.12, 0.25 + (i + 1) * bay - 0.12
        for r in range(5):
            for c in range(5):
                rr = rng.uniform(0.26, 0.36)
                cx = xa + (c + 0.5 + rng.uniform(-0.3, 0.3)) * (xb - xa) / 5
                cz = 0.45 + (r + rng.uniform(-0.25, 0.25)) * (CEIL - 1.1) / 4.4
                m = ("plant", "leaves", "leaves_dark", "leaves", "plant", "leaves_dark")[rng.randrange(6)]
                b.ico(m, cx, BACK - 0.03 - rr * 0.2, cz, rr, subdiv=1, jitter=0.25, scale=(1.1, 0.5, 0.95), rng=rng)
        for k in range(3):
            m = ("prod_pink", "prod_yellow", "prod_white")[(i + k) % 3]
            b.ico(m, rng.uniform(xa, xb), BACK - 0.22, rng.uniform(0.6, 2.8), 0.07, subdiv=1, rng=rng)

    # --- the winding path (stone ribbon with darker edging) ---------------------------
    xs = [WALL + i * (W - 2 * WALL) / 64 for i in range(65)]

    def side(x, off):
        dx = 1e-3
        dydx = (_path_y(x + dx) - _path_y(x - dx)) / (2 * dx)
        nlen = math.hypot(1.0, dydx)
        nx, ny = -dydx / nlen, 1.0 / nlen
        px, py = x + nx * off, _path_y(x) + ny * off
        return (min(max(px, WALL), W - WALL), py)

    for xa, xb in zip(xs[:-1], xs[1:]):
        for (o0, o1, mat, z) in ((-PATH_HW, PATH_HW, "dest_path", 0.02),
                                 (-PATH_HW - 0.07, -PATH_HW, "dest_stone", 0.024),
                                 (PATH_HW, PATH_HW + 0.07, "dest_stone", 0.024)):
            p0, p1, p2, p3 = side(xa, o0), side(xb, o0), side(xb, o1), side(xa, o1)
            b.poly(mat, [(p0[0], p0[1], z), (p1[0], p1[1], z), (p2[0], p2[1], z), (p3[0], p3[1], z)])
    for k in range(1, 22):   # paving joints
        x = WALL + k * (W - 2 * WALL) / 22
        p0, p1 = side(x, -PATH_HW), side(x, PATH_HW)
        b.poly("dest_stone", [(p0[0] - 0.01, p0[1], 0.021), (p0[0] + 0.01, p0[1], 0.021),
                              (p1[0] + 0.01, p1[1], 0.021), (p1[0] - 0.01, p1[1], 0.021)])

    # --- pond with a stone cascade -----------------------------------------------------
    pcx, pcy, prx, pry = 16.3, 6.05, 2.5, 1.15
    pts = []
    for k in range(20):
        a = 2 * math.pi * k / 20
        wob = 1.0 + 0.07 * math.sin(3 * a + 0.6)
        pts.append((pcx + prx * wob * math.cos(a), pcy + pry * wob * math.sin(a)))
    b.prism("dest_water", pts, 0.0, 0.2, axis="z", bevel=0)
    b.prism("GLASS_dest_water", [((x - pcx) * 0.98 + pcx, (y - pcy) * 0.98 + pcy) for (x, y) in pts], 0.2, 0.215,
            axis="z", bevel=0)
    for k in range(20):
        a = 2 * math.pi * (k + 0.5) / 20
        wob = 1.0 + 0.07 * math.sin(3 * a + 0.6)
        sx, sy = pcx + (prx * wob + 0.08) * math.cos(a), pcy + (pry * wob + 0.08) * math.sin(a)
        r = rng.uniform(0.22, 0.32)
        b.ico("dest_stone", sx, sy, 0.1, r, subdiv=1, jitter=0.15, scale=(1.3, 1.1, 0.75), rng=rng)
    for (lx, ly) in ((15.2, 5.6), (15.8, 6.4), (17.4, 5.9), (16.8, 5.4)):   # lily pads
        b.cyl("plant", lx, ly, 0.215, 0.16, 0.008, n=8)
        b.ico("prod_pink", lx + 0.04, ly, 0.24, 0.045, subdiv=1)
    cx0 = 17.6
    for k, (w, h, dy) in enumerate(((1.6, 1.25, 0.0), (1.2, 0.85, -0.3), (0.8, 0.5, -0.55))):
        b.box("dest_stone", cx0 - w / 2, 7.1 + dy - 0.25, 0.0, cx0 + w / 2, 7.55 + dy, h, bevel=0.04, seg=2)
    for (h0, h1, dy) in ((0.85, 1.25, -0.2), (0.5, 0.85, -0.5), (0.2, 0.5, -0.75)):
        b.box("GLASS_dest_water", cx0 - 0.35, 7.1 + dy - 0.07, h0, cx0 + 0.35, 7.1 + dy - 0.05, h1 + 0.01, bevel=0)
    b.ico("prod_white", cx0, 6.3, 0.22, 0.18, subdiv=1, scale=(1.8, 0.8, 0.25))

    # --- trees, beds and planters ---------------------------------------------------
    _tree(b, 2.3, 6.4, h=3.2, r=1.0)
    _tree(b, 8.4, 6.6, h=3.25, r=1.05, leaf="leaves", leaf2="dest_canopy")
    _tree(b, 22.0, 6.4, h=3.2, r=1.0)
    _tree(b, 28.6, 6.1, h=3.3, r=1.05, leaf="leaves", leaf2="dest_canopy")
    _tree(b, 12.0, 6.7, h=2.6, r=0.75)
    for (x0, x1) in ((0.3, 1.4), (3.6, 7.2), (9.7, 11.2), (23.3, 27.3), (29.9, 31.7)):
        _bed(b, x0, 7.05, x1, 7.7, h=0.45, rng=rng)
    for (x0, y0, x1, y1) in ((3.6, 0.7, 7.4, 1.35), (17.6, 0.7, 21.4, 1.35)):
        _bed(b, x0, y0, x1, y1, h=0.32, edge="stone_warm", rng=rng)
    for (x, y) in ((0.7, 0.9), (31.3, 0.9)):
        with b.at(x, y, 0):
            plant(b, h=1.3, pot_r=0.24, pot="stone_warm", style="blades", leaf="leaves")
    # low garden lamps along the path
    for x in (5.0, 11.0, 19.5, 25.0, 30.5):
        lx, ly = side(x, -PATH_HW - 0.35)
        b.cyl("metal_black", lx, ly, 0.0, 0.05, 0.6, n=8)
        b.cyl("EMIT_warm", lx, ly, 0.6, 0.07, 0.1, n=8)
        b.cyl("metal_black", lx, ly, 0.7, 0.09, 0.03, n=8)

    # --- benches (facing the camera, just behind the path) -----------------------------
    for x in (10.2, 13.6, 24.6, 28.0):
        y = _path_y(x) + PATH_HW + 0.75
        with b.at(x, y, 0):
            _garden_bench(b)
            for dx in (-0.42, 0.42):
                b.anchor("seat", dx, 0.04, 0.45, tag="bench")

    # --- people strolling the path and by the pond ------------------------------------
    for (x, f) in ((1.6, 90), (3.4, 60), (5.6, -90), (7.3, 120), (9.0, 90), (15.0, 0), (17.6, -60),
                   (19.4, 90), (21.0, 180), (22.8, -90), (30.0, 0), (31.0, -90)):
        b.anchor("stand", x, _path_y(x) + (0.15 if f in (0, 180) else 0.0), 0.0, facing=f, tag="stroll")
    for (x, y, f) in ((14.0, 4.55, 150), (18.9, 4.85, -150)):
        b.anchor("stand", x, y, 0.0, facing=f, tag="pond")


# =====================================================================
# Expo hall (30 tiles)
# =====================================================================
BOOTHS = (  # category on the header, accent colour, light/dark walls, product on the plinth
    ("ROBOTICS", "dest_accent_teal", "dest_booth_a", "robot"),
    ("HEALTH", "dest_accent_coral", "dest_booth_b", "orb"),
    ("ENERGY", "dest_accent_lime", "dest_booth_a", "cell"),
    ("DESIGN", "dest_accent_violet", "dest_booth_b", "chair"),
    ("SPACE", "dest_accent_teal", "dest_booth_a", "rocket"),
    ("GAMES", "dest_accent_coral", "dest_booth_b", "headset"),
    ("FOOD", "dest_accent_lime", "dest_booth_a", "orb"),
)
BOOTH_X0, BOOTH_W = 7.4, 7.5


def _product(b, kind, x, y, z, accent):
    """A small showpiece on top of a plinth (top surface at z)."""
    if kind == "robot":       # a little service robot: body, head, eye strip
        b.cyl("dest_booth_a", x, y, z, 0.13, 0.32, n=12, r2=0.1)
        b.sphere("dest_booth_a", x, y, z + 0.42, 0.1, u=10, v=6)
        b.box("EMIT_dest_cyan", x - 0.06, y - 0.1, z + 0.41, x + 0.06, y - 0.085, z + 0.45, bevel=0)
    elif kind == "orb":       # a glowing sphere on a stem
        b.cyl("metal_brushed", x, y, z, 0.03, 0.25, n=8)
        b.sphere("EMIT_dest_glow", x, y, z + 0.38, 0.14, u=12, v=8)
    elif kind == "cell":      # a battery module
        b.box(accent, x - 0.16, y - 0.12, z, x + 0.16, y + 0.12, z + 0.42, bevel=0.02)
        for k in range(4):
            b.box("EMIT_dest_cyan", x - 0.1, y - 0.125, z + 0.06 + k * 0.08, x + 0.1, y - 0.12, z + 0.1 + k * 0.08,
                  bevel=0)
    elif kind == "chair":     # a sculptural lounge chair
        b.box(accent, x - 0.2, y - 0.18, z + 0.12, x + 0.2, y + 0.18, z + 0.2, bevel=0.04, seg=2)
        b.box(accent, x - 0.2, y + 0.12, z + 0.2, x + 0.2, y + 0.18, z + 0.5, bevel=0.03, seg=2)
        b.cyl("metal_black", x, y, z, 0.02, 0.12, n=6)
    elif kind == "rocket":
        b.cyl("dest_booth_a", x, y, z + 0.05, 0.07, 0.42, n=10)
        b.cyl(accent, x, y, z + 0.47, 0.07, 0.16, n=10, r2=0.0)
        for k in range(3):
            with b.at(x, y, z, rz=k * 120):
                b.box(accent, -0.008, 0.06, 0.05, 0.008, 0.14, 0.2, bevel=0)
    else:                     # VR headset on a stand
        b.cyl("metal_black", x, y, z, 0.025, 0.3, n=6)
        b.box("dest_booth_b", x - 0.13, y - 0.06, z + 0.3, x + 0.13, y + 0.06, z + 0.42, bevel=0.03, seg=2)
        b.box("EMIT_dest_cyan", x - 0.11, y - 0.065, z + 0.33, x + 0.11, y - 0.06, z + 0.36, bevel=0)


def _plinth(b, x, y, w=0.55, h=0.9, mat="dest_booth_a"):
    b.box(mat, x - w / 2, y - w / 2, 0.0, x + w / 2, y + w / 2, h, bevel=0.01)
    b.box("EMIT_dest_glow", x - w / 2 + 0.02, y - w / 2 + 0.02, h, x + w / 2 - 0.02, y + w / 2 - 0.02, h + 0.008,
          bevel=0)


def _kiosk(b, x, y, rz=0.0, accent="dest_accent_teal"):
    """Info podium with a tilted touch screen; the screen faces local -Y."""
    with b.at(x, y, 0, rz=rz):
        b.box("dest_booth_a", -0.22, -0.15, 0.0, 0.22, 0.15, 0.95, bevel=0.02)
        b.box(accent, -0.225, -0.155, 0.1, 0.225, 0.155, 0.16, bevel=0)
        with b.at(0, -0.05, 0.95, rx=30):
            b.box("screen_bezel", -0.25, -0.03, 0.0, 0.25, 0.03, 0.34, bevel=0.01)
            b.box("EMIT_screen", -0.22, -0.035, 0.03, 0.22, -0.03, 0.31, bevel=0)


def _robot_arm(b, x, y, z=0.0, reach=0.0):
    """Six-axis industrial arm on a pedestal, holding a box over its work table."""
    b.cyl("metal_dark", x, y, z, 0.32, 0.14, n=16, bevel=0.01)
    b.cyl("dest_robot", x, y, z + 0.14, 0.24, 0.32, n=16, bevel=0.02)
    sh = (x, y, z + 0.62)
    b.cyl("metal_dark", x - 0.2, y, z + 0.62, 0.13, 0.4, n=12, axis="x")
    el = (x + 0.55, y - 0.05, z + 1.5)
    b.rod("dest_robot", sh, el, 0.12, n=10, r2=0.09)
    b.sphere("metal_dark", *el, 0.13, u=12, v=8)
    wr = (x + 1.15, y - 0.08, z + 1.25)
    b.rod("dest_robot", el, wr, 0.08, n=10, r2=0.06)
    b.sphere("metal_dark", *wr, 0.08, u=10, v=6)
    b.rod("metal_dark", wr, (wr[0] + 0.12, wr[1], wr[2] - 0.28), 0.05, n=8)
    gx, gz = wr[0] + 0.12, wr[2] - 0.3
    for sx in (-0.06, 0.06):
        b.box("metal_brushed", gx + sx - 0.012, wr[1] - 0.04, gz - 0.14, gx + sx + 0.012, wr[1] + 0.04, gz, bevel=0)
    b.box("cardboard", gx - 0.045, wr[1] - 0.09, gz - 0.2, gx + 0.045, wr[1] + 0.09, gz - 0.06, bevel=0.01)


def expo_hall(b):
    W = 60.0
    _open_shell(b, W, floor="dest_carpet", wall="paint_white", ceiling="paint_charcoal", skirting="screen_bezel")
    b.box("dest_booth_b", 0, BACK, 0, W, D, H, bevel=0)
    rng = b.rng
    # blue aisle carpet: the front aisle and the aisle between the islands and the booths
    b.box("dest_aisle", WALL, 0.0, 0.01, W - WALL, 1.75, 0.014, bevel=0)
    b.box("dest_aisle", 7.2, 3.75, 0.01, W - WALL, 5.05, 0.014, bevel=0)

    # --- registration at the left end ---------------------------------------------
    b.box("dest_booth_b", WALL, 7.5, 0.0, 7.2, BACK, CEIL, bevel=0)
    b.box("screen_bezel", 0.9, 7.46, 0.95, 6.3, 7.5, 2.75, bevel=0.01)
    b.box("EMIT_screen", 0.95, 7.455, 1.0, 6.25, 7.46, 2.7, bevel=0)
    b.text("EMIT_dest_glow", "EXPO", 3.6, 7.45, 2.05, 0.62, depth=0.01)
    b.box("EMIT_dest_cyan", 1.4, 7.45, 1.42, 5.8, 7.455, 1.47, bevel=0)
    _counter(b, 3.6, 3.3, 4.8, 0.62, body="dest_booth_a", top="dest_booth_b", glow="EMIT_dest_cyan")
    for x in (2.4, 4.8):
        with b.at(x, 3.45, 1.05):
            b.box("screen_bezel", -0.2, -0.015, 0.0, 0.2, 0.015, 0.28, bevel=0.005)
            b.box("EMIT_screen", -0.185, -0.02, 0.02, 0.185, -0.015, 0.26, bevel=0)
        b.box("dest_booth_b", x + 0.35, 3.2, 1.05, x + 0.6, 3.45, 1.2, bevel=0.01)     # badge printer
        b.anchor("staff", x, 4.15, 0, facing=0, tag="registration")
    for k in range(6):   # queue stanchions
        x = 1.1 + k * 1.0
        b.cyl("metal_black", x, 1.9, 0.0, 0.14, 0.02, n=10)
        b.cyl("metal_brushed", x, 1.9, 0.02, 0.022, 0.92, n=8)
        if k < 5:
            b.box("dest_aisle", x, 1.89, 0.84, x + 1.0, 1.91, 0.92, bevel=0)
    for (x, y) in ((2.4, 2.55), (4.8, 2.55), (3.6, 1.2)):
        b.anchor("stand", x, y, 0, facing=180, tag="queue")
    _hanging_sign(b, 3.6, 3.3, "REGISTRATION", w=3.2, size=0.24)
    for (x, y) in ((0.6, 5.3), (6.7, 5.3)):
        with b.at(x, y, 0):
            plant(b, h=1.5, pot_r=0.22, style="ficus", pot="pot_dark")

    # --- the booth row along the back -------------------------------------------------
    for i, (label, accent, walls, prod) in enumerate(BOOTHS):
        x0 = BOOTH_X0 + i * BOOTH_W
        xc = x0 + BOOTH_W / 2
        x1 = x0 + BOOTH_W
        b.box(walls, x0 + 0.06, 7.5, 0.0, x1 - 0.06, BACK, 3.05, bevel=0.01)
        b.box(accent, x0 + 0.06, 7.47, 2.5, x1 - 0.06, 7.5, 3.05, bevel=0)
        b.text("prod_white", label, xc, 7.465, 2.775, 0.3, depth=0.006, res=1)
        b.box("screen_bezel", xc - 1.25, 7.45, 1.0, xc + 1.25, 7.5, 2.35, bevel=0.008)
        b.box("EMIT_screen", xc - 1.2, 7.445, 1.05, xc + 1.2, 7.45, 2.3, bevel=0)
        b.box(accent, xc - 1.2, 7.442, 1.05, xc - 0.2, 7.445, 1.55, bevel=0)
        b.box("EMIT_dest_glow", x0 + 0.1, 7.45, 0.05, x1 - 0.1, 7.47, 0.08, bevel=0)
        if i < len(BOOTHS) - 1:     # return wall between booths
            b.box("dest_booth_a" if walls == "dest_booth_b" else "dest_booth_b", x1 - 0.05, 6.1, 0.0, x1 + 0.05,
                  7.5, 2.5, bevel=0.01)
        # booth floor, counter with the exhibitor, a product on a plinth
        b.box("dest_booth_a" if walls == "dest_booth_b" else "dest_booth_b", x0 + 0.1, 5.15, 0.01, x1 - 0.1, 7.45,
              0.016, bevel=0)
        cx = xc - 1.4
        b.box(walls, cx - 0.85, 5.75, 0.0, cx + 0.85, 6.3, 0.98, bevel=0.01)
        b.box(accent, cx - 0.86, 5.74, 0.12, cx + 0.86, 5.76, 0.86, bevel=0)
        b.box("dest_booth_b" if walls == "dest_booth_a" else "dest_booth_a", cx - 0.88, 5.72, 0.98, cx + 0.88, 6.32,
              1.02, bevel=0.006)
        b.box("dest_booth_b", cx + 0.35, 5.9, 1.02, cx + 0.6, 6.1, 1.04, bevel=0)
        for k in range(4):
            b.box("prod_white", cx - 0.6 + k * 0.12, 5.85, 1.02, cx - 0.52 + k * 0.12, 6.0, 1.03, bevel=0)
        _plinth(b, xc + 1.6, 6.45, mat="dest_booth_b" if walls == "dest_booth_a" else "dest_booth_a")
        _product(b, prod, xc + 1.6, 6.45, 0.908, accent)
        if i in (0, 1, 3, 4, 6):
            b.anchor("staff", cx, 6.95, 0, facing=0, tag="exhibitor")
        for dx in (-0.45, 0.45):
            b.anchor("browse", cx + dx, 5.3, 0, facing=180, tag="booth")
        b.anchor("browse", xc + 1.6, 5.62, 0, facing=180, tag="booth")
        # banners hung over the aisle at the booth boundaries
        if i > 0:
            bx = x0
            b.box(accent, bx - 0.45, 4.38, 2.45, bx + 0.45, 4.42, 3.4, bevel=0)
            b.box("metal_black", bx - 0.5, 4.37, 3.4, bx + 0.5, 4.43, 3.44, bevel=0)
            b.cyl("prod_white", bx, 4.37, 2.95, 0.22, 0.004, n=12, axis="y")
            b.cyl(accent, bx, 4.366, 2.95, 0.12, 0.004, n=12, axis="y")
            b.rod("metal_black", (bx, 4.4, 3.44), (bx, 4.4, CEIL), 0.006, n=4, caps=False)

    # --- island stands between the aisles ---------------------------------------------
    # robotics demo: an arm behind a low glass barrier
    b.box("dest_booth_b", 9.0, 1.9, 0.0, 16.0, 3.6, 0.06, bevel=0.01)
    b.box("EMIT_dest_cyan", 9.0, 1.888, 0.02, 16.0, 1.9, 0.045, bevel=0)
    _robot_arm(b, 12.0, 2.8, 0.06)
    b.box("dest_booth_a", 12.75, 2.45, 0.06, 14.0, 3.2, 0.9, bevel=0.01)
    for k in range(3):
        b.box("cardboard", 12.9 + k * 0.38, 2.65, 0.9, 13.2 + k * 0.38, 2.95, 1.05 + 0.04 * k, bevel=0.01)
    for (xa, ya, xb, yb) in ((10.6, 2.0, 14.6, 2.03), (10.6, 3.47, 14.6, 3.5), (10.6, 2.0, 10.63, 3.5),
                             (14.57, 2.0, 14.6, 3.5)):
        b.box("GLASS_window", xa, ya, 0.06, xb, yb, 1.05, bevel=0)
    for (x, y) in ((10.6, 2.0), (14.6, 2.0), (10.6, 3.5), (14.6, 3.5)):
        b.box("metal_black", x - 0.03, y - 0.03, 0.06, x + 0.03, y + 0.03, 1.1, bevel=0.005)
    _kiosk(b, 9.6, 2.3, rz=0, accent="dest_accent_teal")
    b.anchor("staff", 12.6, 4.0, 0, facing=0, tag="exhibitor")
    b.anchor("browse", 9.6, 1.6, 0, facing=180, tag="booth")
    b.anchor("browse", 15.25, 2.75, 0.06, facing=-90, tag="booth")
    b.anchor("browse", 12.2, 1.45, 0, facing=180, tag="booth")

    # VR zone: three pods with rail rings and a screen behind each
    b.box("dest_accent_violet", 18.5, 1.9, 0.0, 26.5, 3.6, 0.04, bevel=0.01)
    for x in (19.9, 22.5, 25.1):
        b.cyl("dest_booth_b", x, 2.65, 0.04, 0.62, 0.08, n=20, bevel=0.01)
        b.cyl("EMIT_dest_led", x, 2.65, 0.04, 0.64, 0.02, n=20)
        for k in range(3):
            a = math.radians(90 + 120 * k)
            b.rod("metal_brushed", (x + 0.56 * math.cos(a), 2.65 + 0.56 * math.sin(a), 0.12),
                  (x + 0.56 * math.cos(a), 2.65 + 0.56 * math.sin(a), 1.0), 0.015, n=6)
        pts = [(x + 0.56 * math.cos(2 * math.pi * k / 14), 2.65 + 0.56 * math.sin(2 * math.pi * k / 14), 1.0)
               for k in range(15)]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.rod("metal_brushed", p0, p1, 0.018, n=6)
        b.box("metal_black", x - 0.03, 3.42, 0.04, x + 0.03, 3.48, 1.75, bevel=0.005)
        b.box("screen_bezel", x - 0.55, 3.38, 1.15, x + 0.55, 3.44, 1.8, bevel=0.008)
        b.box("EMIT_screen", x - 0.52, 3.375, 1.18, x + 0.52, 3.38, 1.77, bevel=0)
        b.anchor("stand", x, 2.6, 0.12, facing=0, tag="demo")
    b.anchor("stand", 21.2, 1.4, 0, facing=180, tag="booth")
    b.anchor("stand", 23.8, 1.4, 0, facing=180, tag="booth")

    # mobility: a concept car on a glowing turntable, info podiums either side
    tx, ty = 35.0, 2.75
    b.cyl("dest_booth_a", tx, ty, 0.0, 2.3, 0.1, n=40, bevel=0.01)
    b.cyl("EMIT_dest_glow", tx, ty, 0.0, 2.32, 0.03, n=40)
    b.cyl("dest_booth_b", tx, ty, 0.1, 2.1, 0.006, n=40)
    saved = dict(b.alias)
    b.alias.update({"TINT_paint": "dest_car", "GLASS_windows": "GLASS_dest_car", "EMIT_lights": "EMIT_ceiling",
                    "EMIT_tail": "EMIT_dest_led", "tyre": "metal_black", "trim_black": "screen_bezel",
                    "chrome": "metal_brushed", "metal_dark": "metal_black"})
    from .people_vehicles import car
    with b.at(tx, ty, 0.106, rz=-14, s=0.92):
        car(b)
    b.alias = saved
    _kiosk(b, 31.4, 1.6, rz=-25, accent="dest_accent_coral")
    _kiosk(b, 38.6, 1.6, rz=25, accent="dest_accent_coral")
    b.anchor("browse", 31.15, 1.05, 0, facing=155, tag="booth")
    b.anchor("browse", 38.85, 1.05, 0, facing=-155, tag="booth")
    b.anchor("staff", 30.5, 2.9, 0, facing=20, tag="exhibitor")
    b.anchor("stand", 32.1, 4.45, 0, facing=150, tag="booth")
    b.anchor("stand", 37.9, 4.45, 0, facing=-150, tag="booth")

    # energy: a tilted solar array, a battery wall and a wind turbine model
    b.box("dest_accent_lime", 43.5, 1.9, 0.0, 52.0, 3.6, 0.04, bevel=0.01)
    for k in range(3):
        px = 44.4 + k * 1.45
        for sx in (-0.55, 0.55):
            b.box("metal_brushed", px + sx - 0.02, 2.95, 0.04, px + sx + 0.02, 2.99, 1.15, bevel=0)
            b.box("metal_brushed", px + sx - 0.02, 2.35, 0.04, px + sx + 0.02, 2.39, 0.6, bevel=0)
        with b.at(px, 2.67, 0.88, rx=35):
            b.box("metal_brushed", -0.66, -0.42, -0.02, 0.66, 0.42, 0.0, bevel=0)
            b.box("dest_solar", -0.64, -0.4, 0.0, 0.64, 0.4, 0.02, bevel=0)
            for g in range(1, 4):
                b.box("metal_brushed", -0.64 + g * 0.32 - 0.005, -0.4, 0.02, -0.64 + g * 0.32 + 0.005, 0.4, 0.022,
                      bevel=0)
    b.box("dest_booth_a", 48.6, 2.9, 0.04, 50.0, 3.45, 2.0, bevel=0.015)
    for k in range(6):
        b.box("EMIT_dest_cyan" if k < 4 else "dest_booth_b", 48.8, 2.885, 0.35 + k * 0.25, 49.8, 2.9,
              0.5 + k * 0.25, bevel=0)
    tbx, tby = 51.2, 2.6
    b.cyl("dest_booth_a", tbx, tby, 0.04, 0.05, 2.0, n=10, r2=0.03)
    b.box("dest_booth_a", tbx - 0.08, tby - 0.06, 1.98, tbx + 0.08, tby + 0.22, 2.12, bevel=0.03)
    for k in range(3):
        with b.at(tbx, tby - 0.08, 2.05, ry=15 + k * 120):
            b.box("prod_white", -0.03, -0.015, 0.05, 0.03, 0.015, 0.78, bevel=0.01)
    _kiosk(b, 46.4, 1.6, rz=0, accent="dest_accent_lime")
    b.anchor("browse", 46.4, 1.0, 0, facing=180, tag="booth")
    b.anchor("browse", 44.4, 1.8, 0, facing=180, tag="booth")
    b.anchor("browse", 49.3, 2.25, 0.04, facing=180, tag="booth")
    # a directory totem near the right end
    b.box("dest_booth_b", 55.6, 2.55, 0.0, 56.6, 2.85, 2.1, bevel=0.02)
    b.box("EMIT_screen", 55.68, 2.545, 0.3, 56.52, 2.55, 2.0, bevel=0)
    b.box("dest_accent_teal", 55.68, 2.543, 1.7, 56.52, 2.545, 1.95, bevel=0)
    b.anchor("browse", 56.1, 2.05, 0, facing=180, tag="booth")
    with b.at(59.3, 1.0, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus", pot="pot_dark")

    # --- visitors walking the aisles -----------------------------------------------------
    for (x, y, f) in ((8.2, 1.0, 90), (17.4, 1.25, -90), (27.6, 1.0, 90), (41.6, 1.2, -90), (53.0, 1.05, 90),
                      (58.0, 1.3, -90), (17.6, 4.35, 90), (28.5, 4.45, -90), (42.2, 4.35, 90), (52.5, 4.45, -90)):
        b.anchor("stand", x, y, 0, facing=f, tag="aisle")

    # --- lighting: rows of linear lights under the dark ceiling -----------------------
    for y in (1.0, 2.8, 4.4, 6.3):
        for k in range(10):
            x0 = 0.6 + k * 5.95
            linear_light(b, x0, x0 + 4.8, y, mat="EMIT_ceiling")


# =====================================================================
# Sky arena (40 tiles)
# =====================================================================
COURT_X0, COURT_X1 = 23.5, 56.5
STAND_ROWS, ROW_PITCH, RISE, TIER0 = 8, 1.25, 0.22, 0.3
SEAT_Y = [1.35 + 0.8 * j for j in range(7)]


def _arena_seat(b, mat):
    """Fold-down stadium seat facing -Y: pedestal, pan (surface 0.45 m) and back."""
    b.box("metal_black", -0.05, -0.05, 0.0, 0.05, 0.14, 0.37, bevel=0)
    b.box(mat, -0.23, -0.22, 0.37, 0.23, 0.2, 0.45, bevel=0)
    b.box(mat, -0.23, 0.2, 0.42, 0.23, 0.26, 0.86, bevel=0)


def _end_stand(b, side):
    """Shallow tiers rising toward one end of the arena. side -1 = left, +1 = right."""
    for k in range(STAND_ROWS):
        if side < 0:
            xh = COURT_X0 - 0.8 - ROW_PITCH * k
            xa, xb = xh - 0.45, xh + 0.8
        else:
            xh = COURT_X1 + 0.8 + ROW_PITCH * k
            xa, xb = xh - 0.8, xh + 0.45
        t = TIER0 + RISE * k
        b.box("dest_tier", xa, 0.0, 0.0, xb, BACK, t, bevel=0)
        ex = xb if side < 0 else xa         # front edge of the tier (court side)
        b.box("EMIT_dest_cyan", ex - 0.03 if side < 0 else ex, 0.0, t - 0.03, ex if side < 0 else ex + 0.03, BACK,
              t - 0.01, bevel=0)
        mat = "dest_seat_b" if k in (2, 3) else "dest_seat"
        for y in SEAT_Y:
            with b.at(xh, y, t, rz=90 * -side):
                _arena_seat(b, mat)
                b.anchor("seat", 0.0, 0.04, 0.45, tag="table")
    # front barrier with an LED ribbon, and the high back wall with a glass rail
    xf = COURT_X0 - 0.05 if side < 0 else COURT_X1
    b.box("dest_stage", xf, 0.0, 0.0, xf + 0.05, BACK, TIER0 + 0.55, bevel=0)
    b.box("EMIT_dest_led", xf - 0.004 if side < 0 else xf + 0.05, 0.0, TIER0 + 0.1,
          xf if side < 0 else xf + 0.054, BACK, TIER0 + 0.45, bevel=0)
    top = TIER0 + RISE * (STAND_ROWS - 1)
    if side < 0:
        xr = COURT_X0 - 0.8 - ROW_PITCH * (STAND_ROWS - 1) - 0.45
        b.box("dest_tier", xr - 0.2, 0.0, 0.0, xr, BACK, top, bevel=0)
        b.box("GLASS_window", xr - 0.2, 0.0, top, xr - 0.18, BACK, top + 0.95, bevel=0)
        b.box("metal_black", xr - 0.22, 0.0, top + 0.95, xr - 0.16, BACK, top + 1.0, bevel=0)
        return xr - 0.2
    xr = COURT_X1 + 0.8 + ROW_PITCH * (STAND_ROWS - 1) + 0.45
    b.box("dest_tier", xr, 0.0, 0.0, xr + 0.2, BACK, top, bevel=0)
    b.box("GLASS_window", xr + 0.18, 0.0, top, xr + 0.2, BACK, top + 0.95, bevel=0)
    b.box("metal_black", xr + 0.16, 0.0, top + 0.95, xr + 0.22, BACK, top + 1.0, bevel=0)
    return xr + 0.2


def sky_arena(b):
    W = 80.0
    _open_shell(b, W, floor="terrazzo", wall="paint_grey", ceiling="plaster_dark", skirting=None)
    b.alias.update({"brass": "metal_brushed", "fabric_charcoal": "metal_black", "prod_white": "stone_light"})
    b.box("paint_charcoal", 0, BACK, 0, W, D, H, bevel=0)
    # LED ribbon board running round the bowl on the back wall
    b.box("screen_bezel", 13.5, BACK - 0.06, 2.55, 66.5, BACK, 2.85, bevel=0)
    for k in range(10):
        x0 = 13.6 + k * 5.29
        b.box("EMIT_dest_led" if k % 2 else "EMIT_dest_cyan", x0, BACK - 0.065, 2.6, x0 + 5.09, BACK - 0.06, 2.8,
              bevel=0)

    # --- the court: timber floor with painted lines ----------------------------------
    b.box("dest_court", COURT_X0, 0.0, 0.0, COURT_X1, 5.6, 0.014, bevel=0)
    lw = 0.06
    cx0, cx1, cy0, cy1 = COURT_X0 + 1.0, COURT_X1 - 1.0, 0.45, 5.35
    for (x0, y0, x1, y1) in ((cx0, cy0, cx1, cy0 + lw), (cx0, cy1 - lw, cx1, cy1), (cx0, cy0, cx0 + lw, cy1),
                             (cx1 - lw, cy0, cx1, cy1), (cx0, 1.9, cx0 + 4.6, 1.9 + lw), (cx0, 3.9, cx0 + 4.6, 3.9 + lw),
                             (cx0 + 4.6, 1.9, cx0 + 4.6 + lw, 3.96), (cx1 - 4.6, 1.9, cx1, 1.9 + lw),
                             (cx1 - 4.6, 3.9, cx1, 3.9 + lw), (cx1 - 4.6 - lw, 1.9, cx1 - 4.6, 3.96)):
        b.box("dest_court_line", x0, y0, 0.014, x1, y1, 0.017, bevel=0)
    for (ccx, a0, a1) in ((cx0 + 4.6, -90, 90), (cx1 - 4.6, 90, 270)):
        pts = [(ccx + 1.2 * math.cos(math.radians(a0 + (a1 - a0) * k / 10)),
                2.93 + 1.2 * math.sin(math.radians(a0 + (a1 - a0) * k / 10))) for k in range(11)]
        for p0, p1 in zip(pts[:-1], pts[1:]):
            b.box("dest_court_line", min(p0[0], p1[0]) - 0.03, min(p0[1], p1[1]) - 0.03, 0.014,
                  max(p0[0], p1[0]) + 0.03, max(p0[1], p1[1]) + 0.03, 0.017, bevel=0)

    # --- stands at both ends and behind the court -------------------------------------
    xl = _end_stand(b, -1)
    xr = _end_stand(b, 1)
    for (bx0, bx1) in ((COURT_X0 + 0.4, 32.6), (47.4, COURT_X1 - 0.4)):
        b.box("dest_tier", bx0, 5.6, 0.0, bx1, 6.65, 0.25, bevel=0)
        b.box("dest_tier", bx0, 6.65, 0.0, bx1, BACK, 0.5, bevel=0)
        b.box("EMIT_dest_cyan", bx0, 5.6, 0.22, bx1, 5.62, 0.24, bevel=0)
        b.box("EMIT_dest_cyan", bx0, 6.65, 0.47, bx1, 6.67, 0.49, bevel=0)
        n = 10
        for j in range(n):
            x = bx0 + (j + 0.5) * (bx1 - bx0) / n
            for (y, t) in ((6.3, 0.25), (7.25, 0.5)):
                with b.at(x, y, t):
                    _arena_seat(b, "dest_seat")
                    b.anchor("seat", 0.0, 0.04, 0.45, tag="table")

    # --- the stage: LED wall, thrust runway, drum riser, lectern -----------------------
    sx0, sx1, sy0, sh = 33.0, 47.0, 4.1, 0.6
    b.box("dest_stage", sx0, sy0, 0.0, sx1, BACK, sh, bevel=0.01)
    b.box("dest_stage", 38.9, 1.7, 0.0, 41.1, sy0 + 0.01, sh, bevel=0.01)
    for (x0, y0, x1, y1) in ((sx0, sy0 - 0.012, 38.9, sy0), (41.1, sy0 - 0.012, sx1, sy0), (38.9, 1.688, 41.1, 1.7)):
        b.box("EMIT_dest_led", x0, y0, sh - 0.08, x1, y1, sh - 0.03, bevel=0)
    for x in (38.888, 41.1):
        b.box("EMIT_dest_led", x, 1.7, sh - 0.08, x + 0.012, sy0, sh - 0.03, bevel=0)
    b.box("screen_bezel", 33.4, 7.6, sh, 46.6, BACK, 3.4, bevel=0.01)
    b.box("EMIT_screen", 33.5, 7.595, sh + 0.1, 46.5, 7.6, 3.3, bevel=0)
    for k in range(9):   # a graphic on the wall: rising bars
        x = 34.4 + k * 1.4
        hgt = 0.4 + 0.9 * abs(math.sin(k * 1.1))
        b.box("EMIT_dest_led" if k % 2 else "EMIT_dest_cyan", x, 7.592, 1.1, x + 0.7, 7.595, 1.1 + hgt, bevel=0)
    b.text("EMIT_dest_glow", "LIVE", 40.0, 7.59, 2.75, 0.5, depth=0.006)
    # drum riser and kit
    b.box("dest_stage", 38.6, 5.9, sh, 41.4, 7.4, sh + 0.3, bevel=0.01)
    dz = sh + 0.3
    b.cyl("dest_seat_b", 40.0, 6.35, dz, 0.24, 0.4, n=12)
    b.cyl("metal_brushed", 39.45, 6.3, dz, 0.16, 0.5, n=10)
    b.cyl("metal_brushed", 40.55, 6.3, dz, 0.16, 0.45, n=10)
    b.rod("metal_brushed", (40.85, 6.2, dz), (40.85, 6.2, dz + 0.95), 0.01, n=4)
    b.cyl("brass", 40.85, 6.2, dz + 0.95, 0.22, 0.01, n=12)
    b.anchor("staff", 40.0, 6.95, dz, facing=0, tag="band")
    # amps, mic stands; guitar and bass players either side, the singer at the runway tip
    for (x, f) in ((36.4, 15), (43.6, -15)):
        b.box("metal_black", x - 0.35, 6.4, sh, x + 0.35, 6.85, sh + 0.7, bevel=0.02)
        b.box("fabric_charcoal", x - 0.3, 6.395, sh + 0.08, x + 0.3, 6.4, sh + 0.62, bevel=0)
        b.anchor("staff", x, 5.5, sh, facing=f, tag="band")
    b.rod("metal_brushed", (40.0, 2.12, sh), (40.0, 2.12, sh + 1.45), 0.01, n=4)
    b.sphere("metal_black", 40.0, 2.12, sh + 1.5, 0.035, u=6, v=4)
    b.anchor("staff", 40.0, 2.5, sh, facing=0, tag="band")
    b.box("walnut", 34.2, 4.45, sh, 34.8, 4.85, sh + 1.05, bevel=0.01)
    b.box("EMIT_dest_glow", 34.18, 4.44, sh + 0.8, 34.82, 4.45, sh + 0.9, bevel=0)
    b.anchor("staff", 34.5, 5.3, sh, facing=0, tag="speaker")
    # line-array speakers hung either side, and the lighting truss
    for x in (32.4, 47.6):
        for k in range(5):
            with b.at(x, 4.6, 3.3 - k * 0.27, rx=-3 * k):
                b.box("metal_black", -0.4, -0.3, -0.26, 0.4, 0.3, 0.0, bevel=0.01)
                b.box("fabric_charcoal", -0.36, -0.305, -0.23, 0.36, -0.3, -0.03, bevel=0)
        b.rod("metal_black", (x, 4.6, 3.3), (x, 4.6, CEIL), 0.012, n=4, caps=False)
    for (x0, y0, x1, y1) in ((33.4, 4.25, 46.6, 4.45), (33.4, 7.15, 46.6, 7.35), (33.4, 4.25, 33.6, 7.35),
                             (46.4, 4.25, 46.6, 7.35)):
        b.box("metal_brushed", x0, y0, 3.3, x1, y1, 3.34, bevel=0)
        b.box("metal_brushed", x0, y0, 3.5, x1, y1, 3.54, bevel=0)
    for k in range(14):
        x = 33.5 + k * 1.0
        b.box("metal_brushed", x - 0.015, 4.33, 3.34, x + 0.015, 4.37, 3.5, bevel=0)
    for k in range(8):
        x = 34.4 + k * 1.6
        for y in (4.35, 7.25):
            b.box("metal_black", x - 0.1, y - 0.1, 3.06, x + 0.1, y + 0.1, 3.3, bevel=0.02)
            b.cyl("EMIT_dest_led" if (k + int(y)) % 2 else "EMIT_dest_glow", x, y, 3.05, 0.075, 0.012, n=10)
    for x in (34.0, 46.0):
        b.rod("metal_black", (x, 4.35, 3.54), (x, 4.35, CEIL), 0.01, n=4, caps=False)
    # big screens hung over the back stands
    for x in (28.5, 51.5):
        b.box("screen_bezel", x - 2.1, 6.9, 2.15, x + 2.1, 7.05, 3.35, bevel=0.012)
        b.box("EMIT_screen", x - 2.02, 6.895, 2.22, x + 2.02, 6.9, 3.28, bevel=0)
        b.box("EMIT_dest_led", x - 2.02, 6.893, 2.22, x - 0.6, 6.895, 2.5, bevel=0)
        for sx in (-1.6, 1.6):
            b.rod("metal_black", (x + sx, 6.98, 3.35), (x + sx, 6.98, CEIL), 0.008, n=4, caps=False)

    # --- standing crowd on the floor either side of the runway ---------------------------
    for (x, y) in ((34.5, 1.2), (35.6, 2.2), (36.7, 1.0), (37.7, 2.8), (36.2, 3.4), (42.3, 2.8), (43.4, 1.0),
                   (44.4, 2.1), (45.6, 1.2), (43.8, 3.4), (30.0, 2.0), (50.0, 2.0)):
        toward_stage = 90 if x < 40 else -90
        b.anchor("stand", x, y, 0, facing=0 if y < 1.5 else toward_stage, tag="dance")

    # --- left concourse: entry gates and the merch store ------------------------------
    b.box("terrazzo", WALL, 0.0, 0.0, xl, BACK, 0.012, bevel=0)
    b.box("dest_booth_a", WALL, BACK - 0.02, 0.012, xl, BACK, CEIL, bevel=0)
    for k in range(4):   # entry turnstiles by the outer wall
        y = 1.0 + k * 1.1
        b.box("metal_brushed", 1.0, y - 0.12, 0.0, 2.4, y + 0.12, 1.0, bevel=0.02)
        b.box("EMIT_dest_cyan", 1.02, y - 0.125, 0.92, 2.38, y - 0.12, 0.96, bevel=0)
        if k < 3:
            b.box("GLASS_window", 1.6, y + 0.12, 0.35, 1.62, y + 0.55, 0.95, bevel=0)
    for k in range(6):   # jerseys on a wall rail
        x = 4.5 + k * 1.0
        b.box("metal_brushed", x - 0.45, BACK - 0.3, 2.05, x + 0.45, BACK - 0.27, 2.08, bevel=0)
        for m, dx in (("dest_seat", -0.22), ("dest_seat_b", 0.22)):
            b.box(m, x + dx - 0.18, BACK - 0.34, 1.35, x + dx + 0.18, BACK - 0.3, 2.0, bevel=0.01)
            b.box(m, x + dx - 0.26, BACK - 0.34, 1.78, x + dx + 0.26, BACK - 0.3, 2.0, bevel=0.01)
    b.text("EMIT_dest_cyan", "STORE", 7.0, BACK - 0.02, 3.0, 0.36, depth=0.02)
    _counter(b, 7.0, 4.9, 3.2, 0.6, body="dest_tier", top="stone_light", glow="EMIT_dest_cyan")
    b.anchor("staff", 7.0, 5.7, 0, facing=0, tag="merch")
    for x in (5.2, 8.8):   # tables of caps and scarves
        b.box("walnut", x - 0.7, 2.2, 0.0, x + 0.7, 3.0, 0.8, bevel=0.01)
        for k in range(4):
            b.cyl(("dest_seat", "dest_seat_b")[k % 2], x - 0.5 + k * 0.33, 2.6, 0.8, 0.12, 0.08, n=10)
        b.anchor("browse", x, 1.6, 0, facing=180, tag="merch")
    # gate A: the way from the concourse into the stand
    b.box("stone_dark", xl - 0.02, 2.4, 0.0, xl, 4.4, 2.2, bevel=0)
    b.box("EMIT_dest_cyan", xl - 0.03, 2.35, 2.2, xl, 4.45, 2.24, bevel=0)
    with b.at(xl - 0.035, 3.4, 0, rz=-90):   # faces the concourse (-X)
        b.text("EMIT_dest_glow", "GATE A", 0.0, 0.0, 2.55, 0.22, depth=0.004)
    b.anchor("staff", xl - 0.8, 1.6, 0, facing=0, tag="usher")
    for y in (1.6, 4.4):
        linear_light(b, 0.8, xl - 0.6, y, mat="EMIT_ceiling")

    # --- right concourse: food & drink (nearest the camera) ------------------------------
    b.box("terrazzo", xr, 0.0, 0.0, W - WALL, BACK, 0.012, bevel=0)
    b.box("dest_booth_a", xr, BACK - 0.02, 0.012, W - WALL, BACK, CEIL, bevel=0)
    b.box("stone_dark", xr, 2.4, 0.0, xr + 0.02, 4.4, 2.2, bevel=0)
    b.box("EMIT_dest_cyan", xr, 2.35, 2.2, xr + 0.03, 4.45, 2.24, bevel=0)
    with b.at(xr + 0.035, 3.4, 0, rz=90):   # faces +X
        b.text("EMIT_dest_glow", "GATE B", 0.0, 0.0, 2.55, 0.22, depth=0.004)
    b.box("screen_bezel", xr, 4.9, 0.4, xr + 0.04, 7.5, 1.9, bevel=0.01)
    b.box("EMIT_screen", xr + 0.04, 5.0, 0.5, xr + 0.045, 7.4, 1.8, bevel=0)
    b.box("EMIT_dest_led", xr + 0.045, 5.0, 0.5, xr + 0.05, 6.0, 1.8, bevel=0)
    b.anchor("staff", xr + 0.8, 1.6, 0, facing=0, tag="usher")
    cc = 74.6                      # centre of the counters
    b.box("walnut", cc - 4.0, 7.2, 0.0, cc + 4.0, BACK, 0.95, bevel=0.01)
    b.box("stone_light", cc - 4.0, 7.18, 0.95, cc + 4.0, BACK, 0.98, bevel=0.005)
    b.box("dest_seat_b", cc - 3.5, 7.3, 0.98, cc - 2.5, 7.8, 1.1, bevel=0.01)     # popcorn machine
    b.box("GLASS_window", cc - 3.48, 7.32, 1.1, cc - 2.52, 7.78, 1.7, bevel=0)
    b.box("prod_yellow", cc - 3.44, 7.36, 1.1, cc - 2.56, 7.74, 1.3, bevel=0)
    b.box("metal_brushed", cc - 0.9, 7.35, 0.98, cc + 0.1, 7.8, 1.65, bevel=0.015)  # drinks fountain
    b.box("EMIT_dest_led", cc - 0.85, 7.345, 1.35, cc + 0.05, 7.35, 1.6, bevel=0)
    for k in range(4):
        b.cyl("dest_seat_b", cc + 0.9 + 0.25 * k, 7.5, 0.98, 0.05, 0.3, n=8, r2=0.06)
    for k in range(4):
        x = cc - 2.8 + 1.85 * k
        b.box("screen_bezel", x - 0.8, BACK - 0.06, 1.9, x + 0.8, BACK - 0.02, 2.8, bevel=0.006)
        b.box("EMIT_screen", x - 0.76, BACK - 0.065, 1.94, x + 0.76, BACK - 0.06, 2.76, bevel=0)
    b.text("EMIT_dest_led", "SNACKS", cc, BACK - 0.02, 3.2, 0.36, depth=0.02)
    _counter(b, cc, 5.15, 7.4, 0.62, body="walnut", top="stone_dark", glow="EMIT_dest_led")
    b.box("GLASS_window", cc + 1.1, 4.98, 1.05, cc + 3.1, 5.3, 1.38, bevel=0)
    for k in range(6):
        b.box(("prod_yellow", "dest_seat_b", "prod_white")[k % 3], cc + 1.2 + k * 0.3, 5.04, 1.06, cc + 1.4 + k * 0.3,
              5.24, 1.16, bevel=0.006)
    for x in (cc - 1.9, cc + 1.9):
        b.anchor("staff", x, 6.2, 0, facing=0, tag="bar")
        b.anchor("stand", x, 4.45, 0, facing=180, tag="drinks")
        b.anchor("stand", x + (0.3 if x < cc else -0.3), 3.55, 0, facing=180, tag="drinks")
    for (x, y) in ((68.6, 2.2), (69.2, 4.6)):   # high tables
        b.cyl("metal_black", x, y, 0.0, 0.22, 0.03, n=12)
        b.cyl("metal_black", x, y, 0.03, 0.03, 1.0, n=8)
        b.cyl("stone_light", x, y, 1.03, 0.34, 0.04, n=16, bevel=0.008)
        b.anchor("stand", x - 0.62, y, 0, facing=90, tag="drinks")
        b.anchor("stand", x + 0.62, y, 0, facing=-90, tag="drinks")
    for y in (1.6, 4.4):
        linear_light(b, xr + 0.6, W - 0.8, y, mat="EMIT_ceiling")
    with b.at(W - 0.6, 1.0, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus", pot="pot_dark")

    # --- arena lighting: rows of spots over the stands and the court -----------------
    for y in (1.8, 5.0):
        for x in [xl + 1.0 + 1.9 * k for k in range(5)] + [xr - 1.0 - 1.9 * k for k in range(5)]:
            b.cyl("metal_black", x, y, CEIL - 0.12, 0.11, 0.12, n=10)
            b.cyl("EMIT_dest_glow", x, y, CEIL - 0.125, 0.08, 0.006, n=10)
    for x in (25.5, 29.5, 50.5, 54.5):
        for y in (1.6, 4.0):
            b.cyl("metal_black", x, y, CEIL - 0.12, 0.11, 0.12, n=10)
            b.cyl("EMIT_dest_glow", x, y, CEIL - 0.125, 0.08, 0.006, n=10)
