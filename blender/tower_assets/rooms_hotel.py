"""Hotel (Milestone 2): three guest rooms, the Front Desk and the Linen Room.

Same frame as rooms.py: x in [0, W], y in [0, 8] going back from the open
front, z up; side walls 0.1 m thick inside the footprint, back wall from
y = 7.85. One shared palette so the hotel reads as one brand: deep navy and
plum with brass, warm greige walls and soft carpet.

    hotel_standard  (4 tiles)  double bed on a navy panel wall, desk, armchair, shower pod
    hotel_twin      (6 tiles)  two single beds, sofa bed, desk, armchair, shower pod
    hotel_suite     (10 tiles) lounge, dining for two, king bed behind a screen,
                               freestanding bath, full-height window over the city
    front_desk      (6 tiles)  long reception counter with two clerks, queue line,
                               lounge, luggage trolley, lit RECEPTION letters
    linen_room      (2 tiles)  shelves of folded towels and sheets, laundry trolleys

People anchors follow rooms.py. Guests sit facing the camera or sideways; the
Front Desk queue faces the counter (their backs to the camera, like any queue).
"""

import math

from . import materials
from .props import (HIP_ARMCHAIR, HIP_OFFICE_CHAIR, armchair, bench_seat, cabinet, coffee_table,
                    desk, floor_lamp, office_chair, plant, sofa, sofa_hips, tv, wall_art)
from .rooms import BACK, CEIL, WALL, linear_light, shell
from .rooms_homes import (GLASS_Y, _glass_back_shell, bed, chair_at, cleaning_cart, downlights,
                          nightstand, partition, rug)

R = materials.register

# --- palette ----------------------------------------------------------------------
R("ho_carpet", "#4A4F5E", 0.95)        # soft slate carpet
R("ho_wall", "#D9CFC1", 0.85)          # warm greige
R("ho_navy", "#22304F", 0.8)           # feature panels
R("ho_velvet", "#5B3A63", 0.85)        # plum headboards and chairs
R("ho_runner", "#B8893F", 0.7)         # mustard bed runner
R("ho_marble", "#E8E4DE", 0.25)        # bathroom and counter tops
R("ho_towel", "#F4F1EA", 0.95)         # folded linen
R("ho_canvas", "#C9C1B2", 0.95)        # laundry trolley bags
R("EMIT_ho_sconce", "#F2D7A6", 0.5, emit="#FFD08A", strength=3.0)
R("EMIT_ho_letters", "#E9C98B", 0.4, emit="#FFCE7A", strength=3.5)


# =====================================================================
# shared pieces
# =====================================================================
def _sconce(b, x, y, z):
    """Brass wall light with a glowing shade, on a back wall at y."""
    b.box("brass", x - 0.05, y - 0.03, z - 0.1, x + 0.05, y, z + 0.1, bevel=0.006)
    b.rod("brass", (x, y - 0.02, z), (x, y - 0.16, z + 0.04), 0.008, n=6)
    b.cyl("EMIT_ho_sconce", x, y - 0.2, z + 0.02, 0.08, 0.14, n=10, r2=0.06)


def _bath_pod(b, x0, x1, y_front, door_w=0.8):
    """Shower room in a back corner: side partition at x0, a front wall with a
    door and a frosted transom, marble inside."""
    partition(b, x0, y_front, BACK, mat="ho_wall", t=0.1, skirting="wood_dark")
    d0 = x0 + 0.1 + 0.25
    d1 = d0 + door_w
    b.box("ho_wall", x0, y_front - 0.1, 0, d0, y_front, CEIL, bevel=0)
    b.box("ho_wall", d1, y_front - 0.1, 0, x1, y_front, CEIL, bevel=0.01, axes="z")
    b.box("ho_wall", d0, y_front - 0.1, 2.1, d1, y_front, CEIL, bevel=0)
    b.box("wood_dark", d0 + 0.02, y_front - 0.09, 0.01, d1 - 0.02, y_front - 0.05, 2.08, bevel=0.01)
    b.box("brass", d1 - 0.14, y_front - 0.13, 1.0, d1 - 0.08, y_front - 0.09, 1.04, bevel=0.004)
    b.box("GLASS_partition", d0 + 0.08, y_front - 0.1, 2.18, d1 - 0.08, y_front, 2.5, bevel=0)
    # "do not disturb" card on the handle
    b.box("ho_runner", d1 - 0.15, y_front - 0.14, 0.82, d1 - 0.07, y_front - 0.135, 0.98, bevel=0)


