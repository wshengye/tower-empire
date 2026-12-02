"""Debug renders of the rooms' people anchors.

    "/Applications/Blender.app/Contents/MacOS/Blender" -b --factory-startup \
        -P blender/debug_anchors.py -- [rooms...] --out=DIR [--samples=24]

For each room it imports the exported GLB (exactly what the game loads), reads
the room's anchors from public/assets/manifest.json and draws markers:

    seat   blue stick figure: hips, thigh along the yaw, shin, torso, head
    stand  green  \
    browse yellow  > pole, head and a nose arrow pointing along the yaw
    staff  red    /

<room>.png is the game's front camera (straight on, 30 deg vertical FOV, tilted
down by atan(0.07) as in src/render/renderer.ts). <room>_plan.png is a top view
cut at 2.15 m with the body boxes verify_assets.py tests drawn translucent.
Numbers match the anchor index in the manifest (and verify's messages).
"""

import json
import math
import os
import sys
import tempfile

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify_assets as va  # noqa: E402  (pure python: body boxes, paths)
from tower_assets import thumbs  # noqa: E402

ROOMS = list(va.ROOM_ANCHORS)
COLOURS = {"seat": (0.05, 0.3, 1.0), "stand": (0.1, 0.85, 0.15),
           "browse": (1.0, 0.8, 0.0), "staff": (1.0, 0.07, 0.05)}
PLAN_CUT = 2.15


def G2B(x, y, z):
    """Game axes (y up, z toward camera) -> Blender (z up, -y toward camera)."""
    return Vector((x, -z, y))


def fwd(yaw):
    t = math.radians(yaw)
    return Vector((math.sin(t), -math.cos(t), 0.0))


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights,
                 bpy.data.curves, bpy.data.images):
        for item in list(coll):
            coll.remove(item)


def mat(name, rgb, alpha=1.0, emit=1.5):
    m = bpy.data.materials.new(name)
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = 0.5
    bsdf.inputs["Emission Color"].default_value = (*rgb, 1)
    bsdf.inputs["Emission Strength"].default_value = emit
    bsdf.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    return m


def rod(bm, p0, p1, r, segs=10):
    d = p1 - p0
    if d.length < 1e-6:
        return
    m = Matrix.Translation((p0 + p1) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=r,
                          depth=d.length, matrix=m)


def cone(bm, base, tip, r, segs=12):
    d = tip - base
    m = Matrix.Translation((base + tip) / 2) @ d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=segs, radius1=r, radius2=0.0,
                          depth=d.length, matrix=m)


def ball(bm, c, r):
    bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=9, radius=r, matrix=Matrix.Translation(c))


