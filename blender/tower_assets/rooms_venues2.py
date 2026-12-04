"""Venues update 2: four more restaurants and five more shops.

Rooms use the frame of rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back
from the open front, z in [0, 3.7]. All are indoor rooms with the usual shell (side
walls, ceiling, painted back wall). No text and no brands anywhere: where a sign-like
thing helps, it is a picture icon (a taco, a chilli, a cup, an ice-cream cone). The game
draws the shop's own sign just in front of the top of the open front, so the back-wall
decor that matters stays below ~2.8 m.

    dim_sum          (6 tiles) round clothed tables with lazy susans of bamboo steamers
                     and teapots, red paper lanterns, a carved lattice screen, a steamer
                     trolley, a counter of steamer baskets, steamer towers on the back
                     bench, ink-landscape scrolls on the left wall
    thai_kitchen     (5 tiles) an open wok range with orange flames, a pass counter with
                     a gold lattice front, three teak booths, a plum feature wall with a
                     gold diamond trellis, orchids, silk lanterns, a gold elephant panel
    taqueria         (4 tiles) an order counter clad in painted tiles with a salsa bar,
                     an al-pastor spit, a picture-only menu lightbox, papel picado bunting,
                     stools at a window ledge, three tables for two, a sunset mural, cacti
    dessert_parlour  (3 tiles) a glass gelato freezer of coloured tubs, cakes on stands
                     under glass domes, a striped awning, a glowing ice-cream-cone neon,
                     marble tables for two, a pastel checker floor
    sports_store     (6 tiles) a wall of trainers, face-out jerseys, two clothing rails,
                     a road bike on a wall mount, a treadmill on a plinth, bins of balls in
                     a court circle, a try-on bench, a counter
    toy_store        (5 tiles) shelves of bright toy boxes and plush bears, a giant teddy
                     on a plinth, a train-set table, balloon bunches, a counter
    jewellery        (3 tiles) dark wood and gold, a lit glass case counter, lit wall
                     vitrines and niches with velvet busts, a crystal chandelier, a settee
    beauty_store     (4 tiles) white and blush, product walls with lit shelf edges, a
                     makeup vanity with two bulb-lit mirrors and two tall stools, a tester
                     island under an arch, a cash counter
    department_store (16 tiles) fashion (wall rails, floor rails, mannequins, folded
                     knitwear), glass cosmetics counters in front of a decorative escalator
                     rising into the ceiling, homewares (shelving, display tables, lamps),
                     rows of drum pendants

Anchor tags (b.anchor, see rooms.py for the types; queue spots front of the queue first):
    dim_sum          seat table (12), staff counter (2), stand queue (2)
    thai_kitchen     seat table (12, in booths), staff counter (2), stand queue (2)
    taqueria         seat table (10: 4 ledge stools + 3 tables for two), staff counter (2),
                     stand queue (3)
    dessert_parlour  seat table (6), staff counter (1), stand queue (2)
    sports_store     browse shelf (8), staff counter (1), stand queue (2)
    toy_store        browse shelf (6), staff counter (1), stand queue (2)
    jewellery        browse case (4), staff counter (1), seat sofa (1)
    beauty_store     browse shelf (5), seat makeover (2), staff counter (1), stand queue (1)
    department_store browse shelf (15), staff counter (3), stand queue (3)
"""

import math

from . import materials
from .props import HIP_SIDE_CHAIR, bar_stool, cabinet, downlight, pendant, plant, side_chair, sofa, sofa_hips
from .rooms import BACK, CEIL, WALL, linear_light, panel_grid, shell
from .rooms_food import _table_for_two, _till      # also registers fd_linen, GLASS_nd_steam ...
from .rooms_outdoor import _torus
from .rooms_pets import _decal, _ellipse, _quad_x, _strip   # also registers pet_eye ...
from .rooms_retail import BLOOMS, case, till       # also registers EMIT_coldcase, bloom_* ...

R = materials.register
# --- shared by several rooms ------------------------------------------------------------
R("EMIT_v2_flame", "#5A1E0C", 0.4, emit="#FF7A1A", strength=4.0)   # wok flames, spit heater
R("EMIT_v2_case", "#FFF4E0", 0.3, emit="#FFE9C4", strength=2.5)    # soft display-case light
R("v2_mirror", "#CFD8DE", 0.08, 1.0)                                # mirrors
# --- dim sum ----------------------------------------------------------------------------
R("ds_red", "#A3262A", 0.55)              # lacquer red: back wall, chair seats, screen backing
R("ds_cream", "#EFE2C8", 0.85)            # side walls
R("ds_bamboo", "#D2A868", 0.75)           # steamer baskets
R("ds_dough", "#F4EBDA", 0.6)             # dumplings and buns
R("ds_jade", "#4F8F74", 0.45)             # teapots, planters, ink landscapes
R("EMIT_ds_lantern", "#C8302A", 0.6, emit="#FF4433", strength=3.0)
# --- thai kitchen -----------------------------------------------------------------------
R("th_plum", "#4A1F2E", 0.75)             # feature wall
R("th_teak", "#7A4A2A", 0.55)             # booths, panelling
R("th_silk", "#B23A48", 0.6)              # booth cushions
R("th_cream", "#F1E6D2", 0.85)            # side walls, ceiling
R("th_curry", "#D9902F", 0.5)             # curries and noodles
R("EMIT_th_lantern", "#E8B04A", 0.5, emit="#FFC04A", strength=3.0)
# --- taqueria ---------------------------------------------------------------------------
R("tq_wall", "#F4E3B5", 0.85)             # sunny plaster
R("tq_cobalt", "#1F4FA0", 0.35)           # painted tiles
R("tq_pink", "#E84C8B", 0.6)
R("tq_lime", "#7CC243", 0.6)
R("tq_orange", "#F08A24", 0.55)
R("tq_yellow", "#F5C431", 0.6)
R("tq_meat", "#A9452B", 0.6)              # al pastor, salsa roja, chillies
R("tq_tortilla", "#E2B866", 0.8)
R("EMIT_tq_menu", "#FFF6E2", 0.4, emit="#FFF1D0", strength=2.5)
# --- dessert parlour --------------------------------------------------------------------
R("dp_pink", "#F6CFD6", 0.8)
R("dp_mint", "#BFE6D6", 0.8)
R("dp_butter", "#F7E3A1", 0.7)
R("dp_choc", "#5E3A28", 0.6)
R("dp_berry", "#C93F6B", 0.5)
R("dp_pistachio", "#A7C97A", 0.6)
R("EMIT_dp_case", "#F4FAFF", 0.3, emit="#E6F4FF", strength=2.5)     # freezer interior
R("EMIT_dp_pink", "#F6A8C8", 0.4, emit="#FF6FB0", strength=4.0)     # neon scoop
R("EMIT_dp_gold", "#F6D28A", 0.4, emit="#FFC24A", strength=3.5)     # neon cone
# --- sports store -----------------------------------------------------------------------
R("sp_navy", "#1E2A44", 0.7)              # back wall
R("sp_lime", "#B6D93A", 0.5)
R("sp_orange", "#E2702A", 0.6)
R("sp_rubber", "#34373C", 0.85)           # treadmill belt, tyres, plinth
# --- toy store --------------------------------------------------------------------------
R("ty_sky", "#BFE3F5", 0.85)              # walls
R("ty_sun", "#F7D04A", 0.7)               # back wall
R("ty_purple", "#8A5BC7", 0.5)
R("ty_orange", "#F28A2E", 0.5)
R("ty_fur", "#B07A45", 0.95)              # teddy
R("ty_muzzle", "#E8CDA2", 0.95)
R("ty_felt", "#5DA35A", 0.9)              # train-set baseboard
# --- jewellery --------------------------------------------------------------------------
R("jw_velvet", "#1E3346", 0.9)            # midnight velvet: busts, case beds, niches
R("jw_rose", "#B98088", 0.85)             # dusty rose settee
R("jw_cream", "#E9DFCF", 0.85)            # upper walls
R("EMIT_jw_crystal", "#F4F8FF", 0.1, emit="#E8F2FF", strength=3.0)
# --- beauty store -----------------------------------------------------------------------
R("be_blush", "#F3CFC9", 0.75)
R("be_rose", "#D9918F", 0.45)
R("be_rosegold", "#C99482", 0.3, 1.0)
R("be_nude", "#E2B9A0", 0.5)
R("be_plum", "#7A3B55", 0.45)
# --- department store -------------------------------------------------------------------
R("dm_wall", "#EEE8DE", 0.85)
R("dm_champagne", "#D8C7A6", 0.6)         # back wall
R("dm_void", "#26272C", 0.9)              # the opening the escalator rises into
R("dm_mannequin", "#F2EEE8", 0.35)
R("dm_red", "#B8323A", 0.7)
R("dm_navy", "#28355A", 0.7)
R("dm_camel", "#C49A66", 0.75)
R("dm_sage", "#9DB394", 0.75)

TOYS = ("prod_red", "prod_blue", "prod_yellow", "prod_green", "ty_purple", "ty_orange")
BEAUTY = ("paint_white", "be_blush", "be_rose", "be_nude", "be_plum", "screen_bezel")
FASHION = ("dm_red", "dm_navy", "dm_camel", "dm_sage", "paint_white", "screen_bezel")
HOME = ("ceramic", "dm_sage", "dm_navy", "dm_camel", "ceramic")


# =====================================================================
# shared pieces
# =====================================================================
def _bx(b, mat, x0, y0, z0, x1, y1, z1, **kw):
    """box() with the corners in any order."""
    b.box(mat, min(x0, x1), min(y0, y1), min(z0, z1), max(x0, x1), max(y0, y1), max(z0, z1), **kw)


def _lantern(b, x, y, z, r=0.26, body="EMIT_ds_lantern", cap="gold", tassel="ds_red", sz=0.82):
    """Round paper lantern centred at (x, y, z) on a cord from the ceiling: caps top and
    bottom and a tassel underneath; sz squashes (<1) or stretches (>1) it."""
    hz = r * sz
    b.rod("metal_black", (x, y, z + hz + 0.04), (x, y, CEIL), 0.004, n=4, caps=False)
    b.sphere(body, x, y, z, r, u=12, v=7, scale=(1, 1, sz))
    b.cyl(cap, x, y, z + hz - 0.03, r * 0.42, 0.07, n=10)
    b.cyl(cap, x, y, z - hz - 0.04, r * 0.42, 0.07, n=10)
    b.cyl(tassel, x, y, z - hz - 0.3, 0.035, 0.26, n=5, r2=0.008)


def _booth(b, ux, uy, L=1.3, wood="th_teak", cushion="th_silk", top="th_teak", leg="metal_black", tag="table"):
    """Booth along Y: two benches facing each other across a table (sitters face
    sideways), high backs on the outside. Footprint ux +-1.0, uy +-L/2."""
    for sx in (-1, 1):
        _bx(b, wood, ux + sx * 0.88, uy - L / 2, 0.0, ux + sx * 1.0, uy + L / 2, 1.2, bevel=0.015)
        _bx(b, cushion, ux + sx * 0.84, uy - L / 2 + 0.04, 0.5, ux + sx * 0.88, uy + L / 2 - 0.04, 1.12, bevel=0.02)
        _bx(b, wood, ux + sx * 0.42, uy - L / 2, 0.0, ux + sx * 0.88, uy + L / 2, 0.4, bevel=0.01)
        _bx(b, cushion, ux + sx * 0.42, uy - L / 2 + 0.02, 0.4, ux + sx * 0.86, uy + L / 2 - 0.02, 0.47,
            bevel=0.025)
        for dy in (-0.3, 0.3):
            b.anchor("seat", ux + sx * 0.69, uy + dy, 0.47, facing=-90 * sx, tag=tag)
    b.box(top, ux - 0.35, uy - 0.6, 0.715, ux + 0.35, uy + 0.6, 0.75, bevel=0.012)
    b.cyl(leg, ux, uy, 0.02, 0.04, 0.69, n=8)
    b.cyl(leg, ux, uy, 0.0, 0.25, 0.02, n=14)


def _round_table3(b, tx, ty, r=0.5, cloth="fd_linen", seat="ds_red", wood="wood_dark", base="wood_dark",
                  tag="table"):
    """Round table under a cloth with chairs left, right and at the back (nobody sits
    with their back to the camera). Footprint x tx +-1.06, y ty-0.5..ty+1.06."""
    b.cyl(cloth, tx, ty, 0.67, r, 0.08, n=20)
    b.cyl(base, tx, ty, 0.02, 0.05, 0.65, n=8)
    b.cyl(base, tx, ty, 0.0, 0.3, 0.025, n=12)
    for (dx, dy, rz) in ((-0.81, 0.0, 90), (0.81, 0.0, -90), (0.0, 0.81, 0)):
        with b.at(tx + dx, ty + dy, 0, rz=rz):
            side_chair(b, seat=seat, wood=wood)
            b.anchor("seat", *HIP_SIDE_CHAIR, tag=tag)


def _diamond_lattice(b, mat, x0, x1, z0, z1, step, w, y):
    """Diamond trellis of thin strips on a wall plane facing -Y at depth y."""
    hz = z1 - z0
    c = x0 - hz
    while c <= x1 + 1e-6:
        for sgn in (1, -1):
            if sgn > 0:      # z = z0 + (x - c)
                xa, xb = max(x0, c), min(x1, c + hz)
                za, zb = z0 + (xa - c), z0 + (xb - c)
            else:            # z = z0 + (c + hz - x), the mirror family
                cc = c + hz
                xa, xb = max(x0, cc - hz), min(x1, cc)
                za, zb = z0 + (cc - xa), z0 + (cc - xb)
            if xb - xa > 0.03:
                _strip(b, mat, (xa, za), (xb, zb), w, y)
        c += step


def _orchid(b, x, y, z, flower, rng, h=0.55, lean=1, pot="ceramic", blooms=6):
    """Potted orchid: a pot, three broad leaves, an arching flower spike with blooms."""
    b.cyl(pot, x, y, z, 0.065, 0.12, n=10, r2=0.085, bevel=0.006)
    for k in range(3):
        with b.at(x, y, z + 0.11, rz=k * 120 + rng.uniform(-20, 20), ry=-25):
            b.box("plant", 0.0, -0.028, -0.006, 0.17, 0.028, 0.006, bevel=0)
    p = [(x, y, z + 0.11), (x + 0.015 * lean, y, z + h * 0.72), (x + 0.09 * lean, y, z + h),
         (x + 0.2 * lean, y, z + h * 0.9)]
    for p0, p1 in zip(p[:-1], p[1:]):
        b.rod("plant", p0, p1, 0.005, n=4, caps=False)
    for k in range(blooms):
        t = 0.25 + 0.75 * k / max(1, blooms - 1)
        i = min(2, int(t * 3))
        f = t * 3 - i
        q0, q1 = p[i], p[min(3, i + 1)]
        bx_, by_, bz_ = (q0[0] + (q1[0] - q0[0]) * f, q0[1], q0[2] + (q1[2] - q0[2]) * f)
        b.ico(flower, bx_, by_ - 0.015, bz_ - 0.02, 0.032, subdiv=1, scale=(1, 0.45, 1))


def _hang_x(b, x0, x1, y, ztop, rng, mats, pitch=0.075, L=(0.6, 0.9), w=0.46, t=0.035):
    """Garments hung side-on from a rail along X at height ztop: thin slabs (t thick along
    X, w deep along Y) in runs of one colour."""
    x = x0 + 0.03
    while x < x1 - 0.03:
        m = mats[rng.randrange(len(mats))]
        lg = rng.uniform(*L)
        for _ in range(rng.randint(2, 4)):
            if x > x1 - 0.03:
                break
            b.box(m, x - t / 2, y - w / 2, ztop - 0.04 - lg, x + t / 2, y + w / 2, ztop - 0.04, bevel=0)
            x += pitch
        x += 0.025


def _rail_stand(b, x0, x1, y, h=1.45, frame="metal_brushed"):
    """Free-standing clothes rail along X: two uprights on feet and a top bar."""
    for x in (x0, x1):
        b.box(frame, x - 0.02, y - 0.02, 0.0, x + 0.02, y + 0.02, h, bevel=0.004)
        b.box(frame, x - 0.03, y - 0.3, 0.0, x + 0.03, y + 0.3, 0.03, bevel=0.006)
    b.rod(frame, (x0, y, h), (x1, y, h), 0.014, n=6)


# =====================================================================
# Dim sum house (6 tiles)
# =====================================================================
def _steamer(b, x, y, z, r=0.12, tiers=2, lid=True, band="wood_dark", rng=None):
    """Bamboo steamer stack: tiers 0.06 m tall with a darker band, a domed lid with a
    knob, or (lid=False) the top basket open with dumplings in it."""
    h = 0.06
    n = 12 if r > 0.15 else 10
    b.cyl("ds_bamboo", x, y, z, r, tiers * h - 0.004, n=n)
    for i in range(tiers):
        b.cyl(band, x, y, z + i * h + h * 0.4, r + 0.004, 0.014, n=n, caps=False)
    top = z + tiers * h - 0.004
    if lid:
        b.cyl("ds_bamboo", x, y, top, r, 0.04, n=n, r2=r * 0.5)
        b.cyl(band, x, y, top + 0.04, 0.014, 0.014, n=5)
    else:
        rd = r * 0.28
        for k in range(4 if r > 0.1 else 3):
            a = 2 * math.pi * k / (4 if r > 0.1 else 3) + 0.4
            b.ico("ds_dough", x + r * 0.45 * math.cos(a), y + r * 0.45 * math.sin(a), top + rd * 0.55, rd,
                  subdiv=1, scale=(1, 1, 0.8))


def _teapot(b, x, y, z, mat="ds_jade", s=1.0):
    """Round teapot standing at z, spout toward -X."""
    b.sphere(mat, x, y, z + 0.06 * s, 0.07 * s, u=10, v=6, scale=(1, 1, 0.85))
    b.cyl(mat, x, y, z + 0.11 * s, 0.03 * s, 0.02 * s, n=8)
    b.cyl(mat, x, y, z + 0.13 * s, 0.012 * s, 0.015 * s, n=5)
    b.rod(mat, (x - 0.05 * s, y, z + 0.05 * s), (x - 0.11 * s, y, z + 0.1 * s), 0.012 * s, n=5, r2=0.007 * s)
    with b.at(x + 0.07 * s, y, z + 0.065 * s, rx=90):
        _torus(b, (mat,), 0.03 * s, 0.007 * s, nu=7, nv=3, band=7)


def _dim_sum_spread(b, tx, ty):
    """A turntable of steamers and a teapot on a round table, plates and cups round it."""
    b.cyl("wood_dark", tx, ty, 0.75, 0.27, 0.02, n=14)
    _steamer(b, tx - 0.11, ty + 0.07, 0.77, 0.095, 2)
    _steamer(b, tx + 0.12, ty + 0.08, 0.77, 0.09, 1, lid=False)
    _teapot(b, tx + 0.02, ty - 0.13, 0.77, s=0.85)
    for (dx, dy) in ((-0.37, 0.0), (0.37, 0.0), (0.0, 0.37)):
        b.cyl("ceramic", tx + dx, ty + dy, 0.75, 0.095, 0.012, n=12)
        cx, cy = tx + dx * 0.78 + (0.1 if dy else 0.0), ty + dy * 0.78 + (0.0 if dy else -0.13)
        b.cyl("ceramic", cx, cy, 0.75, 0.028, 0.04, n=8, r2=0.034)


