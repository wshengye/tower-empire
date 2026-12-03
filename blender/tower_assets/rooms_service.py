"""Emergencies update: the two optional crew rooms.

maintenance: workshop for the on-call maintenance crew (workbench and pegboard,
    parts shelving, the building's electrical panel, pipes and valves, a step
    ladder, a tool chest).
security: CCTV office for the on-call security team (monitor wall, desk,
    lockers, radios on charge, fire extinguishers, first-aid box).

Same conventions as rooms.py: Blender axes, x in [0, W], y in [0, 8] going back
from the open front, z up, no front wall. People anchors via b.anchor().
"""

from . import materials
from .props import HIP_OFFICE_CHAIR, cabinet, keyboard, office_chair
from .rooms import BACK, CEIL, WALL, linear_light, shell

R = materials.register
R("pegboard", "#B99B70", 0.85)
R("hivis", "#F07A1E", 0.7)
R("paint_secnavy", "#2C3A55", 0.85)
R("carpet_slate", "#3B414C", 0.95)
R("EMIT_cctv", "#B8D4C8", 0.4, emit="#9FD9C0", strength=3.4)


def _tool_board(b, x0, x1, z0, z1):
    """Pegboard on the back wall with hand tools hanging on it."""
    y = BACK - 0.015
    b.box("pegboard", x0, y, z0, x1, BACK, z1, bevel=0)
    rng = b.rng
    x = x0 + 0.12
    while x < x1 - 0.15:
        k = rng.random()
        z = rng.uniform(z0 + 0.25, z1 - 0.2)
        if k < 0.35:                                   # spanner
            b.rod("metal_brushed", (x, y - 0.012, z - 0.16), (x, y - 0.012, z + 0.12), 0.011, n=6)
            b.box("metal_brushed", x - 0.03, y - 0.02, z + 0.1, x + 0.03, y - 0.005, z + 0.15, bevel=0)
            x += 0.11
        elif k < 0.6:                                  # hammer
            b.rod("wood_dark", (x, y - 0.015, z - 0.18), (x, y - 0.015, z + 0.1), 0.014, n=6)
            b.box("metal_dark", x - 0.07, y - 0.03, z + 0.08, x + 0.07, y - 0.005, z + 0.13, bevel=0.005)
            x += 0.2
        elif k < 0.8:                                  # screwdriver
            b.rod(("prod_red", "prod_yellow")[rng.randrange(2)], (x, y - 0.015, z - 0.02), (x, y - 0.015, z + 0.1), 0.016, n=6)
            b.rod("metal_brushed", (x, y - 0.015, z - 0.17), (x, y - 0.015, z - 0.02), 0.005, n=4)
            x += 0.09
        else:                                          # cordless drill
            b.box("prod_yellow", x - 0.02, y - 0.06, z - 0.14, x + 0.03, y - 0.01, z, bevel=0.01)
            b.box("prod_yellow", x - 0.02, y - 0.06, z, x + 0.16, y - 0.01, z + 0.07, bevel=0.012)
            b.box("plastic_dark", x - 0.04, y - 0.07, z - 0.2, x + 0.05, y - 0.005, z - 0.14, bevel=0.008)
            x += 0.26


