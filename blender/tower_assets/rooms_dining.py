"""Sit-down restaurants (restaurant variety update).

Same frame as rooms.py: x in [0, W], y in [0, 8] going back from the open
front, z up; side walls 0.1 m thick inside the footprint, back wall from
y = 7.85. Each has its own palette and silhouette:

    curry_house  saffron and teal, clay tandoor with a glowing mouth, copper buffet, brass lanterns
    trattoria    cream and terracotta, tiled wood-fired oven, checked cloths, string lights, chianti
    sushi_bar    pale hinoki and indigo, conveyor belt on the counter, chilled fish case
    steakhouse   dark panelling and oxblood leather booths, charcoal grill, glowing dry-ageing cabinet
    korean_bbq   charcoal walls, tables with built-in grills under copper hoods, neon sign

People anchors follow rooms.py: staff face the camera half; diners at tables
face each other sideways so nobody sits with their back to the camera, except
counter seats, which face the chefs.
"""

import math

from . import materials, props
from .props import HIP_SIDE_CHAIR
from .rooms import BACK, CEIL, WALL, shell
from .rooms_food import _table_for_two, _till  # also registers the food palette

R = materials.register

# --- palette (prefixed per venue) --------------------------------------------------
# curry house
R("cu_saffron", "#E0A43C", 0.8)
R("cu_teal", "#1E6B67", 0.7)
R("cu_clay", "#B5643C", 0.85)
R("EMIT_cu_lantern", "#E8A54A", 0.5, emit="#FFB347", strength=3.0)
R("EMIT_cu_tandoor", "#5A1E0C", 0.4, emit="#FF6A1F", strength=3.5)
# trattoria
R("tr_plaster", "#EFE4CF", 0.9)
R("tr_terracotta", "#B9603F", 0.8)
R("tr_check", "#B3302B", 0.75)
R("tr_tile", "#2F6B8A", 0.3)
R("EMIT_tr_fire", "#5A240E", 0.4, emit="#FF7A26", strength=4.0)
# sushi bar
R("su_hinoki", "#E2C79D", 0.6)
R("su_indigo", "#24345A", 0.8)
R("su_fish", "#F08A6C", 0.35)
R("EMIT_su_case", "#DDEFF6", 0.3, emit="#CFEFFF", strength=2.5)
# steakhouse
R("st_wall", "#2A2321", 0.8)
R("st_leather", "#5C1D1C", 0.45)
R("st_meat", "#8C2E2A", 0.6)
R("EMIT_st_ember", "#4A1606", 0.5, emit="#FF4A12", strength=4.0)
R("EMIT_st_ageing", "#F2D6D6", 0.3, emit="#FFB3B3", strength=2.5)
# korean bbq
R("kb_char", "#2C2D31", 0.85)
R("kb_wood", "#A87448", 0.55)
R("EMIT_kb_coal", "#4A1606", 0.5, emit="#FF5A1F", strength=4.0)
R("EMIT_kb_neon", "#F2A0C8", 0.4, emit="#FF4FA0", strength=4.0)


# =====================================================================
# shared helpers
# =====================================================================
def _side_table(b, tx, ty, per_side=2, top="walnut", frame="metal_black", seat="fabric_blue",
                wood=None, wx=0.76, tag="table"):
    """Table running front to back on centre pedestals, chairs on its left and
    right (diners face each other sideways)."""
    wy = 0.62 * per_side
    b.box(top, tx - wx / 2, ty - wy / 2, 0.715, tx + wx / 2, ty + wy / 2, 0.75, bevel=0.012)
    for i in range(per_side):
        py = ty + (i - (per_side - 1) / 2) * 0.62
        b.cyl(frame, tx, py, 0.02, 0.04, 0.695, n=8)
        b.cyl(frame, tx, py, 0.0, 0.22, 0.02, n=12)
    for sx in (-1, 1):
        for i in range(per_side):
            py = ty + (i - (per_side - 1) / 2) * 0.62
            with b.at(tx + sx * 0.72, py, 0, rz=-90 * sx):
                props.side_chair(b, seat=seat, wood=wood)
                b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)


def _plates(b, tx, ty, per_side, mat="ceramic", food="food"):
    """A plate in front of every diner at a _side_table."""
    for sx in (-1, 1):
        for i in range(per_side):
            py = ty + (i - (per_side - 1) / 2) * 0.62
            b.cyl(mat, tx + sx * 0.22, py, 0.75, 0.11, 0.012, n=12)
            if food:
                b.sphere(food, tx + sx * 0.22, py, 0.775, 0.045, u=8, v=4, scale=(1, 1, 0.45))


def _string_lights(b, x0, x1, y, z=CEIL - 0.25, n=9, sag=0.18):
    """A sagging run of bulbs between two hooks."""
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((x0 + (x1 - x0) * t, y, z - sag * 4 * t * (1 - t)))
    for p, q in zip(pts, pts[1:]):
        b.rod("metal_black", p, q, 0.004, n=4, caps=False)
    for p in pts[1:-1]:
        b.ico("EMIT_warm", p[0], p[1], p[2] - 0.05, 0.035, subdiv=1)


