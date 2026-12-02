"""Batch C rooms (economy update): everyday retail.

convenience, pharmacy, bookshop, florist, electronics, supermarket.

Same frame as rooms.py: x in [0, W], y in [0, 8] going back from the open
front, z up, no front wall. Each store has its own palette and silhouette;
its defining feature faces the front camera and the front ~1.5 m stays clear.
People anchors (b.anchor) follow the conventions documented in rooms.py.
"""

import math

from . import materials
from .props import (HIP_ARMCHAIR, HIP_SIDE_CHAIR, armchair, downlight, floor_lamp, pendant,
                    plant, round_table, side_chair, wall_art)
from .rooms import BACK, CEIL, PRODUCT_MATS, WALL, linear_light, panel_grid, shell

# --------------------------------------------------------------- materials
R = materials.register
R("EMIT_coldcase", "#EEF5FF", 0.3, emit="#DCEBFF", strength=3.0)   # fridge interiors
R("paint_signal_red", "#C2392F", 0.6)                                # convenience accent
R("paint_mint", "#CFE7DA", 0.8)                                      # pharmacy walls
R("floor_graphite", "#232528", 0.25)                                 # electronics floor
R("paint_sage_light", "#AFC0A6", 0.85)                                     # florist back wall
R("tile_terracotta", "#B5674A", 0.6)                                 # florist floor
R("paper_kraft", "#BB9165", 0.9)
R("paint_fresh_green", "#4F9A5C", 0.7)                               # supermarket accent
R("EMIT_neon_rose", "#FFD6E6", 0.4, emit="#FF5FA2", strength=3.5)    # florist neon
R("EMIT_tv_teal", "#0E1318", 0.2, emit="#33CFC4", strength=3.5)      # screen wall content
R("EMIT_tv_violet", "#0E1318", 0.2, emit="#8466FF", strength=2.5)
R("EMIT_tv_orange", "#0E1318", 0.2, emit="#FF9C5A", strength=2.5)
BOOKS = []
for _n, _c in (("red", "#8C302A"), ("navy", "#26355A"), ("green", "#2F5A43"),
               ("ochre", "#C28E33"), ("cream", "#E6DAC0"), ("teal", "#2B6C6E")):
    R(f"book_spine_{_n}", _c, 0.7)
    BOOKS.append(f"book_spine_{_n}")
BLOOMS = []
for _n, _c in (("red", "#C9233B"), ("pink", "#EC7FAE"), ("yellow", "#F4C531"),
               ("white", "#F5F2EA"), ("purple", "#7C4DAA"), ("orange", "#F07B2B")):
    R(f"bloom_{_n}", _c, 0.6)
    BLOOMS.append(f"bloom_{_n}")
PRODUCE = []
for _n, _c in (("red", "#B8282B"), ("orange", "#EE8A22"), ("yellow", "#EBCB3A")):
    R(f"produce_{_n}", _c, 0.45)
    PRODUCE.append(f"produce_{_n}")
TVS = ("EMIT_screen", "EMIT_tv_teal", "EMIT_tv_violet", "EMIT_tv_orange")
PHARMA = ("prod_white", "prod_white", "prod_blue", "prod_green", "prod_pink", "paint_mint")
DRINKS = ("prod_red", "prod_blue", "prod_yellow", "prod_green", "prod_white", "prod_pink", "bottle_clear")


# ----------------------------------------------------------------- helpers
def products_x(b, x0, x1, z, front_y, depth, rng, mats=PRODUCT_MATS, side=-1, hmin=0.14, hmax=0.32,
               wmin=0.12, wmax=0.3, gap=(0.02, 0.05), bevel=0.0, runs=(2, 4)):
    """Row of product blocks along X on a shelf whose front edge is at front_y.
    side=-1: shelf faces -Y, stock extends +Y from the front. Stock comes in
    facings: runs of 2-4 identical items, so it reads as a shop, not a bookcase."""
    x = x0 + 0.02
    while True:
        w = rng.uniform(wmin, wmax)
        h = rng.uniform(hmin, hmax)
        d = depth * rng.uniform(0.8, 0.95)
        m = mats[rng.randrange(len(mats))]
        ya, yb = (front_y + 0.02, front_y + 0.02 + d) if side < 0 else (front_y - 0.02 - d, front_y - 0.02)
        full = False
        for _ in range(rng.randint(*runs)):
            if x + w > x1 - 0.02:
                full = True
                break
            b.box(m, x, ya, z, x + w, yb, z + h, bevel=bevel, axes="z")
            x += w + 0.008
        if full:
            break
        x += rng.uniform(*gap)


def book_row(b, x0, x1, z, front_y, depth, rng, mats=BOOKS, hmax=0.32):
    """Books on a shelf (front at front_y, facing -Y): blocks of same-colour
    volumes, the odd flat stack."""
    x = x0 + 0.01
    while True:
        if rng.random() < 0.1:          # flat stack
            w = rng.uniform(0.2, 0.26)
            if x + w > x1 - 0.01:
                break
            zz = z
            for _ in range(rng.randint(2, 4)):
                t = rng.uniform(0.03, 0.05)
                b.box(mats[rng.randrange(len(mats))], x, front_y + 0.03, zz, x + w,
                      front_y + 0.03 + depth * 0.8, zz + t, bevel=0)
                zz += t
            x += w + 0.015
            continue
        w = rng.uniform(0.05, 0.17)
        if x + w > x1 - 0.01:
            break
        h = rng.uniform(0.2, hmax)
        b.box(mats[rng.randrange(len(mats))], x, front_y + 0.02, z, x + w,
              front_y + 0.02 + depth * rng.uniform(0.75, 0.92), z + h, bevel=0)
        x += w + rng.uniform(0.003, 0.012)


def case(b, length, depth, top, levels, rng, bays=3, frame="metal_frame", shelf="plastic_white",
         panel="plastic_white", stock=products_x, light=None, back=True, sbev=0.005, **stock_kw):
    """Shelving in a local frame: runs along x from 0 to `length`, back at y = 0,
    front edge at y = -depth, facing -Y. Place it with b.at(...): back wall
    `b.at(x0, BACK)`, left wall `b.at(WALL, y0, rz=90)`, right wall
    `b.at(W - WALL, y1, rz=-90)`. `levels` are shelf tops carrying stock."""
    if back:
        b.box(panel, 0, -0.02, 0, length, 0, top, bevel=0)
    bw = length / bays
    for i in range(bays + 1):
        x = min(max(i * bw, 0.02), length - 0.02)
        b.box(frame, x - 0.02, -depth, 0, x + 0.02, -0.02, top, bevel=0)
    b.box(shelf, 0, -depth, top - 0.03, length, -0.02, top, bevel=sbev, axes="x")
    for z in levels:
        if z > 0.12:
            b.box(shelf, 0, -depth, z - 0.024, length, -0.02, z, bevel=sbev, axes="x")
        else:
            b.box(shelf, 0.02, -depth, 0, length - 0.02, -0.02, z, bevel=0)
        if light and z > 0.3:
            b.box(light, 0.02, -depth, z - 0.03, length - 0.02, -depth + 0.025, z - 0.024, bevel=0)
        for i in range(bays):
            stock(b, i * bw + 0.02, (i + 1) * bw - 0.02, z, -depth, depth - 0.06, rng, **stock_kw)


