#!/usr/bin/env python3
"""Independent check of the exported GLBs against docs/ASSET_SPEC.md.

Reads public/assets/models/*.glb directly (no Blender needed):

    python3 blender/verify_assets.py [names...]     (no names = every asset)

Checks: every spec asset exists and is in the manifest; one mesh node per
material (single primitive each); triangle budgets; sizes and origins in game
axes (x right, y up, z toward the camera); material prefixes (EMIT_ emissive,
GLASS_ blended alpha, TINT_ light base colour); no cameras, lights or
textures; seamless tiling of the tileable pieces; the person's leg/arm split;
and the rooms' people anchors (see check_anchors).
Exit code 1 on any failure.
"""

import json
import math
import os
import struct
import sys
from array import array

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "assets")

ROOM = 15000
# name: (budget, size [w, h, d] or None, origin rule)
SPEC = {
    "office": (ROOM, (12, 3.7, 8), "corner"), "apartment": (ROOM, (16, 3.7, 8), "corner"),
    "cafe": (ROOM, (8, 3.7, 8), "corner"), "restaurant": (ROOM, (16, 3.7, 8), "corner"),
    "shop": (ROOM, (8, 3.7, 8), "corner"), "food_court": (ROOM, (24, 3.7, 8), "corner"),
    "car_park": (ROOM, (20, 3.7, 8), "corner"), "metro_station": (ROOM, (48, 3.7, 8), "corner"),
    "lobby_segment": (3000, (2, 3.7, 8), "corner"), "lobby_entrance": (3000, (2, 3.7, 8), "corner"),
    "sky_lobby_segment": (3000, (2, 3.7, 8), "corner"),
    "elevator_shaft": (4000, (4, 4, 8), "corner"), "elevator_doors": (4000, None, "inside4"),
    "elevator_cabin": (4000, (3.2, 2.8, 3.5), "cabin"), "elevator_cabin_express": (4000, (3.2, 2.8, 3.5), "cabin"),
    "elevator_cabin_service": (4000, (3.2, 2.8, 3.5), "cabin"),
    "stairs": (4000, (4, 4, 8), "corner"), "escalator": (4000, (6, 4, 1.6), "corner"),
    "person": (900, None, "feet"), "car": (2500, None, "bottom"), "metro_train": (12000, None, "bottom"),
    "tree": (800, None, "bottom"), "street_lamp": (800, None, "bottom"), "bench": (800, None, "bottom"),
    "facade_panel": (800, (2, 4, 0.15), "corner"), "roof_crown": (800, None, "corner"),
}
for s in "abcdef":
    SPEC[f"skyline_{s}"] = (600, None, "bottom")
# economy update rooms: name -> tiles
NEW_ROOMS = {
    "janitor": 2, "maintenance": 3, "security": 3, "apt_studio": 4, "apt_1bed": 6, "apt_3bed": 10, "penthouse": 16,
    "office_small": 4, "office_exec": 8, "coworking": 10, "office_hq": 16,
    "bakery": 4, "bubble_tea": 2, "noodle_bar": 6, "fast_food": 6, "fine_dining": 12, "bar": 6,
    "curry_house": 8, "trattoria": 8, "sushi_bar": 6, "steakhouse": 10, "korean_bbq": 10,
    "hotel_standard": 4, "hotel_twin": 6, "hotel_suite": 10, "front_desk": 6, "linen_room": 2,
    "conference_room": 8, "ballroom": 20,
    "substation": 6, "water_pumps": 6, "comms_room": 4, "bin_store": 3, "generator_room": 4, "security_hq": 8, "medical_bay": 4,
    "convenience": 3, "pharmacy": 4, "bookshop": 4, "florist": 2, "electronics": 6, "supermarket": 12,
    "gym": 8, "salon": 4, "clinic": 6, "laundromat": 3, "daycare": 8, "spa": 8,
    "cinema": 16, "arcade": 6, "karaoke": 6, "rooftop_bar": 10,
}
for _n, _t in NEW_ROOMS.items():
    SPEC[_n] = (ROOM, (2 * _t, 3.7, 8), "corner")
