"""Function rooms (Milestone 2): the Conference Room and the Ballroom.

Same frame as rooms.py: x in [0, W], y in [0, 8] going back from the open
front, z up; side walls 0.1 m thick inside the footprint, back wall from
y = 7.85. They share the hotel's warm, classy look: cream walls, brass and
gold, deep carpet.

    conference_room  (8 tiles)  boardroom table for 21 facing a projection screen
                                on the left wall, a presenter by the screen, a
                                coffee station, floor-to-ceiling city window
    ballroom         (20 tiles) stage with a band (or a speaker at the lectern),
                                a glowing dance floor, eight round tables of
                                eight, a bar, chandeliers and draped walls

People anchors follow rooms.py. Round-table chairs face the table centre
(those on the far side face the camera); dancers and drinkers stand. Staff
anchors are tagged by job so the game can show the band at a wedding and the
speaker at a conference.
"""

import math

from . import materials
from .props import HIP_SIDE_CHAIR, plant, side_chair
from .rooms import BACK, CEIL, WALL, linear_light, shell
from .rooms_homes import GLASS_Y, _glass_back_shell, downlights

R = materials.register

# --- palette ----------------------------------------------------------------------
R("fn_carpet", "#5B2B30", 0.95)        # deep burgundy
R("fn_carpet_trim", "#8C6A3C", 0.9)    # gold border
R("fn_wall", "#E6DCCB", 0.85)          # cream
R("fn_panel", "#D2C3A8", 0.7)          # raised wall panels
R("fn_cloth", "#F4F1EA", 0.92)         # white tablecloths
R("fn_chair", "#C9A45C", 0.35, metal=0.6)   # gold banquet chairs
R("fn_cushion", "#EFE9DD", 0.9)
R("fn_drape", "#3E2A4F", 0.85)         # plum velvet
R("fn_parquet", "#9A6B43", 0.35)
R("fn_stage", "#1E1B22", 0.6)
R("fn_flower", "#E8A0B4", 0.8)
R("fn_board", "#2B3A55", 0.75)         # conference wall panels
R("EMIT_fn_dance", "#F6E2C0", 0.4, emit="#FFC870", strength=2.5)
R("EMIT_fn_glow", "#F7E7C6", 0.4, emit="#FFD48A", strength=3.5)


# =====================================================================
# shared pieces
# =====================================================================
def _banquet_chair(b, seat="fn_cushion", frame="fn_chair"):
    """Light banquet chair (low poly: there are 64 in the Ballroom); seat at 0.46 m, facing -Y."""
    for sx in (-0.19, 0.17):
        for sy in (-0.19, 0.17):
            b.box(frame, sx, sy, 0.0, sx + 0.02, sy + 0.02, 0.43, bevel=0)
    b.box(seat, -0.22, -0.22, 0.43, 0.22, 0.22, 0.49, bevel=0)
    b.box(frame, -0.21, 0.19, 0.49, -0.18, 0.22, 0.95, bevel=0)
    b.box(frame, 0.18, 0.19, 0.49, 0.21, 0.22, 0.95, bevel=0)
    b.box(frame, -0.2, 0.19, 0.86, 0.2, 0.22, 0.93, bevel=0)
    b.box(frame, -0.2, 0.19, 0.66, 0.2, 0.22, 0.7, bevel=0)


def _chandelier(b, x, y, r=0.55, drop=0.75, arms=8):
    """Brass ring of glowing candles with a crystal drop."""
    z = CEIL - drop
    b.rod("brass", (x, y, z + 0.1), (x, y, CEIL), 0.01, n=4, caps=False)
    b.cyl("brass", x, y, z, r, 0.05, n=16)
    b.cyl("brass", x, y, z - 0.25, 0.06, 0.3, n=8, r2=0.02)
    for k in range(arms):
        a = k * 2 * math.pi / arms
        b.cyl("EMIT_fn_glow", x + r * math.cos(a), y + r * math.sin(a), z + 0.05, 0.035, 0.12, n=6)
    b.sphere("EMIT_fn_glow", x, y, z - 0.3, 0.09, u=8, v=4)


