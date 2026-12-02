"""Turn a Builder into mesh objects, fix normals, export GLB and gather stats."""

import math
import os

import bpy
import numpy as np

from . import materials

SHARP_ANGLE = math.radians(50)


def clear_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.curves, bpy.data.cameras, bpy.data.lights):
        for item in list(coll):
            coll.remove(item)
    materials.reset()


def _mark_sharp(bm):
    for e in bm.edges:
        if e.smooth and len(e.link_faces) == 2 and e.calc_face_angle(0.0) > SHARP_ANGLE:
            e.smooth = False


def realize(builder):
    """Create one object per material; returns the objects."""
    scene = bpy.context.scene
    objs = []
    for mat_name in sorted(builder.bms):
        bm = builder.bms[mat_name]
        if len(bm.faces) == 0:
            bm.free()
            continue
        if builder.clamp_floor:
            for v in bm.verts:
                if v.co.z < 0.0:
                    v.co.z = 0.0
        _mark_sharp(bm)
        me = bpy.data.meshes.new(mat_name)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(materials.get(mat_name))
        ob = bpy.data.objects.new(mat_name, me)
        scene.collection.objects.link(ob)
        objs.append(ob)
        if mat_name not in builder.smooth_mats:
            # Weighted normals: big faces stay flat, bevels get soft highlights.
            mod = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
            mod.mode = "FACE_AREA"
            mod.weight = 50
            mod.keep_sharp = True
            with bpy.context.temp_override(object=ob, active_object=ob,
                                           selected_objects=[ob], selected_editable_objects=[ob]):
                bpy.ops.object.modifier_apply(modifier=mod.name)
    builder.bms = {}
    return objs


def stats(objs):
    tris = 0
    lo = np.array([np.inf] * 3)
    hi = np.array([-np.inf] * 3)
    for ob in objs:
        me = ob.data
        n = len(me.vertices)
        co = np.empty(n * 3, dtype=np.float64)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        lo = np.minimum(lo, co.min(axis=0))
        hi = np.maximum(hi, co.max(axis=0))
        loop_totals = np.empty(len(me.polygons), dtype=np.int32)
        me.polygons.foreach_get("loop_total", loop_totals)
        tris += int((loop_totals - 2).sum())
    return dict(tris=tris, min=lo.tolist(), max=hi.tolist(),
                materials=sorted(ob.data.materials[0].name for ob in objs))


def export_glb(objs, path, attributes=False):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for ob in bpy.context.scene.objects:
        ob.select_set(False)
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=True,
        export_tangents=False,
        export_attributes=attributes,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
    )
