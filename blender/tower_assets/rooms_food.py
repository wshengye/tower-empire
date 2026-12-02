"""Food and drink rooms (economy update, batch B).

Same frame as rooms.py: x in [0, W], y in [0, 8] going back from the open
front, z up; side walls 0.1 m thick inside the footprint, back wall from
y = 7.85. Every venue has its own palette and silhouette:

    bakery       warm cream and pastels, glass case full of little cakes, ovens behind
    bubble_tea   bright and playful, rounded pink counter, sample cups, front window ledge
    noodle_bar   dark wood and slate, open kitchen with steaming pots, red lanterns
    fast_food    clean white with red/yellow, menu screens over the counter, booths
    fine_dining  midnight walls, white tablecloths, backlit wine wall, kitchen pass
    bar          near-black and plum, backlit bottle wall, brass, velvet lounge

People anchors (b.anchor) follow rooms.py: staff face the camera half and stand
where queueing customers don't hide them; queue spots are listed front first.
"""

import math

from . import materials, props
from .props import HIP_ARMCHAIR, HIP_SIDE_CHAIR, sofa_hips
from .rooms import BACK, CEIL, WALL, hung_linear, shell

R = materials.register

# --- palette additions (prefixed per venue so other modules can't clash) -----
# bakery
R("bk_cream", "#F2E7D3", 0.85)            # walls
R("bk_floor", "#EADFCB", 0.3)             # floor
R("bk_tile", "#C49274", 0.3)              # checker tiles
R("bk_mint", "#A8D5C3", 0.35)             # back wall tiles, accents
R("bk_pink", "#E8B1BA", 0.55)             # counter
R("bk_crust", "#AE6630", 0.7)             # baked goods
R("bk_bread", "#DDA765", 0.75)
R("bk_cake", "#F6ECD9", 0.6)
R("bk_icing", "#EF8FAB", 0.45)
R("bk_choc", "#5A3322", 0.5)
R("EMIT_bk_oven", "#5A2A12", 0.3, emit="#FF8A3D", strength=3.0)
R("EMIT_bk_sign", "#F3B3C4", 0.4, emit="#FF8FB4", strength=3.0)
# bubble tea
R("bt_lilac", "#B8A4E3", 0.7)
R("bt_yellow", "#F7D65C", 0.6)
R("bt_pink", "#F39BBB", 0.45)
R("bt_teal", "#4FC6BA", 0.45)
R("bt_milktea", "#C99B6C", 0.35)
R("bt_taro", "#B58AD8", 0.35)
R("bt_matcha", "#9CC66B", 0.35)
R("bt_pearl", "#261A15", 0.2)
R("GLASS_bt_cup", "#F4F8F8", 0.05, alpha=0.3)
R("EMIT_bt_sign", "#F7A8C6", 0.4, emit="#FF7FB8", strength=3.5)
# noodle bar
R("nd_clay", "#B7A184", 0.85)             # plaster walls
R("nd_red", "#A3302A", 0.6)               # noren, stools
R("nd_broth", "#C2843F", 0.25)
R("EMIT_nd_lantern", "#C8452E", 0.6, emit="#FF5E36", strength=3.0)
R("EMIT_nd_paper", "#F2E3C8", 0.7, emit="#FFD9A0", strength=3.0)
R("GLASS_nd_steam", "#F6F6F6", 0.9, alpha=0.25)
# fast food
R("ff_red", "#D3282E", 0.4)
R("ff_yellow", "#F4C232", 0.45)
R("ff_vinyl", "#C2272D", 0.3)
# fine dining
R("fd_wall", "#28334A", 0.75)             # midnight blue
R("fd_linen", "#F4F2ED", 0.9)
R("fd_velvet", "#5C1E2A", 0.8)
# bar
R("bar_wall", "#1B191D", 0.8)
R("bar_velvet", "#4B2443", 0.8)
R("EMIT_bar_back", "#E9A35A", 0.4, emit="#FF9038", strength=2.5)
R("EMIT_bar_neon", "#E25AA8", 0.4, emit="#FF4FB8", strength=4.0)

BAKED = {"bk_crust", "bk_bread", "bk_cake", "bk_icing", "bk_choc"}


# =====================================================================
# shared helpers
# =====================================================================
def _downlights(b, xs, ys, **kw):
    for x in xs:
        for y in ys:
            props.downlight(b, x, y, z=CEIL, **kw)


def _till(b, x, y, z, facing_staff=True):
    """Small POS screen on a counter; screen faces the staff (+Y) by default."""
    with b.at(x, y, z, rz=180 if facing_staff else 0):
        b.box("screen_bezel", -0.15, -0.02, 0.1, 0.15, 0.02, 0.3, bevel=0.005)
        b.box("EMIT_screen", -0.135, -0.024, 0.115, 0.135, -0.019, 0.285, bevel=0)
        b.box("screen_bezel", -0.03, 0.0, 0.0, 0.03, 0.04, 0.12, bevel=0.004)


def _table_for_two(b, tx, ty, r=0.33, top="marble", frame="metal_black", seat="fabric_blue",
                   wood=None, tag="table"):
    """Round pedestal table with a chair on each side; sitters face it sideways."""
    with b.at(tx, ty, 0):
        props.round_table(b, r=r, top=top, frame=frame)
    for sx in (-1, 1):
        with b.at(tx + sx * 0.62, ty, 0, rz=-90 * sx):
            props.side_chair(b, seat=seat, wood=wood)
            b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)


def _hex(b, mat, x, y, z, r):
    """Flat hexagon facing -Y (a bottle end in a wine rack)."""
    pts = [(x + r * math.cos(math.radians(60 * i)), y, z + r * math.sin(math.radians(60 * i)))
           for i in range(6)]
    b.poly(mat, pts)


# =====================================================================
# Bakery (4 tiles)
# =====================================================================
def _pastry(b, kind, x, y, z, rng):
    """One little baked good standing on a shelf of the case at height z
    (about 0.2 m across, so it still reads from the room camera)."""
    if kind == "cake":
        r, h = rng.uniform(0.085, 0.105), rng.uniform(0.08, 0.1)
        b.cyl(rng.choice(("bk_cake", "bk_choc", "bk_icing", "bk_mint")), x, y, z, r, h, n=10, bevel=0.01)
        b.cyl(rng.choice(("bk_icing", "bk_cake", "prod_yellow")), x, y, z + h, r * 0.97, 0.014, n=10)
        b.sphere("prod_red", x, y, z + h + 0.03, 0.02, u=5, v=3)
    elif kind == "loaf":
        b.sphere(rng.choice(("bk_crust", "bk_bread")), x, y, z + 0.05, 0.085, u=8, v=4,
                 scale=(1.4, 0.95, 0.62))
    elif kind == "croissant":
        for dx in (-0.065, 0.065):
            b.sphere("bk_bread", x + dx, y, z + 0.03, 0.055, u=6, v=4, scale=(1.5, 0.8, 0.6))
    elif kind == "macaron":
        for i, dx in enumerate((-0.075, 0.0, 0.075)):
            mat = ("prod_pink", "prod_green", "prod_yellow", "bk_mint", "bk_icing")[(i + int(x * 10)) % 5]
            b.cyl(mat, x + dx, y, z, 0.034, 0.036, n=8, bevel=0.012)
    elif kind == "donut":
        b.cyl("bk_bread", x, y, z, 0.08, 0.045, n=10, bevel=0.016)
        b.cyl(rng.choice(("bk_icing", "bk_choc", "bk_mint")), x, y, z + 0.045, 0.074, 0.014, n=10)
    else:  # fruit tart
        b.cyl("bk_bread", x, y, z, 0.09, 0.04, n=10, bevel=0.01)
        for i in range(3):
            a = math.radians(120 * i + 30)
            b.sphere(("prod_red", "prod_green", "prod_yellow")[i], x + 0.04 * math.cos(a),
                     y + 0.04 * math.sin(a), z + 0.052, 0.024, u=5, v=3)


