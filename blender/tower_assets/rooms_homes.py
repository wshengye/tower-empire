"""Economy-update rooms, batch A1: janitor's room (+ the cleaning_cart prop)
and homes (studio, 1-bed, 3-bed family flat, penthouse).

Same conventions as rooms.py: Blender axes, x in [0, W], y in [0, 8] going back
from the open front, z up, no front wall. People anchors via b.anchor().
"""

import math

from . import materials
from .props import (HIP_ARMCHAIR, HIP_OFFICE_CHAIR, HIP_SIDE_CHAIR, armchair, bar_stool, cabinet,
                    coffee_table, desk, dining_table, floor_lamp, hip_stool, keyboard,
                    monitor, office_chair, pendant, plant, side_chair, sofa, sofa_hips, table_lamp,
                    tv, wall_art)
from .rooms import BACK, CEIL, D, H, ROOM_ALIAS, WALL, linear_light, shell

# ----------------------------------------------------------------- palette
R = materials.register
R("vinyl_grey", "#8D949A", 0.6)               # janitor floor
R("tile_mint", "#B7D1C8", 0.35)               # wet-room wall tiles
R("locker_blue", "#4D6F8F", 0.45, 0.3)
R("cardboard", "#B08A5A", 0.9)
R("binbag", "#202327", 0.35)
R("TINT_cart", "#D4D4D4", 0.45)               # cleaning cart bin + trim (game tints it)
R("wood_floor_light", "#C4A47E", 0.45)
R("paint_sage", "#A7B39B", 0.85)
R("paint_slate", "#56687A", 0.8)
R("paint_kids", "#CFE3E8", 0.85)
R("fabric_olive", "#6F7550", 0.9)
R("fabric_rose", "#C49088", 0.9)
R("rug_kids", "#79B4C6", 0.95)
R("velvet_navy", "#27324B", 0.8)
R("fabric_boucle", "#E7E1D5", 0.95)
R("piano_black", "#0C0C0E", 0.12)
R("city_night", "#0B1020", 0.9)
R("city_block", "#151B29", 0.8)
R("EMIT_city", "#FFE0B0", 0.5, emit="#FFCF8A", strength=3.0)
R("EMIT_city_blue", "#CFE6FF", 0.5, emit="#8FC4FF", strength=2.5)

PROD = ("prod_blue", "prod_yellow", "prod_green", "prod_red", "prod_white")


# ----------------------------------------------------------------- helpers
def downlights(b, xs, ys, r=0.07, trim="metal_brushed", mat="EMIT_warm"):
    """Recessed downlights (8-sided: they are small on screen)."""
    for x in xs:
        for y in ys:
            b.cyl(trim, x, y, CEIL - 0.006, r + 0.015, 0.006, n=8)
            b.cyl(mat, x, y, CEIL - 0.01, r, 0.006, n=8)


def partition(b, x, y0, y1=BACK, mat="paint_white", t=0.12, skirting="plastic_white"):
    """Full-height side partition (x = its left face) with skirting both sides."""
    b.box(mat, x, y0, 0, x + t, y1, H, bevel=0.012, axes="z")
    if skirting:
        b.box(skirting, x - 0.015, y0, 0.01, x, y1, 0.09, bevel=0)
        b.box(skirting, x + t, y0, 0.01, x + t + 0.015, y1, 0.09, bevel=0)


def bed(b, cx, head_y, w=1.6, length=2.05, frame="walnut", headboard="fabric_blue",
        duvet="fabric_cream", throw="fabric_mustard", hb_h=1.25):
    """Bed with its headboard at head_y (against a wall or freestanding)."""
    y0 = head_y - length
    b.box(headboard, cx - w / 2 - 0.1, head_y - 0.1, 0.12, cx + w / 2 + 0.1, head_y, hb_h,
          bevel=0.03, seg=2)
    b.box(frame, cx - w / 2, y0, 0.1, cx + w / 2, head_y - 0.1, 0.3, bevel=0.015)
    for sx in (-1, 1):
        for y in (y0 + 0.08, head_y - 0.2):
            b.box(frame, cx + sx * (w / 2 - 0.08) - 0.035, y - 0.035, 0, cx + sx * (w / 2 - 0.08) + 0.035,
                  y + 0.035, 0.1, bevel=0)
    b.box("bedding", cx - w / 2 + 0.03, y0 + 0.04, 0.3, cx + w / 2 - 0.03, head_y - 0.12, 0.52, bevel=0.05, seg=2)
    b.box(duvet, cx - w / 2 - 0.02, y0, 0.36, cx + w / 2 + 0.02, head_y - 0.62, 0.58, bevel=0.05, seg=2)
    b.box(throw, cx - w / 2 - 0.03, y0 + 0.18, 0.56, cx + w / 2 + 0.03, y0 + 0.6, 0.595, bevel=0.012)
    n = 2 if w > 1.2 else 1
    pw = (w - 0.2) / n
    for i in range(n):
        x0 = cx - w / 2 + 0.1 + i * pw
        b.box("bedding", x0 + 0.03, head_y - 0.5, 0.5, x0 + pw - 0.03, head_y - 0.16, 0.68, bevel=0.06, seg=2)


def nightstand(b, x, y, top_z=0.5, mat="walnut", handle="brass", lamp=True):
    with b.at(x, y, 0):
        cabinet(b, 0.45, 0.4, top_z, body=mat, doors=1, handle=handle)
    if lamp:
        with b.at(x, y, top_z):
            table_lamp(b)


def fridge(b, x0, x1, body="plastic_white", h=2.05, handle="metal_brushed"):
    b.box(body, x0, BACK - 0.66, 0, x1, BACK - 0.02, h, bevel=0.02, seg=2)
    b.box("metal_dark", x0 + 0.01, BACK - 0.667, 1.25, x1 - 0.01, BACK - 0.66, 1.26, bevel=0)
    xh = x0 + 0.06
    b.box(handle, xh - 0.012, BACK - 0.7, 0.8, xh + 0.012, BACK - 0.66, 1.2, bevel=0.004)
    b.box(handle, xh - 0.012, BACK - 0.7, 1.35, xh + 0.012, BACK - 0.66, 1.75, bevel=0.004)