def _carved_screen(b, x0, y, n=4, pw=1.1, h=2.3):
    """Folding screen of carved panels along X: dark posts and rails, a solid red lower
    panel, a lattice over red silk above with a gold ring medallion."""
    for i in range(n):
        px0 = x0 + i * pw
        px1 = px0 + pw - 0.03
        for (a0, a1) in ((px0, px0 + 0.06), (px1 - 0.06, px1)):
            b.box("wood_dark", a0, y - 0.06, 0.0, a1, y + 0.06, h, bevel=0)
        for (z0, z1) in ((0.08, 0.16), (0.62, 0.7), (h - 0.08, h)):
            b.box("wood_dark", px0 + 0.06, y - 0.05, z0, px1 - 0.06, y + 0.05, z1, bevel=0)
        b.box("ds_red", px0 + 0.06, y - 0.02, 0.16, px1 - 0.06, y + 0.02, 0.62, bevel=0)
        lx0, lx1, lz0, lz1 = px0 + 0.06, px1 - 0.06, 0.7, h - 0.08
        b.box("ds_red", lx0, y + 0.01, lz0, lx1, y + 0.03, lz1, bevel=0)
        for k in range(1, 4):
            x = lx0 + k * (lx1 - lx0) / 4
            b.box("wood_dark", x - 0.013, y - 0.03, lz0, x + 0.013, y + 0.01, lz1, bevel=0)
        for k in range(1, 8):
            z = lz0 + k * (lz1 - lz0) / 8
            b.box("wood_dark", lx0, y - 0.03, z - 0.013, lx1, y + 0.01, z + 0.013, bevel=0)
        mx, mz = (lx0 + lx1) / 2, (lz0 + lz1) / 2
        b.cyl("ds_red", mx, y - 0.045, mz, 0.22, 0.015, n=12, axis="y")
        with b.at(mx, y - 0.05, mz, rx=90):
            _torus(b, ("gold",), 0.21, 0.018, nu=14, nv=3, band=14)
        b.cyl("gold", mx, y - 0.055, mz, 0.07, 0.012, n=8, axis="y")
        # carved diamond on the lower panel
        _decal(b, "gold", [[(mx, 0.26), (mx + 0.14, 0.39), (mx, 0.52), (mx - 0.14, 0.39)]], y - 0.021)


def _trolley(b, x0, x1, y0, y1, top=0.82):
    """Steamer trolley: a stainless cart on casters, a push bar at the -X end, a lower
    shelf, a red skirt with a gold ring, steamer stacks on top."""
    for x in (x0 + 0.05, x1 - 0.05):
        for y in (y0 + 0.05, y1 - 0.05):
            b.rod("metal_brushed", (x, y, 0.07), (x, y, top - 0.02), 0.014, n=6)
            b.cyl("metal_black", x, y, 0.0, 0.035, 0.07, n=8)
    b.box("metal_brushed", x0, y0, top - 0.03, x1, y1, top, bevel=0.006)
    b.box("metal_brushed", x0 + 0.03, y0 + 0.03, 0.22, x1 - 0.03, y1 - 0.03, 0.24, bevel=0.004)
    for y in (y0 + 0.06, y1 - 0.06):
        b.rod("metal_brushed", (x0 + 0.05, y, top - 0.02), (x0 - 0.12, y, top + 0.2), 0.012, n=6)
    b.rod("metal_brushed", (x0 - 0.12, y0 + 0.06, top + 0.2), (x0 - 0.12, y1 - 0.06, top + 0.2), 0.016, n=8)
    b.box("ds_red", x0 + 0.06, y0 - 0.006, 0.3, x1 - 0.06, y0 + 0.004, top - 0.06, bevel=0)
    with b.at((x0 + x1) / 2, y0 - 0.008, (0.3 + top - 0.06) / 2, rx=90):
        _torus(b, ("gold",), 0.12, 0.01, nu=14, nv=3, band=14)
    n = 3
    for k in range(n):
        x = x0 + (k + 0.5) * (x1 - x0) / n
        _steamer(b, x, (y0 + y1) / 2, top, 0.12, 2 + k % 2, lid=(k != 1))


def _scroll(b, y, z0=1.3, z1=2.65, w=0.62):
    """Hanging scroll on the left wall (faces +X): a red silk border, pale paper with an
    ink landscape (two mountains, a red sun), wooden rollers top and bottom."""
    with b.at(WALL, y, 0, rz=90):       # local -Y = +X (into the room), local x = +Y
        b.box("ds_red", -w / 2, -0.012, z0, w / 2, 0.0, z1, bevel=0)
        p0, p1 = z0 + 0.12, z1 - 0.14
        b.box("fd_linen", -w / 2 + 0.06, -0.016, p0, w / 2 - 0.06, -0.012, p1, bevel=0)
        yd = -0.017
        _decal(b, "ds_jade", [[(-0.2, p0 + 0.12), (0.06, p0 + 0.12), (-0.06, p0 + 0.62)]], yd)
        _decal(b, "wood_dark", [[(-0.04, p0 + 0.08), (0.22, p0 + 0.08), (0.12, p0 + 0.42)]], yd - 0.001)
        _decal(b, "ds_red", [_ellipse(0.12, p1 - 0.22, 0.06, 0.06, n=10)], yd)
        _decal(b, "wood_dark", [[(-0.22, p0 + 0.06), (0.22, p0 + 0.06), (0.22, p0 + 0.09), (-0.22, p0 + 0.09)]],
               yd - 0.0015)
        for z in (z0 + 0.01, z1 - 0.01):
            b.cyl("wood_dark", -w / 2 - 0.04, -0.03, z, 0.022, w + 0.08, n=6, axis="x")
        b.rod("metal_black", (-0.15, -0.03, z1), (0.0, -0.005, z1 + 0.2), 0.003, n=3, caps=False)
        b.rod("metal_black", (0.15, -0.03, z1), (0.0, -0.005, z1 + 0.2), 0.003, n=3, caps=False)


def dim_sum(b):
    """Dim sum house (6 tiles): round tables with lazy susans, red lanterns, a steamer
    counter, a carved screen and a steamer trolley."""
    W = 12.0
    rng = b.rng
    shell(b, W, floor="wood_floor", wall="ds_cream", back="ds_red", ceiling="wood_dark", skirting="wood_dark")
    b.alias.update({"walnut": "wood_dark", "brass": "gold", "metal_dark": "metal_black", "oak": "ds_bamboo"})
    # dark wood dado on the side walls with a gold rail, a gold double frieze at the back
    for (x0, x1, g0, g1) in ((WALL, WALL + 0.02, WALL, WALL + 0.03),
                             (W - WALL - 0.02, W - WALL, W - WALL - 0.03, W - WALL)):
        b.box("wood_dark", x0, 0.0, 0.01, x1, BACK, 0.95, bevel=0)
        b.box("gold", g0, 0.0, 0.95, g1, BACK, 0.98, bevel=0)
    for z in (2.86, 2.98):
        b.box("gold", WALL, BACK - 0.015, z, W - WALL, BACK, z + 0.035, bevel=0)

    # back bench: steamer towers on burners with steam, a hood over them
    kx0, kx1 = 0.3, 6.2
    b.box("metal_brushed", kx0, BACK - 0.65, 0.0, kx1, BACK, 0.86, bevel=0.01)
    b.box("metal_brushed", kx0 - 0.02, BACK - 0.67, 0.86, kx1 + 0.02, BACK, 0.9, bevel=0.006)
    for k in range(1, 6):
        x = kx0 + k * (kx1 - kx0) / 6
        b.quad_y("metal_black", x - 0.005, 0.1, x + 0.005, 0.8, BACK - 0.6505)
    for i, x in enumerate((0.9, 2.1, 3.3, 4.5, 5.7)):
        y = BACK - 0.33
        b.cyl("metal_black", x, y, 0.9, 0.22, 0.07, n=12)
        _steamer(b, x, y, 0.97, 0.2, 3 + i % 2)
        for k in range(2):
            b.ico("GLASS_nd_steam", x + rng.uniform(-0.06, 0.06), y, 1.36 + 0.06 * (i % 2) + k * 0.24,
                  0.13 - 0.03 * k, subdiv=1, jitter=0.15)
    b.box("metal_brushed", kx0, BACK - 0.9, 2.15, kx1, BACK, 2.5, bevel=0.01)
    b.box("EMIT_warm", kx0 + 0.1, BACK - 0.85, 2.144, kx1 - 0.1, BACK - 0.75, 2.15, bevel=0)

    # steamer counter: dark wood with red panels and gold rings, a stone top of baskets
    cx0, cx1, cy0, cy1, ch = 0.5, 6.2, 5.0, 5.6, 0.95
    b.box("wood_dark", cx0, cy0 + 0.03, 0.0, cx1, cy1, ch - 0.04, bevel=0.01)
    b.box("stone_dark", cx0 - 0.03, cy0 - 0.02, ch - 0.04, cx1 + 0.03, cy1 + 0.02, ch, bevel=0.008)
    n = 6
    pw = (cx1 - cx0) / n
    for i in range(n):
        x0 = cx0 + i * pw + 0.07
        x1 = x0 + pw - 0.14
        b.box("ds_red", x0, cy0 + 0.012, 0.12, x1, cy0 + 0.03, ch - 0.16, bevel=0)
        mx, mz = (x0 + x1) / 2, (0.12 + ch - 0.16) / 2
        with b.at(mx, cy0 + 0.008, mz, rx=90):
            _torus(b, ("gold",), 0.16, 0.012, nu=12, nv=3, band=12)
    x = cx0 + 0.25
    while x < cx1 - 0.2:
        if abs(x - 3.3) < 0.42:
            x += 0.3
            continue
        _steamer(b, x, 5.3 + rng.uniform(-0.06, 0.06), ch, 0.13, rng.randint(1, 3), lid=rng.random() < 0.6)
        x += 0.4
    _till(b, 3.3, 5.35, ch)

    # four round tables, a lantern over each
    for (tx, ty) in ((1.7, 2.4), (4.9, 2.4), (8.2, 2.4), (10.3, 5.0)):
        _round_table3(b, tx, ty)
        _dim_sum_spread(b, tx, ty)
        _lantern(b, tx, ty + 0.1, 2.72)
    for (x, y) in ((1.4, 4.5), (5.1, 4.5)):
        _lantern(b, x, y, 2.88, r=0.2)

    # steamer trolley, the carved screen at the back right, a tall planter beside it
    _trolley(b, 6.45, 7.35, 4.32, 4.82)
    _carved_screen(b, 7.0, 7.35)
    with b.at(6.6, 7.35, 0):
        plant(b, h=1.7, pot_r=0.2, pot="ds_jade", style="blades")
    with b.at(11.35, 0.8, 0):
        plant(b, h=1.4, pot_r=0.21, pot="ds_jade", style="ficus")
    # ink-landscape scrolls on the left wall
    _scroll(b, 3.75)
    _scroll(b, 5.6)

    panel_grid(b, [1.5, 4.5, 7.5, 10.5], [1.0, 3.9], w=0.6, d=0.6, mat="EMIT_warm")

    # people
    b.anchor("staff", 1.9, 6.4, 0, facing=0, tag="counter")
    b.anchor("staff", 4.6, 6.4, 0, facing=0, tag="counter")
    b.anchor("stand", 3.3, 4.4, 0, facing=180, tag="queue")
    b.anchor("stand", 3.3, 3.75, 0, facing=180, tag="queue")


# =====================================================================
# Thai kitchen (5 tiles)
# =====================================================================
def _wok_burner(b, x, y, z, food="th_curry"):
    """Wok on a ring burner set into a range top at z: flame tongues licking up round a
    black wok of food, its handle toward the cook (-Y)."""
    b.cyl("metal_black", x, y, z, 0.28, 0.05, n=14)
    b.cyl("EMIT_v2_flame", x, y, z + 0.05, 0.2, 0.05, n=12, r2=0.14)
    for k in range(8):
        a = 2 * math.pi * (k + 0.5) / 8
        b.cyl("EMIT_v2_flame", x + 0.22 * math.cos(a), y + 0.22 * math.sin(a), z + 0.05, 0.045,
              0.16 + 0.05 * (k % 2), n=5, r2=0.0)
    wz = z + 0.1
    b.cyl("metal_black", x, y, wz, 0.08, 0.14, n=14, r2=0.25, caps=False)
    with b.at(x, y, wz, s=(1, 1, -1)):                   # mirrored copy: the inside of the bowl
        b.cyl("metal_black", 0, 0, -0.14, 0.25, 0.14, n=14, r2=0.08, caps=False)
    b.cyl(food, x, y, wz + 0.07, 0.165, 0.02, n=12)
    b.rod("metal_black", (x, y - 0.24, wz + 0.13), (x + 0.03, y - 0.5, wz + 0.2), 0.016, n=6)
    b.ico(food, x + 0.05, y - 0.03, wz + 0.25, 0.03, subdiv=1)
    b.ico("prod_red", x - 0.06, y + 0.02, wz + 0.3, 0.02, subdiv=1)


def _elephant(b, mat, cx, cz, s, y, ear="th_teak"):
    """Side-on elephant icon (facing +u) on a wall plane at depth y facing -Y."""
    polys = [_ellipse(cx, cz, 0.42 * s, 0.27 * s, n=12),
             _ellipse(cx + 0.4 * s, cz + 0.1 * s, 0.2 * s, 0.19 * s, n=10)]
    for lx in (-0.27, -0.1, 0.12, 0.27):
        polys.append([(cx + (lx - 0.07) * s, cz - 0.5 * s), (cx + (lx + 0.07) * s, cz - 0.5 * s),
                      (cx + (lx + 0.07) * s, cz - 0.1 * s), (cx + (lx - 0.07) * s, cz - 0.1 * s)])
    _decal(b, mat, polys, y)
    trunk = [(0.55, 0.12), (0.66, -0.05), (0.66, -0.25), (0.6, -0.36), (0.68, -0.4)]
    for p0, p1 in zip(trunk[:-1], trunk[1:]):
        _strip(b, mat, (cx + p0[0] * s, cz + p0[1] * s), (cx + p1[0] * s, cz + p1[1] * s), 0.08 * s, y)
    _strip(b, mat, (cx - 0.4 * s, cz + 0.05 * s), (cx - 0.52 * s, cz - 0.2 * s), 0.03 * s, y)
    _decal(b, ear, [_ellipse(cx + 0.3 * s, cz + 0.07 * s, 0.11 * s, 0.15 * s, n=8)], y - 0.001)
    _decal(b, ear, [_ellipse(cx + 0.47 * s, cz + 0.16 * s, 0.022 * s, 0.022 * s, n=6)], y - 0.001)
    # a little saddle cloth with a tassel row
    _decal(b, ear, [[(cx - 0.22 * s, cz + 0.05 * s), (cx + 0.12 * s, cz + 0.05 * s),
                     (cx + 0.08 * s, cz + 0.27 * s), (cx - 0.18 * s, cz + 0.27 * s)]], y - 0.001)


def _thai_plate(b, x, y, z, kind):
    """A dish: noodles on a plate, curry in a bowl, or a herb salad."""
    if kind == 0:
        b.cyl("ceramic", x, y, z, 0.11, 0.015, n=12)
        b.ico("th_curry", x, y, z + 0.025, 0.07, subdiv=1, scale=(1, 1, 0.45))
        b.ico("plant", x + 0.03, y - 0.02, z + 0.05, 0.02, subdiv=1)
    elif kind == 1:
        b.cyl("ceramic", x, y, z, 0.05, 0.06, n=12, r2=0.085)
        b.cyl("th_curry", x, y, z + 0.045, 0.078, 0.01, n=12)
        b.ico("prod_red", x - 0.02, y, z + 0.06, 0.015, subdiv=1)
    else:
        b.cyl("ceramic", x, y, z, 0.1, 0.015, n=12)
        b.ico("plant", x, y, z + 0.03, 0.065, subdiv=1, scale=(1, 1, 0.5), jitter=0.2)
        b.ico("prod_red", x + 0.03, y + 0.02, z + 0.06, 0.014, subdiv=1)


