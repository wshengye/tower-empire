"""256x256 build-menu thumbnails: Cycles on CPU, transparent film, soft area
lights, three-quarter front camera auto-framed on the asset's vertices."""

import math
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

SENSOR = 36.0


def _points(objs):
    pts = []
    for ob in objs:
        me = ob.data
        co = np.empty(len(me.vertices) * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        mw = np.array(ob.matrix_world)
        co = co @ mw[:3, :3].T + mw[:3, 3]
        pts.append(co)
    return np.concatenate(pts, axis=0)


def _look_rot(direction):
    """Rotation whose -Z looks along `direction`, +Y up."""
    return Vector(direction).to_track_quat("-Z", "Y").to_euler()


def _setup_render(scene, samples, size=256):
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "CPU"
    cy.samples = samples
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    try:
        cy.use_denoising = True
        cy.denoiser = "OPENIMAGEDENOISE"
    except Exception:
        pass
    cy.max_bounces = 6
    cy.transparent_max_bounces = 8
    cy.caustics_reflective = False
    cy.caustics_refractive = False
    cy.sample_clamp_indirect = 4.0
    r = scene.render
    r.resolution_x = size
    r.resolution_y = size
    r.resolution_percentage = 100
    r.film_transparent = True
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.image_settings.color_depth = "8"
    r.image_settings.compression = 90
    vs = scene.view_settings
    try:
        vs.view_transform = "AgX"
        vs.look = "AgX - Medium High Contrast"
    except Exception:
        pass
    vs.exposure = 0.0


def _world(scene, strength):
    w = scene.world or bpy.data.worlds.new("thumb_world")
    scene.world = w
    nt = w.node_tree
    bg = next((n for n in nt.nodes if n.bl_idname == "ShaderNodeBackground"), None)
    if bg is None:
        bg = nt.nodes.new("ShaderNodeBackground")
        out = next((n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputWorld"), None) \
            or nt.nodes.new("ShaderNodeOutputWorld")
        nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    bg.inputs["Color"].default_value = (0.62, 0.67, 0.74, 1.0)
    bg.inputs["Strength"].default_value = strength


def _area(scene, name, loc, target, size, power, color=(1, 1, 1)):
    L = bpy.data.lights.new(name, "AREA")
    L.shape = "DISK"
    L.size = size
    L.energy = power
    L.color = color
    ob = bpy.data.objects.new(name, L)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = _look_rot(Vector(target) - Vector(loc))
    return ob


def frame_camera(pts, az_deg, el_deg, lens, margin, target=None):
    lo, hi = pts.min(axis=0), pts.max(axis=0)
    center = (lo + hi) / 2 if target is None else np.array(target)
    az, el = math.radians(az_deg), math.radians(el_deg)
    d = np.array([math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el)])
    fwd = -d
    right = np.cross(fwd, [0, 0, 1.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, fwd)
    rel = pts - center
    a, b, c = rel @ right, rel @ up, rel @ fwd
    tan_half = (SENSOR / 2) / lens
    k = 2 * tan_half * (1 - margin)
    near = float(-c.min()) + 0.3

    def extent(dist):
        depth = c + dist
        u, v = a / depth, b / depth
        return u, v, max(u.max() - u.min(), v.max() - v.min())

    lo_d, hi_d = near, near + 10.0
    while extent(hi_d)[2] > k:
        hi_d *= 2
    for _ in range(40):
        mid = (lo_d + hi_d) / 2
        if extent(mid)[2] > k:
            lo_d = mid
        else:
            hi_d = mid
    dist = hi_d
    u, v, _ = extent(dist)
    shift_x = (u.max() + u.min()) / 2 / (2 * tan_half)
    shift_y = (v.max() + v.min()) / 2 / (2 * tan_half)
    loc = center + d * dist
    return Vector(loc), Vector(fwd), shift_x, shift_y, dist, center


def render_thumb(objs, path, az=32, el=16, lens=50, margin=0.06, samples=64,
                 world_strength=0.55, light_scale=1.0, target=None, size=256,
                 tile_x=1, tile_dx=2.0, tile_z=1, tile_dz=4.0, extras=(), extra_lights=()):
    """tile_x/tile_z > 1 renders extra linked copies side by side (or stacked)
    to show how a tileable segment repeats; the copies are removed again.
    extra_lights: optional ((x, y, z), (tx, ty, tz), size, watts) disk lights in the
    asset's own frame, e.g. to light a painted view that the room's ceiling shades
    from the studio lights (the game lights rooms without shadows)."""
    scene = bpy.context.scene
    _setup_render(scene, samples, int(size))
    _world(scene, world_strength)
    copies = []
    for i in range(int(tile_x)):
        for j in range(int(tile_z)):
            if i == 0 and j == 0:
                continue
            for ob in objs:
                c = bpy.data.objects.new(ob.name + "_tile", ob.data)
                c.location = (ob.location.x + i * tile_dx,
                              ob.location.y, ob.location.z + j * tile_dz)
                scene.collection.objects.link(c)
                copies.append(c)
    bpy.context.view_layer.update()
    objs = list(objs) + copies + list(extras)
    pts = _points(objs)
    loc, fwd, sx, sy, dist, center = frame_camera(pts, az, el, lens, margin, target)

    cam = bpy.data.cameras.new("thumb_cam")
    cam.lens = lens
    cam.sensor_width = SENSOR
    cam.sensor_fit = "AUTO"
    cam.shift_x = sx
    cam.shift_y = sy
    cam.clip_start = max(0.01, dist * 0.01)
    cam.clip_end = dist * 10 + 100
    cam_ob = bpy.data.objects.new("thumb_cam", cam)
    scene.collection.objects.link(cam_ob)
    cam_ob.location = loc
    cam_ob.rotation_euler = _look_rot(fwd)
    scene.camera = cam_ob

    lo, hi = pts.min(axis=0), pts.max(axis=0)
    R = float(np.linalg.norm(hi - lo)) / 2
    c = Vector(center)
    P = 40.0 * R * R * light_scale
    # key: front-left, high; fill: front-right, low; rim: behind, high
    _area(scene, "key", c + Vector((-1.2 * R, -2.0 * R, 1.6 * R)), c, R * 1.6, P * 2.2)
    _area(scene, "fill", c + Vector((2.0 * R, -1.6 * R, 0.5 * R)), c, R * 2.0, P * 0.9,
          (0.92, 0.96, 1.0))
    _area(scene, "rim", c + Vector((0.6 * R, 2.2 * R, 2.0 * R)), c, R * 1.5, P * 1.0,
          (1.0, 0.96, 0.9))
    for i, (loc, tgt, lsize, watts) in enumerate(extra_lights):
        _area(scene, f"extra{i}", Vector(loc), Vector(tgt), lsize, watts)

    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

    for c in copies:
        bpy.data.objects.remove(c, do_unlink=True)
    for ob in list(scene.objects):
        if ob.type in {"CAMERA", "LIGHT"}:
            data = ob.data
            bpy.data.objects.remove(ob, do_unlink=True)
            if isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)
            else:
                bpy.data.lights.remove(data)