SPEC["ballroom"] = (22000, (40, 3.7, 8), "corner")   # 40 m wide, 64 banquet chairs
# Milestone 4-6: destinations, future transit, twin tower
SPEC["observation_deck"] = (ROOM, (24, 3.7, 8), "corner")
SPEC["sky_garden"] = (ROOM, (32, 3.7, 8), "corner")
SPEC["expo_hall"] = (22000, (60, 3.7, 8), "corner")
SPEC["sky_arena"] = (22000, (80, 3.7, 8), "corner")
SPEC["maglev_shaft"] = (4000, (8, 4, 8), "corner")
SPEC["maglev_cabin"] = (4000, (3.2, 2.8, 3.5), "cabin")
SPEC["drone_port"] = (ROOM, (20, 3.7, 8), "corner")
SPEC["drone"] = (3000, None, "bottom")
SPEC["cargo_hub"] = (ROOM, (16, 3.7, 8), "corner")
SPEC["sky_bridge_segment"] = (3000, (2, 3.7, 8), "corner")
SPEC["sky_pavilion"] = (18000, (40, 3.7, 8), "corner")
SPEC["cleaning_cart"] = (800, None, "bottom")
SPEC["bin_truck"] = (4000, None, "bottom")
SPEC["bin_bag"] = (400, None, "bottom")
# Milestone 8 outdoors (open-air rooms)
SPEC["pocket_park"] = (ROOM, (12, 3.7, 8), "corner")
SPEC["market_stalls"] = (ROOM, (12, 3.7, 8), "corner")
SPEC["terrace_cafe"] = (ROOM, (12, 3.7, 8), "corner")
SPEC["terrace_garden"] = (ROOM, (12, 3.7, 8), "corner")
SPEC["rooftop_pool"] = (18000, (28, 3.7, 8), "corner")
SPEC["open_air_cinema"] = (18000, (32, 3.7, 8), "corner")
# Pets update (rooms_pets.py)
SPEC["pet_relief"] = (ROOM, (4, 3.7, 8), "corner")
SPEC["dog_run"] = (ROOM, (16, 3.7, 8), "corner")
SPEC["pet_shop"] = (ROOM, (8, 3.7, 8), "corner")
SPEC["vet"] = (ROOM, (8, 3.7, 8), "corner")
SPEC["pet_groomer"] = (ROOM, (6, 3.7, 8), "corner")
SPEC["dog"] = (600, None, "bottom")
SPEC["cat"] = (600, None, "bottom")
SPEC["pet_sign"] = (600, None, "bottom")
# Venues update 2 (rooms_venues2.py)
for _n, _t in (("dim_sum", 6), ("thai_kitchen", 5), ("taqueria", 4), ("dessert_parlour", 3), ("sports_store", 6),
               ("toy_store", 5), ("jewellery", 3), ("beauty_store", 4)):
    SPEC[_n] = (ROOM, (2 * _t, 3.7, 8), "corner")
SPEC["department_store"] = (18000, (32, 3.7, 8), "corner")
# Milestone 10 kids (rooms_kids.py)
SPEC["tower_school"] = (18000, (24, 3.7, 8), "corner")
SPEC["kids_club"] = (ROOM, (12, 3.7, 8), "corner")
SPEC["playground"] = (ROOM, (16, 3.7, 8), "corner")
# Horse racing (rooms_racing.py)
SPEC["stable_block"] = (ROOM, (20, 3.7, 8), "corner")
# Racing trophies (lobby_trophies.py): sizes are game axes [w, h, d]
SPEC["lobby_trophy_cabinet"] = (3000, (1.8, 2.3, 0.5), "bottom")
SPEC["lobby_trophy_cup"] = (900, (0.24, 0.42, 0.16), "bottom")
THUMBS = [n for n in SPEC if SPEC[n][2] in ("corner", "inside4", "cabin")
          and n not in ("facade_panel", "roof_crown")]
# Minimum anchors per room. Keys: a type ("seat", "stand", "browse", "staff";
# counts adults only, i.e. not tag KID), "type:tag" (e.g. "seat:desk",
# "stand:queue", "seat:KID"), or "table" = seats with a table/desk surface in
# front of the knees (found by probing the model, see check_anchors).
def _m(**kw):
    return {k.replace("__", ":"): v for k, v in kw.items()}