def gondola(b, xc, y0, y1, w, top, levels, rng, frame="metal_frame", shelf="plastic_white",
            base="plastic_white", end=None, bays=2, end_display=False, sbev=0.005, **stock_kw):
    """Double-sided shelving running front-to-back (along y), centred on x = xc.
    end_display adds a shallow stocked end bay on the front end, facing the camera."""
    hw = w / 2
    L = y1 - y0
    b.box(base, xc - hw + 0.02, y0 + 0.02, 0, xc + hw - 0.02, y1 - 0.02, 0.1, bevel=0)
    with b.at(xc, y0, 0, rz=90):       # face at xc + hw, facing +X
        case(b, L, hw, top, levels, rng, bays=bays, frame=frame, shelf=shelf, back=False, sbev=sbev, **stock_kw)
    with b.at(xc, y1, 0, rz=-90):      # face at xc - hw, facing -X
        case(b, L, hw, top, levels, rng, bays=bays, frame=frame, shelf=shelf, back=False, sbev=sbev, **stock_kw)
    b.box(frame, xc - 0.02, y0, 0, xc + 0.02, y1, top, bevel=0)               # spine
    endm = end or shelf
    if end_display:
        ey = y0 - 0.32
        b.box(shelf, xc - hw, y0 - 0.025, 0, xc + hw, y0 + 0.01, top, bevel=0)  # back of the end bay
        b.box(base, xc - hw + 0.03, ey + 0.02, 0, xc + hw - 0.03, y0, 0.1, bevel=0)
        for sx in (xc - hw - 0.01, xc + hw - 0.02):
            b.box(endm, sx, ey, 0, sx + 0.03, y0 + 0.01, top + 0.02, bevel=0.004)
        b.box(endm, xc - hw - 0.01, ey, top - 0.1, xc + hw + 0.01, y0 + 0.01, top + 0.02, bevel=0.006)
        for z in levels:
            if z > 0.12:
                b.box(shelf, xc - hw + 0.02, ey, z - 0.024, xc + hw - 0.02, y0 - 0.025, z, bevel=sbev, axes="x")
            if z < top - 0.35:
                products_x(b, xc - hw + 0.03, xc + hw - 0.03, z, ey, 0.25, rng, **stock_kw)
    else:
        b.box(endm, xc - hw - 0.01, y0 - 0.025, 0, xc + hw + 0.01, y0 + 0.01, top + 0.02, bevel=0.006)
    b.box(endm, xc - hw - 0.01, y1 - 0.01, 0, xc + hw + 0.01, y1 + 0.025, top + 0.02, bevel=0.006)


def till(b, x, y, z, rz=0.0):
    """Small POS screen + card reader; the screen faces local -Y."""
    with b.at(x, y, z, rz=rz):
        b.box("screen_bezel", -0.15, -0.02, 0.1, 0.15, 0.02, 0.32, bevel=0.005)
        b.box("EMIT_screen", -0.135, -0.024, 0.115, 0.135, -0.019, 0.305, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.12, bevel=0.004)
        b.box("screen_bezel", -0.1, -0.06, 0.0, 0.1, 0.09, 0.012, bevel=0.003)
        b.box("screen_bezel", 0.22, -0.08, 0.0, 0.3, 0.06, 0.03, bevel=0.006)


def device(b, x, y, z, kind, screen, facing=0.0):
    """Phone / tablet on a little stand, or an open laptop; screen faces local -Y
    (rotated by `facing` degrees)."""
    with b.at(x, y, z, rz=facing):
        if kind == "laptop":
            b.box("metal_brushed", -0.17, -0.12, 0, 0.17, 0.12, 0.014, bevel=0.004)
            with b.at(0, 0.12, 0.014, rx=-15):
                b.box("metal_brushed", -0.17, -0.008, 0, 0.17, 0.0, 0.23, bevel=0.003)
                b.box(screen, -0.155, -0.011, 0.015, 0.155, -0.007, 0.215, bevel=0)
        else:
            w, h = (0.085, 0.17) if kind == "phone" else (0.2, 0.27)
            b.box("metal_brushed", -0.04, -0.03, 0, 0.04, 0.05, 0.03, bevel=0.004)
            with b.at(0, 0.0, 0.025, rx=-22):
                b.box("screen_bezel", -w / 2, -0.006, 0, w / 2, 0.004, h, bevel=0.003)
                b.box(screen, -w / 2 + 0.006, -0.009, 0.008, w / 2 - 0.006, -0.005, h - 0.008, bevel=0)


def bucket(b, x, y, z, rng, cols, r=0.12, h=0.26, heads=8, spread=0.12):
    """Zinc bucket of cut flowers: foliage collar plus a domed bunch of blooms."""
    b.cyl("metal_brushed", x, y, z, r * 0.82, h, n=10, r2=r)
    b.ico("plant", x, y, z + h + 0.05, r * 1.05, subdiv=1, jitter=0.25, scale=(1, 1, 0.55))
    for k in range(heads):
        a = 2 * math.pi * k / heads + rng.uniform(-0.4, 0.4)
        t = rng.uniform(0.2, 1.0)
        rr = spread * t
        col = cols[k % len(cols)]
        b.ico(col, x + rr * math.cos(a), y + rr * math.sin(a), z + h + 0.3 - 0.14 * t * t + rng.uniform(-0.03, 0.03),
              rng.uniform(0.055, 0.078), subdiv=1, jitter=0.15)


def produce_crate(b, x, y, z, w, d, mat, rng, item=0.085):
    """Wooden crate heaped with fruit or veg."""
    b.box("oak", x - w / 2, y - d / 2, z, x + w / 2, y + d / 2, z + 0.13, bevel=0.01)
    b.ico(mat, x, y, z + 0.13, min(w, d) * 0.42, subdiv=1, jitter=0.12, scale=(w / d * 1.0, 1.0, 0.45))
    nx, ny = max(2, int(w / (item * 2.6))), max(2, int(d / (item * 2.6)))
    for i in range(nx):
        for j in range(ny):
            px = x - w / 2 + (i + 0.5) * w / nx + rng.uniform(-0.02, 0.02)
            py = y - d / 2 + (j + 0.5) * d / ny + rng.uniform(-0.02, 0.02)
            b.ico(mat, px, py, z + 0.13 + item * 0.9, item, subdiv=1, jitter=0.08)


def sign_box(b, text, x, y, z, w, h, text_mat, box_mat="plastic_white", size=None):
    """Light box / panel on the back wall with a text line on its face."""
    b.box(box_mat, x - w / 2, y - 0.05, z - h / 2, x + w / 2, y, z + h / 2, bevel=0.01)
    b.text(text_mat, text, x, y - 0.051, z, size or h * 0.55, depth=0.01)


# =====================================================================
# Convenience store (3 tiles): glowing fridge wall, snack shelves, till
# =====================================================================
def fridge_doors(b, x0, x1, yf, depth, h, doors, rng):
    """Bank of glass-door fridges, lit inside; front (doors) at yf, facing -Y."""
    yb = yf + depth
    b.box("metal_black", x0, yf, 0.0, x1, yb, 0.14, bevel=0.006)
    b.box("plastic_white", x0, yf - 0.03, h - 0.22, x1, yb, h, bevel=0.01)
    b.box("EMIT_coldcase", x0 + 0.05, yf - 0.034, h - 0.17, x1 - 0.05, yf - 0.03, h - 0.08, bevel=0)
    for xa in (x0, x1 - 0.04):
        b.box("plastic_white", xa, yf, 0.14, xa + 0.04, yb, h - 0.22, bevel=0)
    b.box("EMIT_coldcase", x0 + 0.04, yb - 0.04, 0.14, x1 - 0.04, yb - 0.02, h - 0.22, bevel=0)
    levels = (0.14, 0.52, 0.9, 1.28, 1.66)
    for z in levels[1:]:
        b.box("metal_brushed", x0 + 0.04, yf + 0.06, z - 0.015, x1 - 0.04, yb - 0.05, z, bevel=0)
    for z in levels:
        products_x(b, x0 + 0.05, x1 - 0.05, z, yf + 0.06, depth - 0.14, rng, mats=DRINKS,
                   hmin=0.18, hmax=0.3, wmin=0.065, wmax=0.1, gap=(0.012, 0.03), runs=(3, 6))
    dw = (x1 - x0) / doors
    for i in range(doors):
        xa = x0 + i * dw
        b.box("GLASS_case", xa + 0.03, yf, 0.17, xa + dw - 0.03, yf + 0.014, h - 0.25, bevel=0)
        for (sa, sb) in ((xa, xa + 0.03), (xa + dw - 0.03, xa + dw)):
            b.box("metal_black", sa, yf - 0.006, 0.14, sb, yf + 0.03, h - 0.22, bevel=0)
        for (za, zb) in ((0.14, 0.17), (h - 0.25, h - 0.22)):
            b.box("metal_black", xa, yf - 0.006, za, xa + dw, yf + 0.03, zb, bevel=0)
        hx = xa + dw - 0.09 if i % 2 == 0 else xa + 0.09
        b.box("metal_brushed", hx - 0.012, yf - 0.05, 0.75, hx + 0.012, yf - 0.006, 1.45, bevel=0.004)


