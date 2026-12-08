"""Horse racing: the Stable Block, the street-level yard where the player keeps their
racehorses.

Same frame as rooms.py: x in [0, W] (W = tiles * 2), y in [0, 8] going back from the
open front, z in [0, 3.7]. Like the street-level plazas in rooms_outdoor.py it is open
to the sky: no ceiling, no side walls and no painted backdrop, so the game's sky,
weather and skyline show through behind and above it, and people walk straight in from
the pavement (no front balustrade). Its edges stay low (1.1 m at most): the paddock's
post-and-rail fence and a clipped hedge along the back on the right, a planter and hay
bales at the left end. The one exception is the stable building on the left: it is a
building, not an edge, so its back wall rises to the eaves (2.6 m), still under its own
roof. The weathervane on the cupola and the lamp post both top out at exactly 3.7 m so
the size check sees the full height. No text anywhere: the nameplates over the stall
doors are blank brass plates.

    stable_block  (10 tiles, street level) a warm timber stable row across the back of
                  the left two-thirds (x 0.3 - 12.7, front wall face at y = 5.2): three
                  stalls with two-part stable doors (bottom half closed, dark green with
                  an X brace and a chew strip on top; top half folded back flat against
                  the wall), a horse looking out over each half door (bay with a star,
                  chestnut with a flaxen mane and a blaze, grey), white door frames, wall
                  lanterns, a tack-room door with a horseshoe over it at the right end,
                  a red-brown tiled roof with white fascias, and a white louvred cupola
                  with a weathervane on the ridge. In front a yard of setts with a stone
                  apron and a drain along the stalls: three hay bales and a mounting
                  block at the left end, a wheelbarrow of hay, a saddle and white pad on
                  a timber saddle horse, a galvanised water trough, two planters with
                  clipped box balls, a low round flower bed in the middle (kept under
                  0.45 m so it never hides the stall doors), one lamp post. On the right
                  a sand turnout paddock
                  (x 13.3 - 19.75, y 0.6 - 7.35) with white post-and-rail fencing, a
                  five-bar gate in its front fence, a green rug with red binding folded
                  over the front rail, and a bay horse standing in it.

Horse pieces (for reuse, e.g. a race track): _horse_head (own frame: poll at the origin,
face running down local -Y, forehead toward +Z; tilt it with b.at(..., rx=pitch)), _neck
(crest and throat profiles on the midline of a horse facing -Y) and _horse (a whole
horse facing -Y, hooves on z = 0, about 2.5 m nose to tail, 1.6 m at the withers).
Coats are rc_bay / rc_chestnut / rc_grey; manes, points and hooves use hair, rc_hay
(flaxen) or paint_white.

Anchor tags (b.anchor, see rooms.py for the types):
    stable_block  stand groom (in the yard: at the first stall door, by the saddle, by
                  the water trough)
"""

import math

from . import materials
from .rooms import D, H
from .rooms_outdoor import _hedge_wall, _lamp_post, _paving, _setup   # also registers od_cobble, od_aqua, od_red

R = materials.register
# --- stable building ------------------------------------------------------------------
R("rc_timber", "#B58A5C", 0.7)            # warm timber cladding, saddle horse
R("rc_dark", "#2A211B", 0.9)              # inside the stalls, board seams, planter soil
R("rc_door", "#2F5540", 0.55)             # dark green stable doors, cupola louvres, barrow
R("rc_roof", "#8A3E2C", 0.8)              # red-brown roof tiles
# --- yard and paddock -----------------------------------------------------------------
R("rc_sand", "#DCC9A0", 0.95)             # paddock sand
R("rc_hay", "#D9BC6A", 0.95)              # hay bales, the chestnut's flaxen mane
# --- horses -----------------------------------------------------------------------------
R("rc_bay", "#7E4526", 0.6)
R("rc_chestnut", "#A8562A", 0.6)
R("rc_grey", "#CAC8C3", 0.65)

W = 20.0
SETT = 0.01                               # top of the setts (people stand on this)
# stable building: front wall face at ST_Y0, back wall face at ST_Y1
ST_X0, ST_X1, ST_Y0, ST_Y1 = 0.3, 12.7, 5.2, 7.6
EAVE = 2.6                                # wall tops; the roof underside passes through them
PITCH = 24.0                              # roof pitch, degrees
RIDGE_Y = (ST_Y0 + ST_Y1) / 2
RIDGE_Z = EAVE + (RIDGE_Y - ST_Y0) * math.tan(math.radians(PITCH))   # roof underside at the ridge
ROOF_T = 0.07
WALL_D = 0.5                              # deep front wall: the open top halves look into dark stalls
DOOR_W, DOOR_H, HALF_Z = 1.2, 2.1, 1.25   # stall door opening; the bottom half door's top
STALL_X = (2.1, 5.3, 8.5)                 # stall door centres
TACK_X, TACK_W = 11.4, 1.0                # tack-room door
DOOR_Y = ST_Y0 + 0.08                     # front face of the doors (set back in the frame)
# paddock fence lines
PX0, PX1, PY0, PY1 = 13.3, 19.75, 0.6, 7.35
GATE = (13.75, 15.25)
SAND = 0.03
RAIL_POST = 1.04                          # post tops; the pyramid caps reach 1.1

# horses over the stall doors: coat, mane, muzzle, blaze, star, turn (deg, + toward +X)
STALL_HORSES = (
    ("rc_bay", "hair", "hair", False, True, 14.0),
    ("rc_chestnut", "rc_hay", None, True, False, -8.0),
    ("rc_grey", "paint_white", "concrete_dark", False, False, 18.0),
)


# =====================================================================
# horses
# =====================================================================
HEAD_L = 0.58
# head profile from the poll (t = 0) to the muzzle (t = 1): half-width, half-depth and the
# section's centre offset toward the forehead (+Z). The deep round part is the jowl.
HEAD = ((0.0, 0.07, 0.08, 0.0), (0.1, 0.1, 0.14, -0.045), (0.28, 0.105, 0.155, -0.06),
        (0.5, 0.085, 0.12, -0.035), (0.72, 0.068, 0.09, -0.015), (0.88, 0.07, 0.085, -0.01),
        (0.97, 0.06, 0.07, -0.012), (1.0, 0.035, 0.035, -0.012))
COATS = {"rc_bay", "rc_chestnut", "rc_grey", "hair", "leather_tan", "leaves_dark"}