ROOM_ANCHORS = {
    "office": dict(seat=6, stand=3, table=6),
    "apartment": dict(seat=5, stand=3, table=2),
    "cafe": dict(seat=8, staff=1, stand=2, table=8),
    "restaurant": dict(seat=16, staff=2, table=16),
    "shop": dict(browse=7, staff=1, stand=2),
    "food_court": dict(seat=26, staff=3, stand=4, table=26),
    # --- economy update (from the brief) ---
    "janitor": _m(staff=2, stand=1),
    "maintenance": _m(staff=1, stand=2),
    "security": _m(seat=1, staff=1, stand=1),
    "security_hq": _m(seat__console=2, staff=1, stand=1),
    "medical_bay": _m(staff=2),
    "apt_studio": _m(seat=3, stand=2),
    "apt_1bed": _m(seat=4, stand=2),
    "apt_3bed": _m(seat=7, stand=3, seat__KID=2),
    "penthouse": _m(seat=10, stand=4, seat__piano=1),
    "office_small": _m(seat__desk=4, seat__meeting=2, stand=2),
    "office_exec": _m(seat__desk=6, seat__meeting=2, staff__reception=1, stand=2),
    "coworking": _m(seat__desk=12, seat__lounge=3, stand=3),
    "office_hq": _m(staff__reception=1, seat__meeting=8, seat__desk=16, stand=4),
    "bakery": _m(seat=4, staff=2, stand__queue=2),
    "bubble_tea": _m(seat=2, staff=2, stand__queue=3),
    "noodle_bar": _m(seat=10, staff=2, stand__queue=2),
    "fast_food": _m(seat=12, staff=3, stand__queue=3),
    "fine_dining": _m(seat=16, staff=4, staff__chef=1, staff__sommelier=1, staff__waiter=1, staff__host=1),
    "bar": _m(seat=10, staff=2),
    "curry_house": _m(seat=16, staff=2, staff__chef=1, table=16),
    "trattoria": _m(seat=16, staff=2, staff__chef=1, table=16),
    "sushi_bar": _m(seat=12, staff=2, seat__counter=8),
    "steakhouse": _m(seat=18, staff=3, staff__chef=1, staff__host=1, table=18),
    "korean_bbq": _m(seat=20, staff=2, table=20),
    "hotel_standard": _m(seat=3, seat__desk=1, stand=2),
    "hotel_twin": _m(seat=4, seat__sofa=2, stand=2),
    "hotel_suite": _m(seat=8, seat__sofa=3, seat__dining=2, stand=3),
    "front_desk": _m(staff=2, staff__clerk=2, stand__queue=4, seat__lounge=3),
    "linen_room": _m(staff=2, stand=1),
    "conference_room": _m(seat__meeting=20, stand__coffee=3, staff__presenter=1, table=20),
    "ballroom": _m(seat__table=64, stand__dance=12, stand__drinks=4, staff__band=3, staff__bar=2, staff__waiter=2, staff__speaker=1, table=64),
    "convenience": _m(browse=4, staff=1, stand__queue=2),
    "pharmacy": _m(browse=5, staff=2, staff__pharmacist=1, staff__cashier=1, stand__queue=2),
    "bookshop": _m(browse=6, staff=1, seat=1),
    "florist": _m(browse=3, staff=1),
    "electronics": _m(browse=7, staff=2, staff__sales=1, staff__technician=1, stand__queue=2),
    "supermarket": _m(browse=12, staff=4, staff__till=3, staff__deli=1, stand__queue=4),
    "gym": _m(stand__TREADMILL=3, seat__BIKE=2, stand__WEIGHTS=2, stand__MAT=2, staff=2),
    "salon": _m(seat__CLIENT=3, staff__STYLIST=3, seat=5),
    "clinic": _m(seat=7, seat__PATIENT=2, staff__doctor=2, staff=3),
    "laundromat": _m(seat=3, stand=2, staff=1),
    "daycare": _m(seat__KID=6, stand__KID=4, staff=3, stand=2),
    "spa": _m(seat__TREATMENT=2, seat=6, staff=3, staff__therapist=2, staff__reception=1),
    "cinema": _m(seat=30, staff=2),
    "arcade": _m(stand__game=6, staff=1),
    "karaoke": _m(seat=8, staff=2),
    "rooftop_bar": _m(seat=12, staff=2),
    # --- Milestone 4-6 ---
    "observation_deck": _m(stand__view=16, stand__telescope=4, seat__bench=4, staff__tickets=1, staff__shop=1),
    "sky_garden": _m(stand__stroll=12, seat__bench=8),
    "expo_hall": _m(browse__booth=20, stand__aisle=8, stand__queue=3, staff__exhibitor=6, staff__registration=2),
    "sky_arena": _m(seat__table=120, stand__dance=10, stand__drinks=4, staff__band=4, staff__speaker=1,
                    staff__bar=2, staff=4),
    "drone_port": _m(seat__waiting=10, stand__view=4, stand__queue=2, staff__gate=1, staff__crew=1),
    "cargo_hub": _m(staff=3),
    "sky_pavilion": _m(stand__view=10, stand__drinks=4, seat__lounge=6, seat__bar=4, staff__bartender=1,
                       staff__host=1),
    # --- Milestone 8 outdoors ---
    "pocket_park": _m(seat__bench=4, seat__lawn=2, stand__stroll=4),
    "market_stalls": _m(browse__stall=6, staff__stall=3),
    "terrace_cafe": _m(seat__table=10, staff__counter=1, table=10),
    "terrace_garden": _m(stand__stroll=4, seat__bench=2, seat__lounger=2),
    "rooftop_pool": _m(stand__swim=6, seat__lounger=8, stand__bar=2, staff__lifeguard=1, staff__bar=1),
    "open_air_cinema": _m(seat__cinema=30, stand__snacks=3, staff__snacks=1, staff__projector=1),
    # --- Pets update ("dog" spots are tested with a full person's body) ---
    "pet_relief": _m(stand__owner=3, stand__dog=3),
    "dog_run": _m(stand__owner=5, seat__bench=4, stand__dog=8),
    "pet_shop": _m(browse__shelf=5, staff__counter=1, stand__queue=2),
    "vet": _m(seat__waiting=3, stand__PATIENT=1, staff__vet=1, staff__desk=1),
    "pet_groomer": _m(stand__CLIENT=2, staff__groomer=2, seat__waiting=2),
    # --- venues update 2 ---
    "dim_sum": _m(seat__table=10, staff__counter=2, stand__queue=2, table=10),
    "thai_kitchen": _m(seat__table=8, staff__counter=2, stand__queue=2, table=8),
    "taqueria": _m(seat__table=6, staff__counter=2, stand__queue=3, table=6),
    "dessert_parlour": _m(seat__table=4, staff__counter=1, stand__queue=2, table=4),
    "sports_store": _m(browse__shelf=6, staff__counter=1, stand__queue=2),
    "toy_store": _m(browse__shelf=5, staff__counter=1, stand__queue=2),
    "jewellery": _m(browse__case=4, staff__counter=1, seat__sofa=1),
    "beauty_store": _m(browse__shelf=4, seat__makeover=2, staff__counter=1, stand__queue=1),
    "department_store": _m(browse__shelf=14, staff__counter=3, stand__queue=3),
    # --- Milestone 10 kids ---
    "tower_school": _m(seat__KID=12, stand__KID=3, staff=2, staff__teacher=2, stand=2, stand__parent=2),
    "kids_club": _m(seat__KID=6, stand__KID=4, staff=1, staff__carer=1, stand=2, stand__parent=2),
    "playground": _m(stand__KID=6, seat__KID=2, seat__bench=4, stand=2, stand__parent=2),
    # --- horse racing ---
    "stable_block": _m(stand__groom=2),
}
KID_SCALE = 0.6      # the game draws kids as a 0.6-scale person (1.05 m; seated hips 0.28 m)
LEGS_FREE = ("BIKE",)  # straddled seats: legs go either side of the frame, so only the
                       # upper body is tested against the geometry