def thai_kitchen(b):
    """Thai kitchen (5 tiles): open wok range, a pass counter, three teak booths, a gold
    trellis feature wall, orchids and silk lanterns."""
    W = 10.0
    rng = b.rng
    shell(b, W, floor="wood_floor", wall="th_cream", back="th_plum", ceiling="th_cream", skirting="th_teak")
    b.alias.update({"walnut": "th_teak", "oak": "th_teak", "wood_dark": "th_teak", "brass": "gold",
                    "metal_dark": "metal_black"})
    for (x0, x1, g0, g1) in ((WALL, WALL + 0.02, WALL, WALL + 0.03),
                             (W - WALL - 0.02, W - WALL, W - WALL - 0.03, W - WALL)):
        b.box("th_teak", x0, 0.0, 0.01, x1, BACK, 0.95, bevel=0)
        b.box("gold", g0, 0.0, 0.95, g1, BACK, 0.98, bevel=0)

    # kitchen: tiled splashback, stainless wok range with three burners, a hood
    kx0, kx1 = 0.3, 5.4
    b.box("ceramic", WALL, BACK - 0.012, 0.9, 5.6, BACK, 2.1, bevel=0)
    for k in range(1, 6):
        b.quad_y("metal_brushed", WALL, 0.9 + k * 0.2 - 0.004, 5.6, 0.9 + k * 0.2 + 0.004, BACK - 0.0125)
    b.box("metal_brushed", kx0, BACK - 0.7, 0.0, kx1, BACK, 0.88, bevel=0.01)
    b.box("metal_brushed", kx0 - 0.02, BACK - 0.72, 0.88, kx1 + 0.02, BACK, 0.92, bevel=0.006)
    for k in range(1, 5):
        x = kx0 + k * (kx1 - kx0) / 5
        b.quad_y("metal_black", x - 0.005, 0.1, x + 0.005, 0.8, BACK - 0.7005)
    for x in (1.0, 2.25, 3.5):
        _wok_burner(b, x, BACK - 0.36, 0.92)
    for i, x in enumerate((4.35, 4.6, 4.85, 5.1)):                    # prep bowls
        b.cyl("metal_brushed", x, BACK - 0.4, 0.92, 0.07, 0.07, n=10, r2=0.1)
        b.cyl(("plant", "prod_red", "th_curry", "prod_green")[i], x, BACK - 0.4, 0.98, 0.09, 0.008, n=10)
    b.box("metal_brushed", kx0, BACK - 0.95, 2.1, kx1, BACK, 2.45, bevel=0.01)
    b.box("EMIT_warm", kx0 + 0.1, BACK - 0.9, 2.094, kx1 - 0.1, BACK - 0.8, 2.1, bevel=0)

    # pass counter with a gold trellis front, dishes waiting on it, the till
    px0, px1, py0, py1, ph = 0.5, 5.4, 4.9, 5.5, 1.0
    b.box("th_teak", px0, py0 + 0.03, 0.0, px1, py1, ph - 0.04, bevel=0.01)
    b.box("stone_dark", px0 - 0.03, py0 - 0.02, ph - 0.04, px1 + 0.03, py1 + 0.02, ph, bevel=0.008)
    b.box("gold", px0, py0 + 0.02, 0.06, px1, py0 + 0.03, 0.1, bevel=0)
    _diamond_lattice(b, "gold", px0 + 0.1, px1 - 0.1, 0.18, 0.86, 0.34, 0.022, py0 + 0.028)
    for i, x in enumerate((0.9, 1.5, 2.1, 2.7, 3.3, 3.9)):
        _thai_plate(b, x, 5.2 + 0.08 * (i % 2), ph, i % 3)
    _till(b, 4.75, 5.25, ph)

    # three teak booths with dishes and a little orchid each
    for (ux, uy) in ((1.65, 2.4), (7.9, 2.4), (7.9, 5.25)):
        _booth(b, ux, uy)
        for k, (dx, dy) in enumerate(((-0.17, -0.3), (0.17, -0.3), (-0.17, 0.3), (0.17, 0.3))):
            _thai_plate(b, ux + dx, uy + dy, 0.75, (k + int(ux)) % 3)
        _orchid(b, ux, uy, 0.75, ("bloom_white", "bloom_purple")[int(uy) % 2], rng, h=0.32, blooms=4)
        _lantern(b, ux, uy, 2.6, r=0.2, body="EMIT_th_lantern", cap="th_teak", tassel="th_silk", sz=1.25)
    for x in (1.3, 3.0):
        _lantern(b, x, 4.25, 2.78, r=0.17, body="EMIT_th_lantern", cap="th_teak", tassel="th_silk", sz=1.25)

    # plum feature wall with a gold diamond trellis; an orchid console under it
    fx0, fx1, fz0, fz1 = 5.8, W - WALL - 0.1, 0.95, 2.8
    _diamond_lattice(b, "gold", fx0, fx1, fz0, fz1, 0.4, 0.024, BACK - 0.003)
    for (a0, b0, a1, b1) in ((fx0 - 0.05, fz0 - 0.05, fx1 + 0.05, fz0), (fx0 - 0.05, fz1, fx1 + 0.05, fz1 + 0.05),
                             (fx0 - 0.05, fz0, fx0, fz1), (fx1, fz0, fx1 + 0.05, fz1)):
        b.box("gold", a0, BACK - 0.02, b0, a1, BACK, b1, bevel=0)
    with b.at(7.95, BACK - 0.24, 0):
        cabinet(b, 3.3, 0.44, 0.8, body="th_teak", top="th_teak", doors=4, handle="gold")
    for i, x in enumerate((6.6, 7.3, 8.0, 8.7, 9.35)):
        _orchid(b, x, BACK - 0.24, 0.8, ("bloom_white", "bloom_purple", "bloom_pink")[i % 3], rng,
                h=0.58, lean=(1 if i % 2 else -1))
    # gold elephant on a teak panel on the left wall
    with b.at(WALL, 3.55, 0, rz=90):
        b.box("th_teak", 0.0, -0.02, 1.15, 1.3, 0.0, 2.3, bevel=0.006)
        b.box("gold", -0.03, -0.024, 1.12, 1.33, -0.0, 1.15, bevel=0)
        b.box("gold", -0.03, -0.024, 2.3, 1.33, -0.0, 2.33, bevel=0)
        _elephant(b, "gold", 0.6, 1.75, 0.95, -0.021)
    with b.at(0.55, 0.75, 0):
        plant(b, h=1.35, pot_r=0.2, pot="th_teak", style="blades")

    for x in (1.5, 4.0, 6.5, 9.0):
        for y in (1.1, 3.9):
            downlight(b, x, y, z=CEIL)

    b.anchor("staff", 1.75, 6.35, 0, facing=0, tag="counter")
    b.anchor("staff", 3.6, 6.35, 0, facing=0, tag="counter")
    b.anchor("stand", 4.6, 4.3, 0, facing=180, tag="queue")
    b.anchor("stand", 4.6, 3.6, 0, facing=180, tag="queue")


# =====================================================================
# Taqueria (4 tiles)
# =====================================================================
def _talavera(b, x0, x1, z0, z1, y, s=0.2):
    """Painted-tile panel facing -Y with its face at depth y: white tiles, alternately a
    cobalt diamond with a yellow heart and a cobalt cross with an orange dot."""
    b.box("paint_white", x0, y, z0, x1, y + 0.012, z1, bevel=0)
    nx = max(1, int(round((x1 - x0) / s)))
    nz = max(1, int(round((z1 - z0) / s)))
    sx, sz = (x1 - x0) / nx, (z1 - z0) / nz
    yd = y - 0.001
    r = 0.42 * min(sx, sz)
    for i in range(nx):
        for j in range(nz):
            cx, cz = x0 + (i + 0.5) * sx, z0 + (j + 0.5) * sz
            if (i + j) % 2 == 0:
                b.poly("tq_cobalt", [(cx, yd, cz - r), (cx + r, yd, cz), (cx, yd, cz + r), (cx - r, yd, cz)])
                q = r * 0.42
                b.poly("tq_yellow", [(cx, yd - 0.001, cz - q), (cx + q, yd - 0.001, cz), (cx, yd - 0.001, cz + q),
                                     (cx - q, yd - 0.001, cz)])
            else:
                _strip(b, "tq_cobalt", (cx - r * 0.75, cz - r * 0.75), (cx + r * 0.75, cz + r * 0.75), r * 0.32, yd)
                _strip(b, "tq_cobalt", (cx - r * 0.75, cz + r * 0.75), (cx + r * 0.75, cz - r * 0.75), r * 0.32, yd)
                _decal(b, "tq_orange", [_ellipse(cx, cz, r * 0.22, r * 0.22, n=6)], yd - 0.001)


def _papel_picado(b, x0, x1, y, z, sag, mats, fw=0.24, fh=0.3, gap=0.07):
    """String of paper flags across the room along X at height z (sagging by `sag`):
    each flag faces -Y with a zigzag hem."""
    L = x1 - x0

    def zs(x):
        t = (x - x0) / L
        return z - sag * 4 * t * (1 - t)
    pts = [(x0 + L * k / 12, y, zs(x0 + L * k / 12)) for k in range(13)]
    for p, q in zip(pts[:-1], pts[1:]):
        b.rod("paint_white", p, q, 0.004, n=3, caps=False)
    n = int(L / (fw + gap))
    hw = fw / 2
    yf = y - 0.006
    for k in range(n):
        cx = x0 + (k + 0.5) * L / n
        top = zs(cx) - 0.005
        m = mats[k % len(mats)]
        hz = top - fh + 0.045
        b.poly(m, [(cx - hw, yf, hz), (cx + hw, yf, hz), (cx + hw, yf, top), (cx - hw, yf, top)])
        for (a, c) in ((cx - hw, cx), (cx, cx + hw)):
            b.poly(m, [(a, yf, hz), ((a + c) / 2, yf, top - fh), (c, yf, hz)])
        b.poly("paint_white", [(cx, yf - 0.001, hz + 0.05), (cx + 0.05, yf - 0.001, hz + 0.11),
                               (cx, yf - 0.001, hz + 0.17), (cx - 0.05, yf - 0.001, hz + 0.11)])


def _menu_icons(b, x0, x1, z, y):
    """Picture-only menu: a taco, a burrito, a cup with a straw and a chilli, drawn as
    flat shapes facing -Y at depth y, spread from x0 to x1 around height z."""
    n = 4
    step = (x1 - x0) / n
    s = 0.17
    # taco: a half-moon shell with lettuce and meat along its top
    cx = x0 + 0.5 * step
    shell_pts = [(cx + s * math.cos(math.radians(a)), z - 0.03 + s * 0.85 * math.sin(math.radians(a)))
                 for a in range(180, 361, 20)]
    _decal(b, "tq_yellow", [shell_pts], y)
    for k in range(5):
        _decal(b, ("tq_lime", "tq_meat")[k % 2], [_ellipse(cx - 0.12 + k * 0.06, z - 0.01, 0.04, 0.03, n=6)],
               y - 0.001)
    # burrito: a tilted capsule half in foil
    cx = x0 + 1.5 * step
    _decal(b, "tq_tortilla", [_ellipse(cx, z, 0.19, 0.075, n=12, tilt=20)], y)
    _decal(b, "metal_brushed", [_ellipse(cx + 0.09, z + 0.033, 0.1, 0.078, n=8, tilt=20)], y - 0.001)
    _decal(b, "tq_meat", [_ellipse(cx - 0.17, z - 0.06, 0.035, 0.04, n=6, tilt=20)], y - 0.001)
    # cup with a lid and a straw
    cx = x0 + 2.5 * step
    _decal(b, "tq_pink", [[(cx - 0.07, z - 0.17), (cx + 0.07, z - 0.17), (cx + 0.1, z + 0.1), (cx - 0.1, z + 0.1)]], y)
    _decal(b, "tq_cobalt", [[(cx - 0.115, z + 0.1), (cx + 0.115, z + 0.1), (cx + 0.1, z + 0.14),
                             (cx - 0.1, z + 0.14)]], y - 0.001)
    _strip(b, "tq_lime", (cx + 0.02, z + 0.12), (cx + 0.08, z + 0.24), 0.022, y - 0.002)
    _decal(b, "paint_white", [[(cx - 0.06, z - 0.06), (cx + 0.065, z - 0.06), (cx + 0.07, z - 0.02),
                               (cx - 0.065, z - 0.02)]], y - 0.001)
    # chilli: a curved pod and a green stem
    cx = x0 + 3.5 * step
    _decal(b, "tq_meat", [_ellipse(cx, z - 0.02, 0.17, 0.055, n=12, tilt=-30)], y)
    _decal(b, "tq_meat", [_ellipse(cx - 0.12, z - 0.12, 0.06, 0.04, n=8, tilt=-60)], y)
    _strip(b, "tq_lime", (cx + 0.13, z + 0.07), (cx + 0.2, z + 0.15), 0.035, y - 0.001)


def _trompo(b, x, y, z):
    """Al pastor spit: a stacked cone of meat on a vertical skewer topped with a
    pineapple, a glowing heater behind it."""
    b.box("metal_brushed", x - 0.2, y - 0.18, z, x + 0.2, y + 0.16, z + 0.04, bevel=0.006)
    b.cyl("metal_brushed", x, y, z + 0.04, 0.012, 0.8, n=6)
    b.cyl("tq_meat", x, y, z + 0.1, 0.1, 0.42, n=12, r2=0.17)
    b.cyl("tq_meat", x, y, z + 0.52, 0.17, 0.05, n=12, r2=0.12)
    b.ico("tq_yellow", x, y, z + 0.66, 0.085, subdiv=1, scale=(1, 1, 1.25))
    for k in range(5):
        a = 2 * math.pi * k / 5
        b.rod("plant", (x, y, z + 0.74), (x + 0.07 * math.cos(a), y + 0.07 * math.sin(a), z + 0.88), 0.014, n=4,
              r2=0.002)
    b.box("metal_black", x - 0.24, y + 0.18, z, x + 0.24, y + 0.25, z + 0.78, bevel=0.01)
    b.box("EMIT_v2_flame", x - 0.2, y + 0.174, z + 0.1, x + 0.2, y + 0.18, z + 0.72, bevel=0)


def _cactus(b, x, y, h=1.1, pot="tile_terracotta", mat="plant"):
    """Potted column cactus with two arms."""
    b.cyl(pot, x, y, 0.0, 0.15, 0.26, n=10, r2=0.19, bevel=0.01)
    b.cyl("metal_black", x, y, 0.24, 0.17, 0.01, n=10)
    b.cyl(mat, x, y, 0.24, 0.085, h - 0.33, n=10)
    b.sphere(mat, x, y, h - 0.09, 0.085, u=10, v=5)
    for (sx, zz, hh) in ((1, 0.5, 0.32), (-1, 0.65, 0.22)):
        z0 = h * zz
        b.rod(mat, (x, y, z0), (x + sx * 0.2, y, z0), 0.055, n=8)
        b.cyl(mat, x + sx * 0.2, y, z0 - 0.02, 0.055, hh, n=8)
        b.sphere(mat, x + sx * 0.2, y, z0 + hh - 0.02, 0.055, u=8, v=4)


def taqueria(b):
    """Taqueria (4 tiles): tiled order counter with a salsa bar, a spit, a picture menu,
    papel picado, stools at a window ledge and tables for two."""
    W = 8.0
    rng = b.rng
    shell(b, W, floor="tile_terracotta", wall="tq_wall", back="tq_wall", ceiling="paint_white", skirting="tq_cobalt")
    b.alias.update({"walnut": "oak", "wood_dark": "oak", "brass": "metal_brushed", "metal_dark": "metal_black",
                    "fabric_blue": "tq_cobalt", "marble": "paint_white", "plant_dark": "plant"})
    # painted tiles behind the kitchen
    _talavera(b, WALL, 5.3, 0.9, 1.9, BACK - 0.012)
    b.box("tq_cobalt", WALL, BACK - 0.02, 1.9, 5.3, BACK, 1.94, bevel=0)

    # back bench: plancha, the spit, tortilla stacks
    b.box("metal_brushed", 0.3, BACK - 0.65, 0.0, 5.2, BACK, 0.86, bevel=0.01)
    b.box("metal_brushed", 0.28, BACK - 0.67, 0.86, 5.22, BACK, 0.9, bevel=0.006)
    for k in range(1, 5):
        x = 0.3 + k * 4.9 / 5
        b.quad_y("metal_black", x - 0.005, 0.1, x + 0.005, 0.8, BACK - 0.6505)
    b.box("metal_black", 0.5, BACK - 0.6, 0.9, 2.1, BACK - 0.1, 0.94, bevel=0.006)
    for (x, y) in ((0.8, 7.45), (1.15, 7.55), (1.5, 7.42), (1.85, 7.52)):
        b.cyl("tq_tortilla", x, y, 0.94, 0.1, 0.012, n=12)
    _trompo(b, 2.9, BACK - 0.38, 0.9)
    for (x, k) in ((3.8, 6), (4.1, 4), (4.4, 7)):
        b.cyl("tq_tortilla", x, BACK - 0.35, 0.9, 0.1, 0.012 * k, n=12)
    b.box("tq_orange", 4.6, BACK - 0.5, 0.9, 5.05, BACK - 0.2, 1.0, bevel=0.01)       # a basket of chips
    b.ico("tq_yellow", 4.82, BACK - 0.35, 1.0, 0.13, subdiv=1, scale=(1.4, 0.9, 0.35))
    # picture-only menu lightbox
    b.box("screen_bezel", 0.55, BACK - 0.06, 2.05, 4.75, BACK, 2.78, bevel=0.01)
    b.box("EMIT_tq_menu", 0.6, BACK - 0.065, 2.1, 4.7, BACK - 0.06, 2.73, bevel=0)
    _menu_icons(b, 0.6, 4.7, 2.42, BACK - 0.066)

    # order counter clad in painted tiles; salsa bar under a sneeze guard; the till
    cx0, cx1, cy0, cy1, ch = 0.5, 5.0, 5.0, 5.6, 1.0
    b.box("oak", cx0, cy0 + 0.03, 0.0, cx1, cy1, ch - 0.05, bevel=0.01)
    _talavera(b, cx0 + 0.02, cx1 - 0.02, 0.1, 0.9, cy0 + 0.018)
    b.box("oak", cx0 - 0.03, cy0 - 0.03, ch - 0.05, cx1 + 0.03, cy1 + 0.02, ch, bevel=0.008)
    b.box("metal_brushed", 0.7, 5.08, ch - 0.01, 2.75, 5.45, ch + 0.005, bevel=0)
    for i, m in enumerate(("tq_meat", "tq_lime", "tq_orange", "paint_white", "tq_yellow", "tq_meat")):
        x = 0.85 + i * 0.32
        b.box("metal_brushed", x - 0.14, 5.12, ch, x + 0.14, 5.41, ch + 0.06, bevel=0.004)
        b.box(m, x - 0.125, 5.135, ch + 0.06, x + 0.125, 5.395, ch + 0.065, bevel=0)
        if i in (1, 5):
            for k in range(3):
                b.ico("prod_red" if i == 5 else "paint_white", x - 0.06 + k * 0.06, 5.25 + 0.03 * (k % 2), ch + 0.07,
                      0.018, subdiv=1)
    for x in (0.72, 2.73):
        b.rod("metal_brushed", (x, 5.43, ch), (x, 5.43, ch + 0.42), 0.01, n=5)
    b.box("GLASS_case", 0.7, 5.05, ch + 0.38, 2.75, 5.45, ch + 0.39, bevel=0)
    b.box("GLASS_case", 0.7, 5.04, ch + 0.2, 2.75, 5.05, ch + 0.38, bevel=0)
    _till(b, 3.6, 5.35, ch)
    for i, (x, m) in enumerate(((4.25, "tq_pink"), (4.53, "paint_white"), (4.81, "tq_lime"))):   # drinks jars
        b.cyl("GLASS_case", x, 5.3, ch, 0.11, 0.32, n=12)
        b.cyl(m, x, 5.3, ch + 0.01, 0.1, 0.24, n=12)
        b.cyl("metal_brushed", x, 5.3, ch + 0.32, 0.112, 0.03, n=12)

    # stools at the window ledge
    lx0, lx1 = 4.4, W - WALL
    b.box("oak", lx0, 0.7, 1.0, lx1, 1.05, 1.04, bevel=0.008)
    for x in (5.275, 6.775):
        b.box("metal_black", x - 0.02, 0.72, 0.0, x + 0.02, 0.78, 1.0, bevel=0.004)
    b.box("metal_black", lx0, 0.72, 0.0, lx0 + 0.04, 0.78, 1.0, bevel=0.004)
    for i, x in enumerate((4.9, 5.65, 6.4, 7.15)):
        with b.at(x, 1.55, 0):
            bar_stool(b, seat=("tq_pink", "tq_lime", "tq_orange", "tq_cobalt")[i], frame="metal_black", h=0.76)
            b.anchor("seat", 0.0, 0.0, 0.77, facing=0, tag="table")
        b.cyl("ceramic", x, 0.88, 1.04, 0.09, 0.012, n=10)
        b.box("tq_tortilla", x - 0.07, 0.84, 1.052, x + 0.07, 0.92, 1.08, bevel=0.015)
    # three tables for two
    for (tx, ty) in ((1.6, 2.6), (6.4, 3.3), (6.4, 5.4)):
        _table_for_two(b, tx, ty, r=0.33, top="tq_cobalt", frame="metal_black", seat="tq_pink",
                       wood="oak", tag="table")
        b.cyl("ceramic", tx - 0.12, ty, 0.74, 0.09, 0.012, n=10)
        b.box("tq_tortilla", tx - 0.19, ty - 0.04, 0.752, tx - 0.05, ty + 0.04, 0.78, bevel=0.015)
        b.cyl("tq_meat", tx + 0.13, ty + 0.05, 0.74, 0.03, 0.12, n=8)
        b.cyl("tq_lime", tx + 0.13, ty - 0.06, 0.74, 0.03, 0.12, n=8)
        with b.at(tx, ty, 0):
            pendant(b, drop=1.0, ceiling=CEIL, shade=("tq_orange", "tq_cobalt", "tq_lime")[int(ty) % 3],
                    bulb="EMIT_warm", style="cone", r=0.2)

    # sunset mural with cacti on the back wall at the right, a potted cactus
    mx0, mx1, mz0, mz1 = 5.55, W - WALL - 0.15, 0.95, 2.65
    b.box("tq_orange", mx0, BACK - 0.006, mz0, mx1, BACK, mz1, bevel=0)
    mcx = (mx0 + mx1) / 2
    yd = BACK - 0.007
    _decal(b, "tq_yellow", [[(mcx + 0.6 * math.cos(math.radians(a)), mz0 + 0.55 + 0.6 * math.sin(math.radians(a)))
                             for a in range(0, 181, 15)]], yd)
    for k in range(7):
        a = math.radians(15 + k * 25)
        _strip(b, "tq_yellow", (mcx + 0.72 * math.cos(a), mz0 + 0.55 + 0.72 * math.sin(a)),
               (mcx + 0.95 * math.cos(a), mz0 + 0.55 + 0.95 * math.sin(a)), 0.06, yd)
    _decal(b, "tq_pink", [[(mx0, mz0), (mx1, mz0), (mx1, mz0 + 0.45), (mcx + 0.4, mz0 + 0.68),
                           (mcx - 0.5, mz0 + 0.5), (mx0, mz0 + 0.62)]], yd - 0.001)
    for (cx, hh) in ((mx0 + 0.4, 0.9), (mx1 - 0.45, 0.7)):
        _decal(b, "tq_lime", [[(cx - 0.07, mz0), (cx + 0.07, mz0), (cx + 0.07, mz0 + hh), (cx - 0.07, mz0 + hh)],
                              [(cx - 0.25, mz0 + hh * 0.45), (cx - 0.15, mz0 + hh * 0.45), (cx - 0.15, mz0 + hh * 0.8),
                               (cx - 0.25, mz0 + hh * 0.8)],
                              [(cx - 0.25, mz0 + hh * 0.45), (cx, mz0 + hh * 0.45), (cx, mz0 + hh * 0.53),
                               (cx - 0.25, mz0 + hh * 0.53)],
                              [(cx + 0.15, mz0 + hh * 0.55), (cx + 0.25, mz0 + hh * 0.55), (cx + 0.25, mz0 + hh * 0.9),
                               (cx + 0.15, mz0 + hh * 0.9)],
                              [(cx, mz0 + hh * 0.55), (cx + 0.25, mz0 + hh * 0.55), (cx + 0.25, mz0 + hh * 0.63),
                               (cx, mz0 + hh * 0.63)]], yd - 0.002)
    for (a0, b0, a1, b1) in ((mx0 - 0.04, mz0 - 0.04, mx1 + 0.04, mz0), (mx0 - 0.04, mz1, mx1 + 0.04, mz1 + 0.04),
                             (mx0 - 0.04, mz0, mx0, mz1), (mx1, mz0, mx1 + 0.04, mz1)):
        b.box("tq_cobalt", a0, BACK - 0.015, b0, a1, BACK, b1, bevel=0)
    _cactus(b, 7.45, 7.4, h=1.25)
    _cactus(b, 0.55, 0.75, h=1.0)

    # papel picado across the room
    for i, y in enumerate((1.6, 3.0, 4.4)):
        mats = ("tq_pink", "tq_lime", "tq_orange", "tq_yellow", "tq_cobalt")
        _papel_picado(b, WALL + 0.02, W - WALL - 0.02, y, 3.3, 0.25, mats[i:] + mats[:i])
    linear_light(b, 0.8, 4.6, 6.3)

    b.anchor("staff", 1.7, 6.4, 0, facing=0, tag="counter")
    b.anchor("staff", 3.6, 6.4, 0, facing=0, tag="counter")
    for y in (4.4, 3.7, 3.0):
        b.anchor("stand", 3.6, y, 0, facing=180, tag="queue")


