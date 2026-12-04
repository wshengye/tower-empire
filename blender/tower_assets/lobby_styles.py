"""Lobby looks (Modern, Luxe, Future) and lobby feature props.

Each look has three 1-tile segments that replace the Standard ones in the game:
    lobby_segment_<look>      plain lobby tile
    lobby_entrance_<look>     the tile at either end, with the doors to the street
    sky_lobby_segment_<look>  a sky lobby tile (floor-to-ceiling window at the back)

Same frame as rooms.py: x in [0, 2], y in [0, 8] going back, z in [0, 3.7].
Everything crossing x = 0 or x = 2 is a plain (unbevelled) extrusion along X,
and joints sit half on each edge, so tiles repeat seamlessly.

Feature props (origin at the bottom centre; the game places them):
    lobby_concierge   a concierge desk (3.2 m)
    lobby_kiosk       a destination-dispatch kiosk beside a lift
    lobby_walkway     one 2 m tile of moving walkway, laid in the corridor in front of the lobby
    lobby_robot       a little robot floor cleaner
    lobby_media_wall  an 8 m media wall for the back wall
"""

import math

from .rooms import ROOM_ALIAS, BACK, D, H, CEIL, linear_light

W = 2.0


# =====================================================================
# shared pieces
# =====================================================================
def _base(b, floor, joint, ceiling="paint_white", joints_y=(2.0, 4.0, 6.0), nosing="stone_dark"):
    """Floor, joints and ceiling (no lights: each look adds its own)."""
    b.alias.update(ROOM_ALIAS)
    b.box(floor, 0, 0, 0, W, BACK, 0.01, bevel=0)
    for y in joints_y:
        b.box(joint, 0, y - 0.004, 0.01, W, y + 0.004, 0.0105, bevel=0)
    for (x0, x1) in ((0.0, 0.004), (W - 0.004, W)):
        b.box(joint, x0, 0.06, 0.01, x1, BACK, 0.0105, bevel=0)
    b.box(nosing, 0, 0.0, 0.0, W, 0.06, 0.012, bevel=0)
    b.box(ceiling, 0, 0, CEIL, W, BACK, H, bevel=0)
    b.box(ceiling, 0, 0, CEIL - 0.16, W, 0.22, CEIL, bevel=0)              # front bulkhead
    b.box("metal_frame", 0, 0.0, CEIL - 0.17, W, 0.02, CEIL - 0.16, bevel=0)


def _sliding_doors(b, frame="metal_black", glass="GLASS_door", top=2.62):
    """Glass back wall with a pair of sliding doors (used by the Modern and Future entrances)."""
    b.box(glass, 0, BACK + 0.02, 0.0, W, BACK + 0.032, CEIL, bevel=0)
    b.box(frame, 0, BACK - 0.04, top, W, D, top + 0.06, bevel=0)                 # transom
    b.box(frame, 0, BACK - 0.04, CEIL - 0.05, W, D, H, bevel=0)
    for (x0, x1) in ((0.0, 0.03), (W - 0.03, W)):                                # half mullions
        b.box(frame, x0, BACK - 0.04, 0.0, x1, D, CEIL, bevel=0)
    for (x0, x1) in ((0.12, 0.98), (1.02, 1.88)):                                # door leaves
        b.box(frame, x0, BACK - 0.03, 0.0, x1, BACK - 0.01, 0.04, bevel=0)
        b.box(frame, x0, BACK - 0.03, top - 0.04, x1, BACK - 0.01, top, bevel=0)
        b.box(frame, x0, BACK - 0.03, 0.0, x0 + 0.03, BACK - 0.01, top, bevel=0)
        b.box(frame, x1 - 0.03, BACK - 0.03, 0.0, x1, BACK - 0.01, top, bevel=0)
        b.box(glass, x0 + 0.03, BACK - 0.025, 0.04, x1 - 0.03, BACK - 0.015, top - 0.04, bevel=0)
    b.box("rubber", 0.15, 6.2, 0.0, 1.85, 7.4, 0.014, bevel=0.004)                # door mat


def _sky_window(b, frame="metal_frame"):
    """Floor-to-ceiling window at the back (sky lobbies)."""
    b.box("GLASS_window", 0, BACK + 0.05, 0.0, W, BACK + 0.07, H, bevel=0)
    b.box(frame, 0, BACK + 0.02, 0.0, W, D, 0.1, bevel=0)
    b.box(frame, 0, BACK + 0.02, H - 0.1, W, D, H, bevel=0)
    b.box(frame, 0, BACK + 0.02, 0.0, 0.03, D, H, bevel=0)
    b.box(frame, W - 0.03, BACK + 0.02, 0.0, W, D, H, bevel=0)
    b.box(frame, 0, BACK + 0.0, 1.05, W, BACK + 0.06, 1.1, bevel=0)