def bakery(b):
    W = 8.0
    b.smooth_mats |= BAKED
    rng = b.rng
    shell(b, W, floor="bk_floor", wall="bk_cream", ceiling="bk_cream", skirting="oak")
    # checkerboard floor
    t = 0.5
    for i in range(int((W - 2 * WALL) / t)):
        for j in range(int(BACK / t)):
            if (i + j) % 2 == 0:
                x0 = WALL + i * t
                b.quad_z("bk_tile", x0, j * t, min(x0 + t, W - WALL), (j + 1) * t, 0.0105)
    # mint tiled back wall with an oak cornice
    b.box("bk_mint", WALL, BACK - 0.012, 0.09, W - WALL, BACK, 2.45, bevel=0)
    b.box("oak", WALL, BACK - 0.04, 2.45, W - WALL, BACK, 2.5, bevel=0.006, axes="x")

    # --- deck ovens on the back wall (glowing windows) ------------------------
    ox0, ox1 = 0.5, 3.3
    b.box("metal_black", ox0 + 0.06, BACK - 0.74, 0.0, ox1 - 0.06, BACK - 0.06, 0.55, bevel=0.01)
    b.box("metal_brushed", ox0, BACK - 0.8, 0.55, ox1, BACK - 0.02, 2.05, bevel=0.02, seg=2)
    for i in range(3):
        z = 0.68 + i * 0.46
        b.box("metal_black", ox0 + 0.12, BACK - 0.83, z, ox1 - 0.12, BACK - 0.79, z + 0.36, bevel=0.01)
        b.box("EMIT_bk_oven", ox0 + 0.3, BACK - 0.835, z + 0.08, ox1 - 0.3, BACK - 0.83, z + 0.26, bevel=0)
        b.rod("metal_brushed", (ox0 + 0.3, BACK - 0.845, z + 0.31), (ox1 - 0.3, BACK - 0.845, z + 0.31),
              0.012, n=6)
    b.box("metal_brushed", ox0 + 0.2, BACK - 0.6, 2.05, ox1 - 0.2, BACK - 0.02, 2.3, bevel=0.01)
    b.cyl("metal_brushed", (ox0 + ox1) / 2, BACK - 0.3, 2.3, 0.12, CEIL - 2.3, n=10)

    # --- bread rack ------------------------------------------------------------
    rx0, rx1 = 3.55, 5.05
    for x in (rx0, rx1 - 0.04):
        b.box("oak", x, BACK - 0.42, 0.0, x + 0.04, BACK - 0.02, 2.1, bevel=0.006)
    for k in range(5):
        z = 0.35 + k * 0.4
        b.box("oak", rx0, BACK - 0.42, z - 0.03, rx1, BACK - 0.02, z, bevel=0.006, axes="x")
        for i in range(4):
            x = rx0 + 0.24 + i * (rx1 - rx0 - 0.48) / 3 + rng.uniform(-0.03, 0.03)
            b.sphere("bk_crust" if (i + k) % 2 else "bk_bread", x, BACK - 0.22, z + 0.05, 0.075,
                     u=8, v=5, scale=(1.5, 1.0, 0.68))
    # wall shelves with pastel cake boxes behind the till
    for z in (1.35, 1.8):
        b.box("oak", 5.3, BACK - 0.3, z - 0.03, 7.7, BACK - 0.02, z, bevel=0.006, axes="x")
        x = 5.4
        while x < 7.45:
            w = rng.uniform(0.22, 0.32)
            h = rng.uniform(0.14, 0.24)
            b.box(rng.choice(("bk_pink", "bk_mint", "bk_cake", "bk_icing")), x, BACK - 0.26, z, x + w,
                  BACK - 0.06, z + h, bevel=0.008)
            x += w + rng.uniform(0.04, 0.09)
    b.text("EMIT_bk_sign", "BAKERY", 5.6, BACK - 0.002, 2.98, 0.42, depth=0.02)

    # --- counter with a glass case full of little cakes and breads ------------
    cx0, cx1, cy0, cy1, ch = 0.5, 5.6, 5.0, 5.65, 0.92
    b.box("bk_pink", cx0, cy0 + 0.03, 0.0, cx1, cy1, ch, bevel=0.015)
    for i in range(1, 12):
        x = cx0 + i * (cx1 - cx0) / 12
        b.box("bk_cake", x - 0.012, cy0 + 0.015, 0.12, x + 0.012, cy0 + 0.035, ch - 0.06, bevel=0.005)
    b.box("oak", cx0 + 0.02, cy0 + 0.02, 0.0, cx1 - 0.02, cy0 + 0.045, 0.1, bevel=0)
    b.box("oak", cx0 - 0.02, cy0 - 0.02, ch, cx1 + 0.02, cy1 + 0.02, ch + 0.04, bevel=0.01)
    gx0, gx1, gz = 0.6, 4.3, ch + 0.04
    gt = 0.58                                  # case height: two lit tiers of cakes
    b.box("metal_brushed", gx0, cy0, gz, gx1, cy0 + 0.55, gz + 0.03, bevel=0.004)
    b.box("GLASS_case", gx0, cy0, gz + 0.03, gx1, cy0 + 0.55, gz + gt, bevel=0.004)
    b.box("metal_brushed", gx0, cy0, gz + gt, gx1, cy0 + 0.55, gz + gt + 0.02, bevel=0.004)
    b.box("EMIT_warm", gx0 + 0.05, cy0 + 0.12, gz + gt - 0.006, gx1 - 0.05, cy0 + 0.42, gz + gt - 0.001, bevel=0)
    b.box("bk_cake", gx0 + 0.02, cy0 + 0.04, gz + 0.03, gx1 - 0.02, cy0 + 0.51, gz + 0.035, bevel=0)
    b.box("bk_cake", gx0 + 0.02, cy0 + 0.04, gz + 0.3, gx1 - 0.02, cy0 + 0.51, gz + 0.31, bevel=0)
    kinds = ("cake", "macaron", "donut", "tart", "cake", "croissant", "macaron", "donut")
    n = 13
    for tier, z in enumerate((gz + 0.035, gz + 0.31)):
        # back row stands on a little white riser so it shows over the front row
        b.box("bk_cake", gx0 + 0.04, cy0 + 0.29, z, gx1 - 0.04, cy0 + 0.49, z + 0.05, bevel=0.004)
        for row, (y, off, dz) in enumerate(((cy0 + 0.16, 0.0, 0.0), (cy0 + 0.39, 0.5, 0.05))):
            for i in range(n - row):
                x = gx0 + 0.18 + (i + off) * (gx1 - gx0 - 0.36) / (n - 1)
                _pastry(b, kinds[(i + 3 * tier + 5 * row) % len(kinds)], x, y, z + dz, rng)
    _till(b, 5.05, 5.4, ch + 0.04)
    for x in (1.3, 2.6, 3.9):
        with b.at(x, 5.35, 0):
            props.pendant(b, drop=1.25, ceiling=CEIL, shade="bk_mint", style="cone", r=0.19)

    # --- two small tables -------------------------------------------------------
    for tx in (1.8, 6.1):
        _table_for_two(b, tx, 2.7, r=0.33, top="ceramic", seat="bk_mint", wood="oak")
    with b.at(7.45, 0.9, 0):
        props.plant(b, h=1.1, pot_r=0.18, pot="pot_white", style="bush")
    _downlights(b, (1.5, 4.0, 6.5), (1.8, 3.7))

    # --- people -----------------------------------------------------------------
    b.anchor("staff", 3.9, 6.3, 0, facing=0, tag="counter")    # behind the cake case
    b.anchor("staff", 1.9, 6.45, 0, facing=0, tag="oven")      # baker at the ovens
    b.anchor("stand", 5.05, 4.55, 0, facing=180, tag="queue")  # at the till
    b.anchor("stand", 5.9, 4.45, 0, facing=-90, tag="queue")   # next, along the counter


