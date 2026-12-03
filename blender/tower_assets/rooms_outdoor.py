"""Milestone 8 outdoor rooms: pocket park, market stalls, terrace cafe, terrace
garden, rooftop pool, open-air cinema.

Same frame as rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back from
the open front, z in [0, 3.7]. These rooms are open to the sky: no ceiling, no back
or side walls and no painted backdrop, so the game's sky, weather and skyline show
through behind and above them. Their edges stay low (1.1 m at most): a hedge,
parapet or glass balustrade along the back (y 7.6 - 8) and planters or glass returns
at the side ends. The upper-floor ones (terraces, rooftops) also get a slim glass
balustrade along the front edge (y 0.07 - 0.13, 1.02 m tall); the street-level
plazas don't, people walk in from the pavement. Something in each room (lamp posts,
masts, pergola slats, a roof ridge, the screen's truss towers) tops out at exactly
3.7 m so the size check sees the full height.

    pocket_park     (6 tiles, street level) paving and a lawn with a picnic rug, three
                    small trees, flower beds, two three-seat benches, two lamp posts
                    with a string of lights between them, a drinking fountain, a
                    bike rack with a bicycle
    market_stalls   (6 tiles, street level) three stalls with striped awnings on poles
                    (fruit & veg, flowers, crafts), crates, potted trees, bunting
                    between two masts at the front corners
    terrace_cafe    (6 tiles, upper floor) timber deck, six bistro tables with three
                    chairs each (the back row under parasols), a coffee cart with an
                    espresso machine on the left, planters, festoon lights on four
                    corner posts
    terrace_garden  (6 tiles, upper floor) raised corten planters with two small trees
                    and a built-in bench, a decking path along the front, a slatted
                    pergola (no roof panel) over two sun loungers on the right
    rooftop_pool    (14 tiles, rooftop) a raised pool across the middle with a clear
                    front: the water is a GLASS_ volume so swimmers' legs show through
                    it. Pool floor top 0.12, water surface 0.87, coping 0.95. Behind
                    it a raised teak sun deck flush with the coping (top 0.95, steps
                    at both ends) with eight loungers (pad top 1.45) under four
                    parasols; a thatched cabana bar at the right end, a lifeguard
                    chair at the left end
    open_air_cinema (16 tiles, rooftop) a big screen on two truss towers at the LEFT
                    end, facing +X but turned 20 deg toward the camera; six rows of
                    bean bags and deck chairs facing it (-X), a projector booth behind
                    the seats, a popcorn cart, a marquee sign and festoon lights
                    criss-crossing on posts

Anchor tags (the game reads them, see src/render/roomlife.ts):
    pocket_park      seat bench, seat lawn (on the grass or the picnic rug, hips at
                     about 0.05 - 0.07), stand stroll
    market_stalls    browse stall (in front of each stall), staff stall (behind it)
    terrace_cafe     seat table, stand queue (at the cart), staff counter
    terrace_garden   stand stroll, seat bench, seat lounger (perched on the front edge
                     of a lounger, facing the camera; the backrests are at the outer ends)
    rooftop_pool     stand swim (feet on the pool floor 0.75 below the water surface),
                     seat lounger (as above), stand bar, staff bar, staff lifeguard
                     (standing on the chair's platform at 1.3 m, facing the pool)
    open_air_cinema  seat cinema (all facing -X, the screen), stand snacks (queue,
                     front first), staff snacks, staff projector
"""

import math

from . import materials
from .props import HIP_SIDE_CHAIR, plant, round_table, side_chair
from .rooms import D, H, ROOM_ALIAS
from .rooms_destinations import _bed, _garden_bench, _tree
from .rooms_leisure import _string_lights  # also registers deck_teak and fabric_outdoor

R = materials.register

# --- palette ----------------------------------------------------------------------
R("od_paving", "#C8BFAF", 0.8)          # warm sandstone pavers
R("od_joint", "#8E877B", 0.9)
R("od_cobble", "#A39A8C", 0.85)
R("od_lawn", "#6E9B45", 0.95)
R("od_hedge", "#3E6A36", 0.85)
R("od_planter", "#4A4541", 0.6)          # charcoal composite planters
R("od_corten", "#8C4F2E", 0.8)           # weathered steel planters
R("od_turf", "#5E9443", 0.95)            # artificial grass
R("od_cream", "#F1E8D6", 0.9)            # awning / parasol / canvas cream
R("od_red", "#C8463A", 0.85)
R("od_green", "#3E8C5E", 0.85)
R("od_blue", "#2F6EA8", 0.85)
R("od_coral", "#E8705A", 0.85)
R("od_aqua", "#3BB3C8", 0.8)
R("od_orange", "#E58A2C", 0.5)
R("od_brick", "#A65B44", 0.85)
R("od_cart", "#2E6A5E", 0.45)            # painted coffee cart
R("od_tile_ext", "#E8EDEC", 0.25)        # pool walls outside
R("od_pool_tile", "#63C7E3", 0.2)        # pool lining
R("od_pool_line", "#1D5C86", 0.3)        # waterline band, lane marks
R("GLASS_od_water", "#3EADE0", 0.05, alpha=0.4)
R("EMIT_od_pool", "#C2F4FF", 0.3, emit="#55E4FF", strength=3.5)   # underwater lights
R("od_thatch", "#C49A5A", 1.0)

# rooms.py's aliases, but outdoor trees keep real bark
OD_ALIAS = {k: v for k, v in ROOM_ALIAS.items() if k != "bark"}
RAIL_H = 1.02          # glass balustrades (front edge, side returns, rooftop backs)
SMOOTH = {"od_hedge"}


def _setup(b, extra=None):
    b.alias.update(OD_ALIAS)
    if extra:
        b.alias.update(extra)
    b.smooth_mats |= SMOOTH


# =====================================================================
# shared pieces
# =====================================================================
def _paving(b, x0, x1, y0, y1, mat="od_paving", joint="od_joint", step=0.8, top=0.01):
    """Paved floor slab with joint lines (flat quads 2 mm above the top)."""
    b.box(mat, x0, y0, 0.0, x1, y1, top, bevel=0)
    if not joint:
        return
    z = top + 0.002
    n = max(1, round((x1 - x0) / step))
    for i in range(1, n):
        x = x0 + i * (x1 - x0) / n
        b.quad_z(joint, x - 0.01, y0, x + 0.01, y1, z)
    n = max(1, round((y1 - y0) / step))
    for j in range(1, n):
        y = y0 + j * (y1 - y0) / n
        b.quad_z(joint, x0, y - 0.01, x1, y + 0.01, z)


def _decking(b, x0, x1, y0, y1, z0=0.0, t=0.02, pitch=0.3, mat="deck_teak", seam="wood_dark"):
    """Timber deck; boards run front to back (seams at constant x read well head-on)."""
    b.box(mat, x0, y0, z0, x1, y1, z0 + t, bevel=0)
    n = max(1, round((x1 - x0) / pitch))
    z = z0 + t + 0.002
    for i in range(1, n):
        x = x0 + i * (x1 - x0) / n
        b.quad_z(seam, x - 0.008, y0, x + 0.008, y1, z)


def _glass_rail(b, a0, a1, c, along="x", h=RAIL_H, step=1.6):
    """Glass balustrade from a0 to a1 along `along`, centred at c on the other axis:
    slim posts, a 12 mm pane and a brushed handrail on top (h tall)."""
    def B(mat, s0, s1, t0, t1, z0, z1, bevel=0.0):
        if along == "x":
            b.box(mat, s0, t0, z0, s1, t1, z1, bevel=bevel)
        else:
            b.box(mat, t0, s0, z0, t1, s1, z1, bevel=bevel)
    B("GLASS_rail", a0, a1, c - 0.006, c + 0.006, 0.05, h - 0.05)
    n = max(1, round((a1 - a0) / step))
    for i in range(n + 1):
        s = min(max(a0 + i * (a1 - a0) / n, a0 + 0.02), a1 - 0.02)
        B("metal_black", s - 0.02, s + 0.02, c - 0.025, c + 0.025, 0.0, h - 0.05)
    B("metal_brushed", a0, a1, c - 0.03, c + 0.03, h - 0.05, h, bevel=0.01)


def _hedge_wall(b, x0, x1, y0=7.6, y1=D, wall_h=0.42, wall="stone_warm", hedge="od_hedge", top=1.0):
    """Low wall along the back with a clipped hedge on it (top about `top` + 0.02)."""
    b.box(wall, x0, y0, 0.0, x1, y1, wall_h, bevel=0.02)
    b.box(hedge, x0 + 0.04, y0 + 0.05, wall_h, x1 - 0.04, y1 - 0.05, top - 0.1, bevel=0.06, seg=2)
    rng = b.rng
    n = max(2, int((x1 - x0) / 0.7))
    for i in range(n):
        x = x0 + 0.5 + i * (x1 - x0 - 1.0) / (n - 1) + rng.uniform(-0.03, 0.03)
        b.ico(hedge, x, (y0 + y1) / 2, top - 0.12, 0.3, subdiv=1, jitter=0.1,
              scale=(1.25, 0.55, 0.42), rng=rng)


