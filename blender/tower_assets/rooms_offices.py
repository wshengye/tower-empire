"""Offices for the economy update: office_small, office_exec, coworking, office_hq.

Same room frame as rooms.py (Blender axes): x in [0, W], y in [0, 8] going
back from the open front, z in [0, 3.7]; side walls 0.1 m inside the
footprint, back wall y in [7.85, 8]. Each office has its own palette:

    office_small  cosy start-up: sage wall, plywood desks, mustard/terracotta
    office_exec   dark walnut, ink carpet, glass private offices, brass
    coworking     polished concrete, colour-pop chairs and beanbags, pink neon
    office_hq     pale stone, white desks, navy logo wall with a glowing mark

Desk seats mostly face the camera (sitter behind the desk); the desk modesty
panel sits on the camera side so legs are hidden.
"""

import math

from . import materials, props
from .props import (HIP_ARMCHAIR, HIP_OFFICE_CHAIR, HIP_SIDE_CHAIR, armchair, cabinet,
                    ceiling_panel, coffee_table, downlight, office_chair, pendant, plant,
                    round_table, side_chair, table_lamp, wall_art)
from .rooms import BACK, CEIL, WALL, hung_linear, linear_light, panel_grid, shell

R = materials.register
R("paint_sage_deep", "#8FA58C", 0.85)                    # office_small feature wall
R("paint_clay", "#C4805E", 0.8)                     # office_small accents
R("carpet_ink", "#2A2D33", 1.0)                     # office_exec floor
R("concrete_polished", "#A6A39C", 0.3)              # coworking floor
R("fabric_coral", "#E0705A", 0.95)                  # coworking pops
R("fabric_teal", "#2F8C88", 0.95)
R("EMIT_neon", "#F7C9E0", 0.4, emit="#FF4FA8", strength=4.0)
R("paint_aubergine", "#3A2A45", 0.85)               # coworking neon feature wall
R("paint_ink", "#1E2940", 0.7)                      # office_hq logo wall
R("EMIT_logo", "#D2F1FF", 0.3, emit="#58C8FF", strength=4.0)

# light task chair: seat top 0.52, backrest front face at local y 0.2
TASK_HIP = (0.0, 0.05, 0.52)


# ------------------------------------------------------------- furniture
def task_chair(b, fabric="fabric_charcoal", frame="metal_black", tall=False):
    """~150-tri swivel chair facing -Y (no armrests)."""
    for rz in (45, -45):
        with b.at(rz=rz):
            b.box(frame, -0.29, -0.02, 0.015, 0.29, 0.02, 0.05, bevel=0)
    b.cyl(frame, 0, 0, 0.05, 0.026, 0.38, n=6)
    b.box(fabric, -0.235, -0.22, 0.43, 0.235, 0.22, 0.52, bevel=0.025)
    b.box(frame, -0.02, 0.2, 0.44, 0.02, 0.25, 0.6, bevel=0)
    top = 1.24 if tall else 0.98
    with b.at(0, 0.23, 0.56, rx=-8):
        b.box(fabric, -0.22, -0.03, 0.0, 0.22, 0.03, top - 0.56, bevel=0.025)


def light_desk(b, w=1.4, d=0.7, h=0.74, top="oak_light", frame="metal_black", panel=None, inset=0.04):
    """Slab desk on two panel legs; optional modesty panel on the -Y (camera) side."""
    b.box(top, -w / 2, -d / 2, h - 0.025, w / 2, d / 2, h, bevel=0.008)
    for sx in (-1, 1):
        x = sx * (w / 2 - inset)
        b.box(frame, x - 0.015, -d / 2 + 0.05, 0.0, x + 0.015, d / 2 - 0.05, h - 0.025, bevel=0)
    if panel:
        b.box(panel, -w / 2 + inset + 0.015, -d / 2 + 0.04, 0.3, w / 2 - inset - 0.015, -d / 2 + 0.06,
              h - 0.025, bevel=0)


def light_monitor(b, w=0.56, h=0.33, z=0.92, base=0.74):
    """Screen faces -Y; stand foot sits at z = base."""
    b.box("screen_bezel", -w / 2, -0.012, z, w / 2, 0.012, z + h, bevel=0)
    b.box("EMIT_screen", -w / 2 + 0.015, -0.016, z + 0.015, w / 2 - 0.015, -0.012, z + h - 0.025, bevel=0)
    b.box("screen_bezel", -0.025, 0.012, base, 0.025, 0.035, z + 0.1, bevel=0)
    b.box("screen_bezel", -0.1, -0.05, base, 0.1, 0.09, base + 0.012, bevel=0)


def laptop(b, body="metal_brushed"):
    """Open laptop on the local floor (put it on a table top); user on the -Y side."""
    b.box(body, -0.16, -0.11, 0.0, 0.16, 0.11, 0.012, bevel=0)
    with b.at(0, 0.11, 0.012, rx=-14):
        b.box(body, -0.16, -0.008, 0.0, 0.16, 0.0, 0.21, bevel=0)
        b.box("EMIT_screen", -0.15, -0.011, 0.012, 0.15, -0.008, 0.2, bevel=0)