# =====================================================================
# Bubble tea (2 tiles)
# =====================================================================
def _cup(b, x, y, z, tea, scale=1.0, straw="bt_pink"):
    """Sealed bubble tea cup: clear cup, tea, black pearls, a fat straw."""
    s = scale
    b.cyl("GLASS_bt_cup", x, y, z, 0.042 * s, 0.15 * s, n=10, r2=0.05 * s)
    b.cyl(tea, x, y, z + 0.035 * s, 0.038 * s, 0.1 * s, n=10, r2=0.044 * s)
    b.cyl("bt_pearl", x, y, z + 0.004, 0.036 * s, 0.03 * s, n=10)
    b.rod(straw, (x + 0.01 * s, y, z + 0.08 * s), (x + 0.025 * s, y, z + 0.22 * s), 0.008 * s, n=6)


def bubble_tea(b):
    W = 4.0
    shell(b, W, floor="stone_pale", wall="paint_white", ceiling="paint_white", skirting="plastic_white")
    rng = b.rng
    b.box("bt_lilac", WALL, 0.0, 0.09, WALL + 0.01, BACK, CEIL, bevel=0)
    b.box("bt_yellow", WALL, BACK - 0.01, 0.09, W - WALL, BACK, CEIL, bevel=0)
    # big "pearls" on the right wall
    for (y, z, r, mat) in ((1.2, 2.4, 0.34, "bt_pink"), (2.0, 1.5, 0.22, "bt_teal"),
                           (2.6, 2.7, 0.18, "bt_pearl"), (3.3, 1.9, 0.3, "bt_yellow"),
                           (4.1, 2.8, 0.2, "bt_pink"), (1.0, 1.2, 0.14, "bt_pearl")):
        b.cyl(mat, W - WALL - 0.012, y, z, r, 0.012, n=18, axis="x")
    # ... and on the lilac wall, which is what the angled thumbnail camera sees most of
    for (y, z, r, mat) in ((0.9, 2.5, 0.3, "bt_yellow"), (1.7, 1.6, 0.2, "bt_pink"),
                           (2.4, 2.7, 0.24, "bt_teal"), (3.1, 1.3, 0.13, "bt_pearl"),
                           (3.6, 2.2, 0.32, "bt_pink"), (4.3, 3.0, 0.15, "bt_pearl"),
                           (2.6, 1.95, 0.11, "bt_yellow")):
        b.cyl(mat, WALL + 0.01, y, z, r, 0.012, n=18, axis="x")

    # --- rounded pink counter -----------------------------------------------------
    cy0, cy1, ch, ex = 4.7, 5.3, 1.0, 2.95
    b.box("bt_pink", WALL, cy0, 0.0, ex, cy1, ch, bevel=0.012)
    b.cyl("bt_pink", ex, 5.0, 0.0, 0.3, ch, n=20)
    b.box("bt_teal", WALL, cy0 - 0.006, 0.52, ex, cy0, 0.6, bevel=0)
    b.box("plastic_white", WALL, cy0 - 0.004, 0.0, ex, cy0 + 0.01, 0.1, bevel=0)
    b.box("ceramic", WALL, cy0 - 0.03, ch, ex, cy1 + 0.02, ch + 0.04, bevel=0.01)
    b.cyl("ceramic", ex, 5.0, ch, 0.33, 0.042, n=20, bevel=0.01)   # 2 mm proud of the top: no z-fight
    _till(b, 1.55, 5.05, ch + 0.04)
    b.box("screen_bezel", 0.95, 4.78, ch + 0.04, 1.1, 4.9, ch + 0.09, bevel=0.006)   # card reader
    for i, tea in enumerate(("bt_milktea", "bt_taro", "bt_matcha", "bt_milktea", "bt_taro")):
        _cup(b, 1.75 + i * 0.24, 4.82, ch + 0.04, tea, straw=("bt_pink", "bt_teal", "bt_yellow")[i % 3])

    # --- back counter: tea urns, shakers, the cup sealer -----------------------------
    b.box("plastic_white", 0.25, BACK - 0.6, 0.0, W - 0.25, BACK - 0.02, 0.9, bevel=0.01)
    for i in range(4):
        x0 = 0.27 + i * (W - 0.54) / 4
        b.box("bt_teal", x0 + 0.01, BACK - 0.61, 0.1, x0 + (W - 0.54) / 4 - 0.01, BACK - 0.6, 0.86, bevel=0.006)
    b.box("ceramic", 0.23, BACK - 0.62, 0.9, W - 0.23, BACK - 0.02, 0.94, bevel=0.008)
    for x in (0.5, 0.85, 1.2):
        b.cyl("metal_brushed", x, BACK - 0.3, 0.94, 0.12, 0.42, n=12, bevel=0.01)
        b.box("metal_black", x - 0.02, BACK - 0.45, 1.02, x + 0.02, BACK - 0.41, 1.08, bevel=0.004)
    for i in range(4):
        b.cyl("GLASS_bt_cup", 1.55 + i * 0.12, BACK - 0.28, 0.94, 0.045, 0.32, n=10, r2=0.05)
    for i, mat in enumerate(("prod_red", "bt_yellow", "bt_matcha", "bt_pink")):
        props.bottle(b, 3.1 + i * 0.16, BACK - 0.25, 0.94, mat, h=0.28, r=0.035)
    sx = 2.6    # sealing machine
    b.box("plastic_white", sx - 0.2, BACK - 0.5, 0.94, sx + 0.2, BACK - 0.1, 1.38, bevel=0.03, seg=2)
    b.box("bt_teal", sx - 0.14, BACK - 0.505, 1.12, sx + 0.14, BACK - 0.495, 1.3, bevel=0.006)
    b.box("screen_bezel", sx - 0.15, BACK - 0.5, 1.0, sx + 0.15, BACK - 0.2, 1.06, bevel=0.01)
    _cup(b, sx, BACK - 0.36, 1.06, "bt_milktea")
    # shelf with cup stacks
    b.box("plastic_white", 0.3, BACK - 0.25, 1.62, W - 0.3, BACK - 0.02, 1.65, bevel=0.005, axes="x")
    for i in range(7):
        b.cyl("GLASS_bt_cup", 0.55 + i * 0.47, BACK - 0.13, 1.65, 0.045, 0.24, n=10, r2=0.05)

    # --- menu lightbox with drink pictures --------------------------------------------
    mz0, mz1 = 2.0, 2.9
    b.box("bt_teal", 0.35, BACK - 0.05, mz0 - 0.04, W - 0.35, BACK - 0.01, mz1 + 0.04, bevel=0.01)
    b.box("EMIT_sign", 0.4, BACK - 0.056, mz0, W - 0.4, BACK - 0.05, mz1, bevel=0)
    for i, mat in enumerate(("bt_milktea", "bt_taro", "bt_matcha", "bt_pink")):
        x = 0.85 + i * 0.77
        b.cyl(mat, x, BACK - 0.064, 2.6, 0.15, 0.008, n=16, axis="y")
        for r in range(2):
            b.box("plaster_dark", x - 0.2, BACK - 0.06, 2.3 - r * 0.1, x + 0.2 - r * 0.1, BACK - 0.056,
                  2.33 - r * 0.1, bevel=0)
    b.text("EMIT_bt_sign", "BUBBLE TEA", W / 2, BACK - 0.012, 3.22, 0.3, depth=0.02)

    # --- window ledge with two stools at the front --------------------------------------
    lx0, lx1 = 2.1, W - WALL - 0.02
    b.box("oak", lx0, 0.7, 1.0, lx1, 1.05, 1.04, bevel=0.008)
    for x in (lx0 + 0.04, lx1 - 0.04):
        b.box("metal_brushed", x - 0.02, 0.8, 0.0, x + 0.02, 0.95, 1.0, bevel=0.005)
    b.rod("metal_brushed", (lx0 + 0.04, 0.86, 0.24), (lx1 - 0.04, 0.86, 0.24), 0.015, n=6)
    for x in (2.85, 3.55):          # right-hand end, so the tea maker shows between them
        with b.at(x, 1.55, 0):
            props.bar_stool(b, seat="bt_teal", frame="metal_brushed", h=0.76)
            b.anchor("seat", 0, 0, 0.77, facing=0, tag="ledge")   # faces the window (camera)
    _downlights(b, (1.0, 3.0), (1.7, 3.4, 5.6), mat="EMIT_warm")
    del rng

    # --- people -------------------------------------------------------------------------
    b.anchor("staff", 1.9, 6.0, 0, facing=0, tag="cashier")
    b.anchor("staff", 2.6, 6.6, 0, facing=0, tag="tea")       # at the sealer
    for y in (4.25, 3.55, 2.85):          # one line down the left side, front first
        b.anchor("stand", 1.0, y, 0, facing=180, tag="queue")