def kitchen_run(b, x0, x1, body="plastic_white", top="marble", hob_x=None, sink_x=None,
                splash="ceramic", handle="metal_brushed", uppers=True, upper_mat=None, hood=True):
    """Base cabinets along the back wall (fronts at y = BACK - 0.6), worktop at 0.9."""
    w = x1 - x0
    with b.at((x0 + x1) / 2, BACK - 0.3, 0):
        cabinet(b, w, 0.6, 0.9, body=body, top=top, doors=max(2, round(w / 0.6)), handle=handle)
    b.box(splash, x0, BACK - 0.012, 0.9, x1, BACK, 1.5, bevel=0)
    if hob_x is not None:
        b.box("trim_black", hob_x - 0.32, BACK - 0.52, 0.9, hob_x + 0.32, BACK - 0.1, 0.906, bevel=0)
        if hood:
            b.box("metal_brushed", hob_x - 0.35, BACK - 0.5, 1.62, hob_x + 0.35, BACK, 1.76, bevel=0.01)
            b.box("metal_brushed", hob_x - 0.14, BACK - 0.28, 1.76, hob_x + 0.14, BACK, 2.3, bevel=0.006)
    if sink_x is not None:
        b.box("metal_brushed", sink_x - 0.27, BACK - 0.5, 0.9, sink_x + 0.27, BACK - 0.12, 0.905, bevel=0)
        b.rod("chrome", (sink_x, BACK - 0.08, 0.9), (sink_x, BACK - 0.08, 1.22), 0.012, n=6)
        b.rod("chrome", (sink_x, BACK - 0.08, 1.22), (sink_x, BACK - 0.3, 1.22), 0.012, n=6)
    if uppers:
        um = upper_mat or body
        xs = [x0]
        while xs[-1] + 0.6 < x1 - 0.05:
            xs.append(xs[-1] + 0.6)
        xs.append(x1)
        for a, c in zip(xs[:-1], xs[1:]):
            if hob_x is not None and hood and a < hob_x + 0.35 and c > hob_x - 0.35:
                continue
            b.box(um, a + 0.003, BACK - 0.36, 1.5, c - 0.003, BACK, 2.25, bevel=0.006)
        b.box("EMIT_warm", x0 + 0.02, BACK - 0.34, 1.49, x1 - 0.02, BACK - 0.31, 1.5, bevel=0)


def rug(b, mat, x0, y0, x1, y1):
    b.box(mat, x0, y0, 0.01, x1, y1, 0.022, bevel=0.006)


def chair_at(b, x, y, rz, tag, **kw):
    with b.at(x, y, 0, rz=rz):
        side_chair(b, **kw)
        b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)


# --- kids' furniture: the game draws kids as a 0.6-scale person --------------
KID_SEAT = 0.28
HIP_KID_CHAIR = (0.0, 0.03, KID_SEAT)


def kid_chair(b, seat="prod_red", frame="oak_light"):
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box(frame, sx * 0.12 - 0.015, sy * 0.12 - 0.015, 0, sx * 0.12 + 0.015, sy * 0.12 + 0.015,
                  KID_SEAT - 0.03, bevel=0.004, axes="z")
    b.box(seat, -0.15, -0.15, KID_SEAT - 0.03, 0.15, 0.15, KID_SEAT, bevel=0.012)
    b.box(seat, -0.14, 0.12, KID_SEAT, 0.14, 0.15, KID_SEAT + 0.25, bevel=0.012)


def kid_table(b, top="plastic_white", legs="prod_yellow", h=0.48, s=0.31):
    b.box(top, -s, -s, h - 0.03, s, s, h, bevel=0.015)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.cyl(legs, sx * (s - 0.05), sy * (s - 0.05), 0, 0.022, h - 0.03, n=8)


def bunk_bed(b, x0, x1, y_back, frame="oak_light", duvet1="prod_blue", duvet2="prod_green"):
    """Bunk bed along the back wall, ladder at the x1 end."""
    y0 = y_back - 0.95
    for x in (x0, x1 - 0.06):
        for y in (y0, y_back - 0.06):
            b.box(frame, x, y, 0, x + 0.06, y + 0.06, 1.95, bevel=0.008)
    for z in (0.2, 1.3):
        b.box(frame, x0, y0, z, x1, y_back, z + 0.12, bevel=0.01)
        b.box("bedding", x0 + 0.07, y0 + 0.05, z + 0.12, x1 - 0.07, y_back - 0.05, z + 0.27, bevel=0.04, seg=2)
        duv = duvet1 if z < 1 else duvet2
        b.box(duv, x0 + 0.06, y0 + 0.03, z + 0.2, x1 - 0.5, y_back - 0.03, z + 0.31, bevel=0.04, seg=2)
        b.box("bedding", x1 - 0.45, y0 + 0.15, z + 0.26, x1 - 0.12, y_back - 0.15, z + 0.38, bevel=0.05, seg=2)
    b.box(frame, x0 + 0.06, y0, 1.55, x1 - 0.5, y0 + 0.04, 1.75, bevel=0.01)      # upper guard rail
    for xr in (x1 - 0.46, x1 - 0.12):                                               # ladder
        b.box(frame, xr - 0.02, y0 - 0.06, 0, xr + 0.02, y0 - 0.02, 1.62, bevel=0.006)
    for k in range(4):
        z = 0.35 + k * 0.32
        b.box(frame, x1 - 0.46, y0 - 0.06, z, x1 - 0.12, y0 - 0.02, z + 0.03, bevel=0.005)


# ===================================================================== prop
def cleaning_cart(b):
    """Janitor's trolley: ~0.9 m long (x) x 0.48 m x 1.1 m, front toward -Y,
    origin bottom-centre. Bin and trim are TINT_cart (the game colours them)."""
    b.smooth_mats |= {"binbag"}
    b.box("plastic_dark", -0.45, -0.24, 0.07, 0.45, 0.24, 0.12, bevel=0.02)          # chassis
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = sx * 0.38, sy * 0.18
            b.cyl("rubber", x, y - 0.013, 0.035, 0.035, 0.026, n=8, axis="y")
            b.box("metal_brushed", x - 0.012, y - 0.022, 0.035, x + 0.012, y + 0.022, 0.07, bevel=0)
    # tall bin with the bag rolled over the rim
    b.box("TINT_cart", 0.03, -0.22, 0.12, 0.44, 0.22, 0.78, bevel=0.025)
    b.box("binbag", 0.02, -0.23, 0.74, 0.45, 0.23, 0.82, bevel=0.02)
    b.ico("binbag", 0.235, 0.0, 0.84, 0.17, subdiv=1, jitter=0.12, scale=(1.1, 1.15, 0.5))
    # shelf tower with a push handle on top
    for y in (-0.22, 0.22):
        b.box("TINT_cart", -0.45, y - 0.02, 0.12, -0.41, y + 0.02, 1.0, bevel=0)
    b.rod("TINT_cart", (-0.43, -0.22, 1.0), (-0.43, 0.22, 1.0), 0.018, n=8)
    for z in (0.5, 0.9):
        b.box("plastic_dark", -0.45, -0.24, z, -0.02, 0.24, z + 0.04, bevel=0)
    # mop bucket + wringer on the lower deck, mop leaning on the tower
    b.cyl("prod_yellow", -0.23, 0.0, 0.12, 0.15, 0.24, n=12, r2=0.165)
    b.box("plastic_dark", -0.33, -0.07, 0.34, -0.13, 0.07, 0.45, bevel=0)
    b.rod("metal_brushed", (-0.2, 0.06, 0.2), (-0.32, 0.13, 1.05), 0.012, n=6)
    # sprays and cloths on the top tray
    for (x, mat) in ((-0.36, "prod_blue"), (-0.26, "prod_green"), (-0.16, "prod_blue")):
        b.cyl(mat, x, -0.1, 0.94, 0.03, 0.14, n=8)
        b.box("plastic_white", x - 0.02, -0.125, 1.08, x + 0.025, -0.08, 1.12, bevel=0)
    b.box("prod_yellow", -0.4, 0.04, 0.94, -0.1, 0.2, 0.98, bevel=0)