def workstation(b, x, yd, w=1.4, d=0.7, top="oak_light", frame="metal_black", panel=None,
                fabric="fabric_charcoal", chair="task", rz=0.0, tall=False, tag="desk", kb="plastic_white"):
    """Desk centred at (x, yd) with the sitter behind it (+Y) facing the camera."""
    with b.at(x, yd, 0):
        light_desk(b, w, d, top=top, frame=frame, panel=panel)
        sx = 1 if (int(x * 10) % 2) else -1
        with b.at(sx * (w / 2 - 0.33), -0.12, 0, rz=180 + sx * 20):
            light_monitor(b)
        b.box(kb, -0.2, 0.08, 0.74, 0.2, 0.22, 0.752, bevel=0)
        if chair == "task":
            with b.at(0, d / 2 + 0.33, 0, rz=rz):
                task_chair(b, fabric, frame="metal_black", tall=tall)
                b.anchor("seat", *TASK_HIP, tag=tag)
        else:
            with b.at(0, d / 2 + 0.345, 0, rz=rz):
                office_chair(b, fabric=fabric)
                b.anchor("seat", *HIP_OFFICE_CHAIR, tag=tag)


def exec_desk(b, w=1.8, d=0.85, h=0.75, top="walnut", body="wood_dark", leg_x=0.62):
    """Executive desk: thick top overhanging the leg panels (a guest can sit at the end)."""
    b.box(top, -w / 2, -d / 2, h - 0.04, w / 2, d / 2, h, bevel=0.01)
    for sx in (-1, 1):
        x = sx * leg_x
        b.box(body, x - 0.03, -d / 2 + 0.04, 0.0, x + 0.03, d / 2 - 0.06, h - 0.04, bevel=0.004)
    b.box(body, -leg_x, -d / 2 + 0.04, 0.25, leg_x, -d / 2 + 0.07, h - 0.04, bevel=0.004)


def glass_run(b, axis, a0, a1, c, z1=CEIL, frame="metal_frame", glass="GLASS_partition",
              posts=(), door=None, band="plastic_white", band_z=1.5):
    """Framed glass partition along `axis` ('x' or 'y') from a0 to a1 at the other
    coordinate c. posts: extra mullions; door: (d0, d1) span that gets a handle."""
    pts = sorted(set([a0, a1] + list(posts)))

    def B(mat, p0, p1, q0, q1, z0, zz1):
        if axis == "x":
            b.box(mat, p0, q0, z0, p1, q1, zz1, bevel=0)
        else:
            b.box(mat, q0, p0, z0, q1, p1, zz1, bevel=0)

    for p in pts:
        B(frame, p - 0.025, p + 0.025, c - 0.025, c + 0.025, 0.01, z1)
    B(frame, a0, a1, c - 0.03, c + 0.03, z1 - 0.05, z1)
    B(frame, a0, a1, c - 0.02, c + 0.02, 0.01, 0.06)
    for p0, p1 in zip(pts[:-1], pts[1:]):
        B(glass, p0 + 0.025, p1 - 0.025, c - 0.006, c + 0.006, 0.06, z1 - 0.05)
        if band:
            B(band, p0 + 0.025, p1 - 0.025, c - 0.008, c + 0.008, band_z, band_z + 0.04)
    if door:
        d0, d1 = door
        h = d1 - 0.12
        B("metal_brushed", h - 0.015, h + 0.015, c - 0.06, c + 0.06, 0.85, 1.35)


def reception_desk(b, x0, x1, y0, depth=0.6, h=1.05, body="walnut", top="marble", strip="EMIT_warm",
                   inner="oak", leg="metal_black"):
    """Counter facing -Y with a 0.74 m work surface behind it (y0+depth .. +0.4)."""
    b.box(body, x0, y0, 0.0, x1, y0 + depth, h - 0.04, bevel=0.012)
    b.box(top, x0 - 0.03, y0 - 0.05, h - 0.04, x1 + 0.03, y0 + depth, h, bevel=0.008)
    b.box(strip, x0 + 0.04, y0 - 0.006, 0.07, x1 - 0.04, y0 + 0.002, 0.1, bevel=0)
    b.box(inner, x0 + 0.05, y0 + depth, 0.71, x1 - 0.05, y0 + depth + 0.4, 0.74, bevel=0.006)
    for x in (x0 + 0.12, x1 - 0.12):
        b.box(leg, x - 0.02, y0 + depth + 0.3, 0.0, x + 0.02, y0 + depth + 0.36, 0.71, bevel=0)


def coffee_station(b, mug="ceramic", machine="metal_brushed"):
    """Coffee machine + cups standing on a counter top at the local origin, facing -Y."""
    b.box(machine, -0.17, -0.18, 0.0, 0.17, 0.18, 0.4, bevel=0.02)
    b.box("screen_bezel", -0.12, -0.19, 0.06, 0.12, -0.12, 0.2, bevel=0.006)
    b.box("screen_bezel", -0.15, -0.2, 0.0, 0.15, -0.1, 0.02, bevel=0)
    for i in range(3):
        b.cyl(mug, 0.3 + i * 0.1, -0.05, 0.0, 0.035, 0.08, n=8)