# =====================================================================
# Conference Room (8 tiles)
# =====================================================================
def conference_room(b):
    W = 16.0
    _glass_back_shell(b, W, floor="carpet", wall="fn_wall", ceiling="paint_white")
    # soft grey carpet with a navy border under the table
    b.box("fn_board", 2.4, 2.2, 0.01, 14.8, 6.3, 0.018, bevel=0)
    b.box("carpet", 2.55, 2.35, 0.018, 14.65, 6.15, 0.022, bevel=0)

    # projection screen on the left wall, with a slide (a title bar and a chart)
    b.box("screen_bezel", WALL, 1.6, 0.85, WALL + 0.04, 6.4, 3.2, bevel=0)
    b.box("EMIT_screen", WALL + 0.04, 1.75, 1.0, WALL + 0.05, 6.25, 3.05, bevel=0)
    b.box("EMIT_sign_blue", WALL + 0.05, 2.0, 2.6, WALL + 0.056, 6.0, 2.85, bevel=0)
    for k, hgt in enumerate((0.45, 0.75, 0.6, 1.05, 1.3)):
        y = 2.3 + k * 0.75
        b.box("EMIT_sign_amber", WALL + 0.05, y, 1.2, WALL + 0.056, y + 0.45, 1.2 + hgt, bevel=0)
    # projector on the ceiling, and a small lectern for the presenter
    b.box("plastic_white", 5.6, 3.9, CEIL - 0.22, 6.1, 4.5, CEIL - 0.08, bevel=0.01)
    b.rod("metal_black", (5.85, 4.2, CEIL - 0.08), (5.85, 4.2, CEIL), 0.015, n=6, caps=False)
    b.box("walnut", 1.35, 5.3, 0.0, 1.85, 5.75, 1.05, bevel=0.01)
    b.box("walnut", 1.3, 5.25, 1.05, 1.9, 5.8, 1.1, bevel=0.006)
    b.anchor("staff", 1.3, 4.2, 0, facing=90, tag="presenter")

    # the boardroom table (walnut, two panel legs between the chairs)
    tx0, tx1, ty0, ty1 = 3.0, 14.0, 3.4, 5.0
    b.box("walnut", tx0, ty0, 0.705, tx1, ty1, 0.74, bevel=0.01)
    b.box("wood_dark", tx0 + 0.05, ty0 + 0.05, 0.68, tx1 - 0.05, ty1 - 0.05, 0.705, bevel=0)
    for x in (4.1, 12.9):
        b.box("wood_dark", x - 0.04, 3.75, 0.0, x + 0.04, 4.65, 0.68, bevel=0.004)
    # glasses, notepads and a water jug on the table
    for k in range(10):
        x = 3.55 + k * 1.1
        for y, d in ((ty0 + 0.25, 1), (ty1 - 0.25, -1)):
            b.box("paint_white", x - 0.1, y - 0.07 * d - 0.07, 0.74, x + 0.1, y - 0.07 * d + 0.07, 0.75, bevel=0)
            b.cyl("GLASS_case", x + 0.2, y, 0.74, 0.03, 0.1, n=6)
    for x in (6.3, 10.7):
        b.cyl("GLASS_case", x, 4.2, 0.74, 0.06, 0.24, n=8)
    # chairs: ten along each side, one at the head facing the screen
    for k in range(10):
        x = 3.55 + k * 1.1
        with b.at(x, ty1 + 0.27, 0):
            side_chair(b, seat="fabric_charcoal")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
        with b.at(x, ty0 - 0.27, 0, rz=180):
            side_chair(b, seat="fabric_charcoal")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    with b.at(tx1 + 0.27, 4.2, 0, rz=-90):
        side_chair(b, seat="fabric_charcoal")
        b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")

    # coffee station against the window on the right
    b.box("walnut", 12.4, GLASS_Y - 0.55, 0.0, 15.6, GLASS_Y - 0.05, 0.9, bevel=0.01)
    b.box("marble", 12.35, GLASS_Y - 0.58, 0.9, 15.65, GLASS_Y - 0.03, 0.94, bevel=0.006)
    for x in (12.9, 13.5):
        b.cyl("metal_brushed", x, GLASS_Y - 0.3, 0.94, 0.12, 0.42, n=10)
        b.cyl("metal_black", x, GLASS_Y - 0.3, 1.36, 0.06, 0.06, n=8)
    for k in range(6):
        b.cyl("ceramic", 14.1 + k * 0.22, GLASS_Y - 0.3, 0.94, 0.045, 0.08, n=6)
    b.box("food", 15.0, GLASS_Y - 0.45, 0.94, 15.5, GLASS_Y - 0.15, 0.98, bevel=0.01)
    for x in (13.0, 14.0, 15.0):
        b.anchor("stand", x, GLASS_Y - 1.0, 0, facing=180, tag="coffee")

    # plants in the front corners, lights along the table
    with b.at(0.6, 0.7, 0):
        plant(b, h=1.4, pot_r=0.22, style="ficus", pot="pot_dark")
    with b.at(15.4, 0.7, 0):
        plant(b, h=1.3, pot_r=0.2, style="blades", pot="pot_dark")
    linear_light(b, 3.4, 13.6, 4.2)
    downlights(b, (1.5, 15.0), (2.2, 6.0))