def box(bm, a, b_):
    (n, s0, s1, f0, f1, y0, y1) = b_
    f = fwd(a["yaw"])
    s = Vector((f.y, -f.x, 0.0)) * -1   # across the body
    o = G2B(a["x"], 0, a["z"])
    corners = []
    for z in (y0, y1):
        for (ss, ff) in ((s0, f0), (s1, f0), (s1, f1), (s0, f1)):
            p = o + s * ss + f * ff
            corners.append(bm.verts.new((p.x, p.y, z)))
    for idx in ((0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
        bm.faces.new([corners[i] for i in idx])


def obj(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def label(text, loc, size, rot, material):
    cu = bpy.data.curves.new(f"lbl{text}", "FONT")
    cu.body = text
    cu.size = size
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    ob = bpy.data.objects.new(f"lbl{text}", cu)
    ob.location = loc
    ob.rotation_euler = rot
    cu.materials.append(material)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def markers(anchors):
    """Stick figures for the front view, footprints for the plan view."""
    figs = {k: bmesh.new() for k in COLOURS}
    for a in anchors:
        bm = figs[a["type"]]
        k = va.KID_SCALE if a.get("tag") == "KID" else 1.0   # kids: scaled-down figure
        F = fwd(a["yaw"]) * k
        up = Vector((0, 0, k))
        if a["type"] == "seat":
            H = G2B(a["x"], a["y"], a["z"])
            K = H + F * 0.43
            foot = K - up * 0.47
            side = fwd(a["yaw"]).cross(Vector((0, 0, 1))) * k
            ball(bm, H, 0.065 * k)
            rod(bm, H, K, 0.032 * k)
            rod(bm, K, foot, 0.026 * k)
            rod(bm, foot, foot + F * 0.14, 0.022 * k)
            rod(bm, H, H + up * 0.56, 0.032 * k)
            rod(bm, H + up * 0.5 - side * 0.19, H + up * 0.5 + side * 0.19, 0.022 * k)
            ball(bm, H + up * 0.72, 0.09 * k)
            cone(bm, H + up * 0.72 + F * 0.07, H + up * 0.72 + F * 0.2, 0.035 * k)
        else:
            B = G2B(a["x"], a["y"], a["z"])
            side = fwd(a["yaw"]).cross(Vector((0, 0, 1))) * k
            bmesh.ops.create_cone(bm, cap_ends=True, segments=20, radius1=0.17 * k, radius2=0.17 * k,
                                  depth=0.01, matrix=Matrix.Translation(B + Vector((0, 0, 0.006))))
            rod(bm, B + Vector((0, 0, 0.012)), B + Vector((0, 0, 0.012)) + F * 0.32, 0.02)
            rod(bm, B, B + up * 1.45, 0.035 * k)
            rod(bm, B + up * 1.35 - side * 0.22, B + up * 1.35 + side * 0.22, 0.025 * k)
            ball(bm, B + up * 1.6, 0.1 * k)
            rod(bm, B + up * 1.3, B + up * 1.3 + F * 0.28, 0.022 * k)
            cone(bm, B + up * 1.3 + F * 0.28, B + up * 1.3 + F * 0.42, 0.055 * k)
    out = []
    for k, bm in figs.items():
        if len(bm.verts):
            out.append(obj(f"marker_{k}", bm, mat(f"marker_{k}", COLOURS[k])))
        else:
            bm.free()
    return out


def footprints(anchors):
    bms = {k: bmesh.new() for k in COLOURS}
    for a in anchors:
        for b_ in va.body_boxes(a):
            box(bms[a["type"]], a, b_)
    out = []
    for k, bm in bms.items():
        if len(bm.verts):
            out.append(obj(f"body_{k}", bm, mat(f"body_{k}", COLOURS[k], alpha=0.35, emit=0.6)))
        else:
            bm.free()
    return out


def render(path, res_x, res_y, samples):
    scene = bpy.context.scene
    thumbs._setup_render(scene, samples, 64)
    scene.render.resolution_x = res_x
    scene.render.resolution_y = res_y
    scene.render.film_transparent = False
    scene.render.image_settings.color_mode = "RGB"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def front_view(W, out, samples):
    scene = bpy.context.scene
    halfW = W / 2 + 0.5
    aspect = min(3.2, max(1.6, halfW / 2.3))
    tan_h = math.tan(math.radians(15))
    dist = max(halfW / (tan_h * aspect), 2.3 / tan_h)
    target = Vector((W / 2, 0.0, 1.85))
    cam = bpy.data.cameras.new("front")
    cam.sensor_fit = "VERTICAL"
    cam.angle_y = math.radians(30)
    cam.clip_start = 0.1
    cam_ob = bpy.data.objects.new("front", cam)
    scene.collection.objects.link(cam_ob)
    cam_ob.location = target + Vector((0, -dist, dist * 0.07))
    cam_ob.rotation_euler = (target - cam_ob.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_ob
    res_x = int(min(2600, max(1400, 110 * (W + 1))))
    res_y = int(res_x / aspect)
    scene.render.resolution_x, scene.render.resolution_y = res_x, res_y
    bpy.context.view_layer.update()
    # crop to the room (+ margin) so wide rooms don't waste pixels
    pts = [world_to_camera_view(scene, cam_ob, Vector((x, y, z)))
           for x in (0, W) for y in (0, 8) for z in (0, 3.7)]
    r = scene.render
    r.use_border = True
    r.use_crop_to_border = True
    r.border_min_x = max(0.0, min(p.x for p in pts) - 0.01)
    r.border_max_x = min(1.0, max(p.x for p in pts) + 0.01)
    r.border_min_y = max(0.0, min(p.y for p in pts) - 0.03)
    r.border_max_y = min(1.0, max(p.y for p in pts) + 0.03)
    key = thumbs._area(scene, "key", target + Vector((-W * 0.2, -dist * 0.8, 3.0)), target, W * 0.6, 60.0 * W)
    render(out, res_x, res_y, samples)
    r.use_border = False
    for ob in (cam_ob, key):
        bpy.data.objects.remove(ob, do_unlink=True)


def plan_view(W, out, samples):
    scene = bpy.context.scene
    cam = bpy.data.cameras.new("plan")
    cam.type = "ORTHO"
    cam.ortho_scale = max(W, 8.0) + 0.4
    cam.clip_start = 0.01
    cam.clip_end = 10
    cam_ob = bpy.data.objects.new("plan", cam)
    scene.collection.objects.link(cam_ob)
    cam_ob.location = (W / 2, 4.0, PLAN_CUT)
    cam_ob.rotation_euler = (0, 0, 0)
    scene.camera = cam_ob
    L = bpy.data.lights.new("plan_light", "AREA")
    L.shape = "RECTANGLE"
    L.size, L.size_y = W, 8.0
    L.energy = 90.0 * W
    lo = bpy.data.objects.new("plan_light", L)
    scene.collection.objects.link(lo)
    lo.location = (W / 2, 4.0, PLAN_CUT - 0.05)
    px_m = min(90, 2400 / (W + 0.4))
    render(out, int((max(W, 8.0) + 0.4) * px_m), int(8.4 * px_m) if W >= 8 else int((8.4) * px_m), samples)
    for ob in (cam_ob, lo):
        bpy.data.objects.remove(ob, do_unlink=True)


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    kv = dict(a[2:].split("=", 1) for a in argv if a.startswith("--") and "=" in a)
    rooms = [a for a in argv if not a.startswith("--")] or ROOMS
    out_dir = kv.get("out", os.path.join(tempfile.gettempdir(), "tower_anchors"))
    samples = int(kv.get("samples", 24))
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(va.OUT, "manifest.json")) as f:
        manifest = json.load(f)
    for room in rooms:
        clear()
        entry = manifest["assets"][room]
        anchors = entry.get("anchors", [])
        W = entry["size"][0]
        bpy.ops.import_scene.gltf(filepath=os.path.join(va.OUT, entry["file"]))
        thumbs._world(bpy.context.scene, 0.5)
        figs = markers(anchors)
        white = mat("label", (1, 1, 1), emit=3.0)
        front_lbl = [label(str(i), G2B(a["x"], a["y"], a["z"]) +
                           Vector((0, 0, (1.05 if a["type"] == "seat" else 1.95) *
                                   (va.KID_SCALE if a.get("tag") == "KID" else 1.0))), 0.2,
                           (math.radians(90), 0, 0), white) for i, a in enumerate(anchors)]
        front_view(W, os.path.join(out_dir, f"{room}.png"), samples)
        for ob in front_lbl:
            bpy.data.objects.remove(ob, do_unlink=True)
        for ob in figs:
            ob.hide_render = True
        boxes = footprints(anchors)
        plan_lbl = [label(str(i), G2B(a["x"], 1.95, a["z"]), 0.22, (0, 0, 0), white)
                    for i, a in enumerate(anchors)]
        plan_view(W, os.path.join(out_dir, f"{room}_plan.png"), samples)
        for ob in boxes + plan_lbl:
            bpy.data.objects.remove(ob, do_unlink=True)
        print(f"{room}: {len(anchors)} anchors -> {out_dir}", flush=True)


if __name__ == "__main__":
    main()