ANCHOR_TYPES = ("seat", "stand", "browse", "staff")
MIN_SPACING = 0.6
EDGE_X, FRONT_Z, BACK_Z = 0.3, -0.6, -7.6

# The person as a few boxes in the anchor's frame, built from the game's pose
# rules (person 0.55 wide, 0.36 deep, 1.75 tall). Columns: name, side s0..s1
# (across the body), forward f0..f1 (along yaw), up u0..u1 (from the anchor y:
# the hips for a seat, the floor for the rest). Boxes never reach below 3 cm
# above the anchor floor, so the floor and rugs don't count as hits.
SEATED = (
    ("torso", -0.20, 0.20, -0.14, 0.12, 0.03, 0.62),   # back of the body 14 cm behind the hips
    ("head", -0.10, 0.10, -0.10, 0.12, 0.62, 0.88),
    ("arms", -0.275, 0.275, -0.08, 0.10, 0.25, 0.60),  # full width only above armrest height
    ("thighs", -0.18, 0.18, 0.00, 0.45, 0.03, 0.16),   # 0.43 m forward at hip height
    ("shins", -0.17, 0.17, 0.37, 0.50, -0.47, 0.00),   # hang 0.47 m straight down from the knee
    ("feet", -0.17, 0.17, 0.37, 0.58, -0.47, -0.38),
)
STANDING = (
    ("legs", -0.18, 0.18, -0.15, 0.15, 0.03, 0.75),
    ("body", -0.275, 0.275, -0.18, 0.18, 0.75, 1.60),  # arms hang to ~0.75 m
    ("head", -0.12, 0.12, -0.12, 0.14, 1.60, 1.75),
)
SHRINK = 0.005   # 5 mm grace so touching (not intersecting) surfaces don't count


def body_boxes(a):
    """[(name, s0, s1, f0, f1, y0, y1)] in the anchor frame, absolute y.
    Tag KID scales the body by KID_SCALE; tags in LEGS_FREE drop the leg boxes."""
    out = []
    y = a["y"]
    k = KID_SCALE if a.get("tag") == "KID" else 1.0
    seat = a["type"] == "seat"
    floor = y - 0.47 * k if seat else y   # lowest the body reaches
    for (n, s0, s1, f0, f1, u0, u1) in (SEATED if seat else STANDING):
        if seat and a.get("tag") in LEGS_FREE and n in ("thighs", "shins", "feet"):
            continue
        s0, s1, f0, f1, u0, u1 = (v * k for v in (s0, s1, f0, f1, u0, u1))
        y0 = max(y + u0, floor + 0.03) if seat else y + max(u0, 0.03)
        y0 = max(y0, 0.03)
        y1 = y + u1
        if y1 - y0 > 0.01:
            out.append((n, s0, s1, f0, f1, y0, y1))
    return out


def anchor_frame(a):
    t = math.radians(a["yaw"])
    f = (math.sin(t), math.cos(t))      # forward in game (x, z): yaw 0 = +z (camera)
    s = (math.cos(t), -math.sin(t))     # across the body
    return f, s


TILE_X = ("lobby_segment", "sky_lobby_segment", "lobby_entrance", "roof_crown", "facade_panel",
          "sky_bridge_segment")
TILE_Y = ("elevator_shaft", "maglev_shaft")    # game Y = up


def read_glb(path):
    with open(path, "rb") as f:
        data = f.read()
    magic, version, length = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "not a GLB"
    off = 12
    js, binc = None, b""
    while off < length:
        clen, ctype = struct.unpack_from("<II", data, off)
        chunk = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk)
        elif ctype == 0x004E4942:
            binc = chunk
        off += 8 + clen
    return js, binc