# =====================================================================
# Ballroom (20 tiles)
# =====================================================================
def _round_table(b, x, y, r=0.8, seats=8, phase=0.0):
    """Banquet table: a pedestal under a white cloth (short drop, so knees fit under), a
    centrepiece, and chairs facing the centre."""
    b.cyl("metal_black", x, y, 0.0, 0.32, 0.03, n=12)
    b.cyl("metal_black", x, y, 0.03, 0.06, 0.64, n=8)
    b.cyl("fn_cloth", x, y, 0.665, r + 0.03, 0.075, n=16)
    b.cyl("GLASS_case", x, y, 0.74, 0.07, 0.22, n=8)
    b.ico("fn_flower", x, y, 1.02, 0.14, subdiv=1, scale=(1, 1, 0.8))
    for k in range(seats):
        phi = phase + k * 360.0 / seats
        a = math.radians(phi)
        cx, cy = x + (r + 0.27) * math.cos(a), y + (r + 0.27) * math.sin(a)
        with b.at(cx, cy, 0, rz=phi - 90):
            _banquet_chair(b)
            b.anchor("seat", 0.0, 0.04, 0.49, tag="table")
        # a place setting in front of each chair
        px, py = x + (r - 0.2) * math.cos(a), y + (r - 0.2) * math.sin(a)
        b.cyl("paint_white", px, py, 0.74, 0.12, 0.008, n=8)