def _head_at(t):
    """Interpolated (half-width, half-depth, offset) of the head at t."""
    for (t0, w0, h0, o0), (t1, w1, h1, o1) in zip(HEAD, HEAD[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0)
            return w0 + k * (w1 - w0), h0 + k * (h1 - h0), o0 + k * (o1 - o0)
    return HEAD[-1][1:]


def _ring(w, h, o, y, n=12):
    return [(w * math.cos(2 * math.pi * k / n), y, o + h * math.sin(2 * math.pi * k / n)) for k in range(n)]


def _band(b, mat, t0, t1, grow=0.008):
    """A strap all the way round the head between t0 and t1 (noseband)."""
    rings = []
    for t in (t0, t1):
        w, h, o = _head_at(t)
        rings.append(_ring(w + grow, h + grow, o, -t * HEAD_L))
    b.loft(mat, rings, cap0=False, cap1=False)


def _horse_head(b, coat, mane, muzzle=None, blaze=False, star=False, halter="od_red"):
    """Horse head in its own frame: the poll (top of the head between the ears) at the
    origin, the face running down local -Y to the muzzle at y = -HEAD_L, the forehead
    toward +Z, the jaw toward -Z. Ears, eyes, nostrils, a forelock, an optional dark
    muzzle, a white blaze or star, and a headcollar."""
    L = HEAD_L
    b.loft(coat, [_ring(w, h, o, -t * L) for (t, w, h, o) in HEAD])
    if muzzle:
        b.sphere(muzzle, 0.0, -0.525, -0.014, 1.0, u=10, v=6, scale=(0.073, 0.068, 0.078))
    ny = -0.579 if muzzle else -0.565
    up = (0.0, math.sin(math.radians(55)), math.cos(math.radians(55)))
    for sx in (-1, 1):
        b.ico("hair", sx * 0.04, ny, 0.004, 0.017, subdiv=1, scale=(0.8, 0.6, 1.25))        # nostrils
        b.ico("hair", sx * 0.088, -0.13, 0.03, 0.021, subdiv=1, scale=(0.55, 1.0, 0.9))     # eyes
        d = (sx * 0.26, 0.9 * up[1] - 0.2, 0.9 * up[2] + 0.25)                            # ears: up, a bit forward
        k = 0.155 / math.sqrt(sum(c * c for c in d))
        base = (sx * 0.047, 0.004, 0.05)
        b.rod(coat, base, tuple(base[i] + k * d[i] for i in range(3)), 0.033, n=5, r2=0.004)
    b.sphere(mane, 0.0, -0.075, 0.094, 1.0, u=8, v=5, scale=(0.044, 0.085, 0.026))         # forelock
    if blaze:      # white stripe down the face, a thin strip hugging the forehead line
        rings = []
        for t in (0.13, 0.28, 0.5, 0.72, 0.88, 0.95):
            w, h, o = _head_at(t)
            bw = 0.022 + 0.018 * (t > 0.85)
            z = o + h
            rings.append([(-bw, -t * L, z - 0.006), (bw, -t * L, z - 0.006), (bw, -t * L, z + 0.004),
                          (-bw, -t * L, z + 0.004)])
        b.loft("paint_white", rings)
    if star:
        w, h, o = _head_at(0.22)
        b.ico("paint_white", 0.0, -0.22 * L, o + h - 0.002, 0.03, subdiv=1, scale=(0.85, 1.0, 0.25))
    if halter:
        _band(b, halter, 0.64, 0.7)
        w, h, o = _head_at(0.67)
        for sx in (-1, 1):                  # cheek straps up to below the ears
            b.rod(halter, (sx * (w + 0.004), -0.67 * L, o + 0.01), (sx * 0.078, -0.03, 0.0), 0.011, n=5)
        w, h, o = _head_at(0.06)
        pts = [((w + 0.006) * math.cos(math.radians(a)), -0.06 * L, o + (h + 0.006) * math.sin(math.radians(a)))
               for a in (10, 50, 90, 130, 170)]
        for p, q in zip(pts, pts[1:]):      # browband
            b.rod(halter, p, q, 0.011, n=5)


def _neck(b, coat, mane, crest, throat, widths, n=12):
    """Neck lofted between a crest line and a throat line on the midline (y, z), with
    the mane as a strip along the crest falling a little to +X."""
    rings, tops = [], []
    for (cy, cz), (ty, tz), w in zip(crest, throat, widths):
        my, mz = (cy + ty) / 2, (cz + tz) / 2
        hy, hz = (cy - ty) / 2, (cz - tz) / 2
        rings.append([(w * math.cos(2 * math.pi * k / n), my + hy * math.sin(2 * math.pi * k / n),
                       mz + hz * math.sin(2 * math.pi * k / n)) for k in range(n)])
        ln = math.hypot(hy, hz)
        tops.append((cy, cz, hy / ln, hz / ln))
    b.loft(coat, rings)
    strip = []
    for (cy, cz, ny, nz) in tops:
        strip.append([(sx, cy + ny * sn, cz + nz * sn)
                      for (sx, sn) in ((-0.03, -0.02), (0.055, -0.05), (0.05, 0.03), (-0.03, 0.045))])
    b.loft(mane, strip)


# a horse looking out over a stable door, in the stall's frame (wall face at y = 0, before
# STALL_S scales it about the door top); the crest clears the lintel, the throat the door
STALL_CREST = ((0.6, 1.58), (0.3, 1.76), (0.02, 1.87), (-0.2, 1.91))
STALL_THROAT = ((0.6, 1.01), (0.25, 1.23), (0.02, 1.45), (-0.13, 1.69))
STALL_NECK_W = (0.15, 0.14, 0.125, 0.1)
STALL_POLL = (-0.25, 1.87)
STALL_S = 1.12                 # a touch larger than life so the heads read in the build menu


def _stall_horse(b, cx, coat, mane, muzzle, blaze, star, turn):
    """Head and neck over the half door of the stall centred at cx; the neck comes out of
    the dark stall and the head hangs a little down, turned `turn` degrees."""
    with b.at(cx, ST_Y0, HALF_Z * (1 - STALL_S), rz=turn, s=STALL_S):
        _neck(b, coat, mane, STALL_CREST, STALL_THROAT, STALL_NECK_W)
        with b.at(0.0, STALL_POLL[0], STALL_POLL[1], rx=55):
            _horse_head(b, coat, mane, muzzle=muzzle, blaze=blaze, star=star)


def _leg(b, coat, points, top, low, sock=None):
    """One leg from a list of (x, y, z) joints, top to the fetlock; the lower leg from
    the knee / hock down is `low` (black points on a bay), the pastern `sock` if white."""
    (p0, p1, p2, p3) = points
    b.rod(coat, p0, p1, top[0], n=8, r2=top[1])
    b.ico(low, *p1, top[1] * 1.08, subdiv=1)
    b.rod(low, p1, p2, 0.04, n=8, r2=0.037)
    b.ico(sock or low, *p2, 0.047, subdiv=1)
    b.rod(sock or low, p2, p3, 0.038, n=8, r2=0.042)
    b.cyl("hair", p3[0], p3[1] - 0.01, 0.0, 0.06, 0.085, n=10, r2=0.046)      # hoof


def _horse(b, coat="rc_bay", mane="hair", points="hair", muzzle="hair", blaze=False, star=True):
    """A whole horse standing square-ish, facing local -Y, hooves on z = 0; about 2.5 m
    nose to tail, withers at 1.6 m, ears at about 2.2 m."""
    C = coat
    # body lofted from the point of the chest to the buttocks: (y, belly z, back z, half-width)
    body = ((-0.92, 1.08, 1.42, 0.11), (-0.8, 0.93, 1.56, 0.22), (-0.6, 0.86, 1.64, 0.26),
            (-0.35, 0.85, 1.6, 0.29), (0.0, 0.87, 1.55, 0.3), (0.35, 0.92, 1.58, 0.29),
            (0.6, 0.98, 1.63, 0.28), (0.82, 1.06, 1.6, 0.23), (0.95, 1.22, 1.5, 0.11))
    b.loft(C, [[(w * math.cos(2 * math.pi * k / 12), y,
                 (z0 + z1) / 2 + (z1 - z0) / 2 * math.sin(2 * math.pi * k / 12)) for k in range(12)]
               for (y, z0, z1, w) in body])
    for sx in (-1, 1):
        b.sphere(C, sx * 0.15, -0.6, 1.08, 1.0, u=8, v=6, scale=(0.11, 0.17, 0.26))    # shoulder / forearm
        b.sphere(C, sx * 0.16, 0.6, 1.08, 1.0, u=8, v=6, scale=(0.13, 0.24, 0.3))      # thigh / gaskin
    for sx, dy in ((-1, -0.05), (1, 0.05)):                                        # front legs, one a step ahead
        x = sx * 0.15
        _leg(b, C, ((x, -0.6 + dy, 0.95), (x, -0.62 + dy, 0.52), (x, -0.62 + dy, 0.17), (x, -0.66 + dy, 0.07)),
             (0.08, 0.052), points)
    for sx, dy in ((-1, 0.05), (1, -0.04)):                                        # hind legs, hocks behind
        x = sx * 0.16
        _leg(b, C, ((x, 0.64 + dy, 0.95), (x, 0.8 + dy, 0.55), (x, 0.75 + dy, 0.17), (x, 0.71 + dy, 0.07)),
             (0.1, 0.058), points, sock="paint_white" if sx < 0 else None)
    tail = ((0.0, 0.86, 1.52), (0.0, 0.99, 1.38), (0.0, 1.05, 1.1), (0.0, 1.05, 0.82), (0.0, 1.02, 0.6))
    radii = (0.05, 0.06, 0.07, 0.065, 0.03)
    for i in range(4):
        b.rod(mane, tail[i], tail[i + 1], radii[i], n=8, r2=radii[i + 1])
    _neck(b, C, mane, ((-0.5, 1.6), (-0.78, 1.84), (-0.98, 1.99), (-1.12, 2.1)),
          ((-0.82, 1.15), (-0.95, 1.4), (-1.02, 1.66), (-1.03, 1.92)), (0.19, 0.15, 0.12, 0.1))
    with b.at(0.0, -1.17, 2.08, rx=62):
        _horse_head(b, C, mane, muzzle=muzzle, blaze=blaze, star=star)


# =====================================================================
# stable building
# =====================================================================
def _seams(b, x0, x1, z0, z1, pitch=0.21, start=0.32):
    """Horizontal board seams on the front wall face between z0 and z1."""
    z = start
    while z < z1 - 0.05:
        if z > z0 + 0.03:
            b.quad_y("rc_dark", x0, z - 0.007, x1, z + 0.007, ST_Y0 - 0.002)
        z += pitch


def _quad_x(b, mat, y0, z0, y1, z1, x):
    """Rectangle in a YZ plane at x, facing +X."""
    b.poly(mat, [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)])