def convenience(b):
    W = 6.0
    rng = b.rng
    shell(b, W, floor="terrazzo", wall="paint_white", skirting="paint_charcoal")
    b.box("paint_signal_red", WALL, BACK - 0.012, 2.28, W - WALL, BACK, 2.48, bevel=0)
    b.box("paint_signal_red", WALL, 0.0, 2.28, WALL + 0.012, BACK - 0.012, 2.48, bevel=0)
    b.box("paint_signal_red", W - WALL - 0.012, 0.0, 2.28, W - WALL, BACK - 0.012, 2.48, bevel=0)

    # glowing fridge wall along the back + light box sign
    fridge_doors(b, 0.3, 4.45, BACK - 0.74, 0.72, 2.12, 5, rng)
    b.box("plastic_white", 1.15, BACK - 0.05, 2.62, 3.6, BACK, 3.28, bevel=0.012)
    b.box("EMIT_sign", 1.19, BACK - 0.054, 2.66, 3.56, BACK - 0.05, 3.24, bevel=0)
    b.text("paint_signal_red", "MINI MART", 2.375, BACK - 0.056, 2.95, 0.3, depth=0.012)
    # staff door, back right
    b.box("metal_black", 4.72, BACK - 0.04, 0.0, 5.62, BACK, 2.16, bevel=0.006)
    b.box("plastic_white", 4.77, BACK - 0.05, 0.0, 5.57, BACK - 0.03, 2.11, bevel=0.006)
    b.box("screen_bezel", 5.02, BACK - 0.056, 1.35, 5.32, BACK - 0.048, 1.75, bevel=0.004)
    b.box("metal_brushed", 5.45, BACK - 0.1, 0.95, 5.5, BACK - 0.05, 1.12, bevel=0.005)

    # snack shelving on the left wall (faces +X)
    with b.at(WALL, 1.95, 0, rz=90):
        case(b, 4.55, 0.42, 1.95, (0.12, 0.52, 0.92, 1.32), rng, bays=4,
             mats=PRODUCT_MATS, hmax=0.3, wmin=0.1, wmax=0.22)
    # central gondola (front-to-back, so both sides read from the front)
    gondola(b, 2.8, 2.7, 5.5, 0.8, 1.45, (0.1, 0.5, 0.9), rng, end="paint_signal_red", end_display=True,
            mats=PRODUCT_MATS, hmax=0.3, wmin=0.1, wmax=0.24)

    # self-serve coffee by the left wall, front
    b.box("plastic_white", WALL + 0.02, 1.05, 0.0, 0.72, 1.7, 0.9, bevel=0.01)
    b.box("stone_dark", WALL + 0.02, 1.02, 0.9, 0.75, 1.73, 0.93, bevel=0.006)
    b.box("metal_black", 0.2, 1.15, 0.93, 0.62, 1.55, 1.62, bevel=0.02)
    b.box("EMIT_screen", 0.623, 1.25, 1.3, 0.628, 1.45, 1.5, bevel=0)
    b.box("metal_brushed", 0.6, 1.3, 1.05, 0.66, 1.4, 1.12, bevel=0.004)

    # till counter along the right side; the cashier stands between it and the wall
    b.box("plastic_white", 4.5, 1.7, 0.0, 5.1, 3.5, 0.98, bevel=0.01)
    b.box("paint_signal_red", 4.47, 1.74, 0.1, 4.5, 3.46, 0.9, bevel=0.006)
    b.box("stone_dark", 4.44, 1.66, 0.98, 5.14, 3.54, 1.02, bevel=0.008)
    till(b, 4.88, 2.75, 1.02, rz=90)
    # impulse rack at the front end of the counter
    b.box("metal_black", 4.55, 1.75, 1.02, 5.05, 2.1, 1.05, bevel=0.004)
    for k, z in enumerate((1.05, 1.2)):
        b.box("metal_black", 4.55, 1.8 + k * 0.12, z, 5.05, 1.83 + k * 0.12, z + 0.14, bevel=0)
        products_x(b, 4.55, 5.05, z, 1.75 + k * 0.12, 0.1, rng, hmin=0.07, hmax=0.11, wmin=0.05, wmax=0.08)
    # wall shelf above the cashier's head
    with b.at(W - WALL, 3.4, 0, rz=-90):
        for z in (1.85, 2.15):
            b.box("metal_black", 0.0, -0.22, z - 0.02, 1.6, -0.02, z, bevel=0)
            products_x(b, 0.05, 1.55, z, -0.22, 0.18, rng, hmin=0.08, hmax=0.12, wmin=0.05, wmax=0.09)

    panel_grid(b, [1.5, 4.5], [1.6, 3.9, 6.2])

    # people
    b.anchor("staff", 5.45, 2.6, 0, facing=-90, tag="till")
    b.anchor("stand", 4.12, 2.65, 0, facing=90, tag="queue")
    b.anchor("stand", 4.12, 1.98, 0, facing=90, tag="queue")
    b.anchor("browse", 1.25, 6.8, 0, facing=180, tag="fridge")
    b.anchor("browse", 3.4, 6.8, 0, facing=180, tag="fridge")
    b.anchor("browse", 0.82, 3.1, 0, facing=-90, tag="shelf")
    b.anchor("browse", 0.82, 5.3, 0, facing=-90, tag="shelf")
    b.anchor("browse", 2.13, 4.6, 0, facing=90, tag="shelf")
    b.anchor("browse", 3.47, 3.5, 0, facing=-90, tag="shelf")


