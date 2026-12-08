"""Rooms and tileable lobby segments.

Room frame (Blender axes): x in [0, W] (W = tiles * 2), y in [0, 8] going
back from the open front, z in [0, 3.7]. No front wall. Side partitions are
0.1 m thick inside the footprint, the back wall occupies y in [7.85, 8].
"""

import math

from . import props
from .props import (bar_stool, cabinet, ceiling_panel, coffee_table, desk, dining_table,
                    downlight, keyboard, low_stool, monitor, office_chair, pendant, plant,
                    planter_box, round_table, side_chair, sofa, armchair, table_lamp,
                    floor_lamp, tv, wall_art, bottle, bench_seat,
                    HIP_ARMCHAIR, HIP_OFFICE_CHAIR, HIP_SIDE_CHAIR, hip_stool, sofa_hips)

# People anchors (b.anchor) are written to manifest.json for the game:
#   seat   hips on the seat surface      stand  free standing spot
#   browse facing a shelf or display     staff  working spot (faces customers)
# The tag is a hint only ("desk", "queue", ...). Queue spots are listed front
# of the queue first.

D = 8.0
H = 3.7
WALL = 0.1
BACK = 7.85
CEIL = H - 0.04   # underside of the ceiling finish


# Small or hidden details reuse a nearby material so each room stays around
# 20 materials (= 20 instanced meshes in the game).
ROOM_ALIAS = {
    "bark": "metal_black", "soil": "metal_black", "rubber": "metal_black",
    "pot_dark": "metal_black", "metal_frame": "metal_black", "plastic_dark": "screen_bezel",
    "trim_black": "screen_bezel", "pot_white": "ceramic", "chrome": "metal_brushed",
    "paint_navy": "fabric_blue", "tile_white": "ceramic", "paint_terracotta": "fabric_terracotta",
    "carpet_warm": "rug", "plant_dark": "plant",
}


def shell(b, W, floor="carpet", wall="paint_white", back=None, ceiling="paint_white",
          skirting="paint_charcoal", side_walls=True):
    b.alias.update(ROOM_ALIAS)
    x0, x1 = (WALL, W - WALL) if side_walls else (0.0, W)
    b.box(floor, x0, 0, 0, x1, BACK, 0.01, bevel=0)
    b.box(back or wall, 0, BACK, 0, W, D, H, bevel=0)
    if side_walls:
        b.box(wall, 0, 0, 0, WALL, BACK, H, bevel=0.012, axes="z")
        b.box(wall, W - WALL, 0, 0, W, BACK, H, bevel=0.012, axes="z")
    b.box(ceiling, x0, 0, CEIL, x1, BACK, H, bevel=0)
    if skirting:
        b.box(skirting, x0, BACK - 0.015, 0.01, x1, BACK, 0.09, bevel=0.003, axes="x")
        if side_walls:
            b.box(skirting, WALL, 0.0, 0.01, WALL + 0.015, BACK - 0.015, 0.09, bevel=0.003, axes="y")
            b.box(skirting, W - WALL - 0.015, 0.0, 0.01, W - WALL, BACK - 0.015, 0.09, bevel=0.003, axes="y")


def panel_grid(b, xs, ys, w=1.2, d=0.6, mat="EMIT_ceiling"):
    for x in xs:
        for y in ys:
            ceiling_panel(b, x, y, w, d, z=CEIL, mat=mat)


def linear_light(b, x0, x1, y, z=CEIL, mat="EMIT_ceiling", housing="metal_frame", w=0.08):
    b.box(housing, x0, y - w / 2 - 0.01, z - 0.03, x1, y + w / 2 + 0.01, z, bevel=0.004)
    b.box(mat, x0 + 0.01, y - w / 2, z - 0.036, x1 - 0.01, y + w / 2, z - 0.03, bevel=0)


def hung_linear(b, x, y, length, drop, along="x", mat="EMIT_ceiling", housing="metal_black"):
    zb = CEIL - drop
    if along == "x":
        x0, x1, y0, y1 = x - length / 2, x + length / 2, y - 0.04, y + 0.04
        ends = [(x0 + 0.1, y), (x1 - 0.1, y)]
    else:
        x0, x1, y0, y1 = x - 0.04, x + 0.04, y - length / 2, y + length / 2
        ends = [(x, y0 + 0.1), (x, y1 - 0.1)]
    b.box(housing, x0, y0, zb, x1, y1, zb + 0.06, bevel=0.01)
    b.box(mat, x0 + 0.01, y0 + 0.01, zb - 0.006, x1 - 0.01, y1 - 0.01, zb, bevel=0)
    for (ex, ey) in ends:
        b.rod("metal_black", (ex, ey, zb + 0.06), (ex, ey, CEIL), 0.003, n=4, caps=False)