def _frame(b, x0, x1, top):
    """White door frame round an opening x0 - x1, 0 - top."""
    y0, y1 = ST_Y0 - 0.04, ST_Y0 + 0.01
    b.box("paint_white", x0 - 0.07, y0, 0.0, x0, y1, top, bevel=0)
    b.box("paint_white", x1, y0, 0.0, x1 + 0.07, y1, top, bevel=0)
    b.box("paint_white", x0 - 0.07, y0, top, x1 + 0.07, y1, top + 0.07, bevel=0)


def _x_brace(b, mat, cx, x_half, z0, z1, y, t=0.02, w=0.075):
    """Two diagonal battens from corner to corner of x in cx +- x_half, z0 - z1, on the
    door face at y (protruding t toward -Y)."""
    L = math.hypot(2 * x_half, z1 - z0)
    ang = math.degrees(math.atan2(z1 - z0, 2 * x_half))
    for s in (-1, 1):
        dt = 0.004 if s > 0 else 0.0            # one batten over the other (coplanar faces flicker)
        with b.at(cx, y, (z0 + z1) / 2, ry=s * ang):
            b.box(mat, -L / 2 + 0.03, -t - dt, -w / 2, L / 2 - 0.03, 0.0, w / 2, bevel=0)


def _stall_door(b, cx):
    """Two-part stable door: the bottom half closed (raised frame, X brace, hinges, bolt,
    chew strip on top), the top half folded back flat against the wall on the left."""
    x0, x1 = cx - DOOR_W / 2 + 0.02, cx + DOOR_W / 2 - 0.02
    y = DOOR_Y
    b.box("rc_door", x0, y, 0.03, x1, y + 0.05, HALF_Z, bevel=0.008)
    for k in range(1, 6):                                       # boards
        xs = x0 + k * (x1 - x0) / 6
        b.quad_y("rc_dark", xs - 0.004, 0.12, xs + 0.004, HALF_Z - 0.1, y - 0.001)
    f = 0.085                                                   # raised frame
    b.box("rc_door", x0, y - 0.02, 0.03, x1, y, 0.03 + f, bevel=0)
    b.box("rc_door", x0, y - 0.02, HALF_Z - f, x1, y, HALF_Z, bevel=0)
    b.box("rc_door", x0, y - 0.02, 0.03 + f, x0 + f, y, HALF_Z - f, bevel=0)
    b.box("rc_door", x1 - f, y - 0.02, 0.03 + f, x1, y, HALF_Z - f, bevel=0)
    _x_brace(b, "rc_door", cx, (x1 - x0) / 2 - f, 0.03 + f, HALF_Z - f, y - 0.002)
    b.box("metal_black", x0 - 0.01, y - 0.01, HALF_Z, x1 + 0.01, y + 0.06, HALF_Z + 0.02, bevel=0.004)   # chew strip
    for z in (0.28, 0.98):                                      # strap hinges, a bolt
        b.box("metal_black", x0 - 0.04, y - 0.03, z, x0 + 0.36, y - 0.02, z + 0.04, bevel=0)
    b.box("metal_black", x1 - 0.2, y - 0.04, 0.9, x1 - 0.05, y - 0.02, 0.94, bevel=0.004)
    b.box("metal_black", x1 - 0.14, y - 0.06, 0.88, x1 - 0.11, y - 0.02, 0.96, bevel=0.004)
    # top half, swung right round onto the wall face
    lx1 = cx - DOOR_W / 2 - 0.09
    lx0 = lx1 - (DOOR_W - 0.1)
    ly0, ly1 = ST_Y0 - 0.1, ST_Y0 - 0.05
    z0, z1 = HALF_Z + 0.04, DOOR_H - 0.02
    b.box("rc_door", lx0, ly0, z0, lx1, ly1, z1, bevel=0.008)
    for (a0, a1, c0, c1) in ((lx0, lx1, z0, z0 + 0.075), (lx0, lx1, z1 - 0.075, z1),
                             (lx0, lx0 + 0.075, z0 + 0.075, z1 - 0.075), (lx1 - 0.075, lx1, z0 + 0.075, z1 - 0.075)):
        b.box("rc_door", a0, ly0 - 0.015, c0, a1, ly0, c1, bevel=0)
    for z in (z0 + 0.15, z1 - 0.19):
        b.box("metal_black", lx1 - 0.36, ly0 - 0.025, z, lx1 + 0.04, ly0 - 0.015, z + 0.04, bevel=0)
    b.rod("metal_black", (lx0 + 0.06, ly0 - 0.02, z0 + 0.4), (lx0 - 0.02, ST_Y0 - 0.01, z0 + 0.4), 0.008, n=4)