# =====================================================================
# Pharmacy (4 tiles): white/green clinical, dispensary at the back
# =====================================================================
def pharmacy(b):
    W = 8.0
    rng = b.rng
    shell(b, W, floor="stone_pale", wall="paint_white", skirting="plastic_white")
    b.box("paint_mint", WALL, BACK - 0.012, 0.09, W - WALL, BACK, CEIL, bevel=0)

    # dispensary: drawer bank + open shelves along the back wall
    x0, x1 = 2.4, 7.7
    b.box("plastic_white", x0, BACK - 0.45, 0.0, x1, BACK, 0.95, bevel=0.008)
    b.box("stone_light", x0 - 0.01, BACK - 0.47, 0.95, x1 + 0.01, BACK, 0.98, bevel=0.006)
    cols = 10
    for c in range(cols):
        for r in range(3):
            hx = x0 + (c + 0.5) * (x1 - x0) / cols
            z = 0.22 + r * 0.28
            b.box("paint_mint", hx - 0.09, BACK - 0.455, z, hx + 0.09, BACK - 0.448, z + 0.025, bevel=0)
    with b.at(x0, BACK, 0):
        case(b, x1 - x0, 0.3, 2.42, (1.2, 1.6, 2.0), rng, bays=5, frame="plastic_white",
             mats=PHARMA, hmin=0.1, hmax=0.24, wmin=0.06, wmax=0.15, gap=(0.01, 0.03))
    for i in range(6):   # prescription bags waiting on the drawer top
        x = 3.0 + i * 0.32
        b.box("prod_white", x, BACK - 0.36, 0.98, x + 0.2, BACK - 0.24, 1.2 + 0.04 * (i % 2), bevel=0.01)

    # counter with two stations (pharmacist left, cashier right) + sneeze guard
    b.box("plastic_white", 2.6, 5.95, 0.0, 7.0, 6.5, 1.0, bevel=0.01)
    b.box("paint_mint", 2.66, 5.92, 0.1, 6.94, 5.95, 0.9, bevel=0.006)
    b.box("EMIT_sign_green", 2.66, 5.915, 0.93, 6.94, 5.925, 0.955, bevel=0)
    b.box("stone_light", 2.55, 5.88, 1.0, 7.05, 6.55, 1.04, bevel=0.008)
    b.box("GLASS_case", 2.7, 5.94, 1.04, 6.9, 5.955, 1.52, bevel=0)
    b.box("plastic_white", 2.7, 5.93, 1.52, 6.9, 5.965, 1.54, bevel=0)
    till(b, 3.3, 6.25, 1.04, rz=180)
    till(b, 6.45, 6.25, 1.04, rz=180)
    for i in range(3):
        b.box(PHARMA[i + 1], 4.6 + i * 0.18, 6.1, 1.04, 4.74 + i * 0.18, 6.22, 1.16 + 0.03 * i, bevel=0.006)

    # signage: green cross + name
    b.box("EMIT_sign_green", 6.93, BACK - 0.04, 2.66, 7.17, BACK - 0.012, 3.24, bevel=0.008)
    b.box("EMIT_sign_green", 6.76, BACK - 0.04, 2.83, 7.34, BACK - 0.012, 3.07, bevel=0.008)
    b.text("EMIT_sign_green", "PHARMACY", 4.55, BACK - 0.014, 2.95, 0.34, depth=0.02)

    # consultation nook, left back, behind frosted glass
    gx, gy = 2.1, 3.7
    for (xa, ya, xb, yb) in ((gx - 0.025, gy, gx + 0.025, BACK), (WALL, gy - 0.025, 1.25, gy + 0.025)):
        b.box("metal_brushed", xa, ya, 2.2, xb, yb, 2.25, bevel=0.004)
    for (x, y) in ((gx, gy), (gx, BACK - 0.03), (1.25, gy)):
        b.box("metal_brushed", x - 0.025, y - 0.025, 0.0, x + 0.025, y + 0.025, 2.25, bevel=0.004)
    b.box("GLASS_partition", gx - 0.006, gy + 0.03, 0.02, gx + 0.006, BACK - 0.05, 2.2, bevel=0)
    b.box("GLASS_partition", WALL + 0.02, gy - 0.006, 0.02, 1.22, gy + 0.006, 2.2, bevel=0)
    with b.at(1.0, 5.5, 0):
        round_table(b, r=0.3, h=0.74, top="plastic_white", frame="metal_brushed")
    for (x, rz) in ((0.42, 90), (1.58, -90)):
        with b.at(x, 5.5, 0, rz=rz):
            side_chair(b, seat="paint_mint", frame="metal_brushed")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="consult")
    b.box("plastic_white", 0.3, BACK - 0.45, 0.0, 1.9, BACK, 0.75, bevel=0.008)
    b.box("screen_bezel", 0.6, BACK - 0.35, 0.75, 0.9, BACK - 0.15, 0.85, bevel=0.01)
    b.box("EMIT_screen", 0.65, BACK - 0.352, 0.79, 0.85, BACK - 0.348, 0.83, bevel=0)
    with b.at(1.5, BACK, 0):
        wall_art(b, 0.6, 0.8, z=1.3, frame="plastic_white", art="paint_mint", art2="prod_blue")

    # two low gondolas + right wall shelving
    for xc in (3.2, 5.0):
        gondola(b, xc, 2.4, 4.6, 0.6, 1.2, (0.1, 0.45, 0.8), rng, frame="plastic_white", end_display=True,
                end="paint_mint", mats=PHARMA, hmin=0.1, hmax=0.26, wmin=0.07, wmax=0.18)
    with b.at(W - WALL, 5.6, 0, rz=-90):
        case(b, 3.8, 0.4, 2.0, (0.12, 0.52, 0.92, 1.32), rng, bays=3, frame="plastic_white",
             light="EMIT_ceiling", mats=PHARMA, hmin=0.1, hmax=0.28, wmin=0.07, wmax=0.18)
    # skincare display table, front left
    with b.at(1.15, 2.3, 0):
        round_table(b, r=0.45, h=0.8, top="plastic_white", frame="metal_brushed")
    b.cyl("paint_mint", 1.15, 2.3, 0.8, 0.22, 0.14, n=16, bevel=0.01)
    for k in range(8):
        a = 2 * math.pi * k / 8
        r = 0.32 if k % 2 else 0.12
        b.cyl(PHARMA[k % 5], 1.15 + r * math.cos(a), 2.3 + r * math.sin(a), 0.8 + (0.14 if r < 0.2 else 0),
              0.03, 0.11 + 0.03 * (k % 3), n=8)
    with b.at(7.4, 1.0, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="pot_white")

    panel_grid(b, [1.4, 4.0, 6.6], [1.6, 4.0])
    linear_light(b, 2.6, 7.6, 6.9, mat="EMIT_ceiling")

    # people
    b.anchor("staff", 3.3, 6.95, 0, facing=0, tag="pharmacist")
    b.anchor("staff", 6.45, 6.95, 0, facing=0, tag="cashier")
    b.anchor("stand", 5.4, 5.5, 0, facing=180, tag="queue")
    b.anchor("stand", 4.65, 5.45, 0, facing=90, tag="queue")
    b.anchor("browse", 2.63, 3.0, 0, facing=90, tag="shelf")
    b.anchor("browse", 3.77, 3.9, 0, facing=-90, tag="shelf")
    b.anchor("browse", 4.43, 3.0, 0, facing=90, tag="shelf")
    b.anchor("browse", 5.57, 3.9, 0, facing=-90, tag="shelf")
    b.anchor("browse", 7.2, 3.0, 0, facing=90, tag="shelf")
    b.anchor("browse", 1.15, 3.05, 0, facing=0, tag="display")


