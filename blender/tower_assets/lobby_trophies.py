"""Racing trophies: the lobby trophy cabinet and the cup that goes in it.

Lobby props like the feature props in lobby_styles.py: origin at the bottom centre,
the front faces -y, and the game places them (the cabinet stands against the back wall
of the ground-floor lobby). No text or logos anywhere: the plaques are blank brass.

    lobby_trophy_cabinet  a tall display cabinet, exactly 1.8 wide (x), 2.3 tall (z) and
                          0.5 deep (y). A dark walnut plinth (0.32 tall: base shoe, a
                          recessed band with a blank brass plaque on a dark mount, a cap),
                          a slim walnut case (5 cm front posts, a back board, a 4.5 cm top
                          slab), glass front and sides, a deep green felt back and floor,
                          a warm light strip just behind the glass under the top, and three
                          EMPTY glass shelves on little brass clips. The plinth and the top
                          use the full 1.8 x 0.5 footprint; the case between them is set in
                          1.5 cm at the front and sides (5 mm at the back).
    lobby_trophy_cup      a two-handled cup in polished gold on a small black marble plinth:
                          0.24 wide over the handles (x), 0.42 tall (z), 0.16 deep (y, the
                          rim). Bowl, stem and foot are one lathe (_lathe); the handles are
                          flat strap loops (_strap) in the x-z plane.

Shelf contract (the game puts the cups on the shelves; Blender axes, game z = -y):
    shelf tops      z = 0.62, 1.22, 1.82 exactly (SHELF_TOPS); shelves are 12 mm glass
    shelf span      x -0.849 .. 0.849 (1.698); inside width between the side glass 1.704
    shelf depth     y -0.126 .. 0.198 (0.324): front edge 0.08 behind the front glass
                    (inner face y = -0.206), back edge on the felt (front face y = 0.198)
    clear height    0.588 above the two lower shelves, 0.435 above the top one (top slab
                    underside z = 2.255), so a 0.42 cup fits on every shelf
    below shelf 1   the felt-lined case floor at z = 0.33 (an open bay, no shelf)
"""

import math

from . import materials
from .rooms import ROOM_ALIAS

R = materials.register
R("tc_felt", "#1F4A36", 0.95)            # deep green felt: cabinet back and floor
R("GLASS_tc_case", "#7F8F8B", 0.05, alpha=0.25)   # front and side glass: darker than GLASS_case
                                                  # so the felt and the cups read through it
R("GLASS_tc_shelf", "#9FC2B6", 0.05, alpha=0.35)  # shelves: a touch of green-edged glass

# --- cabinet layout (Blender axes; see the shelf contract above) ----------------------
CAB_W2, CAB_D2, CAB_H = 0.9, 0.25, 2.3   # half width, half depth, height
PLINTH = 0.32                            # top of the plinth cap
TOP_Z = 2.255                            # underside of the top slab
SHELF_TOPS = (0.62, 1.22, 1.82)
SHELF_T = 0.012
SHELF_X2 = 0.849                         # shelves run x -0.849 .. 0.849
SHELF_Y0, SHELF_Y1 = -0.126, 0.198       # front edge .. felt face
GLASS_IN = 0.852                         # inner faces of the side glass (x = +-0.852)


def lobby_trophy_cabinet(b):
    """A walnut trophy cabinet, 1.8 wide, 2.3 tall, 0.5 deep, facing the front (-y),
    with three empty glass shelves (tops at z = 0.62, 1.22, 1.82)."""
    b.alias.update(ROOM_ALIAS)
    W2, D2, H = CAB_W2, CAB_D2, CAB_H
    # plinth: base shoe, recessed band, cap (the case floor sits on the cap)
    b.box("walnut", -W2, -D2, 0.0, W2, D2, 0.05, bevel=0.008)
    b.box("walnut", -0.89, -0.242, 0.045, 0.89, 0.248, 0.285, bevel=0.004)
    b.box("walnut", -W2, -D2, 0.28, W2, D2, PLINTH, bevel=0.008)
    b.box("wood_dark", -0.17, -0.245, 0.115, 0.17, -0.24, 0.215, bevel=0.003)        # plaque mount
    b.box("brass", -0.15, -0.248, 0.13, 0.15, -0.243, 0.2, bevel=0.002)             # blank plaque
    # case: front posts, back board, top slab (ends overlap so no faces coincide)
    for s in (-1, 1):
        b.box("walnut", s * 0.835, -0.235, PLINTH - 0.005, s * 0.885, -0.185, TOP_Z + 0.005, bevel=0.006)
    b.box("walnut", -0.885, 0.205, PLINTH - 0.005, 0.885, 0.245, TOP_Z + 0.005, bevel=0.006)
    b.box("walnut", -W2, -D2, TOP_Z, W2, D2, H, bevel=0.01)
    b.cyl("brass", 0.86, -0.238, 1.05, 0.008, 0.004, n=8, axis="y")                 # lock on the right post
    # glass front and sides, their edges buried in the posts, plinth and top
    gz0, gz1 = PLINTH - 0.01, TOP_Z + 0.005
    b.box("GLASS_tc_case", -0.845, -0.214, gz0, 0.845, -0.206, gz1, bevel=0)
    for s in (-1, 1):
        b.box("GLASS_tc_case", s * GLASS_IN, -0.19, gz0, s * (GLASS_IN + 0.008), 0.21, gz1, bevel=0)
    # deep green felt back and floor (ends tucked into the glass and the back board)
    b.box("tc_felt", -0.856, SHELF_Y1, gz0, 0.856, 0.21, gz1, bevel=0)
    b.box("tc_felt", -0.856, -0.21, gz0, 0.856, 0.2, PLINTH + 0.01, bevel=0)
    # warm light strip just behind the front glass, under the top
    b.box("EMIT_warm", -0.83, -0.198, TOP_Z - 0.019, 0.83, -0.176, TOP_Z + 0.004, bevel=0)
    # three empty glass shelves on brass clips (clips 1 mm below the glass)
    for zt in SHELF_TOPS:
        b.box("GLASS_tc_shelf", -SHELF_X2, SHELF_Y0, zt - SHELF_T, SHELF_X2, SHELF_Y1 + 0.004, zt, bevel=0)
        for s in (-1, 1):
            for y in (-0.105, 0.17):
                b.box("brass", s * 0.829, y - 0.01, zt - SHELF_T - 0.008,
                      s * (GLASS_IN + 0.003), y + 0.01, zt - SHELF_T - 0.001, bevel=0)