# =====================================================================
# Office (6 tiles)
# =====================================================================
def office(b):
    W = 12.0
    shell(b, W, floor="carpet")
    # feature wall behind the open-plan area
    b.box("paint_teal", WALL, BACK - 0.02, 0.09, 8.15, BACK, CEIL, bevel=0)
    for i in range(7):
        x = 0.9 + i * 0.36
        b.box("oak", x, BACK - 0.05, 1.05, x + 0.2, BACK - 0.02, 3.1, bevel=0.006, axes="z")

    # --- six desks: bench of 3 x 2, back to back --------------------------
    for i in range(3):
        cx = 1.75 + i * 1.5
        with b.at(cx, 3.225, 0, rz=180):
            desk(b, 1.48, 0.75, top="oak")
        with b.at(cx, 3.975, 0):
            desk(b, 1.48, 0.75, top="oak")
        with b.at(cx, 3.47, 0):
            monitor(b, 0.62, 0.37, z=0.95)
        with b.at(cx, 3.73, 0, rz=180):
            monitor(b, 0.62, 0.37, z=0.95)
        with b.at(cx, 3.05, 0.74):
            keyboard(b)
        with b.at(cx, 4.15, 0.74, rz=180):
            keyboard(b)
        # back row faces the camera; the front row has to face the back wall
        with b.at(cx - 0.05 * (i - 1), 4.8, 0, rz=-6 * (i - 1)):
            office_chair(b, fabric="fabric_charcoal")
            b.anchor("seat", *HIP_OFFICE_CHAIR, tag="desk")
        with b.at(cx + 0.05 * (i - 1), 2.42, 0, rz=180 + 8 * (i - 1)):
            office_chair(b, fabric="fabric_charcoal")
            b.anchor("seat", *HIP_OFFICE_CHAIR, tag="desk")
    b.box("fabric_green", 1.02, 3.585, 0.74, 5.48, 3.615, 1.14, bevel=0.012)

    # --- storage along the back wall ----------------------------------------
    with b.at(3.25, BACK - 0.24, 0):
        cabinet(b, 4.3, 0.45, 0.72, body="oak", top="plastic_white", doors=6, handle="metal_black")
    with b.at(1.7, BACK - 0.25, 0.72):
        plant(b, h=0.55, pot_r=0.11, style="bush")
    with b.at(4.6, BACK - 0.25, 0.72):
        plant(b, h=0.6, pot_r=0.1, style="blades", leaf="plant_dark")
    with b.at(6.85, BACK - 0.3, 0):
        cabinet(b, 1.9, 0.55, 2.1, body="plastic_white", doors=4, handle="metal_black")
    with b.at(0.55, 7.25, 0):
        plant(b, h=1.7, pot_r=0.24, style="ficus")
    with b.at(7.75, 3.0, 0):
        plant(b, h=1.25, pot_r=0.2, pot="pot_dark", style="blades")
    # breakout nook at the front
    b.box("rug", 5.75, 0.7, 0.01, 7.95, 2.6, 0.02, bevel=0.005)
    for (x, rz) in ((6.3, 15), (7.45, -15)):
        with b.at(x, 2.0, 0, rz=rz):
            armchair(b, fabric="fabric_mustard")
            b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(6.88, 1.25, 0):
        round_table(b, r=0.3, h=0.45, top="oak")
    with b.at(0.55, 0.9, 0):
        plant(b, h=1.1, pot_r=0.18, pot="pot_white", style="bush")

    # whiteboard on the left wall and a water cooler by the glass partition
    b.box("metal_brushed", WALL, 5.05, 0.95, WALL + 0.03, 6.75, 2.05, bevel=0.006)
    b.box("plastic_white", WALL + 0.03, 5.09, 0.99, WALL + 0.036, 6.71, 2.01, bevel=0)
    for (y0, y1, z, mat) in ((5.3, 6.15, 1.8, "fabric_blue"), (5.3, 5.85, 1.7, "fabric_blue"),
                             (5.3, 6.4, 1.56, "paint_teal"), (5.3, 6.0, 1.46, "paint_teal"),
                             (5.7, 6.5, 1.2, "fabric_green")):
        b.box(mat, WALL + 0.036, y0, z, WALL + 0.039, y1, z + 0.025, bevel=0)
    b.box("metal_brushed", WALL + 0.03, 5.5, 0.93, WALL + 0.085, 6.3, 0.95, bevel=0.004)
    with b.at(7.92, 5.4, 0, rz=-90):   # front faces -X
        b.box("plastic_white", -0.16, -0.16, 0.0, 0.16, 0.16, 0.98, bevel=0.02, seg=2)
        b.box("screen_bezel", -0.11, -0.165, 0.66, 0.11, -0.12, 0.8, bevel=0.008)
        b.box("metal_brushed", -0.07, -0.19, 0.76, 0.07, -0.15, 0.785, bevel=0.005)
        b.cyl("GLASS_partition", 0, 0, 0.98, 0.135, 0.38, n=12, bevel=0.03, seg=1)

    # people: the whiteboard, the water cooler and the front window
    b.anchor("stand", 0.6, 5.9, 0, facing=-90, tag="whiteboard")
    b.anchor("stand", 7.4, 5.4, 0, facing=90, tag="water_cooler")
    b.anchor("stand", 3.3, 0.9, 0, facing=0, tag="window")

    # --- glass partition to the meeting room --------------------------------
    gx = 8.2
    posts = [0.03, 1.3, 2.35, 4.2, 6.05, BACK]
    for y in posts:
        b.box("metal_frame", gx - 0.025, y - 0.03, 0.01, gx + 0.025, min(BACK, y + 0.03), CEIL, bevel=0.006)
    b.box("metal_frame", gx - 0.03, 0.0, CEIL - 0.06, gx + 0.03, BACK, CEIL, bevel=0.006)
    for y0, y1 in zip(posts[:-1], posts[1:]):
        if abs(y0 - 1.3) < 1e-6:  # the door
            b.box("GLASS_partition", gx - 0.006, y0 + 0.04, 0.02, gx + 0.006, y1 - 0.04, 2.3, bevel=0)
            b.box("metal_frame", gx - 0.02, y0 + 0.03, 2.3, gx + 0.02, y1 - 0.03, 2.36, bevel=0.004)
            b.box("GLASS_partition", gx - 0.006, y0 + 0.03, 2.36, gx + 0.006, y1 - 0.03, CEIL - 0.06, bevel=0)
            b.box("metal_brushed", gx - 0.05, y1 - 0.16, 0.8, gx + 0.05, y1 - 0.13, 1.6, bevel=0.008)
        else:
            b.box("GLASS_partition", gx - 0.006, y0 + 0.03, 0.01, gx + 0.006, y1 - 0.03, CEIL - 0.06, bevel=0)
            b.box("plastic_white", gx - 0.008, y0 + 0.03, 1.12, gx + 0.008, y1 - 0.03, 1.2, bevel=0)

    # --- meeting room ---------------------------------------------------------
    b.box("carpet_warm", 8.55, 1.7, 0.01, 11.65, 6.1, 0.02, bevel=0.005)
    mx, my = 10.05, 3.9
    with b.at(mx, my, 0):
        dining_table(b, w=1.1, d=2.6, h=0.74, top="oak_light", frame="metal_black")
    for k in range(3):
        y = my - 0.85 + k * 0.85
        with b.at(mx - 0.82, y, 0, rz=90):
            side_chair(b, seat="fabric_blue")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
        with b.at(mx + 0.82, y, 0, rz=-90):
            side_chair(b, seat="fabric_blue")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    with b.at(mx, BACK, 0):
        tv(b, 1.7, 0.96, z=1.15)
    hung_linear(b, mx, my, 2.2, 1.0, along="y", mat="EMIT_ceiling")
    with b.at(W - WALL, 3.9, 0, rz=-90):
        wall_art(b, 1.2, 0.8, z=1.4, art="paint_navy", art2="fabric_mustard")
    with b.at(11.45, 7.3, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus")

    # --- lighting ---------------------------------------------------------------
    panel_grid(b, [1.5, 3.5, 5.5, 7.3], [1.6, 3.8, 6.0])
    ceiling_panel(b, mx, 1.2, 1.2, 0.6, z=CEIL)
    ceiling_panel(b, mx, 6.6, 1.2, 0.6, z=CEIL)


# =====================================================================
# Apartment (8 tiles)
# =====================================================================
def apartment(b):
    W = 16.0
    shell(b, W, floor="wood_floor", wall="paint_warm", skirting="plastic_white")

    # --- living area (x 0.1 - 6.5) ---------------------------------------
    b.box("rug", 1.2, 3.0, 0.01, 5.3, 6.9, 0.022, bevel=0.006)
    b.box("oak", 1.3, BACK - 0.05, 0.09, 5.1, BACK, 2.75, bevel=0.01)
    for i in range(1, 8):
        x = 1.3 + i * 3.8 / 8
        b.box("walnut", x - 0.006, BACK - 0.052, 0.09, x + 0.006, BACK - 0.045, 2.75, bevel=0)
    with b.at(3.2, BACK - 0.05, 0):
        tv(b, 1.75, 0.98, z=1.15)
    with b.at(3.2, BACK - 0.27, 0):
        cabinet(b, 2.8, 0.42, 0.46, body="walnut", doors=4, handle="metal_black")
    with b.at(3.2, 3.85, 0, rz=180):    # faces the TV, so sitters face the back wall
        sofa(b, 2.5, 0.95, fabric="fabric_grey", legs="walnut")
        for hip in sofa_hips(2.5, 0.95, 3):
            b.anchor("seat", *hip, tag="sofa")
    b.box("fabric_mustard", 2.0, 3.45, 0.56, 2.42, 3.6, 0.92, bevel=0.05, seg=2)
    b.box("fabric_terracotta", 3.98, 3.45, 0.56, 4.4, 3.6, 0.92, bevel=0.05, seg=2)
    with b.at(3.2, 5.45, 0):
        coffee_table(b, 1.2, 0.65)
    with b.at(5.55, 5.3, 0, rz=-90):
        armchair(b, fabric="fabric_mustard")
    with b.at(0.65, 4.4, 0):
        floor_lamp(b)
    with b.at(0.6, 7.25, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus")
    with b.at(WALL, 4.4, 0, rz=90):
        wall_art(b, 1.1, 0.75, z=1.35, art="paint_teal", art2="paint_terracotta")

    # --- kitchen (x 6.5 - 10.8) ----------------------------------------------
    kx0, kx1 = 6.7, 9.5
    with b.at((kx0 + kx1) / 2, BACK - 0.3, 0):
        cabinet(b, kx1 - kx0, 0.6, 0.9, body="plastic_white", top="marble", doors=4, handle="metal_brushed")
    b.box("tile_white", kx0, BACK - 0.012, 0.9, kx1, BACK, 1.5, bevel=0)
    for i in range(3):
        x = kx0 + 0.9 + i * 0.6 + 0.6
        b.box("plastic_white", x - 0.6 + 0.003, BACK - 0.36, 1.5, x - 0.003, BACK, 2.3, bevel=0.006)
    b.box("plastic_white", kx0 + 1.5 - 0.6, BACK - 0.36, 1.5, kx0 + 1.5 - 0.003, BACK, 2.3, bevel=0.006)
    b.box("EMIT_warm", kx0 + 0.9, BACK - 0.33, 1.49, kx1 - 0.02, BACK - 0.3, 1.5, bevel=0)
    b.box("metal_brushed", kx0 + 0.1, BACK - 0.5, 1.62, kx0 + 0.8, BACK, 1.78, bevel=0.01)
    b.box("metal_brushed", kx0 + 0.3, BACK - 0.3, 1.78, kx0 + 0.6, BACK, 2.3, bevel=0.006)
    b.box("trim_black", kx0 + 0.12, BACK - 0.5, 0.9, kx0 + 0.78, BACK - 0.1, 0.905, bevel=0)
    b.box("metal_brushed", 8.3, BACK - 0.5, 0.9, 8.85, BACK - 0.12, 0.905, bevel=0)
    b.rod("chrome", (8.575, BACK - 0.08, 0.9), (8.575, BACK - 0.08, 1.2), 0.012, n=6)
    b.rod("chrome", (8.575, BACK - 0.08, 1.2), (8.575, BACK - 0.3, 1.2), 0.012, n=6)
    b.box("metal_brushed", 9.55, BACK - 0.68, 0.0, 10.45, BACK, 2.2, bevel=0.02, seg=2)
    b.box("metal_dark", 9.997, BACK - 0.7, 0.05, 10.003, BACK - 0.68, 2.15, bevel=0)
    for x in (9.95, 10.05):
        b.box("chrome", x - 0.01, BACK - 0.73, 0.9, x + 0.01, BACK - 0.7, 1.5, bevel=0.004)
    # island
    b.box("walnut", 7.25, 4.8, 0.0, 9.75, 5.45, 0.88, bevel=0.012)
    b.box("marble", 7.15, 4.45, 0.88, 9.85, 5.5, 0.92, bevel=0.01, seg=2)
    for x in (7.75, 8.5, 9.25):
        with b.at(x, 4.05, 0, rz=180):
            bar_stool(b, seat="leather_tan", h=0.66)
        with b.at(x, 4.97, 0):
            pendant(b, drop=1.25, ceiling=CEIL, shade="brass", style="globe", r=0.15)
    with b.at(7.6, 5.2, 0.92):
        plant(b, h=0.4, pot_r=0.08, style="bush", pot="ceramic")
    # dining table in front of the kitchen
    dx, dy = 8.5, 2.25
    with b.at(dx, dy, 0):
        dining_table(b, 1.6, 0.9, top="oak", frame="metal_black")
    for sx in (-0.4, 0.4):
        with b.at(dx + sx, dy - 0.65, 0, rz=180):
            side_chair(b, seat="fabric_cream", wood="walnut")
        with b.at(dx + sx, dy + 0.65, 0):
            side_chair(b, seat="fabric_cream", wood="walnut")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="dining")
    b.cyl("ceramic", dx, dy, 0.75, 0.12, 0.02, n=12)
    with b.at(dx, dy, 0.77):
        plant(b, h=0.3, pot_r=0.06, style="bush", pot="ceramic")
    with b.at(dx, dy, 0):
        pendant(b, drop=1.3, ceiling=CEIL, shade="metal_black", style="cone", r=0.22)
    # kitchen: prepping at the island (faces the camera) and cooking at the hob
    b.anchor("stand", 8.4, 5.8, 0, facing=0, tag="kitchen")
    b.anchor("stand", 7.15, 7.0, 0, facing=180, tag="kitchen")
    b.anchor("stand", 4.4, 1.0, 0, facing=0, tag="window")

    # --- partition -----------------------------------------------------------
    b.box("paint_warm", 10.8, 2.1, 0.0, 10.92, BACK, H - 0.0, bevel=0.012, axes="z")
    b.box("plastic_white", 10.78, 2.1, 0.01, 10.8, BACK, 0.09, bevel=0)
    b.box("plastic_white", 10.92, 2.1, 0.01, 10.94, BACK, 0.09, bevel=0)

    # --- bedroom (x 10.9 - 15.9) --------------------------------------------
    b.box("rug_blue", 11.2, 4.6, 0.01, 14.6, 7.7, 0.022, bevel=0.006)
    bx = 12.9
    b.box("fabric_blue", bx - 1.3, BACK - 0.1, 0.25, bx + 1.3, BACK, 1.35, bevel=0.03, seg=2)
    b.box("walnut", bx - 0.98, 5.5, 0.1, bx + 0.98, BACK - 0.1, 0.32, bevel=0.015)
    for sx in (-1, 1):
        for y in (5.6, BACK - 0.2):
            b.box("walnut", bx + sx * 0.9 - 0.04, y - 0.04, 0, bx + sx * 0.9 + 0.04, y + 0.04, 0.1, bevel=0)
    b.box("bedding", bx - 0.92, 5.56, 0.32, bx + 0.92, BACK - 0.14, 0.56, bevel=0.05, seg=2)
    b.box("fabric_cream", bx - 0.95, 5.5, 0.4, bx + 0.95, 6.95, 0.62, bevel=0.05, seg=2)
    b.box("fabric_mustard", bx - 0.97, 5.75, 0.6, bx + 0.97, 6.2, 0.635, bevel=0.012)
    for sx in (-1, 1):
        b.box("bedding", bx + sx * 0.45 - 0.38, 7.15, 0.55, bx + sx * 0.45 + 0.38, BACK - 0.16, 0.74,
              bevel=0.07, seg=2)
        nx = bx + sx * 1.3
        with b.at(nx, BACK - 0.25, 0):
            cabinet(b, 0.5, 0.4, 0.5, body="walnut", doors=1, handle="brass")
        with b.at(nx, BACK - 0.25, 0.5):
            table_lamp(b)
    with b.at(15.2, BACK - 0.31, 0):
        cabinet(b, 1.25, 0.6, 2.4, body="oak", doors=2, handle="metal_black")
    with b.at(15.4, 1.0, 0):
        plant(b, h=1.1, pot_r=0.18, style="blades", pot="pot_dark")
    with b.at(bx, BACK - 0.1, 0):
        wall_art(b, 1.3, 0.7, z=1.6, art="fabric_mustard", art2="fabric_blue")
    with b.at(bx, 5.15, 0):
        bench_seat(b, w=1.5, d=0.4, top="fabric_blue", frame="walnut", h=0.46)
    with b.at(11.6, 2.4, 0, rz=-35):
        armchair(b, fabric="fabric_terracotta")
    # extra spots: lounge chairs, the bench at the foot of the bed, bedroom window
    with b.at(5.55, 5.3, 0, rz=-90):
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(11.6, 2.4, 0, rz=-35):
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(bx, 5.15, 0):
        b.anchor("seat", *hip_stool(0.46), tag="bench")
    b.anchor("stand", 14.0, 1.1, 0, facing=0, tag="window")
    with b.at(12.3, 1.85, 0):
        round_table(b, r=0.22, h=0.5, top="walnut")
    with b.at(0.6, 1.3, 0):
        plant(b, h=1.2, pot_r=0.2, style="bush", pot="ceramic")

    # --- lighting ---------------------------------------------------------------
    for x in (1.6, 4.8, 7.2, 9.6, 12.0, 14.6):
        for y in (1.8, 5.2):
            if 6.6 < x < 10.5 and y > 4:
                continue
            downlight(b, x, y, z=CEIL)
    with b.at(bx, 4.2, 0):
        pendant(b, drop=0.6, ceiling=CEIL, shade="fabric_cream", style="drum", r=0.32)


# =====================================================================
# Cafe (4 tiles)
# =====================================================================
def cafe(b):
    W = 8.0
    shell(b, W, floor="terrazzo", wall="paint_white")
    b.box("paint_green", WALL, BACK - 0.02, 0.09, 5.75, BACK, CEIL, bevel=0)

    # back bar
    with b.at(2.9, BACK - 0.3, 0):
        cabinet(b, 4.8, 0.55, 0.9, body="walnut", top="marble", doors=6, handle="brass")
    for z in (1.3, 1.62):
        b.box("oak", 0.5, BACK - 0.27, z, 5.3, BACK - 0.02, z + 0.03, bevel=0.006)
        for i in range(9):
            x = 0.75 + i * 0.52
            if z < 1.4:
                b.cyl("ceramic", x, BACK - 0.14, z + 0.03, 0.045, 0.08, n=8)
                b.cyl("ceramic", x + 0.12, BACK - 0.14, z + 0.03, 0.045, 0.08, n=8)
            else:
                b.cyl("bottle_clear" if i % 2 else "pot_dark", x + 0.05, BACK - 0.14, z + 0.03, 0.06, 0.2, n=8)
    for i in range(4):
        x = 3.7 + i * 0.12
        b.cyl("ceramic", x, BACK - 0.25, 0.9, 0.04, 0.07, n=8)
    b.cyl("metal_black", 1.1, BACK - 0.3, 0.9, 0.08, 0.32, n=10)
    b.cyl("GLASS_case", 1.1, BACK - 0.3, 1.22, 0.09, 0.18, n=10, r2=0.06)

    # menu board (lightbox)
    b.box("metal_black", 0.9, BACK - 0.04, 2.0, 4.9, BACK, 3.05, bevel=0.008)
    b.box("EMIT_sign", 0.95, BACK - 0.05, 2.05, 4.85, BACK - 0.04, 3.0, bevel=0)
    b.text("plaster_dark", "MENU", 2.9, BACK - 0.053, 2.86, 0.15)
    rng = b.rng
    for c in range(3):
        for r in range(5):
            x0 = 1.15 + c * 1.27
            wl = rng.uniform(0.55, 0.95)
            z = 2.68 - r * 0.12
            b.box("plaster_dark", x0, BACK - 0.056, z, x0 + wl, BACK - 0.05, z + 0.035, bevel=0)
            b.box("plaster_dark", x0 + 0.98, BACK - 0.056, z, x0 + 1.12, BACK - 0.05, z + 0.035, bevel=0)

    # counter with fluted oak front
    b.box("walnut", 0.5, 5.55, 0.0, 5.5, 6.2, 1.0, bevel=0.01)
    n = 22
    for i in range(n):
        x0 = 0.52 + i * (4.96 / n)
        b.box("oak", x0 + 0.01, 5.5, 0.08, x0 + 4.96 / n - 0.01, 5.56, 0.98, bevel=0.012, axes="z")
    b.box("metal_black", 0.5, 5.52, 0.0, 5.5, 5.6, 0.08, bevel=0)
    b.box("marble", 0.42, 5.42, 1.0, 5.58, 6.26, 1.045, bevel=0.012, seg=2)

    # espresso machine (faces the guests)
    ex, ey, ez = 1.45, 5.9, 1.045
    b.box("metal_brushed", ex - 0.42, ey - 0.25, ez + 0.06, ex + 0.42, ey + 0.25, ez + 0.5, bevel=0.03, seg=2)
    b.box("metal_black", ex - 0.44, ey - 0.27, ez, ex + 0.44, ey + 0.27, ez + 0.06, bevel=0.01)
    b.box("metal_black", ex - 0.42, ey - 0.27, ez + 0.06, ex + 0.42, ey - 0.15, ez + 0.1, bevel=0.005)
    b.box("chrome", ex - 0.4, ey - 0.2, ez + 0.5, ex + 0.4, ey + 0.2, ez + 0.52, bevel=0.005)
    for gx in (-0.2, 0.2):
        b.cyl("chrome", ex + gx, ey - 0.26, ez + 0.3, 0.05, 0.08, n=10)
        b.cyl("chrome", ex + gx, ey - 0.3, ez + 0.24, 0.035, 0.06, n=8)
        b.rod("metal_black", (ex + gx, ey - 0.3, ez + 0.25), (ex + gx, ey - 0.46, ez + 0.25), 0.012, n=6)
        b.cyl("ceramic", ex + gx, ey - 0.3, ez + 0.1, 0.035, 0.06, n=8)
    for i in range(5):
        b.cyl("ceramic", ex - 0.3 + i * 0.15, ey, ez + 0.52, 0.04, 0.07, n=8)
    b.rod("chrome", (ex + 0.38, ey - 0.27, ez + 0.36), (ex + 0.45, ey - 0.38, ez + 0.2), 0.008, n=6)

    # POS
    with b.at(2.85, 5.95, ez, rz=180):
        b.box("screen_bezel", -0.16, -0.02, 0.12, 0.16, 0.02, 0.34, bevel=0.005)
        b.box("EMIT_screen", -0.145, -0.024, 0.135, 0.145, -0.019, 0.325, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.14, bevel=0.004)

    # pastry case
    cx0, cx1 = 3.55, 5.25
    b.box("metal_black", cx0, 5.55, ez, cx1, 6.15, ez + 0.06, bevel=0.005)
    b.box("GLASS_case", cx0, 5.55, ez + 0.06, cx1, 6.15, ez + 0.44, bevel=0.004)
    b.box("metal_black", cx0, 5.55, ez + 0.44, cx1, 6.15, ez + 0.46, bevel=0.004)
    b.box("chrome", cx0 + 0.02, 5.6, ez + 0.24, cx1 - 0.02, 6.1, ez + 0.25, bevel=0)
    for i in range(6):
        x = cx0 + 0.18 + i * 0.27
        b.sphere("food", x, 5.85, ez + 0.1, 0.07, u=8, v=5, scale=(1.2, 1, 0.6))
        b.sphere("food", x + 0.08, 5.85, ez + 0.29, 0.06, u=8, v=5, scale=(1.3, 1, 0.5))

    # neon + shelf on the right
    b.text("EMIT_sign_amber", "COFFEE", 6.85, BACK - 0.03, 2.75, 0.36, depth=0.02)
    b.box("oak", 6.0, BACK - 0.25, 1.55, 7.7, BACK - 0.02, 1.58, bevel=0.006)
    for i in range(5):
        x = 6.2 + i * 0.33
        mat = ("prod_red", "fabric_mustard", "prod_white", "paint_green", "prod_red")[i]
        b.box(mat, x - 0.08, BACK - 0.2, 1.58, x + 0.08, BACK - 0.08, 1.85, bevel=0.01)
    b.box("oak", 5.9, BACK - 0.5, 0.0, 7.8, BACK - 0.05, 0.45, bevel=0.02)
    b.box("fabric_green", 5.95, BACK - 0.48, 0.45, 7.75, BACK - 0.08, 0.53, bevel=0.03, seg=2)
    b.box("fabric_green", 5.95, BACK - 0.16, 0.53, 7.75, BACK - 0.05, 1.0, bevel=0.03, seg=2)

    # tables and stools (stools 0.65 m out so a sitter's feet clear the pedestal)
    for (tx, ty) in ((1.55, 2.3), (4.0, 2.95), (6.45, 2.3)):
        with b.at(tx, ty, 0):
            round_table(b, r=0.36, top="marble")
        for sx in (-1, 1):
            with b.at(tx + sx * 0.65, ty + 0.05 * sx, 0):
                low_stool(b, seat="oak", h=0.46)
                b.anchor("seat", *hip_stool(0.46), facing=-90 * sx, tag="table")
    # two small tables in front of the banquette; sitters face the camera
    for x in (6.4, 7.3):
        with b.at(x, 6.8, 0):
            round_table(b, r=0.3, top="marble")
        b.anchor("seat", x, BACK - 0.31, 0.53, facing=0, tag="table")
    # barista next to the till (offset so the customer doesn't hide them from
    # the front camera), and a queue: at the till, then along the pastry case
    b.anchor("staff", 2.2, 6.62, 0, facing=0, tag="counter")
    b.anchor("stand", 2.85, 5.1, 0, facing=180, tag="queue")
    b.anchor("stand", 3.65, 5.05, 0, facing=-90, tag="queue")
    with b.at(0.5, 1.0, 0):
        plant(b, h=1.3, pot_r=0.2, style="ficus", pot="pot_dark")

    # lights
    for x in (1.35, 2.95, 4.55):
        with b.at(x, 5.85, 0):
            pendant(b, drop=1.05, ceiling=CEIL, shade="metal_black", style="cone", r=0.17)
    for x in (1.5, 4.0, 6.5):
        for y in (1.6, 3.6):
            downlight(b, x, y, z=CEIL)


# =====================================================================
# Restaurant (8 tiles)
# =====================================================================
def restaurant(b):
    W = 16.0
    shell(b, W, floor="wood_floor_dark", wall="paint_warm", ceiling="paint_charcoal", skirting="wood_dark")
    # warm cove washing the panelled back wall + downlights along it
    b.box("wood_dark", 5.45, BACK - 0.22, CEIL - 0.12, W - WALL, BACK, CEIL, bevel=0.008, axes="x")
    b.box("EMIT_warm", 5.5, BACK - 0.2, CEIL - 0.128, W - WALL - 0.05, BACK - 0.08, CEIL - 0.12, bevel=0)
    for x in (6.5, 8.6, 10.7, 12.8, 14.9):
        downlight(b, x, 6.7, z=CEIL, r=0.06, trim="brass")

    # --- bar ---------------------------------------------------------------
    with b.at(2.65, BACK - 0.3, 0):
        cabinet(b, 4.5, 0.55, 0.95, body="wood_dark", top="stone_dark", doors=6, handle="brass")
    b.box("wood_dark", 0.45, BACK - 0.3, 1.05, 4.85, BACK, 1.1, bevel=0.006)
    b.box("wood_dark", 0.45, BACK - 0.3, 2.9, 4.85, BACK, 3.0, bevel=0.008)
    for x in (0.45, 4.75):
        b.box("wood_dark", x, BACK - 0.3, 1.05, x + 0.1, BACK, 3.0, bevel=0.008)
    b.box("EMIT_shelf", 0.55, BACK - 0.015, 1.1, 4.75, BACK, 2.9, bevel=0)
    rng = b.rng
    mats = ("bottle_green", "bottle_amber", "bottle_clear")
    for z in (1.1, 1.55, 2.05, 2.5):
        if z > 1.2:
            b.box("brass", 0.55, BACK - 0.28, z - 0.02, 4.75, BACK - 0.015, z, bevel=0.004)
        for i in range(9):
            x = 0.8 + i * 0.44 + rng.uniform(-0.05, 0.05)
            bottle(b, x, BACK - 0.14, z, mats[rng.randrange(3)], h=rng.uniform(0.26, 0.34), r=0.038)
    b.box("wood_dark", 0.6, 5.55, 0.0, 4.8, 6.1, 1.06, bevel=0.012)
    for i in range(7):
        x0 = 0.6 + i * 0.6
        b.box("walnut", x0 + 0.03, 5.5, 0.12, x0 + 0.57, 5.56, 0.98, bevel=0.012)
    b.box("marble", 0.52, 5.42, 1.06, 4.88, 6.18, 1.1, bevel=0.012, seg=2)
    b.rod("brass", (0.65, 5.35, 0.22), (4.75, 5.35, 0.22), 0.022, n=8)
    for x in (0.9, 2.7, 4.5):
        b.rod("brass", (x, 5.35, 0.22), (x, 5.5, 0.22), 0.012, n=6)
        b.rod("brass", (x, 5.35, 0.0), (x, 5.35, 0.22), 0.012, n=6)
    for x in (1.15, 2.2, 3.25, 4.3):
        with b.at(x, 4.92, 0, rz=180):
            bar_stool(b, seat="leather_black", frame="brass", h=0.78)
    for x in (1.4, 2.7, 4.0):
        with b.at(x, 5.8, 0):
            pendant(b, drop=1.0, ceiling=CEIL, shade="brass", style="globe", r=0.16)

    # --- dining: panelled wall + banquette ------------------------------------
    x0, x1 = 5.45, 15.9
    n = 16
    pw = (x1 - x0) / n
    for i in range(n):
        b.box("walnut", x0 + i * pw + 0.006, BACK - 0.03, 1.2, x0 + (i + 1) * pw - 0.006, BACK, CEIL,
              bevel=0.006, axes="z")
    bx0, bx1 = 5.8, 15.6
    b.box("wood_dark", bx0, BACK - 0.65, 0.0, bx1, BACK, 0.42, bevel=0.012)
    seg = 4
    sw = (bx1 - bx0) / seg
    for i in range(seg):
        b.box("velvet_green", bx0 + i * sw + 0.01, BACK - 0.7, 0.42, bx0 + (i + 1) * sw - 0.01, BACK - 0.1, 0.53,
              bevel=0.04, seg=2)
    nb = 16
    cw = (bx1 - bx0) / nb
    for i in range(nb):
        with b.at(bx0 + (i + 0.5) * cw, BACK - 0.14, 0.55, rx=-8):
            b.box("velvet_green", -cw / 2 + 0.012, -0.07, 0.0, cw / 2 - 0.012, 0.07, 0.62, bevel=0.05)
    b.box("wood_dark", bx0, BACK - 0.2, 1.15, bx1, BACK, 1.2, bevel=0.008)
    for x in (7.0, 10.7, 14.4):
        b.box("brass", x - 0.07, BACK - 0.04, 1.95, x + 0.07, BACK - 0.03, 2.25, bevel=0.004)
        b.cyl("EMIT_warm", x, BACK - 0.12, 1.98, 0.07, 0.24, n=12, r2=0.06)
        b.box("brass", x - 0.012, BACK - 0.1, 2.1, x + 0.012, BACK - 0.03, 2.12, bevel=0)

    # four tables for four
    tables = []
    for x in (8.3, 13.1):
        y = 6.62
        tables.append((x, y))
        with b.at(x, y, 0):
            dining_table(b, 1.3, 0.8, top="walnut", frame="brass")
        for sx in (-1, 1):
            # banquette side faces the camera; the chair side has to face the wall
            b.anchor("seat", x + sx * 0.33, BACK - 0.36, 0.53, facing=0, tag="table")
            with b.at(x + sx * 0.33, 5.86, 0, rz=180):
                side_chair(b, seat="leather_tan", frame="metal_black", wood="wood_dark")
                b.anchor("seat", *HIP_SIDE_CHAIR, tag="table")
    for x in (8.3, 13.1):
        y = 3.3
        tables.append((x, y))
        with b.at(x, y, 0):
            dining_table(b, 0.8, 1.3, top="walnut", frame="brass")
        for sy in (-1, 1):
            with b.at(x - 0.62, y + sy * 0.33, 0, rz=90):
                side_chair(b, seat="leather_tan", wood="wood_dark")
                b.anchor("seat", *HIP_SIDE_CHAIR, tag="table")
            with b.at(x + 0.62, y + sy * 0.33, 0, rz=-90):
                side_chair(b, seat="leather_tan", wood="wood_dark")
                b.anchor("seat", *HIP_SIDE_CHAIR, tag="table")
    for (x, y) in tables:
        b.cyl("bottle_clear", x + 0.12, y, 0.75, 0.035, 0.1, n=8)
        b.cyl("EMIT_warm", x - 0.1, y, 0.75, 0.03, 0.05, n=8)
        with b.at(x, y, 0):
            pendant(b, drop=1.45, ceiling=CEIL, shade="brass", style="drum", r=0.22)

    with b.at(10.7, 4.9, 0):
        plant(b, h=1.7, pot_r=0.25, style="ficus", pot="pot_dark")
    with b.at(5.25, 3.0, 0, rz=90):
        planter_box(b, 2.0, 0.4, h=0.7, box="wood_dark", leaf="plant_dark", n=3)
    with b.at(15.4, 1.0, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="pot_dark")
    # host stand by the entrance side
    b.box("wood_dark", 0.7, 1.0, 0.0, 1.4, 1.45, 1.05, bevel=0.015)
    b.box("brass", 0.68, 0.98, 1.05, 1.42, 1.47, 1.08, bevel=0.006)
    b.cyl("EMIT_warm", 1.25, 1.22, 1.08, 0.05, 0.12, n=10, r2=0.04)
    with b.at(0.5, 2.3, 0):
        plant(b, h=1.4, pot_r=0.22, style="ficus", pot="pot_dark")
    # staff: bartender behind the bar, a waiter on the floor, the host (extra)
    b.anchor("staff", 2.7, 6.65, 0, facing=0, tag="bar")
    b.anchor("staff", 8.3, 4.55, 0, facing=0, tag="floor")
    b.anchor("staff", 1.05, 1.78, 0, facing=0, tag="host")
    for x in (2.0, 6.0, 10.7, 14.5):
        downlight(b, x, 1.4, z=CEIL, r=0.06, trim="brass")
        downlight(b, x, 3.9, z=CEIL, r=0.06, trim="brass")


# =====================================================================
# Shop (4 tiles)
# =====================================================================
PRODUCT_MATS = ("prod_red", "prod_blue", "prod_yellow", "prod_green", "prod_white", "prod_pink")


def _products(b, x0, x1, z, depth, rng, front_y, facing=-1, hmax=0.34):
    x = x0 + 0.03
    while x < x1 - 0.12:
        w = rng.uniform(0.12, 0.3)
        if x + w > x1 - 0.03:
            break
        h = rng.uniform(0.14, hmax)
        mat = PRODUCT_MATS[rng.randrange(len(PRODUCT_MATS))]
        d = depth * rng.uniform(0.7, 0.95)
        if facing < 0:
            b.box(mat, x, front_y + 0.02, z, x + w, front_y + 0.02 + d, z + h, bevel=0.006, axes="z")
        else:
            b.box(mat, x, front_y - 0.02 - d, z, x + w, front_y - 0.02, z + h, bevel=0.006, axes="z")
        x += w + rng.uniform(0.02, 0.06)


def shop(b):
    W = 8.0
    shell(b, W, floor="stone_pale", wall="paint_white", skirting="plastic_white")
    rng = b.rng
    # back wall shelving
    sx0, sx1 = 0.35, 7.65
    b.box("oak_light", sx0, BACK - 0.02, 0.09, sx1, BACK, 2.45, bevel=0)
    nb = 6
    bw = (sx1 - sx0) / nb
    for i in range(nb + 1):
        x = sx0 + i * bw
        b.box("metal_frame", x - 0.02, BACK - 0.42, 0.0, x + 0.02, BACK - 0.02, 2.45, bevel=0.005)
    levels = (0.12, 0.6, 1.08, 1.56, 2.04)
    for z in levels:
        b.box("plastic_white", sx0, BACK - 0.42, z - 0.025, sx1, BACK - 0.02, z, bevel=0.006, axes="x")
        if z > 0.5:
            b.box("EMIT_ceiling", sx0, BACK - 0.42, z - 0.032, sx1, BACK - 0.39, z - 0.025, bevel=0)
        for i in range(nb):
            _products(b, sx0 + i * bw + 0.02, sx0 + (i + 1) * bw - 0.02, z, 0.36, rng, BACK - 0.42)
    b.text("EMIT_sign", "SHOP", W / 2, BACK - 0.04, 2.95, 0.5, depth=0.03)
    b.box("metal_black", 2.9, BACK - 0.012, 2.62, 5.1, BACK, 3.28, bevel=0)

    # left wall shelving (facing +X)
    with b.at(WALL, 4.0, 0, rz=90):
        ly0, ly1 = -2.6, 2.6
        b.box("oak_light", ly0, -0.02, 0.09, ly1, 0.0, 2.2, bevel=0)
        for i in range(4):
            x = ly0 + i * (ly1 - ly0) / 3
            b.box("metal_frame", x - 0.02, -0.38, 0.0, x + 0.02, -0.02, 2.2, bevel=0.005)
        for z in (0.12, 0.62, 1.12, 1.62):
            b.box("plastic_white", ly0, -0.38, z - 0.025, ly1, -0.02, z, bevel=0.006, axes="x")
            for i in range(3):
                x = ly0 + i * (ly1 - ly0) / 3
                _products(b, x + 0.03, x + (ly1 - ly0) / 3 - 0.03, z, 0.3, rng, -0.38, facing=-1, hmax=0.3)

    # central display table, two tiers
    b.box("plastic_white", 2.7, 3.2, 0.0, 5.3, 4.5, 0.1, bevel=0.01)
    b.box("oak_light", 2.6, 3.1, 0.62, 5.4, 4.6, 0.68, bevel=0.012, seg=2)
    for x in (2.75, 5.25):
        for y in (3.25, 4.45):
            b.box("metal_frame", x - 0.03, y - 0.03, 0.1, x + 0.03, y + 0.03, 0.62, bevel=0.005)
    b.box("oak_light", 3.3, 3.5, 0.68, 4.7, 4.2, 0.98, bevel=0.012, seg=2)
    for i in range(6):
        x = 2.75 + i * 0.42
        if 3.25 < x < 4.6:
            continue
        mat = PRODUCT_MATS[i % 6]
        for k in range(3):
            b.box(mat, x, 3.3, 0.68 + k * 0.06, x + 0.3, 3.62, 0.735 + k * 0.06, bevel=0.008)
        b.box(PRODUCT_MATS[(i + 2) % 6], x, 4.0, 0.68, x + 0.28, 4.4, 0.86, bevel=0.008)
    for i in range(4):
        x = 3.42 + i * 0.32
        b.box(PRODUCT_MATS[(i + 3) % 6], x, 3.65, 0.98, x + 0.22, 3.95, 1.2 + 0.04 * (i % 2), bevel=0.008)

    # checkout
    b.box("plastic_white", 5.6, 1.45, 0.0, 7.6, 2.1, 0.98, bevel=0.012)
    b.box("paint_teal", 5.62, 1.42, 0.08, 7.58, 1.46, 0.9, bevel=0.008)
    b.box("oak_light", 5.55, 1.38, 0.98, 7.65, 2.15, 1.02, bevel=0.01, seg=2)
    with b.at(6.4, 1.85, 1.02):
        monitor(b, 0.34, 0.24, z=0.16)
    b.box("plastic_dark", 7.05, 1.5, 1.02, 7.3, 1.75, 1.06, bevel=0.008)
    with b.at(0.6, 0.9, 0):
        plant(b, h=1.3, pot_r=0.2, style="blades", pot="pot_white")

    # people: browsing the display table (sides and back, faces visible), the
    # left wall and the back wall; the cashier; two customers queueing
    b.anchor("browse", 2.3, 3.85, 0, facing=90, tag="display")
    b.anchor("browse", 5.7, 3.85, 0, facing=-90, tag="display")
    b.anchor("browse", 4.0, 4.9, 0, facing=0, tag="display")
    for y in (2.27, 5.73):
        b.anchor("browse", 0.75, y, 0, facing=-90, tag="shelf")
    for i in (1, 3, 5):
        b.anchor("browse", sx0 + (i + 0.5) * bw, BACK - 0.7, 0, facing=180, tag="shelf")
    b.anchor("staff", 6.2, 2.5, 0, facing=0, tag="till")
    b.anchor("stand", 7.0, 1.0, 0, facing=180, tag="queue")      # paying at the card reader
    b.anchor("stand", 5.2, 1.6, 0, facing=90, tag="queue")       # next, at the counter's end

    # bright track lights
    for ty in (2.6, 5.5):
        b.box("metal_black", 0.6, ty - 0.02, CEIL - 0.035, W - 0.6, ty + 0.02, CEIL, bevel=0.005, axes="x")
        for i in range(6):
            x = 1.0 + i * 1.2
            with b.at(x, ty, CEIL - 0.035):
                b.cyl("metal_black", 0, 0, -0.07, 0.012, 0.07, n=6)
                with b.at(0, 0, -0.08, rx=-32):
                    b.cyl("metal_black", 0, 0, -0.17, 0.05, 0.17, n=12, bevel=0.006)
                    b.cyl("EMIT_ceiling", 0, 0, -0.176, 0.042, 0.008, n=12)
    for x in (2.0, 6.0):
        ceiling_panel(b, x, 4.0, 1.2, 0.6, z=CEIL)


# =====================================================================
# Food court (12 tiles)
# =====================================================================
def food_court(b):
    W = 24.0
    shell(b, W, floor="terrazzo", wall="paint_white", back="stone_warm")
    stalls = [(4.0, "NOODLES", "EMIT_sign_red", "prod_red"),
              (12.0, "GRILL", "EMIT_sign_amber", "oak"),
              (20.0, "GREENS", "EMIT_sign_green", "fabric_green")]
    for cx, name, emit, front in stalls:
        hw = 2.9
        b.box("tile_white", cx - hw, BACK - 0.015, 0.09, cx + hw, BACK, 2.7, bevel=0)
        b.box("metal_brushed", cx - hw + 0.1, BACK - 0.65, 0.0, cx + hw - 0.1, BACK - 0.015, 0.92, bevel=0.01)
        for i in range(4):
            x = cx - hw + 0.4 + i * 1.4
            b.box("metal_dark", x, BACK - 0.6, 0.92, x + 0.9, BACK - 0.1, 1.05 + 0.15 * (i % 2), bevel=0.01)
        b.box("metal_brushed", cx - 1.3, BACK - 0.7, 2.05, cx + 1.3, BACK - 0.015, 2.45, bevel=0.012)
        b.box("metal_brushed", cx - 0.35, BACK - 0.35, 2.45, cx + 0.35, BACK - 0.015, CEIL, bevel=0.006)
        # sign fascia
        b.box("plaster_dark", cx - hw - 0.1, 5.0, 2.72, cx + hw + 0.1, 5.18, CEIL, bevel=0.01)
        b.box(emit, cx - hw - 0.1, 4.995, 2.7, cx + hw + 0.1, 5.18, 2.725, bevel=0)
        b.text(emit, name, cx, 4.995, 3.2, 0.42, depth=0.02)
        for k in (-1, 0, 1):
            x = cx + k * 1.7
            b.box("screen_bezel", x - 0.5, 5.05, 2.12, x + 0.5, 5.09, 2.66, bevel=0.006)
            b.box("EMIT_screen", x - 0.47, 5.045, 2.15, x + 0.47, 5.05, 2.63, bevel=0)
        # front counter
        b.box("stone_dark", cx - hw, 5.35, 0.0, cx + hw, 6.0, 1.0, bevel=0.01)
        b.box(front, cx - hw + 0.02, 5.31, 0.1, cx + hw - 0.02, 5.36, 0.94, bevel=0.01)
        b.box("metal_brushed", cx - hw - 0.03, 5.28, 1.0, cx + hw + 0.03, 6.03, 1.04, bevel=0.008)
        b.box("GLASS_case", cx - hw + 0.2, 5.36, 1.04, cx + 0.9, 5.38, 1.42, bevel=0)
        b.box("GLASS_case", cx - hw + 0.2, 5.36, 1.42, cx + 0.9, 5.66, 1.435, bevel=0)
        for i in range(5):
            x = cx - hw + 0.3 + i * 0.7
            b.box("metal_brushed", x, 5.45, 1.04, x + 0.6, 5.85, 1.1, bevel=0.005)
            b.box(("food", "prod_green", "prod_red", "food", "prod_yellow")[(i + int(cx)) % 5],
                  x + 0.04, 5.49, 1.06, x + 0.56, 5.81, 1.105, bevel=0)
        with b.at(cx + 2.05, 5.7, 1.04, rz=180):
            b.box("screen_bezel", -0.15, -0.02, 0.1, 0.15, 0.02, 0.3, bevel=0.005)
            b.box("EMIT_screen", -0.135, -0.024, 0.115, 0.135, -0.019, 0.285, bevel=0)
            b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.12, bevel=0.004)
        b.anchor("staff", cx + 1.0, 6.6, 0, facing=0, tag="counter")  # 1 m beside the till customer
    # pilasters between stalls
    for x in (8.0, 16.0):
        b.box("stone_dark", x - 0.6, BACK - 0.3, 0.0, x + 0.6, BACK, CEIL, bevel=0.012)
        with b.at(x, BACK - 0.7, 0):
            plant(b, h=1.5, pot_r=0.24, style="ficus", pot="pot_dark")

    # communal tables, benches, planters
    for cx in (4.0, 12.0, 20.0):
        L = 4.8
        b.box("oak", cx - L / 2, 2.35, 0.71, cx + L / 2, 3.25, 0.75, bevel=0.012, seg=2)
        for sx in (-1, 1):
            x = cx + sx * (L / 2 - 0.25)
            b.box("metal_black", x - 0.03, 2.45, 0.0, x + 0.03, 3.15, 0.04, bevel=0.006)
            b.box("metal_black", x - 0.025, 2.78, 0.04, x + 0.025, 2.82, 0.71, bevel=0.006)
        b.box("metal_black", cx - L / 2 + 0.25, 2.785, 0.62, cx + L / 2 - 0.25, 2.815, 0.71, bevel=0)
        for y in (1.85, 3.75):
            with b.at(cx, y, 0):
                bench_seat(b, w=L - 0.2, d=0.36, top="oak", h=0.45)
        hung_linear(b, cx, 2.8, 4.2, 1.15, along="x", mat="EMIT_warm", housing="metal_black")
        # 7 on the back bench (facing the camera) + 2 on the front bench
        for k in range(-3, 4):
            b.anchor("seat", cx + 0.6 * k, 3.75, 0.45, facing=0, tag="table")
        for k in (-1, 1):
            b.anchor("seat", cx + 0.9 * k, 1.85, 0.45, facing=180, tag="table")
        for i in range(4):
            x = cx - 1.8 + i * 1.2
            b.cyl("ceramic", x, 2.65 + 0.3 * (i % 2), 0.75, 0.12, 0.012, n=10)
    for x in (8.0, 16.0):
        with b.at(x, 2.8, 0):
            planter_box(b, 1.3, 0.55, h=0.55, box="concrete_dark", leaf="plant", n=2)
    # queues: one customer at each till, a second one waiting at the grill
    # (queueing along the counter, so nobody hides the staff or each other)
    for cx in (4.0, 12.0, 20.0):
        b.anchor("stand", cx + 2.0, 5.0, 0, facing=180, tag="queue")
    b.anchor("stand", 14.75, 4.95, 0, facing=-90, tag="queue")
    # lights
    for y in (1.0, 4.4):
        for i in range(4):
            x0 = 0.6 + i * 5.8
            linear_light(b, x0, x0 + 5.0, y)