# =====================================================================
# Dessert parlour (3 tiles)
# =====================================================================
def _cake_dome(b, x, y, z, cake, icing, tiers=1, r=0.14):
    """Cake on a footed stand under a glass dome with a knob."""
    b.cyl("ceramic", x, y, z, 0.06, 0.02, n=10)
    b.cyl("ceramic", x, y, z + 0.02, 0.02, 0.1, n=6)
    b.cyl("ceramic", x, y, z + 0.12, r + 0.04, 0.015, n=16)
    zz, rr = z + 0.135, r
    for t in range(tiers):
        h = 0.12 if tiers == 1 else 0.09
        b.cyl(cake, x, y, zz, rr, h, n=16)
        b.cyl(icing, x, y, zz + h - 0.02, rr + 0.006, 0.03, n=16, bevel=0.01)
        zz += h + 0.01
        rr *= 0.68
    for k in range(6):
        a = 2 * math.pi * k / 6
        b.ico("dp_berry", x + rr * 0.9 * math.cos(a) / 0.68, y + rr * 0.9 * math.sin(a) / 0.68, zz - 0.002, 0.016,
              subdiv=1)
    dh = zz - z - 0.135 + 0.06
    b.cyl("GLASS_case", x, y, z + 0.135, r + 0.035, dh, n=16, r2=r + 0.02, caps=False)
    b.cyl("GLASS_case", x, y, z + 0.135 + dh, r + 0.02, 0.07, n=16, r2=0.035)
    b.sphere("ceramic", x, y, z + 0.135 + dh + 0.08, 0.02, u=8, v=5)


def _neon_cone(b, cx, cz, y, s=1.0):
    """Ice-cream cone in neon tubes on a wall at depth y: a gold cone with a waffle
    cross-hatch, a pink scoop with a drip, a cherry on top."""
    g, p = "EMIT_dp_gold", "EMIT_dp_pink"
    r = 0.012
    top, tip = cz + 0.2 * s, cz - 0.55 * s
    hw = 0.26 * s
    A, B, C = (cx - hw, y, top), (cx + hw, y, top), (cx, y, tip)
    for p0, p1 in ((A, B), (B, C), (C, A)):
        b.rod(g, p0, p1, r, n=6)
    def lerp(p0, p1, f):
        return tuple(a + (c - a) * f for a, c in zip(p0, p1))
    for t in (1 / 3, 2 / 3):             # waffle cross-hatch, parallel to the two sides
        S = lerp(A, B, t)
        b.rod(g, S, lerp(C, B, t), r * 0.8, n=5)
        b.rod(g, S, lerp(A, C, t), r * 0.8, n=5)
    sc = (cx, top + 0.2 * s)
    rs = 0.3 * s
    n = 14
    arc = [(sc[0] + rs * math.cos(math.radians(a)), y, sc[1] + rs * 0.85 * math.sin(math.radians(a)))
           for a in [-15 + 210 * i / n for i in range(n + 1)]]
    for p0, p1 in zip(arc[:-1], arc[1:]):
        b.rod(p, p0, p1, r, n=6)
    b.rod(p, arc[0], (cx + hw * 0.6, y, top - 0.02), r, n=6)
    b.rod(p, arc[-1], (cx - hw * 0.7, y, top - 0.02), r, n=6)
    b.rod(p, (cx + hw * 0.6, y, top - 0.02), (cx - hw * 0.7, y, top - 0.02), r, n=6)
    b.rod(p, (cx - 0.08 * s, y, top - 0.02), (cx - 0.08 * s, y, top - 0.14 * s), r, n=6)
    b.sphere(p, cx - 0.08 * s, y, top - 0.15 * s, 0.022, u=8, v=4)
    ch = (cx + 0.04 * s, top + 0.2 * s + rs * 0.85 + 0.07 * s)
    cr = 0.06 * s
    pts = [(ch[0] + cr * math.cos(2 * math.pi * i / 8), y, ch[1] + cr * math.sin(2 * math.pi * i / 8)) for i in range(9)]
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod(p, p0, p1, r, n=5)
    b.rod(g, (ch[0] + cr * 0.4, y, ch[1] + cr), (ch[0] + 0.1 * s, y, ch[1] + 0.13 * s), r * 0.8, n=5)
    for (px, pz) in ((cx - hw * 0.8, top + 0.05), (cx + hw * 0.8, top + 0.05), (cx, tip + 0.1)):
        b.cyl("metal_brushed", px, y, pz, 0.01, BACK - y, n=4, axis="y")


def dessert_parlour(b):
    """Dessert parlour (3 tiles): a gelato freezer, cakes under glass domes, a striped
    awning, a neon ice-cream cone and marble tables for two."""
    W = 6.0
    rng = b.rng
    shell(b, W, floor="marble", wall="dp_mint", back="dp_pink", ceiling="paint_white", skirting="paint_white")
    b.alias.update({"walnut": "brass", "oak": "brass", "wood_dark": "brass", "metal_dark": "metal_black",
                    "fabric_blue": "dp_mint"})
    # pastel checker floor
    for i in range(12):
        for j in range(16):
            if (i + j) % 2:
                x0, y0 = WALL + i * (W - 2 * WALL) / 12, j * BACK / 16
                b.quad_z("dp_pink", x0, y0, x0 + (W - 2 * WALL) / 12, y0 + BACK / 16, 0.0105)
    # white wainscot with a gold rail on the side walls
    for (x0, x1) in ((WALL, WALL + 0.015), (W - WALL - 0.015, W - WALL)):
        b.box("paint_white", x0, 0.0, 0.01, x1, BACK, 1.0, bevel=0)
        b.box("brass", x0 - 0.005 if x0 > 1 else x0, 0.0, 1.0, x1 + (0.005 if x0 < 1 else 0), BACK, 1.025, bevel=0)

    # gelato freezer: white base with mint flutes, curved glass, lit tubs of colour
    gx0, gx1, gy0, gy1 = 0.4, 3.2, 4.95, 5.7
    b.box("paint_white", gx0, gy0 + 0.03, 0.0, gx1, gy1, 0.88, bevel=0.012)
    b.box("brass", gx0 + 0.02, gy0 + 0.02, 0.0, gx1 - 0.02, gy0 + 0.03, 0.08, bevel=0)
    for k in range(14):
        x = gx0 + 0.1 + k * (gx1 - gx0 - 0.2) / 13
        b.box("dp_mint", x - 0.045, gy0 + 0.02, 0.12, x + 0.045, gy0 + 0.03, 0.8, bevel=0.01, axes="z")
    b.box("paint_white", gx0 - 0.02, gy0, 0.88, gx1 + 0.02, gy1 + 0.01, 0.92, bevel=0.008)
    b.box("EMIT_dp_case", gx0 + 0.05, gy0 + 0.08, 0.92, gx1 - 0.05, gy1 - 0.08, 0.93, bevel=0)
    flavours = ("dp_berry", "dp_pistachio", "dp_choc", "dp_butter", "dp_pink", "dp_mint", "paint_white")
    for row, (ya, yb) in enumerate(((5.07, 5.3), (5.35, 5.58))):
        for k in range(6):
            x0 = gx0 + 0.1 + k * 0.44
            m = flavours[(k * 2 + row * 3) % len(flavours)]
            b.box("metal_brushed", x0, ya, 0.93, x0 + 0.4, yb, 1.02, bevel=0)
            b.ico(m, x0 + 0.2, (ya + yb) / 2, 1.04, 0.15, subdiv=1, scale=(1.25, 0.72, 0.62), jitter=0.12)
            b.box("metal_brushed", x0 + 0.3, (ya + yb) / 2 - 0.01, 1.03, x0 + 0.32, (ya + yb) / 2 + 0.01, 1.16,
                  bevel=0)
    for x in (gx0, gx1 - 0.03):                                          # end panels
        b.box("paint_white", x, gy0 + 0.02, 0.92, x + 0.03, gy1, 1.3, bevel=0.006)
    b.prism("GLASS_case", [(gy0 + 0.02, 0.92), (gy0 + 0.05, 0.92), (gy0 + 0.4, 1.3), (gy0 + 0.37, 1.3)],
            gx0 + 0.03, gx1 - 0.03, axis="x", bevel=0)
    b.box("GLASS_case", gx0 + 0.03, gy0 + 0.37, 1.29, gx1 - 0.03, gy1 - 0.08, 1.3, bevel=0)
    b.box("paint_white", gx0, gy1 - 0.1, 1.28, gx1, gy1, 1.32, bevel=0.006)
    # a till counter beside it
    b.box("dp_pink", 3.2, 5.0, 0.0, 3.85, 5.65, 1.0, bevel=0.012)
    b.box("paint_white", 3.18, 4.98, 1.0, 3.87, 5.67, 1.04, bevel=0.008)
    _till(b, 3.55, 5.35, 1.04)
    b.cyl("brass", 3.33, 5.14, 1.04, 0.05, 0.08, n=10)                     # a holder of cones
    for k in range(3):
        b.cyl("dp_butter", 3.33 + 0.012 * (k - 1), 5.14, 1.06 + 0.035 * k, 0.003, 0.17, n=8, r2=0.038)
    # back counter: waffle cones, cup stacks, a shake mixer; the striped awning above it
    b.box("paint_white", 0.3, BACK - 0.6, 0.0, 3.7, BACK, 0.9, bevel=0.01)
    b.box("marble", 0.28, BACK - 0.62, 0.9, 3.72, BACK, 0.94, bevel=0.006)
    for k in range(1, 4):
        x = 0.3 + k * 3.4 / 4
        b.quad_y("dp_mint", x - 0.006, 0.1, x + 0.006, 0.8, BACK - 0.6005)
    for k in range(6):
        x = 0.55 + k * 0.12
        b.cyl("dp_butter", x, BACK - 0.3, 0.96, 0.003, 0.18, n=8, r2=0.04)
        b.ico(flavours[k % 6], x, BACK - 0.3, 1.18, 0.045, subdiv=1)
    b.box("brass", 0.45, BACK - 0.4, 0.94, 1.32, BACK - 0.2, 0.98, bevel=0)
    for k, m in enumerate(("dp_pink", "dp_mint", "paint_white")):
        b.cyl(m, 1.7 + k * 0.17, BACK - 0.3, 0.94, 0.05, 0.3 - 0.05 * k, n=10, r2=0.06)
    b.box("dp_mint", 2.6, BACK - 0.35, 0.94, 2.95, BACK - 0.08, 1.45, bevel=0.03)
    b.cyl("metal_brushed", 2.78, BACK - 0.42, 1.08, 0.05, 0.18, n=10)
    b.rod("metal_brushed", (2.78, BACK - 0.36, 1.4), (2.78, BACK - 0.42, 1.26), 0.008, n=5)
    for k in range(8):
        x0 = 0.3 + k * 3.4 / 8
        m = "dp_mint" if k % 2 == 0 else "paint_white"
        b.prism(m, [(BACK, 2.65), (BACK - 0.5, 2.35), (BACK - 0.5, 2.33), (BACK, 2.63)], x0, x0 + 3.4 / 8,
                axis="x", bevel=0)
        cx = x0 + 3.4 / 16
        b.prism(m, [(cx + 0.2125 * math.cos(math.radians(a)), 2.35 + 0.15 * math.sin(math.radians(a)))
                    for a in range(180, 361, 30)], BACK - 0.505, BACK - 0.495, axis="y", bevel=0)
    b.box("brass", 0.28, BACK - 0.52, 2.33, 3.72, BACK - 0.49, 2.36, bevel=0)

    # cake counter at the back right with three domed cakes; the neon cone above it
    b.box("dp_mint", 3.95, BACK - 0.6, 0.0, W - WALL, BACK, 0.9, bevel=0.01)
    b.box("marble", 3.93, BACK - 0.62, 0.9, W - WALL, BACK, 0.94, bevel=0.006)
    for x in (4.25, 4.95, 5.6):
        b.box("brass", x - 0.18, BACK - 0.605, 0.05, x + 0.18, BACK - 0.6, 0.85, bevel=0)
    _cake_dome(b, 4.3, BACK - 0.3, 0.94, "dp_choc", "dp_pink")
    _cake_dome(b, 4.95, BACK - 0.3, 0.94, "dp_butter", "paint_white", tiers=2, r=0.15)
    _cake_dome(b, 5.6, BACK - 0.3, 0.94, "dp_pink", "dp_choc")
    _neon_cone(b, 4.95, 1.95, BACK - 0.05)

    # marble tables for two with pastel chairs
    for (tx, ty, seat) in ((1.35, 2.4, "dp_butter"), (4.55, 2.4, "dp_mint"), (4.55, 4.35, "dp_berry")):
        _table_for_two(b, tx, ty, r=0.33, top="marble", frame="brass", seat=seat, tag="table")
        b.cyl("ceramic", tx - 0.12, ty, 0.74, 0.03, 0.09, n=8, r2=0.05)
        b.ico(flavours[int(tx * 3) % 7], tx - 0.12, ty, 0.84, 0.035, subdiv=1)
        b.cyl("ceramic", tx + 0.12, ty + 0.04, 0.74, 0.07, 0.01, n=10)
        b.cyl("dp_choc", tx + 0.12, ty + 0.04, 0.75, 0.04, 0.05, n=10)
        with b.at(tx, ty, 0):
            pendant(b, drop=0.8, ceiling=CEIL, shade="brass", bulb="EMIT_warm", style="globe", r=0.17)
    with b.at(0.55, 0.75, 0):
        plant(b, h=1.2, pot_r=0.18, pot="dp_pink", style="bush")
    downlight(b, 1.8, 6.4, z=CEIL)
    downlight(b, 4.8, 6.4, z=CEIL)

    b.anchor("staff", 2.0, 6.45, 0, facing=0, tag="counter")
    b.anchor("stand", 2.7, 4.35, 0, facing=180, tag="queue")
    b.anchor("stand", 2.7, 3.65, 0, facing=180, tag="queue")


# =====================================================================
# Sports store (6 tiles)
# =====================================================================
SHOES = ("sp_lime", "sp_orange", "prod_blue", "prod_red", "screen_bezel", "paint_white")
KIT = ("sp_lime", "sp_orange", "prod_blue", "screen_bezel", "sp_navy", "paint_white", "prod_red")


def _shoe(b, x, y, z, upper, sole="paint_white", stripe="paint_white", L=0.27, toe=-1):
    """Trainer standing side-on on a shelf at height z, its heel at x (toe toward toe*X)."""
    w = 0.09
    pts = [(0.0, 0.028), (L, 0.028), (L - 0.012, 0.07), (L * 0.62, 0.1), (L * 0.38, 0.14), (0.035, 0.135),
           (0.0, 0.09)]
    st = [(0.09, 0.045), (0.13, 0.045), (0.19, 0.105), (0.15, 0.105)]
    if toe < 0:
        pts = [(-u, v) for (u, v) in pts][::-1]
        st = [(-u, v) for (u, v) in st][::-1]
    b.prism(upper, [(x + u, z + v) for (u, v) in pts], y - w / 2, y + w / 2, axis="y", bevel=0)
    xa, xb = (x, x + L) if toe > 0 else (x - L, x)
    b.box(sole, xa, y - w / 2 - 0.004, z, xb, y + w / 2 + 0.004, z + 0.032, bevel=0)
    b.poly(stripe if upper != stripe else "sp_navy", [(x + u, y - w / 2 - 0.001, z + v) for (u, v) in st])