def books(b, x0, x1, y0, depth, z, rng, mats=("prod_red", "prod_blue", "prod_yellow", "prod_green"),
          hmin=0.18, hmax=0.27, gap=0.25):
    """Row of book blocks standing on a shelf at height z, spines facing -Y."""
    x = x0
    while x < x1 - 0.1:
        w = rng.uniform(0.12, 0.3)
        if x + w > x1:
            break
        h = rng.uniform(hmin, hmax)
        b.box(mats[rng.randrange(len(mats))], x, y0, z, x + w, y0 + depth, z + h, bevel=0)
        x += w + (rng.uniform(0.15, gap) if rng.random() < 0.25 else 0.005)


def beanbag(b, fabric):
    """Low beanbag facing -Y: seat blob top at ~0.40, back lump behind the hips."""
    b.ico(fabric, 0, 0, 0.2, 0.33, subdiv=2, scale=(1.0, 1.0, 0.6), jitter=0.03)
    b.ico(fabric, 0, 0.31, 0.42, 0.3, subdiv=2, scale=(1.05, 0.55, 0.9), jitter=0.03)


BEANBAG_HIP = (0.0, -0.02, 0.40)


def phone_booth(b, x0, x1, y0, y1, felt="fabric_teal", glass="GLASS_door", frame="metal_black"):
    """Glass phone booth against the back wall; front at y0."""
    h = 2.3
    for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
        b.box(frame, x - 0.025, y - 0.025, 0.0, x + 0.025, y + 0.025, h, bevel=0)
    b.box(frame, x0 - 0.03, y0 - 0.03, h, x1 + 0.03, y1, h + 0.08, bevel=0.01)
    b.box(frame, x0, y0, 0.0, x1, y1, 0.04, bevel=0)
    b.box(glass, x0 + 0.025, y0 - 0.006, 0.04, x1 - 0.025, y0 + 0.006, h, bevel=0)
    for x in (x0, x1):
        b.box(glass, x - 0.006, y0 + 0.025, 0.04, x + 0.006, y1 - 0.025, h, bevel=0)
    b.box(felt, x0 + 0.03, y1 - 0.06, 0.04, x1 - 0.03, y1 - 0.02, h, bevel=0)
    b.box("oak_light", x0 + 0.1, y1 - 0.3, 1.0, x1 - 0.1, y1 - 0.06, 1.04, bevel=0.006)
    b.box("metal_brushed", x1 - 0.12, y0 - 0.05, 0.9, x1 - 0.1, y0 - 0.006, 1.3, bevel=0)
    b.cyl("EMIT_warm", (x0 + x1) / 2, (y0 + y1) / 2, h - 0.02, 0.14, 0.02, n=10)


def logo_mark(b, cx, y, cz, r=0.62, mat="EMIT_logo"):
    """Abstract mark: a ring around three rising bars (no real brand)."""
    n = 28
    t, d = 0.07, 0.03

    def ring(rad, yy):
        return [(cx + rad * math.cos(2 * math.pi * i / n), yy, cz + rad * math.sin(2 * math.pi * i / n))
                for i in range(n)]
    rings = [ring(r, y), ring(r - t, y), ring(r - t, y + d), ring(r, y + d), ring(r, y)]
    b.loft(mat, rings, cap0=False, cap1=False)
    for i, hh in enumerate((0.42, 0.66, 0.9)):
        x = cx - 0.26 + i * 0.26
        b.box(mat, x - 0.08, y, cz - 0.45, x + 0.08, y + d, cz - 0.45 + hh, bevel=0.01)


def lounge_chair(b, fabric="fabric_cream", legs="oak"):
    """~300-tri armchair, same envelope and hip as props.armchair (HIP_ARMCHAIR), facing -Y."""
    b.box(fabric, -0.42, -0.4, 0.14, 0.42, 0.4, 0.42, bevel=0.035)
    b.box(fabric, -0.3, -0.38, 0.42, 0.3, 0.2, 0.52, bevel=0.04)
    with b.at(0, 0.3, 0.38, rx=-10):
        b.box(fabric, -0.42, -0.1, 0.0, 0.42, 0.1, 0.55, bevel=0.05)
    for sx in (-1, 1):
        b.box(fabric, sx * 0.36 - 0.06, -0.4, 0.14, sx * 0.36 + 0.06, 0.38, 0.66, bevel=0.04)
        for sy in (-1, 1):
            b.rod(legs, (sx * 0.33, sy * 0.31, 0.15), (sx * 0.37, sy * 0.35, 0.0), 0.02, n=5)


def can_light(b, x, y, r=0.09, mat="EMIT_warm"):
    """Cheap recessed downlight (one 10-sided disc)."""
    b.cyl(mat, x, y, CEIL - 0.008, r, 0.008, n=10)


def water_cooler(b, glass="GLASS_partition"):
    """Faces -Y."""
    b.box("plastic_white", -0.16, -0.16, 0.0, 0.16, 0.16, 0.98, bevel=0.02)
    b.box("screen_bezel", -0.11, -0.165, 0.66, 0.11, -0.12, 0.8, bevel=0.008)
    b.box("metal_brushed", -0.07, -0.19, 0.76, 0.07, -0.15, 0.785, bevel=0.005)
    b.cyl(glass, 0, 0, 0.98, 0.135, 0.38, n=12, bevel=0.03)