# =====================================================================
# Modern: pale terrazzo, crisp white walls, long lines of light
# =====================================================================
def _modern_lights(b):
    for y in (1.6, 4.4):
        b.box("plaster_dark", 0, y - 0.07, CEIL - 0.01, W, y + 0.07, CEIL, bevel=0)
        b.box("EMIT_strip", 0, y - 0.05, CEIL - 0.02, W, y + 0.05, CEIL - 0.008, bevel=0)


def lobby_segment_modern(b):
    _base(b, "terrazzo", "stone_light", joints_y=(4.0,))
    _modern_lights(b)
    b.box("paint_white", 0, BACK, 0, W, D, H, bevel=0)
    b.box("metal_black", 0, BACK - 0.03, 0.0, W, BACK, 0.08, bevel=0)              # shadow-gap skirting
    b.box("paint_grey", 0, BACK - 0.012, 0.08, 0.004, BACK, CEIL, bevel=0)          # panel joints
    b.box("paint_grey", W - 0.004, BACK - 0.012, 0.08, W, BACK, CEIL, bevel=0)
    for z in (1.1, 2.9):                                                            # recessed light lines
        b.box("metal_black", 0, BACK - 0.03, z - 0.035, W, BACK - 0.01, z + 0.035, bevel=0)
        b.box("EMIT_strip", 0, BACK - 0.035, z - 0.02, W, BACK - 0.03, z + 0.02, bevel=0)
    b.box("oak_light", 0.94, BACK - 0.16, 0.08, 1.06, BACK - 0.03, 3.3, bevel=0.01)  # one slim timber fin


def lobby_entrance_modern(b):
    _base(b, "terrazzo", "stone_light", joints_y=(4.0,))
    _modern_lights(b)
    _sliding_doors(b)
    b.box("EMIT_strip", 0.2, BACK - 0.05, 2.7, 1.8, BACK - 0.04, 2.73, bevel=0)     # sensor bar over the doors


def sky_lobby_segment_modern(b):
    _base(b, "terrazzo", "stone_light", joints_y=(4.0,))
    _modern_lights(b)
    _sky_window(b, frame="metal_black")
    b.box("paint_white", 0, BACK - 0.3, 0.0, W, BACK + 0.02, 0.4, bevel=0)          # window seat
    b.box("EMIT_strip", 0, BACK - 0.31, 0.36, W, BACK - 0.3, 0.39, bevel=0)
    with b.at(1.0, 5.6, 0):
        b.cyl("paint_white", 0, 0, 0, 0.32, 0.5, n=20, bevel=0.01)
        b.ico("plant", 0, 0, 0.82, 0.34, subdiv=1, jitter=0.15, scale=(1, 1, 1.2))


# =====================================================================
# Luxe: marble, walnut and brass, warm light, a living green wall
# =====================================================================
def _luxe_lights(b):
    b.box("walnut", 0, 2.6, CEIL - 0.12, W, 2.7, CEIL, bevel=0)                     # coffer beams
    b.box("walnut", 0, 5.3, CEIL - 0.12, W, 5.4, CEIL, bevel=0)
    b.box("EMIT_warm", 0, 2.7, CEIL - 0.02, W, 5.3, CEIL - 0.01, bevel=0)           # glowing coffer


def _luxe_floor(b):
    _base(b, "marble", "brass", joints_y=(1.2, 6.8))


def lobby_segment_luxe(b):
    _luxe_floor(b)
    _luxe_lights(b)
    b.box("walnut", 0, BACK, 0, W, D, H, bevel=0)
    b.box("stone_dark", 0, BACK - 0.05, 0.0, W, BACK, 0.16, bevel=0)                # marble plinth
    for (x0, x1) in ((0.0, 0.01), (W - 0.01, W)):                                   # brass reveals
        b.box("brass", x0, BACK - 0.02, 0.16, x1, BACK, 2.3, bevel=0)
    b.box("brass", 0, BACK - 0.05, 2.3, W, BACK, 2.34, bevel=0)                     # brass rail
    # living green wall above the panelling
    b.box("leaves", 0, BACK - 0.06, 2.34, W, BACK, CEIL - 0.06, bevel=0)
    for (x, z, r) in ((0.35, 2.75, 0.24), (1.0, 3.05, 0.26), (1.65, 2.7, 0.22)):
        b.ico("plant", x, BACK - 0.1, z, r, subdiv=1, jitter=0.2, scale=(1.2, 0.5, 1.0))
    b.box("EMIT_warm", 0, BACK - 0.12, CEIL - 0.06, W, BACK - 0.06, CEIL - 0.03, bevel=0)  # grow light
    # brass wall sconce
    b.box("brass", 0.94, BACK - 0.08, 1.55, 1.06, BACK - 0.02, 1.85, bevel=0.01)
    b.cyl("EMIT_warm", 1.0, BACK - 0.14, 1.62, 0.07, 0.2, n=12)