# =====================================================================
# Noodle bar (6 tiles)
# =====================================================================
def _lantern(b, x, y, z, mat="EMIT_nd_lantern", r=0.2):
    b.rod("metal_black", (x, y, z + r * 1.25), (x, y, CEIL), 0.004, n=4, caps=False)
    b.cyl("wood_dark", x, y, z + r * 1.1, r * 0.55, 0.06, n=10)
    b.sphere(mat, x, y, z, r, u=10, v=6, scale=(1, 1, 1.22))
    b.cyl("wood_dark", x, y, z - r * 1.25, r * 0.5, 0.06, n=10)


def noodle_bar(b):
    W = 12.0
    shell(b, W, floor="stone_dark", wall="nd_clay", back="tile_dark", ceiling="wood_dark",
          skirting="wood_dark")
    rng = b.rng
    for x in (1.0, 3.0, 5.0, 7.0, 9.0, 11.0):          # timber beams running front to back
        b.box("walnut", x - 0.07, 0.0, CEIL - 0.16, x + 0.07, BACK, CEIL, bevel=0.01, axes="y")
    # slatted timber on the back wall of the dining side, red band on the left wall
    for i in range(14):
        x = 8.95 + i * 0.2
        b.box("walnut", x, BACK - 0.04, 0.09, x + 0.12, BACK, CEIL, bevel=0.005, axes="z")
    b.box("nd_red", WALL, 0.0, 1.0, WALL + 0.012, BACK, 1.12, bevel=0)

    # --- open kitchen along the back -------------------------------------------------
    kx0, kx1 = 0.6, 8.6
    b.box("metal_brushed", kx0, BACK - 0.7, 0.0, kx1, BACK - 0.02, 0.9, bevel=0.012)
    for i, x in enumerate((1.3, 2.25, 3.2)):           # stockpots with steam
        b.cyl("metal_black", x, BACK - 0.36, 0.9, 0.21, 0.025, n=12)
        b.cyl("metal_brushed", x, BACK - 0.36, 0.925, 0.21, 0.38, n=14, bevel=0.01)
        b.cyl("nd_broth", x, BACK - 0.36, 1.3, 0.19, 0.01, n=14)
        b.cyl("GLASS_nd_steam", x, BACK - 0.36, 1.33, 0.13, 0.3, n=10, r2=0.18)
        b.cyl("GLASS_nd_steam", x + 0.04, BACK - 0.34, 1.65, 0.17, 0.32, n=10, r2=0.08)
    b.box("metal_dark", 4.0, BACK - 0.66, 0.9, 5.3, BACK - 0.08, 1.0, bevel=0.01)   # noodle boiler
    for i in range(4):
        b.box("metal_black", 4.12 + i * 0.3, BACK - 0.5, 1.0, 4.32 + i * 0.3, BACK - 0.25, 1.1, bevel=0.01)
        b.rod("metal_black", (4.22 + i * 0.3, BACK - 0.5, 1.1), (4.22 + i * 0.3, BACK - 0.62, 1.22), 0.01, n=4)
    b.box("metal_brushed", 0.8, BACK - 0.95, 2.15, 5.6, BACK - 0.02, 2.55, bevel=0.015)   # hood
    b.box("EMIT_ceiling", 0.9, BACK - 0.9, 2.144, 5.5, BACK - 0.75, 2.15, bevel=0)
    b.box("metal_brushed", 2.9, BACK - 0.5, 2.55, 3.5, BACK - 0.1, CEIL, bevel=0.01)
    for z in (1.45, 1.9):                                # shelves of bowls and jars
        b.box("walnut", 5.8, BACK - 0.3, z - 0.035, 8.4, BACK - 0.02, z, bevel=0.006, axes="x")
        for i in range(7):
            x = 5.98 + i * 0.36
            if (i + int(z * 10)) % 3 == 0:
                b.cyl("nd_red", x, BACK - 0.16, z, 0.07, 0.2, n=10, bevel=0.01)
            else:
                for k in range(3):
                    b.cyl("ceramic", x, BACK - 0.16, z + k * 0.05, 0.09, 0.045, n=12, r2=0.11)

    # --- the long counter with a raised pick-up ledge --------------------------------
    mx0, mx1 = 0.6, 8.6
    b.box("walnut", mx0, 4.65, 0.0, mx1, 5.25, 0.9, bevel=0.012)
    for i in range(20):
        x = mx0 + 0.1 + i * (mx1 - mx0 - 0.2) / 19
        b.box("wood_dark", x - 0.04, 4.63, 0.1, x + 0.04, 4.65, 0.86, bevel=0.006, axes="z")
    b.box("oak", mx0 - 0.03, 4.4, 0.9, mx1 + 0.03, 5.25, 0.95, bevel=0.012, seg=2)
    for x in (mx0 + 0.1, 2.6, 4.6, 6.6, mx1 - 0.1):
        b.box("wood_dark", x - 0.025, 5.08, 0.95, x + 0.025, 5.18, 1.15, bevel=0.005)
    b.box("oak", mx0, 4.98, 1.15, mx1, 5.25, 1.19, bevel=0.008)
    b.box("metal_brushed", mx0, 5.25, 0.0, mx1, 5.85, 0.88, bevel=0.01)          # kitchen-side prep
    b.rod("brass", (mx0 + 0.1, 4.55, 0.2), (mx1 - 0.1, 4.55, 0.2), 0.02, n=8)   # footrail
    for x in (mx0 + 0.3, 4.6, mx1 - 0.3):
        b.rod("brass", (x, 4.55, 0.2), (x, 4.65, 0.2), 0.012, n=6)
    # noren curtain over the pass and the sign board
    b.rod("wood_dark", (0.7, 5.19, 2.62), (8.5, 5.19, 2.62), 0.025, n=8)
    for i in range(8):
        x0 = 0.8 + i * 0.97
        b.box("nd_red", x0, 5.18, 2.05, x0 + 0.9, 5.2, 2.6, bevel=0)
    b.box("wood_dark", 2.3, 5.05, 2.68, 6.9, 5.2, 3.2, bevel=0.01)
    for x in (2.6, 6.6):
        b.rod("metal_black", (x, 5.12, 3.2), (x, 5.12, CEIL), 0.006, n=4, caps=False)
    b.text("EMIT_nd_paper", "NOODLES", 4.6, 5.048, 2.94, 0.36, depth=0.02)

    # --- eight stools at the counter (they face the kitchen) ---------------------------
    for i in range(8):
        x = 1.05 + i * 0.98
        with b.at(x, 3.9, 0, rz=180):
            props.bar_stool(b, seat="nd_red", frame="metal_black", h=0.64)
            b.anchor("seat", 0, 0, 0.65, tag="counter")
        # condiments and the odd bowl on the counter
        b.box("wood_dark", x + 0.12, 4.62, 0.95, x + 0.36, 4.74, 0.97, bevel=0.004)
        b.cyl("nd_red", x + 0.17, 4.68, 0.97, 0.022, 0.1, n=6)
        b.cyl("wood_dark", x + 0.3, 4.68, 0.97, 0.025, 0.12, n=6)
        if i % 2 == 0:
            b.cyl("ceramic", x - 0.12, 4.6, 0.95, 0.07, 0.07, n=12, r2=0.11)
            b.cyl("nd_broth", x - 0.12, 4.6, 1.01, 0.1, 0.008, n=12)
    for x in (1.5, 3.2, 4.9, 6.6, 8.3):
        _lantern(b, x, 3.55, 2.55)

    # --- banquette along the slatted back wall: two tables, diners face the camera ---
    b.box("wood_dark", 9.0, 7.3, 0.0, W - WALL, BACK - 0.04, 0.4, bevel=0.012)
    b.box("nd_red", 9.0, 7.3, 0.4, W - WALL, BACK - 0.04, 0.46, bevel=0.02, seg=2)
    b.box("nd_red", 9.0, 7.66, 0.46, W - WALL, BACK - 0.04, 1.02, bevel=0.025, seg=2)
    for tx, hips in ((9.85, (9.55, 10.15)), (11.15, (10.85, 11.45))):
        # centre-pedestal table: corner legs would sit in the diners' laps
        b.box("walnut", tx - 0.55, 6.65, 0.705, tx + 0.55, 7.25, 0.74, bevel=0.012)
        b.cyl("metal_black", tx, 6.95, 0.02, 0.035, 0.685, n=8)
        b.box("metal_black", tx - 0.35, 6.92, 0.0, tx + 0.35, 6.98, 0.024, bevel=0.004)
        b.box("metal_black", tx - 0.03, 6.72, 0.0, tx + 0.03, 7.18, 0.024, bevel=0.004)
        b.cyl("ceramic", tx - 0.3, 6.85, 0.74, 0.08, 0.07, n=12, r2=0.12)
        b.cyl("nd_broth", tx - 0.3, 6.85, 0.8, 0.11, 0.008, n=12)
        b.cyl("nd_red", tx + 0.25, 6.8, 0.74, 0.022, 0.1, n=6)
        for hx in hips:
            b.anchor("seat", hx, 7.5, 0.46, facing=0, tag="table")
        _lantern(b, tx, 6.95, 2.4, mat="EMIT_nd_paper", r=0.18)
    # water station on the right wall, plant by the entrance
    b.box("walnut", W - WALL - 0.45, 3.4, 0.0, W - WALL, 4.4, 0.9, bevel=0.012)
    b.box("oak", W - WALL - 0.47, 3.38, 0.9, W - WALL, 4.42, 0.94, bevel=0.008)
    b.cyl("metal_brushed", W - WALL - 0.22, 3.65, 0.94, 0.09, 0.4, n=10, bevel=0.01)
    for i in range(4):
        b.cyl("ceramic", W - WALL - 0.22, 3.95 + i * 0.12 - 0.06 * (i // 2), 0.94 + 0.08 * (i // 2),
              0.035, 0.08, n=8, r2=0.042)
    with b.at(11.5, 1.0, 0):
        props.plant(b, h=1.3, pot_r=0.2, pot="pot_dark", style="blades")
    b.cyl("nd_red", W - WALL - 0.015, 3.9, 2.2, 0.55, 0.015, n=24, axis="x")
    for (x, y, z) in ((9.7, 2.4, 2.5), (10.7, 3.4, 2.3), (11.2, 1.9, 2.6)):
        _lantern(b, x, y, z, mat="EMIT_nd_lantern", r=0.17)

    # --- ticket machine by the entrance -------------------------------------------------
    b.box("metal_brushed", WALL, 1.75, 0.0, 0.5, 2.35, 1.55, bevel=0.015)
    b.box("EMIT_screen", 0.5, 1.85, 1.05, 0.506, 2.25, 1.4, bevel=0)
    for r in range(3):
        for c in range(4):
            b.box("nd_red" if (r + c) % 2 else "plastic_white", 0.5, 1.86 + c * 0.1, 0.72 + r * 0.09,
                  0.512, 1.93 + c * 0.1, 0.78 + r * 0.09, bevel=0)
    _downlights(b, (9.8, 11.0), (2.0, 4.6), trim="brass")
    del rng

    # --- people ---------------------------------------------------------------------------
    b.anchor("staff", 2.9, 6.45, 0, facing=0, tag="chef")      # shows between sitters 2 and 3
    b.anchor("staff", 6.52, 6.45, 0, facing=0, tag="chef")     # ... and between 5 and 6
    b.anchor("stand", 0.95, 2.05, 0, facing=-90, tag="queue")  # at the ticket machine
    b.anchor("stand", 1.75, 2.05, 0, facing=-90, tag="queue")


# =====================================================================
# Fast food (6 tiles)
# =====================================================================
def _booth(b, ux, uy, L=1.3, tag="booth"):
    """Diner booth: two benches facing each other across a pedestal table.
    Benches run front-to-back, so sitters face sideways (+X / -X)."""
    for sx in (-1, 1):
        b.box("ff_yellow", ux + sx * 0.88, uy - L / 2, 0.0, ux + sx * 1.0, uy + L / 2, 1.15, bevel=0.015)
        b.box("ff_vinyl", ux + sx * 0.84, uy - L / 2 + 0.04, 0.5, ux + sx * 0.88, uy + L / 2 - 0.04, 1.08,
              bevel=0.02)
        b.box("ff_red", ux + sx * 0.42, uy - L / 2, 0.0, ux + sx * 0.88, uy + L / 2, 0.4, bevel=0.01)
        b.box("ff_vinyl", ux + sx * 0.42, uy - L / 2 + 0.02, 0.4, ux + sx * 0.86, uy + L / 2 - 0.02, 0.47,
              bevel=0.025)
        for dy in (-0.3, 0.3):
            b.anchor("seat", ux + sx * 0.69, uy + dy, 0.47, facing=-90 * sx, tag=tag)
    b.box("plastic_white", ux - 0.35, uy - 0.6, 0.72, ux + 0.35, uy + 0.6, 0.75, bevel=0.01)
    b.box("metal_brushed", ux - 0.355, uy - 0.605, 0.705, ux + 0.355, uy + 0.605, 0.72, bevel=0)
    b.cyl("metal_brushed", ux, uy, 0.02, 0.04, 0.69, n=8)
    b.cyl("metal_brushed", ux, uy, 0.0, 0.25, 0.02, n=14)


def fast_food(b):
    W = 12.0
    shell(b, W, floor="stone_pale", wall="paint_white", ceiling="paint_white", skirting="ff_red")
    # red tiled kitchen wall with a yellow band, stripes along the side walls
    b.box("ff_red", WALL, BACK - 0.012, 0.09, 7.6, BACK, 2.5, bevel=0)
    b.box("ff_yellow", WALL, BACK - 0.014, 2.5, 7.6, BACK, 2.62, bevel=0)
    for x in (WALL, W - WALL - 0.012):
        b.box("ff_yellow", x, 0.0, 1.2, x + 0.012, BACK, 1.32, bevel=0)
        b.box("ff_red", x, 0.0, 1.32, x + 0.012, BACK, 1.38, bevel=0)

    # --- kitchen line along the back wall -------------------------------------------
    b.box("metal_brushed", 0.4, BACK - 0.65, 0.0, 7.3, BACK - 0.02, 0.9, bevel=0.012)
    for i in range(2):                                          # fryers
        x = 0.65 + i * 0.5
        b.box("metal_dark", x, BACK - 0.6, 0.9, x + 0.42, BACK - 0.1, 0.96, bevel=0.008)
        b.box("metal_black", x + 0.06, BACK - 0.55, 0.96, x + 0.36, BACK - 0.3, 1.08, bevel=0.006)
        b.box("ff_yellow", x + 0.08, BACK - 0.53, 1.08, x + 0.34, BACK - 0.32, 1.12, bevel=0.006)
    b.box("metal_dark", 1.8, BACK - 0.6, 0.9, 3.0, BACK - 0.1, 0.95, bevel=0.006)   # flat grill
    for i in range(4):
        b.cyl("bk_choc", 1.98 + i * 0.28, BACK - 0.35, 0.95, 0.075, 0.02, n=10)
    # heated pass with wrapped burgers under warm lamps
    b.box("metal_brushed", 3.3, BACK - 0.6, 1.3, 5.5, BACK - 0.05, 1.34, bevel=0.006)
    for x in (3.32, 5.44):
        b.box("metal_brushed", x, BACK - 0.6, 0.9, x + 0.04, BACK - 0.05, 1.7, bevel=0.005)
    b.box("metal_brushed", 3.3, BACK - 0.6, 1.66, 5.5, BACK - 0.05, 1.7, bevel=0.006)
    b.box("EMIT_warm", 3.4, BACK - 0.5, 1.655, 5.4, BACK - 0.15, 1.66, bevel=0)
    for i in range(7):
        b.box("ff_yellow" if i % 2 else "ff_red", 3.45 + i * 0.29, BACK - 0.45, 1.34, 3.66 + i * 0.29,
              BACK - 0.25, 1.42, bevel=0.012)
    b.box("ff_red", 5.8, BACK - 0.55, 0.9, 7.0, BACK - 0.05, 1.7, bevel=0.02)       # drinks tower
    for i in range(5):
        b.cyl("metal_brushed", 6.0 + i * 0.2, BACK - 0.48, 1.2, 0.025, 0.06, n=6)

    # --- ordering counter, menu screens on a bulkhead -------------------------------------
    cx0, cx1 = 0.6, 6.6
    b.box("ff_red", cx0, 5.0, 0.0, cx1, 5.65, 1.0, bevel=0.012)
    b.box("ff_yellow", cx0, 4.992, 0.6, cx1, 5.0, 0.7, bevel=0)
    b.box("metal_dark", cx0 + 0.03, 4.993, 0.0, cx1 - 0.03, 5.0, 0.1, bevel=0)
    b.box("plastic_white", cx0 - 0.03, 4.95, 1.0, cx1 + 0.03, 5.68, 1.04, bevel=0.01)
    for x in (1.6, 3.6, 5.6):
        _till(b, x, 5.35, 1.04)
    b.box("ff_red", 0.75, 5.1, 1.04, 1.1, 5.4, 1.2, bevel=0.01)              # tray stack
    b.box("metal_brushed", 2.5, 5.2, 1.04, 2.62, 5.3, 1.16, bevel=0.01)       # napkins
    b.box("paint_white", cx0, 5.15, 2.75, cx1, 5.45, CEIL, bevel=0.01)
    b.text("EMIT_sign_amber", "BURGERS", (cx0 + cx1) / 2, 5.148, 3.2, 0.38, depth=0.02)
    for i in range(4):
        x = cx0 + 0.25 + i * 1.45
        b.box("screen_bezel", x, 5.18, 2.05, x + 1.3, 5.24, 2.74, bevel=0.006)
        b.box("EMIT_screen", x + 0.03, 5.176, 2.08, x + 1.27, 5.18, 2.71, bevel=0)
        b.box("ff_yellow", x + 0.03, 5.172, 2.6, x + 1.27, 5.176, 2.71, bevel=0)
        b.box("ff_red", x + 0.1, 5.172, 2.15, x + 0.58, 5.176, 2.52, bevel=0)
        b.box("ff_yellow", x + 0.7, 5.172, 2.4, x + 1.2, 5.176, 2.46, bevel=0)
        b.box("ff_yellow", x + 0.7, 5.172, 2.25, x + 1.05, 5.176, 2.3, bevel=0)

    # --- booths -------------------------------------------------------------------------------
    for ux in (8.4, 10.75):
        for uy in (2.45, 4.65):
            _booth(b, ux, uy)

    # --- drinks and tray station -----------------------------------------------------------
    b.box("plastic_white", 8.0, BACK - 0.6, 0.0, 9.8, BACK - 0.02, 0.9, bevel=0.01)
    b.box("ff_red", 8.5, BACK - 0.5, 0.9, 9.4, BACK - 0.05, 1.65, bevel=0.02)
    for i in range(4):
        b.cyl("metal_brushed", 8.65 + i * 0.2, BACK - 0.45, 1.2, 0.025, 0.06, n=6)
    for x in (8.2, 9.6):
        b.cyl("plastic_white", x, BACK - 0.3, 0.9, 0.06, 0.4, n=10)
    b.box("ff_yellow", 10.2, BACK - 0.55, 0.0, 11.5, BACK - 0.02, 1.0, bevel=0.015)
    b.box("metal_dark", 10.4, BACK - 0.556, 0.62, 10.95, BACK - 0.55, 0.82, bevel=0)
    b.box("plastic_white", 10.15, BACK - 0.57, 1.0, 11.55, BACK - 0.02, 1.03, bevel=0.006)

    for x in (2.0, 4.5, 7.0, 9.5):
        for y in (1.6, 3.6):
            props.ceiling_panel(b, x, y, 1.2, 0.6, z=CEIL)
    props.ceiling_panel(b, 9.6, 6.6, 1.2, 0.6, z=CEIL)

    # --- people -------------------------------------------------------------------------------
    for x in (2.3, 4.3, 6.3):                 # beside (not behind) each till customer
        b.anchor("staff", x, 6.3, 0, facing=0, tag="counter")
    for x in (1.6, 3.6, 5.6):                 # one at each till ...
        b.anchor("stand", x, 4.5, 0, facing=180, tag="queue")
    b.anchor("stand", 3.6, 3.8, 0, facing=180, tag="queue")   # ... and one waiting
    b.anchor("stand", 8.95, 6.75, 0, facing=180, tag="drinks")


# =====================================================================
# Fine dining (12 tiles)
# =====================================================================
def _chandelier(b, x, y, z=2.45, r=0.42, arms=8):
    b.rod("brass", (x, y, z + 0.2), (x, y, CEIL), 0.008, n=4, caps=False)
    b.cyl("brass", x, y, CEIL - 0.03, 0.07, 0.03, n=10)
    b.cyl("brass", x, y, z - 0.05, 0.05, 0.25, n=8, r2=0.03)
    for i in range(arms):
        a = math.radians(360 * i / arms)
        px, py = x + r * math.cos(a), y + r * math.sin(a)
        b.rod("brass", (x, y, z), (px, py, z + 0.04), 0.01, n=4)
        b.ico("EMIT_warm", px, py, z + 0.1, 0.06, subdiv=1)


def _clothed_table(b, tx, ty, half=0.475, seat="fd_velvet", tag="table"):
    """Square table under a white cloth with chairs left, right and at the
    back (sitters face sideways or toward the camera; none with their back to it)."""
    b.box("fd_linen", tx - half, ty - half, 0.67, tx + half, ty + half, 0.76, bevel=0.012)
    b.cyl("brass", tx, ty, 0.02, 0.05, 0.65, n=8)
    b.box("brass", tx - 0.3, ty - 0.03, 0.0, tx + 0.3, ty + 0.03, 0.025, bevel=0.005)
    b.box("brass", tx - 0.03, ty - 0.3, 0.0, tx + 0.03, ty + 0.3, 0.025, bevel=0.005)
    for (dx, dy) in ((-0.28, 0.0), (0.28, 0.0), (0.0, 0.28)):
        b.cyl("ceramic", tx + dx, ty + dy, 0.76, 0.13, 0.012, n=14)
    b.cyl("brass", tx, ty - 0.12, 0.76, 0.035, 0.03, n=8)
    b.cyl("EMIT_warm", tx, ty - 0.12, 0.79, 0.022, 0.08, n=8)
    for (dx, dy, rz) in ((-0.71, 0.0, 90), (0.71, 0.0, -90), (0.0, 0.71, 0)):
        with b.at(tx + dx, ty + dy, 0, rz=rz):
            props.side_chair(b, seat=seat, wood="walnut")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)
    _chandelier(b, tx, ty)