def _pendant_bulb(b, x, y, z):
    """Bare filament bulb on a cord."""
    b.rod("metal_black", (x, y, z + 0.06), (x, y, CEIL), 0.004, n=4, caps=False)
    b.cyl("brass", x, y, z + 0.05, 0.02, 0.04, n=8)
    b.sphere("EMIT_warm", x, y, z, 0.055, u=8, v=6, scale=(1, 1, 1.25))


# =====================================================================
# Curry House (8 tiles)
# =====================================================================
def _brass_lantern(b, x, y, z, r=0.15):
    b.rod("brass", (x, y, z + r * 1.4), (x, y, CEIL), 0.005, n=4, caps=False)
    b.cyl("brass", x, y, z + r * 0.9, r * 0.5, r * 0.5, n=8, r2=0.02)
    b.ico("EMIT_cu_lantern", x, y, z, r, subdiv=1, scale=(1, 1, 1.15))
    b.cyl("brass", x, y, z - r * 1.15, r * 0.45, r * 0.25, n=8)


def _arch(b, mat, x0, x1, y, z0, z1):
    """Pointed arch panel on a wall, readable from the front."""
    w = x1 - x0
    pts = [(x0, y, z0), (x1, y, z0), (x1, y, z1 - w * 0.55)]
    for i in range(1, 6):
        a = math.radians(90 * i / 6)
        pts.append((x1 - w / 2 * (1 - math.cos(a)), y, z1 - w * 0.55 + w * 0.55 * math.sin(a)))
    pts.append((x0 + w / 2, y, z1))
    for i in range(5, 0, -1):
        a = math.radians(90 * i / 6)
        pts.append((x0 + w / 2 * (1 - math.cos(a)), y, z1 - w * 0.55 + w * 0.55 * math.sin(a)))
    pts.append((x0, y, z1 - w * 0.55))
    b.poly(mat, pts)


def curry_house(b):
    W = 16.0
    shell(b, W, floor="terrazzo", wall="cu_saffron", back="cu_saffron", ceiling="paint_warm",
          skirting="wood_dark")
    # teal dado all round and arches on the back wall of the dining room
    b.box("cu_teal", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 1.0, bevel=0)
    b.box("cu_teal", WALL, 0.0, 0.09, WALL + 0.012, BACK, 1.0, bevel=0)
    b.box("cu_teal", W - WALL - 0.012, 0.0, 0.09, W - WALL, BACK, 1.0, bevel=0)
    b.box("brass", WALL, BACK - 0.02, 1.0, W - WALL, BACK, 1.04, bevel=0, axes="x")
    for x in (7.2, 9.4, 11.6, 13.8):
        _arch(b, "cu_teal", x - 0.7, x + 0.7, BACK - 0.014, 1.25, 3.2)
        _arch(b, "cu_clay", x - 0.52, x + 0.52, BACK - 0.018, 1.4, 3.0)

    # --- kitchen: tandoor and copper buffet on the back left ------------------------------
    kx1 = 5.6
    b.box("tile_white", WALL, BACK - 0.02, 1.0, kx1, BACK - 0.012, 2.4, bevel=0)
    b.box("metal_brushed", 2.0, BACK - 0.65, 0.0, kx1, BACK - 0.02, 0.9, bevel=0.012)   # prep bench
    for i, x in enumerate((2.5, 3.3, 4.1, 4.9)):                                        # spice jars
        b.cyl(("cu_saffron", "cu_clay", "plant", "cu_teal")[i], x, BACK - 0.3, 0.9, 0.07, 0.16, n=10)
    # the tandoor: a clay barrel with a glowing mouth
    b.cyl("cu_clay", 1.05, BACK - 0.75, 0.0, 0.55, 0.95, n=18, r2=0.48, bevel=0.02)
    b.cyl("EMIT_cu_tandoor", 1.05, BACK - 0.75, 0.95, 0.3, 0.012, n=16)
    b.cyl("metal_black", 1.05, BACK - 0.75, 0.95, 0.34, 0.03, n=16, r2=0.31, caps=False)
    for i in range(3):                                                                 # skewers
        b.rod("metal_brushed", (0.85 + i * 0.18, BACK - 0.75, 0.92), (0.82 + i * 0.2, BACK - 0.95, 1.45),
              0.006, n=4)
    b.box("metal_brushed", 0.4, BACK - 1.3, 2.3, 2.4, BACK - 0.02, 2.55, bevel=0.012)    # hood
    b.box("metal_brushed", 1.2, BACK - 0.6, 2.55, 1.6, BACK - 0.2, CEIL, bevel=0.01)
    # buffet counter with copper pots under a glass sneeze guard
    cy0, cy1 = 4.75, 5.35
    b.box("wood_dark", 0.6, cy0, 0.0, kx1, cy1, 0.9, bevel=0.012)
    b.box("cu_teal", 0.6, cy0 - 0.012, 0.12, kx1, cy0, 0.82, bevel=0)
    b.box("marble", 0.55, cy0 - 0.05, 0.9, kx1 + 0.05, cy1 + 0.05, 0.94, bevel=0.01)
    for i in range(6):
        x = 1.0 + i * 0.78
        b.cyl("copper", x, 5.05, 0.94, 0.2, 0.14, n=14, r2=0.22, bevel=0.01)
        b.cyl(("cu_clay", "cu_saffron", "plant")[i % 3], x, 5.05, 1.075, 0.19, 0.008, n=14)
        b.rod("brass", (x - 0.24, 5.05, 1.02), (x - 0.29, 5.05, 1.02), 0.012, n=4)
    for x in (0.65, kx1 - 0.05):
        b.rod("brass", (x, cy0 + 0.1, 0.94), (x, cy0 + 0.1, 1.42), 0.01, n=6)
    b.box("GLASS_case", 0.6, cy0 + 0.04, 1.4, kx1, cy0 + 0.5, 1.44, bevel=0)
    _till(b, kx1 - 0.35, 5.2, 0.94)
    b.box("wood_dark", 1.2, 5.32, 2.55, 4.9, 5.42, 3.05, bevel=0.01)                  # sign board
    b.text("EMIT_cu_lantern", "CURRY", 3.05, 5.31, 2.8, 0.34, depth=0.02)
    for x in (1.6, 4.4):
        b.rod("brass", (x, 5.37, 3.05), (x, 5.37, CEIL), 0.006, n=4, caps=False)

    # --- tables: a table for two by the door, then four tables for four ------------------------
    _table_for_two(b, 2.0, 2.2, top="marble", frame="brass", seat="cu_teal", wood="wood_dark")
    for (tx, ty) in ((7.0, 2.3), (9.6, 4.9), (12.2, 2.3), (14.8, 4.9)):
        _side_table(b, tx, ty, top="wood_dark", frame="brass", seat="cu_teal", wood="wood_dark")
        _plates(b, tx, ty, 2, mat="copper", food="cu_saffron")
        b.cyl("copper", tx, ty, 0.75, 0.09, 0.07, n=12)                                    # rice bowl
        _brass_lantern(b, tx, ty, 2.35)
    for (x, y, z) in ((3.6, 2.6, 2.5), (5.3, 1.5, 2.6), (11.0, 6.4, 2.6)):
        _brass_lantern(b, x, y, z, r=0.13)
    # plants and a brass urn at the entrance
    with b.at(0.55, 0.9, 0):
        props.plant(b, h=1.4, pot_r=0.22, pot="pot_dark", style="ficus")
    with b.at(W - 0.55, 0.9, 0):
        props.plant(b, h=1.6, pot_r=0.24, pot="pot_dark", style="blades")
    b.cyl("brass", W - 0.5, 7.2, 0.0, 0.2, 0.7, n=12, r2=0.12, bevel=0.01)

    # --- people ---------------------------------------------------------------------------
    b.anchor("staff", 3.1, 6.35, 0, facing=0, tag="chef")      # behind the buffet
    b.anchor("staff", 8.3, 3.6, 0, facing=0, tag="server")     # in the aisle between tables