# =====================================================================
# Car park (10 tiles)
# =====================================================================
def car_park(b):
    W = 20.0
    shell(b, W, floor="concrete_floor", wall="concrete", ceiling="concrete", skirting=None)
    # wall stripe + markings on the back wall
    b.box("paint_stripe", WALL, BACK - 0.01, 0.95, W - WALL, BACK, 1.35, bevel=0)
    b.box("paint_yellow", WALL, BACK - 0.01, 1.35, W - WALL, BACK, 1.42, bevel=0)
    b.box("paint_charcoal", WALL, BACK - 0.008, 0.0, W - WALL, BACK, 0.25, bevel=0)
    for k, x in enumerate((2.5, 7.5, 12.5, 17.5)):
        b.text("paint_line", f"P{k + 1}", x, BACK - 0.012, 2.1, 0.5)
    # door + exit sign
    b.box("metal_dark", 9.3, BACK - 0.03, 0.0, 10.7, BACK, 2.15, bevel=0.01)
    b.box("metal_brushed", 9.98, BACK - 0.04, 0.0, 10.02, BACK - 0.03, 2.15, bevel=0)
    b.box("plastic_white", 9.65, BACK - 0.1, 2.35, 10.35, BACK, 2.6, bevel=0.008)
    b.box("EMIT_sign_green", 9.68, BACK - 0.105, 2.38, 10.32, BACK - 0.1, 2.57, bevel=0)

    # bay lines (thin raised strips)
    lw = 0.1
    for (ya, yb) in ((5.0, 7.35), (0.35, 2.7)):
        edge = ya if ya > 3 else yb
        b.box("paint_line", 0.3, edge - lw / 2, 0.01, W - 0.3, edge + lw / 2, 0.016, bevel=0)
        for x in (0.3, 5.0, 10.0, 15.0, W - 0.3):
            b.box("paint_line", x - lw / 2, ya, 0.01, x + lw / 2, yb, 0.016, bevel=0)
    # lane: dashed centre line and arrows
    for i in range(10):
        x = 0.8 + i * 2.0
        b.box("paint_yellow", x, 3.8, 0.01, x + 1.0, 3.9, 0.016, bevel=0)
    for (ax, d, y) in ((5.0, 1, 3.3), (15.0, -1, 4.4)):
        pts = [(-0.9, -0.08), (0.3, -0.08), (0.3, -0.25), (0.9, 0.0), (0.3, 0.25), (0.3, 0.08), (-0.9, 0.08)]
        b.poly("paint_line", [(ax + d * px, y + py, 0.016) for (px, py) in (pts if d > 0 else reversed(pts))])
    # wheel stops (back row)
    for x in (2.65, 7.5, 12.5, 17.35):
        b.box("concrete", x - 0.9, 7.0, 0.01, x + 0.9, 7.15, 0.12, bevel=0.02)
        b.box("paint_yellow", x - 0.9, 6.995, 0.04, x - 0.6, 7.155, 0.124, bevel=0)
        b.box("paint_yellow", x + 0.6, 6.995, 0.04, x + 0.9, 7.155, 0.124, bevel=0)

    # two pillars (engaged in the back wall line, between back-row bays)
    for x in (5.0, 15.0):
        b.box("concrete", x - 0.3, 7.35, 0.0, x + 0.3, BACK, CEIL, bevel=0.02, axes="z")
        for k in range(4):
            mat = "paint_yellow" if k % 2 == 0 else "trim_black"
            b.box(mat, x - 0.305, 7.345, 0.01 + k * 0.2, x + 0.305, BACK, 0.21 + k * 0.2, bevel=0)
        b.box("concrete", x - 0.25, 0.0, CEIL - 0.45, x + 0.25, BACK, CEIL, bevel=0.015, axes="y")

    # services: sprinkler main + cable tray
    b.cyl("paint_terracotta", 0.1, 3.0, 3.42, 0.045, W - 0.2, n=8, axis="x")
    for x in (2.0, 7.5, 12.5, 18.0):
        b.rod("metal_frame", (x, 3.0, 3.42), (x, 3.0, CEIL), 0.008, n=4)
    b.box("metal_brushed", WALL, BACK - 0.35, 3.25, W - WALL, BACK - 0.05, 3.3, bevel=0.004)

    # strip lights
    for y in (1.6, 4.1, 6.4):
        for i in range(4):
            x = 1.5 + i * 5.0 + (0.0 if y != 4.1 else 0.0)
            b.box("metal_frame", x, y - 0.06, CEIL - 0.08, x + 1.6, y + 0.06, CEIL - 0.03, bevel=0.008)
            b.cyl("EMIT_ceiling", x + 0.05, y, CEIL - 0.095, 0.025, 1.5, n=8, axis="x")
            for ex in (x + 0.2, x + 1.4):
                b.rod("metal_frame", (ex, y, CEIL - 0.03), (ex, y, CEIL), 0.005, n=4, caps=False)