def fine_dining(b):
    W = 24.0
    shell(b, W, floor="wood_floor_dark", wall="fd_wall", ceiling="paint_charcoal", skirting="wood_dark")

    # --- kitchen behind a pass on the back left -----------------------------------------
    kx1, py = 5.6, 6.0
    b.box("ceramic", WALL, BACK - 0.01, 0.09, kx1, BACK, 2.6, bevel=0)           # kitchen tiles
    b.box("fd_wall", WALL, py - 0.06, 0.0, 1.2, py + 0.06, CEIL, bevel=0)
    b.box("fd_wall", 4.6, py - 0.06, 0.0, kx1, py + 0.06, CEIL, bevel=0)
    b.box("fd_wall", 1.2, py - 0.06, 0.0, 4.6, py + 0.06, 1.0, bevel=0)
    b.box("fd_wall", 1.2, py - 0.06, 2.2, 4.6, py + 0.06, CEIL, bevel=0)
    b.box("fd_wall", kx1 - 0.1, py, 0.0, kx1, BACK, CEIL, bevel=0)
    b.box("brass", 1.15, py - 0.08, 2.17, 4.65, py + 0.08, 2.22, bevel=0.005)
    b.box("metal_brushed", 1.2, py - 0.2, 1.0, 4.6, py + 0.2, 1.04, bevel=0.006)   # the pass
    for x in (1.9, 3.9):                                                         # heat lamps
        b.rod("metal_black", (x, py, 2.05), (x, py, 2.2), 0.005, n=4, caps=False)
        b.cyl("metal_brushed", x, py, 1.92, 0.09, 0.13, n=12, r2=0.04)
        b.cyl("EMIT_warm", x, py, 1.915, 0.075, 0.006, n=12)
    for x in (1.6, 2.4, 3.4, 4.2):
        b.cyl("ceramic", x, py, 1.04, 0.13, 0.015, n=14)
        b.sphere("food", x, py, 1.07, 0.05, u=8, v=4, scale=(1, 1, 0.5))
    b.box("metal_brushed", 0.4, BACK - 0.6, 0.0, 5.3, BACK - 0.02, 0.9, bevel=0.012)
    b.box("metal_brushed", 0.6, BACK - 0.8, 2.25, 5.0, BACK - 0.02, 2.55, bevel=0.012)
    for x in (1.2, 2.2, 3.4):
        b.cyl("metal_brushed", x, BACK - 0.3, 0.9, 0.16, 0.26, n=12, bevel=0.008)

    # --- backlit wine wall ---------------------------------------------------------------
    wx0, wx1, wz0, wz1 = 6.3, 11.7, 0.15, 3.15
    b.box("EMIT_shelf", wx0, BACK - 0.03, wz0, wx1, BACK - 0.015, wz1, bevel=0)
    b.box("walnut", wx0 - 0.1, BACK - 0.45, 0.0, wx1 + 0.1, BACK - 0.02, wz0, bevel=0.01)
    b.box("walnut", wx0 - 0.1, BACK - 0.45, wz1, wx1 + 0.1, BACK - 0.02, wz1 + 0.12, bevel=0.01)
    cols, rows = 14, 7
    cw, rh = (wx1 - wx0) / cols, (wz1 - wz0) / rows
    for i in range(cols + 1):
        x = wx0 + i * cw
        w = 0.1 if i in (0, cols) else 0.025
        b.box("walnut", x - w / 2, BACK - 0.45, wz0, x + w / 2, BACK - 0.03, wz1, bevel=0)
    for j in range(1, rows):
        z = wz0 + j * rh
        b.box("brass", wx0, BACK - 0.45, z - 0.012, wx1, BACK - 0.03, z + 0.012, bevel=0)
    for i in range(cols):
        for j in range(rows):
            cx, cz = wx0 + (i + 0.5) * cw, wz0 + (j + 0.5) * rh
            mat = ("bottle_green", "bottle_amber", "bottle_green", "wood_dark")[(i * 3 + j * 5) % 4]
            for (dx, dz) in ((-0.085, -0.095), (0.085, -0.095), (-0.085, 0.08), (0.085, 0.08)):
                _hex(b, mat, cx + dx, BACK - 0.3, cz + dz, 0.07)

    # --- panelled back wall on the right with art and picture lights ---------------------
    for i in range(10):
        x0 = 12.6 + i * 1.12
        b.box("walnut", x0 + 0.02, BACK - 0.03, 0.09, x0 + 1.1, BACK, 1.1, bevel=0.006)
    b.box("brass", 12.6, BACK - 0.05, 1.1, W - WALL, BACK, 1.13, bevel=0.004, axes="x")
    for x, (a1, a2) in ((14.6, ("fd_velvet", "bk_mint")), (18.2, ("ff_yellow", "fd_velvet")),
                        (21.8, ("bk_mint", "plaster_dark"))):
        with b.at(x, BACK, 0):
            props.wall_art(b, 1.2, 0.8, z=1.55, frame="brass", art=a1, art2=a2)
        b.box("brass", x - 0.3, BACK - 0.12, 2.45, x + 0.3, BACK - 0.06, 2.49, bevel=0.008)
        b.box("EMIT_warm", x - 0.28, BACK - 0.12, 2.445, x + 0.28, BACK - 0.07, 2.45, bevel=0)

    # --- six clothed tables for three (18 seats) -----------------------------------------
    for tx in (7.6, 13.2, 18.8):          # staggered so no sitter hides another or the staff
        _clothed_table(b, tx, 3.1)
    for tx in (10.4, 16.0, 21.6):
        _clothed_table(b, tx, 5.4)
    for x in (4.0, 9.0, 14.6, 19.4):      # extra warm pools on the floor between tables
        props.downlight(b, x, 2.0, r=0.07, z=CEIL, mat="EMIT_warm", trim="brass")

    # --- flower centrepiece on a plinth (kept clear of the chef's sightline) -------------------
    b.cyl("walnut", 5.6, 3.0, 0.0, 0.32, 0.85, n=12, bevel=0.01)
    b.cyl("brass", 5.6, 3.0, 0.85, 0.34, 0.03, n=12)
    b.cyl("ceramic", 5.6, 3.0, 0.88, 0.1, 0.32, n=10, r2=0.14)
    for i, (dx, dy, dz, mat) in enumerate(((0, 0, 0.42, "plant"), (0.16, 0.05, 0.3, "plant"),
                                           (-0.15, -0.04, 0.32, "plant"), (0.07, -0.1, 0.5, "fd_velvet"),
                                           (-0.08, 0.08, 0.55, "fd_linen"), (0.12, 0.1, 0.46, "fd_velvet"),
                                           (-0.13, -0.12, 0.44, "fd_linen"), (0.0, 0.0, 0.62, "fd_velvet"))):
        b.ico(mat, 5.6 + dx, 3.0 + dy, 0.88 + dz + 0.12, 0.13 if mat == "plant" else 0.08, subdiv=1)

    # --- host stand, plants, sconces ---------------------------------------------------------
    b.box("walnut", 1.0, 1.6, 0.0, 1.8, 2.0, 1.05, bevel=0.015)
    b.box("brass", 0.98, 1.58, 1.05, 1.82, 2.02, 1.08, bevel=0.006)
    b.cyl("EMIT_warm", 1.65, 1.8, 1.08, 0.05, 0.12, n=10, r2=0.04)
    for (x, y) in ((12.25, 7.3), (23.35, 7.3), (0.6, 0.9)):
        with b.at(x, y, 0):
            props.plant(b, h=1.6, pot_r=0.24, pot="pot_dark", style="ficus")
    for y in (2.0, 4.5):                  # sconces on both side walls
        b.box("brass", W - WALL - 0.06, y - 0.06, 1.9, W - WALL, y + 0.06, 2.2, bevel=0.01)
        b.cyl("EMIT_warm", W - WALL - 0.12, y, 2.0, 0.06, 0.2, n=10, r2=0.05)
        b.box("brass", WALL, y - 0.06, 1.9, WALL + 0.06, y + 0.06, 2.2, bevel=0.01)
        b.cyl("EMIT_warm", WALL + 0.12, y, 2.0, 0.06, 0.2, n=10, r2=0.05)
    b.box("EMIT_warm", 12.6, BACK - 0.03, 3.5, W - WALL, BACK - 0.01, 3.53, bevel=0)   # wall-wash strip

    # --- people ----------------------------------------------------------------------------------
    b.anchor("staff", 2.9, 6.6, 0, facing=0, tag="chef")          # behind the pass, between lamps
    b.anchor("staff", 8.6, 6.9, 0, facing=0, tag="sommelier")     # at the wine wall, clear of sitters
    b.anchor("staff", 11.85, 4.3, 0, facing=0, tag="waiter")      # in the aisle between tables
    b.anchor("staff", 1.4, 2.35, 0, facing=0, tag="host")         # behind the host stand