def lobby_entrance_luxe(b):
    _luxe_floor(b)
    _luxe_lights(b)
    b.box("brass", 0, BACK - 0.06, 2.55, W, D, 2.62, bevel=0)
    b.box("walnut", 0, BACK - 0.06, 2.62, W, D, H, bevel=0)
    b.text("brass", "WELCOME", 1.0, BACK - 0.065, 3.0, 0.18)
    b.box("GLASS_door", 0, BACK + 0.02, 0.0, W, BACK + 0.032, 2.55, bevel=0)
    for (x0, x1) in ((0.0, 0.1), (W - 0.1, W)):                                     # marble pilasters
        b.box("marble", x0, BACK - 0.08, 0.0, x1, D, 2.55, bevel=0)
    # brass revolving door
    cx, cy, r = 1.0, 7.0, 0.82
    b.cyl("brass", cx, cy, 2.36, r + 0.06, 0.16, n=32, bevel=0.01)
    b.cyl("EMIT_warm", cx, cy, 2.355, r - 0.06, 0.006, n=32)
    b.cyl("stone_dark", cx, cy, 0.0, r + 0.04, 0.014, n=32)
    b.cyl("brass", cx, cy, 0.014, 0.05, 2.35, n=12)
    for side in (-1, 1):
        a0, a1 = (115, 245) if side < 0 else (-65, 65)
        segs = 8
        inner, outer = [], []
        for k in range(segs + 1):
            a = math.radians(a0 + (a1 - a0) * k / segs)
            inner.append((cx + (r - 0.01) * math.cos(a), cy + (r - 0.01) * math.sin(a)))
            outer.append((cx + (r + 0.01) * math.cos(a), cy + (r + 0.01) * math.sin(a)))
        b.prism("GLASS_door", outer + list(reversed(inner)), 0.03, 2.36, axis="z", bevel=0)
    for k in range(4):
        with b.at(cx, cy, 0, rz=30 + 90 * k):
            b.box("GLASS_door", 0.06, -0.012, 0.06, r - 0.04, 0.012, 2.31, bevel=0)
            b.box("brass", r - 0.06, -0.02, 0.03, r - 0.03, 0.02, 2.34, bevel=0.005)
            b.box("brass", 0.3, -0.03, 1.0, r - 0.15, 0.03, 1.04, bevel=0.008)
    b.box("rug", 0.1, 4.9, 0.0, 1.9, 6.0, 0.012, bevel=0.004)                       # entrance rug


def sky_lobby_segment_luxe(b):
    _luxe_floor(b)
    _luxe_lights(b)
    _sky_window(b, frame="brass")
    b.box("walnut", 0, BACK - 0.28, 0.0, W, BACK + 0.02, 0.38, bevel=0)             # walnut window bench
    b.box("velvet_green", 0, BACK - 0.26, 0.38, W, BACK - 0.02, 0.45, bevel=0)
    with b.at(1.0, 5.6, 0):
        b.cyl("brass", 0, 0, 0, 0.3, 0.55, n=20, r2=0.26, bevel=0.01)
        b.ico("plant", 0, 0, 0.92, 0.36, subdiv=1, jitter=0.18, scale=(1, 1, 1.25))


# =====================================================================
# Future: dark glossy floor with glowing guides, light-ribbon ceiling, lit fins
# =====================================================================
def _future_base(b):
    _base(b, "tile_dark", "metal_black", ceiling="plaster_dark", joints_y=(), nosing="metal_black")
    for y in (1.4, 3.0):                                                            # floor guide lines
        b.box("EMIT_stripe", 0, y - 0.025, 0.01, W, y + 0.025, 0.013, bevel=0)
    for (y, wdt) in ((1.2, 0.18), (3.4, 0.3), (5.8, 0.18)):                         # light ribbons
        b.box("EMIT_lights", 0, y - wdt / 2, CEIL - 0.06, W, y + wdt / 2, CEIL - 0.045, bevel=0)
        b.box("metal_black", 0, y - wdt / 2 - 0.02, CEIL - 0.045, W, y + wdt / 2 + 0.02, CEIL, bevel=0)