# =====================================================================
# Bookshop (4 tiles): warm wood, tall shelves, reading chair
# =====================================================================
def bookshop(b):
    W = 8.0
    rng = b.rng
    shell(b, W, floor="wood_floor", wall="paint_warm", back="paint_green", ceiling="paint_warm",
          skirting="walnut")

    # tall bookcases on the back wall, cornice with a warm light strip
    x0, x1 = 0.35, 7.65
    with b.at(x0, BACK, 0):
        case(b, x1 - x0, 0.36, 2.72, (0.1, 0.5, 0.9, 1.3, 1.7, 2.1), rng, bays=6, frame="walnut",
             shelf="walnut", panel="paint_green", stock=book_row)
    b.box("walnut", x0 - 0.03, BACK - 0.42, 2.72, x1 + 0.03, BACK, 2.86, bevel=0.012)
    b.box("EMIT_shelf", x0 + 0.03, BACK - 0.4, 2.69, x1 - 0.03, BACK - 0.37, 2.72, bevel=0)
    # rolling library ladder on a brass rail
    b.rod("brass", (x0 + 0.05, BACK - 0.44, 2.6), (x1 - 0.05, BACK - 0.44, 2.6), 0.014, n=8)
    lx = 5.35
    for sx in (-0.22, 0.22):
        b.rod("walnut", (lx + sx, BACK - 0.45, 2.6), (lx + sx, BACK - 1.02, 0.0), 0.022, n=6)
    for k in range(1, 9):
        t = k / 9
        b.rod("walnut", (lx - 0.22, BACK - 0.45 - 0.57 * (1 - t), 2.6 * t),
              (lx + 0.22, BACK - 0.45 - 0.57 * (1 - t), 2.6 * t), 0.014, n=5)
    b.text("brass", "BOOKS", 4.0, BACK - 0.003, 3.18, 0.4, depth=0.03)

    # left wall cases (face +X)
    with b.at(WALL, 1.9, 0, rz=90):
        case(b, 4.8, 0.34, 2.3, (0.1, 0.5, 0.9, 1.3, 1.7), rng, bays=4, frame="walnut",
             shelf="walnut", panel="paint_green", stock=book_row)

    # centre table with book stacks
    tx0, tx1, ty0, ty1 = 2.9, 5.1, 3.2, 4.2
    b.box("walnut", tx0, ty0, 0.74, tx1, ty1, 0.78, bevel=0.01)
    for (x, y) in ((tx0 + 0.08, ty0 + 0.08), (tx1 - 0.08, ty0 + 0.08), (tx0 + 0.08, ty1 - 0.08), (tx1 - 0.08, ty1 - 0.08)):
        b.box("walnut", x - 0.03, y - 0.03, 0.0, x + 0.03, y + 0.03, 0.74, bevel=0.006, axes="z")
    b.box("walnut", tx0 + 0.08, ty0 + 0.08, 0.2, tx1 - 0.08, ty1 - 0.08, 0.23, bevel=0)
    book_row(b, tx0 + 0.15, tx1 - 0.15, 0.23, ty0 + 0.15, 0.55, rng, hmax=0.3)
    for i in range(4):
        for j in range(2):
            x = tx0 + 0.3 + i * 0.5
            y = ty0 + 0.28 + j * 0.45
            zz = 0.78
            for _ in range(rng.randint(2, 5)):
                t = rng.uniform(0.03, 0.05)
                ww, dd = rng.uniform(0.16, 0.22), rng.uniform(0.22, 0.28)
                b.box(BOOKS[rng.randrange(len(BOOKS))], x - ww / 2, y - dd / 2, zz, x + ww / 2, y + dd / 2, zz + t, bevel=0)
                zz += t
    for x in (3.4, 4.6):
        with b.at(x, 3.7, 0):
            pendant(b, drop=1.25, ceiling=CEIL, shade="brass", style="globe", r=0.16)

    # reading corner, back right: armchair angled to the room, lamp, side table, rug
    b.box("rug", 5.15, 4.35, 0.01, 7.3, 6.65, 0.02, bevel=0.005)
    with b.at(6.0, 5.45, 0, rz=-30):
        armchair(b, fabric="velvet_green", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="reading")
    with b.at(6.8, 6.25, 0):
        floor_lamp(b)
    with b.at(6.75, 4.8, 0):
        round_table(b, r=0.2, h=0.5, top="walnut", frame="brass")
    b.box(BOOKS[0], 6.67, 4.73, 0.5, 6.83, 4.87, 0.54, bevel=0)
    b.box(BOOKS[3], 6.68, 4.75, 0.54, 6.82, 4.86, 0.57, bevel=0)
    with b.at(W - WALL, 5.75, 0, rz=-90):
        wall_art(b, 0.9, 0.6, z=1.7, frame="walnut", art="book_spine_ochre", art2="book_spine_teal")

    # counter, front right; the bookseller stands between it and the wall, in clear view
    b.box("walnut", 6.55, 2.0, 0.0, 7.15, 3.6, 0.96, bevel=0.012)
    b.box("oak", 6.5, 1.95, 0.96, 7.2, 3.65, 1.0, bevel=0.008)
    till(b, 6.9, 3.05, 1.0, rz=90)
    for i in range(3):
        b.box(BOOKS[i + 2], 6.62, 2.15 + i * 0.02, 1.0 + i * 0.04, 6.95, 2.4 + i * 0.02, 1.04 + i * 0.04, bevel=0)
    with b.at(0.55, 1.0, 0):
        plant(b, h=1.3, pot_r=0.2, style="ficus", pot="pot_dark")

    for x in (1.6, 4.0, 6.4):
        for y in (1.6, 5.6):
            downlight(b, x, y, z=CEIL)

    # people
    for x in (1.0, 2.8, 4.25, 6.2):
        b.anchor("browse", x, BACK - 0.66, 0, facing=180, tag="shelf")
    b.anchor("browse", 0.74, 3.0, 0, facing=-90, tag="shelf")
    b.anchor("browse", 0.74, 5.4, 0, facing=-90, tag="shelf")
    b.anchor("browse", 2.62, 3.7, 0, facing=90, tag="table")
    b.anchor("browse", 5.38, 3.7, 0, facing=-90, tag="table")
    b.anchor("staff", 7.5, 2.8, 0, facing=-90, tag="counter")
    b.anchor("stand", 6.25, 2.8, 0, facing=90, tag="queue")