# =====================================================================
# Trattoria (8 tiles)
# =====================================================================
def _checked_cloth(b, tx, ty, wx, wy):
    """Red cloth with white bands: reads as gingham from a distance."""
    b.box("tr_check", tx - wx / 2 - 0.04, ty - wy / 2 - 0.04, 0.715, tx + wx / 2 + 0.04, ty + wy / 2 + 0.04,
          0.755, bevel=0.01)
    for k in (-1, 0, 1):
        b.box("fabric_cream", tx + k * wx / 3.2 - 0.05, ty - wy / 2 - 0.045, 0.755, tx + k * wx / 3.2 + 0.05,
              ty + wy / 2 + 0.045, 0.757, bevel=0)
        b.box("fabric_cream", tx - wx / 2 - 0.045, ty + k * wy / 3.2 - 0.05, 0.755, tx + wx / 2 + 0.045,
              ty + k * wy / 3.2 + 0.05, 0.757, bevel=0)


def _chianti(b, x, y, z):
    b.sphere("bottle_green", x, y, z + 0.09, 0.075, u=7, v=4, scale=(1, 1, 1.1))
    b.cyl("fabric_mustard", x, y, z, 0.07, 0.1, n=7, caps=False)
    b.cyl("bottle_green", x, y, z + 0.16, 0.018, 0.14, n=5)