# ===================================================================== rooms
def janitor(b):
    """Cleaners' room (2 tiles): supply shelving, utility sink, lockers, carts."""
    W = 4.0
    shell(b, W, floor="vinyl_grey", wall="paint_white", skirting="plastic_dark")
    b.alias["TINT_cart"] = "prod_yellow"     # parked carts: fixed yellow trim in the room
    b.smooth_mats |= {"binbag"}
    b.box("tile_mint", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 1.4, bevel=0)
    b.box("tile_mint", WALL, 0.0, 0.09, WALL + 0.012, BACK - 0.012, 1.4, bevel=0)
    b.box("tile_mint", W - WALL - 0.012, 0.0, 0.09, W - WALL, BACK - 0.012, 1.4, bevel=0)

    # supply shelving on the back wall (wire shelving, two bays)
    sx0, sx1 = 0.3, 2.6
    for x in (sx0, (sx0 + sx1) / 2, sx1):
        for y in (BACK - 0.44, BACK - 0.04):
            b.box("metal_brushed", x - 0.015, y - 0.015, 0, x + 0.015, y + 0.015, 2.0, bevel=0.004, axes="z")
    levels = (0.15, 0.6, 1.05, 1.5, 1.95)
    for z in levels:
        b.box("metal_brushed", sx0, BACK - 0.45, z - 0.02, sx1, BACK - 0.03, z, bevel=0.004, axes="x")
    rng = b.rng
    for z in levels[:-1]:
        x = sx0 + 0.05
        while x < sx1 - 0.2:
            k = rng.random()
            if k < 0.45:                       # detergent jug
                r = rng.uniform(0.06, 0.075)
                hh = rng.uniform(0.22, 0.3)
                b.cyl(PROD[rng.randrange(len(PROD))], x + r, BACK - 0.24, z, r, hh, n=8, bevel=0.01)
                b.cyl("plastic_white", x + r, BACK - 0.24, z + hh, 0.022, 0.04, n=6)
                x += 2 * r + 0.035
            elif k < 0.75:                     # carton
                w = rng.uniform(0.18, 0.28)
                b.box("cardboard", x, BACK - 0.4, z, x + w, BACK - 0.08, z + rng.uniform(0.16, 0.3), bevel=0.006)
                x += w + 0.03
            else:                              # pack of paper rolls
                b.box("plastic_white", x, BACK - 0.38, z, x + 0.24, BACK - 0.1, z + 0.24, bevel=0.03)
                x += 0.27
    for i in range(3):                         # bulk cartons on top
        b.box("cardboard", sx0 + 0.1 + i * 0.75, BACK - 0.42, 1.95, sx0 + 0.65 + i * 0.75, BACK - 0.08, 2.25,
              bevel=0.006)

    # utility sink on the right wall
    sy0, sy1 = 6.2, 7.0
    xs = W - WALL
    b.box("metal_brushed", xs - 0.55, sy0, 0.62, xs, sy1, 0.9, bevel=0.012)
    b.box("metal_dark", xs - 0.5, sy0 + 0.05, 0.86, xs - 0.05, sy1 - 0.05, 0.905, bevel=0)
    for y in (sy0 + 0.05, sy1 - 0.05):
        b.box("metal_brushed", xs - 0.52, y - 0.02, 0, xs - 0.48, y + 0.02, 0.62, bevel=0.004)
    b.box("ceramic", xs - 0.012, sy0 - 0.1, 1.4, xs, sy1 + 0.1, 1.6, bevel=0)
    ym = (sy0 + sy1) / 2
    b.rod("chrome", (xs, ym, 1.15), (xs - 0.22, ym, 1.15), 0.015, n=6)
    b.rod("chrome", (xs - 0.22, ym, 1.15), (xs - 0.22, ym, 1.03), 0.012, n=6)
    # mop and broom rack
    b.box("metal_brushed", xs - 0.06, 7.1, 1.5, xs, 7.8, 1.56, bevel=0.005)
    for (y, kind, mat) in ((7.22, "mop", "prod_blue"), (7.45, "broom", "prod_red"), (7.68, "mop", "prod_green")):
        x = xs - 0.05
        b.rod(mat, (x, y, 0.4), (x, y, 1.58), 0.013, n=6)
        if kind == "mop":
            b.cyl("fabric_cream", x, y, 0.17, 0.07, 0.24, n=8, r2=0.03)
        else:
            b.box("plastic_dark", x - 0.03, y - 0.15, 0.3, x + 0.03, y + 0.15, 0.4, bevel=0.008)
            b.box("prod_yellow", x - 0.025, y - 0.14, 0.18, x + 0.025, y + 0.14, 0.3, bevel=0)

    # lockers on the left wall (fronts face +X)
    with b.at(WALL + 0.225, 3.8, 0, rz=90):
        cabinet(b, 2.4, 0.45, 1.95, body="locker_blue", doors=4, handle="metal_brushed")
        for i in range(4):
            x = -1.2 + 0.3 + i * 0.6
            for k in range(3):
                b.box("metal_dark", x - 0.12, -0.229, 1.62 + k * 0.06, x + 0.12, -0.224, 1.645 + k * 0.06,
                      bevel=0)

    # two parked cleaning carts along the right wall, fronts facing the room
    for y in (3.25, 4.4):
        with b.at(W - WALL - 0.3, y, 0, rz=-90):
            cleaning_cart(b)
    # mop bucket on castors, floor drain, wet-floor sign
    with b.at(2.25, 6.35, 0):
        b.cyl("prod_yellow", 0, 0, 0.05, 0.18, 0.3, n=14, r2=0.2, bevel=0.012)
        b.box("plastic_dark", -0.16, -0.08, 0.35, 0.02, 0.08, 0.5, bevel=0.012)
        b.rod("metal_brushed", (0.05, 0.02, 0.15), (0.12, 0.12, 1.35), 0.013, n=6)
        for a in range(4):
            t = math.radians(45 + 90 * a)
            b.cyl("rubber", 0.16 * math.cos(t), 0.16 * math.sin(t), 0, 0.025, 0.05, n=6)
    b.box("metal_dark", 2.45, 5.45, 0.01, 2.75, 5.75, 0.016, bevel=0)
    with b.at(0.75, 1.35, 0, rz=25):
        for sg in (-1, 1):
            with b.at(0, sg * 0.1, 0, rx=sg * 12):
                b.box("prod_yellow", -0.16, -0.008, 0.0, 0.16, 0.008, 0.64, bevel=0.004)
                b.box("plastic_dark", -0.12, sg * 0.008 - 0.002, 0.36, 0.12, sg * 0.008 + 0.002, 0.44, bevel=0)

    linear_light(b, 0.5, W - 0.5, 2.4)
    linear_light(b, 0.5, W - 0.5, 5.6)

    # people: two cleaners (lockers, sink), one fetching supplies, one at the carts
    b.anchor("staff", 0.97, 3.8, 0, facing=-90, tag="locker")
    b.anchor("staff", 2.95, 6.6, 0, facing=90, tag="sink")
    b.anchor("stand", 1.45, 6.95, 0, facing=180, tag="shelf")
    b.anchor("stand", 3.5, 2.25, 0, facing=180, tag="cart")