def accessor(js, binc, idx):
    acc = js["accessors"][idx]
    bv = js["bufferViews"][acc["bufferView"]]
    comp = {5126: "f", 5125: "I", 5123: "H", 5121: "B"}[acc["componentType"]]
    ncomp = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[acc["type"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    arr = array(comp)
    size = array(comp).itemsize
    stride = bv.get("byteStride", size * ncomp)
    if stride == size * ncomp:
        arr.frombytes(binc[start: start + acc["count"] * ncomp * size])
    else:
        for i in range(acc["count"]):
            arr.frombytes(binc[start + i * stride: start + i * stride + ncomp * size])
    return [tuple(arr[i * ncomp:(i + 1) * ncomp]) for i in range(acc["count"])]


def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def boundary_set(points, axis, value, tol=1e-3):
    other = [i for i in range(3) if i != axis]
    return {tuple(round(p[i], 3) for i in other) for p in points if abs(p[axis] - value) < tol}


def check(name, js, binc):
    budget, size, origin = SPEC[name]
    errs, warns = [], []
    if js.get("cameras"):
        errs.append("contains cameras")
    if "KHR_lights_punctual" in js.get("extensionsUsed", []):
        errs.append("contains lights")
    if js.get("images") or js.get("textures"):
        errs.append("contains textures")
    mats = js.get("materials", [])
    nodes = [n for n in js["nodes"] if "mesh" in n]
    used = []
    tris = 0
    lo, hi = [1e9] * 3, [-1e9] * 3
    pts_by_mat = {}
    part_attr = {}
    for n in nodes:
        if any(k in n for k in ("translation", "rotation", "scale", "matrix")):
            errs.append(f"node {n.get('name')} has a transform (origin must be baked)")
        prims = js["meshes"][n["mesh"]]["primitives"]
        if len(prims) != 1:
            errs.append(f"node {n.get('name')} has {len(prims)} primitives")
        for p in prims:
            m = mats[p["material"]]["name"]
            used.append(m)
            pos = accessor(js, binc, p["attributes"]["POSITION"])
            pts_by_mat[m] = pos
            if "_PART" in p["attributes"]:
                part_attr[m] = [v[0] for v in accessor(js, binc, p["attributes"]["_PART"])]
            idx = js["accessors"][p["indices"]]["count"] if "indices" in p else len(pos)
            tris += idx // 3
            for v in pos:
                for i in range(3):
                    lo[i] = min(lo[i], v[i])
                    hi[i] = max(hi[i], v[i])
    if len(used) != len(set(used)):
        errs.append("more than one mesh per material")
    if tris > budget:
        errs.append(f"{tris} tris > budget {budget}")
    dims = [hi[i] - lo[i] for i in range(3)]
    tol = 0.02
    if size:
        for ax, want, got in zip("whd", size, dims):
            if abs(want - got) > tol:
                errs.append(f"size {ax} {got:.3f} != {want}")
    # origin rules, game axes: x right, y up, z toward camera (Blender -Y)
    if origin == "corner":   # x in [0, W], y in [0, H], z in [-D, 0]
        if abs(lo[0]) > tol or abs(lo[1]) > tol or abs(hi[2]) > tol:
            errs.append(f"origin not at front-bottom-left (min x {lo[0]:.3f}, min y {lo[1]:.3f}, max z {hi[2]:.3f})")
    elif origin == "inside4":
        if lo[0] < -tol or hi[0] > 4 + tol or lo[1] < -tol or hi[2] > tol or lo[2] < -8 - tol:
            errs.append("not inside the 4 x 8 shaft footprint")
    elif origin == "cabin":
        if abs(lo[1]) > tol or abs(hi[2]) > tol or abs(lo[0] + hi[0]) > tol:
            errs.append("cabin origin not at bottom-centre of the front edge")
    elif origin in ("bottom", "feet"):
        if abs(lo[1]) > tol or abs(lo[0] + hi[0]) / 2 > max(tol, 0.03 * dims[0]):
            errs.append("origin not bottom-centre")
        if origin == "bottom" and abs(lo[2] + hi[2]) / 2 > max(tol, 0.03 * dims[2]):
            errs.append("origin not centred in depth")
    # materials
    for m in mats:
        nm = m["name"]
        pbr = m.get("pbrMetallicRoughness", {})
        base = pbr.get("baseColorFactor", [1, 1, 1, 1])
        if nm.startswith("EMIT_"):
            ef = m.get("emissiveFactor", [0, 0, 0])
            st = m.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1)
            if max(ef) <= 0 or not (2 <= st <= 5):
                errs.append(f"{nm}: emission {ef} x {st} outside spec")
        elif m.get("emissiveFactor") and max(m["emissiveFactor"]) > 0:
            errs.append(f"{nm}: emissive but not EMIT_")
        if nm.startswith("GLASS_"):
            if m.get("alphaMode") != "BLEND" or not (0.25 <= base[3] <= 0.4 + 1e-6):
                errs.append(f"{nm}: alphaMode {m.get('alphaMode')} alpha {base[3]:.2f}")
        elif m.get("alphaMode") == "BLEND":
            errs.append(f"{nm}: transparent but not GLASS_")
        if nm.startswith("TINT_") and min(base[:3]) < srgb_to_lin(0.5):
            errs.append(f"{nm}: TINT_ base colour too dark for tinting")
    # tiling
    if name in TILE_X:
        x0, x1 = lo[0], hi[0]
        for m, pts in pts_by_mat.items():
            a, b = boundary_set(pts, 0, x0), boundary_set(pts, 0, x1)
            if a != b:
                errs.append(f"{m}: x={x0:.2f} and x={x1:.2f} boundaries differ ({len(a ^ b)} pts)")
    if name in TILE_Y:
        for m, pts in pts_by_mat.items():
            a, b = boundary_set(pts, 1, lo[1]), boundary_set(pts, 1, hi[1])
            if a != b:
                errs.append(f"{m}: bottom and top boundaries differ ({len(a ^ b)} pts)")
    # person sway contract
    if name == "person":
        if set(part_attr) != set(used):
            errs.append("person: _PART attribute missing on some meshes")
        for m, parts in part_attr.items():
            for p, v in zip(parts, pts_by_mat[m]):
                leg = int(round(p)) in (1, 2)
                if leg and v[1] > 0.9 + 1e-4:
                    errs.append(f"person: leg vertex above 0.9 in {m}")
                    break
                if not leg and v[1] < 0.9 - 1e-4:
                    errs.append(f"person: non-leg vertex below 0.9 in {m}")
                    break
    return errs, warns, tris, dims, sorted(set(used))


def _tri_box(v0, v1, v2, h):
    """Triangle vs axis-aligned box centred at the origin (half sizes h): SAT."""
    for i in range(3):
        if min(v0[i], v1[i], v2[i]) > h[i] or max(v0[i], v1[i], v2[i]) < -h[i]:
            return False
    e = [(v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]),
         (v2[0] - v1[0], v2[1] - v1[1], v2[2] - v1[2]),
         (v0[0] - v2[0], v0[1] - v2[1], v0[2] - v2[2])]
    for ex, ey, ez in e:
        for ax in ((0.0, -ez, ey), (ez, 0.0, -ex), (-ey, ex, 0.0)):
            p0 = ax[0] * v0[0] + ax[1] * v0[1] + ax[2] * v0[2]
            p1 = ax[0] * v1[0] + ax[1] * v1[1] + ax[2] * v1[2]
            p2 = ax[0] * v2[0] + ax[1] * v2[1] + ax[2] * v2[2]
            r = h[0] * abs(ax[0]) + h[1] * abs(ax[1]) + h[2] * abs(ax[2])
            if min(p0, p1, p2) > r or max(p0, p1, p2) < -r:
                return False
    n = (e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2],
         e[0][0] * e[1][1] - e[0][1] * e[1][0])
    d = n[0] * v0[0] + n[1] * v0[1] + n[2] * v0[2]
    return abs(d) <= h[0] * abs(n[0]) + h[1] * abs(n[1]) + h[2] * abs(n[2])