def _trainer_wall(b, x0, x1, rng, levels=(0.5, 0.9, 1.3, 1.7), bay=1.0, depth=0.3, top=2.1):
    """Wall of trainers on the back wall: white bays, shelves with lit edges, three
    trainers per shelf per bay."""
    yb = BACK
    nb = max(1, int(round((x1 - x0) / bay)))
    bw = (x1 - x0) / nb
    for i in range(nb + 1):
        x = x0 + i * bw
        b.box("paint_white", x - 0.02, yb - depth, 0.0, x + 0.02, yb, top, bevel=0)
    b.box("paint_white", x0 - 0.02, yb - depth, top - 0.04, x1 + 0.02, yb, top, bevel=0)
    b.box("paint_white", x0, yb - depth, 0.0, x1, yb, 0.12, bevel=0)
    for z in levels:
        b.box("paint_white", x0, yb - depth, z - 0.025, x1, yb, z, bevel=0)
        b.box("EMIT_shelf", x0 + 0.02, yb - depth - 0.004, z - 0.02, x1 - 0.02, yb - depth - 0.001, z - 0.006, bevel=0)
        for i in range(nb):
            m = SHOES[rng.randrange(len(SHOES))]
            for k in range(3):
                hx = x0 + i * bw + 0.06 + k * (bw - 0.12) / 3 + 0.3
                _shoe(b, hx, yb - depth / 2 - 0.02, z, m if k != 1 else SHOES[(SHOES.index(m) + 2) % 6])


def _jersey(b, cx, cz, y, mat, trim, s=1.0, depth=0.015):
    """Face-out jersey (front -Y) centred at (cx, cz) with its back at depth y: a chest
    band and a V collar in the trim colour, a hanger hook above."""
    body = [(-0.22, -0.36), (0.22, -0.36), (0.22, 0.24), (0.12, 0.32), (-0.12, 0.32), (-0.22, 0.24)]
    sl_r = [(0.2, 0.12), (0.33, 0.04), (0.39, 0.18), (0.17, 0.31)]
    sl_l = [(-u, v) for (u, v) in sl_r][::-1]

    def P(pts):
        return [(cx + u * s, cz + v * s) for (u, v) in pts]
    for poly in (body, sl_r, sl_l):
        b.prism(mat, P(poly), y - depth, y, axis="y", bevel=0)
    yf = y - depth - 0.001
    _decal(b, trim, [P([(-0.22, 0.0), (0.22, 0.0), (0.22, 0.08), (-0.22, 0.08)]),
                     P([(-0.07, 0.32), (0.0, 0.22), (0.07, 0.32)]),
                     P([(0.31, 0.05), (0.33, 0.04), (0.39, 0.18), (0.37, 0.19)]),
                     P([(-0.37, 0.19), (-0.39, 0.18), (-0.33, 0.04), (-0.31, 0.05)])], yf)
    b.rod("metal_brushed", (cx, y - 0.008, cz + 0.3 * s), (cx, y - 0.008, cz + 0.42 * s), 0.006, n=4)


def _bike(b, x, yc, zc, frame="sp_orange", tyre="sp_rubber", R_=0.33):
    """Road bike in profile on the left wall (in the YZ plane at x), front wheel toward
    -Y, hung on two hooks."""
    fy, ry = yc - 0.52, yc + 0.5
    for wy in (fy, ry):
        with b.at(x, wy, zc, ry=90):
            _torus(b, (tyre,), R_, 0.02, nu=20, nv=4, band=20)
            _torus(b, ("metal_brushed",), R_ - 0.03, 0.008, nu=20, nv=3, band=20)
        b.cyl("metal_brushed", x - 0.03, wy, zc, 0.025, 0.06, n=8, axis="x")
        for k in range(6):
            a = math.pi * k / 6
            dy, dz = (R_ - 0.03) * math.cos(a), (R_ - 0.03) * math.sin(a)
            b.rod("metal_brushed", (x, wy - dy, zc - dz), (x, wy + dy, zc + dz), 0.003, n=3, caps=False)
    bb = (x, yc + 0.06, zc - 0.02)
    seat = (x, yc + 0.2, zc + 0.5)
    ht, hb = (x, yc - 0.34, zc + 0.47), (x, yc - 0.38, zc + 0.33)
    rear, front = (x, ry, zc), (x, fy, zc)
    for p0, p1, r in ((bb, hb, 0.02), (seat, ht, 0.017), (bb, seat, 0.018), (bb, rear, 0.012),
                      (seat, rear, 0.011), (hb, front, 0.013), (hb, ht, 0.022)):
        b.rod(frame, p0, p1, r, n=6)
    b.rod("metal_black", seat, (x, yc + 0.23, zc + 0.6), 0.01, n=5)
    b.box("metal_black", x - 0.04, yc + 0.13, zc + 0.6, x + 0.04, yc + 0.37, zc + 0.64, bevel=0.015)
    b.rod("metal_black", ht, (x, yc - 0.38, zc + 0.56), 0.012, n=5)
    b.rod("metal_black", (x, yc - 0.38, zc + 0.56), (x, yc - 0.5, zc + 0.56), 0.012, n=5)
    b.rod("metal_black", (x, yc - 0.5, zc + 0.56), (x, yc - 0.53, zc + 0.44), 0.012, n=5)
    b.rod("metal_black", (x, yc - 0.53, zc + 0.44), (x, yc - 0.46, zc + 0.4), 0.012, n=5)
    b.cyl("metal_brushed", x - 0.012, bb[1], bb[2], 0.09, 0.006, n=12, axis="x")
    for wy in (fy, ry):                                           # wall hooks under the top of each wheel
        b.rod("metal_black", (WALL, wy, zc + R_ + 0.06), (x + 0.02, wy, zc + R_ + 0.06), 0.008, n=4)
        b.rod("metal_black", (x + 0.02, wy, zc + R_ + 0.06), (x + 0.02, wy, zc + R_ - 0.01), 0.008, n=4)


def _treadmill(b, x0, x1, yc, z0):
    """Treadmill along X standing at height z0, console at the +X end facing -X."""
    xu = x1 - 0.22
    b.box("metal_black", x0, yc - 0.4, z0, xu, yc + 0.4, z0 + 0.14, bevel=0.03)
    b.box("sp_rubber", x0 + 0.08, yc - 0.3, z0 + 0.14, xu - 0.08, yc + 0.3, z0 + 0.16, bevel=0)
    for sy in (-1, 1):
        _bx(b, "metal_brushed", x0 + 0.05, yc + sy * 0.3, z0 + 0.14, xu - 0.05, yc + sy * 0.39, z0 + 0.165, bevel=0.005)
    b.box("metal_black", xu, yc - 0.42, z0, x1, yc + 0.42, z0 + 0.26, bevel=0.04)
    for sy in (-1, 1):
        b.rod("metal_black", (xu + 0.08, yc + sy * 0.36, z0 + 0.2), (xu + 0.14, yc + sy * 0.3, z0 + 1.22), 0.03, n=8)
        b.rod("metal_brushed", (xu + 0.11, yc + sy * 0.32, z0 + 1.0), (xu - 0.5, yc + sy * 0.32, z0 + 1.0), 0.016, n=6)
        b.rod("metal_brushed", (xu - 0.5, yc + sy * 0.32, z0 + 1.0), (xu - 0.5, yc + sy * 0.32, z0 + 0.92), 0.016, n=6)
    b.box("metal_black", xu + 0.06, yc - 0.38, z0 + 1.18, xu + 0.2, yc + 0.38, z0 + 1.42, bevel=0.03)
    b.box("EMIT_screen", xu + 0.055, yc - 0.18, z0 + 1.23, xu + 0.06, yc + 0.18, z0 + 1.37, bevel=0)
    b.box("sp_lime", xu + 0.055, yc - 0.32, z0 + 1.2, xu + 0.06, yc - 0.22, z0 + 1.24, bevel=0)


def _ball_bin(b, x, y, mat, rb=0.12, r=0.34, h=0.55, rng=None, small=False):
    """Round wire bin heaped with balls: hoops and uprights round a dark liner."""
    b.cyl("sp_rubber", x, y, 0.0, r - 0.015, h - 0.07, n=14)
    for z in (0.03, h * 0.5, h):
        with b.at(x, y, z):
            _torus(b, ("metal_black",), r, 0.011, nu=16, nv=3, band=16)
    for k in range(8):
        a = 2 * math.pi * k / 8
        b.rod("metal_black", (x + r * math.cos(a), y + r * math.sin(a), 0.0),
              (x + r * math.cos(a), y + r * math.sin(a), h), 0.008, n=4, caps=False)
    zb = h - 0.07
    ring = 7 if not small else 9
    rr = r - rb - 0.015
    sub = 1 if small else 2
    b.ico(mat, x, y, zb + rb * 1.6, rb, subdiv=sub)
    for k in range(ring):
        a = 2 * math.pi * k / ring + 0.3
        b.ico(mat, x + rr * math.cos(a), y + rr * math.sin(a), zb + rb * 0.85, rb, subdiv=sub)
    for k in range(3):
        a = 2 * math.pi * k / 3 + 1.0
        b.ico(mat, x + rr * 0.5 * math.cos(a), y + rr * 0.5 * math.sin(a), zb + rb * 2.2, rb, subdiv=sub)


def _court_ring(b, cx, cy, r, w, mat="paint_white", n=32, a0=0.0, a1=360.0):
    for i in range(n):
        t0 = math.radians(a0 + (a1 - a0) * i / n)
        t1 = math.radians(a0 + (a1 - a0) * (i + 1) / n)
        ri, ro = r - w / 2, r + w / 2
        b.poly(mat, [(cx + ri * math.cos(t0), cy + ri * math.sin(t0), 0.0105),
                     (cx + ro * math.cos(t0), cy + ro * math.sin(t0), 0.0105),
                     (cx + ro * math.cos(t1), cy + ro * math.sin(t1), 0.0105),
                     (cx + ri * math.cos(t1), cy + ri * math.sin(t1), 0.0105)])


def sports_store(b):
    """Sports store (6 tiles): trainer wall, jerseys, rails, a bike, a treadmill, ball
    bins and a counter."""
    W = 12.0
    rng = b.rng
    shell(b, W, floor="wood_floor", wall="paint_white", back="sp_navy", ceiling="paint_charcoal",
          skirting="paint_charcoal")
    b.alias.update({"walnut": "metal_black", "oak": "wood_floor", "brass": "metal_brushed", "metal_dark": "metal_black",
                    "plastic_white": "paint_white", "metal_frame": "metal_black"})
    # court markings round the ball bins
    _court_ring(b, 6.2, 1.9, 1.2, 0.06)
    b.box("paint_white", WALL, 1.87, 0.0, 5.0, 1.93, 0.0105, bevel=0)
    b.box("paint_white", 7.4, 1.87, 0.0, 9.6, 1.93, 0.0105, bevel=0)
    _court_ring(b, 6.2, 1.9, 0.35, 0.05, mat="sp_lime", n=16)

    # trainer wall on the back wall, a stripe graphic over it (not a logo)
    _trainer_wall(b, 0.4, 7.4, rng)
    for k in range(9):
        x = 0.5 + k * 0.78
        _decal(b, ("sp_lime", "sp_orange", "paint_white")[k % 3],
               [[(x, 2.3), (x + 0.3, 2.3), (x + 0.62, 2.78), (x + 0.32, 2.78)]], BACK - 0.002)
    # face-out jersey wall at the back right
    jx0, jx1 = 7.75, W - WALL - 0.05
    b.box("paint_white", jx0, BACK - 0.02, 0.25, jx1, BACK, 2.5, bevel=0)
    kits = (("prod_red", "paint_white"), ("prod_blue", "sp_lime"), ("sp_lime", "sp_navy"), ("paint_white", "prod_red"),
            ("sp_orange", "screen_bezel"), ("sp_navy", "sp_orange"), ("prod_yellow", "prod_blue"),
            ("screen_bezel", "sp_lime"))
    for row, zc in enumerate((1.98, 1.02)):
        b.rod("metal_brushed", (jx0 + 0.1, BACK - 0.06, zc + 0.43), (jx1 - 0.1, BACK - 0.06, zc + 0.43), 0.012, n=6)
        for k in range(4):
            m, t = kits[row * 4 + k]
            _jersey(b, jx0 + 0.5 + k * 0.95, zc, BACK - 0.03, m, t)
    # two clothing rails of sportswear
    for (x0, x1) in ((2.3, 4.5), (6.1, 8.3)):
        _rail_stand(b, x0, x1, 4.1)
        _hang_x(b, x0 + 0.04, x1 - 0.04, 4.1, 1.45, rng, KIT, L=(0.55, 0.75))
    # try-on bench with a shoebox
    b.box("sp_rubber", 4.6, 5.42, 0.0, 6.2, 5.78, 0.36, bevel=0.02)
    b.box("sp_lime", 4.6, 5.42, 0.36, 6.2, 5.78, 0.44, bevel=0.03)
    b.box("sp_orange", 5.7, 5.47, 0.44, 6.05, 5.7, 0.56, bevel=0.006)
    _shoe(b, 5.0, 5.6, 0.44, "prod_blue", toe=1)
    # road bike on the left wall over a cabinet of helmets
    _bike(b, WALL + 0.14, 4.6, 1.78)
    with b.at(WALL + 0.21, 4.6, 0, rz=90):
        cabinet(b, 1.5, 0.42, 0.85, body="paint_white", top="sp_rubber", doors=3, handle="metal_black")
    for k, m in enumerate(("sp_lime", "prod_red", "screen_bezel")):
        y = 4.1 + k * 0.5
        b.sphere(m, 0.31, y, 0.85, 0.13, u=12, v=6, scale=(1, 1.15, 0.85))
        b.box("screen_bezel", 0.4, y - 0.08, 0.84, 0.44, y + 0.08, 0.92, bevel=0.01)
    # treadmill on a low plinth at the front left
    b.box("sp_rubber", 0.35, 1.0, 0.0, 2.95, 2.5, 0.15, bevel=0.02)
    b.box("sp_lime", 0.36, 0.995, 0.03, 2.94, 1.0, 0.12, bevel=0)
    _treadmill(b, 0.6, 2.75, 1.75, 0.15)
    # bins of balls in the court circle
    _ball_bin(b, 5.4, 1.6, "sp_orange", rng=rng)
    _ball_bin(b, 6.2, 2.4, "paint_white", rb=0.11, rng=rng)
    _ball_bin(b, 7.0, 1.6, "prod_yellow", rb=0.065, r=0.3, h=0.5, rng=rng, small=True)
    # sports bottles and boxes on the right wall
    with b.at(W - WALL, 6.9, 0, rz=-90):
        case(b, 3.0, 0.42, 2.0, (0.12, 0.55, 0.98, 1.41), rng, bays=3, frame="metal_black", shelf="paint_white",
             mats=("sp_orange", "sp_lime", "prod_blue", "screen_bezel", "paint_white"), hmax=0.3)
    # counter at the front right; the assistant stands by the wall
    b.box("paint_white", 10.2, 1.5, 0.0, 10.8, 3.3, 0.98, bevel=0.01)
    b.box("sp_lime", 10.17, 1.55, 0.12, 10.2, 3.25, 0.32, bevel=0.004)
    b.box("screen_bezel", 10.14, 1.46, 0.98, 10.84, 3.34, 1.02, bevel=0.008)
    till(b, 10.58, 2.65, 1.02, rz=90)
    b.box("sp_orange", 10.35, 1.65, 1.02, 10.7, 1.95, 1.14, bevel=0.006)
    with b.at(11.45, 0.8, 0):
        plant(b, h=1.3, pot_r=0.2, pot="paint_charcoal", style="blades")

    for y in (1.6, 3.6, 5.6):
        linear_light(b, 0.6, W - 0.6, y)

    b.anchor("staff", 11.3, 2.4, 0, facing=-90, tag="counter")
    b.anchor("stand", 9.7, 2.55, 0, facing=90, tag="queue")
    b.anchor("stand", 9.7, 1.85, 0, facing=90, tag="queue")
    # (the spots at the rails face them at an angle, so the look ray sweeps across the garments)
    for (x, y, f) in ((1.4, 6.85, 180), (3.4, 6.85, 180), (5.6, 6.85, 180), (9.7, 7.1, 180), (3.4, 3.35, 160),
                      (7.2, 3.35, 200), (0.85, 4.6, -90), (10.9, 5.4, 90)):
        b.anchor("browse", x, y, 0, facing=f, tag="shelf")


# =====================================================================
# Toy store (5 tiles)
# =====================================================================
def _toy_stock(b, x0, x1, z, front_y, depth, rng, **_kw):
    """Toy boxes on a shelf (front at front_y, facing -Y): bright boxes in runs, each
    with a pale window on its face."""
    x = x0 + 0.02
    while True:
        w, h = rng.uniform(0.17, 0.34), rng.uniform(0.17, 0.34)
        m = TOYS[rng.randrange(len(TOYS))]
        full = False
        for _ in range(rng.randint(1, 3)):
            if x + w > x1 - 0.02:
                full = True
                break
            ya = front_y + 0.03
            b.box(m, x, ya, z, x + w, ya + depth * 0.8, z + h, bevel=0)
            b.quad_y("paint_white", x + w * 0.2, z + h * 0.22, x + w * 0.8, z + h * 0.68, ya - 0.002)
            x += w + 0.01
        if full:
            break
        x += rng.uniform(0.02, 0.06)


def _plush(b, x, y, z, fur, light="ty_muzzle", s=1.0):
    """Little plush bear sitting at height z, facing -Y."""
    b.ico(fur, x, y, z + 0.09 * s, 0.09 * s, subdiv=1, scale=(1, 0.85, 1.05))
    b.ico(fur, x, y - 0.01 * s, z + 0.22 * s, 0.07 * s, subdiv=1)
    b.ico(light, x, y - 0.065 * s, z + 0.205 * s, 0.028 * s, subdiv=1)
    for sx in (-1, 1):
        b.ico(fur, x + sx * 0.05 * s, y, z + 0.285 * s, 0.025 * s, subdiv=1)