def lobby_segment_future(b):
    _future_base(b)
    b.box("metal_black", 0, BACK, 0, W, D, H, bevel=0)
    b.box("GLASS_partition", 0, BACK - 0.35, 0.0, W, BACK - 0.33, CEIL, bevel=0)    # glass screen in front of the wall
    for (x0, x1) in ((0.0, 0.015), (W - 0.015, W)):                                 # lit fins at the tile edges
        b.box("EMIT_edge", x0, BACK - 0.3, 0.0, x1, BACK - 0.02, CEIL, bevel=0)
    b.box("EMIT_edge", 0.985, BACK - 0.3, 0.0, 1.015, BACK - 0.02, CEIL, bevel=0)
    b.box("EMIT_stripe", 0, BACK - 0.36, 0.0, W, BACK - 0.33, 0.03, bevel=0)        # glowing base line
    # a floating light bench
    b.box("plastic_white", 0.35, 5.9, 0.36, 1.65, 6.4, 0.44, bevel=0.02, seg=2)
    b.box("EMIT_stripe", 0.4, 5.92, 0.33, 1.6, 6.38, 0.36, bevel=0)


def lobby_entrance_future(b):
    _future_base(b)
    _sliding_doors(b, frame="metal_black")
    # glowing arch around the doors
    cx, z0, r = 1.0, 2.0, 0.9
    pts = [(0.1, BACK - 0.06, 0.0), (0.1, BACK - 0.06, z0)]
    for k in range(1, 12):
        a = math.radians(180 - 180 * k / 12)
        pts.append((cx + r * math.cos(a), BACK - 0.06, z0 + r * 0.9 * math.sin(a)))
    pts += [(1.9, BACK - 0.06, z0), (1.9, BACK - 0.06, 0.0)]
    for p0, p1 in zip(pts, pts[1:]):
        b.rod("EMIT_edge", p0, p1, 0.025, n=6)
    # floating sign
    b.box("GLASS_partition", 0.4, 5.0, 2.95, 1.6, 5.02, 3.3, bevel=0)
    b.text("EMIT_sign_blue", "WELCOME", 1.0, 4.99, 3.12, 0.16)
    b.cyl("EMIT_stripe", 1.0, 6.4, 0.01, 0.75, 0.006, n=32)                        # glowing ring at the door


def sky_lobby_segment_future(b):
    _future_base(b)
    _sky_window(b, frame="metal_black")
    for (x0, x1) in ((0.0, 0.015), (W - 0.015, W)):
        b.box("EMIT_edge", x0, BACK - 0.02, 0.0, x1, BACK + 0.02, H, bevel=0)
    b.box("EMIT_stripe", 0, BACK - 0.05, 0.0, W, BACK, 0.03, bevel=0)
    b.box("plastic_white", 0.35, 5.6, 0.36, 1.65, 6.1, 0.44, bevel=0.02, seg=2)
    b.box("EMIT_stripe", 0.4, 5.62, 0.33, 1.6, 6.08, 0.36, bevel=0)


# =====================================================================
# feature props
# =====================================================================
def lobby_concierge(b):
    """A curved concierge desk, 3.2 m wide, facing the front (-y)."""
    b.alias.update(ROOM_ALIAS)
    w2, dpt, back = 1.6, 0.4, 0.55
    front = []
    for k in range(13):
        t = 1 - 2 * k / 12                       # right to left along the curved front
        front.append((t * w2, -dpt - 0.18 * (1 - t * t)))
    b.prism("walnut", [(w2, back)] + front + [(-w2, back)], 0.0, 1.05, axis="z", bevel=0.01)
    b.prism("marble", [(w2 + 0.03, back + 0.03)] + [(x * 1.02, y - 0.03) for (x, y) in front] + [(-w2 - 0.03, back + 0.03)], 1.05, 1.1, axis="z", bevel=0.01)
    b.box("EMIT_warm", -w2 + 0.05, -dpt - 0.01, 0.03, w2 - 0.05, -dpt + 0.01, 0.06, bevel=0)  # toe-kick glow
    b.text("brass", "CONCIERGE", 0.0, -dpt - 0.19, 0.72, 0.13)
    b.cyl("brass", -0.9, 0.0, 1.1, 0.07, 0.02, n=12)                                # desk bell
    b.sphere("brass", -0.9, 0.0, 1.13, 0.05, u=10, v=6, scale=(1, 1, 0.8))
    b.box("screen_bezel", 0.5, 0.05, 1.1, 1.1, 0.1, 1.45, bevel=0.01)              # screen
    b.box("EMIT_screen", 0.52, 0.045, 1.12, 1.08, 0.05, 1.43, bevel=0)
    b.cyl("brass", 1.25, 0.1, 1.1, 0.05, 0.3, n=10)                                 # lamp
    b.sphere("EMIT_warm", 1.25, 0.1, 1.45, 0.09, u=10, v=6)