def _tack_door(b, cx):
    """Full-height tack-room door: raised panels, a small dark four-pane window, a brass
    knob and a kick plate, a horseshoe (points up) over the frame."""
    x0, x1 = cx - TACK_W / 2 + 0.02, cx + TACK_W / 2 - 0.02
    y, top = DOOR_Y, DOOR_H - 0.02
    b.box("rc_door", x0, y, 0.03, x1, y + 0.05, top, bevel=0.008)
    f = 0.09
    for (a0, a1, c0, c1) in ((x0 + f, x1 - f, top - f, top), (x0 + f, x1 - f, 0.03, 0.03 + f),
                             (x0 + f, x1 - f, 0.95, 0.95 + f), (x0, x0 + f, 0.03, top), (x1 - f, x1, 0.03, top)):
        b.box("rc_door", a0, y - 0.02, c0, a1, y, c1, bevel=0)
    wx0, wx1, wz0, wz1 = x0 + 0.2, x1 - 0.2, 1.35, 1.88
    b.box("rc_dark", wx0, y - 0.006, wz0, wx1, y, wz1, bevel=0)
    b.box("paint_white", (wx0 + wx1) / 2 - 0.015, y - 0.016, wz0, (wx0 + wx1) / 2 + 0.015, y - 0.004, wz1, bevel=0)
    b.box("paint_white", wx0, y - 0.019, (wz0 + wz1) / 2 - 0.015, wx1, y - 0.004, (wz0 + wz1) / 2 + 0.015, bevel=0)
    _x_brace(b, "rc_door", cx, (x1 - x0) / 2 - f, 0.03 + f, 0.95, y - 0.002)
    b.box("metal_brushed", x0 + 0.02, y - 0.03, 0.04, x1 - 0.02, y - 0.02, 0.11, bevel=0)
    b.sphere("brass", x1 - 0.13, y - 0.05, 1.02, 0.03, u=8, v=5)
    b.box("brass", x1 - 0.16, y - 0.03, 0.96, x1 - 0.1, y - 0.02, 1.08, bevel=0)
    # horseshoe over the frame, open end up (for luck)
    pts = []
    for k in range(10):
        a = math.radians(-35 - k * 290 / 9)
        pts.append((cx + 0.085 * math.sin(a), ST_Y0 - 0.02, 2.35 + 0.095 * math.cos(a)))
    for p, q in zip(pts, pts[1:]):
        b.rod("metal_black", p, q, 0.016, n=5)


def _lantern(b, x):
    """Black wall lantern with a glowing body."""
    y = ST_Y0
    b.box("metal_black", x - 0.025, y - 0.12, 1.98, x + 0.025, y, 2.02, bevel=0)
    b.box("metal_black", x - 0.06, y - 0.19, 1.8, x + 0.06, y - 0.07, 1.83, bevel=0.005)
    b.box("EMIT_lamp", x - 0.05, y - 0.18, 1.83, x + 0.05, y - 0.08, 1.96, bevel=0.004)
    with b.at(x, y - 0.13, 1.96, rz=45):
        b.cyl("metal_black", 0, 0, 0, 0.1, 0.07, n=4, r2=0.02)


