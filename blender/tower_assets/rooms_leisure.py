"""Batch E rooms: leisure and nightlife (cinema, arcade, karaoke, rooftop_bar).

Same frame as rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back
from the open front, z in [0, 3.7]. Each venue puts its defining feature where
the front camera sees it and keeps the front ~1.5 m clear so people show.
People anchors use b.anchor() (see rooms.py for the conventions).
"""

import math

from . import materials
from .props import (HIP_ARMCHAIR, armchair, bar_stool, bench_seat, bottle, coffee_table, downlight,
                    hip_stool, plant, planter_box, sofa, sofa_hips, tv)
from .rooms import BACK, CEIL, H, ROOM_ALIAS, WALL, shell

# --------------------------------------------------------------- materials
R = materials.register
# arcade
R("carpet_arcade", "#1B1C30", 0.95)
R("paint_midnight", "#1F2233", 0.8)
R("plastic_violet", "#4A2C7C", 0.4)
R("plastic_cobalt", "#21408F", 0.4)
R("EMIT_neon_pink", "#C2408E", 0.3, emit="#FF4FB8", strength=4.0)
R("EMIT_neon_cyan", "#3AB6C8", 0.3, emit="#4FF0FF", strength=4.0)
R("EMIT_neon_violet", "#7A4FC8", 0.3, emit="#A66BFF", strength=4.0)
# karaoke
R("carpet_plum", "#4E2C58", 1.0)
R("velvet_plum", "#5C2A52", 0.8)
R("GLASS_karaoke", "#8A78AE", 0.05, alpha=0.25)
# cinema
R("carpet_cinema", "#3B1D25", 1.0)
R("velvet_red", "#7C1E2B", 0.8)
# rooftop
R("deck_teak", "#9C6B45", 0.6)
R("fabric_outdoor", "#D8CCB4", 0.95)
# painted dusk backdrop: matte bands plus one glowing horizon band (a dark
# emit colour would be folded to strength 1 by the glTF exporter)
R("sky_high", "#2E3F73", 1.0)
R("sky_mid", "#6B5A96", 1.0)
R("sky_low", "#E3A07C", 1.0)
R("EMIT_dusk", "#E8875A", 0.9, emit="#FF8A50", strength=2.0)


def _neon(b, mat, pts, r=0.018, n=6):
    """Neon tube through a list of points."""
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod(mat, p0, p1, r, n=n)


# =====================================================================
# Arcade (6 tiles)
# =====================================================================
CAB_PROFILE = [(0.4, 0.0), (0.4, 1.85), (-0.14, 1.85), (-0.21, 1.57), (-0.1, 1.5),
               (-0.1, 1.0), (-0.42, 0.95), (-0.42, 0.84), (-0.3, 0.8), (-0.3, 0.0)]


def _cabinet(b, body, marquee, button="EMIT_neon_cyan"):
    """Upright arcade cabinet, 0.76 x 0.82 x 1.85 m; front -Y, origin on the
    floor at the footprint centre. The control deck reaches y = -0.42."""
    b.prism(body, CAB_PROFILE, -0.355, 0.355, axis="x", bevel=0.01)
    for sx in (-1, 1):
        b.prism("screen_bezel", CAB_PROFILE, sx * 0.355, sx * 0.38, axis="x", bevel=0)
    b.box("screen_bezel", -0.32, -0.105, 1.02, 0.32, -0.1, 1.48, bevel=0)
    b.box("EMIT_screen", -0.29, -0.112, 1.05, 0.29, -0.105, 1.45, bevel=0)
    b.box(marquee, -0.33, -0.215, 1.6, 0.33, -0.15, 1.82, bevel=0)
    b.box(marquee, -0.33, -0.305, 0.04, 0.33, -0.3, 0.07, bevel=0)          # kick-panel glow
    b.box("screen_bezel", -0.08, -0.305, 0.45, 0.08, -0.3, 0.62, bevel=0)   # coin door
    b.rod("metal_black", (-0.15, -0.3, 0.95), (-0.15, -0.3, 1.04), 0.008, n=6)
    b.sphere(marquee, -0.15, -0.3, 1.05, 0.022, u=6, v=4)
    for i in range(3):
        b.cyl(button, 0.02 + i * 0.08, -0.28 + 0.01 * i, 0.952, 0.018, 0.012, n=6)