def _teddy(b, x, y, z=0.0, s=1.0, fur="ty_fur", light="ty_muzzle", eye="pet_eye", bow="prod_red"):
    """Giant sitting teddy bear facing -Y, about 1.5 m tall at s=1."""
    S = s
    for sx in (-1, 1):
        b.sphere(fur, x + sx * 0.25 * S, y - 0.3 * S, z + 0.16 * S, 0.17 * S, u=12, v=8, scale=(1, 1.5, 1))
        b.sphere(light, x + sx * 0.25 * S, y - 0.55 * S, z + 0.17 * S, 0.12 * S, u=10, v=6, scale=(1, 0.3, 1))
    b.sphere(fur, x, y, z + 0.52 * S, 0.42 * S, u=14, v=10, scale=(1, 0.85, 1.1))
    b.sphere(light, x, y - 0.3 * S, z + 0.48 * S, 0.24 * S, u=12, v=8, scale=(1, 0.35, 1.2))
    for sx in (-1, 1):
        with b.at(x + sx * 0.42 * S, y - 0.12 * S, z + 0.6 * S, ry=sx * 25):
            b.sphere(fur, 0, 0, 0, 0.12 * S, u=10, v=6, scale=(1, 1, 2.0))
        b.sphere(light, x + sx * 0.5 * S, y - 0.14 * S, z + 0.37 * S, 0.08 * S, u=8, v=5, scale=(1, 1, 0.6))
    hz = z + 1.12 * S
    b.sphere(fur, x, y - 0.02 * S, hz, 0.32 * S, u=14, v=10)
    b.sphere(light, x, y - 0.28 * S, hz - 0.07 * S, 0.13 * S, u=10, v=6, scale=(1.2, 0.8, 0.9))
    b.sphere(eye, x, y - 0.385 * S, hz - 0.03 * S, 0.045 * S, u=8, v=5, scale=(1.3, 1, 0.9))
    for sx in (-1, 1):
        b.sphere(eye, x + sx * 0.11 * S, y - 0.29 * S, hz + 0.09 * S, 0.032 * S, u=8, v=5)
        b.sphere(fur, x + sx * 0.24 * S, y - 0.01 * S, hz + 0.25 * S, 0.11 * S, u=10, v=6, scale=(1, 0.6, 1))
        b.sphere(light, x + sx * 0.24 * S, y - 0.06 * S, hz + 0.25 * S, 0.07 * S, u=8, v=5, scale=(1, 0.4, 1))
    bz = z + 0.84 * S                                          # a bow at the neck
    b.sphere(bow, x, y - 0.3 * S, bz, 0.05 * S, u=8, v=5)
    for sx in (-1, 1):
        b.prism(bow, [(x, bz), (x + sx * 0.17 * S, bz + 0.08 * S), (x + sx * 0.17 * S, bz - 0.08 * S)],
                y - 0.33 * S, y - 0.27 * S, axis="y", bevel=0.01)


def _stadium(cx, cy, hl, rr, n):
    """n points round a stadium (two straights joined by half circles), CCW from the
    front-left, with unit tangents."""
    perim = 4 * hl + 2 * math.pi * rr
    out = []
    for i in range(n):
        s = perim * i / n
        if s < 2 * hl:
            p, t = (cx - hl + s, cy - rr), (1.0, 0.0)
        elif s < 2 * hl + math.pi * rr:
            a = (s - 2 * hl) / rr
            p, t = (cx + hl + rr * math.sin(a), cy - rr * math.cos(a)), (math.cos(a), math.sin(a))
        elif s < 4 * hl + math.pi * rr:
            p, t = (cx + hl - (s - 2 * hl - math.pi * rr), cy + rr), (-1.0, 0.0)
        else:
            a = (s - 4 * hl - math.pi * rr) / rr
            p, t = (cx - hl - rr * math.sin(a), cy + rr * math.cos(a)), (-math.cos(a), -math.sin(a))
        out.append((p, t))
    return out


def _train_table(b, x0, x1, y0, y1, h=0.7):
    """Train-set table: green baseboard on chunky legs, an oval track with sleepers, an
    engine and two wagons, a tunnel, a little station, trees."""
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for x in (x0 + 0.08, x1 - 0.14):
        for y in (y0 + 0.08, y1 - 0.14):
            b.box("ty_purple", x, y, 0.0, x + 0.06, y + 0.06, h - 0.1, bevel=0.008)
    b.box("ty_orange", x0, y0, h - 0.12, x1, y1, h - 0.03, bevel=0.01)
    b.box("ty_felt", x0 + 0.02, y0 + 0.02, h - 0.03, x1 - 0.02, y1 - 0.02, h, bevel=0)
    hl, rr = 0.6, 0.42
    pts = _stadium(cx, cy, hl, rr, 30)
    zr = h + 0.012
    for i, ((px, py), (tx, ty)) in enumerate(pts):
        nx, ny = -ty, tx
        a, c = 0.055, 0.014
        b.poly("ty_fur", [(px - nx * a - tx * c, py - ny * a - ty * c, h + 0.003),
                          (px - nx * a + tx * c, py - ny * a + ty * c, h + 0.003),
                          (px + nx * a + tx * c, py + ny * a + ty * c, h + 0.003),
                          (px + nx * a - tx * c, py + ny * a - ty * c, h + 0.003)])
    for off in (-0.035, 0.035):
        rp = [(px - ty * off, py + tx * off, zr) for ((px, py), (tx, ty)) in pts]
        for p0, p1 in zip(rp, rp[1:] + rp[:1]):
            b.rod("metal_brushed", p0, p1, 0.006, n=3, caps=False)
    # engine and wagons on the front straight, heading +X
    yt, z = cy - rr, h + 0.018
    ex = cx + 0.18
    b.box("screen_bezel", ex - 0.11, yt - 0.04, z + 0.015, ex + 0.11, yt + 0.04, z + 0.04, bevel=0.004)
    b.cyl("prod_blue", ex - 0.04, yt, z + 0.085, 0.042, 0.15, n=10, axis="x")
    b.box("prod_red", ex - 0.11, yt - 0.05, z + 0.04, ex - 0.03, yt + 0.05, z + 0.16, bevel=0.006)
    b.box("screen_bezel", ex - 0.12, yt - 0.06, z + 0.16, ex - 0.02, yt + 0.06, z + 0.175, bevel=0.004)
    b.cyl("screen_bezel", ex + 0.07, yt, z + 0.12, 0.016, 0.06, n=6)
    for k, m in ((1, "prod_yellow"), (2, "prod_green")):
        wx = ex - 0.26 * k
        b.box(m, wx - 0.1, yt - 0.045, z + 0.02, wx + 0.1, yt + 0.045, z + 0.11, bevel=0.006)
        b.ico(("ty_purple", "ty_orange")[k - 1], wx, yt, z + 0.12, 0.045, subdiv=1, scale=(1.4, 0.8, 0.5))
    for k in range(3):
        wx = ex - 0.26 * k
        for dx in (-0.06, 0.06):
            b.cyl("screen_bezel", wx + dx, yt - 0.056, z + 0.02, 0.022, 0.01, n=8, axis="y")
    # tunnel over the back straight and a station hut
    with b.at(cx, cy + rr, h):
        b.cyl("plant", -0.22, 0, -0.06, 0.16, 0.44, n=12, axis="x")
        b.box("screen_bezel", 0.222, -0.075, 0.0, 0.226, 0.075, 0.08, bevel=0)
        b.cyl("paint_white", 0.0, 0.0, 0.08, 0.06, 0.06, n=10, r2=0.0)
    b.box("prod_white", x0 + 0.1, cy - 0.12, h, x0 + 0.22, cy + 0.12, h + 0.12, bevel=0.004)
    b.prism("prod_red", [(cy - 0.15, h + 0.12), (cy + 0.15, h + 0.12), (cy, h + 0.2)], x0 + 0.08, x0 + 0.24,
            axis="x", bevel=0)
    for (tx, tyy) in ((x0 + 0.35, y0 + 0.15), (x1 - 0.18, y0 + 0.2), (x1 - 0.2, y1 - 0.18), (cx, cy)):
        b.cyl("ty_fur", tx, tyy, h, 0.015, 0.06, n=5)
        b.cyl("plant", tx, tyy, h + 0.05, 0.065, 0.18, n=8, r2=0.0)


def _balloon(b, x, y, z, mat, tie):
    b.sphere(mat, x, y, z, 0.16, u=10, v=7, scale=(1, 1, 1.18))
    b.cyl(mat, x, y, z - 0.215, 0.02, 0.03, n=5, r2=0.0)
    b.rod("paint_white", (x, y, z - 0.2), tie, 0.003, n=3, caps=False)


def toy_store(b):
    """Toy store (5 tiles): shelves of toy boxes and plush bears, a giant teddy, a
    train-set table, balloons and a counter."""
    W = 10.0
    rng = b.rng
    shell(b, W, floor="oak_light", wall="ty_sky", back="ty_sun", ceiling="paint_white", skirting="ty_purple")
    b.alias.update({"walnut": "oak_light", "oak": "oak_light", "wood_dark": "oak_light", "brass": "metal_brushed",
                    "metal_dark": "metal_black", "plastic_white": "paint_white", "prod_pink": "ty_purple"})
    # shelves of toy boxes on the back wall, plush bears along the top
    for x0 in (0.35, 3.9):
        with b.at(x0, BACK, 0):
            case(b, 3.55, 0.45, 2.0, (0.12, 0.55, 0.98, 1.41), rng, bays=3, frame="ty_purple", shelf="paint_white",
                 panel="paint_white", stock=_toy_stock)
    furs = ("ty_fur", "paint_white", "ty_purple", "ty_orange", "prod_blue", "ty_fur")
    for k in range(14):
        _plush(b, 0.6 + k * 0.5, BACK - 0.22, 2.0, furs[k % len(furs)])
    # left wall shelves
    with b.at(WALL, 1.9, 0, rz=90):
        case(b, 3.6, 0.4, 1.75, (0.12, 0.52, 0.92, 1.32), rng, bays=3, frame="ty_purple", shelf="paint_white",
             panel="paint_white", stock=_toy_stock)
    # giant teddy on a round plinth at the back right, holding balloons
    b.cyl("ty_purple", 8.75, 6.75, 0.0, 0.75, 0.12, n=24, bevel=0.02)
    b.cyl("ty_sun", 8.75, 6.75, 0.12, 0.7, 0.006, n=24)
    ts = 1.2
    _teddy(b, 8.75, 6.85, z=0.126, s=ts)
    paw = (8.75 + 0.5 * ts, 6.85 - 0.14 * ts, 0.126 + 0.42 * ts)
    for (bx, by, bz, m) in ((9.35, 6.35, 2.5, "prod_red"), (9.62, 6.7, 2.3, "prod_blue"), (9.2, 6.85, 2.75, "prod_yellow")):
        _balloon(b, bx, by, bz, m, paw)
    # train-set table in the middle
    _train_table(b, 3.3, 5.9, 3.0, 4.4)
    # counter at the front right with blocks on its face; balloon bunch tied to it
    b.box("ty_sky", 8.2, 1.5, 0.0, 8.8, 3.3, 0.98, bevel=0.01)
    b.box("oak_light", 8.14, 1.46, 0.98, 8.84, 3.34, 1.02, bevel=0.008)
    for k in range(6):
        y = 1.62 + k * 0.28
        for j in range(2):
            m = TOYS[(k + j * 3) % len(TOYS)]
            b.box(m, 8.15, y, 0.12 + j * 0.42, 8.2, y + 0.24, 0.36 + j * 0.42, bevel=0.01)
    till(b, 8.58, 2.65, 1.02, rz=90)
    b.cyl("GLASS_case", 8.45, 3.05, 1.02, 0.08, 0.2, n=10)
    for k in range(5):
        a = 2 * math.pi * k / 5
        px, py = 8.45 + 0.04 * math.cos(a), 3.05 + 0.04 * math.sin(a)
        b.rod("paint_white", (px, py, 1.1), (px * 1.0, py, 1.3), 0.004, n=3)
        b.cyl(TOYS[k], px, py - 0.008, 1.3, 0.035, 0.016, n=8, axis="y")
    b.box("metal_black", 8.42, 1.6, 1.02, 8.58, 1.72, 1.06, bevel=0.006)
    for (bx, by, bz, m) in ((8.3, 1.45, 2.3, "ty_purple"), (8.6, 1.3, 2.5, "prod_red"), (8.85, 1.7, 2.25, "ty_orange"),
                            (8.45, 1.85, 2.62, "prod_green"), (8.75, 1.45, 2.75, "prod_blue")):
        _balloon(b, bx, by, bz, m, (8.5, 1.66, 1.06))
    # balloon bunch on a weight at the front left
    b.box("metal_black", 0.55, 0.85, 0.0, 0.7, 1.0, 0.08, bevel=0.01)
    for (bx, by, bz, m) in ((0.45, 0.8, 1.95, "prod_yellow"), (0.75, 1.0, 2.2, "ty_purple"), (0.6, 0.65, 2.4, "prod_red")):
        _balloon(b, bx, by, bz, m, (0.62, 0.92, 0.08))

    panel_grid(b, [2.5, 7.5], [2.0, 5.2])

    b.anchor("staff", 9.4, 2.4, 0, facing=-90, tag="counter")
    b.anchor("stand", 7.7, 2.55, 0, facing=90, tag="queue")
    b.anchor("stand", 7.7, 1.85, 0, facing=90, tag="queue")
    for (x, y, f) in ((1.4, 6.85, 180), (3.6, 6.85, 180), (5.9, 6.85, 180), (0.9, 2.8, -90), (0.9, 4.6, -90),
                      (4.6, 2.5, 180)):
        b.anchor("browse", x, y, 0, facing=f, tag="shelf")


# =====================================================================
# Jewellery store (3 tiles)
# =====================================================================
def _bust(b, x, y, z, s=1.0, rz=0.0, velvet="jw_velvet", chain="gold", gem="EMIT_jw_crystal"):
    """Velvet necklace bust standing at z (front -Y, turned by rz) with a gold necklace
    and a pendant gem."""
    with b.at(x, y, z, rz=rz, s=s):
        b.cyl(velvet, 0, 0, 0, 0.06, 0.02, n=10)
        b.cyl(velvet, 0, 0, 0.02, 0.018, 0.06, n=6)
        b.sphere(velvet, 0, 0, 0.14, 0.1, u=12, v=6, scale=(1.0, 0.45, 0.65))
        b.cyl(velvet, 0, 0, 0.17, 0.034, 0.12, n=8, r2=0.028)
        with b.at(0, -0.012, 0.205, rx=72):
            _torus(b, (chain,), 0.046, 0.005, nu=12, nv=3, band=12)
        b.ico(gem, 0, -0.05, 0.155, 0.013, subdiv=1)


def _jewel_case(b, x0, x1, y0, y1, base_h=0.9, glass_h=0.28):
    """Glass-topped jewellery counter along X (front -Y): walnut base with a gold plinth
    and trim, a lit velvet bed under a glass box with gold corners, pieces on the bed."""
    b.box("walnut", x0, y0, 0.08, x1, y1, base_h, bevel=0.01)
    b.box("gold", x0 + 0.02, y0 + 0.02, 0.0, x1 - 0.02, y1 - 0.02, 0.08, bevel=0.004)
    b.box("gold", x0 - 0.01, y0 - 0.01, base_h - 0.03, x1 + 0.01, y1 + 0.01, base_h, bevel=0.004)
    for k in range(1, 4):
        x = x0 + k * (x1 - x0) / 4
        b.box("gold", x - 0.006, y0 - 0.004, 0.15, x + 0.006, y0, base_h - 0.08, bevel=0)
    b.box("jw_velvet", x0 + 0.03, y0 + 0.03, base_h, x1 - 0.03, y1 - 0.03, base_h + 0.02, bevel=0)
    zt = base_h + glass_h
    b.box("GLASS_case", x0 + 0.02, y0, base_h, x1 - 0.02, y0 + 0.01, zt - 0.015, bevel=0)
    b.box("GLASS_case", x0 + 0.02, y1 - 0.01, base_h, x1 - 0.02, y1, zt - 0.015, bevel=0)
    b.box("GLASS_case", x0 + 0.02, y0, zt - 0.015, x1 - 0.02, y1, zt - 0.005, bevel=0)
    for x in (x0, x1 - 0.02):
        b.box("GLASS_case", x, y0 + 0.02, base_h, x + 0.02, y1 - 0.02, zt - 0.015, bevel=0)
        for y in (y0, y1 - 0.02):
            b.box("gold", x, y, base_h, x + 0.02, y + 0.02, zt, bevel=0)
    for y in (y0, y1 - 0.02):
        b.box("gold", x0, y, zt - 0.015, x1, y + 0.02, zt, bevel=0)
    b.box("EMIT_v2_case", x0 + 0.05, y1 - 0.06, zt - 0.028, x1 - 0.05, y1 - 0.025, zt - 0.016, bevel=0)
    zb = base_h + 0.02
    ym = (y0 + y1) / 2
    x, i = x0 + 0.22, 0
    while x < x1 - 0.15:
        k = i % 3
        if k == 0:
            _bust(b, x, ym + 0.05, zb, s=0.88)
        elif k == 1:
            for j, dx in enumerate((-0.06, 0.0, 0.06)):
                b.cyl("jw_velvet", x + dx, ym - 0.06 + 0.06 * j, zb, 0.03, 0.07, n=8, r2=0.012)
                with b.at(x + dx, ym - 0.06 + 0.06 * j, zb + 0.052, rx=90):
                    _torus(b, ("gold",), 0.02, 0.004, nu=10, nv=3, band=10)
                b.ico("EMIT_jw_crystal", x + dx, ym - 0.06 + 0.06 * j - 0.003, zb + 0.075, 0.009, subdiv=1)
        else:
            b.box("jw_velvet", x - 0.05, ym - 0.03, zb, x + 0.05, ym + 0.05, zb + 0.06, bevel=0.015)
            with b.at(x, ym + 0.01, zb + 0.035, rx=90):
                _torus(b, ("gold",), 0.042, 0.007, nu=12, nv=3, band=12)
            b.cyl("v2_mirror", x, ym - 0.04, zb + 0.035, 0.026, 0.008, n=10, axis="y")
        x += 0.3
        i += 1


def _vitrine(b, x0, x1, y0, y1):
    """Tall glass vitrine against the right wall (front -X): walnut base, a lit velvet
    back, two glass shelves of busts and pieces, a walnut header, gold frame."""
    b.box("walnut", x0, y0, 0.0, x1, y1, 0.9, bevel=0.01)
    b.box("gold", x0 - 0.01, y0, 0.87, x1, y1, 0.9, bevel=0.004)
    b.box("EMIT_v2_case", x1 - 0.02, y0 + 0.03, 0.9, x1, y1 - 0.03, 2.1, bevel=0)
    for y in (y0, y1 - 0.03):
        b.box("walnut", x0, y, 0.9, x1, y + 0.03, 2.1, bevel=0)
        b.box("gold", x0 - 0.005, y, 0.9, x0 + 0.02, y + 0.03, 2.1, bevel=0)
    b.box("walnut", x0 - 0.02, y0, 2.1, x1, y1, 2.28, bevel=0.01)
    b.box("EMIT_v2_case", x0 + 0.05, y0 + 0.05, 2.094, x1 - 0.05, y1 - 0.05, 2.1, bevel=0)
    for z in (1.3, 1.7):
        b.box("GLASS_case", x0 + 0.02, y0 + 0.03, z - 0.012, x1 - 0.02, y1 - 0.03, z, bevel=0)
    b.box("GLASS_case", x0, y0 + 0.03, 0.9, x0 + 0.01, y1 - 0.03, 2.1, bevel=0)
    xm = (x0 + x1) / 2 + 0.03
    L = y1 - y0
    for j, z in enumerate((0.9, 1.3, 1.7)):
        for k in range(2):
            y = y0 + (k + 0.5) * L / 2
            if (j + k) % 2 == 0:
                _bust(b, xm, y, z, s=1.15, rz=-90)
            else:
                b.box("jw_velvet", xm - 0.1, y - 0.15, z, xm + 0.1, y + 0.15, z + 0.03, bevel=0.01)
                for d in (-0.08, 0.0, 0.08):
                    with b.at(xm - 0.02, y + d, z + 0.045, ry=90):
                        _torus(b, ("gold",), 0.025, 0.005, nu=10, nv=3, band=10)
                    b.ico("EMIT_jw_crystal", xm - 0.03, y + d, z + 0.075, 0.01, subdiv=1)