def _luggage_rack(b, x, y, rz=0, cases=1):
    """Folding luggage rack with a suitcase (or two) on it."""
    with b.at(x, y, 0, rz=rz):
        for sx in (-1, 1):
            b.rod("brass", (sx * 0.3, -0.22, 0), (sx * 0.3, 0.22, 0.5), 0.012, n=6)
            b.rod("brass", (sx * 0.3, 0.22, 0), (sx * 0.3, -0.22, 0.5), 0.012, n=6)
        for sy in (-0.2, 0.0, 0.2):
            b.box("leather_tan", -0.32, sy - 0.02, 0.48, 0.32, sy + 0.02, 0.5, bevel=0)
        cols = ("ho_navy", "prod_red")
        for i in range(cases):
            z = 0.5 + i * 0.24
            b.box(cols[i % 2], -0.3, -0.21, z, 0.3, 0.21, z + 0.22, bevel=0.03, seg=2)
            b.box("metal_black", -0.06, -0.02, z + 0.22, 0.06, 0.02, z + 0.26, bevel=0.006)


def _side_table(b, x, y, top="wood_dark"):
    b.cyl(top, x, y, 0.52, 0.24, 0.03, n=14, bevel=0.006)
    b.cyl("brass", x, y, 0.0, 0.02, 0.52, n=6)
    b.cyl("brass", x, y, 0.0, 0.18, 0.02, n=12)


def _desk_with_tv(b, x_wall, y, side, w=1.2):
    """Writing desk against a side wall (side=-1 left wall, +1 right wall), TV on
    the wall above it, chair facing the wall. Returns nothing; adds the seat."""
    with b.at(x_wall - side * 0.3, y, 0, rz=90 if side > 0 else -90):
        desk(b, w, 0.55, top="wood_dark", frame="brass")
    with b.at(x_wall - side * 0.04, y, 0, rz=-90 if side > 0 else 90):
        tv(b, 0.95, 0.55, z=1.6)
    # tray with a kettle and cups
    b.box("ho_marble", x_wall - side * 0.42 - 0.17, y - 0.42, 0.74, x_wall - side * 0.42 + 0.17, y - 0.18, 0.75, bevel=0.004)
    b.cyl("metal_brushed", x_wall - side * 0.42, y - 0.3, 0.75, 0.06, 0.16, n=10)
    with b.at(x_wall - side * 0.95, y, 0, rz=90 if side > 0 else -90):
        office_chair(b, fabric="ho_velvet")
        b.anchor("seat", *HIP_OFFICE_CHAIR, tag="desk")


# =====================================================================
# Standard Room (4 tiles)
# =====================================================================
def hotel_standard(b):
    W = 8.0
    shell(b, W, floor="ho_carpet", wall="ho_wall", ceiling="paint_white", skirting="wood_dark")
    # navy feature wall behind the bed with a brass picture rail
    b.box("ho_navy", 2.3, BACK - 0.03, 0.09, 6.05, BACK, CEIL, bevel=0)
    b.box("brass", 2.3, BACK - 0.035, 2.42, 6.05, BACK - 0.03, 2.45, bevel=0)

    bed(b, 4.15, BACK - 0.03, w=1.6, length=2.05, frame="wood_dark", headboard="ho_velvet",
        duvet="bedding", throw="ho_runner", hb_h=1.3)
    nightstand(b, 2.85, BACK - 0.25, mat="wood_dark", handle="brass", lamp=False)
    nightstand(b, 5.45, BACK - 0.25, mat="wood_dark", handle="brass", lamp=False)
    for x in (2.85, 5.45):
        _sconce(b, x, BACK - 0.03, 1.5)
    with b.at(4.15, BACK - 0.03, 0):
        wall_art(b, 1.3, 0.5, z=1.85, frame="brass", art="ho_runner", art2="ho_wall")

    # upholstered bench at the foot of the bed
    with b.at(4.15, 5.42, 0):
        bench_seat(b, w=1.3, d=0.42, top="ho_velvet", frame="brass", h=0.45)
        b.anchor("seat", 0.0, 0.0, 0.45, tag="bench")

    _bath_pod(b, 6.3, W - WALL, 4.95)
    _desk_with_tv(b, WALL, 3.3, -1)

    # armchair and reading lamp by the front
    with b.at(6.55, 2.35, 0, rz=-15):
        armchair(b, fabric="ho_velvet", legs="wood_dark")
        b.anchor("seat", *HIP_ARMCHAIR, tag="armchair")
    _side_table(b, 7.35, 3.1)
    with b.at(5.75, 2.9, 0):
        floor_lamp(b)
    _luggage_rack(b, 0.7, 1.15, rz=90)
    rug(b, "rug", 2.9, 3.4, 5.4, 5.05)
    with b.at(0.55, BACK - 0.45, 0):
        plant(b, h=1.1, pot_r=0.18, style="blades", pot="pot_dark")

    downlights(b, (1.5, 4.15, 6.6), (1.8, 4.2))

    b.anchor("stand", 4.0, 1.4, 0, facing=0, tag="window")
    b.anchor("stand", 1.55, 1.45, 0, facing=-60, tag="luggage")