def trattoria(b):
    W = 16.0
    shell(b, W, floor="tr_terracotta", wall="tr_plaster", back="tr_plaster", ceiling="tr_plaster",
          skirting="wood_dark")
    for x in (2.0, 5.0, 8.0, 11.0, 14.0):              # rustic beams across the ceiling
        b.box("walnut", x - 0.09, 0.0, CEIL - 0.2, x + 0.09, BACK, CEIL, bevel=0.012, axes="y")
    b.box("tr_terracotta", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 0.95, bevel=0)     # wainscot
    b.box("walnut", WALL, BACK - 0.03, 0.95, W - WALL, BACK, 0.99, bevel=0.005, axes="x")

    # --- the wood-fired oven: blue tiled dome with a glowing mouth -------------------------
    ox, oy = 1.75, BACK - 1.05
    b.box("stone_warm", 0.5, oy - 0.85, 0.0, 3.0, BACK - 0.02, 0.95, bevel=0.015)           # plinth
    b.sphere("tr_tile", ox, oy + 0.1, 0.95, 1.0, u=18, v=8, scale=(1, 0.85, 0.85))
    b.box("stone_warm", ox - 0.52, oy - 0.82, 0.95, ox + 0.52, oy - 0.62, 1.55, bevel=0.02)  # mouth frame
    b.box("EMIT_tr_fire", ox - 0.36, oy - 0.83, 0.98, ox + 0.36, oy - 0.8, 1.42, bevel=0)
    b.cyl("tr_tile", ox, oy + 0.15, 1.7, 0.16, CEIL - 1.7, n=10)                              # flue
    b.text("EMIT_warm", "FORNO", ox, oy - 0.84, 1.68, 0.14, depth=0.01)
    for i in range(5):                                                                        # logs
        for k in range(2):
            b.cyl("wood_dark", 3.3, BACK - 0.25 - i * 0.16, 0.08 + k * 0.15, 0.07, 0.6, n=8, axis="x")
    # marble counter with dough and basil, peel hanging on the wall
    b.box("walnut", 0.6, 4.7, 0.0, 5.6, 5.3, 0.9, bevel=0.012)
    b.box("marble", 0.55, 4.65, 0.9, 5.65, 5.35, 0.94, bevel=0.01)
    for x in (1.2, 2.0, 2.8):
        b.sphere("fabric_cream", x, 5.05, 0.97, 0.12, u=10, v=6, scale=(1, 1, 0.4))
    for x in (3.8, 4.3, 4.8):
        b.cyl("tr_terracotta", x, 5.05, 0.94, 0.08, 0.12, n=10, r2=0.1)
        b.ico("plant", x, 5.05, 1.12, 0.1, subdiv=1)
    _till(b, 5.25, 5.15, 0.94)
    b.box("metal_brushed", 3.6, BACK - 0.65, 0.0, 5.6, BACK - 0.02, 0.9, bevel=0.012)         # prep bench
    b.rod("wood_dark", (5.2, BACK - 0.03, 1.2), (5.2, BACK - 0.03, 2.3), 0.02, n=6)
    b.box("wood_dark", 4.95, BACK - 0.04, 2.3, 5.45, BACK - 0.02, 2.75, bevel=0.01)
    # chalkboard menu on the left wall
    b.box("wood_dark", WALL, 1.4, 1.2, WALL + 0.04, 3.4, 2.5, bevel=0.01)
    b.box("screen_bezel", WALL + 0.04, 1.5, 1.3, WALL + 0.05, 3.3, 2.4, bevel=0)
    with b.at(WALL + 0.06, 2.4, 0, rz=90):
        b.text("fabric_cream", "PIZZA", 0, 0, 2.05, 0.2, depth=0.0)
        b.text("fabric_cream", "PASTA", 0, 0, 1.7, 0.2, depth=0.0)

    # --- wine shelves with chianti on the right of the back wall ---------------------------
    for z in (1.3, 1.8, 2.3):
        b.box("walnut", 11.4, BACK - 0.32, z - 0.04, W - WALL - 0.3, BACK - 0.02, z, bevel=0.006, axes="x")
        for i in range(9):
            _chianti(b, 11.7 + i * 0.45, BACK - 0.17, z)

    # --- five tables for four under string lights -------------------------------------------
    for (tx, ty) in ((1.9, 2.3), (6.9, 2.3), (9.4, 4.9), (11.9, 2.3), (14.4, 4.9)):
        _side_table(b, tx, ty, top="walnut", frame="metal_black", seat="tr_check", wood="walnut")
        _checked_cloth(b, tx, ty, 0.76, 1.24)
        _plates(b, tx, ty, 2)
        _chianti(b, tx, ty + 0.05, 0.757)
    for y in (2.0, 4.4):
        _string_lights(b, 6.0, W - 0.3, y)
    _string_lights(b, 0.4, 5.8, 2.3, n=7)
    with b.at(4.4, 0.9, 0):
        props.plant(b, h=1.5, pot_r=0.24, pot="pot_dark", style="ficus")
    with b.at(W - 0.55, 0.9, 0):
        props.plant(b, h=1.2, pot_r=0.2, pot="pot_dark", style="blades")

    # --- people ---------------------------------------------------------------------------
    b.anchor("staff", 3.6, 6.4, 0, facing=0, tag="chef")       # between the oven and the bench
    b.anchor("staff", 4.4, 3.4, 0, facing=0, tag="waiter")     # by the counter, clear of tables


