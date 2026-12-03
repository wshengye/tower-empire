"""Milestone 3 plant rooms: power, water and data for a band of floors.

substation: two transformers behind a safety fence, a row of switchgear cabinets,
    cable trays overhead, warning signs.
water_pumps: two tall storage tanks with ladders and level gauges, a skid of three
    booster pumps, blue water mains and red sprinkler pipes, a control panel.
comms_room: a raised floor, a row of server racks full of blinking lights, fibre
    trays overhead, a cooling unit and a fire-suppression cylinder.

Same conventions as rooms.py: Blender axes, x in [0, W], y in [0, 8] going back
from the open front, z up, no front wall. Nobody works here full time; a stand
anchor marks where a technician checks things.
"""

from . import materials
from .rooms import BACK, CEIL, WALL, linear_light, shell

R = materials.register
R("plant_green", "#56664F", 0.6, metal=0.2)
R("tank_blue", "#3F6FA3", 0.45, metal=0.3)
R("pipe_blue", "#2F6CB3", 0.4, metal=0.2)
R("pipe_red", "#B3302A", 0.45, metal=0.2)
R("switch_grey", "#BFC4C9", 0.45, metal=0.4)
R("EMIT_led_green", "#4CFF8A", 0.4, emit="#4CFF8A", strength=4.0)
R("EMIT_led_blue", "#5AA8FF", 0.4, emit="#5AA8FF", strength=4.0)


def _hazard_line(b, x0, x1, y):
    """Yellow and black floor marking in front of the plant."""
    n = max(2, int((x1 - x0) / 0.3))
    seg = (x1 - x0) / n
    for k in range(n):
        b.box("tactile_yellow" if k % 2 == 0 else "metal_black", x0 + k * seg, y, 0.0, x0 + (k + 1) * seg, y + 0.1, 0.006, bevel=0)


def _sign(b, x, y, z, face_y=True):
    """A small yellow warning plate with a black triangle."""
    b.box("prod_yellow", x - 0.14, y - 0.012, z - 0.1, x + 0.14, y, z + 0.1, bevel=0.004)
    b.poly("metal_black", [(x - 0.07, y - 0.014, z - 0.06), (x + 0.07, y - 0.014, z - 0.06), (x, y - 0.014, z + 0.07)])


def _cable_tray(b, x0, x1, y, z, colours=("metal_black", "prod_red", "metal_black")):
    b.box("metal_frame", x0, y - 0.18, z, x1, y + 0.18, z + 0.02, bevel=0)
    for side in (-1, 1):
        b.box("metal_frame", x0, y + side * 0.18 - 0.01, z, x1, y + side * 0.18 + 0.01, z + 0.09, bevel=0)
    for i, c in enumerate(colours):
        yy = y - 0.1 + i * 0.1
        b.rod(c, (x0 + 0.02, yy, z + 0.05), (x1 - 0.02, yy, z + 0.05), 0.025, n=6)


# =====================================================================
# Substation (6 tiles, 12 m)
# =====================================================================
def _transformer(b, cx, cy):
    hw, hd, h = 0.8, 0.6, 1.9
    b.box("concrete", cx - hw - 0.15, cy - hd - 0.15, 0, cx + hw + 0.15, cy + hd + 0.15, 0.12, bevel=0.01)   # plinth
    b.box("plant_green", cx - hw, cy - hd, 0.12, cx + hw, cy + hd, h, bevel=0.02)
    b.box("plant_green", cx - hw - 0.03, cy - hd - 0.03, h, cx + hw + 0.03, cy + hd + 0.03, h + 0.08, bevel=0.01)
    # cooling fins on both sides
    for side in (-1, 1):
        for k in range(7):
            y = cy - hd + 0.12 + k * 0.16
            x = cx + side * hw
            b.box("plant_green", min(x, x + side * 0.28), y - 0.015, 0.3, max(x, x + side * 0.28), y + 0.015, h - 0.15, bevel=0)
    # three high-voltage bushings on top, with ceramic insulator discs
    for k in range(3):
        x = cx - 0.45 + k * 0.45
        b.cyl("metal_dark", x, cy, h + 0.08, 0.06, 0.1, n=10)
        for d in range(4):
            b.cyl("ceramic", x, cy, h + 0.18 + d * 0.09, 0.1, 0.05, n=12)
        b.cyl("copper", x, cy, h + 0.54, 0.025, 0.12, n=8)
    # rating plate and a warning sign on the front
    b.box("metal_brushed", cx - 0.25, cy - hd - 0.012, 1.1, cx + 0.25, cy - hd, 1.35, bevel=0.003)
    _sign(b, cx, cy - hd - 0.002, 1.6)