def _planter(b, x0, y0, x1, y1, h=0.5, box="od_planter", leaves=("plant", "leaves_dark"),
             flowers=(), r=None, bevel=0.02):
    """Planter box with shrubs kept inside its footprint (top about h + 1.4 r)."""
    b.box(box, x0, y0, 0.0, x1, y1, h, bevel=bevel)
    b.box("soil", x0 + 0.04, y0 + 0.04, h, x1 - 0.04, y1 - 0.04, h + 0.01, bevel=0)
    along_x = (x1 - x0) >= (y1 - y0)
    short, L = sorted((x1 - x0, y1 - y0))
    r = r or min(0.3, short * 0.4)
    n = max(1, int(L / (r * 1.7)))
    rng = b.rng
    for i in range(n):
        t = (i + 0.5) / n
        cx = x0 + t * (x1 - x0) if along_x else (x0 + x1) / 2
        cy = (y0 + y1) / 2 if along_x else y0 + t * (y1 - y0)
        rr = r * rng.uniform(0.85, 1.0)
        b.ico(leaves[i % len(leaves)], cx, cy, h + rr * 0.45, rr, subdiv=1, jitter=0.12,
              scale=(1.0, 1.0, 0.85), rng=rng)
        if flowers and i % 2 == 0:
            m = flowers[(i // 2) % len(flowers)]
            for k in range(3):
                a = 2 * math.pi * k / 3 + rng.uniform(0, 1)
                b.ico(m, cx + 0.45 * rr * math.cos(a), cy + 0.45 * rr * math.sin(a), h + rr * 1.1, 0.05, subdiv=1)


def _lamp_post(b, x, y, top=H):
    """Park lantern on a slim post; the finial tip is exactly at `top`."""
    b.cyl("metal_black", x, y, 0.0, 0.13, 0.08, n=10, bevel=0.01)
    b.cyl("metal_black", x, y, 0.08, 0.06, 0.5, n=8, r2=0.045)
    z = top - 0.55
    b.cyl("metal_black", x, y, 0.58, 0.04, z - 0.58, n=8, r2=0.032)
    b.cyl("metal_black", x, y, z, 0.05, 0.05, n=8, r2=0.1)
    b.cyl("EMIT_lamp", x, y, z + 0.05, 0.085, 0.3, n=8, r2=0.11)
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        b.rod("metal_black", (x + 0.09 * math.cos(a), y + 0.09 * math.sin(a), z + 0.05),
              (x + 0.115 * math.cos(a), y + 0.115 * math.sin(a), z + 0.35), 0.008, n=4)
    b.cyl("metal_black", x, y, z + 0.35, 0.15, 0.1, n=8, r2=0.04)
    b.cyl("metal_black", x, y, z + 0.45, 0.018, 0.1, n=6)


def _post(b, x, y, top, mat="wood_dark", s=0.07, lamp=False):
    """Square festoon post with a cap; its top is exactly `top`."""
    b.box("concrete_dark", x - 0.14, y - 0.14, 0.0, x + 0.14, y + 0.14, 0.12, bevel=0.015)
    b.box(mat, x - s / 2, y - s / 2, 0.12, x + s / 2, y + s / 2, top - 0.04, bevel=0.008, axes="z")
    b.box("metal_black", x - s / 2 - 0.01, y - s / 2 - 0.01, top - 0.04, x + s / 2 + 0.01, y + s / 2 + 0.01, top,
          bevel=0.006)
    if lamp:
        b.ico("EMIT_warm", x, y - s / 2 - 0.05, top - 0.25, 0.05, subdiv=1)


def _parasol(b, x, y, r=1.2, h=2.55, mats=("od_cream", "fabric_terracotta"), pole="oak", z0=0.0, n=8, base=True):
    """Market parasol with alternating panels; canopy rim at h - 0.32, apex at h."""
    if base:
        b.cyl("concrete_dark", x, y, z0, 0.22, 0.06, n=10, bevel=0.01)
    b.cyl(pole, x, y, z0, 0.024, h - z0 + 0.06, n=6)
    rim = h - 0.32
    apex = (x, y, h)
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p0 = (x + r * math.cos(a0), y + r * math.sin(a0), rim)
        p1 = (x + r * math.cos(a1), y + r * math.sin(a1), rim)
        m = mats[i % len(mats)]
        b.poly(m, [p0, p1, apex])           # top
        b.poly(m, [p1, p0, apex])           # underside
        # short valance flap under the rim edge, both faces
        q0 = (p0[0], p0[1], rim - 0.09)
        q1 = (p1[0], p1[1], rim - 0.09)
        b.poly(m, [q0, q1, p1, p0])
        b.poly(m, [q1, q0, p0, p1])
    b.ico(pole, x, y, h + 0.03, 0.04, subdiv=1)


def _torus(b, mats, R_, r, nu=14, nv=6, band=2):
    """Ring around local Z at the origin; `mats` alternate every `band` segments."""
    rings = []
    for i in range(nu + 1):
        a = 2 * math.pi * (i % nu) / nu
        rings.append([((R_ + r * math.cos(2 * math.pi * j / nv)) * math.cos(a),
                       (R_ + r * math.cos(2 * math.pi * j / nv)) * math.sin(a),
                       r * math.sin(2 * math.pi * j / nv)) for j in range(nv)])
    b.loft_multi(rings, lambda i, j: mats[(i // band) % len(mats)])


# --- sun lounger --------------------------------------------------------------------
LOUNGER_L, LOUNGER_W, LOUNGER_Z = 1.9, 0.66, 0.36   # mattress top at LOUNGER_Z (default)
# Sitters perch sideways on the front edge near the foot end, at (LOUNGER_HX, LOUNGER_HY, top).
# On a raised deck the mattress must be >= 0.47 above it: verify assumes the floor is 0.47
# below a seated hip and tests the shins from 3 cm above that.
LOUNGER_HX, LOUNGER_HY = -0.4, -0.06


def _lounger(b, frame="paint_white", pad="fabric_outdoor", towel=None, top=LOUNGER_Z):
    """Sun lounger along local X, backrest raised at +X, foot end at -X; front -Y,
    mattress top at `top`. The sitter (facing -Y) perches sideways on the flat part,
    so the upright seated pose works; their shins hang clear of the front edge."""
    L, Wd = LOUNGER_L, LOUNGER_W
    xb = L / 2 - 0.6                     # where the backrest hinges up
    zb = top - 0.1                       # top of the slat bed
    for sy in (-1, 1):                   # side rails
        ya, yb = sorted((sy * Wd / 2, sy * (Wd / 2 - 0.035)))
        b.box(frame, -L / 2, ya, zb - 0.06, L / 2 - 0.05, yb, zb + 0.01, bevel=0.012)
    for sx in (-1, 1):                   # legs (wheels at the backrest end)
        x = sx * (L / 2 - 0.12)
        for sy in (-1, 1):
            y = sy * (Wd / 2 - 0.05)
            if sx > 0:
                b.cyl("metal_black", x, y - 0.02, 0.07, 0.07, 0.04, n=10, axis="y")
                b.box(frame, x - 0.025, y - 0.025, 0.1, x + 0.025, y + 0.025, zb - 0.04, bevel=0.006)
            else:
                b.box(frame, x - 0.025, y - 0.025, 0.0, x + 0.025, y + 0.025, zb - 0.04, bevel=0.006)
    b.box(frame, -L / 2 + 0.05, -Wd / 2 + 0.03, zb - 0.06, xb, Wd / 2 - 0.03, zb, bevel=0.01)     # slat bed
    b.box(pad, -L / 2 + 0.02, -Wd / 2 + 0.03, zb, xb, Wd / 2 - 0.03, top, bevel=0.03, seg=2)
    with b.at(xb, 0, zb, ry=-38):
        b.box(frame, 0.0, -Wd / 2 + 0.03, -0.05, 0.75, Wd / 2 - 0.03, 0.0, bevel=0.01)
        b.box(pad, 0.0, -Wd / 2 + 0.03, 0.0, 0.75, Wd / 2 - 0.03, 0.09, bevel=0.03, seg=2)
        if towel:
            b.box(towel, 0.05, -Wd / 2 + 0.08, 0.09, 0.72, Wd / 2 - 0.08, 0.1, bevel=0.004)
    if towel:   # folded end of the towel lying on the flat part, clear of the sitter
        b.box(towel, -0.05, -Wd / 2 + 0.08, top, xb, Wd / 2 - 0.08, top + 0.012, bevel=0.004)


def _place_lounger(b, x, y, z=0.0, backrest=1, tag="lounger", top=LOUNGER_Z, **kw):
    """Lounger centred at (x, y); backrest toward +X (backrest=1) or -X (-1, mirrored)."""
    with b.at(x, y, z, s=(backrest, 1, 1)):
        _lounger(b, top=top, **kw)
        b.anchor("seat", LOUNGER_HX, LOUNGER_HY, top, tag=tag)


# =====================================================================
# Pocket park (6 tiles, street level)
# =====================================================================
LAWN = (3.6, 4.2, 8.8, 7.25)        # x0, y0, x1, y1 (top 0.05)
RUG = (4.7, 4.75, 6.5, 6.15)        # picnic rug set into the lawn (top 0.07)


def _fountain(b, x, y):
    """Drinking fountain: stone pedestal with a basin and a spout."""
    b.box("stone_warm", x - 0.22, y - 0.22, 0.0, x + 0.22, y + 0.22, 0.08, bevel=0.012)
    b.cyl("stone_warm", x, y, 0.08, 0.13, 0.7, n=10, r2=0.1)
    b.cyl("stone_warm", x, y, 0.78, 0.17, 0.14, n=14, r2=0.26, bevel=0.012)
    b.cyl("metal_brushed", x, y, 0.905, 0.2, 0.01, n=14)
    b.cyl("metal_brushed", x, y, 0.9, 0.025, 0.1, n=6)
    b.rod("metal_brushed", (x, y, 1.0), (x - 0.07, y, 1.04), 0.012, n=5)


def _bicycle(b, frame="od_red"):
    """Upright city bike along local X (front wheel +X), wheels in the XZ plane."""
    for x in (-0.52, 0.52):
        with b.at(x, 0, 0.33, rx=90):
            _torus(b, ("rubber",), 0.32, 0.022, nu=16, nv=4, band=16)
        b.cyl("metal_brushed", x, -0.03, 0.33, 0.03, 0.06, n=6, axis="y")
        for k in range(4):
            a = math.pi * k / 4
            b.rod("metal_brushed", (x - 0.3 * math.cos(a), 0, 0.33 - 0.3 * math.sin(a)),
                  (x + 0.3 * math.cos(a), 0, 0.33 + 0.3 * math.sin(a)), 0.004, n=3, caps=False)
    rear, bb, seat, head0, head1, front = ((-0.52, 0, 0.33), (-0.05, 0, 0.3), (-0.2, 0, 0.78),
                                           (0.36, 0, 0.7), (0.39, 0, 0.82), (0.52, 0, 0.33))
    for p, q in ((rear, bb), (bb, seat), (seat, rear), (bb, head0), (seat, head1), (head0, head1), (head0, front)):
        b.rod(frame, p, q, 0.02, n=6)
    b.rod("metal_black", (-0.2, 0, 0.78), (-0.22, 0, 0.86), 0.012, n=5)
    b.box("metal_black", -0.33, -0.07, 0.86, -0.12, 0.07, 0.9, bevel=0.015)
    b.rod("metal_black", (0.39, 0, 0.82), (0.34, 0, 0.98), 0.014, n=5)
    b.rod("metal_black", (0.34, -0.25, 0.98), (0.34, 0.25, 0.98), 0.014, n=5)
    b.box("oak", 0.45, -0.12, 0.62, 0.72, 0.12, 0.8, bevel=0.015)       # front basket
    b.box("od_red", 0.52, 0.0, 0.79, 0.62, 0.08, 0.86, bevel=0.01)


def pocket_park(b):
    W = 12.0
    _setup(b)
    _paving(b, 0.0, W, 0.0, D, step=0.8)
    # lawn as four strips around the picnic rug (no grass under the rug, so sitters' legs clear it)
    lx0, ly0, lx1, ly1 = LAWN
    rx0, ry0, rx1, ry1 = RUG
    for (x0, y0, x1, y1) in ((lx0, ly0, lx1, ry0), (lx0, ry1, lx1, ly1), (lx0, ry0, rx0, ry1), (rx1, ry0, lx1, ry1)):
        b.box("od_lawn", x0, y0, 0.0, x1, y1, 0.05, bevel=0)
    b.box("stone_warm", lx0 - 0.08, ly0 - 0.08, 0.0, lx1 + 0.08, ly0, 0.06, bevel=0.01)   # front kerb
    # picnic rug: cream base with red checks (flat quads, no edges to trip the legs), basket
    b.box("od_cream", rx0, ry0, 0.0, rx1, ry1, 0.068, bevel=0)
    for i in range(4):
        for j in range(3):
            if (i + j) % 2 == 0:
                x0 = rx0 + i * (rx1 - rx0) / 4
                y0 = ry0 + j * (ry1 - ry0) / 3
                b.quad_z("od_red", x0, y0, x0 + (rx1 - rx0) / 4, y0 + (ry1 - ry0) / 3, 0.0695)
    b.box("oak", 5.47, 4.88, 0.068, 5.77, 5.08, 0.25, bevel=0.02)
    b.box("od_red", 5.45, 4.86, 0.25, 5.79, 5.1, 0.27, bevel=0.01)
    b.rod("wood_dark", (5.5, 4.98, 0.27), (5.62, 4.98, 0.38), 0.012, n=5)
    b.rod("wood_dark", (5.62, 4.98, 0.38), (5.74, 4.98, 0.27), 0.012, n=5)

    # trees: two in tree pits on the paving, a smaller one on the lawn
    for (x, y) in ((1.8, 6.4), (10.3, 6.3)):
        b.box("metal_black", x - 0.5, y - 0.5, 0.0, x + 0.5, y + 0.5, 0.018, bevel=0)
        for k in range(1, 5):
            b.quad_z("od_joint", x - 0.45, y - 0.5 + k * 0.2 - 0.01, x + 0.45, y - 0.5 + k * 0.2 + 0.01, 0.019)
    _tree(b, 1.8, 6.4, h=3.25, r=0.95, leaf="leaves", leaf2="leaves_dark")
    _tree(b, 10.3, 6.3, h=3.3, r=1.0, leaf="leaves_dark", leaf2="leaves")
    _tree(b, 7.9, 6.65, h=2.85, r=0.78, leaf="leaves", leaf2="leaves_dark")
    # flower beds behind the benches, planters at the back of the side ends, bollards in front
    rng = b.rng
    _bed(b, 0.6, 4.3, 3.2, 4.85, h=0.35, edge="stone_warm", rng=rng)
    _bed(b, 9.0, 4.3, 11.4, 4.85, h=0.35, edge="stone_warm", rng=rng)
    _planter(b, 0.05, 5.2, 0.5, 7.55, h=0.45, box="stone_warm", flowers=("prod_pink", "prod_yellow"))
    _planter(b, 11.5, 5.2, 11.95, 7.55, h=0.45, box="stone_warm", flowers=("prod_white", "prod_pink"))
    for x in (0.28, 11.72):
        for y in ((2.1, 3.3) if x < 1 else (0.9, 2.1, 3.3)):
            b.cyl("metal_black", x, y, 0.0, 0.08, 0.8, n=10, bevel=0.02)
            b.cyl("metal_brushed", x, y, 0.62, 0.082, 0.05, n=10)
    _hedge_wall(b, 0.0, W)

    # benches facing the camera, three sitters each
    for bx in (1.9, 10.1):
        with b.at(bx, 3.55, 0):
            _garden_bench(b, w=2.0)
            for dx in (-0.62, 0.0, 0.62):
                b.anchor("seat", dx, 0.04, 0.45, tag="bench")
    # lamp posts (they set the 3.7 m height) with a string of lights over the lawn's front
    _lamp_post(b, 3.45, 3.45)
    _lamp_post(b, 8.75, 3.45)
    _string_lights(b, (3.45, 3.45, 3.05), (8.75, 3.45, 3.05), sag=0.45, spans=1, bulbs_per_span=14)
    _fountain(b, 11.15, 1.5)
    for x in (1.0, 2.0):   # hoop rack with a bike
        b.rod("metal_brushed", (x - 0.28, 0.72, 0.0), (x - 0.28, 0.72, 0.72), 0.022, n=6)
        b.rod("metal_brushed", (x + 0.28, 0.72, 0.0), (x + 0.28, 0.72, 0.72), 0.022, n=6)
        b.rod("metal_brushed", (x - 0.28, 0.72, 0.72), (x + 0.28, 0.72, 0.72), 0.022, n=6)
    with b.at(1.55, 0.55, 0):
        _bicycle(b)

    # people: two on the rug, one on the grass, strollers on the paving
    b.anchor("seat", 5.25, 5.8, 0.07, facing=15, tag="lawn")
    b.anchor("seat", 6.0, 5.8, 0.07, facing=-15, tag="lawn")
    b.anchor("seat", 7.3, 5.45, 0.05, facing=-25, tag="lawn")
    for (x, y, f) in ((1.3, 1.5, 90), (3.7, 2.3, -90), (6.1, 1.4, 90), (8.4, 2.4, 180), (10.4, 1.5, 90)):
        b.anchor("stand", x, y, 0.0, facing=f, tag="stroll")


# =====================================================================
# Market stalls (6 tiles, street level)
# =====================================================================
STALL_HW = 1.45                          # poles at cx +- STALL_HW
TABLE_Y0, TABLE_Y1, TABLE_Z = 3.2, 3.95, 0.82
AWN_Y0, AWN_Z0, AWN_Y1, AWN_Z1 = 2.75, 2.35, 5.85, 2.85   # canopy: low at the front, high at the back


def _awn_z(y):
    return AWN_Z0 + (y - AWN_Y0) * (AWN_Z1 - AWN_Z0) / (AWN_Y1 - AWN_Y0)


def _crate(b, x0, y0, z0, w=0.5, d=0.38, h=0.28, mat="oak"):
    """Slatted crate (solid box with darker slat gaps on the front)."""
    b.box(mat, x0, y0, z0, x0 + w, y0 + d, z0 + h, bevel=0.012)
    b.box("wood_dark", x0 + 0.02, y0 - 0.002, z0 + h * 0.45, x0 + w - 0.02, y0, z0 + h * 0.55, bevel=0)


def _awning(b, cx, colour, sign):
    """Four poles, a striped canopy sloping down to the front with a scalloped
    valance, a sign board standing on its front edge and three hanging bulbs."""
    for sx in (-1, 1):
        x = cx + sx * STALL_HW
        for y in (AWN_Y0 + 0.15, AWN_Y1 - 0.15):
            b.box("wood_dark", x - 0.04, y - 0.04, 0.0, x + 0.04, y + 0.04, _awn_z(y), bevel=0.008, axes="z")
    n = 10
    xa0, xa1 = cx - STALL_HW - 0.15, cx + STALL_HW + 0.15
    sw = (xa1 - xa0) / n
    for i in range(n):
        m = colour if i % 2 == 0 else "od_cream"
        x0, x1 = xa0 + i * sw, xa0 + (i + 1) * sw
        b.prism(m, [(AWN_Y0, AWN_Z0), (AWN_Y1, AWN_Z1), (AWN_Y1, AWN_Z1 + 0.03), (AWN_Y0, AWN_Z0 + 0.03)],
                x0, x1, axis="x", bevel=0)
        xm, hw = (x0 + x1) / 2, sw / 2
        zt, zb = AWN_Z0 + 0.03, AWN_Z0 - 0.16
        pts = [(x0, zt), (x1, zt), (x1, zb)]
        pts += [(xm + hw * math.cos(t), zb + 0.09 * math.sin(t)) for t in (-0.6, -1.5708, -2.54)]
        pts += [(x0, zb)]
        b.prism(m, pts, AWN_Y0 - 0.02, AWN_Y0, axis="y", bevel=0)
    # sign board on the front edge, against the sky
    b.box("wood_dark", cx - 0.75, AWN_Y0 + 0.02, AWN_Z0 + 0.03, cx + 0.75, AWN_Y0 + 0.06, AWN_Z0 + 0.42, bevel=0.01)
    b.box("od_cream", cx - 0.7, AWN_Y0 + 0.015, AWN_Z0 + 0.07, cx + 0.7, AWN_Y0 + 0.02, AWN_Z0 + 0.38, bevel=0)
    b.text(colour, sign, cx, AWN_Y0 + 0.014, AWN_Z0 + 0.225, 0.2, res=1)
    for dx in (-0.8, 0.0, 0.8):
        y = AWN_Y0 + 0.35
        b.rod("metal_black", (cx + dx, y, _awn_z(y)), (cx + dx, y, 2.16), 0.004, n=3, caps=False)
        b.cyl("metal_black", cx + dx, y, 2.12, 0.025, 0.05, n=6)
        b.ico("EMIT_warm", cx + dx, y, 2.08, 0.05, subdiv=1)


def _stall_table(b, cx, colour):
    b.box("oak", cx - 1.3, TABLE_Y0, TABLE_Z - 0.04, cx + 1.3, TABLE_Y1, TABLE_Z, bevel=0.01)
    b.box(colour, cx - 1.32, TABLE_Y0 - 0.02, 0.16, cx + 1.32, TABLE_Y0, TABLE_Z - 0.04, bevel=0)
    for sx in (-1, 1):
        for y in (TABLE_Y0 + 0.06, TABLE_Y1 - 0.06):
            b.box("metal_black", cx + sx * 1.24 - 0.02, y - 0.02, 0.0, cx + sx * 1.24 + 0.02, y + 0.02, TABLE_Z - 0.04,
                  bevel=0)
    # back table for stock behind the stallholder
    b.box("oak", cx - 1.25, 5.15, 0.7, cx + 1.25, 5.6, 0.74, bevel=0.008)
    for sx in (-1, 1):
        b.box("metal_black", cx + sx * 1.18 - 0.02, 5.2, 0.0, cx + sx * 1.18 + 0.02, 5.55, 0.7, bevel=0)


def _produce(b, cx):
    """Fruit & veg in crates tilted toward the customers, pumpkins on the ground."""
    rng = b.rng
    kinds = ("prod_red", "od_orange", "prod_green", "prod_yellow")
    for i, m in enumerate(kinds):
        x0 = cx - 1.22 + i * 0.62
        b.box("oak", x0 + 0.04, TABLE_Y0 + 0.3, TABLE_Z, x0 + 0.52, TABLE_Y0 + 0.4, TABLE_Z + 0.1, bevel=0.005)
        with b.at(x0, TABLE_Y0 + 0.02, TABLE_Z, rx=14):
            b.box("oak", 0.0, 0.0, 0.0, 0.56, 0.42, 0.12, bevel=0.01)
            for r_ in range(3):
                for c in range(4):
                    b.ico(m, 0.08 + c * 0.133 + rng.uniform(-0.01, 0.01), 0.08 + r_ * 0.13, 0.15, 0.065, subdiv=1)
    for (dx, dy) in ((0.0, 0.0), (0.3, 0.1), (0.15, 0.32)):        # pumpkins in the gap beside the stall
        b.ico("od_orange", cx + 1.75 + dx, 3.1 + dy, 0.13, 0.16, subdiv=1, scale=(1.0, 1.0, 0.75))
        b.cyl("wood_dark", cx + 1.75 + dx, 3.1 + dy, 0.24, 0.015, 0.05, n=5)
    for k in range(3):                                                         # stock crates behind
        _crate(b, cx - 1.15 + k * 0.78, 5.18, 0.74, w=0.6, h=0.22)
        for c in range(3):
            b.ico(kinds[(k + 1) % 4], cx - 1.0 + k * 0.78 + c * 0.15, 5.37, 0.99, 0.06, subdiv=1)


def _flowers(b, cx):
    """Buckets of flowers on a two-step stand."""
    rng = b.rng
    blooms = ("prod_pink", "prod_yellow", "prod_white", "od_red", "od_coral", "prod_pink")
    b.box("oak", cx - 1.25, TABLE_Y0 + 0.4, TABLE_Z, cx + 1.25, TABLE_Y1 - 0.02, TABLE_Z + 0.2, bevel=0.008)
    for row, (y, z) in enumerate(((TABLE_Y0 + 0.2, TABLE_Z), (TABLE_Y0 + 0.58, TABLE_Z + 0.2))):
        for i in range(6):
            x = cx - 1.05 + i * 0.42 + 0.1 * row
            b.cyl("metal_brushed", x, y, z, 0.1, 0.2, n=10, r2=0.115)
            for k in range(4):
                a = 2 * math.pi * k / 4 + rng.uniform(0, 0.8)
                px, py = x + 0.08 * math.cos(a), y + 0.07 * math.sin(a)
                b.rod("plant", (x, y, z + 0.18), (px, py, z + 0.36), 0.008, n=3, caps=False)
                b.ico(blooms[(i + k + row) % 6], px, py, z + 0.38, 0.06, subdiv=1)
            b.ico("plant", x, y, z + 0.27, 0.09, subdiv=1, scale=(1.0, 1.0, 0.7))
    for (dx, m) in ((-1.15, "prod_yellow"), (1.15, "od_coral")):                # tall buckets on the ground
        x = cx + dx
        b.cyl("metal_brushed", x, 3.0, 0.0, 0.14, 0.38, n=10, r2=0.16)
        for k in range(5):
            a = 2 * math.pi * k / 5
            px, py = x + 0.1 * math.cos(a), 3.0 + 0.1 * math.sin(a)
            b.rod("plant", (x, 3.0, 0.35), (px, py, 0.72), 0.008, n=3, caps=False)
            b.ico(m, px, py, 0.75, 0.07, subdiv=1)
    for k in range(3):
        _crate(b, cx - 1.15 + k * 0.78, 5.18, 0.74, w=0.6, h=0.22, mat="oak")
        b.ico(blooms[k], cx - 0.85 + k * 0.78, 5.37, 1.0, 0.1, subdiv=1, scale=(1.4, 1.0, 0.6))


def _crafts(b, cx):
    """Pottery, baskets and folded textiles; scarves on a rail at the back."""
    pots = ("fabric_terracotta", "ceramic", "od_blue", "fabric_terracotta", "od_cream")
    for i in range(5):
        x = cx - 1.1 + i * 0.4
        h = 0.22 + 0.08 * (i % 3)
        b.cyl(pots[i], x, TABLE_Y0 + 0.25, TABLE_Z, 0.07, h * 0.6, n=10, r2=0.1)
        b.cyl(pots[i], x, TABLE_Y0 + 0.25, TABLE_Z + h * 0.6, 0.1, h * 0.4, n=10, r2=0.05)
    for i, (m1, m2) in enumerate((("od_red", "od_cream"), ("od_blue", "prod_yellow"), ("od_green", "od_coral"))):
        x = cx + 0.1 + i * 0.4
        for k in range(4):
            b.box((m1, m2)[k % 2], x - 0.16, TABLE_Y0 + 0.45, TABLE_Z + k * 0.05, x + 0.16, TABLE_Y0 + 0.7,
                  TABLE_Z + (k + 1) * 0.05 - 0.004, bevel=0.01)
    for i in range(2):
        b.cyl("oak", cx - 0.9 + i * 0.5, TABLE_Y0 + 0.6, TABLE_Z, 0.15, 0.16, n=12, r2=0.19)
        b.cyl("wood_dark", cx - 0.9 + i * 0.5, TABLE_Y0 + 0.6, TABLE_Z + 0.155, 0.17, 0.01, n=12)
    # scarf rail behind the stallholder
    b.rod("metal_black", (cx - 1.3, 5.75, 2.1), (cx + 1.3, 5.75, 2.1), 0.015, n=6)
    cols = ("od_red", "prod_yellow", "od_blue", "od_coral", "od_green", "od_cream", "od_red")
    for i in range(7):
        x = cx - 1.08 + i * 0.36
        b.box(cols[i], x - 0.12, 5.735, 1.25 + 0.08 * (i % 2), x + 0.12, 5.765, 2.1, bevel=0.005)
    b.box("oak", cx - 1.25, 5.18, 0.74, cx - 0.55, 5.55, 0.9, bevel=0.01)
    b.box("oak", cx + 0.55, 5.18, 0.74, cx + 1.25, 5.55, 0.9, bevel=0.01)


def market_stalls(b):
    W = 12.0
    _setup(b, extra={"leaves_dark": "plant", "bark": "wood_dark", "od_planter": "concrete_dark", "ceramic": "od_cream",
                     "prod_white": "od_cream", "fabric_terracotta": "od_brick", "prod_red": "od_red"})
    b.smooth_mats |= {"od_orange", "prod_green", "prod_yellow", "prod_pink"}
    _paving(b, 0.0, W, 0.0, D, mat="od_cobble", step=0.5)
    # low brick wall with a stone coping along the back
    b.box("od_brick", 0.0, 7.65, 0.0, W, D, 0.82, bevel=0.015)
    b.box("stone_warm", 0.0, 7.62, 0.82, W, D, 0.9, bevel=0.012)
    # the three stalls
    stalls = ((2.1, "od_red", "FRESH", _produce), (6.0, "od_green", "FLOWERS", _flowers),
              (9.9, "od_blue", "CRAFTS", _crafts))
    for cx, colour, sign, goods in stalls:
        _stall_table(b, cx, colour)
        goods(b, cx)
        _awning(b, cx, colour, sign)
        for dx in (-0.6, 0.6):
            b.anchor("browse", cx + dx, 2.72, 0.0, facing=180, tag="stall")
        b.anchor("staff", cx, 4.55, 0.0, facing=0, tag="stall")
    # crates stacked in the gaps, potted trees and planters at the back
    for x in (3.8, 7.7):
        for k in range(3):
            _crate(b, x, 5.25, k * 0.29, w=0.5, h=0.28)
        _crate(b, x + 0.05, 6.0, 0.0, w=0.45, h=0.28)
    for x in (4.05, 7.95):
        with b.at(x, 6.95, 0):
            plant(b, h=2.4, pot_r=0.3, pot="fabric_terracotta", leaf="leaves", style="ficus")
    _planter(b, 0.1, 5.9, 0.55, 7.55, h=0.5, box="od_planter", flowers=("prod_yellow",))
    _planter(b, 11.45, 5.9, 11.9, 7.55, h=0.5, box="od_planter", flowers=("prod_pink",))
    # bunting between two masts at the front corners (the mast tops set the 3.7 m height)
    for x in (0.25, 11.75):
        b.box("concrete_dark", x - 0.18, 1.72, 0.0, x + 0.18, 2.08, 0.22, bevel=0.02)
        b.cyl("metal_black", x, 1.9, 0.22, 0.045, 3.2, n=8)
        b.cyl("EMIT_lamp", x, 1.9, 3.42, 0.07, 0.18, n=8, r2=0.08)
        b.cyl("metal_black", x, 1.9, 3.6, 0.1, 0.06, n=8, r2=0.03)
        b.cyl("metal_black", x, 1.9, 3.66, 0.012, 0.04, n=5)
    x0, x1, z_end, sag = 0.3, 11.7, 3.38, 0.8
    n = 34
    pts = [(x0 + (x1 - x0) * i / n, 1.9, z_end - sag * math.sin(math.pi * i / n)) for i in range(n + 1)]
    for p, q in zip(pts[:-1], pts[1:]):
        b.rod("metal_black", p, q, 0.005, n=3, caps=False)
    flags = ("od_red", "prod_yellow", "od_blue", "od_green", "od_cream", "od_coral")
    for i, (p, q) in enumerate(zip(pts[:-1], pts[1:])):
        mx, mz = (p[0] + q[0]) / 2, (p[2] + q[2]) / 2
        b.poly(flags[i % len(flags)], [(p[0] + 0.03, 1.89, p[2] - 0.01), (mx, 1.89, mz - 0.26),
                                         (q[0] - 0.03, 1.89, q[2] - 0.01)])
        b.poly(flags[i % len(flags)], [(p[0] + 0.03, 1.91, p[2] - 0.01), (mx, 1.91, mz - 0.26),
                                         (q[0] - 0.03, 1.91, q[2] - 0.01)][::-1])


# =====================================================================
# Terrace cafe (6 tiles, upper floor)
# =====================================================================
def _coffee_cart(b):
    """Painted coffee cart facing -Y (origin floor centre): counter at 1.02, an
    espresso machine, cups, a cake dome, wheels and a striped canopy."""
    b.box("od_cart", -0.85, -0.3, 0.3, 0.85, 0.3, 0.98, bevel=0.02)
    b.box("oak", -0.92, -0.37, 0.98, 0.92, 0.37, 1.02, bevel=0.01)
    b.box("od_cream", -0.7, -0.305, 0.55, 0.7, -0.3, 0.85, bevel=0)
    b.text("od_cart", "COFFEE", 0.0, -0.31, 0.7, 0.17, res=1)
    for sx in (-1, 1):
        b.cyl("rubber", sx * 0.6, -0.32, 0.27, 0.27, 0.06, n=14, axis="y")
        b.cyl("metal_brushed", sx * 0.6, -0.33, 0.27, 0.06, 0.02, n=8, axis="y")
        b.box("metal_black", sx * 0.85 - 0.03, 0.1, 0.0, sx * 0.85 + 0.03, 0.2, 0.3, bevel=0)
    # espresso machine (group heads toward the customers)
    ex, ey, ez = -0.2, 0.05, 1.02
    b.box("metal_brushed", ex - 0.33, ey - 0.2, ez + 0.05, ex + 0.33, ey + 0.2, ez + 0.42, bevel=0.03, seg=2)
    b.box("metal_black", ex - 0.35, ey - 0.22, ez, ex + 0.35, ey + 0.22, ez + 0.05, bevel=0.008)
    b.box("od_coral", ex - 0.33, ey - 0.205, ez + 0.3, ex + 0.33, ey - 0.2, ez + 0.36, bevel=0)
    for gx in (-0.14, 0.14):
        b.cyl("metal_brushed", ex + gx, ey - 0.22, ez + 0.2, 0.045, 0.07, n=8)
        b.rod("metal_black", (ex + gx, ey - 0.25, ez + 0.2), (ex + gx, ey - 0.38, ez + 0.2), 0.01, n=5)
        b.cyl("ceramic", ex + gx, ey - 0.24, ez + 0.06, 0.03, 0.05, n=8)
    for i in range(4):
        b.cyl("ceramic", ex - 0.24 + i * 0.16, ey, ez + 0.42, 0.035, 0.06, n=8)
    b.cyl("metal_black", 0.45, 0.05, 1.02, 0.08, 0.28, n=10)          # grinder
    b.cyl("GLASS_case", 0.45, 0.05, 1.3, 0.07, 0.14, n=10, r2=0.04)
    b.cyl("oak", 0.72, -0.12, 1.02, 0.16, 0.02, n=14)                   # cake stand with a dome
    b.cyl("od_orange", 0.72, -0.12, 1.04, 0.12, 0.08, n=12)
    b.cyl("GLASS_case", 0.72, -0.12, 1.04, 0.15, 0.2, n=12, r2=0.06)
    # striped canopy on two poles at the back
    for sx in (-1, 1):
        b.box("metal_black", sx * 0.85 - 0.02, 0.28, 1.02, sx * 0.85 + 0.02, 0.32, 2.4, bevel=0)
    n = 8
    for i in range(n):
        x0 = -1.0 + i * 2.0 / n
        b.prism("od_cream" if i % 2 else "od_coral", [(0.35, 2.42), (-0.6, 2.18), (-0.6, 2.21), (0.35, 2.45)],
                x0, x0 + 2.0 / n, axis="x", bevel=0)
    b.box("EMIT_warm", -0.8, -0.45, 2.15, 0.8, -0.42, 2.18, bevel=0)


def _bistro(b, tx, ty, back_chair=True, seat="od_cream", parasol=None):
    with b.at(tx, ty, 0.02):
        round_table(b, r=0.4, top="stone_light", frame="metal_black")
    for sx in (-1, 1):
        with b.at(tx + sx * 0.7, ty, 0.02, rz=-90 * sx):
            side_chair(b, seat=seat, frame="metal_black")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="table")
    if back_chair:
        with b.at(tx, ty + 0.75, 0.02):
            side_chair(b, seat=seat, frame="metal_black")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="table")
    if parasol:
        _parasol(b, tx, ty, r=1.22, h=2.6, mats=parasol, z0=0.76, base=False)
    b.cyl("ceramic", tx - 0.12, ty - 0.08, 0.76, 0.04, 0.07, n=8)
    b.cyl("plant", tx + 0.1, ty + 0.05, 0.76, 0.03, 0.1, n=6)


def terrace_cafe(b):
    W = 12.0
    _setup(b, extra={"prod_white": "od_cream", "prod_pink": "od_coral", "leaves_dark": "plant", "bark": "wood_dark",
                     "od_orange": "od_coral", "screen_bezel": "metal_black", "concrete_dark": "od_planter"})
    _decking(b, 0.0, W, 0.0, D)
    _glass_rail(b, 0.0, W, 0.1)
    _glass_rail(b, 0.16, 7.86, 0.1, along="y")
    _glass_rail(b, 0.16, 7.86, W - 0.1, along="y")
    _glass_rail(b, 0.0, W, 7.92)
    # planters along the back and down the right end; an olive tree by the front left
    _planter(b, 3.2, 7.32, 11.15, 7.82, h=0.55, flowers=("prod_white", "prod_pink"))
    _planter(b, 0.8, 7.32, 2.9, 7.82, h=0.55)
    _planter(b, 11.48, 0.8, 11.86, 3.8, h=0.5, leaves=("plant",))
    with b.at(0.85, 1.2, 0.02):
        plant(b, h=2.2, pot_r=0.32, pot="fabric_terracotta", leaf="leaves", style="ficus")
    with b.at(0.7, 2.5, 0.02):
        plant(b, h=1.1, pot_r=0.22, pot="od_planter", leaf="plant", style="blades")

    # coffee cart at the back left, two baristas behind it, two customers waiting
    with b.at(1.6, 4.75, 0.02):
        _coffee_cart(b)
    b.box("oak", 0.55, 6.35, 0.02, 2.65, 6.85, 0.92, bevel=0.012)        # supply cabinet behind
    for i in range(5):
        b.cyl("ceramic", 0.75 + i * 0.4, 6.6, 0.92, 0.05, 0.12, n=8)
    for x in (1.2, 2.05):
        b.anchor("staff", x, 5.65, 0.02, facing=0, tag="counter")
    b.anchor("stand", 1.55, 3.85, 0.02, facing=180, tag="queue")
    b.anchor("stand", 2.45, 3.35, 0.02, facing=150, tag="queue")
    # A-frame menu board
    with b.at(3.05, 4.2, 0.02, rz=-20):
        for s in (-1, 1):
            with b.at(0, s * 0.12, 0, rx=s * 12):
                b.box("oak", -0.3, -0.02, 0.0, 0.3, 0.02, 0.85, bevel=0.01)
                ya, yb = sorted((s * 0.02, s * 0.026))
                b.box("screen_bezel", -0.25, ya, 0.1, 0.25, yb, 0.78, bevel=0)

    # six bistro tables; the back row sits under parasols
    for tx in (4.4, 7.0, 9.6):
        _bistro(b, tx, 2.3, seat="od_cream")
    for tx, mats in ((5.4, ("od_cream", "fabric_terracotta")), (8.0, ("od_cream", "od_green")),
                     (10.6, ("od_cream", "fabric_terracotta"))):
        _bistro(b, tx, 5.0, seat="fabric_terracotta", parasol=mats)

    # festoon lights on four corner posts (the post tops set the 3.7 m height)
    corners = ((0.45, 0.55), (W - 0.45, 0.55), (0.45, 7.45), (W - 0.45, 7.45))
    for (x, y) in corners:
        _post(b, x, y, H)
    (a, c_, d_, e) = [(x, y, 3.55) for (x, y) in corners]
    _string_lights(b, a, c_, sag=0.5, spans=1, bulbs_per_span=20)
    _string_lights(b, d_, e, sag=0.45, spans=1, bulbs_per_span=20)
    _string_lights(b, a, e, sag=0.55, spans=1, bulbs_per_span=22)
    _string_lights(b, c_, d_, sag=0.55, spans=1, bulbs_per_span=22)


# =====================================================================
# Terrace garden (6 tiles, upper floor)
# =====================================================================
def terrace_garden(b):
    W = 12.0
    _setup(b, extra={"oak": "deck_teak"})
    _paving(b, 0.0, W, 0.0, D, mat="od_paving", step=0.6)
    # decking path along the front and a deck platform under the pergola
    _decking(b, 0.3, W - 0.3, 1.0, 2.35, t=0.02)
    _decking(b, 7.35, W - 0.4, 2.35, 6.75, t=0.02)
    _glass_rail(b, 0.0, W, 0.1)
    _glass_rail(b, 0.16, 7.56, 0.1, along="y")
    _glass_rail(b, 0.16, 7.56, W - 0.1, along="y")
    _hedge_wall(b, 0.0, W, wall="od_corten", wall_h=0.4)

    # raised corten planter with a tree and a built-in bench along its front
    px0, py0, px1, py1 = 0.5, 5.7, 4.0, 7.35
    _planter(b, px0, py0, px1, py1, h=0.6, box="od_corten", leaves=("plant", "leaves_dark", "plant"),
             flowers=("prod_pink", "prod_white", "prod_yellow"), r=0.32, bevel=0.012)
    with b.at(0, 0, 0.6):
        _tree(b, 2.25, 6.65, h=2.7, r=0.85, leaf="leaves", leaf2="leaves_dark")
    b.box("deck_teak", px0 + 0.1, 5.22, 0.4, px1 - 0.1, py0, 0.45, bevel=0.012)
    b.box("od_corten", px0 + 0.15, 5.32, 0.0, px1 - 0.15, py0, 0.4, bevel=0.01)
    b.box("EMIT_warm", px0 + 0.2, 5.315, 0.06, px1 - 0.2, 5.32, 0.09, bevel=0)
    for x in (1.25, 2.25, 3.25):
        b.anchor("seat", x, 5.45, 0.45, facing=0, tag="bench")
    # island planter with the second tree and ornamental grasses
    _planter(b, 4.75, 4.45, 6.85, 6.15, h=0.5, box="od_corten", leaves=("leaves_dark",), r=0.3, bevel=0.012)
    with b.at(0, 0, 0.5):
        _tree(b, 5.8, 5.35, h=2.8, r=0.82, leaf="leaves_dark", leaf2="leaves")
    for (x, y) in ((5.05, 4.75), (6.55, 4.75)):
        with b.at(x, y, 0.5):
            plant(b, h=0.75, pot_r=0.12, pot="od_corten", leaf="plant", style="blades")
    # planter along the back of the pergola, small one at the right front
    _planter(b, 7.45, 6.88, 11.55, 7.45, h=0.5, box="od_corten", flowers=("prod_pink", "prod_white"))
    _planter(b, 11.5, 0.6, 11.86, 2.9, h=0.45, box="od_corten", leaves=("plant",))
    _planter(b, 0.14, 2.6, 0.5, 5.4, h=0.45, box="od_corten", leaves=("plant",))

    # pergola: posts, beams, rafters and top slats (the slats set the 3.7 m height); vines
    for x in (7.6, 11.4):
        for y in (2.9, 6.5):
            b.box("wood_dark", x - 0.07, y - 0.07, 0.02, x + 0.07, y + 0.07, 3.44, bevel=0.01, axes="z")
    for y in (2.9, 6.5):
        b.box("wood_dark", 7.35, y - 0.06, 3.26, 11.65, y + 0.06, 3.44, bevel=0.01)
    for i in range(10):
        x = 7.45 + i * (11.55 - 7.45) / 9
        b.box("wood_dark", x - 0.03, 2.65, 3.44, x + 0.03, 6.75, 3.58, bevel=0.006)
    for j in range(11):
        y = 2.75 + j * (6.65 - 2.75) / 10
        b.box("wood_dark", 7.3, y - 0.025, 3.58, 11.7, y + 0.025, H, bevel=0.005)
    rng = b.rng
    for x in (7.6, 11.4):
        for k in range(5):
            b.ico("leaves" if k % 2 else "plant", x + rng.uniform(-0.06, 0.06), 2.9 - 0.08, 0.5 + k * 0.62,
                  0.11, subdiv=1, jitter=0.2, scale=(1.1, 0.7, 1.4), rng=rng)
    for k in range(9):
        b.ico("leaves" if k % 2 else "plant", 7.5 + k * 0.5, 2.9 + rng.uniform(-0.06, 0.06), 3.24,
              0.14, subdiv=1, jitter=0.2, scale=(1.5, 0.9, 0.8), rng=rng)
    for y in (3.9, 5.5):
        _string_lights(b, (7.6, y, 3.24), (11.4, y, 3.24), sag=0.18, spans=1, bulbs_per_span=9)
    # two sun loungers under it, backrests at the outer ends
    _place_lounger(b, 8.55, 4.45, z=0.02, backrest=-1, towel="od_aqua")
    _place_lounger(b, 10.5, 4.45, z=0.02, backrest=1, towel="od_coral")
    b.cyl("deck_teak", 9.52, 5.25, 0.02, 0.2, 0.42, n=12)            # side table behind them
    b.cyl("ceramic", 9.48, 5.25, 0.44, 0.04, 0.1, n=8)

    # low path lights along the front of the deck
    for x in (2.6, 5.2, 7.8, 10.4):
        b.cyl("metal_black", x, 0.75, 0.0, 0.06, 0.5, n=8)
        b.cyl("EMIT_warm", x, 0.75, 0.5, 0.065, 0.08, n=8)
        b.cyl("metal_black", x, 0.75, 0.58, 0.09, 0.03, n=8)
    # strollers on the path and by the island
    for (x, y, f) in ((1.3, 1.65, 90), (3.9, 1.7, -90), (6.3, 1.6, 90), (9.2, 1.75, -90), (4.3, 3.6, 150)):
        b.anchor("stand", x, y, 0.02 if 1.0 <= y <= 2.35 else 0.01, facing=f, tag="stroll")


# =====================================================================
# Rooftop pool (14 tiles)
# =====================================================================
PX0, PX1, PY0, PY1 = 3.4, 20.6, 0.85, 4.3   # pool footprint (walls included)
POOL_T = 0.2                                # side and back wall thickness
POOL_FLOOR, POOL_WATER, POOL_COPE = 0.12, 0.87, 0.95
DECK_Y1 = 7.0                               # back edge of the raised sun deck (a roof walkway behind it)
# swimmers stand on the pool floor; the water surface lies 0.75 m above their feet,
# in the gap between the leg and body boxes that verify_assets.py tests


def _pool(b):
    wx0, wx1, wy0, wy1 = PX0 + POOL_T, PX1 - POOL_T, PY0 + 0.1, PY1 - POOL_T   # water footprint
    top = POOL_COPE - 0.05
    # structure: back and side walls, a low front plinth, the tiled floor
    b.box("od_tile_ext", PX0, wy1, 0.0, PX1, PY1, top, bevel=0)
    for (x0, x1) in ((PX0, wx0), (wx1, PX1)):
        b.box("od_tile_ext", x0, PY0, 0.0, x1, wy1, top, bevel=0)
    b.box("od_tile_ext", wx0, PY0, 0.0, wx1, wy0 + 0.01, 0.18, bevel=0)
    b.box("od_pool_tile", wx0, wy0, 0.0, wx1, wy1, POOL_FLOOR, bevel=0)
    # lining on the inner faces with a dark waterline band, lane marks on the floor
    b.box("od_pool_tile", wx0, wy1 - 0.01, POOL_FLOOR, wx1, wy1, top, bevel=0)
    for (x0, x1) in ((wx0, wx0 + 0.01), (wx1 - 0.01, wx1)):
        b.box("od_pool_tile", x0, wy0, POOL_FLOOR, x1, wy1, top, bevel=0)
    b.box("od_pool_line", wx0 + 0.01, wy1 - 0.016, POOL_WATER - 0.07, wx1 - 0.01, wy1 - 0.01, POOL_WATER + 0.01, bevel=0)
    for (x0, x1) in ((wx0 + 0.01, wx0 + 0.016), (wx1 - 0.016, wx1 - 0.01)):
        b.box("od_pool_line", x0, wy0, POOL_WATER - 0.07, x1, wy1 - 0.01, POOL_WATER + 0.01, bevel=0)
    for y in (1.55, 3.6):
        b.quad_z("od_pool_line", wx0 + 0.6, y - 0.06, wx1 - 0.6, y + 0.06, POOL_FLOOR + 0.002)
    # underwater lights on the back wall
    for k in range(7):
        x = wx0 + 1.2 + k * (wx1 - wx0 - 2.4) / 6
        b.cyl("EMIT_od_pool", x, wy1 - 0.018, 0.45, 0.11, 0.008, n=10, axis="y")
    # the water: a clear volume whose front face is the pool's acrylic front
    b.box("GLASS_od_water", wx0 + 0.02, wy0, POOL_FLOOR, wx1 - 0.02, wy1 - 0.02, POOL_WATER, bevel=0)
    for k in range(5):   # acrylic panel joints
        x = wx0 + k * (wx1 - wx0) / 4
        x = min(max(x, wx0 + 0.025), wx1 - 0.025)
        b.box("metal_brushed", x - 0.025, PY0 + 0.02, 0.18, x + 0.025, PY0 + 0.1, top, bevel=0)
    # stone coping all round, overhanging both sides
    b.box("stone_pale", PX0 - 0.05, PY0 - 0.05, top, PX1 + 0.05, PY0 + 0.12, POOL_COPE, bevel=0.01)
    b.box("stone_pale", PX0 - 0.05, wy1 - 0.05, top, PX1 + 0.05, PY1 + 0.05, POOL_COPE, bevel=0.01)
    for (x0, x1) in ((PX0 - 0.05, wx0 + 0.05), (wx1 - 0.05, PX1 + 0.05)):
        b.box("stone_pale", x0, PY0 + 0.12, top, x1, wy1 - 0.05, POOL_COPE, bevel=0.01)
    # a ladder down into the water from the sun deck
    for x in (11.75, 12.25):
        b.rod("metal_brushed", (x, wy1 - 0.12, 0.3), (x, wy1 - 0.12, 1.25), 0.02, n=6)
        b.rod("metal_brushed", (x, wy1 - 0.12, 1.25), (x, wy1 + 0.1, 1.25), 0.02, n=6)
    for z in (0.45, 0.7):
        b.box("metal_brushed", 11.75, wy1 - 0.16, z, 12.25, wy1 - 0.06, z + 0.03, bevel=0)
    # a pool float drifting on the surface
    with b.at(16.4, 2.05, POOL_WATER):
        _torus(b, ("od_coral", "od_cream"), 0.36, 0.09, nu=14, nv=6, band=2)


def _lifeguard_chair(b, x, y):
    """Tall white lifeguard chair facing +X (the pool): platform at 1.3 m with a
    seat at its back, side rails, a ladder in front and an umbrella."""
    pz = 1.3
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.rod("paint_white", (x + sx * 0.62, y + sy * 0.62, 0.0), (x + sx * 0.42, y + sy * 0.42, pz), 0.035, n=6)
    for sy in (-1, 1):
        b.rod("paint_white", (x - 0.55, y + sy * 0.55, 0.5), (x + 0.55, y + sy * 0.55, 0.5), 0.025, n=6)
    b.box("paint_white", x - 0.48, y - 0.48, pz - 0.06, x + 0.48, y + 0.48, pz, bevel=0.01)
    b.box("oak", x - 0.44, y - 0.25, pz + 0.4, x - 0.18, y + 0.25, pz + 0.45, bevel=0.01)           # seat
    b.box("oak", x - 0.47, y - 0.25, pz + 0.45, x - 0.43, y + 0.25, pz + 1.0, bevel=0.01)           # backrest
    b.box("paint_white", x - 0.42, y - 0.22, pz, x - 0.2, y + 0.22, pz + 0.4, bevel=0.01)
    for sy in (-1, 1):
        yy = y + sy * 0.46
        b.rod("paint_white", (x - 0.45, yy, pz), (x - 0.45, yy, pz + 0.55), 0.02, n=6)
        b.rod("paint_white", (x + 0.4, yy, pz), (x + 0.4, yy, pz + 0.55), 0.02, n=6)
        b.rod("paint_white", (x - 0.45, yy, pz + 0.55), (x + 0.4, yy, pz + 0.55), 0.02, n=6)
        b.rod("paint_white", (x + 0.85, y + sy * 0.25, 0.0), (x + 0.45, y + sy * 0.25, pz), 0.025, n=6)
    for k in range(1, 5):
        t = k / 5
        xx = x + 0.85 - 0.4 * t
        b.rod("paint_white", (xx, y - 0.25, pz * t), (xx, y + 0.25, pz * t), 0.018, n=5)
    _parasol(b, x - 0.45, y, r=0.85, h=3.5, mats=("od_coral", "od_cream"), pole="paint_white", z0=pz + 0.45,
             base=False)
    with b.at(x - 0.1, y - 0.5, 0.95, rx=90):
        _torus(b, ("od_coral", "od_cream"), 0.22, 0.055, nu=12, nv=6, band=1)


def _cabana(b, x0, x1, y0, y1):
    """Thatched cabana bar: four posts, a gable roof with its ridge along y (the
    ridge sets the 3.7 m height), a counter along y facing -X, a back bar."""
    ridge_x = (x0 + x1) / 2
    for x in (x0, x1):
        for y in (y0, y1):
            b.box("oak", x - 0.08, y - 0.08, 0.0, x + 0.08, y + 0.08, 2.7, bevel=0.012, axes="z")
        b.box("oak", x - 0.07, y0 - 0.25, 2.58, x + 0.07, y1 + 0.25, 2.72, bevel=0.01)
    for y in (y0, (y0 + y1) / 2, y1):
        b.box("oak", x0 - 0.1, y - 0.05, 2.62, x1 + 0.1, y + 0.05, 2.72, bevel=0.008)
    ex0, ex1, ez, rz_ = x0 - 0.4, x1 + 0.4, 2.55, H
    ya, yb = y0 - 0.35, y1 + 0.35
    b.prism("od_thatch", [(ex0, ez), (ridge_x, rz_ - 0.1), (ridge_x, rz_), (ex0, ez + 0.1)], ya, yb, axis="y", bevel=0)
    b.prism("od_thatch", [(ridge_x, rz_ - 0.1), (ex1, ez), (ex1, ez + 0.1), (ridge_x, rz_)], ya, yb, axis="y", bevel=0)
    # ragged fringe along both eaves
    for xa in (ex0, ex1):
        for k in range(16):
            y = ya + (k + 0.5) * (yb - ya) / 16
            b.box("od_thatch", xa - 0.04, y - 0.14, ez - 0.16 - 0.04 * (k % 2), xa + 0.04, y + 0.14, ez + 0.02, bevel=0)
    # sign under the front gable
    b.box("wood_dark", ridge_x - 1.0, ya + 0.02, 2.78, ridge_x + 1.0, ya + 0.08, 3.12, bevel=0.01)
    b.text("EMIT_sign_amber", "POOL BAR", ridge_x, ya + 0.015, 2.95, 0.2, res=1, depth=0.004)
    # counter along y facing the pool (-X), slatted front, glow under the top
    cx0, cx1, cy0, cy1 = 23.7, 24.3, 2.0, 5.4
    b.box("oak", cx0, cy0, 0.0, cx1, cy1, 1.05, bevel=0.012)
    for k in range(18):
        y = cy0 + 0.05 + k * (cy1 - cy0 - 0.1) / 18
        b.box("od_thatch", cx0 - 0.03, y, 0.08, cx0, y + 0.13, 0.98, bevel=0)
    b.box("stone_light", cx0 - 0.1, cy0 - 0.05, 1.05, cx1 + 0.05, cy1 + 0.05, 1.1, bevel=0.01)
    b.box("EMIT_warm", cx0 - 0.035, cy0 + 0.05, 0.98, cx0 - 0.03, cy1 - 0.05, 1.02, bevel=0)
    for i, y in enumerate((2.4, 3.2, 4.25, 5.0)):
        b.cyl("ceramic" if i % 2 else "bottle_green", cx0 + 0.15, y, 1.1, 0.035, 0.16, n=8)
        b.cyl("od_orange", cx0 + 0.15, y, 1.26, 0.04, 0.008, n=8)
    # back bar with bottle shelves and a glowing drinks fridge
    b.box("oak", 25.65, 2.2, 0.0, 26.15, 5.2, 0.95, bevel=0.01)
    b.box("stone_light", 25.62, 2.18, 0.95, 26.17, 5.22, 0.98, bevel=0.006)
    b.box("EMIT_shelf", 25.645, 4.3, 0.1, 25.65, 5.05, 0.85, bevel=0)
    for z in (1.4, 1.85):
        b.box("oak", 25.75, 2.3, z - 0.03, 26.1, 5.1, z, bevel=0.006)
        for k in range(9):
            m = ("bottle_green", "bottle_amber", "bottle_clear")[k % 3]
            b.cyl(m, 25.9, 2.45 + k * 0.32, z, 0.035, 0.22, n=6, r2=0.03)
    b.cyl("metal_brushed", 25.9, 3.0, 0.98, 0.08, 0.3, n=10)                          # blender
    for xa in (ex0 + 0.1, ex1 - 0.1):
        _string_lights(b, (xa, ya + 0.2, ez - 0.05), (xa, yb - 0.2, ez - 0.05), sag=0.12, spans=3, bulbs_per_span=5)
    # warm bulbs hanging under the roof
    for y in (2.6, 3.7, 4.8):
        b.rod("metal_black", (24.0, y, 2.62), (24.0, y, 2.35), 0.004, n=3, caps=False)
        b.ico("EMIT_warm", 24.0, y, 2.3, 0.06, subdiv=1)


def rooftop_pool(b):
    W = 28.0
    _setup(b, extra={"bottle_amber": "od_orange", "bottle_clear": "ceramic", "bottle_green": "plant",
                     "EMIT_shelf": "EMIT_od_pool", "stone_light": "stone_pale", "prod_pink": "od_coral",
                     "prod_yellow": "od_orange", "od_planter": "concrete_dark", "leaves_dark": "plant",
                     "paint_white": "od_tile_ext", "EMIT_sign_amber": "EMIT_warm"})
    b.smooth_mats |= {"od_coral", "od_cream"}
    # stone paving on the roof; the pool sits in a raised timber sun deck (top flush with
    # the coping at 0.95, so the water lies just below deck level), steps up at both ends
    _paving(b, 0.0, W, 0.0, D, mat="stone_pale", joint="od_joint", step=1.0)
    _glass_rail(b, 0.0, W, 0.1)
    _glass_rail(b, 0.16, 7.7, 0.1, along="y")
    _glass_rail(b, 0.16, 7.7, W - 0.1, along="y")
    _glass_rail(b, 0.0, W, 7.76)
    _pool(b)
    dz = POOL_COPE
    b.box("deck_teak", PX0, PY1, 0.0, PX1, DECK_Y1, dz - 0.02, bevel=0)
    for k in range(1, 60):   # vertical cladding joints on the deck's end faces
        y = PY1 + k * (DECK_Y1 - PY1) / 60
        for x in (PX0 - 0.002, PX1):
            b.box("wood_dark", x, y - 0.006, 0.0, x + 0.002, y + 0.006, dz - 0.02, bevel=0)
    _decking(b, PX0, PX1, PY1 + 0.05, DECK_Y1, z0=dz - 0.02, t=0.02, pitch=0.3)
    b.box("EMIT_warm", PX0 - 0.012, PY1 + 0.1, dz - 0.07, PX0, DECK_Y1 - 0.1, dz - 0.04, bevel=0)
    b.box("EMIT_warm", PX1, PY1 + 0.1, dz - 0.07, PX1 + 0.012, DECK_Y1 - 0.1, dz - 0.04, bevel=0)
    for (x0, s) in ((PX0, -1), (PX1, 1)):
        for k, h in enumerate((0.71, 0.48, 0.24)):
            xa, xb = sorted((x0 + s * k * 0.3, x0 + s * (k + 1) * 0.3))
            b.box("stone_pale", xa, 5.0, 0.0, xb, 6.6, h, bevel=0.01)
            b.box("od_pool_line", xa, 4.99, h - 0.03, xb, 5.0, h - 0.01, bevel=0)

    # loungers in pairs on the deck facing the pool, a parasol between each pair; planters
    # and lanterns along the deck's back edge
    towels = ("od_aqua", "od_coral")
    with b.at(0, 0, dz):
        for k, xp in enumerate((5.55, 9.75, 14.25, 18.45)):
            _place_lounger(b, xp - 1.05, 5.75, backrest=-1, towel=towels[k % 2], top=0.5)
            _place_lounger(b, xp + 1.05, 5.75, backrest=1, towel=towels[(k + 1) % 2], top=0.5)
            _parasol(b, xp, 6.45, r=1.25, h=2.45, mats=("od_cream", "od_coral" if k % 2 else "od_aqua"))
        for (x0, x1) in ((3.6, 5.1), (6.0, 9.3), (10.2, 13.8), (14.7, 18.0), (18.9, 20.4)):
            _planter(b, x0, 6.7, x1, 6.98, h=0.3, box="od_planter", leaves=("plant",))
        for x in (5.55, 9.75, 14.25, 18.45):   # lanterns in the gaps behind the parasols
            b.box("metal_black", x - 0.12, 6.74, 0.0, x + 0.12, 6.98, 0.04, bevel=0.005)
            b.box("EMIT_warm", x - 0.09, 6.77, 0.04, x + 0.09, 6.95, 0.3, bevel=0.01)
            b.box("metal_black", x - 0.12, 6.74, 0.3, x + 0.12, 6.98, 0.34, bevel=0.005)
    _planter(b, 0.45, 5.2, 2.2, 5.7, h=0.5, box="od_planter", flowers=("prod_pink",))
    _planter(b, 0.25, 0.7, 0.65, 4.6, h=0.45, box="od_planter")
    # outdoor shower by the pool's right end
    b.box("od_pool_line", 21.05, 1.05, 0.0, 21.75, 1.75, 0.03, bevel=0.006)
    b.cyl("metal_brushed", 21.4, 1.65, 0.03, 0.035, 2.2, n=8)
    b.rod("metal_brushed", (21.4, 1.65, 2.2), (21.4, 1.35, 2.25), 0.02, n=6)
    b.cyl("metal_brushed", 21.4, 1.3, 2.17, 0.1, 0.06, n=10, r2=0.06)

    # lifeguard chair at the left end of the pool
    _lifeguard_chair(b, 1.95, 2.35)
    b.anchor("staff", 2.15, 2.35, 1.3, facing=90, tag="lifeguard")
    # cabana bar at the right end
    _cabana(b, 22.6, 27.0, 1.5, 6.3)
    for y in (2.6, 3.7, 4.8):
        b.anchor("stand", 23.2, y, 0.01, facing=90, tag="bar")
    b.anchor("staff", 24.95, 3.7, 0.01, facing=-90, tag="bar")
    _planter(b, 27.45, 0.6, 27.85, 7.5, h=0.45, box="od_planter")

    # swimmers on the pool floor
    for (x, y, f) in ((5.0, 2.2, 30), (6.7, 3.4, -20), (8.4, 1.85, 0), (10.1, 3.0, 45), (12.6, 2.05, -30),
                      (14.3, 3.35, 10), (17.9, 3.05, -60), (19.3, 1.95, 0)):
        b.anchor("stand", x, y, POOL_FLOOR, facing=f, tag="swim")


# =====================================================================
# Open-air cinema (16 tiles, rooftop)
# =====================================================================
SCR_X, SCR_Y, SCR_ANG = 1.8, 4.2, 20.0      # screen centre and how far it turns toward the camera
ROW_X0, ROW_DX, N_ROWS = 5.0, 1.4, 6
SEAT_Y0, SEAT_DY, N_SEATS = 1.45, 1.0, 6
TURF_Z = 0.03      # turf top; keep < 0.035 so the low seats' shin boxes clear it
BEAN_HIP = (0.0, 0.05, 0.3)
DECK_HIP = (0.0, 0.06, 0.43)


def _bean_bag(b, mat):
    """Bean bag facing -Y: a squashed seat (top 0.3 at the hip) and a back bulge."""
    b.ico(mat, 0.0, 0.05, 0.15, 0.4, subdiv=2, scale=(1.0, 0.8, 0.375))
    b.ico(mat, 0.0, 0.47, 0.32, 0.3, subdiv=2, scale=(1.1, 0.75, 1.0))


def _deck_chair(b, a, c):
    """Folding canvas chair facing -Y: X legs, armrests, seat 0.43, striped back."""
    for sx in (-1, 1):
        x = sx * 0.29
        b.rod("oak", (x, -0.2, 0.0), (x, 0.2, 0.4), 0.014, n=4)
        b.rod("oak", (x, 0.2, 0.0), (x, -0.2, 0.4), 0.014, n=4)
        b.rod("oak", (x, 0.24, 0.0), (x, 0.26, 0.98), 0.016, n=4)
        b.rod("oak", (x, -0.16, 0.4), (x, -0.16, 0.62), 0.012, n=4, caps=False)
        b.box("oak", x - 0.025, -0.2, 0.62, x + 0.025, 0.26, 0.65, bevel=0)
    b.rod("oak", (-0.29, -0.2, 0.4), (0.29, -0.2, 0.4), 0.014, n=4)
    b.box(a, -0.27, -0.2, 0.4, 0.27, 0.22, 0.43, bevel=0.008)
    for k in range(3):
        b.box((a, c)[k % 2], -0.27 + k * 0.18, 0.225, 0.62, -0.27 + (k + 1) * 0.18, 0.245, 0.94, bevel=0)


def _truss(b, x, y, z0, z1, s=0.32, mat="metal_brushed", r=0.022, step=0.45):
    """Square box-truss tower; the cap plate's top is exactly z1."""
    h = s / 2
    cs = [(x - h, y - h), (x + h, y - h), (x + h, y + h), (x - h, y + h)]
    for (cx, cy) in cs:
        b.cyl(mat, cx, cy, z0, r, z1 - z0 - 0.04, n=6)
    n = max(1, int((z1 - z0 - 0.04) / step))
    dz = (z1 - z0 - 0.04) / n
    for k in range(n):
        za, zb = z0 + k * dz, z0 + (k + 1) * dz
        for i in range(4):
            (ax, ay), (bx, by) = cs[i], cs[(i + 1) % 4]
            if k % 2:
                (ax, ay), (bx, by) = (bx, by), (ax, ay)
            b.rod(mat, (ax, ay, za), (bx, by, zb), r * 0.6, n=4, caps=False)
    b.box("metal_black", x - h - 0.03, y - h - 0.03, z1 - 0.04, x + h + 0.03, y + h + 0.03, z1, bevel=0.006)


def _screen(b):
    """Big screen on two truss towers, facing local +X; placed turned toward the camera."""
    hw, zb, zt = 2.75, 1.0, 3.42
    with b.at(SCR_X, SCR_Y, 0, rz=-SCR_ANG):
        _decking(b, -0.45, 0.55, -3.25, 3.25, t=0.3, pitch=0.25)               # low stage
        for s in (-1, 1):
            _truss(b, 0.0, s * 3.0, 0.3, H)
            b.box("screen_bezel", 0.18, s * 3.0 - 0.3, 0.3, 0.52, s * 3.0 + 0.3, 1.25, bevel=0.02)   # speakers
            for z in (0.55, 0.95):
                b.cyl("metal_black", 0.52, s * 3.0, z, 0.13, 0.01, n=12, axis="x")
        b.box("screen_bezel", -0.06, -hw - 0.12, zb - 0.12, 0.04, hw + 0.12, zt + 0.12, bevel=0.01)
        b.box("EMIT_screen", 0.04, -hw, zb, 0.05, hw, zt, bevel=0)
        # a hint of the film: a warm horizon band, a low sun and a dark foreground
        b.box("EMIT_sign_amber", 0.05, -hw, 1.75, 0.055, hw, 2.0, bevel=0)
        b.cyl("EMIT_lamp", 0.05, 0.8, 2.15, 0.28, 0.006, n=14, axis="x")
        b.box("screen_bezel", 0.05, -hw, zb, 0.056, hw, 1.4, bevel=0)
        for k in range(5):   # hills on the foreground
            yc = -hw + 0.6 + k * 1.1
            b.cyl("screen_bezel", 0.052, yc, 1.4, 0.45 + 0.1 * (k % 2), 0.004, n=10, axis="x")
        # top truss between the towers
        for z in (zt + 0.14, zt + 0.24):
            for xo in (-0.1, 0.1):
                b.rod("metal_brushed", (xo, -3.0, z), (xo, 3.0, z), 0.02, n=5, caps=False)


def _projector_booth(b, x0, x1, y0, y1):
    """Open-fronted timber booth with the projector at a window toward the screen,
    film reels on the roof."""
    b.box("wood_dark", x0, y1 - 0.12, 0.0, x1, y1, 2.5, bevel=0.01)
    b.box("wood_dark", x0, y0 + 0.9, 0.0, x0 + 0.1, y1, 1.0, bevel=0.008)
    b.box("wood_dark", x0, y0 + 0.9, 1.55, x0 + 0.1, y1, 2.5, bevel=0.008)
    b.box("wood_dark", x0, y1 - 0.5, 1.0, x0 + 0.1, y1, 1.55, bevel=0.008)
    b.box("wood_dark", x1 - 0.1, y0 + 1.1, 0.0, x1, y1, 2.5, bevel=0.008)
    for (x, y) in ((x0 + 0.05, y0 + 0.05), (x1 - 0.05, y0 + 0.05)):
        b.box("wood_dark", x - 0.05, y - 0.05, 0.0, x + 0.05, y + 0.05, 2.5, bevel=0.008)
    b.box("oak", x0 - 0.15, y0 - 0.15, 2.5, x1 + 0.15, y1 + 0.1, 2.62, bevel=0.015)
    b.box("EMIT_warm", x0 - 0.15, y0 - 0.155, 2.52, x1 + 0.15, y0 - 0.15, 2.6, bevel=0)
    # projector on a stand at the window
    py = y0 + 1.15
    b.box("metal_black", x0 + 0.15, py - 0.35, 0.0, x0 + 0.6, py + 0.35, 1.05, bevel=0.01)
    b.box("metal_dark", x0 + 0.12, py - 0.2, 1.05, x0 + 0.62, py + 0.2, 1.33, bevel=0.03)
    b.cyl("metal_black", x0 + 0.12, py, 1.19, 0.08, 0.1, n=10, axis="x", r2=0.09)
    b.cyl("EMIT_lamp", x0 + 0.1, py, 1.19, 0.06, 0.03, n=10, axis="x")
    for k in range(2):   # film reels on the roof, facing the camera
        rx = x0 + 0.65 + k * 0.95
        b.box("metal_black", rx - 0.03, y0 + 1.05, 2.62, rx + 0.03, y0 + 1.15, 2.9, bevel=0)
        b.cyl("metal_dark", rx, y0 + 1.0, 2.98, 0.36, 0.04, n=16, axis="y")
        for a in range(3):
            t = math.radians(90 + 120 * a)
            b.cyl("screen_bezel", rx + 0.18 * math.cos(t), y0 + 0.995, 2.98 + 0.18 * math.sin(t), 0.08, 0.05, n=8,
                  axis="y")
        b.cyl("metal_brushed", rx, y0 + 0.99, 2.98, 0.05, 0.06, n=8, axis="y")


def _popcorn_cart(b):
    """Popcorn cart facing -Y (origin floor centre): striped body, glass case of
    popcorn, big wheels, a striped canopy with a glowing sign."""
    b.box("od_red", -0.8, -0.3, 0.3, 0.8, 0.3, 1.0, bevel=0.02)
    for k in range(5):
        b.box("od_cream", -0.7 + k * 0.32, -0.305, 0.35, -0.56 + k * 0.32, -0.3, 0.95, bevel=0)
    b.box("od_cream", -0.85, -0.35, 1.0, 0.85, 0.35, 1.04, bevel=0.01)
    for sx in (-1, 1):
        b.cyl("metal_black", sx * 0.86, 0.0, 0.32, 0.32, 0.05, n=16, axis="x")
        b.cyl("od_cream", sx * 0.87, 0.0, 0.32, 0.08, 0.05, n=8, axis="x")
    b.box("metal_black", -0.2, -0.05, 0.0, -0.1, 0.05, 0.3, bevel=0)
    b.box("GLASS_case", -0.6, -0.25, 1.04, 0.3, 0.25, 1.62, bevel=0)
    b.box("prod_yellow", -0.57, -0.22, 1.04, 0.27, 0.22, 1.25, bevel=0.02)
    for k in range(7):
        b.ico("prod_white", -0.5 + k * 0.12, -0.05 + 0.08 * (k % 2), 1.27, 0.05, subdiv=1)
    b.box("od_red", -0.63, -0.28, 1.62, 0.33, 0.28, 1.7, bevel=0.01)
    b.box("metal_black", 0.4, -0.2, 1.04, 0.75, 0.2, 1.3, bevel=0.01)       # cups dispenser
    for k in range(3):
        b.cyl("od_red", 0.48 + k * 0.12, -0.1, 1.3, 0.04, 0.12, n=8, r2=0.05)
    for sx in (-1, 1):
        b.box("metal_black", sx * 0.75 - 0.02, 0.28, 1.04, sx * 0.75 + 0.02, 0.32, 2.35, bevel=0)
    n = 8
    for i in range(n):
        x0 = -0.95 + i * 1.9 / n
        b.prism("od_cream" if i % 2 else "od_red", [(0.35, 2.35), (-0.5, 2.15), (-0.5, 2.18), (0.35, 2.38)],
                x0, x0 + 1.9 / n, axis="x", bevel=0)
    b.box("metal_black", -0.7, -0.53, 2.2, 0.7, -0.49, 2.55, bevel=0.01)
    b.text("EMIT_sign_red", "POPCORN", 0.0, -0.535, 2.375, 0.17, res=1, depth=0.004)


def _marquee(b, x0, x1, y, z0=1.5, z1=2.85):
    """Marquee sign on two posts: a red board, a lightbox with lettering and a
    border of bulbs."""
    for x in (x0 + 0.3, x1 - 0.3):
        b.box("metal_black", x - 0.05, y - 0.05, 0.0, x + 0.05, y + 0.05, z1, bevel=0.008)
    b.box("od_red", x0, y - 0.08, z0, x1, y + 0.08, z1, bevel=0.02)
    b.box("EMIT_sign", x0 + 0.22, y - 0.085, z0 + 0.2, x1 - 0.22, y - 0.08, z1 - 0.2, bevel=0)
    xm = (x0 + x1) / 2
    b.text("od_red", "OPEN AIR", xm, y - 0.09, (z0 + z1) / 2 + 0.22, 0.32, res=1)
    b.text("od_red", "CINEMA", xm, y - 0.09, (z0 + z1) / 2 - 0.2, 0.38, res=1)
    nx = int((x1 - x0) / 0.4)
    for i in range(nx + 1):
        x = x0 + 0.1 + i * (x1 - x0 - 0.2) / nx
        for z in (z0 + 0.1, z1 - 0.1):
            b.ico("EMIT_warm", x, y - 0.1, z, 0.04, subdiv=1)
    nz = int((z1 - z0) / 0.4)
    for i in range(1, nz):
        z = z0 + 0.1 + i * (z1 - z0 - 0.2) / nz
        for x in (x0 + 0.1, x1 - 0.1):
            b.ico("EMIT_warm", x, y - 0.1, z, 0.04, subdiv=1)


def open_air_cinema(b):
    W = 32.0
    _setup(b, extra={"metal_dark": "metal_black", "concrete": "concrete_dark", "EMIT_sign_amber": "EMIT_warm",
                     "EMIT_sign": "EMIT_lamp", "od_green": "plant", "bark": "wood_dark", "leaves": "plant",
                     "prod_white": "od_cream", "od_planter": "concrete_dark"})
    b.smooth_mats |= {"prod_red", "prod_yellow", "od_aqua", "od_coral", "prod_white"}
    _decking(b, 0.0, W, 0.0, D, pitch=0.3)
    b.box("od_turf", 3.6, 0.6, 0.02, 14.0, 7.35, TURF_Z, bevel=0)
    _glass_rail(b, 0.0, W, 0.1)
    _glass_rail(b, 0.16, 7.6, 0.1, along="y")
    _glass_rail(b, 0.16, 7.6, W - 0.1, along="y")
    # back parapet with a metal cap and planters
    b.box("concrete", 0.0, 7.68, 0.0, W, D, 0.75, bevel=0.012)
    b.box("metal_black", 0.0, 7.65, 0.75, W, D, 0.8, bevel=0.006)
    for (x0, x1) in ((3.6, 7.6), (10.0, 14.0), (17.8, 20.2), (23.0, 25.4)):
        _planter(b, x0, 7.22, x1, 7.62, h=0.45, box="od_planter")

    _screen(b)
    # six rows facing the screen (-X): two of bean bags, four of deck chairs
    beans = ("prod_red", "prod_yellow", "od_aqua", "od_coral")
    for k in range(N_ROWS):
        x = ROW_X0 + k * ROW_DX
        for j in range(N_SEATS):
            y = SEAT_Y0 + j * SEAT_DY
            with b.at(x, y, TURF_Z, rz=-90):
                if k < 3:
                    _bean_bag(b, beans[(j + 2 * k) % 4])
                    b.anchor("seat", *BEAN_HIP, tag="cinema")
                else:
                    _deck_chair(b, *((("od_red", "od_cream"), ("od_blue", "od_cream"))[(j + k) % 2]))
                    b.anchor("seat", *DECK_HIP, tag="cinema")

    # projector booth behind the seats, its projectionist at the projector
    _projector_booth(b, 15.4, 17.6, 3.2, 5.7)
    b.anchor("staff", 16.5, 4.35, 0.02, facing=-90, tag="projector")
    # popcorn cart with its queue (front of the queue first)
    with b.at(21.2, 3.9, 0.02):
        _popcorn_cart(b)
    b.anchor("staff", 21.2, 4.75, 0.02, facing=0, tag="snacks")
    for (x, y, f) in ((21.2, 3.05, 180), (20.3, 2.75, 90), (19.5, 2.75, 90), (18.7, 2.75, 90)):
        b.anchor("stand", x, y, 0.02, facing=f, tag="snacks")
    # high tables and a bin by the cart, the marquee at the right end
    for (x, y) in ((24.2, 2.1), (25.8, 3.3)):
        b.cyl("metal_black", x, y, 0.02, 0.2, 0.03, n=12)
        b.cyl("metal_black", x, y, 0.05, 0.03, 1.0, n=8)
        b.cyl("oak", x, y, 1.05, 0.3, 0.04, n=16, bevel=0.008)
        b.cyl("EMIT_warm", x, y, 1.09, 0.035, 0.07, n=8)
    b.cyl("od_green", 23.0, 5.4, 0.02, 0.22, 0.8, n=12, r2=0.24)
    b.cyl("metal_black", 23.0, 5.4, 0.82, 0.25, 0.04, n=12)
    _marquee(b, 26.2, 30.6, 6.3)
    with b.at(31.3, 1.0, 0.02):
        plant(b, h=1.6, pot_r=0.26, pot="od_planter", leaf="leaves", style="ficus")
    with b.at(31.3, 6.9, 0.02):
        plant(b, h=1.3, pot_r=0.22, pot="od_planter", leaf="plant", style="blades")

    # festoon lights criss-crossing on posts along the front and back
    xs = (3.6, 9.4, 15.2, 21.0, 26.8)
    for x in xs:
        _post(b, x, 0.45, 3.5)
        _post(b, x, 7.05, 3.5)
    for i in range(len(xs) - 1):
        a = (xs[i], 0.45, 3.4)
        c = (xs[i + 1], 7.05, 3.4)
        d_ = (xs[i], 7.05, 3.4)
        e = (xs[i + 1], 0.45, 3.4)
        _string_lights(b, a, c, sag=0.45, spans=1, bulbs_per_span=10)
        _string_lights(b, d_, e, sag=0.45, spans=1, bulbs_per_span=10)