def _cupola(b, x):
    """White louvred cupola on the ridge with a red-brown cap; the weathervane's rod
    ends exactly at H."""
    y = RIDGE_Y
    s = 0.26
    b.box("paint_white", x - s, y - s, RIDGE_Z - 0.1, x + s, y + s, RIDGE_Z + 0.28, bevel=0.01)
    for k in range(4):
        z = RIDGE_Z + 0.04 + k * 0.055
        b.box("rc_door", x - s + 0.06, y - s - 0.012, z, x + s - 0.06, y - s + 0.005, z + 0.032, bevel=0)
        for sx in (-1, 1):
            b.box("rc_door", x + sx * s - 0.005, y - s + 0.06, z, x + sx * s + sx * 0.012, y + s - 0.06, z + 0.032,
                  bevel=0)
    zc = RIDGE_Z + 0.28
    b.box("paint_white", x - s - 0.03, y - s - 0.03, zc - 0.02, x + s + 0.03, y + s + 0.03, zc + 0.01, bevel=0.005)
    with b.at(x, y, zc + 0.01, rz=45):
        b.cyl("rc_roof", 0, 0, 0, 0.42, 0.17, n=4, r2=0.0)
    zt = zc + 0.18
    b.sphere("metal_black", x, y, zt, 0.028, u=8, v=5)
    b.cyl("metal_black", x, y, zt, 0.011, H - zt, n=6)
    za = H - 0.045
    with b.at(x, y, za, rz=28):                                   # arrow
        b.cyl("metal_black", -0.17, 0, 0, 0.008, 0.3, n=5, axis="x")
        b.cyl("metal_black", 0.12, 0, 0, 0.032, 0.09, n=4, r2=0.0, axis="x")
        b.box("metal_black", -0.2, -0.004, -0.035, -0.11, 0.004, 0.035, bevel=0)
    zx = H - 0.1                                                  # compass cross (no letters)
    for (dx, dy) in ((1, 0), (0, 1)):
        b.rod("metal_black", (x - 0.13 * dx, y - 0.13 * dy, zx), (x + 0.13 * dx, y + 0.13 * dy, zx), 0.006, n=4)
    for (dx, dy) in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        b.ico("metal_black", x + 0.13 * dx, y + 0.13 * dy, zx, 0.014, subdiv=1)


def _roof(b):
    """Pitched roof over the stable row: red-brown slabs with tile courses on the front
    slope, white fascia and bargeboards, a round ridge cap."""
    c = math.cos(math.radians(PITCH))
    s_ridge = (RIDGE_Y - ST_Y0) / c
    x0, x1 = ST_X0 - 0.2, ST_X1 + 0.2
    t = ROOF_T
    with b.at(0.0, ST_Y0, EAVE, rx=PITCH):                       # front slope, local +Y up the slope
        s0 = -0.28 / c
        b.box("rc_roof", x0, s0, 0.0, x1, s_ridge + 0.04, t, bevel=0)
        n = 9
        for k in range(n):
            s = s0 + k * (s_ridge - s0) / n
            b.box("rc_roof", x0, s, t, x1, s + 0.05, t + 0.025, bevel=0.008, axes="x")
        b.box("paint_white", x0, s0 - 0.025, -0.05, x1, s0, t + 0.01, bevel=0)
        for xb in (x0, x1 - 0.05):
            b.box("paint_white", xb, s0, -0.12, xb + 0.05, s_ridge, 0.0, bevel=0)
    with b.at(0.0, ST_Y1, EAVE, rx=-PITCH):                      # back slope, local -Y up the slope
        s0 = 0.33 / c
        b.box("rc_roof", x0, -s_ridge - 0.04, 0.0, x1, s0, t, bevel=0)
        b.box("paint_white", x0, s0, -0.05, x1, s0 + 0.025, t + 0.01, bevel=0)
        for xb in (x0, x1 - 0.05):
            b.box("paint_white", xb, -s_ridge, -0.12, xb + 0.05, s0, 0.0, bevel=0)
    b.cyl("rc_roof", x0, RIDGE_Y, RIDGE_Z + t / c - 0.01, 0.07, x1 - x0, n=8, axis="x")


def _stable(b):
    """The stable row: deep front wall with door openings, a dark core behind them,
    gable ends, back wall, doors, horses, nameplates, lanterns, roof and cupola."""
    ops = sorted([(cx - DOOR_W / 2, cx + DOOR_W / 2) for cx in STALL_X] +
                 [(TACK_X - TACK_W / 2, TACK_X + TACK_W / 2)])
    xs = [ST_X0] + [v for o in ops for v in o] + [ST_X1]
    for i in range(0, len(xs), 2):                               # piers between the openings
        a, c = xs[i], xs[i + 1]
        g0 = 0.12 if a == ST_X0 else 0.0                         # the end piers stop at the gable walls
        g1 = 0.12 if c == ST_X1 else 0.0
        b.box("rc_timber", a + g0, ST_Y0, 0.0, c - g1, ST_Y0 + WALL_D, EAVE, bevel=0)
        b.box("stone_warm", a - 0.03 * (g0 > 0), ST_Y0 - 0.03, 0.0, c + 0.03 * (g1 > 0), ST_Y0 + 0.01, 0.28,
              bevel=0.01, axes="xz")
        _seams(b, a, c, 0.28, EAVE)
    for (a, c) in ops:                                           # lintels
        b.box("rc_timber", a, ST_Y0, DOOR_H, c, ST_Y0 + WALL_D, EAVE, bevel=0)
        _seams(b, a, c, DOOR_H + 0.07, EAVE)
        _frame(b, a, c, DOOR_H)
    b.box("rc_dark", ST_X0 + 0.12, ST_Y0 + WALL_D, 0.0, ST_X1 - 0.12, ST_Y1 - 0.1, EAVE, bevel=0)   # stall dark
    b.box("rc_timber", ST_X0 + 0.12, ST_Y1 - 0.1, 0.0, ST_X1 - 0.12, ST_Y1, EAVE, bevel=0)         # back wall
    gable = [(ST_Y0, 0.0), (ST_Y1, 0.0), (ST_Y1, EAVE), (RIDGE_Y, RIDGE_Z), (ST_Y0, EAVE)]
    b.prism("rc_timber", gable, ST_X0, ST_X0 + 0.12, axis="x", bevel=0)
    b.prism("rc_timber", gable, ST_X1 - 0.12, ST_X1, axis="x", bevel=0)
    b.box("stone_warm", ST_X1 - 0.01, ST_Y0 + 0.01, 0.0, ST_X1 + 0.03, ST_Y1 - 0.1, 0.28, bevel=0.01, axes="yz")
    tan = math.tan(math.radians(PITCH))
    z = 0.32
    while z < RIDGE_Z - 0.1:                                     # seams on the right gable end (seen)
        rise = max(0.0, z - EAVE) / tan
        _quad_x(b, "rc_dark", ST_Y0 + rise + 0.02, z - 0.007, ST_Y1 - rise - 0.02, z + 0.007, ST_X1 + 0.002)
        z += 0.21
    # white corner boards
    b.box("paint_white", ST_X0, ST_Y0 - 0.045, 0.0, ST_X0 + 0.13, ST_Y0, EAVE, bevel=0)
    b.box("paint_white", ST_X1 - 0.13, ST_Y0 - 0.045, 0.0, ST_X1, ST_Y0, EAVE, bevel=0)
    b.box("paint_white", ST_X1, ST_Y0 - 0.045, 0.0, ST_X1 + 0.045, ST_Y0 + 0.1, EAVE, bevel=0)
    b.box("paint_white", ST_X1, ST_Y1 - 0.12, 0.0, ST_X1 + 0.045, ST_Y1 + 0.005, EAVE, bevel=0)

    for cx, (coat, mane, muzzle, blaze, star, turn) in zip(STALL_X, STALL_HORSES):
        _stall_door(b, cx)
        _stall_horse(b, cx, coat, mane, muzzle, blaze, star, turn)
        # blank nameplate over the door
        b.box("rc_dark", cx - 0.27, ST_Y0 - 0.02, DOOR_H + 0.11, cx + 0.27, ST_Y0, DOOR_H + 0.25, bevel=0.004)
        b.box("brass", cx - 0.25, ST_Y0 - 0.035, DOOR_H + 0.125, cx + 0.25, ST_Y0 - 0.02, DOOR_H + 0.235,
              bevel=0.004)
        _lantern(b, cx + DOOR_W / 2 + 0.3)
    _tack_door(b, TACK_X)
    _lantern(b, TACK_X + TACK_W / 2 + 0.3)
    _roof(b)
    _cupola(b, (ST_X0 + ST_X1) / 2)


