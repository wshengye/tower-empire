"""Street-level waste props: the rubbish collection truck and a black bin bag.

bin_truck: a rear-loading refuse truck, 8.6 m along X (front toward +X), 2.5 m wide,
    3.4 m tall. White low-entry cab, green compactor body with a white band, a
    tipping bin-lifter at the back, amber beacons. Origin bottom-centre. It drives
    along the back street each morning and stops beside the tower (render/tower.ts).
bin_bag: one tied black sack, ~0.55 m across and 0.62 m tall, origin bottom-centre.
    The game piles copies of it in Bin Stores and at the kerb as rubbish builds up.

No real company's livery or logo.
"""

from . import materials

R = materials.register
R("truck_green", "#2F7A4A", 0.45, metal=0.25)
R("truck_white", "#EEF0F0", 0.4, metal=0.2)
R("bag_black", "#1D2024", 0.3)
R("EMIT_beacon", "#FFB020", 0.4, emit="#FFB020", strength=5.0)

WHEEL_R = 0.5
AXLES = (2.95, -1.55, -2.85)


def bin_truck(b):
    b.smooth_mats |= {"tyre"}
    # chassis rails and bumpers
    b.box("metal_black", -4.2, -0.55, 0.5, 4.2, 0.55, 0.78, bevel=0.01)
    b.box("metal_dark", 4.15, -1.22, 0.42, 4.32, 1.22, 0.78, bevel=0.03)
    # ---- cab (x 2.35 .. 4.3): low-entry, big windscreen ----
    b.box("truck_white", 2.35, -1.25, 0.75, 4.3, 1.25, 2.95, bevel=0.06)
    b.box("truck_white", 2.4, -1.2, 2.95, 4.15, 1.2, 3.1, bevel=0.05)                   # roof cap
    b.box("GLASS_windows", 4.27, -1.12, 1.55, 4.31, 1.12, 2.78, bevel=0.01)            # windscreen
    for s in (-1, 1):
        y = s * 1.252
        b.box("GLASS_windows", 3.0, min(y, y - s * 0.004), 1.6, 4.15, max(y, y - s * 0.004), 2.75, bevel=0)   # side glass
        b.box("GLASS_windows", 2.45, min(y, y - s * 0.004), 0.95, 2.95, max(y, y - s * 0.004), 2.6, bevel=0)  # crew door glass
        b.box("metal_dark", 2.98, min(y, y + s * 0.01), 0.8, 3.0, max(y, y + s * 0.01), 2.8, bevel=0)          # door seam
        # mirror on an arm
        b.rod("metal_black", (4.2, s * 1.25, 2.4), (4.35, s * 1.5, 2.45), 0.025, n=5)
        b.box("metal_black", 4.3, s * 1.5 - 0.06, 2.0, 4.38, s * 1.5 + 0.06, 2.6, bevel=0.02)
        # step under the door
        b.box("metal_brushed", 2.5, s * 1.18 - 0.08, 0.55, 2.95, s * 1.18 + 0.08, 0.6, bevel=0)
    b.box("truck_green", 4.28, -1.2, 1.3, 4.31, 1.2, 1.45, bevel=0)                   # green band under the glass
    b.box("metal_black", 4.29, -0.9, 0.85, 4.33, 0.9, 1.2, bevel=0.01)                 # grille
    for s in (-1, 1):
        b.box("EMIT_lights", 4.3, s * 0.95 - 0.18, 0.95, 4.34, s * 0.95 + 0.18, 1.15, bevel=0.01)
    # beacons on the cab roof
    for s in (-1, 1):
        b.cyl("EMIT_beacon", 3.9, s * 0.9, 3.1, 0.1, 0.16, n=10)
    # ---- compactor body (x -3.95 .. 2.3) ----
    b.box("truck_green", -3.95, -1.25, 0.8, 2.3, 1.25, 3.35, bevel=0.07)
    b.box("truck_white", -3.9, -1.258, 1.55, 2.25, 1.258, 1.95, bevel=0)               # white band
    for k in range(6):                                                                  # body ribs
        x = -3.6 + k * 1.05
        b.box("truck_green", x, -1.29, 0.85, x + 0.08, 1.29, 3.3, bevel=0.01)
    b.box("metal_dark", -3.95, -1.28, 0.78, 2.3, 1.28, 0.86, bevel=0)                  # sill
    # ---- tailgate and bin lifter at the back ----
    b.box("truck_green", -4.4, -1.22, 0.9, -3.92, 1.22, 3.2, bevel=0.12)
    b.box("metal_dark", -4.45, -1.0, 0.7, -4.25, 1.0, 1.55, bevel=0.03)                # hopper lip
    b.box("metal_black", -4.5, -0.85, 0.85, -4.42, 0.85, 1.35, bevel=0.01)             # lifter comb
    for s in (-1, 1):
        b.box("metal_brushed", -4.6, s * 0.95 - 0.25, 0.45, -4.4, s * 0.95 + 0.25, 0.5, bevel=0)   # footboards
        b.box("metal_brushed", -4.42, s * 1.12 - 0.02, 1.4, -4.38, s * 1.12 + 0.02, 2.6, bevel=0)  # grab rails
        b.box("EMIT_tail", -4.41, s * 1.0 - 0.12, 2.75, -4.39, s * 1.0 + 0.12, 3.0, bevel=0)
        b.cyl("EMIT_beacon", -4.2, s * 1.0, 3.2, 0.09, 0.14, n=10)
    # chevrons on the tailgate (red / white)
    for k in range(4):
        z = 1.65 + k * 0.28
        b.box("prod_red" if k % 2 == 0 else "truck_white", -4.405, -1.15, z, -4.4, 1.15, z + 0.26, bevel=0)
    # fuel tank and side lockers
    b.box("metal_brushed", 0.8, -1.2, 0.5, 1.9, -0.75, 0.82, bevel=0.05)
    b.box("metal_dark", -1.0, 0.75, 0.48, 0.6, 1.2, 0.8, bevel=0.02)
    # wheels
    for wx in AXLES:
        for s in (-1, 1):
            y0 = 0.9 if s > 0 else -1.24
            b.cyl("tyre", wx, y0, WHEEL_R, WHEEL_R, 0.34, n=16, axis="y", bevel=0.04, seg=1)
            face = 1.242 if s > 0 else -1.242
            b.cyl("metal_brushed", wx, face - (0.01 if s > 0 else 0.0), WHEEL_R, 0.28, 0.01, n=12, axis="y")
            b.cyl("metal_dark", wx, face - (0.014 if s > 0 else -0.004), WHEEL_R, 0.08, 0.01, n=6, axis="y")
        # mudguards
        for s in (-1, 1):
            b.box("metal_black", wx - 0.62, s * 1.0 - 0.27, 1.02, wx + 0.62, s * 1.0 + 0.27, 1.06, bevel=0)


def bin_bag(b):
    b.smooth_mats |= {"bag_black"}
    b.cyl("bag_black", 0.0, 0.0, 0.0, 0.2, 0.06, n=10)                                                 # flat bottom
    b.ico("bag_black", 0.0, 0.0, 0.265, 0.27, subdiv=2, jitter=0.06, scale=(1.0, 0.95, 0.9), rng=b.rng)
    b.ico("bag_black", 0.0, 0.0, 0.48, 0.12, subdiv=1, jitter=0.15, scale=(1.0, 1.0, 0.8), rng=b.rng)   # gathered neck
    b.cyl("bag_black", 0.0, 0.0, 0.52, 0.035, 0.07, n=6)
    b.ico("bag_black", 0.03, 0.0, 0.6, 0.045, subdiv=1, scale=(1.4, 0.8, 0.6))                         # knot