def apt_studio(b):
    """Studio flat (4 tiles): bed + sofa in one space, kitchenette, desk,
    dining for two, bathroom pod at the back right."""
    W = 8.0
    shell(b, W, floor="wood_floor_light", wall="paint_white", skirting="plastic_white")
    b.box("paint_sage", 2.85, BACK - 0.02, 0.09, 6.4, BACK, CEIL, bevel=0)

    # kitchenette
    fridge(b, WALL + 0.02, 0.78, body="plastic_white")
    kitchen_run(b, 0.8, 2.75, body="oak_light", top="marble", hob_x=1.25, sink_x=2.25)

    # bed against the sage wall, nightstands, wardrobe
    bed(b, 4.2, BACK - 0.02, w=1.5, length=2.05, frame="oak", headboard="fabric_cream",
        duvet="bedding", throw="fabric_terracotta", hb_h=1.15)
    nightstand(b, 3.15, BACK - 0.25, mat="oak", handle="brass")
    nightstand(b, 5.25, BACK - 0.25, mat="oak", handle="brass")
    with b.at(5.97, BACK - 0.3, 0):
        cabinet(b, 0.72, 0.6, 2.3, body="plastic_white", doors=2, handle="brass")
    with b.at(4.2, BACK - 0.02, 0):
        wall_art(b, 1.2, 0.55, z=1.55, art="fabric_terracotta", art2="paint_sage")

    # bathroom pod (back right): side wall, front wall with a door
    bx0 = 6.4
    partition(b, bx0, 4.7, BACK, mat="paint_white", t=0.1)
    b.box("paint_white", bx0, 4.6, 0, 6.75, 4.7, CEIL, bevel=0)
    b.box("paint_white", 7.55, 4.6, 0, W - WALL, 4.7, CEIL, bevel=0.01, axes="z")
    b.box("paint_white", 6.75, 4.6, 2.1, 7.55, 4.7, CEIL, bevel=0)
    b.box("oak_light", 6.77, 4.61, 0.01, 7.53, 4.65, 2.08, bevel=0.01)
    b.box("brass", 7.4, 4.57, 1.0, 7.46, 4.61, 1.04, bevel=0.004)
    b.box("GLASS_partition", 6.85, 4.6, 2.18, 7.45, 4.7, 2.45, bevel=0)

    # desk on the right wall (sitter faces +X)
    with b.at(7.6, 3.1, 0, rz=90):
        desk(b, 1.2, 0.6, top="oak_light", frame="metal_black")
    with b.at(7.75, 3.1, 0, rz=-90):
        monitor(b, 0.55, 0.33, z=0.95)
    with b.at(7.45, 3.1, 0.74, rz=-90):
        keyboard(b)
    b.box("oak_light", W - WALL - 0.25, 2.5, 1.55, W - WALL, 3.7, 1.58, bevel=0.006)
    for i in range(6):
        y = 2.6 + i * 0.09
        b.box(PROD[i % 5], W - WALL - 0.22, y, 1.58, W - WALL - 0.04, y + 0.06, 1.8 - 0.03 * (i % 3), bevel=0.004)
    with b.at(6.95, 3.1, 0, rz=90):
        office_chair(b, fabric="fabric_terracotta")
        b.anchor("seat", *HIP_OFFICE_CHAIR, tag="desk")

    # sofa for two facing the camera, coffee table, rug
    rug(b, "rug", 2.95, 2.75, 5.15, 5.05)
    with b.at(4.05, 4.45, 0):
        sofa(b, 1.7, 0.85, fabric="fabric_terracotta", legs="oak", seats=2)
        for hip in sofa_hips(1.7, 0.85, 2):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(4.05, 3.35, 0):
        coffee_table(b, 0.9, 0.5, top="oak")
    with b.at(2.95, 4.6, 0):
        floor_lamp(b)

    # dining for two (sideways)
    dx, dy = 1.55, 4.6
    with b.at(dx, dy, 0):
        dining_table(b, 0.75, 0.75, top="oak_light", frame="metal_black")
    chair_at(b, dx - 0.62, dy, 90, "dining", seat="fabric_cream", wood="oak")
    chair_at(b, dx + 0.62, dy, -90, "dining", seat="fabric_cream", wood="oak")
    with b.at(dx, dy, 0):
        pendant(b, drop=1.25, ceiling=CEIL, shade="paint_sage", style="cone", r=0.2)
    with b.at(dx, dy, 0.75):
        plant(b, h=0.28, pot_r=0.06, style="bush", pot="ceramic")
    with b.at(0.55, 1.1, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="ceramic")

    downlights(b, (1.5, 4.0, 6.0), (1.8, 6.2))

    b.anchor("stand", 1.2, 6.95, 0, facing=180, tag="kitchen")
    b.anchor("stand", 5.8, 1.35, 0, facing=0, tag="window")
    b.anchor("stand", 5.97, 6.9, 0, facing=180, tag="wardrobe")