def substation(b):
    W = 12.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", skirting="plastic_dark")
    # two transformers on the left, behind a mesh fence with a gate
    for cx in (1.7, 4.4):
        _transformer(b, cx, 5.6)
    fy = 4.2
    for x in (0.4, 1.7, 3.05, 4.4, 5.75):
        b.box("metal_dark", x - 0.03, fy - 0.03, 0, x + 0.03, fy + 0.03, 2.2, bevel=0.005, axes="z")
    for z in (0.1, 1.1, 2.15):
        b.box("metal_dark", 0.4, fy - 0.015, z, 5.75, fy + 0.015, z + 0.04, bevel=0)
    for k in range(18):
        x = 0.5 + k * 0.29
        b.box("metal_frame", x - 0.006, fy - 0.006, 0.14, x + 0.006, fy + 0.006, 2.15, bevel=0)
    _sign(b, 3.05, fy - 0.03, 1.5)
    _hazard_line(b, 0.4, 5.75, fy - 0.45)

    # switchgear: a row of cabinets along the back wall on the right
    x = 6.4
    for k in range(6):
        x0, x1 = x + k * 0.86, x + k * 0.86 + 0.82
        b.box("switch_grey", x0, BACK - 0.65, 0, x1, BACK - 0.02, 2.25, bevel=0.01)
        b.box("metal_dark", x0, BACK - 0.66, 0, x1, BACK - 0.62, 0.1, bevel=0)
        b.box("metal_brushed", x0 + 0.08, BACK - 0.665, 1.25, x1 - 0.08, BACK - 0.655, 2.1, bevel=0.003)
        for d in range(2):
            b.cyl("plastic_white", x0 + 0.25 + d * 0.32, BACK - 0.67, 1.85, 0.07, 0.02, n=12, axis="y")
            b.cyl("metal_black", x0 + 0.25 + d * 0.32, BACK - 0.675, 1.85, 0.012, 0.012, n=6, axis="y")
        for d in range(3):
            b.box(("EMIT_led_green", "EMIT_indicator", "EMIT_led_green")[d], x0 + 0.2 + d * 0.2, BACK - 0.68, 1.5, x0 + 0.24 + d * 0.2, BACK - 0.66, 1.54, bevel=0)
        b.box("metal_black", x1 - 0.14, BACK - 0.7, 0.9, x1 - 0.1, BACK - 0.66, 1.2, bevel=0.005)          # handle
    _hazard_line(b, 6.4, 6.4 + 6 * 0.86 - 0.04, BACK - 1.45)
    # a rubber safety mat in front of the switchgear
    b.box("rubber", 6.5, BACK - 1.3, 0, 11.3, BACK - 0.75, 0.012, bevel=0)

    # cables up from the transformers into a tray running along under the ceiling
    for cx in (1.7, 4.4):
        b.rod("metal_black", (cx, 5.6, 2.55), (cx, 5.6, CEIL - 0.4), 0.05, n=8)
    _cable_tray(b, WALL + 0.1, W - WALL - 0.1, 5.6, CEIL - 0.45)
    for k in range(3):
        b.rod("metal_black", (6.8 + k * 1.7, 5.6, CEIL - 0.45), (6.8 + k * 1.7, BACK - 0.3, 2.25), 0.035, n=6)

    # fire extinguisher (CO2) and an earthing rod bar by the door side
    b.cyl("pipe_red", 11.2, 2.0, 0, 0.1, 0.65, n=12)
    b.cyl("metal_black", 11.2, 2.0, 0.65, 0.04, 0.1, n=8)
    b.box("copper", WALL, 3.0, 0.3, WALL + 0.03, 4.4, 0.36, bevel=0)

    # backup battery bank (two low racks of cells) and a cable drum near the front
    for r0 in (6.9, 8.9):
        b.box("metal_dark", r0, 1.8, 0, r0 + 1.7, 2.45, 0.08, bevel=0.005)
        for zz in (0.08, 0.62):
            b.box("metal_frame", r0, 1.8, zz + 0.45, r0 + 1.7, 2.45, zz + 0.48, bevel=0)
            for k in range(6):
                x0 = r0 + 0.06 + k * 0.27
                b.box("metal_black", x0, 1.88, zz, x0 + 0.22, 2.37, zz + 0.4, bevel=0.01)
                b.box("pipe_red", x0 + 0.03, 1.875, zz + 0.33, x0 + 0.07, 1.885, zz + 0.37, bevel=0)
        for x in (r0, r0 + 1.7):
            b.box("metal_frame", x - 0.02, 1.8, 0, x + 0.02, 2.45, 1.12, bevel=0)
    b.cyl("wood_dark", 2.2, 2.1, 0.55, 0.55, 0.12, n=16, axis="y")
    b.cyl("wood_dark", 2.2, 2.75, 0.55, 0.55, 0.12, n=16, axis="y")
    b.cyl("metal_black", 2.2, 2.42, 0.55, 0.42, 0.53, n=16, axis="y")
    for y in (2.2, 5.0):
        linear_light(b, 1.0, 5.5, y)
        linear_light(b, 6.5, 11.0, y)
    b.anchor("stand", 8.8, BACK - 1.0, 0, facing=180, tag="check")