# =====================================================================
# Florist (2 tiles): tiered buckets of flowers, wrapping counter
# =====================================================================
def florist(b):
    W = 4.0
    rng = b.rng
    b.smooth_mats |= set(BLOOMS)
    shell(b, W, floor="tile_terracotta", wall="paint_white", back="paint_sage_light", skirting="paint_charcoal")

    # three oak tiers along the back, a row of buckets on each
    for k, (y0, z1) in enumerate(((6.7, 0.36), (7.07, 0.74), (7.44, 1.12))):
        b.box("oak", 0.25, y0, 0.0, 3.75, BACK, z1, bevel=0.012)
        y = y0 + 0.19
        for i in range(8):
            x = 0.47 + i * 0.437
            cols = [BLOOMS[(i + 2 * k) % 6]] if rng.random() < 0.6 else \
                [BLOOMS[(i + 2 * k) % 6], BLOOMS[(i + 2 * k + 3) % 6]]
            bucket(b, x, y, z1, rng, cols)
    # high shelf of flowering pots under the neon
    b.box("oak", 0.3, BACK - 0.26, 1.92, 3.7, BACK, 1.96, bevel=0.008)
    for i in range(7):
        x = 0.55 + i * 0.483
        b.cyl("ceramic", x, BACK - 0.13, 1.96, 0.07, 0.14, n=10, r2=0.09)
        b.ico("plant", x, BACK - 0.13, 2.16, 0.12, subdiv=1, jitter=0.2, scale=(1, 1, 0.8))
        b.ico("plant", x - 0.06, BACK - 0.17, 1.9, 0.05, subdiv=1, jitter=0.2, scale=(0.8, 0.8, 2.6))
        for j in range(2):
            b.ico(BLOOMS[(i + j * 3) % 6], x + (0.05 if j else -0.04), BACK - 0.2, 2.2 + 0.04 * j, 0.045, subdiv=1)
    b.text("EMIT_neon_rose", "FLOWERS", 2.0, BACK - 0.003, 2.62, 0.42, depth=0.02)

    # left wall: low tier of buckets + a shelf of potted plants (faces +X)
    with b.at(WALL, 2.4, 0, rz=90):
        b.box("oak", 0.0, -0.55, 0.0, 3.6, 0.0, 0.3, bevel=0.012)
        b.box("oak", 0.0, -0.32, 0.92, 3.6, 0.0, 0.96, bevel=0.008)
        for x in (0.15, 1.8, 3.45):
            b.box("oak", x - 0.015, -0.06, 0.62, x + 0.015, 0.0, 0.92, bevel=0)
            b.rod("oak", (x, -0.03, 0.66), (x, -0.28, 0.915), 0.012, n=5)
        for i in range(8):
            bucket(b, 0.22 + i * 0.45, -0.3, 0.3, rng, [BLOOMS[(i * 5 + 1) % 6], BLOOMS[(i * 5 + 4) % 6]])
        for i in range(7):
            x = 0.3 + i * 0.5
            b.cyl("ceramic", x, -0.16, 0.96, 0.07, 0.13, n=10, r2=0.09)
            b.ico("plant", x, -0.16, 1.16, 0.11, subdiv=1, jitter=0.2)
            b.ico(BLOOMS[(i + 4) % 6], x + 0.03, -0.2, 1.25, 0.045, subdiv=1)
        # living flower wall above (also fills the angled thumbnail view)
        b.box("plant", 0.1, -0.03, 1.45, 3.5, 0.0, 2.45, bevel=0)
        for i in range(12):
            for j in range(3):
                x = 0.25 + i * 0.282 + (0.14 if j % 2 else 0) + rng.uniform(-0.04, 0.04)
                if x > 3.4:
                    continue
                z = 1.62 + j * 0.33 + rng.uniform(-0.04, 0.04)
                b.ico("plant", x, -0.05, z, 0.14, subdiv=1, jitter=0.3, scale=(1, 0.45, 0.85))
                b.ico(BLOOMS[rng.randrange(6)], x + rng.uniform(-0.06, 0.06), -0.1, z + rng.uniform(-0.05, 0.08),
                      rng.uniform(0.05, 0.07), subdiv=1, jitter=0.15)

    # flower cart, front right: two stepped decks of buckets
    cx0, cx1, cy0, cy1 = 2.9, 3.75, 2.2, 3.8
    b.box("oak", cx0, cy0, 0.3, cx1, cy1, 0.36, bevel=0.01)
    b.box("oak", cx0 + 0.42, cy0, 0.36, cx1, cy1, 0.72, bevel=0.01)
    for (x, y) in ((cx0 + 0.06, cy0 + 0.06), (cx0 + 0.06, cy1 - 0.06), (cx1 - 0.06, cy0 + 0.06), (cx1 - 0.06, cy1 - 0.06)):
        b.box("metal_black", x - 0.02, y - 0.02, 0.1, x + 0.02, y + 0.02, 0.3, bevel=0)
    for y in (cy0 + 0.12, cy1 - 0.12):
        b.cyl("rubber", cx0 + 0.06, y, 0.1, 0.1, 0.05, n=10, axis="x")
        b.cyl("rubber", cx1 - 0.11, y, 0.1, 0.1, 0.05, n=10, axis="x")
    for i in range(4):
        y = cy0 + 0.2 + i * 0.4
        bucket(b, cx0 + 0.2, y, 0.36, rng, [BLOOMS[(i * 2) % 6], BLOOMS[(i * 2 + 1) % 6]])
        bucket(b, cx0 + 0.62, y + 0.05, 0.72, rng, [BLOOMS[(i * 2 + 3) % 6]])

    # hanging plants, kept clear of the sign
    for (x, y, z) in ((0.8, 3.4, 2.8), (3.2, 3.6, 2.8), (0.8, 5.7, 2.85)):
        for a in (0, 2.1, 4.2):
            b.rod("metal_black", (x + 0.12 * math.cos(a), y + 0.12 * math.sin(a), z + 0.14), (x, y, CEIL), 0.003, n=3, caps=False)
        b.cyl("ceramic", x, y, z, 0.1, 0.16, n=10, r2=0.13)
        b.ico("plant", x, y, z + 0.18, 0.17, subdiv=1, jitter=0.25, scale=(1, 1, 0.6))
        for a in (0.4, 2.5, 4.6):
            b.ico("plant", x + 0.13 * math.cos(a), y + 0.13 * math.sin(a), z - 0.12, 0.07, subdiv=1,
                  jitter=0.2, scale=(0.8, 0.8, 2.2))

    # wrapping counter (florist works behind it, facing the shop)
    b.box("oak", 2.25, 5.2, 0.0, 3.75, 5.8, 0.92, bevel=0.012)
    b.box("stone_light", 2.22, 5.17, 0.92, 3.78, 5.83, 0.96, bevel=0.008)
    for x in (2.4, 3.6):
        b.box("metal_black", x - 0.01, 5.72, 0.96, x + 0.01, 5.78, 1.1, bevel=0)
    b.cyl("paper_kraft", 2.38, 5.75, 1.08, 0.06, 1.24, n=10, axis="x")
    b.box("paper_kraft", 2.5, 5.3, 0.96, 3.0, 5.65, 0.965, bevel=0)
    with b.at(2.75, 5.47, 0.97, ry=80):
        b.cyl("paper_kraft", 0, 0, 0, 0.03, 0.34, n=8, r2=0.12)
    for k in range(5):
        b.ico(BLOOMS[k], 2.75 + 0.33 + 0.02 * k, 5.4 + 0.04 * k, 1.0 + 0.03 * (k % 2), 0.045, subdiv=1)
    for i, m in enumerate(("prod_pink", "bloom_yellow", "fabric_green")):
        b.cyl(m, 3.15 + i * 0.12, 5.35, 0.96, 0.045, 0.05, n=10)
    till(b, 3.45, 5.55, 0.96, rz=180)

    for (x, y) in ((1.0, 2.0), (3.0, 2.0), (1.0, 5.4), (2.0, 6.6)):
        downlight(b, x, y, z=CEIL)
    with b.at(3.0, 5.5, 0):
        pendant(b, drop=1.1, ceiling=CEIL, shade="paint_sage_light", style="cone", r=0.17)

    # people
    b.anchor("staff", 3.1, 6.3, 0, facing=0, tag="counter")
    b.anchor("stand", 2.3, 4.75, 0, facing=180, tag="queue")
    b.anchor("browse", 1.0, 6.3, 0, facing=180, tag="flowers")
    b.anchor("browse", 0.98, 3.2, 0, facing=-90, tag="flowers")
    b.anchor("browse", 0.98, 4.9, 0, facing=-90, tag="flowers")
    b.anchor("browse", 2.35, 2.8, 0, facing=90, tag="flowers")