# =====================================================================
# Sushi Bar (6 tiles)
# =====================================================================
def sushi_bar(b):
    W = 12.0
    shell(b, W, floor="stone_dark", wall="paint_white", back="su_hinoki", ceiling="su_hinoki",
          skirting="wood_dark")
    for i in range(20):                                  # hinoki slats on the left wall
        y = 0.4 + i * 0.36
        b.box("su_hinoki", WALL, y, 0.09, WALL + 0.04, y + 0.2, CEIL, bevel=0.004, axes="z")
    # indigo wave panel on the right of the back wall
    b.box("su_indigo", 9.0, BACK - 0.02, 0.6, W - WALL - 0.2, BACK - 0.012, 3.0, bevel=0)
    for k in range(5):
        pts = [(9.1 + i * 0.1, BACK - 0.024, 1.0 + k * 0.42 + 0.12 * math.sin(i * 0.9)) for i in range(28)]
        for p, q in zip(pts, pts[1:]):
            b.rod("fabric_cream", p, q, 0.012, n=4, caps=False)

    # --- chefs' side: bench along the back, fish case on the prep counter --------------------
    b.box("metal_brushed", 0.6, BACK - 0.7, 0.0, 8.6, BACK - 0.02, 0.9, bevel=0.012)
    for x in (1.4, 3.0, 5.2, 7.4):
        b.cyl("ceramic", x, BACK - 0.35, 0.9, 0.16, 0.08, n=12, r2=0.2)                    # rice tubs
    b.box("su_hinoki", 0.6, BACK - 0.3, 1.5, 8.6, BACK - 0.02, 1.54, bevel=0.006, axes="x")
    for i in range(16):
        b.cyl(("ceramic", "su_indigo")[i % 2], 0.85 + i * 0.5, BACK - 0.16, 1.54, 0.09, 0.05, n=10, r2=0.12)
    mx0, mx1 = 0.6, 8.6
    b.box("metal_brushed", mx0, 5.25, 0.0, mx1, 5.85, 0.88, bevel=0.01)
    b.box("GLASS_case", 1.0, 5.35, 0.88, 8.2, 5.75, 1.2, bevel=0)                               # fish case
    b.box("EMIT_su_case", 1.0, 5.36, 0.881, 8.2, 5.74, 0.89, bevel=0)
    for i in range(9):
        x = 1.35 + i * 0.78
        b.box(("su_fish", "st_meat", "fabric_cream")[i % 3], x - 0.2, 5.45, 0.89, x + 0.2, 5.65, 0.96,
              bevel=0.01)

    # --- the counter, with a conveyor running along it ---------------------------------------
    b.box("su_hinoki", mx0, 4.65, 0.0, mx1, 5.25, 0.9, bevel=0.012)
    for i in range(20):
        x = mx0 + 0.1 + i * (mx1 - mx0 - 0.2) / 19
        b.box("wood_dark", x - 0.04, 4.63, 0.1, x + 0.04, 4.65, 0.86, bevel=0.006, axes="z")
    b.box("su_hinoki", mx0 - 0.03, 4.4, 0.9, mx1 + 0.03, 5.25, 0.95, bevel=0.012, seg=2)
    b.box("metal_brushed", mx0, 4.95, 0.95, mx1, 5.25, 1.0, bevel=0.006)                  # conveyor
    b.box("plastic_dark", mx0, 4.98, 1.0, mx1, 5.22, 1.008, bevel=0)
    for y in (4.955, 5.245):
        b.box("metal_brushed", mx0, y - 0.006, 1.0, mx1, y + 0.006, 1.04, bevel=0)
    for i in range(16):
        x = mx0 + 0.3 + i * 0.49
        mat = ("su_indigo", "tr_check", "fabric_mustard", "ceramic")[i % 4]
        b.cyl(mat, x, 5.1, 1.008, 0.085, 0.015, n=12)
        b.box(("su_fish", "fabric_cream")[i % 2], x - 0.05, 5.07, 1.023, x + 0.05, 5.13, 1.05, bevel=0.008)
    b.rod("brass", (mx0 + 0.1, 4.55, 0.2), (mx1 - 0.1, 4.55, 0.2), 0.02, n=8)            # footrail
    for x in (mx0 + 0.3, 4.6, mx1 - 0.3):
        b.rod("brass", (x, 4.55, 0.2), (x, 4.65, 0.2), 0.012, n=6)
    # noren over the chefs and the sign board
    b.rod("wood_dark", (0.7, 5.6, 2.62), (8.5, 5.6, 2.62), 0.025, n=8)
    for i in range(8):
        x0 = 0.8 + i * 0.97
        b.box("su_indigo", x0, 5.59, 2.1, x0 + 0.9, 5.61, 2.6, bevel=0)
    b.box("su_hinoki", 2.3, 5.45, 2.68, 6.9, 5.6, 3.2, bevel=0.01)
    for x in (2.6, 6.6):
        b.rod("metal_black", (x, 5.52, 3.2), (x, 5.52, CEIL), 0.006, n=4, caps=False)
    b.text("su_indigo", "SUSHI", 4.6, 5.448, 2.94, 0.36, depth=0.02)

    # --- eight stools at the counter, facing the chefs --------------------------------------
    for i in range(8):
        x = 1.05 + i * 0.98
        with b.at(x, 3.9, 0, rz=180):
            props.bar_stool(b, seat="su_indigo", frame="metal_black", h=0.64)
            b.anchor("seat", 0, 0, 0.65, tag="counter")
        b.cyl("ceramic", x, 4.6, 0.95, 0.06, 0.07, n=10, r2=0.05)                            # tea cup
        b.box("wood_dark", x + 0.15, 4.5, 0.95, x + 0.38, 4.56, 0.965, bevel=0)             # chopsticks rest
    for x in (1.5, 4.6, 7.7):
        b.box("su_hinoki", x - 0.6, 4.6, CEIL - 0.04, x + 0.6, 4.8, CEIL, bevel=0)
        b.box("EMIT_warm", x - 0.55, 4.62, CEIL - 0.046, x + 0.55, 4.78, CEIL - 0.04, bevel=0)

    # --- two tables for two on the right -------------------------------------------------------
    for ty in (2.4, 5.6):
        _table_for_two(b, 10.4, ty, top="su_hinoki", frame="metal_black", seat="su_indigo", wood="wood_dark")
        b.cyl("ceramic", 10.4, ty, 0.74, 0.16, 0.012, n=12)
    with b.at(W - 0.5, 0.8, 0):
        props.plant(b, h=1.6, pot_r=0.2, pot="pot_dark", style="blades")
    for (x, y) in ((10.4, 2.4), (10.4, 5.6)):
        b.rod("metal_black", (x, y, 2.45), (x, y, CEIL), 0.004, n=4, caps=False)
        b.cyl("su_hinoki", x, y, 2.2, 0.24, 0.26, n=14, r2=0.24, caps=False)
        b.cyl("EMIT_warm", x, y, 2.22, 0.2, 0.01, n=12)

    # --- people ---------------------------------------------------------------------------
    b.anchor("staff", 2.9, 6.45, 0, facing=0, tag="chef")
    b.anchor("staff", 6.52, 6.45, 0, facing=0, tag="chef")