# =====================================================================
# Twin / Family Room (6 tiles)
# =====================================================================
def hotel_twin(b):
    W = 12.0
    shell(b, W, floor="ho_carpet", wall="ho_wall", ceiling="paint_white", skirting="wood_dark")
    b.box("ho_navy", 3.2, BACK - 0.03, 0.09, 8.2, BACK, CEIL, bevel=0)
    b.box("brass", 3.2, BACK - 0.035, 2.42, 8.2, BACK - 0.03, 2.45, bevel=0)

    for cx in (4.4, 7.0):
        bed(b, cx, BACK - 0.03, w=1.05, length=2.0, frame="wood_dark", headboard="ho_velvet",
            duvet="bedding", throw="ho_runner", hb_h=1.2)
    for x in (3.45, 5.7, 7.95):
        nightstand(b, x, BACK - 0.25, mat="wood_dark", handle="brass", lamp=False)
    for x in (3.45, 5.7, 7.95):
        _sconce(b, x, BACK - 0.03, 1.45)

    _bath_pod(b, 9.6, W - WALL, 4.95)

    # sofa bed for the kids (or a friend), with a coffee table
    with b.at(1.65, 5.3, 0):
        sofa(b, 1.9, 0.9, fabric="ho_navy", legs="wood_dark", seats=2)
        for hip in sofa_hips(1.9, 0.9, 2):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(1.65, 4.05, 0):
        coffee_table(b, 0.95, 0.5, top="wood_dark", frame="brass")
    b.cyl("ceramic", 1.45, 4.05, 0.4, 0.09, 0.08, n=10)

    _desk_with_tv(b, W - WALL, 2.7, 1)
    with b.at(8.6, 2.2, 0, rz=10):
        armchair(b, fabric="ho_velvet", legs="wood_dark")
        b.anchor("seat", *HIP_ARMCHAIR, tag="armchair")
    _side_table(b, 7.75, 2.75)
    _luggage_rack(b, 0.75, 1.2, rz=90, cases=2)
    # a travel cot folded against the bathroom wall, and a teddy on the far bed
    b.box("prod_blue", 9.2, 5.6, 0.0, 9.45, 6.5, 0.85, bevel=0.03)
    b.sphere("leather_tan", 7.25, 6.25, 0.66, 0.1, u=8, v=6)
    b.sphere("leather_tan", 7.25, 6.25, 0.8, 0.07, u=8, v=6)
    rug(b, "rug", 3.6, 3.3, 7.8, 5.1)
    with b.at(3.0, 2.0, 0):
        plant(b, h=1.0, pot_r=0.17, style="bush", pot="pot_dark")

    downlights(b, (1.6, 4.4, 7.0, 10.4), (1.8, 4.2))

    b.anchor("stand", 5.7, 1.5, 0, facing=0, tag="window")
    b.anchor("stand", 1.65, 1.6, 0, facing=-60, tag="luggage")


# =====================================================================
# Suite (10 tiles)
# =====================================================================
def _bathtub(b, x, y):
    """Freestanding oval tub with a floor-standing brass tap."""
    b.cyl("ho_marble", x, y, 0.0, 0.82, 0.58, n=20, r2=0.88, bevel=0.03)
    b.cyl("ceramic", x, y, 0.5, 0.7, 0.085, n=20, r2=0.76)
    b.cyl("EMIT_city_blue", x, y, 0.5, 0.66, 0.012, n=20)            # the water catches the city light
    b.rod("brass", (x + 0.95, y, 0), (x + 0.95, y, 1.0), 0.02, n=6)
    b.rod("brass", (x + 0.95, y, 1.0), (x + 0.7, y, 1.0), 0.018, n=6)