def printer(b):
    """Floor-standing copier facing -Y."""
    b.box("plastic_white", -0.3, -0.28, 0.0, 0.3, 0.28, 0.95, bevel=0.015)
    b.box("screen_bezel", -0.28, -0.29, 0.62, 0.28, -0.27, 0.66, bevel=0)
    b.box("plastic_white", -0.22, -0.2, 0.95, 0.22, 0.2, 1.08, bevel=0.01)
    b.box("EMIT_screen", 0.12, -0.29, 0.86, 0.26, -0.27, 0.92, bevel=0)


# ===================================================================
# office_small (4 tiles): cosy start-up
# ===================================================================
def office_small(b):
    W = 8.0
    shell(b, W, floor="wood_floor", wall="paint_warm", back="paint_sage_deep", skirting="plastic_white")
    rng = b.rng

    # --- four desks in two staggered rows, everyone facing the camera ---------
    fab = ("fabric_mustard", "fabric_terracotta")
    for i, (x, yd) in enumerate(((1.3, 5.5), (3.7, 5.5), (2.5, 3.2), (4.9, 3.2))):
        workstation(b, x, yd, w=1.3, d=0.7, top="oak_light", panel="paint_clay",
                    fabric=fab[i % 2], chair="office", rz=(-4, 5, 3, -5)[i])
    hung_linear(b, 2.5, 5.5, 3.4, 1.15, along="x", mat="EMIT_ceiling")
    hung_linear(b, 3.7, 3.2, 3.4, 1.15, along="x", mat="EMIT_ceiling")

    # --- meeting table for two (sideways seats) -------------------------------
    b.box("rug", 5.6, 4.45, 0.01, 7.75, 6.35, 0.02, bevel=0.005)
    mx, my = 6.75, 5.4
    with b.at(mx, my, 0):
        round_table(b, r=0.4, top="oak_light")
        pendant(b, drop=1.2, ceiling=CEIL, shade="paint_clay", style="cone", r=0.2)
    for sx in (-1, 1):
        with b.at(mx + sx * 0.74, my, 0, rz=90 * sx * -1):
            side_chair(b, seat="fabric_green")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")

    # --- back wall: credenza + floating shelves with books and plants ---------
    with b.at(6.05, BACK - 0.23, 0):
        cabinet(b, 3.3, 0.44, 0.72, body="oak_light", top="oak_light", doors=3, handle="metal_black")
    for z in (1.35, 1.85):
        b.box("oak_light", 4.45, BACK - 0.26, z - 0.03, 7.65, BACK, z, bevel=0.006, axes="x")
        books(b, 4.55, 6.6 if z < 1.5 else 7.5, BACK - 0.22, 0.18, z, rng)
    with b.at(7.2, BACK - 0.13, 1.35):
        plant(b, h=0.42, pot_r=0.08, style="bush", pot="paint_clay")
    with b.at(4.8, BACK - 0.23, 0.72):
        plant(b, h=0.55, pot_r=0.1, style="blades", leaf="plant_dark", pot="ceramic")
    # pinboard behind the desks
    b.box("oak_light", 0.5, BACK - 0.03, 1.25, 4.1, BACK, 2.3, bevel=0.006)
    b.box("paint_warm", 0.56, BACK - 0.035, 1.31, 4.04, BACK - 0.03, 2.24, bevel=0)
    for k in range(16):
        x = 0.7 + (k % 8) * 0.42 + rng.uniform(-0.05, 0.05)
        z = 1.45 + (k // 8) * 0.42 + rng.uniform(-0.05, 0.05)
        m = ("prod_yellow", "fabric_terracotta", "prod_blue", "prod_green")[k % 4]
        b.box(m, x, BACK - 0.04, z, x + 0.16, BACK - 0.035, z + 0.16, bevel=0)
    with b.at(0.6, 7.25, 0):
        plant(b, h=1.75, pot_r=0.24, style="ficus", pot="paint_clay")

    # --- whiteboard on the left wall, coffee corner on the right ---------------
    b.box("metal_brushed", WALL, 2.3, 0.95, WALL + 0.03, 3.8, 2.0, bevel=0.006)
    b.box("plastic_white", WALL + 0.03, 2.34, 0.99, WALL + 0.036, 3.76, 1.96, bevel=0)
    for (y0, y1, z, m) in ((2.5, 3.3, 1.75, "prod_blue"), (2.5, 3.0, 1.65, "prod_blue"),
                           (2.5, 3.5, 1.45, "fabric_terracotta"), (2.8, 3.6, 1.2, "prod_green")):
        b.box(m, WALL + 0.036, y0, z, WALL + 0.039, y1, z + 0.025, bevel=0)
    with b.at(W - WALL - 0.25, 2.3, 0, rz=-90):
        cabinet(b, 1.4, 0.5, 0.9, body="paint_clay", top="oak_light", doors=2, handle="metal_black")
        with b.at(-0.25, 0.0, 0.9):
            coffee_station(b)
        with b.at(0.45, 0.05, 0.9):
            plant(b, h=0.35, pot_r=0.08, style="bush", pot="ceramic")
    with b.at(7.45, 0.85, 0):
        plant(b, h=1.25, pot_r=0.2, style="blades", pot="ceramic")

    # people: whiteboard, coffee, window
    b.anchor("stand", 0.62, 3.05, 0, facing=-90, tag="whiteboard")
    b.anchor("stand", 7.0, 2.3, 0, facing=90, tag="coffee")
    b.anchor("stand", 0.95, 1.0, 0, facing=0, tag="window")

    for (x, y) in ((1.4, 1.6), (4.0, 1.6), (6.6, 1.6), (6.6, 3.6), (1.3, 7.0)):
        downlight(b, x, y, z=CEIL, mat="EMIT_warm")


# ===================================================================
# office_exec (8 tiles): walnut, ink carpet, 3 glass private offices
# ===================================================================
def office_exec(b):
    W = 16.0
    shell(b, W, floor="carpet_ink", wall="paint_warm", skirting="wood_dark")
    rng = b.rng
    xs = [4.9, 8.567, 12.233, W - WALL]
    gy = 4.4

    # --- glass fronts and sides of the private offices ------------------------
    doors = [x0 + 1.0 for x0 in xs[:3]]
    glass_run(b, "x", xs[0], xs[3], gy, posts=xs[1:3] + doors,
              door=None)
    for x0 in xs[:3]:
        b.box("metal_brushed", x0 + 0.86, gy - 0.06, 0.85, x0 + 0.89, gy + 0.06, 1.35, bevel=0)
    for x in xs[:3]:
        glass_run(b, "y", gy, BACK, x)

    for i in range(3):
        x0, x1 = xs[i], xs[i + 1]
        c = (x0 + x1) / 2
        # walnut panelled back wall with a credenza and art
        b.box("walnut", x0 + 0.05, BACK - 0.025, 0.09, x1 - 0.05, BACK, CEIL - 0.25, bevel=0)
        for k in (-1, 1):
            b.box("wood_dark", c + k * 1.15 - 0.01, BACK - 0.03, 0.09, c + k * 1.15 + 0.01, BACK - 0.025,
                  CEIL - 0.25, bevel=0)
        with b.at(c, BACK - 0.25, 0):
            cabinet(b, 1.8, 0.45, 0.66, body="wood_dark", top="marble", doors=3, handle="brass")
        with b.at(c, BACK - 0.025, 0):
            wall_art(b, 1.1, 0.7, z=1.45, frame="brass", art=("leather_tan", "fabric_cream", "brass")[i],
                     art2="wood_dark")
        # executive desk facing the camera, guest at the desk end (sideways)
        yd = 5.95
        with b.at(c, yd, 0):
            exec_desk(b, 1.8, 0.85)
            with b.at(0.52, -0.12, 0, rz=200):
                light_monitor(b, base=0.75, z=0.93)
            b.box("plastic_white", -0.25, 0.1, 0.75, 0.15, 0.24, 0.762, bevel=0)
            with b.at(-0.62, -0.18, 0.75):
                table_lamp(b)
            with b.at(0, 0.425 + 0.33, 0, rz=(-4, 3, 5)[i]):
                task_chair(b, "leather_black", frame="metal_black", tall=True)
                b.anchor("seat", *TASK_HIP, tag="desk")
        with b.at(c - 1.22, yd, 0, rz=90):
            side_chair(b, seat="leather_tan", wood="walnut")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
        with b.at(x1 - 0.42, gy + 0.45, 0):
            plant(b, h=1.0, pot_r=0.17, style="bush", pot="ceramic")
        ceiling_panel(b, c, 6.1, 1.2, 0.6, z=CEIL, mat="EMIT_ceiling")

    # --- reception (receptionist lines up with an office mullion) -------------
    reception_desk(b, 7.6, 9.6, 2.3, body="walnut", top="marble", strip="EMIT_warm", inner="walnut")
    with b.at(8.95, 3.08, 0, rz=180):
        light_monitor(b)
    b.cyl("ceramic", 7.9, 2.55, 1.05, 0.06, 0.2, n=10)
    with b.at(7.9, 2.55, 1.25):
        plant(b, h=0.25, pot_r=0.05, style="bush", pot="ceramic")
    b.anchor("staff", 8.6, 3.55, 0, facing=0, tag="reception")

    # --- open desks (3) + lounge on the left ------------------------------------
    for i, x in enumerate((1.0, 2.45, 3.9)):
        workstation(b, x, 5.4, w=1.3, d=0.7, top="walnut", panel="wood_dark", fabric="fabric_charcoal",
                    chair="office", rz=(3, -4, 2)[i])
    with b.at(2.5, BACK - 0.23, 0):
        cabinet(b, 4.2, 0.44, 0.74, body="walnut", top="marble", doors=6, handle="brass")
    for k in range(9):
        x = 0.55 + k * 0.48
        b.box("wood_dark", x, BACK - 0.05, 1.05, x + 0.18, BACK - 0.02, 3.0, bevel=0.005, axes="z")
    with b.at(0.65, 7.2, 0):
        plant(b, h=1.6, pot_r=0.22, style="ficus", pot="ceramic")
    b.box("rug", 0.6, 1.0, 0.01, 4.4, 2.85, 0.022, bevel=0.005)
    with b.at(1.25, 1.9, 0, rz=90):
        armchair(b, fabric="fabric_cream", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(3.75, 1.9, 0, rz=-90):
        armchair(b, fabric="fabric_cream", legs="walnut")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(2.5, 1.9, 0, rz=90):
        coffee_table(b, 0.9, 0.5, top="walnut")
    with b.at(WALL + 0.31, 3.6, 0, rz=90):   # front faces +X
        printer(b)
    b.anchor("stand", 1.0, 3.6, 0, facing=-90, tag="printer")

    # --- coffee sideboard on the right, window spot -----------------------------
    with b.at(W - WALL - 0.25, 2.1, 0, rz=-90):
        cabinet(b, 1.4, 0.5, 0.86, body="walnut", top="marble", doors=2, handle="brass")
        with b.at(-0.25, 0.0, 0.86):
            coffee_station(b)
    with b.at(15.45, 0.8, 0):
        plant(b, h=1.3, pot_r=0.2, style="blades", pot="ceramic")
    b.anchor("stand", 14.85, 2.1, 0, facing=90, tag="coffee")
    b.anchor("stand", 12.25, 1.0, 0, facing=0, tag="window")

    for x in (1.5, 3.5, 6.0, 8.6, 11.0, 13.4):
        for y in (1.4, 3.2):
            downlight(b, x, y, z=CEIL, mat="EMIT_warm", trim="brass")
    linear_light(b, 0.6, 4.5, 5.4, mat="EMIT_ceiling")


# ===================================================================
# coworking (10 tiles): hot desks, phone booths, coffee bar, beanbags, neon
# ===================================================================
def long_table(b, x0, x1, yc, depth=0.9, h=0.74, top="oak_light", frame="metal_black", legs=()):
    b.box(top, x0, yc - depth / 2, h - 0.03, x1, yc + depth / 2, h, bevel=0.01)
    for x in legs:
        b.box(frame, x - 0.02, yc - depth / 2 + 0.06, 0.0, x + 0.02, yc + depth / 2 - 0.06, 0.04, bevel=0)
        b.box(frame, x - 0.02, yc - 0.03, 0.04, x + 0.02, yc + 0.03, h - 0.03, bevel=0)
    b.box(frame, legs[0], yc - 0.015, h - 0.1, legs[-1], yc + 0.015, h - 0.03, bevel=0)


def coworking(b):
    W = 20.0
    shell(b, W, floor="concrete_polished", wall="paint_white", skirting="paint_charcoal")
    rng = b.rng
    fabrics = ("fabric_teal", "fabric_coral", "fabric_mustard")

    # --- two long hot-desk tables, sitters behind them face the camera --------
    k = 0
    for (x0, x1, yc, legs) in ((1.0, 8.2, 3.0, (1.25, 4.6, 7.95)),
                               (1.6, 8.8, 5.6, (1.85, 5.2, 8.55))):
        long_table(b, x0, x1, yc, legs=legs)
        for i in range(6):
            x = x0 + 0.6 + 1.2 * i
            with b.at(x, yc + 0.13, 0.74, rz=180):
                laptop(b)
            with b.at(x, yc + 0.45 + 0.33, 0, rz=rng.uniform(-6, 6)):
                task_chair(b, fabrics[k % 3])
                b.anchor("seat", *TASK_HIP, tag="desk")
            k += 1
        hung_linear(b, (x0 + x1) / 2, yc, x1 - x0 - 0.6, 1.1, along="x", mat="EMIT_ceiling")
    # end seats on the back table (sideways)
    for (x, rz) in ((1.6 - 0.33, 90), (8.8 + 0.33, -90)):
        with b.at(x + (0.03 if rz > 0 else -0.03), 5.6, 0, rz=rz):
            task_chair(b, "fabric_coral")
            b.anchor("seat", *TASK_HIP, tag="desk")
        with b.at(x + (0.45 if rz > 0 else -0.45), 5.6, 0.74, rz=rz + 180):
            laptop(b)

    # --- beanbag lounge under the neon -------------------------------------------
    b.box("rug_blue", 9.9, 1.6, 0.01, 13.9, 5.0, 0.022, bevel=0.006)
    with b.at(11.9, 2.7, 0):
        round_table(b, r=0.45, h=0.38, top="oak_light")
    for (x, y, rz, f) in ((10.6, 3.75, 20, "fabric_coral"), (11.9, 4.1, 0, "fabric_mustard"),
                          (13.2, 3.75, -20, "fabric_teal"), (13.45, 2.15, -80, "fabric_coral")):
        with b.at(x, y, 0, rz=rz):
            beanbag(b, f)
            b.anchor("seat", *BEANBAG_HIP, tag="lounge")
    b.box("paint_aubergine", 9.6, BACK - 0.015, 0.09, 14.2, BACK, CEIL, bevel=0)
    b.text("EMIT_neon", "CREATE", 11.9, BACK - 0.03, 2.62, 0.5, depth=0.02)
    pts = [(10.5 + i * 0.35, BACK - 0.04, 2.1 + 0.08 * math.sin(i * 1.3)) for i in range(9)]
    for p0, p1 in zip(pts[:-1], pts[1:]):
        b.rod("EMIT_neon", p0, p1, 0.012, n=6)
    with b.at(11.9, BACK - 0.24, 0):
        cabinet(b, 3.8, 0.42, 0.6, body="oak_light", top="oak_light", doors=4, handle="metal_black")
    books(b, 10.1, 11.3, BACK - 0.2, 0.16, 0.6, rng, mats=("fabric_coral", "fabric_teal", "fabric_mustard"))
    for x in (12.6, 13.5):
        with b.at(x, BACK - 0.24, 0.6):
            plant(b, h=0.5, pot_r=0.1, style="bush", pot="ceramic")

    # --- phone booths at the back right --------------------------------------------
    for (x0, x1) in ((14.4, 15.6), (15.9, 17.1)):
        phone_booth(b, x0, x1, 6.5, BACK - 0.02)
        b.anchor("stand", (x0 + x1) / 2, 7.05, 0.04, facing=0, tag="booth")   # on the booth floor plate

    # --- self-serve coffee bar along the right wall -----------------------------------
    cx0 = W - WALL - 0.65
    b.box("plastic_white", cx0 + 0.03, 1.8, 0.0, W - WALL, 5.4, 0.91, bevel=0.01)
    b.box("oak_light", cx0, 1.78, 0.91, W - WALL, 5.42, 0.95, bevel=0.008)
    b.box("paint_charcoal", cx0 + 0.03, 1.8, 0.0, cx0 + 0.06, 5.4, 0.08, bevel=0)
    with b.at(W - WALL - 0.33, 3.0, 0.95, rz=-90):
        coffee_station(b)
    with b.at(W - WALL - 0.33, 4.6, 0.95, rz=-90):
        coffee_station(b, machine="fabric_teal")
    b.box("oak_light", W - WALL - 0.28, 1.9, 1.62, W - WALL, 5.3, 1.65, bevel=0.005, axes="y")
    for i in range(8):
        y = 2.1 + i * 0.42
        b.cyl("ceramic" if i % 3 else "fabric_coral", W - WALL - 0.14, y, 1.65, 0.045, 0.1, n=8)
    for y in (2.2, 3.6, 5.0):
        with b.at(W - WALL - 0.45, y, 0):
            pendant(b, drop=1.25, ceiling=CEIL, shade="fabric_coral", style="cone", r=0.16)
    b.anchor("stand", W - WALL - 1.05, 2.8, 0, facing=90, tag="coffee")
    b.anchor("stand", W - WALL - 1.05, 4.3, 0, facing=90, tag="coffee")

    # --- plants and lights ---------------------------------------------------------------
    with b.at(18.95, 7.1, 0):
        plant(b, h=1.8, pot_r=0.25, style="ficus", pot="paint_charcoal")
    with b.at(0.55, 0.9, 0):
        plant(b, h=1.2, pot_r=0.2, style="blades", pot="ceramic")
    with b.at(9.35, 7.2, 0):
        plant(b, h=1.5, pot_r=0.22, style="ficus", pot="ceramic")
    for x in (11.0, 12.8, 15.7):
        for y in (1.6, 4.0):
            downlight(b, x, y, z=CEIL)


# ===================================================================
# office_hq (16 tiles): reception + logo wall, glass boardroom, 16 desks,
# executive corner office
# ===================================================================
def office_hq(b):
    W = 32.0
    shell(b, W, floor="stone_pale", wall="paint_white", skirting="paint_charcoal")
    rng = b.rng

    # --- reception and logo wall ---------------------------------------------------------
    b.box("paint_ink", 0.6, BACK - 0.03, 0.09, 6.6, BACK, CEIL, bevel=0)
    logo_mark(b, 3.6, BACK - 0.06, 2.45)
    b.box("EMIT_logo", 0.6, BACK - 0.05, 0.09, 6.6, BACK - 0.03, 0.12, bevel=0)
    reception_desk(b, 1.9, 5.3, 3.6, body="marble", top="marble", strip="EMIT_logo", inner="oak")
    with b.at(2.4, 4.38, 0, rz=180):
        light_monitor(b)
    b.anchor("staff", 3.0, 4.85, 0, facing=0, tag="reception")
    b.anchor("stand", 4.4, 3.05, 0, facing=180, tag="visitor")
    for (y, rz) in ((2.0, 90), (3.1, 90)):
        with b.at(0.6, y, 0, rz=rz):
            lounge_chair(b, fabric="fabric_cream", legs="oak")
            b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(0.55, 5.6, 0):
        plant(b, h=1.6, pot_r=0.22, style="ficus", pot="paint_ink")
    with b.at(6.95, 5.8, 0, rz=-90):
        water_cooler(b)
    b.anchor("stand", 6.3, 5.8, 0, facing=90, tag="water_cooler")

    # --- glass boardroom, table for 8 ------------------------------------------------------
    bx0, bx1, by = 7.4, 14.2, 3.4
    glass_run(b, "x", bx0, bx1, by, posts=(9.2, 10.2, 12.4), door=(9.2, 10.2))
    for x in (bx0, bx1):
        glass_run(b, "y", by, BACK, x)
    tx, ty = 10.8, 5.6
    b.box("walnut", tx - 1.8, ty - 0.6, 0.71, tx + 1.8, ty + 0.6, 0.75, bevel=0.012)
    for x in (tx - 0.9, tx + 0.9):
        b.box("metal_dark", x - 0.15, ty - 0.25, 0.0, x + 0.15, ty + 0.25, 0.71, bevel=0.01)
    for x in (tx - 1.2, tx, tx + 1.2):
        with b.at(x, ty + 0.6 + 0.34, 0):
            side_chair(b, seat="leather_black", frame="metal_black")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    for x in (tx - 1.2, tx, tx + 1.2):
        with b.at(x, ty - 0.6 - 0.34, 0, rz=180):
            side_chair(b, seat="leather_black", frame="metal_black")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    for (x, rz) in ((tx - 1.8 - 0.34, 90), (tx + 1.8 + 0.34, -90)):
        with b.at(x, ty, 0, rz=rz):
            side_chair(b, seat="leather_black", frame="metal_black")
            b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    with b.at(tx, BACK, 0):
        props.tv(b, 2.0, 1.1, z=1.25)
    with b.at(tx, BACK - 0.24, 0):
        cabinet(b, 2.6, 0.44, 0.6, body="walnut", top="walnut", doors=4, handle="metal_brushed")
    hung_linear(b, tx, ty, 3.2, 1.05, along="x", mat="EMIT_ceiling")
    with b.at(13.75, 7.35, 0):
        plant(b, h=1.3, pot_r=0.2, style="bush", pot="paint_ink")

    # --- open plan: 16 desks in two staggered rows facing the camera -----------------------
    b.box("carpet", 14.5, 2.45, 0.01, 26.1, 7.35, 0.02, bevel=0.004)
    for row, (yd, x0, fab) in enumerate(((3.2, 15.3, "fabric_blue"), (5.8, 15.975, "fabric_charcoal"))):
        for i in range(8):
            workstation(b, x0 + 1.35 * i, yd, w=1.3, d=0.7, top="plastic_white", frame="metal_brushed",
                        panel="paint_ink", fabric=fab, chair="task", rz=rng.uniform(-5, 5), kb="screen_bezel")
    with b.at(20.35, BACK - 0.23, 0):
        cabinet(b, 11.4, 0.42, 0.75, body="plastic_white", top="oak", doors=8, handle="metal_brushed")
    for x, style in ((17.3, "bush"), (23.6, "blades")):
        with b.at(x, BACK - 0.23, 0.75):
            plant(b, h=0.6, pot_r=0.1, style=style, pot="paint_ink")
    panel_grid(b, [16.0, 18.7, 21.4, 24.1], [1.4, 3.9, 6.4])
    b.anchor("stand", 16.6, 1.0, 0, facing=0, tag="window")
    b.anchor("stand", 22.6, 1.0, 0, facing=0, tag="window")

    # --- executive corner office ------------------------------------------------------------------
    ex0, ey = 26.4, 3.0
    glass_run(b, "x", ex0, W - WALL, ey, posts=(27.4,), door=(ex0, 27.4))
    glass_run(b, "y", ey, BACK, ex0)
    b.box("rug_blue", 27.0, 3.6, 0.01, 31.4, 7.3, 0.022, bevel=0.005)
    cx, yd = 29.1, 5.4
    with b.at(cx, yd, 0):
        exec_desk(b, 2.0, 0.9, top="walnut", body="metal_dark", leg_x=0.7)
        with b.at(0.58, -0.12, 0, rz=200):
            light_monitor(b, base=0.75, z=0.93)
        with b.at(0, 0.45 + 0.33, 0):
            task_chair(b, "leather_black", tall=True)
            b.anchor("seat", *TASK_HIP, tag="desk")
    with b.at(cx - 1.32, yd, 0, rz=90):
        side_chair(b, seat="leather_tan", frame="metal_black")
        b.anchor("seat", *HIP_SIDE_CHAIR, tag="meeting")
    with b.at(30.9, 3.9, 0, rz=-90):
        lounge_chair(b, fabric="fabric_cream", legs="oak")
        b.anchor("seat", *HIP_ARMCHAIR, tag="lounge")
    with b.at(cx, BACK - 0.2, 0):
        cabinet(b, 3.0, 0.36, 0.8, body="walnut", top="walnut", doors=4, handle="metal_brushed")
    for z in (1.45, 1.95):
        b.box("walnut", cx - 1.5, BACK - 0.3, z - 0.03, cx + 1.5, BACK, z, bevel=0.005, axes="x")
        books(b, cx - 1.4, cx + 1.4, BACK - 0.26, 0.2, z, rng,
              mats=("leather_tan", "fabric_blue", "fabric_cream", "paint_ink"))
    with b.at(W - WALL, 5.6, 0, rz=-90):
        wall_art(b, 1.2, 0.8, z=1.45, frame="metal_dark", art="fabric_blue", art2="leather_tan")
    with b.at(31.35, 7.3, 0):
        plant(b, h=1.5, pot_r=0.2, style="ficus", pot="paint_ink")
    ceiling_panel(b, cx, 5.6, 1.2, 0.6, z=CEIL)

    # --- general lighting ---------------------------------------------------------------------------
    for x in (1.6, 3.6, 5.6):
        for y in (1.6, 3.0):
            can_light(b, x, y)
    for x in (8.6, 10.8, 13.0, 27.6, 29.6, 31.0):
        can_light(b, x, 1.6)