def _claw_machine(b, body, header, rng):
    """Prize claw machine 0.9 x 0.9 x 2.0 m; front -Y, controls reach y = -0.52."""
    b.box(body, -0.45, -0.45, 0.0, 0.45, 0.45, 0.85, bevel=0.02)
    b.box("screen_bezel", -0.18, -0.455, 0.2, 0.18, -0.45, 0.5, bevel=0)      # prize flap
    b.box(body, -0.22, -0.52, 0.74, 0.22, -0.45, 0.86, bevel=0.01)            # control ledge
    b.rod("metal_black", (-0.1, -0.49, 0.86), (-0.1, -0.49, 0.94), 0.008, n=6)
    b.sphere(header, -0.1, -0.49, 0.95, 0.02, u=6, v=4)
    b.cyl(header, 0.08, -0.49, 0.86, 0.025, 0.012, n=6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box("metal_brushed", sx * 0.43 - 0.02, sy * 0.43 - 0.02, 0.85,
                  sx * 0.43 + 0.02, sy * 0.43 + 0.02, 1.75, bevel=0.004)
    b.box("GLASS_case", -0.41, -0.41, 0.86, 0.41, 0.41, 1.74, bevel=0)
    b.box(body, -0.45, -0.45, 1.75, 0.45, 0.45, 2.02, bevel=0.02)
    b.box(header, -0.4, -0.46, 1.8, 0.4, -0.45, 1.97, bevel=0)
    plush = ("prod_pink", "prod_yellow", "prod_blue", "prod_green")
    for i in range(9):
        x = -0.26 + (i % 3) * 0.26 + rng.uniform(-0.03, 0.03)
        y = -0.24 + (i // 3) * 0.24 + rng.uniform(-0.03, 0.03)
        b.sphere(plush[i % 4], x, y, 0.95 + rng.uniform(0.0, 0.05), 0.085, u=6, v=4)
    b.rod("metal_brushed", (0.06, 0.04, 1.74), (0.06, 0.04, 1.42), 0.007, n=5)
    b.cyl("metal_brushed", 0.06, 0.04, 1.38, 0.035, 0.05, n=8)
    for k in range(3):
        a = math.radians(90 + 120 * k)
        b.rod("metal_brushed", (0.06, 0.04, 1.38),
              (0.06 + 0.07 * math.cos(a), 0.04 + 0.07 * math.sin(a), 1.3), 0.006, n=4)


def arcade(b):
    W = 12.0
    shell(b, W, floor="carpet_arcade", wall="paint_midnight", ceiling="paint_charcoal",
          skirting="screen_bezel")
    rng = b.rng
    # glow-in-the-dark carpet confetti (flat, under 1.5 cm)
    confetti = ("EMIT_neon_pink", "EMIT_neon_cyan", "EMIT_neon_violet")
    for i in range(54):
        x, y = rng.uniform(0.4, W - 0.4), rng.uniform(0.3, 7.5)
        with b.at(x, y, 0.0, rz=rng.uniform(0, 180)):
            b.box(confetti[i % 3], -0.07, -0.012, 0.01, 0.07, 0.012, 0.013, bevel=0)

    # back wall: lightning neon + sign above the cabinet row
    _neon(b, "EMIT_neon_pink", [(0.5, BACK - 0.03, 2.25), (1.6, BACK - 0.03, 2.55), (2.7, BACK - 0.03, 2.25),
                                (3.8, BACK - 0.03, 2.55), (4.9, BACK - 0.03, 2.25), (6.0, BACK - 0.03, 2.55),
                                (7.1, BACK - 0.03, 2.25)])
    b.text("EMIT_neon_cyan", "ARCADE", 3.8, BACK - 0.012, 3.08, 0.46, depth=0.02)
    _neon(b, "EMIT_neon_violet", [(WALL + 0.03, 0.6, 2.4), (WALL + 0.03, 7.6, 2.4)])
    _neon(b, "EMIT_neon_cyan", [(W - WALL - 0.03, 0.6, 2.4), (W - WALL - 0.03, 7.6, 2.4)])

    # left wall: three cabinets facing +X (players in profile)
    bodies = ("plastic_violet", "plastic_cobalt")
    marquees = ("EMIT_neon_pink", "EMIT_neon_cyan", "EMIT_sign_amber", "EMIT_neon_violet", "EMIT_sign_green")
    for i, y in enumerate((2.7, 3.6, 4.5)):
        with b.at(WALL + 0.42, y, 0, rz=90):
            _cabinet(b, bodies[i % 2], marquees[(i + 2) % 5])
        b.anchor("stand", 1.32, y, 0, facing=-90, tag="game")
    # back row: five cabinets facing the camera
    for i in range(5):
        x = 2.0 + 0.9 * i
        with b.at(x, BACK - 0.41, 0):
            _cabinet(b, bodies[(i + 1) % 2], marquees[i % 5])
        b.anchor("stand", x, 6.75, 0, facing=180, tag="game")
    # two claw machines mid-floor, glowing toward the front
    for i, x in enumerate((7.0, 7.95)):
        with b.at(x, 3.2, 0):
            _claw_machine(b, bodies[i % 2], ("EMIT_neon_pink", "EMIT_sign_amber")[i], rng)
        b.anchor("stand", x, 2.33, 0, facing=180, tag="game")

    # compact air-hockey table in the middle of the floor, a player at each end
    ax, ay, hl = 4.0, 4.1, 0.9    # players land between the back-row players on screen
    b.box("plastic_cobalt", ax - hl, ay - 0.575, 0.18, ax + hl, ay + 0.575, 0.76, bevel=0.025)
    for dx in (-0.65, 0.65):
        b.box("metal_black", ax + dx - 0.18, ay - 0.35, 0.0, ax + dx + 0.18, ay + 0.35, 0.18, bevel=0.01)
    b.box("screen_bezel", ax - hl + 0.05, ay - 0.525, 0.76, ax + hl - 0.05, ay + 0.525, 0.78, bevel=0)
    for sy in (-1, 1):
        b.box("EMIT_neon_cyan", ax - hl, ay + sy * 0.55 - 0.025, 0.76, ax + hl, ay + sy * 0.55 + 0.025, 0.82, bevel=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box("EMIT_neon_cyan", ax + sx * (hl - 0.025) - 0.025, ay + sy * 0.34 - 0.185, 0.76,
                  ax + sx * (hl - 0.025) + 0.025, ay + sy * 0.34 + 0.185, 0.82, bevel=0)
    b.box("EMIT_neon_pink", ax - 0.012, ay - 0.5, 0.78, ax + 0.012, ay + 0.5, 0.782, bevel=0)
    b.cyl("EMIT_neon_pink", ax, ay, 0.78, 0.16, 0.002, n=16)
    b.cyl("screen_bezel", ax, ay, 0.781, 0.145, 0.002, n=16)
    b.cyl("prod_yellow", ax + 0.25, ay - 0.1, 0.78, 0.04, 0.012, n=10)
    for sx, m in ((-1, "prod_red"), (1, "prod_blue")):
        b.cyl(m, ax + sx * (hl - 0.3), ay + 0.05 * sx, 0.78, 0.06, 0.03, n=10)
        b.cyl(m, ax + sx * (hl - 0.3), ay + 0.05 * sx, 0.81, 0.025, 0.05, n=8)
    b.anchor("stand", ax - hl - 0.4, ay, 0, facing=90, tag="game")
    b.anchor("stand", ax + hl + 0.4, ay, 0, facing=-90, tag="game")

    # prize counter with a wall of plush behind
    px0, px1 = 8.5, 11.8
    b.box("plastic_violet", px0, BACK - 0.42, 0.0, px1, BACK - 0.02, 0.45, bevel=0.01)
    for z in (0.95, 1.45, 1.95, 2.45):
        b.box("metal_brushed", px0, BACK - 0.4, z - 0.025, px1, BACK - 0.02, z, bevel=0.004, axes="x")
    plush = ("prod_pink", "prod_yellow", "prod_blue", "prod_green")
    for k, z in enumerate((0.45, 0.95, 1.45, 1.95)):
        for i in range(7):
            x = px0 + 0.28 + i * 0.46 + rng.uniform(-0.04, 0.04)
            r = rng.uniform(0.09, 0.13)
            b.sphere(plush[(i + k) % 4], x, BACK - 0.22, z + r * 0.9, r, u=6, v=4)
    _neon(b, "EMIT_neon_pink", [(px0, BACK - 0.03, 2.7), (px1, BACK - 0.03, 2.7)], r=0.02)
    b.box("plastic_violet", 8.7, 5.4, 0.0, 11.5, 6.0, 1.0, bevel=0.015)
    b.box("stone_dark", 8.65, 5.36, 1.0, 11.55, 6.04, 1.04, bevel=0.008)
    b.box("EMIT_neon_cyan", 8.75, 5.39, 0.05, 11.45, 5.4, 0.09, bevel=0)
    b.box("GLASS_case", 8.8, 5.44, 1.04, 10.5, 5.74, 1.3, bevel=0)
    for i in range(6):
        b.sphere(plush[i % 4], 8.95 + i * 0.27, 5.59, 1.1, 0.05, u=6, v=4)
    with b.at(11.0, 5.75, 1.04, rz=180):
        b.box("screen_bezel", -0.15, -0.02, 0.1, 0.15, 0.02, 0.3, bevel=0.005)
        b.box("EMIT_screen", -0.135, -0.024, 0.115, 0.135, -0.019, 0.285, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.12, bevel=0.004)
    b.anchor("staff", 10.1, 6.75, 0, facing=0, tag="prizes")
    b.anchor("stand", 10.95, 4.95, 0, facing=180, tag="prizes")

    # ceiling: neon zigzags and a few violet discs
    _neon(b, "EMIT_neon_pink", [(0.8, 2.0, CEIL - 0.05), (2.6, 5.0, CEIL - 0.05), (4.4, 2.0, CEIL - 0.05),
                                (6.2, 5.0, CEIL - 0.05), (8.0, 2.0, CEIL - 0.05), (9.8, 5.0, CEIL - 0.05),
                                (11.2, 2.6, CEIL - 0.05)], r=0.022)
    _neon(b, "EMIT_neon_cyan", [(0.8, 3.0, CEIL - 0.08), (2.6, 6.0, CEIL - 0.08), (4.4, 3.0, CEIL - 0.08),
                                (6.2, 6.0, CEIL - 0.08), (8.0, 3.0, CEIL - 0.08), (9.8, 6.0, CEIL - 0.08),
                                (11.2, 3.6, CEIL - 0.08)], r=0.022)
    for x in (1.5, 5.3, 9.1):
        for y in (1.2, 6.8):
            b.cyl("metal_black", x, y, CEIL - 0.03, 0.12, 0.03, n=12)
            b.cyl("EMIT_neon_violet", x, y, CEIL - 0.036, 0.1, 0.006, n=12)


# =====================================================================
# Karaoke (6 tiles)
# =====================================================================
GY = 3.3   # glass fronts of the private rooms


def _karaoke_room(b, accent):
    """One private room in room-A coordinates: x 0.1..4.55, y GY..BACK.
    Screen on the left wall, sofas on the back wall and along the right wall.
    Room B reuses this mirrored."""
    x0, x1 = WALL, 4.55
    b.box("carpet_plum", x0, GY + 0.06, 0.01, x1, BACK, 0.016, bevel=0)
    # screen + speakers on the left wall
    with b.at(WALL, 5.55, 0, rz=90):
        tv(b, 2.2, 1.24, z=1.0)
        b.box(accent, -0.62, -0.054, 1.36, 0.62, -0.05, 1.42, bevel=0)     # lyric lines
        b.box("screen_bezel", -0.45, -0.054, 1.24, 0.45, -0.05, 1.29, bevel=0)
    for y in (4.0, 7.2):
        b.box("screen_bezel", WALL, y - 0.24, 0.0, WALL + 0.34, y + 0.24, 1.05, bevel=0.02)
        b.cyl("metal_dark", WALL + 0.34, y, 0.62, 0.11, 0.01, n=12, axis="x")
        b.cyl("metal_dark", WALL + 0.34, y, 0.3, 0.07, 0.01, n=12, axis="x")
    # sofas: back wall (faces the camera) and right wall (faces the screen)
    for i in range(7):                      # quilted acoustic panels above the sofa
        for k in range(3):
            px = x0 + 0.33 + i * 0.56
            pz = 1.12 + k * 0.47
            b.box("velvet_plum", px, BACK - 0.05, pz, px + 0.52, BACK, pz + 0.43, bevel=0.025)
    with b.at(2.4, BACK - 0.52, 0):
        sofa(b, 2.6, 0.9, fabric="velvet_plum", legs="metal_black", seats=3)
        for hip in sofa_hips(2.6, 0.9, 3):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(x1 - 0.47, 5.2, 0, rz=-90):
        sofa(b, 1.8, 0.9, fabric="velvet_plum", legs="metal_black", seats=2)
        for hip in sofa_hips(1.8, 0.9, 2):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(2.4, 6.05, 0):
        coffee_table(b, 1.2, 0.6, top="stone_dark", frame="metal_black")
    for dx in (-0.2, 0.15):
        b.rod("metal_black", (2.4 + dx, 5.95, 0.415), (2.4 + dx + 0.16, 6.0, 0.415), 0.016, n=6)
    # neon strip above the sofa (seen through the glass), cove, mirror ball
    b.box(accent, x0 + 0.3, BACK - 0.025, 1.0, x1 - 0.3, BACK - 0.005, 1.04, bevel=0)
    b.box(accent, x0 + 0.1, BACK - 0.04, CEIL - 0.13, x1 - 0.1, BACK - 0.01, CEIL - 0.1, bevel=0)
    b.rod("metal_black", (2.4, 5.4, CEIL), (2.4, 5.4, 3.4), 0.004, n=4, caps=False)
    b.sphere("chrome", 2.4, 5.4, 3.27, 0.14, u=10, v=7)


def _glass_front(b, x0, x1, door, sign_x, label, accent):
    """Glass front at y = GY with a solid header, posts and a glass door."""
    b.box("paint_midnight", x0, GY - 0.06, 2.55, x1, GY + 0.06, CEIL, bevel=0)
    b.box(accent, x0 + 0.05, GY - 0.065, 2.53, x1 - 0.05, GY - 0.055, 2.56, bevel=0)
    b.text(accent, label, sign_x, GY - 0.065, 3.05, 0.22, depth=0.01)
    posts = [x0, door[0], door[1], x1]
    mid = (x0 + door[0]) / 2
    posts.insert(1, mid)
    for x in sorted(set(posts)):
        b.box("metal_black", x - 0.025, GY - 0.03, 0.0, x + 0.025, GY + 0.03, 2.55, bevel=0.004)
    xs = sorted(set(posts))
    for a, c in zip(xs[:-1], xs[1:]):
        b.box("GLASS_karaoke", a + 0.025, GY - 0.006, 0.015, c - 0.025, GY + 0.006, 2.55, bevel=0)
    hx = door[0] + 0.12
    b.box("metal_brushed", hx - 0.012, GY - 0.05, 0.85, hx + 0.012, GY - 0.03, 1.55, bevel=0.004)


def karaoke(b):
    W = 12.0
    shell(b, W, floor="stone_dark", wall="paint_midnight", ceiling="paint_charcoal",
          skirting="screen_bezel")
    # the two private rooms (B is A mirrored about x = 4.65)
    _karaoke_room(b, "EMIT_neon_pink")
    with b.at(9.3, 0, 0, s=(-1, 1, 1)):
        _karaoke_room(b, "EMIT_neon_cyan")
    b.box("paint_midnight", 4.55, GY - 0.06, 0.0, 4.75, BACK, H, bevel=0.01, axes="z")
    b.box("paint_midnight", 9.2, GY - 0.06, 0.0, 9.35, BACK, H, bevel=0.01, axes="z")
    _glass_front(b, WALL, 4.55, (3.45, 4.4), 1.6, "ROOM 1", "EMIT_neon_pink")
    _glass_front(b, 4.75, 9.2, (4.9, 5.85), 7.7, "ROOM 2", "EMIT_neon_cyan")

    # light-up dance floor in front of the rooms
    cols = ("EMIT_neon_pink", "EMIT_neon_cyan", "EMIT_neon_violet", None)
    for i in range(15):
        for j in range(3):
            m = cols[(i + 2 * j) % 4]
            if m is None:
                continue
            x, y = 0.75 + 0.55 * i, 1.6 + 0.55 * j
            b.box(m, x - 0.25, y - 0.25, 0.01, x + 0.25, y + 0.25, 0.016, bevel=0)

    # small bar along the right side (runs front-to-back so nobody hides the staff)
    b.box("wood_dark", 10.2, 3.9, 0.0, 10.8, 7.0, 1.0, bevel=0.012)
    b.box("stone_dark", 10.12, 3.85, 1.0, 10.88, 7.05, 1.05, bevel=0.008)
    b.box("EMIT_neon_violet", 10.18, 3.95, 0.05, 10.2, 6.95, 0.08, bevel=0)
    b.box("wood_dark", 11.45, 3.9, 0.0, W - WALL, 7.4, 0.95, bevel=0.01)
    b.box("stone_dark", 11.42, 3.9, 0.95, W - WALL, 7.4, 0.98, bevel=0.005)
    b.box("EMIT_shelf", W - WALL - 0.015, 4.0, 1.15, W - WALL, 7.3, 2.45, bevel=0)
    rng = b.rng
    mats = ("bottle_green", "bottle_amber", "bottle_clear")
    for z in (1.15, 1.75):
        b.box("brass", 11.62, 4.0, z - 0.02, W - WALL - 0.015, 7.3, z, bevel=0.004)
        for i in range(8):
            y = 4.2 + i * 0.4 + rng.uniform(-0.04, 0.04)
            bottle(b, 11.75, y, z, mats[rng.randrange(3)], h=rng.uniform(0.26, 0.33), r=0.035)
    for y in (4.3, 5.0, 5.7, 6.4):
        with b.at(9.62, y, 0, rz=90):
            bar_stool(b, seat="leather_black", frame="metal_black", h=0.76)
            b.anchor("seat", *hip_stool(0.77), tag="bar")
    for y in (4.7, 6.2):
        b.anchor("staff", 11.15, y, 0, facing=-90, tag="bar")
    b.anchor("stand", 3.0, 2.2, 0, facing=0, tag="waiting")

    # ceiling: mirror ball over the dance floor, moving-head spots, neon coves
    b.rod("metal_black", (4.65, 2.2, CEIL), (4.65, 2.2, 3.3), 0.004, n=4, caps=False)
    b.sphere("chrome", 4.65, 2.2, 3.15, 0.17, u=10, v=7)
    for x, m in ((1.4, "EMIT_neon_pink"), (3.0, "EMIT_neon_cyan"), (6.3, "EMIT_neon_violet"),
                 (7.9, "EMIT_neon_pink")):
        b.box("metal_black", x - 0.08, 1.2 - 0.06, CEIL - 0.08, x + 0.08, 1.2 + 0.06, CEIL, bevel=0.01)
        with b.at(x, 1.2, CEIL - 0.12, rx=25):
            b.cyl("metal_black", 0, 0, -0.1, 0.06, 0.14, n=10)
            b.cyl(m, 0, 0, -0.106, 0.05, 0.008, n=10)
    b.box("EMIT_neon_violet", WALL, 0.3, CEIL - 0.06, WALL + 0.03, GY - 0.1, CEIL - 0.03, bevel=0)
    b.box("EMIT_neon_violet", W - WALL - 0.03, 0.3, CEIL - 0.06, W - WALL, 3.7, CEIL - 0.03, bevel=0)
    for x in (10.5, 11.5):
        downlight(b, x, 5.5, z=CEIL)
    for y in (4.5, 5.45, 6.4):              # pendants over the bar counter
        b.rod("metal_black", (10.5, y, CEIL), (10.5, y, 2.42), 0.005, n=4, caps=False)
        b.cyl("brass", 10.5, y, 2.27, 0.13, 0.15, n=14, r2=0.04)
        b.sphere("EMIT_warm", 10.5, y, 2.26, 0.05, u=8, v=5)


# =====================================================================
# Cinema (16 tiles)
# =====================================================================
ROWS_X0, ROW_PITCH, RISE = 5.4, 1.3, 0.22     # row k at x = ROWS_X0 + k * ROW_PITCH, tier k * RISE
N_ROWS = 6
SEAT_Y0, SEAT_PITCH, N_SEATS = 1.75, 0.8, 7
AUD_X1 = 14.2                                 # back wall of the auditorium


def _cinema_seat(b):
    """Upholstered cinema seat without armrests (they're shared and added per
    row); front -Y, origin on the tier floor. Seat surface 0.45 m."""
    b.box("metal_black", -0.2, -0.05, 0.0, 0.2, 0.2, 0.34, bevel=0)
    b.box("velvet_red", -0.27, -0.28, 0.33, 0.27, 0.2, 0.45, bevel=0.03)
    with b.at(0, 0.26, 0.38, rx=-8):
        b.box("velvet_red", -0.27, -0.06, 0.0, 0.27, 0.06, 0.66, bevel=0.03)


def cinema(b):
    W = 32.0
    shell(b, W, floor="carpet_cinema", wall="paint_charcoal", ceiling="plaster_dark", skirting=None)

    # --- screen on the left wall, masking frame, curtains, stage ----------
    b.box("screen_bezel", WALL, 0.7, 0.7, WALL + 0.04, 7.3, 3.45, bevel=0)
    b.box("EMIT_screen", WALL + 0.04, 0.85, 0.85, WALL + 0.05, 7.15, 3.3, bevel=0)
    # a hint of the film: warm horizon band and a dark foreground
    b.box("EMIT_sign_amber", WALL + 0.05, 0.85, 1.55, WALL + 0.056, 7.15, 1.8, bevel=0)
    b.box("screen_bezel", WALL + 0.05, 0.85, 0.85, WALL + 0.056, 7.15, 1.3, bevel=0)
    for y0, y1 in ((0.15, 0.75), (7.25, 7.85)):
        pts = []
        n = 8
        for i in range(n + 1):
            y = y0 + (y1 - y0) * i / n
            pts.append((WALL + 0.12 + 0.06 * (i % 2), y))
        pts += [(WALL + 0.02, y1), (WALL + 0.02, y0)]
        b.prism("velvet_red", pts, 0.0, CEIL - 0.02, axis="z", bevel=0)
    b.box("wood_dark", WALL, 0.0, 0.0, 1.3, BACK, 0.28, bevel=0.01)
    b.box("EMIT_guide", 1.3, 0.05, 0.24, 1.32, BACK - 0.05, 0.26, bevel=0)

    # --- stepped tiers rising to the right, with lit nosings ----------------
    for k in range(1, N_ROWS):
        xa = ROWS_X0 + k * ROW_PITCH - 0.65
        xb = ROWS_X0 + (k + 1) * ROW_PITCH - 0.65 if k < N_ROWS - 1 else AUD_X1
        t = k * RISE
        b.box("carpet_cinema", xa, 0.0, 0.0, xb, BACK, t, bevel=0)
        b.box("EMIT_guide", xa, 0.0, t - 0.035, xb, 0.006, t - 0.015, bevel=0)     # front nosing glow
        b.box("EMIT_guide", xa - 0.006, 0.12, t - 0.03, xa, 1.25, t - 0.012, bevel=0)  # aisle step light
    # --- seats: 6 rows x 7, all facing the screen ---------------------------
    for k in range(N_ROWS):
        x = ROWS_X0 + k * ROW_PITCH
        t = k * RISE
        for j in range(N_SEATS):
            y = SEAT_Y0 + j * SEAT_PITCH
            with b.at(x, y, t, rz=-90):
                _cinema_seat(b)
                b.anchor("seat", 0.0, 0.05, 0.45, tag="cinema")
        # shared armrests between and at the ends of the seats
        for j in range(N_SEATS + 1):
            y = SEAT_Y0 + (j - 0.5) * SEAT_PITCH
            b.box("metal_black", x - 0.3, y - 0.05, t, x + 0.25, y + 0.05, t + 0.62, bevel=0.012)
        b.box("EMIT_guide", x - 0.28, SEAT_Y0 - 0.5 * SEAT_PITCH - 0.051, t + 0.08,
              x + 0.2, SEAT_Y0 - 0.5 * SEAT_PITCH - 0.05, t + 0.11, bevel=0)

    # --- auditorium back wall with a doorway at the front + stairs down -------
    b.box("paint_charcoal", AUD_X1, 1.45, 0.0, AUD_X1 + 0.2, BACK, H, bevel=0.01, axes="z")
    b.box("paint_charcoal", AUD_X1, 0.0, 2.5, AUD_X1 + 0.2, 1.45, CEIL, bevel=0)
    for i in range(4):   # acoustic panels on the auditorium side
        y0 = 1.8 + i * 1.5
        b.box("fabric_charcoal", AUD_X1 - 0.04, y0, 0.9 + (N_ROWS - 1) * RISE, AUD_X1, y0 + 1.3, CEIL - 0.3, bevel=0.01)
    b.box("EMIT_warm", AUD_X1 - 0.005, 4.0, 2.85, AUD_X1, 4.6, 3.2, bevel=0)  # projection port
    top = (N_ROWS - 1) * RISE
    for i in range(1, 5):
        h = top - RISE * i
        b.box("carpet_cinema", AUD_X1, 0.1, 0.0, AUD_X1 + 0.2 + 0.28 * i, 1.4, h, bevel=0)
        b.box("EMIT_guide", AUD_X1 + 0.2 + 0.28 * (i - 1), 0.1, h - 0.03,
              AUD_X1 + 0.2 + 0.28 * i, 0.106, h - 0.012, bevel=0)
    b.box("carpet_cinema", AUD_X1, 0.1, 0.0, AUD_X1 + 0.2, 1.4, top, bevel=0)
    b.rod("metal_black", (AUD_X1 + 0.2, 1.38, top + 0.9), (AUD_X1 + 0.2 + 0.28 * 4, 1.38, 0.9), 0.02, n=6)
    b.rod("metal_black", (AUD_X1 + 0.2 + 0.28 * 4, 1.38, 0.0), (AUD_X1 + 0.2 + 0.28 * 4, 1.38, 0.9), 0.02, n=6)

    # --- ceiling: star field over the auditorium, downlights in the foyer ------
    rng = b.rng
    for i in range(70):
        x, y = rng.uniform(1.5, AUD_X1 - 0.3), rng.uniform(0.3, 7.6)
        s = rng.uniform(0.015, 0.03)
        b.quad_z("EMIT_lights", x - s, y - s, x + s, y + s, CEIL - 0.002, facing=-1)
    for x in (16.5, 19.5, 22.5, 25.5, 28.5, 31.0):
        for y in (1.5, 4.5):
            downlight(b, x, y, z=CEIL)

    # --- foyer --------------------------------------------------------------------
    b.box("stone_dark", AUD_X1 + 0.2, 0.0, 0.01, W - WALL, BACK, 0.014, bevel=0)
    # posters (lightboxes) and a neon sign
    for i, x in enumerate((16.2, 17.8, 19.4, 21.0)):
        b.box("metal_black", x - 0.62, BACK - 0.05, 0.9, x + 0.62, BACK, 2.75, bevel=0.01)
        b.box("EMIT_sign", x - 0.56, BACK - 0.055, 0.96, x + 0.56, BACK - 0.05, 2.69, bevel=0)
        cols = (("prod_red", "prod_yellow"), ("prod_blue", "prod_red"),
                ("prod_yellow", "prod_blue"), ("prod_blue", "prod_yellow"))[i]
        b.box(cols[0], x - 0.5, BACK - 0.06, 1.02, x + 0.5, BACK - 0.055, 1.9 + 0.1 * (i % 2), bevel=0)
        b.box(cols[1], x - 0.3 + 0.1 * i, BACK - 0.065, 1.5, x + 0.1 + 0.05 * i, BACK - 0.06, 2.45, bevel=0)
    b.text("EMIT_sign_red", "CINEMA", 18.6, BACK - 0.02, 3.18, 0.42, depth=0.02)
    with b.at(18.6, 5.6, 0):
        bench_seat(b, w=2.0, d=0.42, top="velvet_red", frame="metal_black", h=0.46)
        for dx in (-0.45, 0.45):
            b.anchor("seat", dx, 0.0, 0.46, tag="lobby")

    # concession counter
    cx0, cx1 = 24.0, 30.6
    b.box("wood_dark", cx0, 4.5, 0.0, cx1, 5.15, 1.0, bevel=0.012)
    b.box("stone_dark", cx0 - 0.04, 4.46, 1.0, cx1 + 0.04, 5.19, 1.05, bevel=0.008)
    b.box("EMIT_sign_red", cx0 + 0.05, 4.48, 0.06, cx1 - 0.05, 4.5, 0.1, bevel=0)
    b.box("GLASS_case", 28.6, 4.52, 1.05, 30.4, 4.85, 1.38, bevel=0)
    for i in range(7):
        m = ("prod_red", "prod_yellow", "prod_blue")[i % 3]
        b.box(m, 28.7 + i * 0.24, 4.58, 1.06, 28.88 + i * 0.24, 4.8, 1.14, bevel=0.006)
    with b.at(26.2, 4.9, 1.05, rz=180):
        b.box("screen_bezel", -0.15, -0.02, 0.1, 0.15, 0.02, 0.3, bevel=0.005)
        b.box("EMIT_screen", -0.135, -0.024, 0.115, 0.135, -0.019, 0.285, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.12, bevel=0.004)
    # back counter: popcorn machine, drinks fountain, cups; menu screens above
    b.box("wood_dark", cx0 - 0.2, 7.2, 0.0, cx1 + 0.2, BACK, 0.95, bevel=0.01)
    b.box("stone_dark", cx0 - 0.2, 7.18, 0.95, cx1 + 0.2, BACK, 0.98, bevel=0.005)
    b.box("prod_red", 24.6, 7.3, 0.98, 25.6, 7.8, 1.1, bevel=0.01)
    b.box("GLASS_case", 24.62, 7.32, 1.1, 25.58, 7.78, 1.75, bevel=0)
    b.box("prod_yellow", 24.66, 7.36, 1.1, 25.54, 7.74, 1.32, bevel=0)
    b.box("prod_red", 24.6, 7.3, 1.75, 25.6, 7.8, 1.9, bevel=0.01)
    b.box("EMIT_warm", 24.7, 7.4, 1.735, 25.5, 7.7, 1.745, bevel=0)
    b.box("metal_brushed", 27.6, 7.35, 0.98, 28.6, 7.8, 1.65, bevel=0.015)
    b.box("EMIT_sign_red", 27.65, 7.345, 1.35, 28.55, 7.35, 1.6, bevel=0)
    for i in range(4):
        b.rod("metal_black", (27.75 + 0.22 * i, 7.38, 1.25), (27.75 + 0.22 * i, 7.3, 1.2), 0.01, n=5)
    for i in range(3):
        b.cyl("prod_red", 29.2 + 0.2 * i, 7.5, 0.98, 0.05, 0.32, n=8, r2=0.06)
    for i in range(4):
        x = 24.6 + 1.65 * i
        b.box("screen_bezel", x - 0.72, BACK - 0.04, 1.95, x + 0.72, BACK, 2.85, bevel=0.006)
        b.box("EMIT_screen", x - 0.68, BACK - 0.045, 1.99, x + 0.68, BACK - 0.04, 2.81, bevel=0)
    # queue stanchions
    for i in range(6):
        x = 25.4 + i * 1.0
        b.cyl("metal_black", x, 3.3, 0.0, 0.15, 0.02, n=10)
        b.cyl("metal_brushed", x, 3.3, 0.02, 0.025, 0.93, n=8)
        if i < 5:
            b.box("velvet_red", x, 3.29, 0.82, x + 1.0, 3.31, 0.9, bevel=0)

    # people at the counter: staff either side of the queue
    b.anchor("staff", 25.5, 6.1, 0, facing=0, tag="concession")
    b.anchor("staff", 29.8, 6.1, 0, facing=0, tag="concession")
    b.anchor("stand", 27.2, 3.95, 0, facing=180, tag="queue")
    b.anchor("stand", 28.05, 3.9, 0, facing=-90, tag="queue")
    b.anchor("staff", 16.5, 1.7, 0, facing=0, tag="usher")
    # self-service ticket kiosks between the posters and the counter
    for x in (21.9, 22.9):
        b.box("metal_dark", x - 0.25, 2.55, 0.0, x + 0.25, 2.85, 1.1, bevel=0.02)
        with b.at(x, 2.6, 1.1, rx=-25):
            b.box("metal_dark", -0.27, -0.05, 0.0, 0.27, 0.05, 0.5, bevel=0.015)
            b.box("EMIT_screen", -0.23, -0.056, 0.05, 0.23, -0.05, 0.45, bevel=0)
        b.box("EMIT_sign_red", x - 0.25, 2.545, 0.95, x + 0.25, 2.55, 1.02, bevel=0)
        b.anchor("stand", x, 2.0, 0, facing=180, tag="tickets")
    with b.at(31.3, 1.0, 0):
        plant(b, h=1.4, pot_r=0.22, style="ficus", pot="pot_dark")


# =====================================================================
# Rooftop bar (10 tiles)
# =====================================================================
def _string_lights(b, p0, p1, sag=0.25, spans=3, bulbs_per_span=7):
    """Catenary string of bulbs between two points (sags in each span)."""
    (x0, y0, z0), (x1, y1, z1) = p0, p1
    n = spans * bulbs_per_span
    pts = []
    for i in range(n + 1):
        t = i / n
        local = (t * spans) % 1.0
        z = z0 + (z1 - z0) * t - sag * math.sin(math.pi * local)
        pts.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z))
    for a, c in zip(pts[:-1], pts[1:]):
        b.rod("metal_black", a, c, 0.004, n=3, caps=False)
    for i, (x, y, z) in enumerate(pts):
        if i % bulbs_per_span:
            b.ico("EMIT_warm", x, y, z - 0.04, 0.035, subdiv=1)


def _lounge(b, cx, cy_sofa, fabric, accent):
    """Outdoor sofa facing the camera, fire table, two armchairs at its ends."""
    with b.at(cx, cy_sofa, 0):
        sofa(b, 2.4, 0.9, fabric=fabric, legs="wood_dark", seats=3)
        for hip in sofa_hips(2.4, 0.9, 3):
            b.anchor("seat", *hip, tag="lounge")
    # scatter cushion propped against the back cushion, clear of the sitter
    b.box(accent, cx - 0.95, cy_sofa + 0.07, 0.55, cx - 0.57, cy_sofa + 0.21, 0.85, bevel=0.04)
    ty = cy_sofa - 1.2
    b.box("concrete_dark", cx - 0.6, ty - 0.3, 0.0, cx + 0.6, ty + 0.3, 0.4, bevel=0.02)
    b.box("metal_black", cx - 0.42, ty - 0.08, 0.4, cx + 0.42, ty + 0.08, 0.41, bevel=0)
    b.box("EMIT_warm", cx - 0.38, ty - 0.05, 0.41, cx + 0.38, ty + 0.05, 0.43, bevel=0)
    for sx, rz in ((-1, 90), (1, -90)):
        with b.at(cx + sx * 1.65, ty, 0, rz=rz):
            armchair(b, fabric=fabric, legs="wood_dark")
            b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")


def rooftop_bar(b):
    W = 20.0
    b.alias.update(ROOM_ALIAS)
    # deck with plank seams
    b.box("deck_teak", WALL, 0.0, 0.0, W - WALL, BACK, 0.01, bevel=0)
    for i in range(1, 32):
        y = i * 0.25
        b.box("wood_dark", WALL, y - 0.004, 0.01, W - WALL, y + 0.004, 0.0115, bevel=0)
    # side walls with timber slat screens
    for x0 in (0.0, W - WALL):
        b.box("concrete", x0, 0.0, 0.0, x0 + WALL, BACK, H, bevel=0.012, axes="z")
    for i in range(26):
        y = 0.55 + i * 0.27
        b.box("oak", WALL, y, 0.1, WALL + 0.035, y + 0.12, 2.7, bevel=0)
        b.box("oak", W - WALL - 0.035, y, 0.1, W - WALL, y + 0.12, 2.7, bevel=0)
    # back: low glass balustrade, then a painted dusk skyline and sky
    gy = 7.35
    for i in range(14):
        x = WALL + 0.05 + i * (W - 2 * WALL - 0.1) / 13
        b.box("metal_black", x - 0.025, gy - 0.025, 0.0, x + 0.025, gy + 0.025, 1.08, bevel=0)
    b.box("GLASS_rail", WALL + 0.05, gy - 0.008, 0.06, W - WALL - 0.05, gy + 0.008, 1.02, bevel=0)
    b.box("oak", WALL, gy - 0.05, 1.06, W - WALL, gy + 0.05, 1.11, bevel=0.012)
    b.box("deck_teak", WALL, BACK, 0.0, W - WALL, 7.9, 0.01, bevel=0)
    b.box("EMIT_dusk", 0.0, 7.95, 0.0, W, 8.0, 0.95, bevel=0)
    b.box("sky_low", 0.0, 7.95, 0.95, W, 8.0, 1.7, bevel=0)
    b.box("sky_mid", 0.0, 7.95, 1.7, W, 8.0, 2.7, bevel=0)
    b.box("sky_high", 0.0, 7.95, 2.7, W, 8.0, H, bevel=0)
    rng = b.rng
    x = WALL
    while x < W - WALL - 0.4:
        w = rng.uniform(0.5, 1.4)
        h = rng.uniform(0.9, 2.4)
        x1 = min(x + w, W - WALL)
        b.box("facade_dark", x, 7.9, 0.0, x1, 7.95, h, bevel=0)
        for k in range(int((h - 0.4) / 0.25)):
            if rng.random() < 0.55:
                wx = rng.uniform(x + 0.08, x1 - 0.12)
                b.quad_y("EMIT_windows", wx, 0.45 + k * 0.25, wx + 0.06, 0.5 + k * 0.25, 7.899)
        x = x1 + rng.uniform(0.0, 0.25)

    # pergola over the lounge (rafter tops reach the full 3.7 m)
    px0, px1 = 0.6, 13.6
    for x in (px0, (px0 + px1) / 2, px1):
        for y in (1.7, 6.8):
            b.box("wood_dark", x - 0.07, y - 0.07, 0.0, x + 0.07, y + 0.07, 3.45, bevel=0.01)
    for y in (1.7, 6.8):
        b.box("wood_dark", px0 - 0.15, y - 0.06, 3.3, px1 + 0.15, y + 0.06, 3.45, bevel=0.01)
    nr = 22
    for i in range(nr + 1):
        x = px0 - 0.1 + i * (px1 - px0 + 0.2) / nr
        b.box("wood_dark", x - 0.03, 1.4, 3.45, x + 0.03, 7.25, H, bevel=0)
    for y in (2.5, 4.3, 6.1):
        _string_lights(b, (px0, y, 3.25), (px1, y, 3.25), sag=0.28, spans=3, bulbs_per_span=7)
    _string_lights(b, (px1, 3.4, 3.25), (W - WALL - 0.05, 3.4, 3.0), sag=0.2, spans=2, bulbs_per_span=6)

    # two lounges, a patio heater between them, planters along the balustrade
    _lounge(b, 3.6, 6.25, "fabric_outdoor", "fabric_terracotta")
    _lounge(b, 10.0, 6.25, "fabric_outdoor", "fabric_green")
    b.cyl("metal_black", 6.8, 5.0, 0.0, 0.22, 0.05, n=12)
    b.cyl("metal_black", 6.8, 5.0, 0.05, 0.03, 2.05, n=8)
    b.cyl("EMIT_warm", 6.8, 5.0, 2.1, 0.06, 0.25, n=10, r2=0.06)
    b.cyl("metal_black", 6.8, 5.0, 2.35, 0.42, 0.12, n=16, r2=0.08)
    for x in (2.2, 6.8, 11.4):
        with b.at(x, 7.08, 0):
            planter_box(b, 2.4 if x != 6.8 else 1.6, 0.4, h=0.55, box="concrete_dark", leaf="plant", n=3)
    for x in (0.6, W - 0.6):
        with b.at(x, 1.0, 0):
            plant(b, h=1.6, pot_r=0.24, style="ficus", pot="pot_dark")

    # bar on the right under a slanted canopy
    bx0, bx1 = 14.4, 19.5
    b.box("wood_dark", bx0, 4.35, 0.0, bx1, 4.95, 1.04, bevel=0.012)
    for i in range(26):
        x = bx0 + 0.05 + i * (bx1 - bx0 - 0.1) / 26
        b.box("oak", x, 4.31, 0.1, x + 0.12, 4.35, 0.98, bevel=0)
    b.box("stone_light", bx0 - 0.05, 4.28, 1.04, bx1 + 0.05, 5.0, 1.09, bevel=0.01, seg=2)
    b.box("EMIT_warm", bx0 + 0.05, 4.3, 0.04, bx1 - 0.05, 4.31, 0.08, bevel=0)
    b.box("wood_dark", bx0, 6.35, 0.0, bx1, 6.9, 0.95, bevel=0.01)
    b.box("stone_light", bx0, 6.33, 0.95, bx1, 6.9, 0.98, bevel=0.006)
    for z in (1.4, 1.85):
        b.box("oak", bx0 + 0.2, 6.6, z - 0.03, bx1 - 0.2, 6.9, z, bevel=0.006)
        mats = ("bottle_green", "bottle_amber", "bottle_clear")
        for i in range(10):
            bottle(b, bx0 + 0.45 + i * 0.46, 6.75, z, mats[(i + int(z * 10)) % 3], h=0.28, r=0.035)
    for x in (bx0 + 0.2, bx1 - 0.2):
        b.box("oak", x - 0.03, 6.6, 0.98, x + 0.03, 6.9, 1.9, bevel=0.006)
    # lean-to canopy: high at the back on a post-and-beam frame, sloping toward the guests
    for x in (bx0 - 0.2, bx1 + 0.15):
        b.box("metal_black", x - 0.04, 7.0, 0.0, x + 0.04, 7.08, 3.3, bevel=0.006)
    b.box("metal_black", bx0 - 0.25, 7.0, 3.22, bx1 + 0.2, 7.08, 3.3, bevel=0.005)
    b.prism("fabric_outdoor", [(3.6, 2.6), (7.25, 3.3), (7.25, 3.34), (3.6, 2.64)],
            bx0 - 0.35, bx1 + 0.3, axis="x", bevel=0)
    b.box("oak", bx0 - 0.35, 3.57, 2.52, bx1 + 0.3, 3.63, 2.64, bevel=0.006)
    for x in (14.95, 15.65, 18.25, 18.95):
        with b.at(x, 3.68, 0, rz=180):
            bar_stool(b, seat="leather_tan", frame="brass", h=0.76)
            b.anchor("seat", *hip_stool(0.77), tag="bar")
    b.anchor("staff", 16.6, 5.65, 0, facing=0, tag="bar")
    b.anchor("staff", 17.4, 5.65, 0, facing=0, tag="bar")
    # a high table for standing drinkers near the front
    for x in (8.0, 12.2):
        b.cyl("metal_black", x, 2.6, 0.0, 0.22, 0.03, n=12)
        b.cyl("metal_black", x, 2.6, 0.03, 0.03, 1.0, n=8)
        b.cyl("stone_light", x, 2.6, 1.03, 0.32, 0.04, n=16, bevel=0.008)
        b.cyl("EMIT_warm", x, 2.6, 1.07, 0.04, 0.08, n=8)
        b.anchor("stand", x - 0.62, 2.6, 0, facing=90, tag="drinks")