# =====================================================================
# Steakhouse (10 tiles)
# =====================================================================
def _leather_booth(b, ux, uy, L=1.3, tag="booth"):
    """Booth: two oxblood benches facing each other across a pedestal table (sitters face sideways)."""
    for sx in (-1, 1):
        b.box("walnut", ux + sx * 0.88, uy - L / 2, 0.0, ux + sx * 1.0, uy + L / 2, 1.2, bevel=0.015)
        b.box("st_leather", ux + sx * 0.84, uy - L / 2 + 0.04, 0.5, ux + sx * 0.88, uy + L / 2 - 0.04, 1.12,
              bevel=0.02)
        b.box("walnut", ux + sx * 0.42, uy - L / 2, 0.0, ux + sx * 0.88, uy + L / 2, 0.4, bevel=0.01)
        b.box("st_leather", ux + sx * 0.42, uy - L / 2 + 0.02, 0.4, ux + sx * 0.86, uy + L / 2 - 0.02, 0.47,
              bevel=0.025)
        for dy in (-0.3, 0.3):
            b.anchor("seat", ux + sx * 0.69, uy + dy, 0.47, facing=-90 * sx, tag=tag)
    b.box("walnut", ux - 0.35, uy - 0.6, 0.715, ux + 0.35, uy + 0.6, 0.75, bevel=0.012)
    b.cyl("brass", ux, uy, 0.02, 0.04, 0.69, n=8)
    b.cyl("brass", ux, uy, 0.0, 0.25, 0.02, n=14)
    for sx in (-1, 1):
        for dy in (-0.3, 0.3):
            b.cyl("ceramic", ux + sx * 0.18, uy + dy, 0.75, 0.12, 0.012, n=12)
            b.box("st_meat", ux + sx * 0.18 - 0.06, uy + dy - 0.04, 0.762, ux + sx * 0.18 + 0.06, uy + dy + 0.04,
                  0.79, bevel=0.012)
    b.cyl("bottle_green", ux, uy - 0.05, 0.75, 0.04, 0.3, n=8)
    _pendant_bulb(b, ux, uy, 2.3)


def _steak_table(b, tx, ty, half=0.46, tag="table"):
    """Square table under a white cloth with chairs left, right and at the back."""
    b.box("fd_linen", tx - half, ty - half, 0.67, tx + half, ty + half, 0.76, bevel=0.012)
    b.cyl("brass", tx, ty, 0.02, 0.05, 0.65, n=8)
    b.box("brass", tx - 0.3, ty - 0.03, 0.0, tx + 0.3, ty + 0.03, 0.025, bevel=0.005)
    b.box("brass", tx - 0.03, ty - 0.3, 0.0, tx + 0.03, ty + 0.3, 0.025, bevel=0.005)
    for (dx, dy) in ((-0.28, 0.0), (0.28, 0.0), (0.0, 0.28)):
        b.cyl("ceramic", tx + dx, ty + dy, 0.76, 0.13, 0.012, n=14)
        b.box("st_meat", tx + dx - 0.06, ty + dy - 0.04, 0.772, tx + dx + 0.06, ty + dy + 0.04, 0.8, bevel=0.012)
    for (dx, dy, rz) in ((-0.71, 0.0, 90), (0.71, 0.0, -90), (0.0, 0.71, 0)):
        with b.at(tx + dx, ty + dy, 0, rz=rz):
            props.side_chair(b, seat="st_leather", wood="walnut")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)
    _pendant_bulb(b, tx, ty, 2.35)