def ballroom(b):
    W = 40.0
    shell(b, W, floor="fn_carpet", wall="fn_wall", back="fn_wall", ceiling="paint_white", skirting="wood_dark")
    # raised panels and plum drapes along the back wall, with gold trim
    for k in range(9):
        x0 = 7.0 + k * 3.3
        b.box("fn_panel", x0, BACK - 0.04, 0.5, x0 + 2.6, BACK, 2.9, bevel=0)
        b.box("fn_carpet_trim", x0, BACK - 0.05, 2.9, x0 + 2.6, BACK - 0.04, 2.94, bevel=0)
    for k in range(10):
        x = 6.7 + k * 3.3
        b.box("fn_drape", x - 0.3, BACK - 0.16, 0.0, x + 0.3, BACK - 0.04, CEIL - 0.05, bevel=0.03)
    b.box("fn_carpet_trim", WALL, BACK - 0.06, CEIL - 0.3, W - WALL, BACK - 0.02, CEIL - 0.24, bevel=0)

    # --- the stage: a raised platform, a velvet backdrop, the band's kit and a lectern ---
    sz = 0.45
    b.box("fn_stage", WALL, 0.6, 0.0, 6.0, BACK, sz, bevel=0.01)
    b.box("EMIT_fn_glow", 6.0, 0.62, 0.05, 6.01, BACK - 0.02, 0.08, bevel=0)
    b.box("fn_drape", WALL, BACK - 0.3, sz, 6.0, BACK - 0.1, CEIL - 0.05, bevel=0.02)
    b.box("fn_drape", WALL, 0.6, sz, WALL + 0.25, BACK - 0.3, CEIL - 0.05, bevel=0.02)
    for x in (6.0,):   # steps down to the dance floor
        b.box("fn_stage", x, 3.0, 0.0, x + 0.3, 4.6, 0.3, bevel=0.006)
        b.box("fn_stage", x + 0.3, 3.0, 0.0, x + 0.55, 4.6, 0.15, bevel=0.006)
    # drum kit (drummer stands behind it at the back)
    dx, dy = 2.2, 6.1
    b.cyl("prod_red", dx + 0.75, dy, sz, 0.26, 0.42, n=12)
    b.cyl("metal_brushed", dx + 0.75, dy - 0.45, sz, 0.17, 0.5, n=10)
    b.cyl("metal_brushed", dx + 0.95, dy + 0.4, sz, 0.15, 0.55, n=10)
    b.rod("chrome", (dx + 1.05, dy - 0.2, sz), (dx + 1.05, dy - 0.2, sz + 1.0), 0.01, n=4)
    b.cyl("brass", dx + 1.05, dy - 0.2, sz + 1.0, 0.22, 0.01, n=12)
    b.anchor("staff", dx, dy, sz, facing=80, tag="band")
    # guitarist with an amp, and the singer at a mic stand
    b.box("plastic_dark", 1.0, 3.6, sz, 1.6, 4.0, sz + 0.55, bevel=0.02)
    b.anchor("staff", 2.6, 3.8, sz, facing=70, tag="band")
    b.rod("chrome", (4.75, 2.2, sz), (4.75, 2.2, sz + 1.45), 0.01, n=4)
    b.sphere("metal_black", 4.75, 2.2, sz + 1.5, 0.04, u=6, v=4)
    b.anchor("staff", 4.2, 2.2, sz, facing=90, tag="band")
    # the lectern for speeches and conference talks
    b.box("walnut", 4.85, 4.5, sz, 5.3, 5.0, sz + 1.05, bevel=0.01)
    b.box("brass", 4.84, 4.6, sz + 0.6, 4.85, 4.9, sz + 0.8, bevel=0)
    b.anchor("staff", 4.35, 4.75, sz, facing=90, tag="speaker")
    # stage lights on a truss
    b.box("metal_black", WALL + 0.3, 1.0, CEIL - 0.35, 5.8, 1.1, CEIL - 0.3, bevel=0)
    for x in (1.2, 2.6, 4.0, 5.3):
        b.cyl("metal_black", x, 1.05, CEIL - 0.6, 0.1, 0.25, n=8)
        b.cyl("EMIT_fn_glow", x, 1.05, CEIL - 0.62, 0.08, 0.02, n=8)

    # --- dance floor: parquet with glowing squares ---
    fx0, fx1, fy0, fy1 = 6.8, 15.2, 0.8, 7.2
    b.box("fn_parquet", fx0, fy0, 0.0, fx1, fy1, 0.025, bevel=0)
    nx, ny = 12, 9
    sx, sy = (fx1 - fx0) / nx, (fy1 - fy0) / ny
    for i in range(nx):
        for j in range(ny):
            if (i + j) % 2 == 0:
                b.box("EMIT_fn_dance", fx0 + i * sx + 0.03, fy0 + j * sy + 0.03, 0.025, fx0 + (i + 1) * sx - 0.03, fy0 + (j + 1) * sy - 0.03, 0.028, bevel=0)
    for k, x in enumerate((8.0, 10.0, 12.0, 14.0)):
        for m, y in enumerate((2.0, 4.0, 6.0)):
            b.anchor("stand", x, y, 0, facing=90 if (k + m) % 2 == 0 else -90, tag="dance")

    # --- round tables: two rows of four ---
    for x in (17.6, 21.6, 25.6, 29.6):
        for y in (2.25, 5.55):
            _round_table(b, x, y, phase=22.5)
    # waiters at either end of the tables
    b.anchor("staff", 15.9, 4.0, 0, facing=90, tag="waiter")
    b.anchor("staff", 31.7, 4.0, 0, facing=-90, tag="waiter")
    # a cake on a stand by the waiters' station
    b.box("fn_cloth", 31.4, 6.3, 0.0, 32.4, 7.1, 0.75, bevel=0.01)
    b.cyl("fn_cloth", 31.9, 6.7, 0.75, 0.25, 0.18, n=12)
    b.cyl("fn_cloth", 31.9, 6.7, 0.93, 0.18, 0.16, n=12)
    b.cyl("fn_cloth", 31.9, 6.7, 1.09, 0.12, 0.14, n=12)
    b.ico("fn_flower", 31.9, 6.7, 1.25, 0.06, subdiv=1)

    # --- the bar on the right ---
    bx0, bx1, by0, by1 = 33.6, 39.6, 4.3, 4.9
    b.box("wood_dark", bx0, by0, 0.0, bx1, by1, 1.05, bevel=0.012)
    b.box("marble", bx0 - 0.05, by0 - 0.06, 1.05, bx1 + 0.05, by1 + 0.02, 1.1, bevel=0.006)
    b.box("EMIT_fn_glow", bx0, by0 - 0.006, 0.08, bx1, by0, 0.11, bevel=0)
    b.box("walnut", bx0, BACK - 0.45, 0.0, bx1, BACK - 0.05, 0.95, bevel=0.01)
    for z in (1.35, 1.8):
        b.box("GLASS_case", bx0 + 0.2, BACK - 0.35, z, bx1 - 0.2, BACK - 0.08, z + 0.02, bevel=0)
        for k in range(16):
            x = bx0 + 0.4 + k * 0.33
            b.cyl(("bottle_green", "bottle_amber", "bottle_clear")[k % 3], x, BACK - 0.22, z + 0.02, 0.04, 0.3, n=6)
    b.box("EMIT_fn_glow", bx0 + 0.2, BACK - 0.06, 1.25, bx1 - 0.2, BACK - 0.05, 2.3, bevel=0)
    for x in (35.2, 37.9):
        b.anchor("staff", x, 5.55, 0, facing=0, tag="bar")
    for x in (34.3, 35.7, 37.1, 38.5):
        b.anchor("stand", x, 3.55, 0, facing=180, tag="drinks")
    for x in (34.6, 36.6, 38.6):
        b.rod("brass", (x, 4.6, CEIL - 0.9), (x, 4.6, CEIL), 0.006, n=4, caps=False)
        b.cyl("EMIT_fn_glow", x, 4.6, CEIL - 1.0, 0.1, 0.14, n=10, r2=0.06)

    # plants by the entrance corners, chandeliers and wall lights
    with b.at(39.3, 1.0, 0):
        plant(b, h=1.6, pot_r=0.24, style="ficus", pot="pot_dark")
    with b.at(32.6, 1.0, 0):
        plant(b, h=1.3, pot_r=0.2, style="blades", pot="pot_dark")
    for x in (11.0, 19.6, 23.6, 27.6):
        _chandelier(b, x, 3.9)
    for k in range(9):
        x = 8.3 + k * 3.3
        b.box("brass", x - 0.05, BACK - 0.08, 2.1, x + 0.05, BACK - 0.04, 2.3, bevel=0)
        b.cyl("EMIT_fn_glow", x, BACK - 0.16, 2.25, 0.06, 0.12, n=8, r2=0.04)