# =====================================================================
# Metro station (24 tiles)
# =====================================================================
def metro_station(b):
    W = 48.0
    shell(b, W, floor="concrete_dark", wall="tile_dark", back="grout", ceiling="paint_grey", skirting=None)
    PH = 1.0
    notches = [(9.0, 12.0), (36.0, 39.0)]
    # platform body and top, split around the stair notches
    xs = [WALL] + [v for n in notches for v in n] + [W - WALL]
    for i in range(0, len(xs), 2):
        x0, x1 = xs[i], xs[i + 1]
        b.box("tile_dark", x0, 0.0, 0.0, x1, 3.6, PH - 0.03, bevel=0.01, axes="z")
        b.box("stone_warm", x0, 0.0, PH - 0.03, x1, 3.6, PH, bevel=0.012, axes="x")
    for (x0, x1) in notches:
        b.box("tile_dark", x0, 1.75, 0.0, x1, 3.6, PH - 0.03, bevel=0)
        b.box("stone_warm", x0, 1.75, PH - 0.03, x1, 3.6, PH, bevel=0.012, axes="x")
        n = 6
        for k in range(n):
            b.box("stone_warm", x0 + 0.05, k * 0.29, 0.0, x1 - 0.05, 1.75, (k + 1) * PH / n,
                  bevel=0.01, axes="x")
        for x in (x0 + 0.12, x1 - 0.12):
            b.rod("metal_brushed", (x, 0.15, 0.95), (x, 1.75, PH + 0.95), 0.025, n=8)
            for y in (0.15, 1.6):
                z = PH * min(1.0, (y // 0.29 + 1) / n)
                b.rod("metal_brushed", (x, y, z), (x, y, z + 0.95 if y < 1 else PH + 0.92), 0.018, n=6)
    # coping, tactile strip, LED edge
    b.box("stone_light", WALL, 3.6, 0.0, W - WALL, 4.0, PH, bevel=0.015, axes="x")
    b.box("tactile_yellow", WALL, 3.12, PH, W - WALL, 3.48, PH + 0.006, bevel=0)
    b.box("EMIT_strip", WALL, 3.68, PH, W - WALL, 3.74, PH + 0.004, bevel=0)
    b.box("EMIT_strip", WALL, 3.995, PH - 0.12, W - WALL, 4.0, PH - 0.08, bevel=0)

    # track bed: slab, sleepers, rails
    TY = 5.8
    b.box("ballast", WALL, 4.0, 0.0, W - WALL, BACK, 0.02, bevel=0)
    x = WALL + 0.3
    while x < W - WALL - 0.2:
        b.box("concrete", x - 0.12, TY - 1.25, 0.02, x + 0.12, TY + 1.25, 0.09, bevel=0)
        x += 0.65
    for s in (-1, 1):
        y = TY + s * 0.7525
        b.box("steel_rail", WALL, y - 0.07, 0.09, W - WALL, y + 0.07, 0.1, bevel=0)
        b.box("steel_rail", WALL, y - 0.012, 0.1, W - WALL, y + 0.012, 0.12, bevel=0)
        b.box("steel_rail", WALL, y - 0.036, 0.12, W - WALL, y + 0.036, 0.14, bevel=0.004, axes="x")
    b.box("concrete", WALL, 7.35, 0.0, W - WALL, BACK, 0.35, bevel=0.01, axes="x")
    b.box("metal_brushed", WALL, BACK - 0.25, 0.75, W - WALL, BACK - 0.02, 0.78, bevel=0)
    for k in range(3):
        b.cyl("rubber", WALL, BACK - 0.2 + k * 0.06, 0.81, 0.025, W - 2 * WALL, n=6, axis="x")

    # tiled back wall (panels with grout gaps)
    rows = [(0.02, 0.9, "tile_dark"), (0.9, 1.8, "tile_white"), (1.8, 2.7, "tile_accent"), (2.7, CEIL, "tile_white")]
    cols = 30
    cw = (W - 2 * WALL) / cols
    g = 0.006
    for (z0, z1, mat) in rows:
        for i in range(cols):
            x0 = WALL + i * cw
            b.box(mat, x0 + g, BACK - 0.02, z0 + g, x0 + cw - g, BACK, z1 - g, bevel=0)
    for x in (8.0, 24.0, 40.0):
        b.box("metal_black", x - 1.9, BACK - 0.05, 1.88, x + 1.9, BACK - 0.02, 2.62, bevel=0.008)
        b.box("EMIT_sign", x - 1.85, BACK - 0.06, 1.93, x + 1.85, BACK - 0.05, 2.57, bevel=0)
        b.text("plaster_dark", "TOWER CENTRAL", x, BACK - 0.062, 2.25, 0.34)

    # hanging signs and screens over the platform
    for (x, label) in ((10.5, "EXIT"), (24.0, "METRO"), (37.5, "EXIT")):
        b.box("metal_black", x - 1.25, 1.95, 2.72, x + 1.25, 2.07, 3.14, bevel=0.01)
        b.box("EMIT_sign", x - 1.2, 1.945, 2.76, x + 1.2, 1.95, 3.1, bevel=0)
        b.text("plaster_dark", label, x, 1.943, 2.93, 0.22)
        for sx in (-1, 1):
            b.rod("metal_black", (x + sx * 0.9, 2.01, 3.14), (x + sx * 0.9, 2.01, CEIL), 0.008, n=4)
    for x in (17.0, 31.0):
        b.box("screen_bezel", x - 0.75, 1.95, 2.6, x + 0.75, 2.05, 3.08, bevel=0.01)
        b.box("EMIT_screen", x - 0.71, 1.945, 2.64, x + 0.71, 1.95, 3.04, bevel=0)
        for sx in (-1, 1):
            b.rod("metal_black", (x + sx * 0.5, 2.0, 3.08), (x + sx * 0.5, 2.0, CEIL), 0.008, n=4)

    # columns and benches on the platform
    for x in (6.0, 18.0, 30.0, 42.0):
        b.cyl("metal_brushed", x, 2.55, PH, 0.24, CEIL - PH, n=16)
        b.cyl("metal_dark", x, 2.55, PH, 0.27, 0.12, n=16, bevel=0.01)
    for x in (3.5, 15.0, 21.0, 27.0, 33.0, 44.5):
        with b.at(x, 1.15, PH, rz=180):
            _station_bench(b)

    # lighting
    for y in (1.3, 3.1, 5.8):
        for i in range(8):
            x0 = 0.6 + i * 5.9
            linear_light(b, x0, x0 + 5.0, y)



def concourse(b):
    """Underground Concourse (8 tiles): a bright tiled walkway under the lawn to another tower, with a
    moving walkway along it, a lit TOWER LINK sign and the mouth of the tunnel at the back right."""
    from .lobby_styles import lobby_walkway
    W = 16.0
    shell(b, W, floor="stone_light", wall="tile_white", back="grout", ceiling="paint_grey", skirting=None)
    # tiled back wall, with a teal band at head height
    rows = [(0.02, 0.9, "tile_dark"), (0.9, 1.7, "tile_white"), (1.7, 2.0, "tile_accent"), (2.0, CEIL, "tile_white")]
    cols = 20
    cw = (W - 2 * WALL) / cols
    g = 0.006
    for (z0, z1, mat) in rows:
        for i in range(cols):
            x0 = WALL + i * cw
            if x0 > 10.2 and x0 < 15.0 and z0 < 2.9:
                continue   # the tunnel mouth goes here
            b.box(mat, x0 + g, BACK - 0.02, z0 + g, x0 + cw - g, BACK, z1 - g, bevel=0)

    # the tunnel mouth: a dark portal with light rings shrinking into the distance
    px0, px1, pz1 = 10.4, 15.0, 2.9
    b.box("metal_black", px0 - 0.15, BACK - 0.06, 0.0, px1 + 0.15, BACK, pz1 + 0.15, bevel=0.01)
    b.box("concrete_dark", px0, BACK - 0.065, 0.01, px1, BACK - 0.06, pz1, bevel=0)
    cx, cz = (px0 + px1) / 2, 1.25
    for k in range(5):
        f = 0.88 ** (k * 2 + 1)
        hx, z0, z1 = (px1 - px0) / 2 * f, cz - (cz - 0.02) * f, cz + (pz1 - cz) * f
        y = BACK - 0.068 - k * 0.002
        t = 0.03 * f + 0.01
        b.box("EMIT_strip", cx - hx, y, z1 - t, cx + hx, y + 0.002, z1, bevel=0)          # ceiling light
        b.box("EMIT_strip", cx - hx, y, z0, cx - hx + t, y + 0.002, z1, bevel=0)          # left wall
        b.box("EMIT_strip", cx + hx - t, y, z0, cx + hx, y + 0.002, z1, bevel=0)          # right wall
    # the walkway carrying on into the tunnel, narrowing
    b.poly("metal_black", [(px0 + 0.6, BACK - 0.07, 0.02), (px1 - 0.6, BACK - 0.07, 0.02),
                           (cx + 0.3, BACK - 0.07, cz - 0.15), (cx - 0.3, BACK - 0.07, cz - 0.15)])
    # TOWER LINK sign over the portal, and an arrow pointing in
    b.box("metal_black", cx - 1.7, BACK - 0.1, 3.02, cx + 1.7, BACK - 0.04, 3.5, bevel=0.01)
    b.box("EMIT_sign_blue", cx - 1.65, BACK - 0.105, 3.06, cx + 1.65, BACK - 0.1, 3.46, bevel=0)
    b.text("plaster_dark", "TOWER LINK", cx - 0.25, BACK - 0.107, 3.26, 0.22)
    for s in (-1, 1):
        b.poly("plaster_dark", [(cx + 1.05, BACK - 0.108, 3.26), (cx + 1.35, BACK - 0.108, 3.26 + s * 0.13),
                                (cx + 1.42, BACK - 0.108, 3.26 + s * 0.08), (cx + 1.17, BACK - 0.108, 3.26)])

    # lit adverts on the back wall
    for x in (2.6, 7.0):
        b.box("metal_black", x - 1.6, BACK - 0.05, 0.95, x + 1.6, BACK - 0.02, 2.6, bevel=0.008)
        b.box("EMIT_screen", x - 1.52, BACK - 0.055, 1.03, x + 1.52, BACK - 0.05, 2.52, bevel=0)
    b.box("EMIT_sign_amber", 1.2, BACK - 0.058, 1.15, 3.6, BACK - 0.055, 1.45, bevel=0)
    b.box("EMIT_stripe", 5.6, BACK - 0.058, 2.0, 8.4, BACK - 0.055, 2.3, bevel=0)

    # the moving walkway along the hall, then the tactile guide line in front of it
    for k in range(7):
        with b.at(1.0 + 2 * k + 1.0, 5.0, 0.0):
            lobby_walkway(b)
    for x in (0.95, 15.05):
        b.box("metal_brushed", x - 0.12, 4.25, 0.0, x + 0.12, 5.75, 0.95, bevel=0.02)   # end posts
        b.box("EMIT_stripe", x - 0.125, 4.3, 0.8, x + 0.125, 5.7, 0.86, bevel=0)
    b.box("tactile_yellow", WALL, 3.75, 0.01, W - WALL, 3.95, 0.016, bevel=0)

    # columns, benches and a wayfinding totem
    for x in (5.4, 10.6):
        b.cyl("metal_brushed", x, 3.1, 0.0, 0.22, CEIL, n=16)
        b.cyl("metal_dark", x, 3.1, 0.0, 0.25, 0.1, n=16, bevel=0.01)
    for x in (2.6, 8.0, 13.4):
        with b.at(x, 1.6, 0.0, rz=180):
            _station_bench(b)
    b.box("screen_bezel", 15.2, 2.0, 0.0, 15.6, 2.5, 2.1, bevel=0.02)
    b.box("EMIT_screen", 15.19, 2.05, 1.0, 15.2, 2.45, 1.95, bevel=0)
    b.box("EMIT_sign_blue", 15.19, 2.05, 0.4, 15.2, 2.45, 0.8, bevel=0)

    # lighting
    for y in (1.6, 3.4, 5.0, 6.6):
        for i in range(3):
            x0 = 0.6 + i * 5.1
            linear_light(b, x0, x0 + 4.5, y)


def _station_bench(b):
    for sx in (-1, 1):
        x = sx * 0.75
        b.box("metal_dark", x - 0.03, -0.25, 0.0, x + 0.03, 0.2, 0.44, bevel=0.006)
        b.box("metal_dark", x - 0.03, 0.17, 0.44, x + 0.03, 0.23, 0.85, bevel=0.006)
    for k in range(4):
        y = -0.22 + k * 0.11
        b.box("metal_brushed", -0.95, y, 0.43, 0.95, y + 0.09, 0.46, bevel=0.008)
    for k in range(3):
        z = 0.55 + k * 0.11
        b.box("metal_brushed", -0.95, 0.19, z, 0.95, 0.22, z + 0.08, bevel=0.008)


# =====================================================================
# Lobby segments (1 tile, tile seamlessly in X)
# =====================================================================
def _segment_base(b, floor, joint="stone_warm"):
    """Floor, ceiling and light lines shared by the lobby segments.

    Everything that crosses x = 0 or x = 2 is a plain (unbevelled) extrusion
    along X, and joints sit half on each edge, so tiles repeat seamlessly."""
    W = 2.0
    b.alias.update(ROOM_ALIAS)
    b.box(floor, 0, 0, 0, W, BACK, 0.01, bevel=0)
    for y in (2.0, 4.0, 6.0):                                             # stone joints
        b.box(joint, 0, y - 0.004, 0.01, W, y + 0.004, 0.0105, bevel=0)
    for (x0, x1) in ((0.0, 0.004), (W - 0.004, W)):
        b.box(joint, x0, 0.06, 0.01, x1, BACK, 0.0105, bevel=0)
    b.box("stone_dark", 0, 0.0, 0.0, W, 0.06, 0.012, bevel=0)          # front nosing line
    b.box("paint_white", 0, 0, CEIL, W, BACK, H, bevel=0)
    b.box("paint_white", 0, 0, CEIL - 0.16, W, 0.22, CEIL, bevel=0.01, axes="x")   # front bulkhead
    b.box("metal_frame", 0, 0.0, CEIL - 0.17, W, 0.02, CEIL - 0.16, bevel=0)
    b.box("plaster_dark", 0, 1.86, CEIL - 0.01, W, 2.14, CEIL, bevel=0)
    b.box("EMIT_ceiling", 0, 1.9, CEIL - 0.02, W, 2.1, CEIL - 0.008, bevel=0)
    b.box("EMIT_ceiling", 0, 5.2, CEIL - 0.02, W, 5.32, CEIL - 0.008, bevel=0)


def lobby_segment(b):
    W = 2.0
    _segment_base(b, "stone_light")
    b.box("plaster_dark", 0, BACK, 0, W, D, H, bevel=0)
    b.box("stone_dark", 0, BACK - 0.06, 0.0, W, BACK, 0.14, bevel=0.006, axes="x")
    b.box("stone_dark", 0, BACK - 0.06, 3.38, W, BACK, CEIL, bevel=0.006, axes="x")
    b.box("EMIT_warm", 0, BACK - 0.07, 3.36, W, BACK - 0.05, 3.38, bevel=0)
    for i in range(20):
        x = 0.05 + i * 0.1
        b.box("oak", x - 0.026, BACK - 0.065, 0.14, x + 0.026, BACK - 0.01, 3.36, bevel=0.006, axes="z")


def lobby_entrance(b):
    W = 2.0
    _segment_base(b, "stone_light")
    # frame/transom continuing the back wall line
    b.box("metal_dark", 0, BACK - 0.06, 2.55, W, D, 2.62, bevel=0.006, axes="x")
    b.box("metal_dark", 0, BACK - 0.06, CEIL - 0.06, W, D, H, bevel=0.006, axes="x")
    b.box("GLASS_door", 0, BACK + 0.02, 2.62, W, BACK + 0.032, CEIL - 0.06, bevel=0)
    for x in (0.0, 1.0, 2.0):
        x0, x1 = max(0.0, x - 0.025), min(W, x + 0.025)
        b.box("metal_dark", x0, BACK - 0.06, 2.55, x1, BACK, CEIL, bevel=0)
    b.box("metal_dark", 0, BACK - 0.06, 0.0, 0.08, D, 2.55, bevel=0.004, axes="z")
    b.box("metal_dark", W - 0.08, BACK - 0.06, 0.0, W, D, 2.55, bevel=0.004, axes="z")
    # revolving door drum
    cx, cy, r = 1.0, 7.0, 0.88
    b.cyl("metal_dark", cx, cy, 2.38, r + 0.06, 0.17, n=32, bevel=0.01)
    b.cyl("EMIT_ceiling", cx, cy, 2.375, r - 0.05, 0.006, n=32)
    b.cyl("stone_dark", cx, cy, 0.0, r + 0.04, 0.014, n=32)
    b.cyl("metal_brushed", cx, cy, 0.014, 0.05, 2.37, n=12)
    for side in (-1, 1):
        # curved glass walls on left/right (open towards front and back)
        a0, a1 = (115, 245) if side < 0 else (-65, 65)
        segs = 8
        inner, outer = [], []
        for k in range(segs + 1):
            a = math.radians(a0 + (a1 - a0) * k / segs)
            inner.append((cx + (r - 0.01) * math.cos(a), cy + (r - 0.01) * math.sin(a)))
            outer.append((cx + (r + 0.01) * math.cos(a), cy + (r + 0.01) * math.sin(a)))
        ring = outer + list(reversed(inner))
        b.prism("GLASS_door", ring, 0.03, 2.38, axis="z", bevel=0)
        for a in (a0, a1):
            ar = math.radians(a)
            px, py = cx + r * math.cos(ar), cy + r * math.sin(ar)
            b.box("metal_dark", px - 0.03, py - 0.03, 0.0, px + 0.03, py + 0.03, 2.38, bevel=0.006)
    for k in range(4):
        with b.at(cx, cy, 0, rz=30 + 90 * k):
            b.box("GLASS_door", 0.06, -0.012, 0.06, r - 0.04, 0.012, 2.33, bevel=0)
            b.box("metal_brushed", 0.05, -0.02, 0.03, r - 0.03, 0.02, 0.09, bevel=0.005)
            b.box("metal_brushed", 0.05, -0.02, 2.3, r - 0.03, 0.02, 2.36, bevel=0.005)
            b.box("metal_brushed", r - 0.06, -0.02, 0.03, r - 0.03, 0.02, 2.36, bevel=0.005)
            b.box("metal_brushed", 0.3, -0.03, 1.0, r - 0.15, 0.03, 1.04, bevel=0.008)
    b.box("rubber", 0.15, 5.6, 0.0, 1.85, 6.0, 0.014, bevel=0.004)


def sky_lobby_segment(b):
    W = 2.0
    _segment_base(b, "stone_pale", joint="stone_light")
    # floor-to-ceiling window: half mullions at the tile edges so neighbours join up
    b.box("GLASS_window", 0, BACK + 0.05, 0.0, W, BACK + 0.07, H, bevel=0)
    b.box("metal_frame", 0, BACK + 0.02, 0.0, W, D, 0.1, bevel=0.006, axes="x")
    b.box("metal_frame", 0, BACK + 0.02, H - 0.1, W, D, H, bevel=0.006, axes="x")
    b.box("metal_frame", 0, BACK + 0.02, 0.0, 0.03, D, H, bevel=0)
    b.box("metal_frame", W - 0.03, BACK + 0.02, 0.0, W, D, H, bevel=0)
    b.box("metal_frame", 0, BACK + 0.0, 1.05, W, BACK + 0.06, 1.1, bevel=0.004, axes="x")
    b.box("stone_light", 0, BACK - 0.25, 0.0, W, BACK + 0.02, 0.32, bevel=0.01, axes="x")
    b.box("EMIT_warm", 0, BACK - 0.26, 0.29, W, BACK - 0.24, 0.31, bevel=0)
    # planter
    with b.at(1.0, 5.7, 0):
        b.box("stone_light", -0.55, -0.32, 0.0, 0.55, 0.32, 0.55, bevel=0.025, seg=2)
        b.box("soil", -0.5, -0.27, 0.5, 0.5, 0.27, 0.53, bevel=0)
        b.ico("plant", -0.18, 0.02, 0.92, 0.36, jitter=0.18, scale=(1, 0.8, 1.2))
        b.ico("plant_dark", 0.22, -0.04, 0.82, 0.3, jitter=0.18, scale=(1, 0.8, 1.0))
        b.rod("bark", (0.0, 0.0, 0.5), (-0.05, 0.02, 1.0), 0.02, n=5)
    b.box("oak", 0.3, 3.6, 0.42, 1.7, 4.05, 0.46, bevel=0.01, seg=1)
    for x in (0.45, 1.55):
        b.box("metal_brushed", x - 0.03, 3.65, 0.0, x + 0.03, 4.0, 0.42, bevel=0.006)