def _ray_tri(o, d, v0, v1, v2):
    """Moller-Trumbore; distance along d or None."""
    e1 = (v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2])
    e2 = (v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2])
    p = (d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0])
    det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2]
    if abs(det) < 1e-12:
        return None
    inv = 1.0 / det
    t0 = (o[0] - v0[0], o[1] - v0[1], o[2] - v0[2])
    u = (t0[0] * p[0] + t0[1] * p[1] + t0[2] * p[2]) * inv
    if u < 0 or u > 1:
        return None
    q = (t0[1] * e1[2] - t0[2] * e1[1], t0[2] * e1[0] - t0[0] * e1[2], t0[0] * e1[1] - t0[1] * e1[0])
    v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv
    if v < 0 or u + v > 1:
        return None
    t = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv
    return t if t > 1e-6 else None


def room_triangles(js, binc):
    """[(material, v0, v1, v2, (xmin, xmax, ymin, ymax, zmin, zmax))] in game axes."""
    mats = js.get("materials", [])
    tris = []
    for n in js["nodes"]:
        if "mesh" not in n:
            continue
        for p in js["meshes"][n["mesh"]]["primitives"]:
            m = mats[p["material"]]["name"]
            pos = accessor(js, binc, p["attributes"]["POSITION"])
            idx = [i[0] for i in accessor(js, binc, p["indices"])] if "indices" in p else range(len(pos))
            for k in range(0, len(idx) - 2, 3):
                v0, v1, v2 = pos[idx[k]], pos[idx[k + 1]], pos[idx[k + 2]]
                bb = (min(v0[0], v1[0], v2[0]), max(v0[0], v1[0], v2[0]),
                      min(v0[1], v1[1], v2[1]), max(v0[1], v1[1], v2[1]),
                      min(v0[2], v1[2], v2[2]), max(v0[2], v1[2], v2[2]))
                tris.append((m, v0, v1, v2, bb))
    return tris


def _near(tris, x0, x1, y0, y1, z0, z1):
    return [t for t in tris if t[4][0] <= x1 and t[4][1] >= x0 and t[4][2] <= y1
            and t[4][3] >= y0 and t[4][4] <= z1 and t[4][5] >= z0]