def steakhouse(b):
    W = 20.0
    shell(b, W, floor="wood_floor_dark", wall="st_wall", back="st_wall", ceiling="paint_charcoal",
          skirting="wood_dark")
    for i in range(16):                                   # walnut panelling on the back wall
        x0 = 9.6 + i * 0.64
        if x0 + 0.62 > W - WALL:
            break
        b.box("walnut", x0 + 0.02, BACK - 0.03, 0.09, x0 + 0.62, BACK, 1.4, bevel=0.006)
    b.box("brass", 9.6, BACK - 0.05, 1.4, W - WALL, BACK, 1.43, bevel=0.004, axes="x")

    # --- open charcoal grill on the back left ----------------------------------------------
    b.box("tile_dark", WALL, BACK - 0.02, 0.09, 6.4, BACK - 0.012, 2.5, bevel=0)
    b.box("metal_dark", 0.5, BACK - 0.9, 0.0, 3.6, BACK - 0.05, 0.85, bevel=0.012)
    b.box("EMIT_st_ember", 0.6, BACK - 0.8, 0.85, 3.5, BACK - 0.15, 0.87, bevel=0)
    for i in range(14):                                   # grill bars
        x = 0.7 + i * 0.2
        b.box("metal_black", x - 0.012, BACK - 0.82, 0.87, x + 0.012, BACK - 0.13, 0.9, bevel=0)
    for (x, y) in ((1.1, BACK - 0.5), (1.9, BACK - 0.35), (2.7, BACK - 0.55)):
        b.box("st_meat", x - 0.15, y - 0.09, 0.9, x + 0.15, y + 0.09, 0.95, bevel=0.02)
    b.box("metal_brushed", 0.4, BACK - 1.2, 2.25, 3.8, BACK - 0.02, 2.55, bevel=0.012)        # hood
    b.box("metal_brushed", 1.9, BACK - 0.6, 2.55, 2.3, BACK - 0.2, CEIL, bevel=0.01)
    b.box("metal_brushed", 3.8, BACK - 0.65, 0.0, 6.4, BACK - 0.02, 0.9, bevel=0.012)       # plating bench
    # the pass, with heat lamps
    b.box("walnut", 0.6, 5.0, 0.0, 6.4, 5.6, 1.0, bevel=0.012)
    b.box("brass", 0.55, 4.95, 1.0, 6.45, 5.65, 1.04, bevel=0.008)
    for x in (2.0, 4.6):
        b.rod("metal_black", (x, 5.3, 2.05), (x, 5.3, CEIL), 0.005, n=4, caps=False)
        b.cyl("metal_brushed", x, 5.3, 1.92, 0.09, 0.13, n=12, r2=0.04)
        b.cyl("EMIT_warm", x, 5.3, 1.915, 0.075, 0.006, n=12)

    # --- dry-ageing cabinet ------------------------------------------------------------------
    ax0, ax1 = 6.9, 9.1
    b.box("metal_dark", ax0, BACK - 0.75, 0.0, ax1, BACK - 0.02, 2.6, bevel=0.015)
    b.box("EMIT_st_ageing", ax0 + 0.08, BACK - 0.7, 0.15, ax1 - 0.08, BACK - 0.06, 2.45, bevel=0)
    for z in (0.75, 1.45, 2.1):
        b.box("metal_brushed", ax0 + 0.1, BACK - 0.68, z - 0.015, ax1 - 0.1, BACK - 0.1, z, bevel=0)
        for i in range(4):
            x = ax0 + 0.35 + i * 0.5
            b.box("st_meat", x - 0.17, BACK - 0.55, z, x + 0.17, BACK - 0.25, z + 0.24, bevel=0.03)
    b.box("GLASS_case", ax0 + 0.05, BACK - 0.76, 0.1, ax1 - 0.05, BACK - 0.74, 2.5, bevel=0)
    b.text("EMIT_warm", "DRY AGED", (ax0 + ax1) / 2, BACK - 0.77, 2.85, 0.16, depth=0.01)

    # --- host stand by the door ---------------------------------------------------------------
    b.box("walnut", 0.8, 1.6, 0.0, 1.6, 2.0, 1.05, bevel=0.015)
    b.box("brass", 0.78, 1.58, 1.05, 1.62, 2.02, 1.08, bevel=0.006)
    b.cyl("EMIT_warm", 1.45, 1.8, 1.08, 0.05, 0.12, n=10, r2=0.04)

    # --- three booths in front, three clothed tables behind -----------------------------------
    for ux in (4.4, 6.6, 8.8):
        _leather_booth(b, ux, 2.5)
    for (tx, ty) in ((12.0, 2.6), (14.8, 4.9), (17.6, 2.6)):
        _steak_table(b, tx, ty)
    for (x, y) in ((11.0, 0.9), (W - 0.55, 6.9)):
        with b.at(x, y, 0):
            props.plant(b, h=1.6, pot_r=0.24, pot="pot_dark", style="ficus")
    for y in (2.0, 4.6):                                  # sconces on the right wall
        b.box("brass", W - WALL - 0.06, y - 0.06, 1.9, W - WALL, y + 0.06, 2.2, bevel=0.01)
        b.cyl("EMIT_warm", W - WALL - 0.12, y, 2.0, 0.06, 0.2, n=10, r2=0.05)

    # --- people ---------------------------------------------------------------------------------
    b.anchor("staff", 3.2, 6.3, 0, facing=0, tag="chef")       # between the pass and the grill
    b.anchor("staff", 10.6, 4.4, 0, facing=0, tag="waiter")    # in the aisle
    b.anchor("staff", 1.2, 2.35, 0, facing=0, tag="host")      # behind the host stand