# =====================================================================
# Water tanks & pumps (6 tiles, 12 m)
# =====================================================================
def _tank(b, cx, cy):
    r, h = 1.05, 2.85
    b.cyl("concrete", cx, cy, 0, r + 0.15, 0.12, n=24)
    b.cyl("tank_blue", cx, cy, 0.12, r, h - 0.3, n=24)
    b.cyl("tank_blue", cx, cy, h - 0.18, r, 0.25, n=24, r2=r * 0.55)
    for z in (0.5, 1.4, 2.3):
        b.cyl("metal_brushed", cx, cy, z, r + 0.02, 0.06, n=24)
    # ladder up the front-left of the tank
    lx = cx - 0.35
    ly = cy - r - 0.12
    for x in (lx - 0.2, lx + 0.2):
        b.rod("metal_brushed", (x, ly, 0.12), (x, ly, h + 0.1), 0.018, n=6)
    for k in range(9):
        z = 0.35 + k * 0.3
        b.rod("metal_brushed", (lx - 0.2, ly, z), (lx + 0.2, ly, z), 0.012, n=5)
    # level gauge: a glass tube with a glowing float
    gx = cx + 0.55
    gy = cy - r * 0.8 - 0.05
    b.cyl("GLASS_case", gx, gy, 0.3, 0.035, 2.3, n=8)
    b.cyl("EMIT_led_blue", gx, gy, 1.7, 0.03, 0.08, n=8)
    # outlet pipe at the bottom
    b.rod("pipe_blue", (cx + r * 0.7, cy - 0.2, 0.35), (cx + r + 0.9, cy - 0.2, 0.35), 0.09, n=12)


def _pump(b, cx, cy):
    b.box("metal_dark", cx - 0.55, cy - 0.35, 0, cx + 0.55, cy + 0.35, 0.12, bevel=0.01)                      # base plate
    b.cyl("plant_green", cx - 0.15, cy, 0.42, 0.24, 0.6, n=16, axis="x")                                       # motor
    for k in range(5):
        b.cyl("plant_green", cx - 0.1 + k * 0.1, cy, 0.42, 0.26, 0.02, n=16, axis="x")                        # fins
    b.cyl("pipe_blue", cx + 0.38, cy, 0.42, 0.22, 0.2, n=16, axis="x")                                        # volute
    b.rod("pipe_blue", (cx + 0.48, cy, 0.42), (cx + 0.48, cy, 1.6), 0.07, n=10)                              # riser
    b.cyl("pipe_red", cx + 0.48, cy - 0.12, 1.15, 0.12, 0.03, n=12, axis="y")                                # valve wheel
    b.cyl("plastic_white", cx + 0.48, cy - 0.09, 0.85, 0.06, 0.02, n=10, axis="y")                           # pressure gauge