def _surface_below(tris, x, z, y_from):
    """Highest surface under (x, z) at or below y_from (vertical ray)."""
    best = None
    for (m, v0, v1, v2, bb) in tris:
        if bb[0] > x or bb[1] < x or bb[4] > z or bb[5] < z or bb[2] > y_from:
            continue
        t = _ray_tri((x, y_from, z), (0.0, -1.0, 0.0), v0, v1, v2)
        if t is not None and (best is None or y_from - t > best[0]):
            best = (y_from - t, m)
    if best is None:   # ray starting exactly on a surface
        for (m, v0, v1, v2, bb) in tris:
            if bb[0] <= x <= bb[1] and bb[4] <= z <= bb[5] and abs(bb[3] - y_from) < 1e-4 \
                    and abs(bb[2] - y_from) < 1e-4:
                return (y_from, m)
    return best


def _first_hit(tris, o, d, max_t):
    best = None
    for (m, v0, v1, v2, bb) in tris:
        t = _ray_tri(o, d, v0, v1, v2)
        if t is not None and t <= max_t and (best is None or t < best[0]):
            best = (t, m)
    return best


def _rects_overlap(ra, rb):
    """2D separating-axis test for two convex quads given as corner lists."""
    for poly in (ra, rb):
        for i in range(4):
            x0, z0 = poly[i]
            x1, z1 = poly[(i + 1) % 4]
            ax = (z0 - z1, x1 - x0)
            pa = [ax[0] * p[0] + ax[1] * p[1] for p in ra]
            pb = [ax[0] * p[0] + ax[1] * p[1] for p in rb]
            if max(pa) <= min(pb) or max(pb) <= min(pa):
                return False
    return True


def _box_corners(a, box):
    (n, s0, s1, f0, f1, y0, y1) = box
    f, s = anchor_frame(a)
    pts = []
    for (ss, ff) in ((s0, f0), (s1, f0), (s1, f1), (s0, f1)):
        pts.append((a["x"] + s[0] * ss + f[0] * ff, a["z"] + s[1] * ss + f[1] * ff))
    return pts