# =====================================================================
# yard and paddock pieces
# =====================================================================
def _rail_fence(b, a0, a1, c, along="x", side=-1, gaps=(), step=1.85, ends=(True, True)):
    """White post-and-rail fence from a0 to a1 along `along`, posts centred at c on the
    other axis, three board rails on the `side` face (-1: toward -Y / -X). ends: whether
    to put posts at a0 / a1 (False where another run already has the corner post: two
    coincident posts render black)."""
    def B(mat, s0, s1, t0, t1, z0, z1, bevel=0.0):
        if along == "x":
            b.box(mat, s0, t0, z0, s1, t1, z1, bevel=bevel)
        else:
            b.box(mat, t0, s0, z0, t1, s1, z1, bevel=bevel)

    segs, cur = [], a0
    for (g0, g1) in sorted(gaps):
        segs.append((cur, g0))
        cur = g1
    segs.append((cur, a1))
    r0, r1 = (c - 0.085, c - 0.055) if side < 0 else (c + 0.055, c + 0.085)
    for (s0, s1) in segs:
        L = s1 - s0
        n = max(1, round(L / step))
        for i in range(n + 1):
            s = s0 + i * L / n
            if (abs(s - a0) < 1e-6 and not ends[0]) or (abs(s - a1) < 1e-6 and not ends[1]):
                continue
            B("paint_white", s - 0.055, s + 0.055, c - 0.055, c + 0.055, 0.0, RAIL_POST, bevel=0.008)
            px, py = (s, c) if along == "x" else (c, s)
            with b.at(px, py, RAIL_POST, rz=45):
                b.cyl("paint_white", 0, 0, 0, 0.082, 0.06, n=4, r2=0.0)
        for zc in (0.36, 0.67, 0.97):
            B("paint_white", s0 - 0.05, s1 + 0.05, r0, r1, zc - 0.055, zc + 0.055, bevel=0)


def _gate(b, x0, x1, y):
    """Closed five-bar gate between the posts at x0 and x1 (fence line y), with a
    diagonal brace, black hinges and a latch."""
    a, c = x0 + 0.07, x1 - 0.07
    for z in (0.17, 0.38, 0.59, 0.8, 1.0):
        b.box("paint_white", a, y - 0.02, z - 0.035, c, y + 0.02, z + 0.035, bevel=0)
    for x in (a, c - 0.08):
        b.box("paint_white", x, y - 0.025, 0.12, x + 0.08, y + 0.025, 1.05, bevel=0.006)
    L = math.hypot(c - a - 0.16, 0.83)
    ang = math.degrees(math.atan2(0.83, c - a - 0.16))
    with b.at((a + c) / 2, y - 0.03, 0.585, ry=-ang):
        b.box("paint_white", -L / 2, -0.015, -0.035, L / 2, 0.015, 0.035, bevel=0.004)
    for z in (0.22, 0.95):
        b.box("metal_black", x0 + 0.04, y - 0.035, z, x0 + 0.3, y + 0.035, z + 0.035, bevel=0)
    b.box("metal_black", c - 0.14, y - 0.04, 0.9, x1 - 0.03, y + 0.04, 0.95, bevel=0.004)


def _bale(b, x0, y0, z0, x1, y1, z1):
    """Hay bale with two red twine bands round it (across its longer side)."""
    b.box("rc_hay", x0, y0, z0, x1, y1, z1, bevel=0.03)
    along_x = (x1 - x0) >= (y1 - y0)
    for f in (0.28, 0.72):
        if along_x:
            s = x0 + f * (x1 - x0)
            b.box("od_red", s - 0.009, y0 - 0.004, z0, s + 0.009, y1 + 0.004, z1 + 0.004, bevel=0)
        else:
            s = y0 + f * (y1 - y0)
            b.box("od_red", x0 - 0.004, s - 0.009, z0, x1 + 0.004, s + 0.009, z1 + 0.004, bevel=0)