# --- trophy cup ---------------------------------------------------------------------
def _lathe(b, mat, profile, n=16):
    """Revolve an (r, z) profile around local Z. Start and end the profile on the axis
    (r = 0) and the surface comes out closed."""
    rings = [[(r * math.cos(2 * math.pi * j / n), r * math.sin(2 * math.pi * j / n), z)
              for j in range(n)] for (r, z) in profile]
    b.loft(mat, rings, cap0=False, cap1=False)


def _catmull(pts, per=2):
    """Catmull-Rom through 2D points, `per` samples per span (ends included)."""
    ext = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        for k in range(per):
            t = k / per
            out.append(tuple(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
                                    + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
                                    + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t ** 3)
                             for c in range(2)))
    out.append(tuple(pts[-1]))
    return out


def _strap(b, mat, pts, half_w, half_t, nv=6, per=2):
    """Flat strap along a curve in the x-z plane (y = 0): an elliptical section half_w
    across (along y) and half_t thick (in the plane), capped at both ends."""
    path = _catmull(pts, per)
    rings = []
    for i, (x, z) in enumerate(path):
        a = path[max(i - 1, 0)]
        c = path[min(i + 1, len(path) - 1)]
        tx, tz = c[0] - a[0], c[1] - a[1]
        L = math.hypot(tx, tz)
        nx, nz = -tz / L, tx / L                      # in-plane normal
        rings.append([(x + half_t * math.sin(2 * math.pi * k / nv) * nx,
                       half_w * math.cos(2 * math.pi * k / nv),
                       z + half_t * math.sin(2 * math.pi * k / nv) * nz) for k in range(nv)])
    b.loft(mat, rings)


# bowl, stem and foot: outside bottom-up, over the rim, inside top-down
CUP_PROFILE = [
    (0.000, 0.074), (0.048, 0.074), (0.048, 0.084),                    # foot (sunk 1 mm into the plinth)
    (0.034, 0.098), (0.015, 0.118), (0.011, 0.134),                    # foot dome
    (0.017, 0.147), (0.010, 0.162),                                    # knop and stem
    (0.040, 0.204), (0.062, 0.232), (0.072, 0.275), (0.074, 0.345),    # bowl
    (0.080, 0.410), (0.080, 0.420),                                    # flared rim (r 0.08 = 0.16 deep)
    (0.073, 0.420), (0.066, 0.360), (0.054, 0.262), (0.000, 0.240),    # inside of the bowl
]
# right-hand handle centreline (x, z): from under the rim, out, down and back into the bowl
# (the spline peaks at x = 0.115, + 5 mm strap = 0.12: 0.24 over both handles)
CUP_HANDLE = [(0.072, 0.388), (0.098, 0.396), (0.115, 0.368), (0.1095, 0.322),
              (0.089, 0.284), (0.063, 0.270)]


def lobby_trophy_cup(b):
    """A two-handled trophy cup in polished gold on a small black marble plinth:
    0.24 wide over the handles (x), 0.42 tall, 0.16 deep (y); the front faces -y."""
    b.alias.update(ROOM_ALIAS)
    b.smooth_mats.add("gold")                     # smooth by angle: no weighted-normal ripples
    b.box("stone_dark", -0.065, -0.065, 0.0, 0.065, 0.065, 0.048, bevel=0.004)
    b.box("stone_dark", -0.054, -0.054, 0.046, 0.054, 0.054, 0.075, bevel=0.004)
    b.box("gold", -0.032, -0.067, 0.013, 0.032, -0.063, 0.033, bevel=0)              # blank plate
    _lathe(b, "gold", CUP_PROFILE, n=16)
    for s in (-1, 1):
        with b.at(s=(s, 1, 1)):
            _strap(b, "gold", CUP_HANDLE, 0.0095, 0.005, nv=6, per=2)