def check_anchors(name, entry, js, binc):
    """Room anchors: counts, bounds, spacing, support, facing, and no overlap of
    the person's body boxes (SEATED / STANDING) with the room's triangles or
    with each other. Furniture is tested as real geometry, not bounding boxes:
    a seat at a table has its thighs under the table top, which a table's
    bounding box would (wrongly) call an overlap."""
    errs, notes = [], []
    anchors = entry.get("anchors") or []
    want = ROOM_ANCHORS[name]
    W = entry["size"][0]
    tris = room_triangles(js, binc)
    counts = {k: 0 for k in ANCHOR_TYPES}
    counts["table"] = 0
    tagged = {}
    facing_back = 0
    for i, a in enumerate(anchors):
        label = f"#{i} {a.get('type')} {a.get('tag', '')}".rstrip()
        if a.get("type") not in ANCHOR_TYPES:
            errs.append(f"{label}: unknown type")
            continue
        if not all(isinstance(a.get(k), (int, float)) for k in ("x", "y", "z", "yaw")):
            errs.append(f"{label}: x/y/z/yaw missing")
            continue
        if a.get("tag") != "KID":
            counts[a["type"]] += 1
        if a.get("tag"):
            key = f"{a['type']}:{a['tag']}"
            tagged[key] = tagged.get(key, 0) + 1
        if not (-180 < a["yaw"] <= 180):
            errs.append(f"{label}: yaw {a['yaw']} outside (-180, 180]")
        if abs(abs(a["yaw"]) - 180) < 30:
            facing_back += 1
        if not (EDGE_X - 1e-6 <= a["x"] <= W - EDGE_X + 1e-6 and BACK_Z - 1e-6 <= a["z"] <= FRONT_Z + 1e-6):
            errs.append(f"{label}: outside the room area (x {a['x']}, z {a['z']})")
        f, s = anchor_frame(a)
        R = 0.75
        near = _near(tris, a["x"] - R, a["x"] + R, a["y"] - 0.6, a["y"] + 1.8, a["z"] - R, a["z"] + R)
        # support: the seat surface / the floor right under the anchor
        sup = _surface_below(near, a["x"], a["z"], a["y"] + 0.05)
        if sup is None or abs(sup[0] - a["y"]) > 0.02:
            errs.append(f"{label}: " + ("nothing underneath" if sup is None else
                        f"surface underneath at {sup[0]:.3f} ({sup[1]}), anchor y {a['y']:.3f}"))
        # body vs geometry
        for box in body_boxes(a):
            (bn, s0, s1, f0, f1, y0, y1) = box
            cs, cf, cy = (s0 + s1) / 2, (f0 + f1) / 2, (y0 + y1) / 2
            h = ((s1 - s0) / 2 - SHRINK, (y1 - y0) / 2 - SHRINK, (f1 - f0) / 2 - SHRINK)
            cx = a["x"] + s[0] * cs + f[0] * cf
            cz = a["z"] + s[1] * cs + f[1] * cf
            hit = None
            for (m, v0, v1, v2, bb) in near:
                if bb[2] > y1 or bb[3] < y0:
                    continue
                loc = []
                for v in (v0, v1, v2):
                    dx, dz = v[0] - cx, v[2] - cz
                    loc.append((dx * s[0] + dz * s[1], v[1] - cy, dx * f[0] + dz * f[1]))
                if _tri_box(loc[0], loc[1], loc[2], h):
                    hit = m
                    break
            if hit:
                errs.append(f"{label}: {bn} intersects {hit}")
        # a table or desk in front of a seat (surface above the thighs, below the chest)
        if a["type"] == "seat":
            for d in (0.3, 0.45, 0.6, 0.75):
                px, pz = a["x"] + f[0] * d, a["z"] + f[1] * d
                hit = _surface_below(near, px, pz, a["y"] + 0.5)
                if hit and a["y"] + 0.15 <= hit[0] <= a["y"] + 0.5:
                    counts["table"] += 1
                    break
        # browse: something to look at within reach (shelf, rack or display)
        if a["type"] == "browse":
            seen = None
            for deg in (0, 20, 40, 55):
                r = math.radians(deg)
                d = (f[0] * math.cos(r), -math.sin(r), f[1] * math.cos(r))
                seen = _first_hit(near, (a["x"], a["y"] + 1.5, a["z"]), d, 1.2)
                if seen:
                    break
            if not seen:
                errs.append(f"{label}: faces nothing within 1.2 m")
        if a["type"] == "staff" and abs(a["yaw"]) > 90:
            errs.append(f"{label}: staff should face the camera or the customers (yaw {a['yaw']})")
    # spacing and body-to-body overlap
    for i in range(len(anchors)):
        for j in range(i + 1, len(anchors)):
            a, b = anchors[i], anchors[j]
            dist = math.hypot(a["x"] - b["x"], a["z"] - b["z"])
            if dist < MIN_SPACING - 1e-6:
                errs.append(f"#{i} and #{j} only {dist:.2f} m apart")
            if dist > 2.0:
                continue
            for ba in body_boxes(a):
                for bb_ in body_boxes(b):
                    if ba[6] <= bb_[5] or bb_[6] <= ba[5]:
                        continue
                    if _rects_overlap(_box_corners(a, ba), _box_corners(b, bb_)):
                        errs.append(f"#{i} {ba[0]} and #{j} {bb_[0]} overlap")
                        break
                else:
                    continue
                break
    for k, n in want.items():
        got = tagged.get(k, 0) if ":" in k else counts[k]
        if got < n:
            errs.append(f"{got} {k} anchors < {n}")
    summary = ", ".join(f"{counts[k]} {k}" for k in ANCHOR_TYPES if counts[k]) + \
        f"; {counts['table']} seats at a table; {facing_back} facing the back wall" + \
        ("; tags " + " ".join(f"{k}={v}" for k, v in sorted(tagged.items())) if tagged else "")
    return errs, summary


def main():
    with open(os.path.join(OUT, "manifest.json")) as f:
        manifest = json.load(f)
    names = [a for a in sys.argv[1:] if not a.startswith("-")]
    unknown = [n for n in names if n not in SPEC]
    if unknown:
        sys.exit(f"unknown assets: {unknown}")
    names = names or list(SPEC)
    bad = 0
    for name in names:
        path = os.path.join(OUT, "models", f"{name}.glb")
        if not os.path.exists(path):
            print(f"FAIL {name:24s} missing {path}")
            bad += 1
            continue
        js, binc = read_glb(path)
        errs, warns, tris, dims, mats = check(name, js, binc)
        entry = manifest["assets"].get(name)
        if not entry:
            errs.append("not in manifest")
        else:
            if entry["tris"] != tris:
                errs.append(f"manifest tris {entry['tris']} != {tris}")
            if any(abs(a - b) > 0.005 for a, b in zip(entry["size"], dims)):
                errs.append(f"manifest size {entry['size']} != {[round(d, 3) for d in dims]}")
            if sorted(entry["materials"]) != mats:
                errs.append("manifest materials differ")
        if name in THUMBS and not os.path.exists(os.path.join(OUT, "thumbs", f"{name}.png")):
            errs.append("thumbnail missing")
        anchor_line = None
        if name in ROOM_ANCHORS and entry:
            aerrs, anchor_line = check_anchors(name, entry, js, binc)
            errs += [f"anchor {e}" for e in aerrs]
        status = "ok  " if not errs else "FAIL"
        bad += bool(errs)
        print(f"{status} {name:24s} {tris:6d} tris  {dims[0]:7.2f} x {dims[1]:7.2f} x {dims[2]:6.2f}  "
              f"{len(mats):2d} mats" + ("  " + "; ".join(errs) if errs else ""))
        if anchor_line:
            print(f"     {'':24s} anchors: {anchor_line}")
    print(f"\n{len(names) - bad}/{len(names)} assets pass")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