def _trough(b, x0, y0, x1, y1, h=0.55, t=0.035):
    """Galvanised water trough: thin walls with a rolled rim, water inside."""
    b.box("metal_brushed", x0, y0, 0.0, x1, y0 + t, h, bevel=0.008)
    b.box("metal_brushed", x0, y1 - t, 0.0, x1, y1, h, bevel=0.008)
    b.box("metal_brushed", x0, y0 + t, 0.0, x0 + t, y1 - t, h, bevel=0.008)
    b.box("metal_brushed", x1 - t, y0 + t, 0.0, x1, y1 - t, h, bevel=0.008)
    b.box("od_aqua", x0 + t, y0 + t, 0.0, x1 - t, y1 - t, h - 0.07, bevel=0)
    corners = ((x0, y0), (x1, y0), (x1, y1), (x0, y1))
    for p, q in zip(corners, corners[1:] + corners[:1]):
        b.rod("metal_brushed", (p[0], p[1], h), (q[0], q[1], h), 0.02, n=6)
    b.box("metal_black", x0 + 0.06, y1 - 0.2, 0.0, x1 - 0.06, y1 - 0.12, 0.06, bevel=0)     # stand rails
    b.box("metal_black", x0 + 0.06, y0 + 0.12, 0.0, x1 - 0.06, y0 + 0.2, 0.06, bevel=0)


def _saddle_horse(b, x, y, rz=0.0):
    """Timber saddle horse (a rail on splayed legs) with a saddle on a white pad, the
    stirrups hanging; long axis along local X so the saddle shows in profile."""
    top = 0.88
    with b.at(x, y, 0.0, rz=rz):
        b.box("rc_timber", -0.36, -0.04, top - 0.08, 0.36, 0.04, top, bevel=0.01)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.rod("rc_timber", (sx * 0.3, sy * 0.02, top - 0.06), (sx * 0.34, sy * 0.25, 0.0), 0.024, n=6)
            b.box("rc_timber", sx * 0.325 - 0.02, -0.17, 0.27, sx * 0.325 + 0.02, 0.17, 0.32, bevel=0.005)
        b.box("paint_white", -0.34, -0.15, top, 0.34, 0.15, top + 0.02, bevel=0.008)        # pad
        for sy in (-1, 1):
            with b.at(0.0, sy * 0.15, top + 0.015, rx=sy * 12):
                b.box("paint_white", -0.32, -0.012, -0.36, 0.3, 0.012, 0.0, bevel=0.008)
        z = top + 0.02
        b.sphere("leather_tan", 0.0, 0.0, z + 0.02, 1.0, u=12, v=6, scale=(0.25, 0.16, 0.055))   # seat
        b.sphere("leather_tan", -0.21, 0.0, z + 0.055, 1.0, u=8, v=5, scale=(0.06, 0.14, 0.06))  # cantle
        b.sphere("leather_tan", 0.21, 0.0, z + 0.045, 1.0, u=8, v=5, scale=(0.055, 0.1, 0.05))   # pommel
        for sy in (-1, 1):
            with b.at(0.03, sy * 0.165, z + 0.02, rx=sy * 10):
                b.box("leather_tan", -0.17, -0.012, -0.3, 0.17, 0.012, 0.0, bevel=0.02)        # flap
            ys = sy * 0.235
            b.rod("hair", (0.04, sy * 0.18, z + 0.01), (0.04, ys, z - 0.4), 0.01, n=4)           # leather
            loop = ((-0.01, z - 0.4), (0.09, z - 0.4), (0.075, z - 0.5), (0.005, z - 0.5))
            for p, q in zip(loop, loop[1:] + loop[:1]):                                      # iron
                b.rod("metal_brushed", (p[0], ys, p[1]), (q[0], ys, q[1]), 0.009, n=4)


def _wheelbarrow(b, x, y, rz=0.0):
    """Green wheelbarrow heaped with hay; wheel toward local +X."""
    with b.at(x, y, 0.0, rz=rz):
        b.prism("rc_door", [(-0.32, 0.33), (0.26, 0.33), (0.5, 0.62), (-0.42, 0.62)], -0.27, 0.27, axis="y",
                bevel=0.02)
        b.ico("rc_hay", 0.03, 0.0, 0.6, 0.3, subdiv=2, jitter=0.12, scale=(1.35, 0.85, 0.36))
        b.cyl("metal_black", 0.56, -0.045, 0.19, 0.19, 0.09, n=14, axis="y")
        b.cyl("metal_brushed", 0.56, -0.055, 0.19, 0.06, 0.11, n=8, axis="y")
        for sy in (-1, 1):
            b.rod("metal_brushed", (0.56, sy * 0.06, 0.19), (-0.3, sy * 0.22, 0.42), 0.016, n=6)
            b.rod("metal_brushed", (-0.3, sy * 0.22, 0.42), (-0.8, sy * 0.26, 0.56), 0.016, n=6)
            b.rod("rc_dark", (-0.68, sy * 0.25, 0.53), (-0.84, sy * 0.265, 0.575), 0.024, n=6)    # grips
            b.rod("metal_brushed", (-0.25, sy * 0.21, 0.4), (-0.27, sy * 0.23, 0.0), 0.014, n=6)  # legs
            b.box("metal_black", -0.31, sy * 0.23 - 0.03, 0.0, -0.21, sy * 0.23 + 0.03, 0.02, bevel=0)


def _mounting_block(b, x0, y0, x1, y1):
    """Three stone steps rising toward the back."""
    d = (y1 - y0) / 3
    for k in range(3):
        b.box("stone_warm", x0, y0 + k * d, 0.0, x1, y0 + (k + 1) * d, 0.2 * (k + 1), bevel=0.015)


def _round_bed(b, x, y, r=0.9, h=0.16):
    """Low round bed in a stone kerb: a ring of clipped box and red and white flowers
    (top about 0.43 m)."""
    b.cyl("stone_warm", x, y, 0.0, r, h, n=20, bevel=0.015)
    b.cyl("rc_dark", x, y, h, r - 0.07, 0.012, n=20)
    rng = b.rng
    for k in range(12):
        a = 2 * math.pi * k / 12
        b.ico("leaves_dark", x + (r - 0.21) * math.cos(a), y + (r - 0.21) * math.sin(a), h + 0.11, 0.15,
              subdiv=1, jitter=0.06, scale=(1.25, 1.25, 0.9), rng=rng)
    b.ico("leaves_dark", x, y, h + 0.06, 0.3, subdiv=2, jitter=0.05, scale=(1.0, 1.0, 0.45), rng=rng)
    for k in range(9):
        a = 2 * math.pi * k / 9 + 0.3
        rr = 0.3 + 0.06 * (k % 2)
        b.ico("od_red" if k % 3 else "paint_white", x + rr * math.cos(a), y + rr * math.sin(a), h + 0.14, 0.05,
              subdiv=1)


