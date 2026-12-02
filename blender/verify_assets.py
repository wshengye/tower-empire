#!/usr/bin/env python3
"""Independent check of the exported GLBs against docs/ASSET_SPEC.md.

Reads public/assets/models/*.glb directly (no Blender needed):

    python3 blender/verify_assets.py

Checks: every spec asset exists and is in the manifest; one mesh node per
material (single primitive each); triangle budgets; sizes and origins in game
axes (x right, y up, z toward the camera); material prefixes (EMIT_ emissive,
GLASS_ blended alpha, TINT_ light base colour); no cameras, lights or
textures; seamless tiling of the tileable pieces; the person's leg/arm split.
Exit code 1 on any failure.
"""

import json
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
    "stairs": (4000, (4, 4, 8), "corner"), "escalator": (4000, (6, 4, 8), "corner"),
    "person": (900, None, "feet"), "car": (2500, None, "bottom"), "metro_train": (12000, None, "bottom"),
    "tree": (800, None, "bottom"), "street_lamp": (800, None, "bottom"), "bench": (800, None, "bottom"),
    "facade_panel": (800, (2, 4, 0.15), "corner"), "roof_crown": (800, None, "corner"),
}
for s in "abcdef":
    SPEC[f"skyline_{s}"] = (600, None, "bottom")
THUMBS = [n for n in SPEC if SPEC[n][2] in ("corner", "inside4", "cabin")
          and n not in ("facade_panel", "roof_crown")]
TILE_X = ("lobby_segment", "sky_lobby_segment", "lobby_entrance", "roof_crown", "facade_panel")
TILE_Y = ("elevator_shaft",)    # game Y = up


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


def main():
    with open(os.path.join(OUT, "manifest.json")) as f:
        manifest = json.load(f)
    bad = 0
    for name in SPEC:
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
        status = "ok  " if not errs else "FAIL"
        bad += bool(errs)
        print(f"{status} {name:24s} {tris:6d} tris  {dims[0]:7.2f} x {dims[1]:7.2f} x {dims[2]:6.2f}  "
              f"{len(mats):2d} mats" + ("  " + "; ".join(errs) if errs else ""))
    print(f"\n{len(SPEC) - bad}/{len(SPEC)} assets pass")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