def apt_1bed(b):
    """One-bed flat (6 tiles): living, kitchen with a 2-stool island, bedroom
    behind a partition (open at the front so the camera sees in)."""
    W = 12.0
    shell(b, W, floor="wood_floor", wall="paint_warm", skirting="plastic_white")
    b.box("paint_slate", WALL, BACK - 0.02, 0.09, 4.95, BACK, CEIL, bevel=0)

    # living: sofa against the back wall facing the camera, TV on the left wall
    rug(b, "rug", 1.0, 5.1, 4.0, 7.7)
    with b.at(2.5, BACK - 0.53, 0):
        sofa(b, 2.4, 0.95, fabric="fabric_olive", legs="walnut", seats=3)
        for hip in sofa_hips(2.4, 0.95, 3):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(2.5, BACK - 0.02, 0):
        wall_art(b, 1.5, 0.7, z=1.45, art="fabric_mustard", art2="paint_white")
    with b.at(2.5, 6.0, 0):
        coffee_table(b, 1.1, 0.6, top="walnut")
    with b.at(WALL + 0.22, 5.5, 0, rz=90):
        cabinet(b, 1.8, 0.42, 0.5, body="walnut", doors=3, handle="brass")
    with b.at(WALL, 5.5, 0, rz=90):
        tv(b, 1.4, 0.8, z=1.05)
    with b.at(0.62, 7.3, 0):
        floor_lamp(b)
    with b.at(4.35, 7.35, 0):
        plant(b, h=1.3, pot_r=0.2, style="blades", pot="pot_dark")

    # kitchen run + fridge, island with two stools facing the kitchen
    kitchen_run(b, 5.1, 7.4, body="paint_slate", top="marble", hob_x=5.5, sink_x=6.85,
                handle="brass", upper_mat="plastic_white")
    fridge(b, 7.45, 8.1, body="metal_brushed", handle="metal_dark")
    b.box("walnut", 5.65, 4.95, 0.0, 7.35, 5.55, 0.88, bevel=0.012)
    b.box("marble", 5.55, 4.6, 0.88, 7.45, 5.6, 0.92, bevel=0.01, seg=2)
    for x in (6.1, 6.9):
        with b.at(x, 4.22, 0, rz=180):
            bar_stool(b, seat="leather_tan", frame="brass", h=0.66)
            b.anchor("seat", *hip_stool(0.67), tag="stool")
        with b.at(x, 5.1, 0):
            pendant(b, drop=1.3, ceiling=CEIL, shade="brass", style="globe", r=0.13)

    # partition and bedroom
    partition(b, 8.3, 2.6, BACK, mat="paint_warm")
    rug(b, "rug_blue", 8.9, 4.4, 11.4, 7.7)
    bx = 10.15
    bed(b, bx, BACK - 0.02, w=1.6, length=2.05, frame="walnut", headboard="paint_slate",
        duvet="bedding", throw="fabric_mustard")
    nightstand(b, 9.05, BACK - 0.25)
    nightstand(b, 11.25, BACK - 0.25)
    with b.at(bx, BACK - 0.02, 0):
        wall_art(b, 1.1, 0.6, z=1.55, art="fabric_olive", art2="fabric_mustard")
    with b.at(11.6, 3.6, 0, rz=-90):
        cabinet(b, 1.8, 0.6, 2.3, body="walnut", doors=3, handle="brass")
    with b.at(9.15, 3.3, 0, rz=-20):
        armchair(b, fabric="fabric_mustard")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")

    downlights(b, (1.4, 3.6, 5.6, 9.2, 11.0), (2.0, 5.6))

    b.anchor("stand", 5.45, 6.95, 0, facing=180, tag="kitchen")
    b.anchor("stand", 2.5, 1.0, 0, facing=0, tag="window")
    b.anchor("stand", 10.95, 3.6, 0, facing=90, tag="wardrobe")