def maintenance(b):
    """Maintenance crew's workshop (3 tiles)."""
    W = 6.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", skirting="plastic_dark")
    b.box("paint_white", WALL, BACK - 0.02, 1.25, W - WALL, BACK - 0.005, CEIL, bevel=0)

    # workbench along the back wall, pegboard above it
    bx0, bx1, by0 = 0.35, 3.3, BACK - 0.75
    b.box("oak", bx0, by0, 0.88, bx1, BACK - 0.03, 0.93, bevel=0.008)
    for x in (bx0 + 0.06, bx1 - 0.1):
        b.box("metal_dark", x, by0 + 0.05, 0, x + 0.05, BACK - 0.05, 0.88, bevel=0.006)
    b.box("metal_dark", bx0 + 0.06, by0 + 0.05, 0.18, bx1 - 0.06, BACK - 0.05, 0.21, bevel=0.004)
    b.box("prod_blue", bx0 + 0.15, by0 + 0.1, 0.21, bx0 + 0.6, BACK - 0.1, 0.42, bevel=0.01)      # parts crate
    b.box("prod_red", bx1 - 0.7, by0 + 0.1, 0.21, bx1 - 0.2, BACK - 0.1, 0.36, bevel=0.01)
    # bench vise and a pipe section being worked on
    b.box("prod_blue", bx0 + 0.25, by0 + 0.02, 0.93, bx0 + 0.45, by0 + 0.2, 1.05, bevel=0.01)
    b.rod("metal_brushed", (bx0 + 0.35, by0 - 0.05, 1.0), (bx0 + 0.35, by0 + 0.08, 1.0), 0.012, n=6)
    b.rod("copper", (bx0 + 0.6, by0 + 0.3, 0.97), (bx0 + 1.6, by0 + 0.3, 0.97), 0.03, n=10)
    b.box("prod_yellow", bx1 - 1.0, by0 + 0.2, 0.93, bx1 - 0.6, by0 + 0.45, 1.05, bevel=0.012)    # toolbox
    _tool_board(b, bx0 + 0.05, bx1 - 0.05, 1.1, 2.05)
    linear_light(b, bx0 + 0.3, bx1 - 0.3, BACK - 0.5, z=2.2)

    # parts shelving at the back right: bins, pipe fittings, cable reels
    sx0, sx1 = 3.65, W - WALL - 0.15
    for x in (sx0, sx1):
        for y in (BACK - 0.5, BACK - 0.06):
            b.box("metal_brushed", x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 2.1, bevel=0.004, axes="z")
    rng = b.rng
    for z in (0.12, 0.62, 1.12, 1.62, 2.08):
        b.box("metal_brushed", sx0, BACK - 0.51, z - 0.02, sx1, BACK - 0.05, z, bevel=0.004, axes="x")
    for z in (0.12, 0.62, 1.12):
        x = sx0 + 0.06
        while x < sx1 - 0.3:
            w = rng.uniform(0.28, 0.4)
            b.box(("prod_blue", "prod_red", "prod_yellow")[rng.randrange(3)], x, BACK - 0.46, z, x + w, BACK - 0.08, z + 0.24, bevel=0.012)
            x += w + 0.04
    for i in range(3):                                   # cable reels
        b.cyl(("prod_red", "prod_blue", "prod_green")[i], sx0 + 0.3 + i * 0.6, BACK - 0.28, 1.62, 0.2, 0.22, n=12, axis="y")
    for i in range(6):                                   # copper fittings
        b.cyl("copper", sx0 + 0.15 + i * 0.3, BACK - 0.3, 2.08, 0.05, 0.16, n=8)

    # building pipes along the top of the back wall, with a red valve wheel
    for z, r in ((2.75, 0.05), (2.95, 0.035)):
        b.rod("copper", (WALL, BACK - 0.12, z), (W - WALL, BACK - 0.12, z), r, n=10)
    b.rod("copper", (2.4, BACK - 0.12, 2.75), (2.4, BACK - 0.12, 1.25), 0.05, n=10)
    b.cyl("metal_dark", 2.4, BACK - 0.2, 2.2, 0.07, 0.12, n=10, axis="y")
    b.cyl("prod_red", 2.4, BACK - 0.33, 2.2, 0.17, 0.035, n=14, axis="y")

    # the building's electrical panel on the left wall (front faces +X)
    with b.at(WALL + 0.09, 4.2, 0, rz=90):
        b.box("metal_brushed", -0.65, -0.09, 0.9, 0.65, 0.0, 2.2, bevel=0.01)
        b.box("metal_dark", -0.6, -0.1, 0.95, 0.6, -0.09, 2.15, bevel=0)
        for row in range(4):
            for col in range(9):
                x = -0.5 + col * 0.125
                z = 1.1 + row * 0.27
                b.box("plastic_white", x - 0.035, -0.13, z, x + 0.035, -0.1, z + 0.14, bevel=0.004)
                b.box("EMIT_indicator", x - 0.012, -0.135, z + 0.15, x + 0.012, -0.13, z + 0.17, bevel=0)
        b.box("tactile_yellow", -0.3, -0.105, 2.02, 0.3, -0.1, 2.1, bevel=0)

    # step ladder against the right wall, hi-vis vests and hard hats on hooks
    xl = W - WALL - 0.08
    for y in (1.6, 2.1):
        b.rod("metal_brushed", (xl - 0.3, y, 0), (xl, y, 2.1), 0.022, n=6)
    for k in range(6):
        z = 0.3 + k * 0.3
        b.box("metal_brushed", xl - 0.3 + z / 2.1 * 0.3 - 0.03, 1.6, z, xl - 0.3 + z / 2.1 * 0.3 + 0.03, 2.1, z + 0.03, bevel=0.004)
    for i, y in enumerate((3.0, 3.5, 4.0)):
        b.rod("metal_dark", (W - WALL, y, 1.75), (W - WALL - 0.08, y, 1.75), 0.01, n=4)
        b.box("hivis", W - WALL - 0.08, y - 0.2, 1.05, W - WALL - 0.02, y + 0.2, 1.72, bevel=0.03)
        b.box("tactile_yellow", W - WALL - 0.085, y - 0.2, 1.3, W - WALL - 0.075, y + 0.2, 1.34, bevel=0)
        if i < 2:
            b.cyl("prod_yellow", W - WALL - 0.2, y, 1.9, 0.13, 0.1, n=12, r2=0.1)

    # rolling tool chest
    with b.at(4.6, 6.4, 0):
        b.box("prod_red", -0.45, -0.25, 0.1, 0.45, 0.25, 1.0, bevel=0.015)
        for k in range(6):
            z = 0.2 + k * 0.13
            b.box("metal_brushed", -0.4, -0.258, z, 0.4, -0.25, z + 0.015, bevel=0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.cyl("rubber", sx * 0.38, sy * 0.2, 0, 0.05, 0.1, n=8)

    linear_light(b, 0.6, W - 0.6, 2.6)
    linear_light(b, 0.6, W - 0.6, 5.4)

    # people: at the bench, at the electrical panel, by the tool chest
    b.anchor("stand", 1.9, BACK - 1.05, 0, facing=180, tag="bench")
    b.anchor("staff", WALL + 0.75, 4.2, 0, facing=-90, tag="panel")
    b.anchor("stand", 4.5, 5.6, 0, facing=0, tag="chest")


def security(b):
    """Security team's CCTV office (3 tiles)."""
    W = 6.0
    shell(b, W, floor="carpet_slate", wall="paint_grey", skirting="plastic_dark")
    b.box("paint_secnavy", WALL, BACK - 0.02, 0.09, W - WALL, BACK - 0.005, CEIL, bevel=0)

    # CCTV monitor wall: a 4 x 2 grid of camera feeds and one big screen
    def screen(x0, z0, w, h, feed):
        b.box("screen_bezel", x0, BACK - 0.07, z0, x0 + w, BACK - 0.02, z0 + h, bevel=0.006)
        b.box(feed, x0 + 0.025, BACK - 0.075, z0 + 0.025, x0 + w - 0.025, BACK - 0.07, z0 + h - 0.025, bevel=0)
    for col in range(4):
        for row in range(2):
            screen(0.35 + col * 0.66, 1.35 + row * 0.44, 0.62, 0.4, "EMIT_cctv" if (col + row) % 3 else "EMIT_screen")
    screen(3.05, 1.35, 1.25, 0.84, "EMIT_screen")
    b.box("metal_dark", 0.3, BACK - 0.06, 1.3, 4.35, BACK - 0.02, 1.33, bevel=0)

    # the desk in front of it, with keyboards, a phone and a radio charging rack
    dx0, dx1, dy0, dy1 = 0.3, 4.4, BACK - 0.95, BACK - 0.2
    b.box("wood_dark", dx0, dy0, 0.72, dx1, dy1, 0.76, bevel=0.008)
    b.box("metal_dark", dx0 + 0.04, dy0 + 0.1, 0, dx0 + 0.1, dy1 - 0.05, 0.72, bevel=0.006)
    b.box("metal_dark", dx1 - 0.1, dy0 + 0.1, 0, dx1 - 0.04, dy1 - 0.05, 0.72, bevel=0.006)
    b.box("metal_dark", dx0 + 0.1, dy1 - 0.08, 0.1, dx1 - 0.1, dy1 - 0.05, 0.72, bevel=0)
    for x in (1.2, 2.9):
        with b.at(x, dy0 + 0.28, 0.76):
            keyboard(b)
    b.box("screen_bezel", 3.6, dy0 + 0.2, 0.76, 3.82, dy0 + 0.4, 0.82, bevel=0.01)                   # desk phone
    b.box("screen_bezel", 0.5, dy0 + 0.3, 0.76, 0.95, dy0 + 0.55, 0.8, bevel=0.008)                    # radio rack
    for k in range(4):
        x = 0.55 + k * 0.1
        b.box("plastic_dark", x, dy0 + 0.38, 0.8, x + 0.06, dy0 + 0.46, 0.98, bevel=0.008)
        b.box("EMIT_indicator", x + 0.02, dy0 + 0.375, 0.81, x + 0.04, dy0 + 0.38, 0.83, bevel=0)
    with b.at(2.05, dy0 - 0.38, 0, rz=180):
        office_chair(b)
        b.anchor("seat", *HIP_OFFICE_CHAIR, tag="cctv")
    with b.at(3.4, dy0 - 0.4, 0, rz=200):
        office_chair(b)

    # lockers on the right wall (fronts face -X)
    with b.at(W - WALL - 0.24, 4.1, 0, rz=-90):
        cabinet(b, 1.8, 0.45, 1.95, body="metal_dark", doors=3, handle="metal_brushed")
    # key cabinet and a floor-plan board on the left wall
    b.box("metal_brushed", WALL, 5.2, 1.2, WALL + 0.08, 5.8, 1.85, bevel=0.008)
    b.box("paint_white", WALL, 2.0, 1.1, WALL + 0.02, 4.0, 2.2, bevel=0)
    for k in range(5):
        b.box("screen_bezel", WALL + 0.02, 2.15 + k * 0.36, 1.25, WALL + 0.025, 2.4 + k * 0.36, 2.05, bevel=0)
    b.box("prod_red", WALL + 0.02, 3.1, 1.6, WALL + 0.03, 3.25, 1.7, bevel=0)

    # fire extinguishers and a first-aid box by the front right
    for i in range(2):
        x = W - WALL - 0.16
        y = 1.15 + i * 0.32
        b.cyl("prod_red", x, y, 0.35, 0.085, 0.55, n=12, bevel=0.02)
        b.cyl("metal_dark", x, y, 0.9, 0.03, 0.08, n=6)
        b.rod("screen_bezel", (x, y, 0.95), (x - 0.06, y - 0.08, 0.55), 0.012, n=4)
    b.box("metal_dark", W - WALL - 0.04, 0.95, 0.33, W - WALL, 1.75, 0.36, bevel=0)
    b.box("prod_white", W - WALL - 0.12, 2.0, 1.4, W - WALL, 2.45, 1.75, bevel=0.01)
    b.box("prod_red", W - WALL - 0.125, 2.18, 1.5, W - WALL - 0.12, 2.27, 1.65, bevel=0)
    b.box("prod_red", W - WALL - 0.125, 2.15, 1.54, W - WALL - 0.12, 2.3, 1.61, bevel=0)

    linear_light(b, 0.6, W - 0.6, 2.4)
    linear_light(b, 0.6, W - 0.6, 5.2)

    # people: one at the monitors, one by the lockers, one standing by the door
    b.anchor("staff", W - WALL - 0.8, 4.4, 0, facing=90, tag="lockers")
    b.anchor("stand", 4.6, 2.2, 0, facing=0, tag="door")


def security_hq(b):
    """Security HQ (8 tiles, 16 m): a control room for a team of 4. A wall of camera feeds over a
    long console with two operators, a briefing table, lockers, a radio and kit rack, and a
    floor-plan board. Two of the four are usually out on patrol (the game walks them round)."""
    W = 16.0
    shell(b, W, floor="carpet_slate", wall="paint_grey", skirting="plastic_dark")
    b.box("paint_secnavy", WALL, BACK - 0.02, 0.09, W - WALL, BACK - 0.005, CEIL, bevel=0)

    def screen(x0, z0, w, h, feed):
        b.box("screen_bezel", x0, BACK - 0.07, z0, x0 + w, BACK - 0.02, z0 + h, bevel=0.006)
        b.box(feed, x0 + 0.025, BACK - 0.075, z0 + 0.025, x0 + w - 0.025, BACK - 0.07, z0 + h - 0.025, bevel=0)
    # video wall: 6 x 3 camera feeds either side of two big screens
    for side, x0 in ((0, 0.6), (1, 10.3)):
        for col in range(4):
            for row in range(3):
                screen(x0 + col * 0.72, 1.2 + row * 0.5, 0.68, 0.46, "EMIT_cctv" if (col + row + side) % 4 else "EMIT_screen")
    screen(3.65, 1.2, 3.2, 1.46, "EMIT_screen")
    screen(7.0, 1.2, 3.2, 1.46, "EMIT_cctv")
    b.box("metal_dark", 0.55, BACK - 0.06, 1.15, 13.25, BACK - 0.02, 1.18, bevel=0)
    # the console: a long desk with screens, keyboards and a radio base
    dx0, dx1, dy0, dy1 = 3.0, 10.8, BACK - 2.0, BACK - 1.25
    b.box("wood_dark", dx0, dy0, 0.72, dx1, dy1, 0.76, bevel=0.008)
    # legs at the ends and between bays, a modesty panel at the back: open knee space for the operators
    for x in (dx0 + 0.04, 6.85, dx1 - 0.1):
        b.box("metal_dark", x, dy0 + 0.1, 0, x + 0.06, dy1 - 0.05, 0.72, bevel=0.006)
    b.box("metal_dark", dx0 + 0.1, dy1 - 0.08, 0.1, dx1 - 0.1, dy1 - 0.05, 0.72, bevel=0)
    for k in range(4):
        x = 3.6 + k * 1.9
        b.box("screen_bezel", x, dy1 - 0.2, 0.76, x + 0.95, dy1 - 0.16, 1.32, bevel=0.006)
        b.box("EMIT_cctv" if k % 2 else "EMIT_screen", x + 0.03, dy1 - 0.205, 0.79, x + 0.92, dy1 - 0.2, 1.29, bevel=0)
        with b.at(x + 0.48, dy0 + 0.3, 0.76):
            keyboard(b)
    b.box("screen_bezel", 9.9, dy0 + 0.15, 0.76, 10.5, dy0 + 0.45, 0.84, bevel=0.01)                 # radio base
    b.cyl("metal_black", 10.4, dy0 + 0.3, 0.84, 0.01, 0.35, n=5)
    for x in (5.0, 8.6):
        with b.at(x, dy0 - 0.42, 0, rz=180):
            office_chair(b)
            b.anchor("seat", *HIP_OFFICE_CHAIR, tag="console")
    # briefing table with four chairs, front left
    b.box("wood_dark", 1.0, 1.4, 0.72, 3.4, 2.6, 0.76, bevel=0.01)
    for (x, y) in ((1.4, 1.5), (3.0, 1.5), (1.4, 2.5), (3.0, 2.5)):
        b.box("metal_dark", x - 0.03, y - 0.03, 0.0, x + 0.03, y + 0.03, 0.72, bevel=0)
    for (x, y, rz) in ((1.6, 1.0, 0), (2.8, 1.0, 0), (1.6, 3.0, 180), (2.8, 3.0, 180)):
        with b.at(x, y, 0, rz=rz):
            office_chair(b)
    b.box("paint_white", 1.3, 1.7, 0.76, 1.8, 2.0, 0.765, bevel=0)                                   # a site plan on the table
    # lockers along the right wall, and a kit rack: radios, torches, hi-vis vests
    with b.at(W - WALL - 0.24, 4.4, 0, rz=-90):
        cabinet(b, 3.0, 0.45, 1.95, body="metal_dark", doors=6, handle="metal_brushed")
    b.box("pegboard", W - WALL - 0.03, 1.4, 1.0, W - WALL, 2.8, 1.9, bevel=0)
    for k in range(5):
        y = 1.55 + k * 0.26
        b.box("hivis", W - WALL - 0.12, y, 1.15, W - WALL - 0.03, y + 0.2, 1.75, bevel=0.02)
    for k in range(4):
        x = 12.0 + k * 0.12
        b.box("plastic_dark", x, BACK - 0.35, 0.8, x + 0.07, BACK - 0.27, 1.0, bevel=0.008)
        b.box("EMIT_indicator", x + 0.02, BACK - 0.355, 0.82, x + 0.05, BACK - 0.35, 0.84, bevel=0)
    b.box("wood_dark", 11.8, BACK - 0.45, 0.72, 12.6, BACK - 0.05, 0.76, bevel=0.008)
    b.box("metal_dark", 11.85, BACK - 0.4, 0.0, 12.55, BACK - 0.1, 0.72, bevel=0.006)
    # floor-plan board on the left wall with pins, and a key cabinet
    b.box("paint_white", WALL, 3.6, 1.0, WALL + 0.02, 6.4, 2.3, bevel=0)
    for k in range(7):
        b.box("screen_bezel", WALL + 0.02, 3.75 + k * 0.38, 1.15, WALL + 0.025, 4.05 + k * 0.38, 2.15, bevel=0)
    for (y, z) in ((4.2, 1.5), (5.1, 1.9), (5.8, 1.3)):
        b.box("prod_red", WALL + 0.025, y, z, WALL + 0.035, y + 0.06, z + 0.06, bevel=0)
    b.box("metal_brushed", WALL, 6.7, 1.2, WALL + 0.08, 7.3, 1.85, bevel=0.008)
    # extinguishers and a first-aid box by the front right
    for i in range(2):
        x, y = W - WALL - 0.16, 1.0 + i * 0.32
        b.cyl("prod_red", x, y, 0.35, 0.085, 0.55, n=12, bevel=0.02)
        b.cyl("metal_dark", x, y, 0.9, 0.03, 0.08, n=6)
    b.box("prod_white", W - WALL - 0.12, 3.2, 1.4, W - WALL, 3.65, 1.75, bevel=0.01)
    b.box("prod_red", W - WALL - 0.125, 3.38, 1.5, W - WALL - 0.12, 3.47, 1.65, bevel=0)
    for y in (2.2, 5.3):
        linear_light(b, 0.8, W / 2 - 0.4, y)
        linear_light(b, W / 2 + 0.4, W - 0.8, y)
    # the other two (when they're in): at the kit rack, and at the briefing table
    b.anchor("staff", 12.2, BACK - 1.0, 0, facing=0, tag="radios")
    b.anchor("stand", 4.0, 2.0, 0, facing=0, tag="briefing")