def hotel_suite(b):
    W = 20.0
    _glass_back_shell(b, W, floor="ho_carpet", wall="ho_wall")
    b.alias.update({"wood_dark": "walnut"})
    b.box("EMIT_warm", WALL, GLASS_Y - 0.3, CEIL - 0.012, W - WALL, GLASS_Y - 0.22, CEIL - 0.004, bevel=0)
    # floor-length curtains gathered at the window ends
    for x in (WALL + 0.05, W - WALL - 0.45):
        b.box("ho_velvet", x, GLASS_Y - 0.22, 0.02, x + 0.4, GLASS_Y - 0.08, CEIL - 0.05, bevel=0.04, seg=2)

    # --- lounge (x 0.3 - 7.5) -----------------------------------------------------
    rug(b, "rug", 0.8, 3.2, 6.6, 6.8)
    with b.at(3.7, 6.25, 0):
        sofa(b, 2.6, 1.0, fabric="ho_navy", legs="walnut", seats=3)
        for hip in sofa_hips(2.6, 1.0, 3):
            b.anchor("seat", *hip, tag="sofa")
    for (x, rz) in ((1.25, 90), (6.15, -90)):
        with b.at(x, 4.55, 0, rz=rz):
            armchair(b, fabric="ho_velvet", legs="walnut")
            b.anchor("seat", *HIP_ARMCHAIR, tag="armchair")
    with b.at(3.7, 4.6, 0):
        coffee_table(b, 1.4, 0.75, h=0.38, top="stone_dark", frame="brass")
    with b.at(3.7, 4.6, 0.38):
        b.cyl("brass", -0.35, 0.05, 0, 0.1, 0.06, n=12)                     # fruit bowl
        for k in range(3):
            b.sphere("prod_red" if k % 2 else "prod_yellow", -0.38 + k * 0.05, 0.05, 0.08, 0.04, u=8, v=4)
        b.box("bottle_green", 0.25, -0.05, 0, 0.32, 0.02, 0.32, bevel=0.02)   # champagne on ice
        b.cyl("metal_brushed", 0.4, 0.15, 0, 0.09, 0.2, n=10)
    with b.at(0.6, 7.05, 0):
        plant(b, h=1.7, pot_r=0.24, style="blades", pot="pot_dark")
    with b.at(0.25, 2.2, 0, rz=90):
        tv(b, 1.4, 0.8, z=1.45)
    with b.at(6.9, 6.7, 0):
        floor_lamp(b)

    # --- dining for two and a bar cart (x 7.5 - 10.5) ------------------------------
    dx, dy = 9.0, 4.4
    b.cyl("walnut", dx, dy, 0.73, 0.5, 0.03, n=18, bevel=0.006)
    b.cyl("brass", dx, dy, 0.0, 0.05, 0.73, n=8)
    b.cyl("brass", dx, dy, 0.0, 0.3, 0.02, n=14)
    chair_at(b, dx - 0.72, dy, 90, "dining", seat="ho_velvet", wood="walnut")
    chair_at(b, dx + 0.72, dy, -90, "dining", seat="ho_velvet", wood="walnut")
    for sx in (-1, 1):
        b.cyl("ceramic", dx + sx * 0.25, dy, 0.76, 0.11, 0.012, n=12)
    b.cyl("EMIT_warm", dx, dy, 0.76, 0.03, 0.1, n=8)                      # candle
    with b.at(9.0, 6.9, 0):
        b.box("brass", -0.4, -0.25, 0.0, 0.4, 0.25, 0.04, bevel=0.005)
        b.box("brass", -0.4, -0.25, 0.45, 0.4, 0.25, 0.48, bevel=0.005)
        b.box("brass", -0.4, -0.25, 0.85, 0.4, 0.25, 0.88, bevel=0.005)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.rod("brass", (sx * 0.38, sy * 0.23, 0), (sx * 0.38, sy * 0.23, 0.88), 0.01, n=6)
        for k, mat in enumerate(("bottle_green", "bottle_amber", "bottle_clear", "bottle_amber")):
            b.cyl(mat, -0.27 + k * 0.17, 0.05, 0.88, 0.035, 0.28, n=8)

    # --- bedroom behind a slatted screen (x 10.6 - 19.9) -----------------------------
    for k in range(10):
        x = 10.6 + k * 0.012
        y = 3.0 + k * 0.42
        b.box("walnut", x, y, 0.0, x + 0.06, y + 0.06, CEIL, bevel=0.01, axes="z")
    bed(b, 14.2, GLASS_Y - 0.5, w=2.0, length=2.15, frame="walnut", headboard="ho_velvet",
        duvet="bedding", throw="ho_runner", hb_h=1.2)
    for x in (12.65, 15.75):
        nightstand(b, x, GLASS_Y - 0.72, mat="walnut", handle="brass")
    with b.at(14.2, 4.0, 0):
        bench_seat(b, w=1.6, d=0.45, top="ho_velvet", frame="brass", h=0.45)
        b.anchor("seat", 0.0, 0.0, 0.45, tag="bench")
    _bathtub(b, 18.1, 5.6)
    b.box("GLASS_partition", 16.75, 4.4, 0.0, 16.8, 6.9, 2.2, bevel=0)     # frosted screen by the tub
    b.box("ho_marble", 16.9, 6.9, 0.0, W - WALL, GLASS_Y - 0.1, 0.012, bevel=0)
    with b.at(W - WALL - 0.3, 2.3, 0, rz=-90):
        cabinet(b, 1.6, 0.6, 2.3, body="walnut", doors=2, handle="brass")   # wardrobe
    _luggage_rack(b, 17.6, 1.2, rz=0, cases=2)
    with b.at(11.4, 1.3, 0):
        plant(b, h=1.3, pot_r=0.2, style="bush", pot="pot_dark")

    downlights(b, (2.0, 3.7, 5.4, 9.0, 12.5, 14.2, 15.9, 18.1), (2.0, 4.6))

    b.anchor("stand", 3.7, 2.0, 0, facing=0, tag="window")
    b.anchor("stand", 9.0, 6.25, 0, facing=0, tag="bar")
    b.anchor("stand", 17.6, 2.0, 0, facing=0, tag="luggage")