def lobby_kiosk(b):
    """A destination-dispatch kiosk: slim pedestal with an angled touchscreen."""
    b.alias.update(ROOM_ALIAS)
    b.box("metal_brushed", -0.2, -0.12, 0.0, 0.2, 0.12, 0.04, bevel=0.01)
    b.box("plastic_white", -0.1, -0.06, 0.04, 0.1, 0.06, 1.02, bevel=0.02, seg=2)
    with b.at(0, 0, 1.08, rx=-30):
        b.box("plastic_white", -0.2, -0.03, -0.14, 0.2, 0.03, 0.14, bevel=0.015, seg=2)
        b.box("EMIT_screen", -0.17, -0.034, -0.11, 0.17, -0.03, 0.11, bevel=0)
    b.box("EMIT_strip", -0.11, -0.065, 0.3, 0.11, -0.06, 0.33, bevel=0)


def lobby_walkway(b):
    """One 2 m tile of moving walkway (1.4 m deep), seamless in x."""
    b.alias.update(ROOM_ALIAS)
    x0, x1, d = -1.0, 1.0, 0.7
    b.box("metal_black", x0, -d, 0.0, x1, d, 0.03, bevel=0)                         # frame
    b.box("rubber", x0, -d + 0.1, 0.03, x1, d - 0.1, 0.045, bevel=0)               # belt
    for k in range(10):                                                             # tread grooves
        x = x0 + 0.1 + k * 0.2
        b.box("metal_dark", x - 0.01, -d + 0.12, 0.045, x + 0.01, d - 0.12, 0.048, bevel=0)
    for s in (-1, 1):                                                               # lit skirts
        y = s * (d - 0.05)
        b.box("metal_brushed", x0, y - 0.05, 0.03, x1, y + 0.05, 0.1, bevel=0)
        b.box("EMIT_stripe", x0, y - 0.012, 0.1, x1, y + 0.012, 0.106, bevel=0)


def lobby_robot(b):
    """A small robot floor cleaner."""
    b.alias.update(ROOM_ALIAS)
    b.cyl("plastic_white", 0, 0, 0.04, 0.28, 0.16, n=24, bevel=0.03, seg=2)
    b.cyl("rubber", 0, 0, 0.0, 0.29, 0.05, n=24)
    b.sphere("GLASS_cabin", 0, 0, 0.2, 0.15, u=14, v=7, scale=(1, 1, 0.7))
    b.box("EMIT_stripe", -0.22, -0.2, 0.12, 0.22, -0.18, 0.15, bevel=0)             # light bar at the front
    for s in (-1, 1):                                                               # side brushes
        b.cyl("metal_dark", s * 0.2, -0.2, 0.0, 0.07, 0.015, n=10)


def lobby_media_wall(b):
    """An 8 m media wall on a slim stand, facing the front (-y)."""
    b.alias.update(ROOM_ALIAS)
    w2 = 3.8
    b.box("metal_black", -w2, -0.06, 0.0, w2, 0.06, 0.55, bevel=0.01)               # stand
    b.box("screen_bezel", -w2, -0.08, 0.55, w2, 0.08, 3.05, bevel=0.02)
    b.box("trim_black", -w2 + 0.06, -0.085, 0.61, w2 - 0.06, -0.08, 2.99, bevel=0)  # dark screen
    b.box("EMIT_screen", -w2 + 0.06, -0.087, 2.35, w2 - 0.06, -0.085, 2.99, bevel=0)  # evening sky band
    # a skyline graphic on the screen
    import random
    rng = random.Random(7)
    x = -w2 + 0.2
    while x < w2 - 0.5:
        bw, bh = rng.uniform(0.25, 0.6), rng.uniform(0.5, 1.6)
        mat = rng.choice(("EMIT_sign_blue", "EMIT_stripe", "EMIT_sign_amber"))
        b.box(mat, x, -0.089, 0.66, x + bw, -0.087, 0.66 + bh, bevel=0)
        x += bw + rng.uniform(0.05, 0.25)
    b.box("EMIT_warm", -w2 + 0.3, -0.089, 2.5, -w2 + 2.4, -0.087, 2.8, bevel=0)     # headline bar