# =====================================================================
# Bar (6 tiles)
# =====================================================================
def bar(b):
    W = 12.0
    shell(b, W, floor="wood_floor_dark", wall="bar_wall", ceiling="paint_charcoal", skirting="wood_dark")
    rng = b.rng

    # --- backlit bottle wall --------------------------------------------------------------
    bx0, bx1 = 0.6, 7.6
    b.box("wood_dark", bx0, BACK - 0.55, 0.0, bx1, BACK - 0.02, 0.95, bevel=0.012)
    for i in range(7):
        x0 = bx0 + i * (bx1 - bx0) / 7
        b.box("walnut", x0 + 0.01, BACK - 0.56, 0.1, x0 + (bx1 - bx0) / 7 - 0.01, BACK - 0.55, 0.88, bevel=0.006)
    b.box("stone_dark", bx0 - 0.02, BACK - 0.57, 0.95, bx1 + 0.02, BACK - 0.02, 0.99, bevel=0.008)
    b.box("EMIT_bar_back", bx0 + 0.1, BACK - 0.02, 1.15, bx1 - 0.1, BACK - 0.008, 2.95, bevel=0)
    for x in (bx0, bx1 - 0.1):
        b.box("walnut", x, BACK - 0.32, 0.99, x + 0.1, BACK - 0.02, 3.05, bevel=0.008)
    b.box("walnut", bx0, BACK - 0.32, 2.95, bx1, BACK - 0.02, 3.05, bevel=0.008)
    mats = ("bottle_green", "bottle_amber", "bottle_clear", "bottle_amber")
    for z in (1.15, 1.6, 2.05, 2.5):
        b.box("brass", bx0 + 0.1, BACK - 0.3, z - 0.015, bx1 - 0.1, BACK - 0.02, z, bevel=0.004)
        for i in range(12):
            x = bx0 + 0.42 + i * 0.53 + rng.uniform(-0.04, 0.04)
            props.bottle(b, x, BACK - 0.16, z, mats[rng.randrange(4)], h=rng.uniform(0.26, 0.34), r=0.036)
    b.text("EMIT_bar_neon", "BAR", 4.1, BACK - 0.004, 3.33, 0.32, depth=0.02)

    # --- the bar counter ---------------------------------------------------------------------
    b.box("wood_dark", bx0, 5.2, 0.0, bx1, 5.8, 1.08, bevel=0.012)
    for i in range(14):
        x0 = bx0 + i * (bx1 - bx0) / 14
        b.box("walnut", x0 + 0.02, 5.18, 0.14, x0 + (bx1 - bx0) / 14 - 0.02, 5.2, 0.98, bevel=0.01)
    b.box("EMIT_bar_back", bx0 + 0.05, 5.17, 1.02, bx1 - 0.05, 5.18, 1.04, bevel=0)
    b.box("stone_dark", bx0 - 0.04, 5.0, 1.08, bx1 + 0.04, 5.85, 1.12, bevel=0.012, seg=2)
    b.box("brass", bx0 - 0.04, 4.995, 1.08, bx1 + 0.04, 5.005, 1.12, bevel=0)
    b.rod("brass", (bx0 + 0.1, 5.08, 0.22), (bx1 - 0.1, 5.08, 0.22), 0.022, n=8)
    for x in (bx0 + 0.3, 4.1, bx1 - 0.3):
        b.rod("brass", (x, 5.08, 0.22), (x, 5.2, 0.22), 0.012, n=6)
    for x in (1.4, 4.1, 6.8):
        with b.at(x, 5.45, 0):
            props.pendant(b, drop=1.2, ceiling=CEIL, shade="brass", style="globe", r=0.14)
    for i in range(3):                                      # glasses on the bar
        b.cyl("bottle_clear", 2.1 + i * 1.5, 5.3, 1.12, 0.035, 0.1, n=8)
    for i in range(6):
        x = 2.2 + i * 0.75
        with b.at(x, 4.58, 0, rz=180):
            props.bar_stool(b, seat="leather_black", frame="brass", h=0.76)
            b.anchor("seat", 0, 0, 0.77, tag="bar")         # bar stools face the bar

    # --- velvet lounge on the right -------------------------------------------------------------
    b.box("rug", 8.4, 1.8, 0.01, 11.8, 7.0, 0.02, bevel=0.005)
    with b.at(10.1, 2.7, 0):
        props.round_table(b, r=0.35, h=0.47, top="marble", frame="brass")
    b.cyl("EMIT_warm", 10.1, 2.7, 0.47, 0.03, 0.07, n=8)
    for sx in (-1, 1):
        with b.at(10.1 + sx * 1.0, 2.7, 0, rz=-90 * sx):
            props.armchair(b, fabric="bar_velvet", legs="walnut")
            b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(10.1, 6.6, 0):
        props.sofa(b, w=1.9, d=0.9, fabric="bar_velvet", legs="walnut", seats=2)
        for hip in sofa_hips(1.9, 0.9, 2):
            b.anchor("seat", *hip, tag="lounge")
    with b.at(10.1, 5.6, 0):
        props.coffee_table(b, 1.0, 0.5, h=0.42, top="marble", frame="brass")
    b.cyl("EMIT_warm", 10.1, 5.6, 0.42, 0.03, 0.07, n=8)
    with b.at(11.3, 5.6, 0, rz=-90):
        props.armchair(b, fabric="leather_tan", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    b.text("EMIT_bar_neon", "COCKTAILS", 10.1, BACK - 0.004, 2.2, 0.3, depth=0.02)
    with b.at(11.5, 7.45, 0):
        props.plant(b, h=1.4, pot_r=0.2, pot="pot_dark", style="blades")
    for y in (2.0, 4.0):                                     # sconces on the left wall
        b.box("brass", WALL, y - 0.05, 1.9, WALL + 0.05, y + 0.05, 2.2, bevel=0.008)
        b.cyl("EMIT_warm", WALL + 0.1, y, 2.0, 0.05, 0.18, n=10, r2=0.04)
    _downlights(b, (2.5, 5.5, 10.1), (2.6,), trim="brass")
    del rng

    # --- people -------------------------------------------------------------------------------------
    b.anchor("staff", 0.9, 6.5, 0, facing=0, tag="bartender")    # bar ends: no sitter in front
    b.anchor("staff", 6.9, 6.5, 0, facing=0, tag="bartender")