# =====================================================================
# Korean BBQ (10 tiles)
# =====================================================================
def _grill_table(b, tx, ty):
    """Table for four with a round charcoal grill set in the middle, under a copper hood."""
    _side_table(b, tx, ty, top="kb_wood", frame="metal_black", seat="kb_char", wx=0.8)
    b.cyl("metal_black", tx, ty, 0.6, 0.24, 0.16, n=16)                       # grill well
    b.cyl("EMIT_kb_coal", tx, ty, 0.755, 0.2, 0.006, n=16)
    for i in range(5):
        b.box("metal_brushed", tx - 0.2, ty - 0.16 + i * 0.08, 0.765, tx + 0.2, ty - 0.15 + i * 0.08, 0.775,
              bevel=0)
    for k, (dx, dy) in enumerate(((-0.28, -0.45), (0.28, -0.45), (-0.28, 0.45), (0.28, 0.45))):
        b.cyl("ceramic", tx + dx, ty + dy, 0.75, 0.05, 0.03, n=10)              # banchan
        b.cyl(("plant", "tr_check", "fabric_mustard", "plant")[k], tx + dx, ty + dy, 0.78, 0.04, 0.005, n=10)
    b.cyl("bottle_green", tx + 0.05, ty + 0.25, 0.75, 0.035, 0.24, n=8)
    # hood and duct
    b.cyl("copper", tx, ty, 1.95, 0.32, 0.22, n=16, r2=0.12, caps=False)
    b.cyl("copper", tx, ty, 2.17, 0.12, CEIL - 2.17, n=12)
    b.cyl("EMIT_warm", tx, ty, 1.96, 0.1, 0.01, n=10)


def korean_bbq(b):
    W = 20.0
    shell(b, W, floor="concrete_dark", wall="kb_char", back="kb_char", ceiling="paint_charcoal",
          skirting="wood_dark")
    for x in range(0, 10):                                # wooden slat screen on the back wall
        x0 = 5.4 + x * 1.45
        for k in range(5):
            b.box("kb_wood", x0 + k * 0.24, BACK - 0.04, 0.09, x0 + k * 0.24 + 0.14, BACK, 2.6, bevel=0.004, axes="z")
    # neon sign on the left wall
    with b.at(WALL + 0.02, 2.6, 0, rz=90):
        b.text("EMIT_kb_neon", "BBQ", 0, 0, 2.3, 0.55, depth=0.02)
    # --- kitchen pass on the back left -----------------------------------------------------------
    b.box("tile_white", WALL, BACK - 0.02, 0.09, 4.8, BACK - 0.012, 2.4, bevel=0)
    b.box("metal_brushed", 0.5, BACK - 0.65, 0.0, 4.8, BACK - 0.02, 0.9, bevel=0.012)
    for i, x in enumerate((0.9, 1.6, 2.3, 3.0, 3.7, 4.4)):
        b.cyl(("metal_brushed", "ceramic")[i % 2], x, BACK - 0.3, 0.9, 0.15, 0.2, n=12)
    b.box("kb_wood", 0.5, 5.0, 0.0, 4.8, 5.6, 1.0, bevel=0.012)
    b.box("metal_brushed", 0.45, 4.95, 1.0, 4.85, 5.65, 1.04, bevel=0.008)
    for i in range(7):                                    # banchan tray on the pass
        b.cyl("ceramic", 0.9 + i * 0.55, 5.3, 1.04, 0.07, 0.04, n=10)
        b.cyl(("plant", "tr_check", "fabric_mustard")[i % 3], 0.9 + i * 0.55, 5.3, 1.08, 0.06, 0.005, n=10)
    _till(b, 4.4, 5.4, 1.04)
    for x in (1.4, 3.6):
        _pendant_bulb(b, x, 5.3, 2.4)
    # fridge of soju by the pass
    b.box("metal_dark", 5.0, 6.9, 0.0, 6.2, BACK - 0.02, 2.0, bevel=0.012)
    b.box("GLASS_case", 5.05, 6.88, 0.1, 6.15, 6.9, 1.9, bevel=0)
    b.box("EMIT_shelf", 5.1, 7.0, 0.12, 6.1, 7.02, 1.88, bevel=0)
    for z in (0.5, 0.95, 1.4):
        for i in range(5):
            b.cyl("bottle_green", 5.2 + i * 0.2, 7.2, z, 0.04, 0.26, n=8)

    # --- six grill tables in two staggered rows --------------------------------------------------
    for (tx, ty) in ((7.6, 2.4), (12.0, 2.4), (16.4, 2.4), (9.8, 5.2), (14.2, 5.2), (18.4, 5.2)):
        _grill_table(b, tx, ty)
    with b.at(0.55, 0.9, 0):
        props.plant(b, h=1.4, pot_r=0.22, pot="pot_dark", style="blades")
    for x in (10.0, 14.4):                                # warm strip along the front
        b.box("EMIT_warm", x - 1.6, 0.4, CEIL - 0.006, x + 1.6, 0.48, CEIL, bevel=0)

    # --- people ---------------------------------------------------------------------------------
    b.anchor("staff", 2.6, 6.4, 0, facing=0, tag="kitchen")    # behind the pass
    b.anchor("staff", 9.8, 3.7, 0, facing=0, tag="grill")      # tending a table