def water_pumps(b):
    W = 12.0
    shell(b, W, floor="concrete_floor", wall="paint_white", skirting="plastic_dark")
    for cx in (1.5, 4.1):
        _tank(b, cx, 5.8)
    # three booster pumps on a skid, feeding a header that rises to the floors above
    for k in range(3):
        _pump(b, 6.6 + k * 1.35, 5.7)
    b.rod("pipe_blue", (6.0, 5.7, 1.6), (9.8, 5.7, 1.6), 0.1, n=12)
    b.rod("pipe_blue", (9.8, 5.7, 1.6), (9.8, 5.7, CEIL - 0.05), 0.12, n=12)
    b.rod("pipe_blue", (5.2, 5.6, 0.35), (6.0, 5.6, 0.35), 0.09, n=12)
    b.rod("pipe_blue", (6.0, 5.6, 0.35), (6.0, 5.7, 1.6), 0.09, n=12)
    # red sprinkler mains along the back wall, and blue water mains overhead
    b.rod("pipe_red", (WALL, BACK - 0.15, 2.9), (W - WALL, BACK - 0.15, 2.9), 0.08, n=12)
    b.rod("pipe_red", (10.9, BACK - 0.15, 2.9), (10.9, BACK - 0.15, 0.6), 0.08, n=12)
    b.cyl("pipe_red", 10.9, BACK - 0.3, 1.3, 0.16, 0.03, n=14, axis="y")
    b.rod("pipe_blue", (WALL, 4.4, CEIL - 0.25), (W - WALL, 4.4, CEIL - 0.25), 0.09, n=12)
    for x in (1.5, 4.1):
        b.rod("pipe_blue", (x, 5.8, 2.95), (x, 5.8, CEIL - 0.05), 0.07, n=10)
    # control panel with a pressure display on the right wall (front faces -X)
    with b.at(W - WALL - 0.12, 3.6, 0, rz=-90):
        b.box("switch_grey", -0.5, -0.12, 0.9, 0.5, 0.0, 1.9, bevel=0.01)
        b.box("EMIT_screen", -0.32, -0.125, 1.45, 0.12, -0.12, 1.75, bevel=0)
        for d in range(4):
            b.box(("EMIT_led_green", "EMIT_led_green", "EMIT_indicator", "EMIT_led_green")[d], 0.22, -0.13, 1.72 - d * 0.1, 0.3, -0.12, 1.77 - d * 0.1, bevel=0)
        b.box("pipe_red", 0.2, -0.14, 1.05, 0.34, -0.12, 1.19, bevel=0.01)
    # floor drain grate in front of the pumps
    b.box("metal_dark", 6.2, 4.5, 0, 9.8, 4.75, 0.008, bevel=0)
    for k in range(12):
        b.box("metal_black", 6.25 + k * 0.3, 4.52, 0.008, 6.33 + k * 0.3, 4.73, 0.012, bevel=0)
    _hazard_line(b, 6.0, 10.2, 4.2)
    # water treatment unit (filters and a softener) and sacks of salt on a pallet
    b.box("plastic_white", 6.4, 1.9, 0, 8.2, 2.6, 1.5, bevel=0.02)
    for k in range(3):
        b.cyl("plastic_white", 6.75 + k * 0.55, 1.75, 0, 0.17, 1.25, n=12)
        b.cyl("pipe_blue", 6.75 + k * 0.55, 1.75, 1.25, 0.18, 0.08, n=12)
    b.box("EMIT_screen", 7.6, 1.89, 1.05, 8.05, 1.9, 1.3, bevel=0)
    b.rod("pipe_blue", (7.3, 2.25, 1.5), (7.3, 2.25, 2.9), 0.05, n=8)
    b.box("wood_dark", 2.0, 1.8, 0, 3.2, 2.8, 0.14, bevel=0.005)
    for k in range(4):
        x = 2.05 + (k % 2) * 0.58
        y = 1.85 + (k // 2) * 0.48
        b.box("plastic_white", x, y, 0.14, x + 0.55, y + 0.45, 0.3, bevel=0.04)
        b.box("plastic_white", x + 0.02, y + 0.02, 0.3, x + 0.53, y + 0.43, 0.45, bevel=0.04)
    # expansion vessels by the header
    for k in range(2):
        b.cyl("pipe_red", 10.6 + k * 0.5, 6.9, 0.1, 0.2, 0.9, n=14)
        b.sphere("pipe_red", 10.6 + k * 0.5, 6.9, 1.0, 0.2, u=12, v=6)
    for y in (2.2, 5.0):
        linear_light(b, 1.0, 5.5, y)
        linear_light(b, 6.5, 11.0, y)
    b.anchor("stand", 7.9, 4.6, 0, facing=0, tag="check")


# =====================================================================
# Comms room (4 tiles, 8 m)
# =====================================================================
def _rack(b, x0, y0, rng):
    w, d, h = 0.6, 0.9, 2.1
    b.box("metal_black", x0, y0, 0.15, x0 + w, y0 + d, 0.15 + h, bevel=0.008)
    b.box("metal_dark", x0 + 0.03, y0 - 0.01, 0.2, x0 + w - 0.03, y0, 0.1 + h, bevel=0)                        # mesh door
    # servers: thin slabs with status lights
    z = 0.32
    while z < 0.15 + h - 0.12:
        u = rng.choice((0.09, 0.09, 0.18))
        b.box("plastic_dark", x0 + 0.05, y0 - 0.015, z, x0 + w - 0.05, y0 - 0.01, z + u - 0.015, bevel=0)
        for k in range(rng.randrange(1, 4)):
            mat = "EMIT_led_green" if rng.random() < 0.7 else "EMIT_led_blue"
            b.box(mat, x0 + 0.08 + k * 0.05, y0 - 0.02, z + 0.03, x0 + 0.11 + k * 0.05, y0 - 0.015, z + 0.05, bevel=0)
        z += u
    b.box("prod_yellow", x0 + 0.05, y0 - 0.02, 0.15 + h - 0.08, x0 + w - 0.05, y0 - 0.012, 0.15 + h - 0.05, bevel=0)   # label strip


def comms_room(b):
    W = 8.0
    shell(b, W, floor="tile_white", wall="paint_grey", skirting="plastic_dark")
    # raised floor: a 0.15 m deck with a tile grid
    b.box("switch_grey", WALL, 0.0, 0.0, W - WALL, BACK, 0.15, bevel=0)
    for k in range(1, 13):
        x = WALL + k * 0.6
        if x < W - WALL:
            b.box("grout", x - 0.006, 0.0, 0.15, x + 0.006, BACK, 0.152, bevel=0)
    for k in range(1, 13):
        y = k * 0.6
        b.box("grout", WALL, y - 0.006, 0.15, W - WALL, y + 0.006, 0.152, bevel=0)
    b.box("metal_dark", WALL, -0.002, 0.0, W - WALL, 0.0, 0.15, bevel=0)
    # one row of racks along the back, with fibre dropping in from a tray overhead
    rng = b.rng
    for k in range(7):
        _rack(b, 0.45 + k * 0.66, BACK - 1.6, rng)
    _cable_tray(b, 0.4, 5.1, BACK - 1.15, CEIL - 0.4, colours=("prod_yellow", "prod_blue", "prod_yellow"))
    for k in range(7):
        b.rod("prod_yellow", (0.75 + k * 0.66, BACK - 1.15, CEIL - 0.4), (0.75 + k * 0.66, BACK - 1.15, 2.25), 0.02, n=5)
    # cooling unit on the right: a tall cabinet with grilles
    b.box("plastic_white", 5.6, BACK - 1.0, 0.15, W - WALL - 0.15, BACK - 0.05, 2.3, bevel=0.015)
    for k in range(10):
        z = 0.4 + k * 0.17
        b.box("metal_dark", 5.7, BACK - 1.012, z, W - WALL - 0.25, BACK - 1.0, z + 0.06, bevel=0)
    b.box("EMIT_screen", 6.2, BACK - 1.015, 2.0, 6.8, BACK - 1.005, 2.2, bevel=0)
    # fire-suppression gas cylinder in the corner, with a pipe to the ceiling nozzle
    b.cyl("pipe_red", W - WALL - 0.35, 2.0, 0.15, 0.17, 1.4, n=14)
    b.sphere("pipe_red", W - WALL - 0.35, 2.0, 1.55, 0.17, u=12, v=6)
    b.rod("metal_brushed", (W - WALL - 0.35, 2.0, 1.7), (W - WALL - 0.35, 2.0, CEIL - 0.05), 0.02, n=6)
    b.cyl("metal_brushed", 4.0, 3.5, CEIL - 0.12, 0.05, 0.1, n=8)
    # a small console desk on the left with a laptop
    b.box("metal_frame", 0.5, 2.2, 0.15, 1.9, 2.9, 0.88, bevel=0.01)
    b.box("plastic_dark", 0.9, 2.45, 0.88, 1.35, 2.75, 0.9, bevel=0.003)
    b.box("EMIT_screen", 0.9, 2.74, 0.9, 1.35, 2.76, 1.18, bevel=0)
    _sign(b, 5.3, BACK - 0.01, 1.8)
    for y in (2.4, 5.2):
        linear_light(b, 0.8, W - 0.8, y)
    b.anchor("stand", 2.5, BACK - 2.4, 0.15, facing=180, tag="check")


# =====================================================================
# Bin Store (3 tiles, 6 m): where the tower's rubbish waits for the truck
# =====================================================================
R("bin_green", "#3E6B45", 0.55, metal=0.1)
R("bin_lid", "#2A2D30", 0.5)
R("bin_blue", "#2E62A8", 0.5)
R("bin_yellow", "#D9A92A", 0.5)
R("shutter", "#A9AEB3", 0.4, metal=0.6)


def _euro_bin(b, x0, y0, body="bin_green"):
    """A big 1100-litre wheelie bin: 1.3 m wide, 1 m deep, lid at ~1.4 m, on four castors."""
    w, d = 1.3, 1.0
    for sx in (0.12, w - 0.12):
        for sy in (0.12, d - 0.12):
            b.cyl("metal_black", x0 + sx, y0 + sy - 0.03, 0.07, 0.07, 0.06, n=8, axis="y")
    b.box("metal_dark", x0 + 0.05, y0 + 0.05, 0.12, x0 + w - 0.05, y0 + d - 0.05, 0.2, bevel=0.01)
    b.box(body, x0, y0 + 0.04, 0.2, x0 + w, y0 + d, 1.3, bevel=0.04)
    b.box(body, x0 - 0.02, y0, 1.22, x0 + w + 0.02, y0 + d + 0.02, 1.3, bevel=0.02)   # rim
    # domed lid in two halves
    for k in range(2):
        b.box("bin_lid", x0 + k * w / 2 + 0.01, y0 - 0.01, 1.3, x0 + (k + 1) * w / 2 - 0.01, y0 + d + 0.02, 1.42, bevel=0.03)
    b.box("metal_black", x0 + 0.15, y0 - 0.04, 0.9, x0 + w - 0.15, y0, 0.95, bevel=0)          # push bar
    b.box("prod_white", x0 + 0.45, y0 + 0.035, 0.6, x0 + w - 0.45, y0 + 0.04, 0.9, bevel=0)    # stencil plate


def _small_bin(b, x0, y0, body):
    """A 240-litre recycling wheelie bin (0.58 x 0.73 x 1.07)."""
    w, d = 0.58, 0.73
    b.box(body, x0, y0, 0.06, x0 + w, y0 + d, 1.0, bevel=0.03)
    b.box("bin_lid", x0 - 0.01, y0 - 0.02, 1.0, x0 + w + 0.01, y0 + d + 0.01, 1.07, bevel=0.02)
    for sx in (0.1, w - 0.1):
        b.cyl("metal_black", x0 + sx, y0 + d - 0.05, 0.1, 0.1, 0.05, n=8, axis="y")


def bin_store(b):
    W = 6.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", skirting="metal_black")
    # roll-up shutter in the back wall: the collection crew wheel the bins out to the truck
    sx0, sx1, sh = 1.85, 4.15, 2.75
    b.box("metal_dark", sx0 - 0.1, BACK - 0.06, 0.0, sx0, BACK, sh + 0.1, bevel=0)
    b.box("metal_dark", sx1, BACK - 0.06, 0.0, sx1 + 0.1, BACK, sh + 0.1, bevel=0)
    b.box("metal_dark", sx0 - 0.1, BACK - 0.3, sh, sx1 + 0.1, BACK, sh + 0.35, bevel=0.01)       # roll box
    for k in range(int(sh / 0.11)):
        z = k * 0.11
        b.box("shutter", sx0, BACK - 0.04, z, sx1, BACK - 0.005, z + 0.1, bevel=0.004, axes="x")
    b.box("tactile_yellow", sx0, BACK - 0.05, 0.0, sx1, BACK - 0.02, 0.06, bevel=0)
    # two big bins either side of the shutter, and recycling bins along the left wall
    _euro_bin(b, 0.3, BACK - 1.12)
    _euro_bin(b, W - 0.3 - 1.3, BACK - 1.12, body="bin_lid")
    for k, mat in enumerate(("bin_blue", "bin_yellow", "bin_green")):
        _small_bin(b, WALL + 0.06, 3.0 + k * 0.8, mat)
    # yellow lines: keep the floor in front of the bins clear (bags wait on the open floor)
    _hazard_line(b, 0.2, W - 0.2, BACK - 1.35)
    # floor drain, and a hose reel on the right wall for washing down
    b.box("metal_dark", 2.6, 5.0, 0.0, 3.4, 5.2, 0.012, bevel=0)
    for k in range(6):
        b.box("metal_black", 2.65 + k * 0.13, 5.03, 0.012, 2.7 + k * 0.13, 5.17, 0.014, bevel=0)
    b.box("metal_dark", W - WALL - 0.08, 3.6, 1.0, W - WALL, 4.1, 1.5, bevel=0.01)
    b.cyl("prod_red", W - WALL - 0.22, 3.85, 1.25, 0.24, 0.14, n=16, axis="x")
    b.cyl("prod_green", W - WALL - 0.22, 3.85, 1.25, 0.2, 0.15, n=16, axis="x")
    b.rod("prod_green", (W - WALL - 0.25, 3.85, 1.03), (W - WALL - 0.3, 3.9, 0.3), 0.02, n=6)
    # a roll cage of flattened cardboard by the right bin
    cx0, cy0 = W - WALL - 0.95, 4.6
    for (x, y) in ((cx0, cy0), (cx0 + 0.75, cy0), (cx0, cy0 + 0.8), (cx0 + 0.75, cy0 + 0.8)):
        b.box("metal_frame", x, y, 0.05, x + 0.03, y + 0.03, 1.7, bevel=0)
    for z in (0.12, 0.9, 1.7):
        b.box("metal_frame", cx0, cy0, z, cx0 + 0.78, cy0 + 0.03, z + 0.02, bevel=0)
        b.box("metal_frame", cx0, cy0 + 0.8, z, cx0 + 0.78, cy0 + 0.83, z + 0.02, bevel=0)
    for k in range(6):
        b.box("oak_light", cx0 + 0.05, cy0 + 0.08 + k * 0.11, 0.14, cx0 + 0.73, cy0 + 0.15 + k * 0.11, 1.35 - k * 0.07, bevel=0.005)
    # signs: "general waste" and "recycling" plates, a hazard sign by the shutter
    b.box("bin_green", 0.6, BACK - 0.012, 1.85, 1.3, BACK, 2.15, bevel=0.004)
    b.box("bin_blue", W - 1.3, BACK - 0.012, 1.85, W - 0.6, BACK, 2.15, bevel=0.004)
    _sign(b, 1.6, BACK - 0.01, 1.7)
    for y in (2.0, 5.4):
        linear_light(b, 0.6, W - 0.6, y)
    b.anchor("stand", 3.0, 2.2, 0.0, facing=180, tag="check")


# =====================================================================
# Backup Generator (4 tiles, 8 m): a diesel set that keeps the lifts going in a power cut
# =====================================================================
R("gen_yellow", "#D39B22", 0.45, metal=0.3)
R("acoustic", "#3B4046", 0.95)


def generator_room(b):
    W = 8.0
    shell(b, W, floor="concrete_floor", wall="paint_grey", skirting="metal_black")
    # acoustic panels on the back wall
    for k in range(6):
        for j in range(2):
            x = 1.6 + k * 0.95
            z = 0.9 + j * 1.15
            b.box("acoustic", x, BACK - 0.05, z, x + 0.85, BACK, z + 1.05, bevel=0.01)
    # the set on its skid: radiator (left), engine, alternator (right)
    b.box("metal_dark", 1.0, 2.5, 0.0, 5.7, 4.7, 0.22, bevel=0.01)
    b.box("metal_black", 1.0, 2.5, 0.0, 1.1, 4.7, 0.25, bevel=0)
    # radiator with a grille and a round fan guard
    b.box("gen_yellow", 1.05, 2.6, 0.22, 1.5, 4.6, 2.05, bevel=0.02)
    for k in range(12):
        z = 0.45 + k * 0.13
        b.box("metal_black", 1.03, 2.75, z, 1.05, 4.45, z + 0.06, bevel=0)
    b.cyl("metal_black", 1.0, 3.6, 1.15, 0.7, 0.04, n=20, axis="x")
    # engine block, cylinder head and a row of injector covers
    b.box("gen_yellow", 1.5, 2.85, 0.22, 3.7, 4.35, 1.45, bevel=0.04)
    b.box("gen_yellow", 1.7, 3.1, 1.45, 3.5, 4.1, 1.75, bevel=0.03)
    for k in range(6):
        b.box("metal_dark", 1.8 + k * 0.28, 3.3, 1.75, 1.98 + k * 0.28, 3.9, 1.83, bevel=0.01)
    b.box("metal_brushed", 1.6, 2.8, 0.5, 3.6, 2.85, 0.6, bevel=0)                    # oil sump rail
    # alternator: a big drum, and its control box on top
    b.cyl("gen_yellow", 3.7, 3.6, 1.0, 0.68, 1.6, n=20, axis="x")
    b.cyl("metal_dark", 5.3, 3.6, 1.0, 0.6, 0.1, n=20, axis="x")
    b.box("metal_dark", 3.9, 3.0, 0.22, 5.2, 4.2, 0.4, bevel=0.01)
    b.box("switch_grey", 4.0, 2.95, 1.7, 5.0, 3.6, 2.35, bevel=0.015)
    b.box("EMIT_screen", 4.2, 2.94, 2.0, 4.6, 2.95, 2.25, bevel=0)
    b.box("EMIT_led_green", 4.7, 2.94, 2.15, 4.78, 2.95, 2.23, bevel=0)
    b.box("prod_red", 4.85, 2.93, 2.05, 4.95, 2.95, 2.15, bevel=0)                    # emergency stop
    # starter batteries on the skid
    for k in range(2):
        b.box("plastic_dark", 4.0 + k * 0.5, 4.3, 0.22, 4.4 + k * 0.5, 4.6, 0.5, bevel=0.01)
    # exhaust: up from the engine to a silencer under the ceiling, out through the back wall
    b.rod("metal_brushed", (2.6, 3.6, 1.83), (2.6, 3.6, CEIL - 0.6), 0.09, n=10)
    b.cyl("metal_brushed", 2.0, 3.6, CEIL - 0.6, 0.28, 2.6, n=16, axis="y")
    b.rod("metal_brushed", (2.0, 6.2, CEIL - 0.6), (2.0, BACK, CEIL - 0.6), 0.09, n=10)
    # day tank in a bund on the right, with a fuel line to the engine
    b.box("metal_dark", 6.0, 5.3, 0.0, W - WALL - 0.1, BACK - 0.1, 0.25, bevel=0.01)
    b.box("pipe_red", 6.1, 5.45, 0.25, W - WALL - 0.2, BACK - 0.25, 1.35, bevel=0.04)
    b.box("prod_white", 6.4, 5.44, 0.8, 7.2, 5.45, 1.05, bevel=0)                       # label
    b.rod("metal_black", (6.1, 5.6, 0.4), (3.0, 4.35, 0.4), 0.025, n=6)
    # transfer switch cabinet on the back wall (it starts the set when the mains drop)
    b.box("switch_grey", 0.3, BACK - 0.55, 0.0, 1.3, BACK - 0.05, 2.1, bevel=0.015)
    b.box("metal_dark", 0.35, BACK - 0.56, 0.1, 0.8, BACK - 0.55, 2.0, bevel=0)
    for k in range(3):
        b.box("EMIT_led_green" if k == 0 else "EMIT_led_blue", 0.95, BACK - 0.56, 1.7 - k * 0.12, 1.05, BACK - 0.55, 1.76 - k * 0.12, bevel=0)
    _cable_tray(b, 1.0, 6.5, BACK - 0.6, CEIL - 0.35)
    # floor marking around the skid, an extinguisher, and a warning sign
    _hazard_line(b, 0.8, 5.9, 2.25)
    b.cyl("prod_red", 6.3, 1.3, 0.0, 0.1, 0.55, n=12)
    b.box("metal_black", 6.26, 1.26, 0.55, 6.34, 1.34, 0.65, bevel=0)
    _sign(b, 5.3, BACK - 0.01, 2.6)
    for y in (2.0, 5.4):
        linear_light(b, 0.6, W - 0.6, y)
    b.anchor("stand", 6.5, 2.6, 0.0, facing=180, tag="check")