# =====================================================================
# Electronics (6 tiles): dark, wall of screens, display tables, repair desk
# =====================================================================
def electronics(b):
    W = 12.0
    rng = b.rng
    shell(b, W, floor="floor_graphite", wall="paint_charcoal", ceiling="paint_charcoal",
          skirting="metal_black")

    # screen wall
    b.box("metal_black", 0.5, BACK - 0.03, 0.0, 8.5, BACK, 2.98, bevel=0)
    b.box("oak_light", 0.6, BACK - 0.45, 0.0, 8.4, BACK - 0.03, 0.5, bevel=0.01)
    for i in range(5):
        x = 1.2 + i * 1.6
        b.box("metal_black", x - 0.35, BACK - 0.3, 0.5, x + 0.35, BACK - 0.18, 0.58, bevel=0.01)
    tv_rows = ((0.68, 0.6, [(0.75 + i * 1.28, 1.1) for i in range(6)]),
               (1.45, 1.3, [(0.8 + i * 2.48, 2.3) for i in range(3)]))
    k = 0
    for (z0, h, tvs) in tv_rows:
        for (xa, w) in tvs:
            xb = xa + w
            b.box("screen_bezel", xa, BACK - 0.09, z0, xb, BACK - 0.03, z0 + h, bevel=0.006)
            # demo content: a lit "sky" band over a dark lower half with a hero tile and a bar
            c1, c2, c3 = TVS[k % 4], TVS[(k + 2) % 4], TVS[(k + 1) % 4]
            yf = BACK - 0.094
            b.box(c1, xa + 0.02, yf, z0 + h * 0.42, xb - 0.02, BACK - 0.09, z0 + h - 0.02, bevel=0)
            b.box(c2, xa + 0.02 + w * 0.06, yf - 0.003, z0 + h * 0.1, xa + w * 0.48, yf, z0 + h * 0.62, bevel=0)
            b.box(c3, xa + w * 0.56, yf, z0 + h * 0.14, xb - 0.02 - w * 0.06, BACK - 0.09, z0 + h * 0.24, bevel=0)
            k += 1
    b.box("EMIT_strip", 0.5, BACK - 0.06, 2.98, 8.5, BACK - 0.03, 3.0, bevel=0)
    b.text("EMIT_sign_blue", "ELECTRONICS", 4.5, BACK - 0.003, 3.25, 0.32, depth=0.02)

    # accessory pegboard on the left wall
    b.box("plastic_white", WALL, 1.9, 0.35, WALL + 0.03, 6.4, 2.4, bevel=0)
    for r in range(4):
        for c in range(11):
            y = 2.05 + c * 0.39 + rng.uniform(-0.03, 0.03)
            z = 0.55 + r * 0.46
            w, h = rng.uniform(0.12, 0.2), rng.uniform(0.18, 0.3)
            m = PRODUCT_MATS[rng.randrange(len(PRODUCT_MATS))]
            b.box(m, WALL + 0.035, y, z, WALL + 0.09, y + w, z + h, bevel=0)
            b.box("metal_brushed", WALL + 0.03, y + w / 2 - 0.004, z + h, WALL + 0.12, y + w / 2 + 0.004, z + h + 0.01, bevel=0)

    # two long display tables + a round podium
    for (cx, cy) in ((2.6, 3.5), (6.0, 3.5)):
        b.box("plastic_white", cx - 0.8, cy - 0.35, 0.0, cx + 0.8, cy + 0.35, 0.86, bevel=0.01)
        b.box("oak_light", cx - 0.9, cy - 0.45, 0.86, cx + 0.9, cy + 0.45, 0.9, bevel=0.008)
        for i, kind in enumerate(("phone", "tablet", "laptop", "phone")):
            x = cx - 0.65 + i * 0.43
            device(b, x, cy - 0.22, 0.9, kind, TVS[(i + int(cx)) % 4], facing=0)
            device(b, x + 0.1, cy + 0.22, 0.9, ("laptop", "phone", "phone", "tablet")[i],
                   TVS[(i + 1) % 4], facing=180)
    with b.at(9.9, 3.0, 0):
        round_table(b, r=0.5, h=0.9, top="oak_light", frame="metal_black")
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.3
        x, y = 9.9 + 0.3 * math.cos(a), 3.0 + 0.3 * math.sin(a)
        b.cyl("screen_bezel" if k % 2 else "plastic_white", x, y, 0.9, 0.055, 0.16 + 0.04 * (k % 2), n=10, bevel=0.01)
    device(b, 9.9, 3.0, 0.9, "tablet", "EMIT_tv_teal", facing=0)

    # service / repair counter, parts shelving behind
    b.box("metal_black", 8.9, 5.45, 0.0, 11.6, 6.05, 1.0, bevel=0.01)
    b.box("EMIT_strip", 8.92, 5.43, 0.05, 11.58, 5.45, 0.08, bevel=0)
    b.box("stone_dark", 8.85, 5.4, 1.0, 11.65, 6.1, 1.04, bevel=0.008)
    device(b, 10.2, 5.75, 1.04, "laptop", "EMIT_screen", facing=0)
    b.box("fabric_charcoal", 10.6, 5.55, 1.04, 11.2, 5.95, 1.046, bevel=0)
    till(b, 11.2, 5.8, 1.04, rz=180)
    with b.at(8.8, BACK, 0):
        case(b, 3.0, 0.38, 2.3, (0.1, 0.55, 1.0, 1.45, 1.9), rng, bays=2, frame="metal_black",
             shelf="metal_black", panel="metal_black", mats=("prod_white", "prod_blue", "plastic_white", "screen_bezel"),
             hmin=0.14, hmax=0.3, wmin=0.18, wmax=0.32)
    b.text("EMIT_sign_blue", "SERVICE", 10.3, BACK - 0.003, 2.75, 0.24, depth=0.02)

    for x in (2.0, 6.0, 10.0):
        linear_light(b, x - 1.4, x + 1.4, 2.3, mat="EMIT_ceiling")
        linear_light(b, x - 1.4, x + 1.4, 5.3, mat="EMIT_ceiling")

    # people
    b.anchor("staff", 7.18, 3.5, 0, facing=-90, tag="sales")
    b.anchor("staff", 11.2, 6.75, 0, facing=0, tag="technician")
    b.anchor("stand", 9.9, 5.05, 0, facing=180, tag="queue")
    b.anchor("stand", 9.15, 5.0, 0, facing=90, tag="queue")
    b.anchor("browse", 1.42, 3.5, 0, facing=90, tag="display")
    b.anchor("browse", 3.78, 3.5, 0, facing=-90, tag="display")
    b.anchor("browse", 2.6, 4.25, 0, facing=0, tag="display")
    b.anchor("browse", 4.82, 3.5, 0, facing=90, tag="display")
    b.anchor("browse", 6.0, 4.25, 0, facing=0, tag="display")
    b.anchor("browse", 9.15, 3.0, 0, facing=90, tag="display")
    b.anchor("browse", 2.0, 7.05, 0, facing=180, tag="screens")
    b.anchor("browse", 5.6, 7.05, 0, facing=180, tag="screens")
    b.anchor("browse", 0.62, 5.2, 0, facing=-90, tag="accessories")


# =====================================================================
# Supermarket (12 tiles): produce, 3 front-to-back aisles, chillers, deli, tills
# =====================================================================
def chillers(b, x0, x1, yf, depth, h, units, rng):
    """Open multideck chillers (no doors), stepped shelves, lit inside."""
    yb = yf + depth
    b.box("plastic_white", x0, yf, 0.0, x1, yb, 0.42, bevel=0.012)
    b.box("paint_fresh_green", x0, yf - 0.006, 0.1, x1, yf + 0.02, 0.36, bevel=0)
    b.box("plastic_white", x0, yf + 0.3, h - 0.18, x1, yb, h, bevel=0.01)
    b.box("EMIT_coldcase", x0 + 0.03, yf + 0.29, h - 0.2, x1 - 0.03, yf + 0.38, h - 0.18, bevel=0)
    b.box("EMIT_coldcase", x0, yb - 0.04, 0.42, x1, yb - 0.02, h - 0.18, bevel=0)
    uw = (x1 - x0) / units
    for i in range(units + 1):
        x = min(max(x0 + i * uw, x0 + 0.025), x1 - 0.025)
        b.box("plastic_white", x - 0.025, yf + 0.02, 0.42, x + 0.025, yb - 0.02, h - 0.18, bevel=0.005)
    for (z, off) in ((0.42, 0.06), (0.86, 0.2), (1.26, 0.3), (1.62, 0.38)):
        if z > 0.5:
            b.box("metal_brushed", x0, yf + off, z - 0.02, x1, yb - 0.04, z, bevel=0)
        for i in range(units):
            products_x(b, x0 + i * uw + 0.03, x0 + (i + 1) * uw - 0.03, z, yf + off, depth - off - 0.08,
                       rng, hmin=0.12, hmax=0.3, wmin=0.18, wmax=0.32)