def _fence_rug(b, x0, x1, y0, y1, top, drop_f=0.6, drop_b=0.48, t=0.015):
    """Green horse rug with red binding folded over a fence's top rail: the rail lies
    between y0 and y1 with its top at `top`."""
    b.box("rc_door", x0, y0 - t, top, x1, y1 + t, top + t, bevel=0)
    b.box("rc_door", x0, y0 - t, top + t - drop_f, x1, y0, top, bevel=0)
    b.box("rc_door", x0, y1, top + t - drop_b, x1, y1 + t, top, bevel=0)
    zb = top + t - drop_f
    b.box("od_red", x0, y0 - t - 0.004, zb, x1, y0 - t + 0.002, zb + 0.045, bevel=0)
    for xa in (x0, x1 - 0.03):
        b.box("od_red", xa, y0 - t - 0.004, zb + 0.045, xa + 0.03, y0 - t + 0.002, top, bevel=0)


def _box_planter(b, x, y, s=0.56, h=0.48, r=0.26):
    """Square stone planter with a clipped box ball and a few red flowers (top about
    h + 2 r + 0.05)."""
    b.box("stone_warm", x - s / 2, y - s / 2, 0.0, x + s / 2, y + s / 2, h, bevel=0.02)
    b.box("rc_dark", x - s / 2 + 0.04, y - s / 2 + 0.04, h, x + s / 2 - 0.04, y + s / 2 - 0.04, h + 0.012, bevel=0)
    b.cyl("rc_dark", x, y, h, 0.03, 0.06, n=6)
    b.ico("leaves_dark", x, y, h + 0.04 + r, r, subdiv=2, jitter=0.04)
    for k in range(5):
        a = 2 * math.pi * k / 5 + 0.4
        b.ico("od_red", x + 0.2 * math.cos(a), y + 0.2 * math.sin(a), h + 0.05, 0.045, subdiv=1)


# =====================================================================
# Stable Block (10 tiles, street level, open-air)
# =====================================================================
def stable_block(b):
    """Stable Block (10 tiles, 20 m): stable row with three horses at the back left, a
    yard of setts in front, a sand paddock with a horse on the right."""
    _setup(b, extra={"od_joint": "concrete_dark", "wood_dark": "rc_dark", "od_hedge": "leaves_dark",
                     "leaves": "leaves_dark"})
    b.smooth_mats |= COATS

    # ground: setts in the yard and round the paddock, sand inside it
    _paving(b, 0.0, PX0, 0.0, D, mat="od_cobble", joint="concrete_dark", step=0.5, top=SETT)
    _paving(b, PX0, W, 0.0, PY0, mat="od_cobble", joint="concrete_dark", step=0.5, top=SETT)
    _paving(b, PX1, W, PY0, D, mat="od_cobble", joint=None, top=SETT)
    _paving(b, PX0, PX1, PY1, D, mat="od_cobble", joint=None, top=SETT)
    b.box("rc_sand", PX0, PY0, 0.0, PX1, PY1, SAND, bevel=0)
    for k in range(6):                                           # raked arcs in the sand
        r = 1.1 + k * 0.55
        pts = [(PX1 - 0.35 - r * math.cos(math.radians(a)), PY0 + 0.35 + r * math.sin(math.radians(a)))
               for a in range(8, 84, 8)]
        for p, q in zip(pts, pts[1:]):
            dx, dy = q[0] - p[0], q[1] - p[1]
            ln = math.hypot(dx, dy)
            nx, ny = -dy / ln * 0.012, dx / ln * 0.012
            b.poly("rc_hay", [(p[0] - nx, p[1] - ny, SAND + 0.001), (q[0] - nx, q[1] - ny, SAND + 0.001),
                              (q[0] + nx, q[1] + ny, SAND + 0.001), (p[0] + nx, p[1] + ny, SAND + 0.001)])
    # stone apron and a drain along the stalls
    b.box("stone_warm", ST_X0, ST_Y0 - 0.62, 0.0, ST_X1, ST_Y0, 0.016, bevel=0)
    b.box("metal_black", ST_X0, ST_Y0 - 0.7, 0.0, ST_X1, ST_Y0 - 0.62, 0.016, bevel=0)
    for k in range(int((ST_X1 - ST_X0) / 0.2)):
        x = ST_X0 + 0.1 + k * 0.2
        b.quad_z("concrete_dark", x - 0.015, ST_Y0 - 0.69, x + 0.015, ST_Y0 - 0.63, 0.0165)

    _stable(b)

    # paddock: white post-and-rail fence, a five-bar gate at the front left, a hedge behind
    _rail_fence(b, PX0, PX1, PY0, "x", side=-1, gaps=(GATE,))
    _rail_fence(b, PY0, PY1, PX0, "y", side=-1, ends=(False, False))
    _rail_fence(b, PY0, PY1, PX1, "y", side=1, ends=(False, False))
    _rail_fence(b, PX0, PX1, PY1, "x", side=1)
    _gate(b, GATE[0], GATE[1], PY0)
    _fence_rug(b, 15.65, 17.05, PY0 - 0.085, PY0 - 0.055, 0.97 + 0.055)
    _hedge_wall(b, ST_X1 + 0.05, W, hedge="leaves_dark")
    with b.at(16.75, 4.35, SAND, rz=-70):
        _horse(b, "rc_bay", "hair", points="hair", muzzle="hair", star=True)

    # yard: hay bales and the mounting block at the left end, barrow, saddle, trough, planters
    _bale(b, 0.35, 4.08, 0.0, 1.27, 4.54, 0.4)
    _bale(b, 0.35, 4.56, 0.0, 1.27, 5.02, 0.4)
    _bale(b, 0.58, 4.1, 0.4, 1.04, 5.0, 0.8)
    _mounting_block(b, 0.42, 2.3, 1.12, 3.05)
    _box_planter(b, 0.62, 0.78)
    _box_planter(b, 12.32, 4.82, s=0.5, r=0.23)
    _round_bed(b, 6.6, 1.55)
    _wheelbarrow(b, 4.9, 3.05, rz=28)
    _saddle_horse(b, 9.95, 3.55, rz=-8)
    _trough(b, 12.4, 1.55, 13.0, 2.95)
    _lamp_post(b, 12.8, 3.6)

    # grooms: at the first stall door, by the saddle, by the trough
    b.anchor("stand", 2.3, 3.75, SETT, facing=175, tag="groom")
    b.anchor("stand", 9.05, 3.25, SETT, facing=70, tag="groom")
    b.anchor("stand", 11.75, 2.25, SETT, facing=90, tag="groom")