# =====================================================================
# Front Desk (6 tiles)
# =====================================================================
def _stanchion(b, x, y):
    b.cyl("brass", x, y, 0.0, 0.16, 0.03, n=12)
    b.cyl("brass", x, y, 0.03, 0.025, 0.95, n=8)
    b.sphere("brass", x, y, 1.0, 0.04, u=8, v=6)


def _luggage_trolley(b, x, y):
    """Brass birdcage luggage trolley with a few cases."""
    with b.at(x, y, 0):
        b.box("ho_carpet", -0.55, -0.32, 0.18, 0.55, 0.32, 0.24, bevel=0.01)
        for sx in (-1, 1):
            b.rod("brass", (sx * 0.5, 0, 0.24), (sx * 0.5, 0, 1.75), 0.02, n=6)
            for sy in (-1, 1):
                b.cyl("rubber", sx * 0.45, sy * 0.25, 0.0, 0.07, 0.04, n=8)
        b.rod("brass", (-0.5, 0, 1.75), (0.5, 0, 1.75), 0.02, n=6)
        b.rod("brass", (-0.5, 0, 1.35), (0.5, 0, 1.35), 0.012, n=6)
        b.box("ho_navy", -0.42, -0.24, 0.24, 0.1, 0.22, 0.62, bevel=0.03, seg=2)
        b.box("prod_red", 0.12, -0.2, 0.24, 0.44, 0.2, 0.78, bevel=0.03, seg=2)
        b.box("leather_tan", -0.38, -0.18, 0.62, 0.05, 0.16, 0.86, bevel=0.03, seg=2)