def supermarket(b):
    W = 24.0
    rng = b.rng
    b.smooth_mats |= set(PRODUCE)
    shell(b, W, floor="stone_pale", wall="paint_white", skirting="plastic_white")
    b.box("paint_fresh_green", WALL, BACK - 0.012, 2.22, W - WALL, BACK, 2.42, bevel=0)

    # chillers along the back + sign
    chillers(b, 3.4, 16.2, BACK - 0.85, 0.85, 2.05, 6, rng)
    b.text("EMIT_sign_green", "FRESH MARKET", 9.8, BACK - 0.003, 3.12, 0.42, depth=0.02, res=1)

    # bread shelves, back left
    def loaves(b, xa, xb, z, front_y, depth, rng):
        if z < 0.3:     # wicker baskets on the bottom shelf
            b.box("leather_tan", xa + 0.05, front_y + 0.05, z, xb - 0.05, front_y + depth, z + 0.22, bevel=0)
            return
        x = xa + 0.08
        while x < xb - 0.1:
            ln = rng.uniform(0.2, 0.26)
            b.ico("food", x + ln / 2, front_y + 0.12 + rng.uniform(0, 0.12), z + 0.05, ln / 2, subdiv=1,
                  jitter=0.08, scale=(1.0, 0.6, 0.45))
            x += ln + rng.uniform(0.02, 0.05)
    with b.at(0.3, BACK, 0):
        case(b, 2.9, 0.45, 1.9, (0.15, 0.6, 1.05, 1.5), rng, bays=2, frame="oak", shelf="oak",
             panel="oak", stock=loaves)

    # produce island, front left
    b.box("oak", 0.9, 2.6, 0.0, 2.7, 5.2, 0.58, bevel=0.012)
    k = 0
    for cy in (2.95, 3.6, 4.25, 4.9):
        for cx in (1.35, 2.25):
            mat = (PRODUCE + ["plant"])[k % 4]
            produce_crate(b, cx, cy, 0.58, 0.82, 0.56, mat, rng)
            k += 1

    # 3 aisles: 4 gondolas running front-to-back (camera looks down the aisles)
    for xc in (4.4, 7.2, 10.0, 12.8):
        gondola(b, xc, 2.3, 5.9, 0.9, 1.75, (0.1, 0.5, 0.9, 1.3), rng, bays=3, end="paint_fresh_green", sbev=0,
                mats=PRODUCT_MATS, hmin=0.16, hmax=0.32, wmin=0.18, wmax=0.38, gap=(0.02, 0.05))
        # promo stack at the front end
        b.box("oak", xc - 0.4, 1.95, 0.0, xc + 0.4, 2.27, 0.1, bevel=0.006)
        for lvl in range(3):
            for s in range(2):
                m = PRODUCT_MATS[(int(xc) + lvl + s) % 6]
                b.box(m, xc - 0.38 + s * 0.38, 1.97, 0.1 + lvl * 0.24, xc - 0.01 + s * 0.38, 2.25,
                      0.33 + lvl * 0.24, bevel=0)
    for i, x in enumerate((5.8, 8.6, 11.4)):    # hanging aisle markers
        b.box("plastic_white", x - 0.35, 2.98, 2.28, x + 0.35, 3.02, 2.6, bevel=0.008)
        b.text("paint_fresh_green", str(i + 1), x, 2.978, 2.44, 0.24, depth=0.006)
        for sx in (-0.28, 0.28):
            b.rod("metal_black", (x + sx, 3.0, 2.6), (x + sx, 3.0, CEIL), 0.004, n=4, caps=False)

    # deli, back right
    b.box("plastic_white", 16.6, BACK - 0.012, 0.09, W - WALL, BACK, 2.2, bevel=0)
    b.box("metal_brushed", 16.9, BACK - 0.6, 0.0, 22.7, BACK, 0.9, bevel=0.01)
    b.box("plastic_white", 17.4, 5.65, 0.0, 22.2, 6.35, 0.9, bevel=0.01)
    b.box("paint_fresh_green", 17.44, 5.62, 0.1, 22.16, 5.65, 0.84, bevel=0.006)
    b.box("metal_brushed", 17.38, 5.62, 0.9, 22.22, 6.38, 0.93, bevel=0.006)
    b.box("GLASS_case", 17.45, 5.66, 0.93, 22.15, 5.68, 1.32, bevel=0)
    b.box("GLASS_case", 17.45, 5.66, 1.32, 22.15, 6.1, 1.335, bevel=0)
    for i in range(10):
        x = 17.7 + i * 0.46
        if i % 3 == 0:
            b.cyl("produce_yellow", x, 5.95, 0.93, 0.13, 0.1, n=12, bevel=0.01)
        else:
            b.ico("food", x, 5.95, 1.0, 0.11, subdiv=1, jitter=0.12, scale=(1.4, 1, 0.6))
    b.text("EMIT_sign_green", "DELI", 19.8, BACK - 0.003, 3.0, 0.4, depth=0.02, res=1)

    # 3 checkouts, front right: belt counters running front-to-back
    for i, c in enumerate((17.4, 19.6, 21.8)):
        b.box("plastic_white", c - 0.3, 1.6, 0.0, c + 0.3, 3.3, 0.86, bevel=0.01)
        b.box("paint_fresh_green", c - 0.32, 1.63, 0.1, c - 0.3, 3.27, 0.8, bevel=0)
        b.box("screen_bezel", c - 0.28, 2.0, 0.86, c + 0.05, 3.28, 0.89, bevel=0.004)
        b.box("metal_brushed", c - 0.3, 1.6, 0.86, c + 0.3, 2.0, 0.88, bevel=0.004)
        till(b, c + 0.16, 2.7, 0.86, rz=90)
        b.rod("metal_brushed", (c + 0.22, 3.22, 0.86), (c + 0.22, 3.22, 2.15), 0.016, n=6)
        b.box("EMIT_sign_green", c + 0.1, 3.18, 2.15, c + 0.34, 3.26, 2.35, bevel=0.01)
    # basket stack by the entrance
    for k in range(5):
        b.box("prod_red", 0.35 + 0.01 * k, 1.0, 0.0 + 0.09 * k, 0.8 + 0.01 * k, 1.35, 0.1 + 0.09 * k, bevel=0.01)

    for y in (1.8, 3.9, 6.0):
        linear_light(b, 0.8, W - 0.8, y, mat="EMIT_ceiling")

    # people
    for c in (17.4, 19.6, 21.8):
        b.anchor("staff", c + 0.68, 2.6, 0, facing=-90, tag="till")
    b.anchor("staff", 21.65, 6.95, 0, facing=0, tag="deli")    # in the gap between till 2 and its queue
    for c in (17.4, 19.6, 21.8):
        b.anchor("stand", c - 0.68, 2.5, 0, facing=90, tag="queue")
    b.anchor("stand", 16.05, 3.0, 0, facing=90, tag="queue")
    b.anchor("stand", 18.3, 5.2, 0, facing=180, tag="deli")
    for (x, y, yaw) in ((5.15, 3.3, -90), (6.45, 4.9, 90), (7.95, 3.3, -90), (9.25, 4.9, 90),
                        (10.75, 3.3, -90), (12.05, 4.9, 90), (3.65, 4.1, 90), (13.55, 4.1, -90)):
        b.anchor("browse", x, y, 0, facing=yaw, tag="aisle")
    for x in (5.0, 9.4, 13.8):
        b.anchor("browse", x, 6.7, 0, facing=180, tag="chiller")
    b.anchor("browse", 3.0, 3.9, 0, facing=-90, tag="produce")
    b.anchor("browse", 1.8, 5.5, 0, facing=0, tag="produce")
    b.anchor("browse", 1.8, 7.15, 0, facing=180, tag="bakery")