def _crystal_chandelier(b, x, y, z, r=0.42):
    """Gold ring chandelier with candle lights and hanging crystal drops."""
    b.rod("gold", (x, y, z + 0.32), (x, y, CEIL), 0.008, n=4, caps=False)
    b.cyl("gold", x, y, CEIL - 0.03, 0.08, 0.03, n=10)
    b.cyl("gold", x, y, z - 0.05, 0.05, 0.37, n=8, r2=0.02)
    with b.at(x, y, z):
        _torus(b, ("gold",), r, 0.014, nu=18, nv=3, band=18)
    with b.at(x, y, z + 0.22):
        _torus(b, ("gold",), r * 0.5, 0.01, nu=12, nv=3, band=12)
    for i in range(6):
        a = 2 * math.pi * i / 6
        px, py = x + r * math.cos(a), y + r * math.sin(a)
        b.rod("gold", (x, y, z + 0.05), (px, py, z), 0.008, n=4)
        b.cyl("paint_white", px, py, z + 0.01, 0.016, 0.1, n=6)
        b.ico("EMIT_warm", px, py, z + 0.13, 0.022, subdiv=1, scale=(1, 1, 1.5))
    for i in range(12):
        a = 2 * math.pi * (i + 0.5) / 12
        px, py = x + r * math.cos(a), y + r * math.sin(a)
        b.rod("gold", (px, py, z - 0.01), (px, py, z - 0.08), 0.002, n=3, caps=False)
        b.ico("EMIT_jw_crystal", px, py, z - 0.11, 0.028, subdiv=1, scale=(1, 1, 1.6))
    for i in range(6):
        a = 2 * math.pi * i / 6
        b.ico("EMIT_jw_crystal", x + r * 0.5 * math.cos(a), y + r * 0.5 * math.sin(a), z + 0.15, 0.024, subdiv=1,
              scale=(1, 1, 1.6))
    b.ico("EMIT_jw_crystal", x, y, z - 0.12, 0.05, subdiv=1, scale=(1, 1, 1.7))


def jewellery(b):
    """Jewellery store (3 tiles): dark wood and gold, lit glass cases, velvet busts, a
    chandelier and a little settee."""
    W = 6.0
    shell(b, W, floor="stone_dark", wall="jw_cream", back="walnut", ceiling="jw_cream", skirting="gold")
    b.alias.update({"oak": "walnut", "wood_dark": "walnut", "brass": "gold", "metal_brushed": "gold",
                    "metal_dark": "metal_black", "fabric_cream": "jw_rose", "plastic_white": "paint_white"})
    # walnut dado with a gold rail on the side walls, gold pilasters above
    for (x0, x1) in ((WALL, WALL + 0.02), (W - WALL - 0.02, W - WALL)):
        b.box("walnut", x0, 0.0, 0.01, x1, BACK, 1.0, bevel=0)
        b.box("gold", min(x0, x1 - 0.03), 0.0, 1.0, max(x1, x0 + 0.03), BACK, 1.03, bevel=0)
        for y in (0.8, 2.6, 4.4, 6.2):
            b.box("gold", min(x0, x1 - 0.025), y - 0.04, 1.03, max(x1, x0 + 0.025), y + 0.04, CEIL, bevel=0)
    # panel mouldings on the walnut back wall
    for (a0, a1) in ((0.3, 1.9), (2.1, 3.9), (4.1, 5.7)):
        for (z0, z1) in ((1.2, 2.35), (2.55, 3.3)):
            for (p, q, r_, s_) in ((a0, z0, a1, z0 + 0.025), (a0, z1 - 0.025, a1, z1), (a0, z0, a0 + 0.025, z1),
                                   (a1 - 0.025, z0, a1, z1)):
                b.box("gold", p, BACK - 0.012, q, r_, BACK, s_, bevel=0)
    # back cabinet behind the counter with three lit niches of busts over it
    with b.at(2.5, BACK - 0.25, 0):
        cabinet(b, 4.3, 0.5, 0.95, body="walnut", top="walnut", doors=6, handle="gold")
    for x in (1.1, 3.0, 4.9):
        b.box("walnut", x - 0.38, BACK - 0.3, 1.25, x + 0.38, BACK, 1.32, bevel=0.006)
        b.box("walnut", x - 0.38, BACK - 0.3, 2.2, x + 0.38, BACK, 2.27, bevel=0.006)
        for sx in (-1, 1):
            _bx(b, "walnut", x + sx * 0.38, BACK - 0.3, 1.25, x + sx * 0.33, BACK, 2.27, bevel=0.004)
        b.box("EMIT_v2_case", x - 0.33, BACK - 0.02, 1.32, x + 0.33, BACK - 0.012, 2.2, bevel=0)
        b.box("EMIT_v2_case", x - 0.3, BACK - 0.25, 2.194, x + 0.3, BACK - 0.05, 2.2, bevel=0)
        b.box("gold", x - 0.38, BACK - 0.305, 1.25, x + 0.38, BACK - 0.3, 1.32, bevel=0)
        b.box("jw_velvet", x - 0.12, BACK - 0.22, 1.32, x + 0.12, BACK - 0.06, 1.44, bevel=0.01)
        _bust(b, x, BACK - 0.14, 1.44, s=1.7)
    # the lit glass case counter; the jeweller stands behind it
    _jewel_case(b, 0.8, 4.2, 5.0, 5.6)
    # tall vitrines on the right wall
    _vitrine(b, 5.35, W - WALL, 1.55, 3.05)
    _vitrine(b, 5.35, W - WALL, 3.15, 4.65)
    # little settee on the left wall under an oval mirror, a side table with flowers
    with b.at(WALL + 0.41, 3.0, 0, rz=90):
        sofa(b, w=1.3, d=0.78, fabric="jw_rose", legs="gold", seats=1)
        for hp in sofa_hips(1.3, 0.78, 1):
            b.anchor("seat", *hp, tag="sofa")
    with b.at(WALL, 3.0, 0, rz=90):
        _decal(b, "gold", [_ellipse(0.0, 1.85, 0.42, 0.55, n=20)], -0.004)
        _decal(b, "v2_mirror", [_ellipse(0.0, 1.85, 0.37, 0.5, n=20)], -0.005)
    b.cyl("walnut", 0.42, 4.05, 0.0, 0.16, 0.03, n=12)
    b.cyl("gold", 0.42, 4.05, 0.03, 0.02, 0.5, n=6)
    b.cyl("walnut", 0.42, 4.05, 0.53, 0.22, 0.03, n=14, bevel=0.006)
    b.cyl("GLASS_case", 0.42, 4.05, 0.56, 0.05, 0.2, n=10)
    for k in range(5):
        a = 2 * math.pi * k / 5
        b.ico(("bloom_white", "bloom_pink")[k % 2], 0.42 + 0.07 * math.cos(a), 4.05 + 0.07 * math.sin(a), 0.82, 0.06,
              subdiv=1)
    b.ico("bloom_white", 0.42, 4.05, 0.88, 0.06, subdiv=1)
    # a round velvet rug, the chandelier
    b.cyl("jw_velvet", 2.9, 3.0, 0.0, 1.1, 0.012, n=28)
    b.cyl("gold", 2.9, 3.0, 0.0, 1.14, 0.008, n=28)
    _crystal_chandelier(b, 2.9, 3.0, 2.75)
    with b.at(5.45, 0.8, 0):
        plant(b, h=1.25, pot_r=0.19, pot="walnut", style="ficus")
    for (x, y) in ((1.2, 6.4), (3.8, 6.4), (1.5, 1.4), (4.3, 1.4)):
        downlight(b, x, y, z=CEIL)

    b.anchor("staff", 2.5, 6.4, 0, facing=0, tag="counter")
    for (x, y, f) in ((1.6, 4.4, 180), (3.4, 4.4, 180), (4.75, 2.3, 90), (4.75, 3.9, 90)):
        b.anchor("browse", x, y, 0, facing=f, tag="case")


# =====================================================================
# Beauty store (4 tiles)
# =====================================================================
def _beauty_stock(b, x0, x1, z, front_y, depth, rng, **_kw):
    """Cosmetics on a shelf (front at front_y): runs of bottles with caps, low jars and
    boxed sets, one colour per run."""
    x = x0 + 0.03
    yc = front_y + 0.08
    while True:
        kind = rng.randrange(3)
        m = BEAUTY[rng.randrange(len(BEAUTY))]
        full = False
        for _ in range(rng.randint(3, 5)):
            if kind == 0:
                r, h = 0.032, rng.choice((0.13, 0.16))
                if x + 2 * r > x1 - 0.03:
                    full = True
                    break
                b.cyl(m, x + r, yc, z, r, h, n=6)
                cr = r * 0.5
                b.box("be_rosegold" if m != "be_rose" else "screen_bezel", x + r - cr, yc - cr, z + h, x + r + cr,
                      yc + cr, z + h + 0.035, bevel=0)
                x += 2 * r + 0.014
            elif kind == 1:
                r = 0.042
                if x + 2 * r > x1 - 0.03:
                    full = True
                    break
                b.cyl(m, x + r, yc, z, r, 0.05, n=6)
                b.cyl("be_rosegold", x + r, yc, z + 0.05, r, 0.02, n=6)
                x += 2 * r + 0.014
            else:
                w = 0.1
                if x + w > x1 - 0.03:
                    full = True
                    break
                b.box(m, x, yc - 0.04, z, x + w, yc + 0.06, z + 0.17, bevel=0)
                x += w + 0.012
        if full:
            break
        x += 0.05


def _vanity_mirror(b, y, z0=1.15, w=0.62, h=0.78):
    """Bulb-lit makeup mirror on the left wall (faces +X), centred at y."""
    with b.at(WALL, y, 0, rz=90):
        b.box("paint_white", -w / 2 - 0.1, -0.03, z0 - 0.08, w / 2 + 0.1, 0.0, z0 + h + 0.1, bevel=0.01)
        b.box("v2_mirror", -w / 2, -0.034, z0, w / 2, -0.03, z0 + h, bevel=0)
        for k in range(4):
            b.ico("EMIT_warm", -w / 2 + 0.06 + k * (w - 0.12) / 3, -0.05, z0 + h + 0.05, 0.03, subdiv=1)
        for k in range(4):
            zz = z0 + 0.05 + k * (h - 0.1) / 3
            for sx in (-1, 1):
                b.ico("EMIT_warm", sx * (w / 2 + 0.05), -0.05, zz, 0.03, subdiv=1)


def beauty_store(b):
    """Beauty store (4 tiles): white and blush product walls, a makeup vanity with lit
    mirrors and two stools, a tester island and a cash counter."""
    W = 8.0
    rng = b.rng
    shell(b, W, floor="terrazzo", wall="paint_white", back="be_blush", ceiling="paint_white", skirting="be_blush")
    b.alias.update({"oak": "be_rosegold", "walnut": "be_rosegold", "brass": "be_rosegold", "gold": "be_rosegold",
                    "metal_brushed": "be_rosegold", "plastic_white": "paint_white", "metal_frame": "be_rosegold",
                    "metal_dark": "metal_black", "leather_tan": "be_blush"})
    # arch with a round mirror and a hero podium at the middle of the back wall
    ax, aw = 4.0, 1.0
    arch = [(ax + aw * math.cos(math.radians(a)), 1.9 + aw * math.sin(math.radians(a))) for a in range(0, 181, 15)]
    _decal(b, "be_rose", [[(ax - aw, 0.0), (ax + aw, 0.0), (ax + aw, 1.9), (ax - aw, 1.9)], arch], BACK - 0.003)
    b.cyl("be_rosegold", ax, BACK - 0.03, 2.0, 0.5, 0.024, n=28, axis="y")
    b.cyl("v2_mirror", ax, BACK - 0.036, 2.0, 0.45, 0.01, n=28, axis="y")
    b.cyl("be_blush", ax, 7.15, 0.0, 0.45, 0.5, n=20)
    b.cyl("paint_white", ax, 7.15, 0.5, 0.48, 0.06, n=20, bevel=0.01)
    for k, (dx, h, m) in enumerate(((-0.18, 0.42, "be_rose"), (0.0, 0.55, "be_plum"), (0.18, 0.36, "be_nude"))):
        b.cyl(m, ax + dx, 7.2 - 0.06 * (k % 2), 0.56, 0.075, h, n=10)
        b.cyl("be_rosegold", ax + dx, 7.2 - 0.06 * (k % 2), 0.56 + h, 0.045, 0.07, n=8)
    # product walls either side of the arch
    for x0 in (0.4, 5.2):
        with b.at(x0, BACK, 0):
            case(b, 2.4, 0.4, 1.95, (0.12, 0.58, 1.04, 1.5), rng, bays=2, frame="be_rosegold",
                 shelf="paint_white", panel="paint_white", stock=_beauty_stock, light="EMIT_shelf")
    with b.at(W - WALL, 7.0, 0, rz=-90):
        case(b, 3.3, 0.4, 1.95, (0.12, 0.58, 1.04, 1.5), rng, bays=3, frame="be_rosegold", shelf="paint_white",
             panel="be_blush", stock=_beauty_stock, light="EMIT_shelf")
    # makeup vanity on the left wall: a slab on brackets, two lit mirrors, two stools
    b.box("marble", WALL, 1.9, 1.0, 0.55, 4.3, 1.04, bevel=0.008)
    b.box("be_blush", 0.53, 1.9, 0.94, 0.56, 4.3, 1.0, bevel=0.004)
    for y in (1.95, 3.1, 4.25):
        b.prism("be_rosegold", [(WALL, 0.75), (WALL, 1.0), (0.45, 1.0)], y - 0.015, y + 0.015, axis="y", bevel=0)
    for y in (2.5, 3.7):
        _vanity_mirror(b, y)
        with b.at(1.0, y, 0):
            bar_stool(b, seat="be_blush", frame="be_rosegold", h=0.76)
        b.anchor("seat", 1.0, y, 0.77, facing=-90, tag="makeover")
        for k in range(3):
            b.box(BEAUTY[k + 1], 0.2 + k * 0.1, y - 0.2, 1.04, 0.28 + k * 0.1, y - 0.1, 1.055, bevel=0.003)
        b.cyl("paint_white", 0.3, y + 0.2, 1.04, 0.04, 0.1, n=8)
        for k in range(3):
            b.rod("screen_bezel", (0.3 + 0.01 * k, y + 0.2, 1.1), (0.29 + 0.02 * k, y + 0.19 + 0.01 * k, 1.22), 0.006, n=4)
    # tester island: white with a blush base, rows of testers, a round mirror on a stand
    b.box("be_blush", 3.25, 3.75, 0.0, 4.95, 4.45, 0.12, bevel=0.01)
    b.box("paint_white", 3.2, 3.7, 0.12, 5.0, 4.5, 0.92, bevel=0.012)
    b.box("marble", 3.18, 3.68, 0.92, 5.02, 4.52, 0.96, bevel=0.008)
    for (a0, a1) in ((3.32, 4.06), (4.14, 4.88)):
        b.box("be_blush", a0, 3.69, 0.24, a1, 3.7, 0.8, bevel=0)
        b.box("be_rosegold", a0, 3.685, 0.8, a1, 3.7, 0.815, bevel=0)
    for row in range(2):
        for k in range(8):
            x = 3.35 + k * 0.2
            m = BEAUTY[(k + row * 2) % len(BEAUTY)]
            b.cyl(m, x, 3.9 + row * 0.2, 0.96, 0.025, 0.1 + 0.03 * row, n=6)
    b.cyl("be_rosegold", 4.75, 4.3, 0.96, 0.08, 0.02, n=10)
    b.cyl("be_rosegold", 4.75, 4.3, 0.98, 0.01, 0.2, n=5)
    b.cyl("v2_mirror", 4.75, 4.29, 1.3, 0.14, 0.012, n=16, axis="y")
    b.cyl("be_rosegold", 4.75, 4.302, 1.3, 0.155, 0.006, n=16, axis="y")
    # cash counter at the front right
    b.box("paint_white", 6.3, 1.3, 0.0, 6.9, 2.9, 1.0, bevel=0.01)
    b.box("be_blush", 6.27, 1.35, 0.1, 6.3, 2.85, 0.9, bevel=0.006)
    b.box("marble", 6.24, 1.26, 1.0, 6.94, 2.94, 1.04, bevel=0.008)
    till(b, 6.66, 2.35, 1.04, rz=90)
    for k in range(3):
        b.box(("be_blush", "paint_white", "be_rose")[k], 6.4, 1.45 + k * 0.02, 1.04 + k * 0.06, 6.7, 1.75 - k * 0.02,
              1.1 + k * 0.06, bevel=0.006)
    with b.at(0.6, 0.8, 0):
        plant(b, h=1.3, pot_r=0.2, pot="paint_white", style="blades")
    for (x, y) in ((2.5, 2.0), (5.5, 2.0), (2.5, 5.4), (5.5, 5.4)):
        with b.at(x, y, 0):
            pendant(b, drop=0.75, ceiling=CEIL, shade="be_rosegold", bulb="EMIT_warm", style="globe", r=0.2)
    linear_light(b, 0.6, 7.4, 6.8)

    b.anchor("staff", 7.4, 2.1, 0, facing=-90, tag="counter")
    b.anchor("stand", 5.8, 2.1, 0, facing=90, tag="queue")
    for (x, y, f) in ((1.6, 6.9, 180), (6.4, 6.9, 180), (7.05, 5.3, 90), (4.1, 3.1, 180), (4.0, 6.2, 180)):
        b.anchor("browse", x, y, 0, facing=f, tag="shelf")


# =====================================================================
# Department store (16 tiles)
# =====================================================================
def _folded_stock(b, x0, x1, z, front_y, depth, rng, **_kw):
    """Stacks of folded knitwear on a shelf (front at front_y), one colour per stack."""
    x = x0 + 0.03
    w = 0.3
    while x + w <= x1 - 0.02:
        m = FASHION[rng.randrange(len(FASHION))]
        n = rng.randint(3, 6)
        b.box(m, x, front_y + 0.04, z, x + w, front_y + 0.04 + min(depth, 0.32), z + n * 0.055, bevel=0)
        for k in range(1, n):
            b.quad_y("dm_mannequin" if m in ("dm_navy", "screen_bezel", "dm_red") else "dm_camel", x + 0.02,
                     z + k * 0.055 - 0.003, x + w - 0.02, z + k * 0.055, front_y + 0.039)
        x += w + 0.05