def front_desk(b):
    W = 12.0
    shell(b, W, floor="ho_marble", wall="ho_wall", back="walnut", ceiling="paint_white", skirting="wood_dark")
    b.alias.update({"wood_dark": "walnut"})
    # slatted walnut back wall with lit letters and a back-office door
    for k in range(int((W - 0.4) / 0.36)):
        x = 0.3 + k * 0.36
        b.box("wood_dark", x, BACK - 0.06, 0.09, x + 0.16, BACK - 0.03, CEIL, bevel=0.004, axes="z")
    b.text("EMIT_ho_letters", "RECEPTION", 6.0, BACK - 0.08, 2.75, 0.42, depth=0.03)
    b.box("ho_navy", 9.6, BACK - 0.1, 0.0, 10.6, BACK - 0.06, 2.2, bevel=0.01)
    b.box("brass", 9.68, BACK - 0.14, 1.0, 9.72, BACK - 0.1, 1.2, bevel=0.004)
    # key-card rack and a clock behind the clerks
    b.box("walnut", 4.1, BACK - 0.18, 1.35, 5.3, BACK - 0.06, 2.05, bevel=0.01)
    for i in range(5):
        for j in range(3):
            b.box("brass", 4.2 + i * 0.22, BACK - 0.19, 1.45 + j * 0.2, 4.36 + i * 0.22, BACK - 0.18, 1.57 + j * 0.2, bevel=0)
    b.box("ho_marble", 7.2, BACK - 0.1, 1.55, 7.6, BACK - 0.06, 1.95, bevel=0.02)

    # the counter (front face toward the camera), with a marble top and a glowing plinth
    y0 = 3.0
    b.box("ho_navy", 3.4, y0, 0.0, 8.6, y0 + 0.6, 1.06, bevel=0.012)
    b.box("ho_marble", 3.35, y0 - 0.06, 1.06, 8.65, y0 + 0.6, 1.1, bevel=0.008)
    b.box("EMIT_ho_letters", 3.45, y0 - 0.006, 0.07, 8.55, y0 + 0.002, 0.1, bevel=0)
    for k in range(13):
        x = 3.6 + k * 0.4
        b.box("brass", x, y0 - 0.008, 0.15, x + 0.02, y0, 1.0, bevel=0)
    b.box("walnut", 3.45, y0 + 0.6, 0.71, 8.55, y0 + 1.0, 0.74, bevel=0.006)   # work surface behind
    for x in (3.6, 6.0, 8.4):
        b.box("metal_black", x - 0.02, y0 + 0.9, 0.0, x + 0.02, y0 + 0.96, 0.71, bevel=0)
    for x in (4.8, 7.2):
        with b.at(x, y0 + 0.8, 0.74, rz=180):
            b.box("screen_bezel", -0.24, -0.02, 0.08, 0.24, 0.0, 0.38, bevel=0.004)
            b.box("metal_black", -0.03, 0.0, 0.0, 0.03, 0.06, 0.08, bevel=0)
    # bell, card machine and an orchid on the counter
    b.cyl("brass", 6.0, y0 + 0.1, 1.1, 0.06, 0.02, n=10)
    b.sphere("brass", 6.0, y0 + 0.1, 1.13, 0.05, u=8, v=4, scale=(1, 1, 0.7))
    b.box("plastic_dark", 5.2, y0 + 0.15, 1.1, 5.3, y0 + 0.3, 1.13, bevel=0.004)
    with b.at(8.25, y0 + 0.25, 1.1):
        plant(b, h=0.35, pot_r=0.07, style="bush", pot="ceramic")
    b.anchor("staff", 4.8, 4.25, 0, facing=0, tag="clerk")
    b.anchor("staff", 7.2, 4.25, 0, facing=0, tag="clerk")

    # the queue: two lines between brass posts and velvet ropes
    for x in (3.95, 6.0, 8.05):
        for y in (1.15, 2.55):
            _stanchion(b, x, y)
    for x in (3.95, 6.0, 8.05):
        b.rod("ho_velvet", (x, 1.15, 0.92), (x, 2.55, 0.92), 0.018, n=6, caps=False)
    for x in (4.8, 7.2):
        for y in (2.5, 1.8):
            b.anchor("stand", x, y, 0, facing=180, tag="queue")

    # lounge on the left
    with b.at(1.45, 5.6, 0):
        sofa(b, 2.0, 0.9, fabric="ho_velvet", legs="walnut", seats=2)
        for hip in sofa_hips(2.0, 0.9, 2):
            b.anchor("seat", *hip, tag="lounge")
    with b.at(1.0, 3.6, 0, rz=60):
        armchair(b, fabric="ho_navy", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(1.6, 4.35, 0):
        coffee_table(b, 0.8, 0.5, h=0.38, top="ho_marble", frame="brass")
    with b.at(0.55, 7.2, 0):
        plant(b, h=1.8, pot_r=0.26, style="ficus", pot="pot_dark")

    # luggage trolley and a big plant on the right
    _luggage_trolley(b, 10.6, 2.0)
    with b.at(11.35, 6.9, 0):
        plant(b, h=1.7, pot_r=0.24, style="blades", pot="pot_dark")

    # chandeliers over the counter and the lounge
    for (x, y) in ((4.8, 3.5), (7.2, 3.5), (1.6, 4.6)):
        b.rod("brass", (x, y, CEIL - 0.6), (x, y, CEIL), 0.008, n=4, caps=False)
        b.cyl("brass", x, y, CEIL - 0.68, 0.32, 0.06, n=16)
        for k in range(8):
            a = k * math.pi / 4
            b.cyl("EMIT_ho_sconce", x + 0.28 * math.cos(a), y + 0.28 * math.sin(a), CEIL - 0.64, 0.035, 0.1, n=6)
    downlights(b, (2.5, 6.0, 9.5), (1.5, 6.4))


# =====================================================================
# Linen Room (2 tiles)
# =====================================================================
def _linen_trolley(b, x, y, rz=0):
    """Housekeeping trolley: canvas laundry bag at one end, linen shelves at the other."""
    with b.at(x, y, 0, rz=rz):
        b.box("metal_brushed", -0.55, -0.25, 0.12, 0.55, 0.25, 0.15, bevel=0.005)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.cyl("rubber", sx * 0.48, sy * 0.19, 0.0, 0.05, 0.12, n=8)
        b.box("ho_canvas", -0.52, -0.22, 0.15, -0.05, 0.22, 0.95, bevel=0.04, seg=2)
        for z in (0.15, 0.5, 0.85):
            b.box("metal_brushed", 0.0, -0.24, z, 0.52, 0.24, z + 0.03, bevel=0.004)
        for z in (0.18, 0.53, 0.88):
            for k in range(2):
                b.box("ho_towel", 0.05 + k * 0.23, -0.18, z, 0.25 + k * 0.23, 0.18, z + 0.16, bevel=0.02)
        b.rod("metal_brushed", (0.52, -0.24, 0.88), (0.52, 0.24, 0.88), 0.012, n=6)


def linen_room(b):
    W = 4.0
    shell(b, W, floor="vinyl_grey", wall="paint_white", skirting="plastic_dark")
    # shelving of folded towels, sheets and pillows across the back wall
    sx0, sx1 = 0.25, W - 0.25
    for x in (sx0, (sx0 + sx1) / 2, sx1):
        for y in (BACK - 0.5, BACK - 0.04):
            b.box("metal_brushed", x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 2.3, bevel=0.004, axes="z")
    levels = (0.15, 0.6, 1.05, 1.5, 1.95)
    for z in levels:
        b.box("metal_brushed", sx0, BACK - 0.51, z - 0.02, sx1, BACK - 0.03, z, bevel=0.004, axes="x")
    rng = b.rng
    for i, z in enumerate(levels):
        x = sx0 + 0.06
        while x < sx1 - 0.3:
            w = rng.uniform(0.28, 0.4)
            mat = ("ho_towel", "ho_towel", "bedding", "ho_runner" if i == 4 else "ho_towel")[rng.randrange(4)]
            h = rng.uniform(0.18, 0.34)
            b.box(mat, x, BACK - 0.46, z, x + w, BACK - 0.08, z + h, bevel=0.03)
            x += w + 0.05
    # folding table on the left wall, with a stack being folded
    b.box("ho_marble", WALL, 3.2, 0.86, WALL + 0.7, 5.0, 0.9, bevel=0.006)
    for y in (3.3, 4.9):
        b.box("metal_brushed", WALL + 0.55, y - 0.02, 0.0, WALL + 0.59, y + 0.02, 0.86, bevel=0)
    b.box("ho_towel", WALL + 0.12, 3.6, 0.9, WALL + 0.52, 4.0, 1.08, bevel=0.02)
    b.box("bedding", WALL + 0.1, 4.25, 0.9, WALL + 0.6, 4.75, 0.96, bevel=0.02)
    # a laundry hamper and a trolley ready to go
    b.cyl("ho_canvas", 3.3, 6.5, 0.0, 0.3, 0.75, n=12, bevel=0.03)
    _linen_trolley(b, W - WALL - 0.32, 3.4, rz=-90)
    with b.at(W - WALL - 0.32, 5.0, 0, rz=-90):
        cleaning_cart(b)
    linear_light(b, 0.5, W - 0.5, 2.4)
    linear_light(b, 0.5, W - 0.5, 5.6)

    b.anchor("staff", 1.25, 4.1, 0, facing=-90, tag="folding")
    b.anchor("staff", 2.0, 6.6, 0, facing=0, tag="shelf")
    b.anchor("stand", 2.6, 2.0, 0, facing=60, tag="trolley")