def apt_3bed(b):
    """Family flat (10 tiles): kids' room (bunk bed, toys, kids' table), living,
    kitchen + dining for 4, master bedroom."""
    W = 20.0
    shell(b, W, floor="wood_floor_light", wall="paint_warm", skirting="plastic_white")
    b.alias.update({"prod_white": "plastic_white", "paint_teal": "fabric_blue", "metal_dark": "metal_black",
                    "paint_white": "plastic_white", "rug_blue": "rug"})

    # --- kids' room (x 0.1 - 4.6) ------------------------------------------
    b.box("paint_kids", WALL, BACK - 0.02, 0.09, 4.6, BACK, CEIL, bevel=0)
    for (y, z, r, mat) in ((1.6, 2.2, 0.22, "prod_yellow"), (2.5, 1.7, 0.15, "prod_red"),
                           (3.4, 2.4, 0.18, "prod_blue"), (4.4, 1.9, 0.12, "prod_green")):
        b.cyl(mat, WALL, y, z, r, 0.008, n=16, axis="x")                      # wall dots
    rug(b, "rug_kids", 0.7, 1.9, 4.1, 5.6)
    bunk_bed(b, 0.25, 2.35, BACK - 0.02, frame="oak_light", duvet1="prod_blue", duvet2="prod_green")
    # cubby toy shelf with bins
    b.box("oak_light", 2.6, BACK - 0.4, 0, 4.45, BACK - 0.02, 0.9, bevel=0.01)
    for i in range(3):
        for k in range(2):
            x0 = 2.66 + i * 0.6
            b.box(PROD[(i + 2 * k) % 5], x0, BACK - 0.42, 0.06 + k * 0.43, x0 + 0.5, BACK - 0.1,
                  0.38 + k * 0.43, bevel=0.02)
    for i in range(4):                                                         # blocks on top
        b.box(PROD[i], 2.8 + i * 0.22, BACK - 0.3, 0.9, 2.95 + i * 0.22, BACK - 0.15, 1.05 + 0.04 * (i % 2),
              bevel=0.01)
    # kids' table with two kid chairs (sideways), toys on the floor
    kx, ky = 2.4, 3.8
    with b.at(kx, ky, 0):
        kid_table(b)
    for (sx, rz, mat) in ((-1, 90, "prod_red"), (1, -90, "prod_blue")):
        with b.at(kx + sx * 0.45, ky, 0, rz=rz):
            kid_chair(b, seat=mat)
            b.anchor("seat", *HIP_KID_CHAIR, tag="KID")
    b.sphere("prod_red", 1.2, 2.5, 0.13, 0.12, u=12, v=8)
    for i in range(5):
        b.box(PROD[i], 3.3 + 0.18 * (i % 2), 2.3 + 0.02 * i, 0.01 + 0.13 * (i // 2),
              3.43 + 0.18 * (i % 2), 2.43 + 0.02 * i, 0.14 + 0.13 * (i // 2), bevel=0.008)
    with b.at(1.0, 7.2, 0.35):                                                  # teddy on the lower bunk
        b.sphere("fabric_mustard", 0, 0, 0.12, 0.11, u=10, v=6)
        b.sphere("fabric_mustard", 0, 0, 0.3, 0.08, u=10, v=6)
    partition(b, 4.6, 2.6, BACK, mat="paint_warm")

    # --- living (x 4.7 - 9.3) ------------------------------------------------
    rug(b, "rug", 5.4, 5.1, 8.6, 7.7)
    with b.at(7.0, BACK - 0.53, 0):
        sofa(b, 2.5, 0.95, fabric="fabric_rose", legs="oak", seats=3)
        for hip in sofa_hips(2.5, 0.95, 3):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(7.0, BACK - 0.02, 0):
        wall_art(b, 1.4, 0.7, z=1.45, art="paint_teal", art2="fabric_mustard")
    with b.at(7.0, 6.0, 0):
        coffee_table(b, 1.2, 0.6, top="oak")
    with b.at(8.85, 5.95, 0, rz=-90):
        armchair(b, fabric="fabric_mustard")
        b.anchor("seat", *HIP_ARMCHAIR, tag="armchair")
    with b.at(4.72 + 0.22, 5.9, 0, rz=90):
        cabinet(b, 1.6, 0.42, 0.5, body="oak", doors=2, handle="metal_black")
    with b.at(4.72, 5.9, 0, rz=90):
        tv(b, 1.3, 0.75, z=1.05)

    # --- kitchen + dining (x 9.4 - 13.6) ---------------------------------------
    kitchen_run(b, 9.5, 12.8, body="plastic_white", top="oak", hob_x=10.3, sink_x=12.0,
                handle="metal_black", upper_mat="paint_kids")
    fridge(b, 12.85, 13.5, body="plastic_white", handle="metal_black")
    b.box("plastic_white", 10.05, 5.25, 0.0, 12.15, 5.95, 0.88, bevel=0.012)
    b.box("oak", 10.0, 5.2, 0.88, 12.2, 6.0, 0.92, bevel=0.01, seg=2)
    with b.at(10.6, 5.6, 0.92):
        b.cyl("ceramic", 0, 0, 0, 0.16, 0.08, n=12, r2=0.2)
        for i in range(3):
            b.sphere(("prod_red", "prod_yellow", "prod_green")[i], -0.06 + i * 0.06, 0.02 * (i - 1), 0.1,
                     0.045, u=8, v=5)
    dx, dy = 11.1, 3.5
    with b.at(dx, dy, 0):
        dining_table(b, 1.5, 0.9, top="oak", frame="metal_black")
    for sx in (-0.4, 0.4):
        chair_at(b, dx + sx, dy + 0.65, 0, "dining", seat="fabric_rose", wood="oak")
    chair_at(b, dx - 1.18, dy, 90, "dining", seat="fabric_rose", wood="oak")
    chair_at(b, dx + 1.18, dy, -90, "dining", seat="fabric_rose", wood="oak")
    with b.at(dx, dy, 0):
        pendant(b, drop=1.25, ceiling=CEIL, shade="metal_black", style="drum", r=0.3)
    # entry console
    with b.at(14.45, BACK - 0.22, 0):
        cabinet(b, 1.3, 0.4, 0.8, body="oak", doors=2, handle="metal_black")
    b.box("metal_black", 14.0, BACK - 0.03, 1.1, 14.9, BACK, 1.95, bevel=0.006)
    b.box("metal_brushed", 14.04, BACK - 0.036, 1.14, 14.86, BACK - 0.03, 1.91, bevel=0)   # mirror
    with b.at(14.0, BACK - 0.22, 0.8):
        plant(b, h=0.45, pot_r=0.09, style="bush", pot="ceramic")

    # --- master bedroom (x 15.4 - 19.9) ----------------------------------------
    partition(b, 15.3, 2.6, BACK, mat="paint_warm")
    rug(b, "rug_blue", 16.1, 4.3, 19.1, 7.7)
    bx = 17.6
    bed(b, bx, BACK - 0.02, w=1.8, length=2.1, frame="walnut", headboard="fabric_blue",
        duvet="bedding", throw="fabric_rose")
    nightstand(b, 16.4, BACK - 0.25)
    nightstand(b, 18.8, BACK - 0.25)
    with b.at(bx, BACK - 0.02, 0):
        wall_art(b, 1.2, 0.6, z=1.6, art="fabric_rose", art2="fabric_blue")
    with b.at(19.65, 3.6, 0, rz=-90):
        cabinet(b, 1.6, 0.5, 0.85, body="walnut", doors=3, handle="brass")
    b.box("metal_black", W - WALL - 0.03, 3.1, 1.15, W - WALL, 4.1, 1.95, bevel=0.006)
    b.box("metal_brushed", W - WALL - 0.036, 3.14, 1.19, W - WALL - 0.03, 4.06, 1.91, bevel=0)   # mirror
    with b.at(16.35, 3.0, 0, rz=25):
        armchair(b, fabric="fabric_blue")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(19.4, 1.2, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="pot_dark")

    downlights(b, (1.6, 3.4, 6.0, 8.2, 10.4, 12.4, 16.6, 18.6), (2.0, 5.4))

    # people
    b.anchor("stand", 10.3, 6.95, 0, facing=180, tag="kitchen")
    b.anchor("stand", 11.4, 6.45, 0, facing=0, tag="kitchen")
    b.anchor("stand", 7.0, 1.0, 0, facing=0, tag="window")
    b.anchor("stand", 19.05, 3.6, 0, facing=90, tag="dresser")
    b.anchor("stand", 1.3, 6.35, 0, facing=180, tag="KID")   # at the bunk bed


# --- penthouse ------------------------------------------------------------------
GLASS_Y = 7.6


def _glass_back_shell(b, W, floor="stone_light", wall="paint_warm", ceiling="paint_white"):
    """Shell whose back is a floor-to-ceiling window at y = GLASS_Y, with a
    night-city backdrop behind it (still inside the 8 m depth)."""
    b.alias.update(ROOM_ALIAS)
    b.box(floor, WALL, 0, 0, W - WALL, GLASS_Y, 0.01, bevel=0)
    b.box("city_block", WALL, GLASS_Y, 0, W - WALL, D - 0.03, 0.01, bevel=0)       # terrace edge outside
    b.box(wall, 0, 0, 0, WALL, D, H, bevel=0.012, axes="z")
    b.box(wall, W - WALL, 0, 0, W, D, H, bevel=0.012, axes="z")
    b.box(ceiling, WALL, 0, CEIL, W - WALL, D, H, bevel=0)
    b.box("wood_dark", WALL, 0.0, 0.01, WALL + 0.015, GLASS_Y, 0.09, bevel=0)
    b.box("wood_dark", W - WALL - 0.015, 0.0, 0.01, W - WALL, GLASS_Y, 0.09, bevel=0)
    # glazing: sill, head, mullions every ~2 m, one big pane
    b.box("metal_black", WALL, GLASS_Y - 0.03, 0.0, W - WALL, GLASS_Y + 0.03, 0.06, bevel=0)
    b.box("metal_black", WALL, GLASS_Y - 0.03, CEIL - 0.06, W - WALL, GLASS_Y + 0.03, CEIL, bevel=0)
    n = int(round((W - 2 * WALL) / 2.0))
    for i in range(n + 1):
        x = WALL + i * (W - 2 * WALL) / n
        x = min(max(x, WALL + 0.025), W - WALL - 0.025)
        b.box("metal_black", x - 0.025, GLASS_Y - 0.03, 0.06, x + 0.025, GLASS_Y + 0.03, CEIL - 0.06, bevel=0)
    b.box("GLASS_window", WALL, GLASS_Y - 0.006, 0.06, W - WALL, GLASS_Y + 0.006, CEIL - 0.06, bevel=0)
    # night city: sky, tower silhouettes with lit windows, a glow strip at the horizon
    b.box("city_night", WALL, D - 0.03, 0, W - WALL, D, H, bevel=0)
    b.box("EMIT_city_blue", WALL, D - 0.035, 0.0, W - WALL, D - 0.03, 0.18, bevel=0)
    rng = b.rng
    x = WALL + 0.1
    while x < W - WALL - 0.6:
        w = rng.uniform(0.9, 2.2)
        w = min(w, W - WALL - 0.1 - x)
        top = rng.choice((rng.uniform(0.5, 1.4), rng.uniform(1.6, 3.4)))
        y0 = D - 0.12 if rng.random() < 0.5 else D - 0.2
        b.box("city_block", x, y0, 0.0, x + w, D - 0.04, top, bevel=0)
        lit = "EMIT_city" if rng.random() < 0.75 else "EMIT_city_blue"
        cols = max(1, int(w / 0.22))
        rows = max(1, int((top - 0.15) / 0.2))
        for c in range(cols):
            for r in range(rows):
                if rng.random() < 0.45:
                    wx = x + 0.07 + c * (w - 0.1) / cols
                    wz = 0.12 + r * 0.2
                    b.quad_y(lit, wx, wz, wx + 0.07, wz + 0.09, y0 - 0.002)
        if top > 1.5 and rng.random() < 0.6:
            b.box("EMIT_city_blue", x + w * 0.45, y0 + 0.02, top, x + w * 0.55, y0 + 0.06, top + 0.12, bevel=0)
        x += w + rng.uniform(0.05, 0.4)


def grand_piano(b):
    """Grand piano in a local frame: keyboard along x at y in [-0.18, 0],
    body extending to +y; the pianist sits at y = -0.54 facing +y."""
    pts = [(-0.75, 0.0), (0.75, 0.0), (0.75, 0.35), (0.62, 0.68), (0.36, 0.92), (0.2, 1.15), (0.13, 1.42),
           (0.04, 1.66), (-0.16, 1.83), (-0.42, 1.88), (-0.64, 1.82), (-0.75, 1.66)]
    b.prism("piano_black", pts, 0.68, 1.0, axis="z", bevel=0.015)
    b.box("piano_black", -0.75, -0.18, 0.68, 0.75, 0.0, 0.72, bevel=0.008)          # key bed
    b.box("plastic_white", -0.71, -0.16, 0.72, 0.71, -0.01, 0.745, bevel=0.003)      # white keys
    for o in range(7):                                                               # black key groups
        x0 = -0.68 + o * 0.2
        b.box("piano_black", x0, -0.06, 0.745, x0 + 0.05, -0.0, 0.765, bevel=0)
        b.box("piano_black", x0 + 0.085, -0.06, 0.745, x0 + 0.165, -0.0, 0.765, bevel=0)
    for sx in (-1, 1):                                                               # cheek blocks
        b.box("piano_black", sx * 0.73 - 0.02, -0.19, 0.68, sx * 0.73 + 0.02, 0.0, 0.8, bevel=0.006)
    b.box("piano_black", -0.71, -0.02, 0.745, 0.71, 0.03, 0.95, bevel=0.006)        # fallboard back
    for (x, y) in ((-0.62, 0.12), (0.62, 0.12), (-0.45, 1.6)):
        b.cyl("piano_black", x, y, 0.0, 0.05, 0.68, n=10, r2=0.04)
        b.cyl("brass", x, y, 0.0, 0.035, 0.04, n=8)
    b.box("piano_black", -0.06, 0.12, 0.08, 0.06, 0.2, 0.68, bevel=0.01)              # pedal lyre
    for i in (-1, 0, 1):
        b.box("brass", i * 0.05 - 0.012, 0.06, 0.07, i * 0.05 + 0.012, 0.13, 0.085, bevel=0)
    # lid propped open on the bentside, hinged along the straight left side
    lid = [(x + 0.75, y) for (x, y) in [(-0.75, 0.35), (0.75, 0.35)] + pts[3:]]
    with b.at(-0.75, 0.0, 1.0, ry=-38):
        b.prism("piano_black", lid, 0.0, 0.018, axis="z", bevel=0.004)
    a = math.radians(38)
    b.rod("piano_black", (0.25, 0.75, 1.0), (-0.75 + math.cos(a), 0.75, 1.0 + math.sin(a)), 0.008, n=4)
    # bench
    b.box("piano_black", -0.4, -0.71, 0.44, 0.4, -0.37, 0.5, bevel=0.02, seg=2)
    for sx in (-1, 1):
        for sy in (-0.68, -0.4):
            b.box("piano_black", sx * 0.36 - 0.02, sy - 0.02, 0, sx * 0.36 + 0.02, sy + 0.02, 0.44, bevel=0.004)


def chandelier(b, x, y, length=1.8, drop=1.15, n=5):
    zb = CEIL - drop
    b.box("brass", x - length / 2, y - 0.02, zb + 0.12, x + length / 2, y + 0.02, zb + 0.15, bevel=0.006)
    for ex in (x - length / 2 + 0.1, x + length / 2 - 0.1):
        b.rod("brass", (ex, y, zb + 0.15), (ex, y, CEIL), 0.004, n=4, caps=False)
    for i in range(n):
        gx = x - length / 2 + 0.15 + i * (length - 0.3) / (n - 1)
        b.rod("brass", (gx, y, zb + 0.12), (gx, y, zb + 0.06), 0.006, n=4)
        b.sphere("EMIT_warm", gx, y, zb, 0.075, u=10, v=6)


def penthouse(b):
    """Penthouse (16 tiles): lounge with two sofas, grand piano, dining for 6,
    home bar, master suite with a freestanding bath; full-height back window
    over a night-city backdrop."""
    W = 32.0
    _glass_back_shell(b, W, floor="stone_light", wall="paint_warm")
    b.smooth_mats |= {"fabric_boucle"}
    b.alias.update({"bottle_green": "bottle_amber", "metal_dark": "stone_dark", "rug_blue": "rug",
                    "wood_dark": "walnut"})
    # cove light along the glass + downlights
    b.box("EMIT_warm", WALL, GLASS_Y - 0.3, CEIL - 0.012, W - WALL, GLASS_Y - 0.22, CEIL - 0.004, bevel=0)

    # --- lounge (x 0.4 - 8.6) ---------------------------------------------------
    rug(b, "rug", 1.3, 3.5, 7.6, 7.1)
    with b.at(4.2, 6.55, 0):
        sofa(b, 2.7, 1.0, fabric="fabric_boucle", legs="walnut", seats=3)
        for hip in sofa_hips(2.7, 1.0, 3):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(6.75, 4.7, 0, rz=-90):
        sofa(b, 1.9, 0.95, fabric="fabric_boucle", legs="walnut", seats=2)
        for hip in sofa_hips(1.9, 0.95, 2):
            b.anchor("seat", *hip, tag="sofa")
    with b.at(1.75, 4.7, 0, rz=90):
        armchair(b, fabric="velvet_navy", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="armchair")
    with b.at(4.2, 4.9, 0):
        coffee_table(b, 1.4, 0.8, h=0.38, top="stone_dark", frame="brass")
    with b.at(4.2, 4.9, 0.38):
        b.cyl("brass", -0.3, 0.1, 0, 0.09, 0.22, n=12, r2=0.05)
        b.box("fabric_mustard", 0.1, -0.15, 0, 0.4, 0.05, 0.05, bevel=0.01)
    with b.at(0.7, 7.05, 0):
        plant(b, h=1.7, pot_r=0.26, style="blades", pot="pot_dark")
    with b.at(7.6, 6.6, 0):
        floor_lamp(b)

    # --- grand piano (pianist faces +X) -------------------------------------------
    with b.at(10.1, 5.0, 0, rz=-90):
        grand_piano(b)
        b.anchor("seat", 0.0, -0.54, 0.5, facing=180, tag="piano")
    with b.at(13.0, 4.9, 0):
        b.cyl("stone_dark", 0, 0, 0, 0.22, 1.0, n=12, bevel=0.01)                   # plinth + sculpture
        b.ico("brass", 0, 0, 1.25, 0.22, subdiv=1, scale=(0.8, 0.8, 1.2))

    # --- dining for six -------------------------------------------------------------
    dx, dy = 16.6, 4.3
    with b.at(dx, dy, 0):
        dining_table(b, 2.4, 1.0, top="walnut", frame="brass")
    for i in range(4):
        chair_at(b, dx - 0.9 + 0.6 * i, dy + 0.7, 0, "dining", seat="velvet_navy", wood="walnut")
    chair_at(b, dx - 1.68, dy, 90, "dining", seat="velvet_navy", wood="walnut")
    chair_at(b, dx + 1.68, dy, -90, "dining", seat="velvet_navy", wood="walnut")
    chandelier(b, dx, dy, length=1.9, drop=1.2)
    with b.at(dx, GLASS_Y - 0.33, 0):
        cabinet(b, 2.8, 0.45, 0.72, body="walnut", top="stone_dark", doors=4, handle="brass")
    for i, h in enumerate((0.35, 0.25, 0.42)):
        b.cyl(("ceramic", "brass", "ceramic")[i], dx - 0.9 + i * 0.25, GLASS_Y - 0.33, 0.72, 0.07, h, n=10, r2=0.04)

    # --- home bar -------------------------------------------------------------------
    b.box("walnut", 20.3, 4.65, 0.0, 23.3, 5.2, 1.05, bevel=0.012)
    for i in range(10):
        x0 = 20.32 + i * 0.296
        b.box("brass", x0 + 0.13, 4.62, 0.1, x0 + 0.165, 4.66, 0.98, bevel=0)
    b.box("stone_dark", 20.22, 4.45, 1.05, 23.38, 5.28, 1.1, bevel=0.012, seg=2)
    with b.at(21.8, 6.85, 0):
        cabinet(b, 3.0, 0.5, 0.95, body="walnut", top="stone_dark", doors=6, handle="brass")
    for i in range(12):
        x = 20.5 + i * 0.24
        mat = ("bottle_green", "bottle_amber", "bottle_clear")[i % 3]
        b.cyl(mat, x, 6.85, 0.95, 0.035, 0.22, n=6)
        b.cyl(mat, x, 6.85, 1.17, 0.035, 0.1, n=6, r2=0.012)
    for x in (21.0, 22.6):
        with b.at(x, 4.85, 0):
            pendant(b, drop=1.3, ceiling=CEIL, shade="brass", style="cone", r=0.16)
    for x in (21.3, 22.3):
        with b.at(x, 3.95, 0, rz=180):
            bar_stool(b, seat="velvet_navy", frame="brass", h=0.78)
            b.anchor("seat", *hip_stool(0.79), tag="bar")

    # --- master suite (x 24.4 - 31.9) -----------------------------------------------
    y0s, y1s = 2.4, GLASS_Y - 0.05
    b.box("walnut", 24.3, y0s, 0.0, 24.42, y1s, 0.08, bevel=0.004)
    b.box("walnut", 24.3, y0s, CEIL - 0.08, 24.42, y1s, CEIL, bevel=0.004)
    yy = y0s
    while yy < y1s - 0.05:
        b.box("walnut", 24.31, yy, 0.08, 24.41, yy + 0.05, CEIL - 0.08, bevel=0)
        yy += 0.15
    rug(b, "rug_blue", 25.6, 3.8, 29.8, 7.3)
    bx = 27.6
    bed(b, bx, 7.25, w=2.0, length=2.2, frame="walnut", headboard="velvet_navy", duvet="fabric_boucle",
        throw="fabric_mustard", hb_h=1.35)
    for x in (26.3, 28.9):
        nightstand(b, x, 6.95, mat="walnut", handle="brass")
    with b.at(30.4, 2.9, 0, s=(1.0, 0.55, 1.0)):                                       # freestanding bath
        b.cyl("ceramic", 0, 0, 0, 0.82, 0.58, n=20, r2=0.9, bevel=0.03, seg=2)
        b.cyl("metal_dark", 0, 0, 0.57, 0.8, 0.012, n=20)
    b.rod("brass", (29.3, 2.9, 0), (29.3, 2.9, 0.95), 0.018, n=8)
    b.rod("brass", (29.3, 2.9, 0.95), (29.45, 2.9, 0.95), 0.014, n=6)
    with b.at(31.6, 5.75, 0, rz=-90):
        cabinet(b, 2.3, 0.6, 2.4, body="walnut", doors=3, handle="brass")
    with b.at(25.0, 6.9, 0):
        plant(b, h=1.4, pot_r=0.22, style="blades", pot="pot_dark")

    downlights(b, (2.0, 6.0, 10.0, 13.4, 21.8, 26.0, 29.6), (1.8, 4.6), r=0.06, trim="brass")

    # people: by the window (x3), behind the bar, at the wardrobe
    b.anchor("stand", 2.0, 7.15, 0, facing=180, tag="window")
    b.anchor("stand", 22.25, 5.85, 0, facing=0, tag="bar")
    b.anchor("stand", 13.6, 7.15, 0, facing=180, tag="window")
    b.anchor("stand", 29.7, 7.15, 0, facing=180, tag="window")
    b.anchor("stand", 30.95, 5.75, 0, facing=90, tag="wardrobe")