def _home_stock(b, x0, x1, z, front_y, depth, rng, **_kw):
    """Homewares on a shelf (front at front_y): plate stacks, bowls, vases, candle jars."""
    x = x0 + 0.04
    yc = front_y + 0.04 + depth * 0.45
    while x < x1 - 0.14:
        kind = rng.randrange(4)
        m = HOME[rng.randrange(len(HOME))]
        if kind == 0:
            r = 0.12
            if x + 2 * r > x1 - 0.03:
                break
            b.cyl(m, x + r, yc, z, r, rng.uniform(0.06, 0.14), n=8)
            x += 2 * r + 0.07
        elif kind == 1:
            r = 0.1
            if x + 2 * r > x1 - 0.03:
                break
            b.cyl(m, x + r, yc, z, r * 0.55, 0.12, n=8, r2=r)
            x += 2 * r + 0.07
        elif kind == 2:
            r, h = 0.075, rng.uniform(0.25, 0.42)
            b.cyl(m, x + r, yc, z, r * 0.7, h * 0.7, n=6, r2=r)
            b.cyl(m, x + r, yc, z + h * 0.7, r, h * 0.3, n=6, r2=r * 0.45)
            x += 2 * r + 0.08
        else:
            for k in range(2):
                b.cyl(m, x + 0.05, yc, z, 0.05, 0.12 + 0.04 * k, n=6)
                x += 0.11
            x += 0.07


def _mannequin(b, x, y, z=0.0, rz=0.0, top="dm_red", bottom=None, body="dm_mannequin"):
    """Display mannequin on a pole stand facing -Y: an egg head, a dress (bottom=None)
    or a jacket over trousers."""
    with b.at(x, y, z, rz=rz):
        b.cyl("metal_black", 0, 0, 0, 0.18, 0.02, n=12, bevel=0.005)
        b.cyl("metal_black", 0, 0, 0.02, 0.012, 0.6, n=6)
        b.sphere(body, 0, 0, 1.66, 0.095, u=10, v=6, scale=(0.9, 1, 1.25))
        b.cyl(body, 0, 0, 1.46, 0.035, 0.12, n=8)
        b.sphere(top, 0, 0, 1.27, 0.17, u=12, v=7, scale=(1.1, 0.62, 1.32))
        for sx in (-1, 1):
            b.rod(top, (sx * 0.17, 0, 1.4), (sx * 0.22, 0.02, 1.08), 0.045, n=6)
            b.rod(body, (sx * 0.22, 0.02, 1.08), (sx * 0.2, -0.02, 0.86), 0.03, n=6)
        if bottom is None:
            b.cyl(top, 0, 0, 0.42, 0.3, 0.68, n=14, r2=0.14)
            b.cyl(body, 0, 0, 0.42, 0.2, 0.004, n=10)
        else:
            b.cyl(top, 0, 0, 0.88, 0.2, 0.26, n=12, r2=0.17)
            for sx in (-1, 1):
                b.cyl(bottom, sx * 0.08, 0, 0.06, 0.06, 0.86, n=8, r2=0.085)
                b.box("screen_bezel", sx * 0.08 - 0.05, -0.12, 0.0, sx * 0.08 + 0.05, 0.05, 0.06, bevel=0.015)


def _escalator(b, xb, y0, y1, ang=30.0, lead=1.0, under=1.3):
    """Decorative escalator along X rising toward +X from a landing at xb into the
    ceiling: brushed side cladding, glass balustrades with black handrails, steps."""
    t = math.tan(math.radians(ang))
    xs = xb + lead
    x_top = xs + (CEIL - 0.1) / t
    x_ut = xs + under + CEIL / t
    for (ya, yb_) in ((y0, y0 + 0.06), (y1 - 0.06, y1)):
        b.prism("metal_brushed", [(xb, 0.0), (xs, 0.0), (xs, 0.1), (xb, 0.1)], ya, yb_, axis="y", bevel=0)
        b.prism("metal_brushed", [(xs, 0.0), (xs + under, 0.0), (x_ut, CEIL), (x_top, CEIL), (xs, 0.1)], ya, yb_,
                axis="y", bevel=0)
    b.box("metal_black", xb, y0 + 0.06, 0.0, xs, y1 - 0.06, 0.1, bevel=0)
    for k in range(1, 6):
        x = xb + k * (xs - xb) / 6
        b.quad_z("metal_brushed", x - 0.01, y0 + 0.08, x + 0.01, y1 - 0.08, 0.1005)
    run = 0.4
    k = 0
    while True:
        ztop = 0.1 + (k + 1) * run * t
        if ztop > CEIL - 0.03:
            break
        x = xs + k * run
        b.box("metal_black", x, y0 + 0.07, max(0.0, ztop - 0.25), x + run, y1 - 0.07, ztop, bevel=0)
        b.quad_z("tactile_yellow", x + run - 0.03, y0 + 0.08, x + run, y1 - 0.08, ztop + 0.0005)
        k += 1
    x_b = xs + (CEIL - 0.12) / t
    x_c = xs + (CEIL - 1.05) / t
    for yy in (y0 + 0.07, y1 - 0.08):
        b.prism("GLASS_partition", [(xb + 0.15, 0.12), (xs, 0.12), (xs, 1.05), (xb + 0.15, 1.05)], yy, yy + 0.012,
                axis="y", bevel=0)
        b.prism("GLASS_partition", [(xs, 0.12), (x_b, CEIL), (x_c, CEIL), (xs, 1.05)], yy, yy + 0.012, axis="y",
                bevel=0)
        yr = yy + 0.006
        b.rod("metal_black", (xb + 0.15, yr, 1.07), (xs, yr, 1.07), 0.035, n=8)
        b.rod("metal_black", (xs, yr, 1.07), (x_c - 0.035 / t, yr, CEIL - 0.035), 0.035, n=8)
        b.rod("metal_black", (xb + 0.15, yr, 1.07), (xb + 0.05, yr, 0.9), 0.035, n=8)
        b.rod("metal_black", (xb + 0.05, yr, 0.9), (xb + 0.15, yr, 0.12), 0.035, n=8)
        b.sphere("metal_black", xb + 0.15, yr, 1.07, 0.035, u=8, v=4)
        b.sphere("metal_black", xb + 0.05, yr, 0.9, 0.035, u=8, v=4)


def _glass_counter(b, x0, x1, y0, y1, rng, h=1.0):
    """Cosmetics counter along X (front -Y): white base, gold kick and posts, a lit glass
    vitrine of bottles, a white top with testers and a round mirror."""
    zb = 0.55
    b.box("paint_white", x0, y0, 0.06, x1, y1, zb, bevel=0.01)
    b.box("gold", x0 + 0.02, y0 + 0.02, 0.0, x1 - 0.02, y1 - 0.02, 0.06, bevel=0)
    b.box("EMIT_v2_case", x0 + 0.03, y0 + 0.03, zb, x1 - 0.03, y1 - 0.03, zb + 0.01, bevel=0)
    b.box("GLASS_case", x0 + 0.03, y0, zb, x1 - 0.03, y0 + 0.01, h - 0.03, bevel=0)
    for x in (x0, x1 - 0.03):
        b.box("gold", x, y0, zb, x + 0.03, y1, h - 0.03, bevel=0)
    b.box("paint_white", x0 + 0.03, y1 - 0.03, zb, x1 - 0.03, y1, h - 0.03, bevel=0)
    b.box("paint_white", x0 - 0.01, y0 - 0.01, h - 0.03, x1 + 0.01, y1 + 0.01, h, bevel=0.006)
    x = x0 + 0.1
    i = 0
    while x < x1 - 0.12:
        m = BEAUTY[i % len(BEAUTY)]
        hh = (0.12, 0.17, 0.1, 0.15)[i % 4]
        b.cyl(m if m != "screen_bezel" else "be_rose", x, (y0 + y1) / 2, zb + 0.01, 0.035, hh, n=6)
        b.box("gold", x - 0.018, (y0 + y1) / 2 - 0.018, zb + 0.01 + hh, x + 0.018, (y0 + y1) / 2 + 0.018,
              zb + 0.05 + hh, bevel=0)
        x += 0.19
        i += 1
    b.box("paint_white", x0 + 0.2, y1 - 0.25, h, x1 - 0.2, y1 - 0.05, h + 0.08, bevel=0.006)
    x = x0 + 0.3
    i = 0
    while x < x1 - 0.3:
        b.cyl(BEAUTY[(i + 2) % len(BEAUTY)], x, y1 - 0.15, h + 0.08, 0.03, 0.12, n=6)
        x += 0.25
        i += 1
    b.cyl("gold", x1 - 0.15, y0 + 0.15, h, 0.06, 0.015, n=10)
    b.cyl("gold", x1 - 0.15, y0 + 0.15, h + 0.015, 0.008, 0.15, n=5)
    b.cyl("v2_mirror", x1 - 0.15, y0 + 0.145, h + 0.28, 0.12, 0.01, n=14, axis="y")


def _home_table(b, cx, cy, rng, w=1.6, d=0.9, h=0.75):
    """Homewares display table: plate stacks, bowls, vases and lit candles."""
    b.box("dm_camel", cx - w / 2, cy - d / 2, h - 0.04, cx + w / 2, cy + d / 2, h, bevel=0.01)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, y = cx + sx * (w / 2 - 0.08), cy + sy * (d / 2 - 0.08)
            b.box("dm_camel", x - 0.03, y - 0.03, 0.0, x + 0.03, y + 0.03, h - 0.04, bevel=0)
    b.box("dm_camel", cx - w / 2 + 0.1, cy - d / 2 + 0.1, 0.15, cx + w / 2 - 0.1, cy + d / 2 - 0.1, 0.18, bevel=0)
    b.cyl("ceramic", cx - 0.55, cy - 0.15, h, 0.13, 0.1, n=12)
    b.cyl("dm_sage", cx - 0.55, cy + 0.2, h, 0.12, 0.06, n=12)
    b.cyl("dm_sage", cx - 0.2, cy - 0.18, h, 0.06, 0.08, n=10, r2=0.12)
    b.cyl("dm_navy", cx + 0.05, cy + 0.2, h, 0.06, 0.25, n=8, r2=0.08)
    b.cyl("dm_navy", cx + 0.05, cy + 0.2, h + 0.25, 0.08, 0.1, n=8, r2=0.035)
    b.cyl("ceramic", cx + 0.3, cy + 0.22, h, 0.05, 0.36, n=8, r2=0.07)
    b.cyl("ceramic", cx + 0.3, cy + 0.22, h + 0.36, 0.07, 0.08, n=8, r2=0.03)
    for k in range(3):
        x = cx + 0.25 + k * 0.17
        b.cyl("paint_white", x, cy - 0.2, h, 0.045, 0.1 + 0.05 * k, n=8)
        b.ico("EMIT_warm", x, cy - 0.2, h + 0.12 + 0.05 * k, 0.012, subdiv=1, scale=(1, 1, 1.6))
    b.cyl("dm_camel", cx + 0.6, cy + 0.15, h, 0.14, 0.02, n=12)
    b.cyl(HOME[1], cx + 0.6, cy + 0.15, h + 0.02, 0.05, 0.12, n=8)


def _drum(b, x, y, drop, r=0.26, shade="dm_camel"):
    zb = CEIL - drop
    b.rod("metal_black", (x, y, zb + 0.2), (x, y, CEIL), 0.004, n=4, caps=False)
    b.cyl(shade, x, y, zb, r, 0.2, n=12, caps=False)
    b.cyl("EMIT_warm", x, y, zb + 0.02, r * 0.97, 0.01, n=12)


def department_store(b):
    """Department store (16 tiles): fashion, a cosmetics hall in front of a decorative
    escalator, homewares, rows of drum pendants."""
    W = 32.0
    rng = b.rng
    shell(b, W, floor="marble", wall="dm_wall", back="dm_champagne", ceiling="paint_white", skirting="dm_camel")
    b.alias.update({"walnut": "dm_camel", "oak": "dm_camel", "wood_dark": "dm_camel", "brass": "gold",
                    "metal_dark": "metal_black", "plastic_white": "paint_white", "metal_frame": "metal_black",
                    "prod_white": "paint_white"})
    # a terrazzo walkway along the room, gold pilasters between the departments
    b.box("terrazzo", WALL, 2.75, 0.0, W - WALL, 3.15, 0.0105, bevel=0)
    for x in (11.1, 21.2):
        b.box("gold", x - 0.06, BACK - 0.04, 0.0, x + 0.06, BACK, CEIL, bevel=0)

    # ---- fashion (x 0.1 .. 11)
    for (x0, x1) in ((0.45, 3.35), (3.75, 6.65), (7.05, 9.95)):
        b.box("dm_mannequin", x0 - 0.05, BACK - 0.012, 0.3, x1 + 0.05, BACK, 2.45, bevel=0)
        for zr in (2.25, 1.38):
            b.rod("metal_brushed", (x0, BACK - 0.27, zr), (x1, BACK - 0.27, zr), 0.014, n=6)
            for x in (x0 + 0.02, x1 - 0.02):
                b.rod("metal_brushed", (x, BACK - 0.012, zr), (x, BACK - 0.27, zr), 0.012, n=5)
        _hang_x(b, x0 + 0.04, x1 - 0.04, BACK - 0.27, 2.25, rng, FASHION, pitch=0.085, L=(0.55, 0.8), w=0.44)
        _hang_x(b, x0 + 0.04, x1 - 0.04, BACK - 0.27, 1.38, rng, FASHION, pitch=0.085, L=(0.5, 0.75), w=0.44)
    with b.at(WALL, 2.4, 0, rz=90):
        case(b, 3.0, 0.45, 2.0, (0.12, 0.6, 1.08, 1.56), rng, bays=3, frame="dm_camel", shelf="paint_white",
             panel="dm_mannequin", stock=_folded_stock)
    b.box("paint_white", 1.6, 1.0, 0.0, 5.2, 1.9, 0.18, bevel=0.02)
    b.box("gold", 1.6, 0.995, 0.02, 5.2, 1.0, 0.16, bevel=0)
    _mannequin(b, 2.2, 1.45, 0.18, top="dm_red")
    _mannequin(b, 3.4, 1.45, 0.18, top="dm_camel", bottom="dm_navy")
    _mannequin(b, 4.6, 1.45, 0.18, top="dm_sage")
    for (x0, x1) in ((1.2, 3.4), (5.0, 7.2)):
        _rail_stand(b, x0, x1, 4.0)
        _hang_x(b, x0 + 0.04, x1 - 0.04, 4.0, 1.45, rng, FASHION, L=(0.6, 0.95))
    b.box("dm_camel", 8.4, 4.9, 0.0, 10.4, 5.5, 0.96, bevel=0.01)
    b.box("paint_white", 8.36, 4.86, 0.96, 10.44, 5.54, 1.0, bevel=0.008)
    _till(b, 9.4, 5.25, 1.0)
    b.box("dm_red", 9.85, 5.0, 1.0, 10.2, 5.3, 1.25, bevel=0.01)
    b.rod("screen_bezel", (9.92, 5.15, 1.25), (10.13, 5.15, 1.25), 0.008, n=4)

    # ---- cosmetics hall in front of the escalator (x 11 .. 21)
    _escalator(b, 11.6, 6.25, 7.35)
    b.quad_z("dm_void", 16.8, 6.05, 20.6, 7.55, CEIL - 0.002, facing=-1)
    for (a0, b0, a1, b1) in ((16.8, 6.0, 20.6, 6.05), (16.8, 7.55, 20.6, 7.6), (16.75, 6.0, 16.8, 7.6),
                             (20.6, 6.0, 20.65, 7.6)):
        b.box("metal_brushed", a0, b0, CEIL - 0.06, a1, b1, CEIL, bevel=0)
    _glass_counter(b, 12.2, 15.2, 3.4, 4.0, rng)
    _glass_counter(b, 16.2, 19.2, 3.4, 4.0, rng)
    b.cyl("paint_white", 15.7, 3.7, 0.0, 0.3, 0.9, n=16)
    b.cyl("gold", 15.7, 3.7, 0.9, 0.32, 0.03, n=16)
    b.box("GLASS_case", 15.55, 3.62, 0.93, 15.85, 3.78, 1.33, bevel=0.03)
    b.box("dm_red", 15.58, 3.65, 0.95, 15.82, 3.75, 1.2, bevel=0.02)
    b.cyl("gold", 15.7, 3.7, 1.33, 0.05, 0.1, n=10)
    _till(b, 13.7, 3.85, 1.08)

    # ---- homewares (x 21 .. 31.9)
    for x0 in (21.6, 24.9, 28.2):
        with b.at(x0, BACK, 0):
            case(b, 3.1, 0.45, 2.0, (0.12, 0.72, 1.34), rng, bays=2, frame="dm_camel", shelf="paint_white",
                 panel="dm_wall", stock=_home_stock)
    for (cx, cy) in ((22.8, 3.6), (25.9, 4.4), (28.6, 3.6)):
        _home_table(b, cx, cy, rng)
    b.box("paint_white", 30.4, 4.5, 0.0, 31.75, 6.1, 0.15, bevel=0.02)
    for (lx, ly, hgt, m) in ((30.75, 4.85, 1.55, "dm_camel"), (31.4, 5.3, 1.35, "paint_white"),
                             (30.85, 5.75, 1.7, "dm_sage")):
        b.cyl("metal_black", lx, ly, 0.15, 0.14, 0.02, n=12)
        b.cyl("gold", lx, ly, 0.17, 0.012, hgt - 0.2, n=6)
        b.cyl("EMIT_warm", lx, ly, 0.15 + hgt - 0.12, 0.17, 0.02, n=12)
        b.cyl(m, lx, ly, 0.15 + hgt - 0.12, 0.2, 0.26, n=12, r2=0.14, caps=False)
    b.box("dm_camel", 30.0, 1.4, 0.0, 30.6, 3.0, 0.96, bevel=0.01)
    b.box("paint_white", 29.96, 1.36, 0.96, 30.64, 3.04, 1.0, bevel=0.008)
    till(b, 30.4, 2.4, 1.0, rz=90)
    b.box("dm_camel", 30.15, 1.55, 1.0, 30.45, 1.85, 1.2, bevel=0.01)

    for x in (1.6 + 3.2 * k for k in range(10)):
        _drum(b, x, 2.2, 0.7)
        if not 11.5 < x < 21.0:
            _drum(b, x, 5.6, 0.7)
    for x in (12.6, 15.7, 18.8):
        downlight(b, x, 2.2, z=CEIL)
    with b.at(11.0, 0.8, 0):
        plant(b, h=1.6, pot_r=0.24, pot="paint_white", style="ficus")
    with b.at(21.2, 0.8, 0):
        plant(b, h=1.6, pot_r=0.24, pot="paint_white", style="ficus")

    b.anchor("staff", 9.4, 6.1, 0, facing=0, tag="counter")
    b.anchor("staff", 13.7, 4.6, 0, facing=0, tag="counter")
    b.anchor("staff", 31.1, 2.2, 0, facing=-90, tag="counter")
    b.anchor("stand", 9.4, 4.3, 0, facing=180, tag="queue")
    b.anchor("stand", 13.7, 2.8, 0, facing=180, tag="queue")
    b.anchor("stand", 29.45, 2.2, 0, facing=90, tag="queue")
    for (x, y, f) in ((2.0, 6.85, 160), (5.2, 6.85, 200), (8.1, 6.85, 160), (2.3, 3.3, 200), (6.1, 3.3, 160),
                      (0.9, 3.4, -90), (0.9, 4.7, -90), (17.0, 2.8, 180), (18.6, 2.8, 180), (22.6, 6.85, 180),
                      (26.4, 6.85, 180), (29.7, 6.85, 180), (22.8, 2.6, 180), (25.9, 3.4, 180), (28.6, 2.6, 180)):
        b.anchor("browse", x, y, 0, facing=f, tag="shelf")
