"""Mesh-building helpers.

A Builder accumulates geometry per material in BMesh objects, so an asset ends
up as exactly one mesh object per material ("join by material" is implicit).

Every primitive is built in its own temporary BMesh, optionally bevelled
there with bmesh.ops.bevel (the same code the Bevel modifier runs, so the
result is identical to an applied Bevel modifier), transformed by the current
transform stack and appended to the material's BMesh.

Coordinates are Blender's: X right, Y back (away from camera), Z up.
"""

import math
import random
import zlib
from contextlib import contextmanager

import bmesh
import bpy
from mathutils import Matrix, Vector

DEFAULT_BEVEL = 0.015
SMOOTH_MATS = {"plant", "plant_dark", "leaves", "leaves_dark", "food", "skin", "hair",
               "TINT_top", "TINT_bottom", "shoes", "TINT_paint", "bedding", "fabric_cream"}
_scratch_name = "__tower_scratch__"


def _scratch():
    me = bpy.data.meshes.get(_scratch_name)
    if me is None:
        me = bpy.data.meshes.new(_scratch_name)
    return me


def V(*a):
    if len(a) == 1:
        return Vector(a[0])
    return Vector(a)


def _bevel(bm, edges, width, seg):
    edges = [e for e in edges if e.is_valid]
    if width <= 1e-5 or not edges:
        return
    verts = list({v for e in edges for v in e.verts})
    bmesh.ops.bevel(bm, geom=verts + edges, offset=width, offset_type="OFFSET",
                    profile_type="SUPERELLIPSE", segments=seg, profile=0.5,
                    affect="EDGES", clamp_overlap=True, loop_slide=True)


def _sharp_edges(bm, min_angle=1.0):
    return [e for e in bm.edges if len(e.link_faces) == 2
            and e.calc_face_angle(0.0) > min_angle]


class Builder:
    """Accumulates geometry by material name."""

    def __init__(self, name):
        self.name = name
        self.bms = {}
        self.stack = [Matrix.Identity(4)]
        self.part = None          # float written to the '_part' attribute if set
        # materials shaded smooth-by-angle instead of weighted normals (organic shapes)
        self.smooth_mats = set(SMOOTH_MATS)
        self.clamp_floor = True   # flatten anything that pokes below z = 0
        self.alias = {}           # material substitutions (keeps material counts down)
        self.rng = random.Random(zlib.crc32(name.encode()))
        self.anchors = []         # spots where people sit/stand (see anchor())

    # ------------------------------------------------------------------ core
    @property
    def M(self):
        return self.stack[-1]

    @contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, rz=0.0, rx=0.0, ry=0.0, s=1.0):
        m = Matrix.Translation((x, y, z))
        if rz:
            m = m @ Matrix.Rotation(math.radians(rz), 4, "Z")
        if ry:
            m = m @ Matrix.Rotation(math.radians(ry), 4, "Y")
        if rx:
            m = m @ Matrix.Rotation(math.radians(rx), 4, "X")
        if isinstance(s, (tuple, list)):
            m = m @ Matrix.Diagonal((*s, 1.0))
        elif s != 1.0:
            m = m @ Matrix.Scale(s, 4)
        self.stack.append(self.M @ m)
        try:
            yield
        finally:
            self.stack.pop()

    @contextmanager
    def as_part(self, value):
        old = self.part
        self.part = float(value)
        try:
            yield
        finally:
            self.part = old

    def anchor(self, kind, x=0.0, y=0.0, z=0.0, facing=0.0, tag=""):
        """Record a spot where a person sits, stands, browses or works.

        kind: "seat" | "stand" | "browse" | "staff".
        (x, y, z) is in the current local frame (so it follows `with b.at(...)`
        like geometry does): for a seat the hip point on the seat surface, for
        the others the floor under the feet. build_assets snaps z to the
        surface actually under the point and writes it to the manifest.
        facing: degrees in the local frame, 0 = local -Y (the way props face),
        90 = local +X. tag: optional hint for the game ("desk", "queue", ...).
        """
        p = self.M @ Vector((x, y, z))
        a = math.radians(facing)
        d = self.M.to_3x3() @ Vector((math.sin(a), -math.cos(a), 0.0))
        yaw = math.degrees(math.atan2(d.x, -d.y))   # game yaw: 0 = toward camera, 90 = +X
        self.anchors.append(dict(type=kind, pos=(p.x, p.y, p.z), yaw=yaw, tag=tag))

    def _commit(self, mat, tmp, flat=False, local=None):
        """Transform tmp by the stack (and `local`) and append it to mat."""
        mat = self.alias.get(mat, mat)
        m = self.M if local is None else self.M @ local
        bmesh.ops.transform(tmp, matrix=m, verts=tmp.verts)
        if m.determinant() < 0:
            bmesh.ops.reverse_faces(tmp, faces=tmp.faces)
        for f in tmp.faces:
            f.smooth = True
        if flat:
            for e in tmp.edges:
                e.smooth = False
        if self.part is not None:
            lay = tmp.verts.layers.float.get("_part") or tmp.verts.layers.float.new("_part")
            for v in tmp.verts:
                v[lay] = self.part
        scratch = _scratch()
        tmp.to_mesh(scratch)
        tmp.free()
        dst = self.bms.get(mat)
        if dst is None:
            dst = self.bms[mat] = bmesh.new()
        dst.from_mesh(scratch)

    # ------------------------------------------------------------ primitives
    def box(self, mat, x0, y0, z0, x1, y1, z1, bevel=DEFAULT_BEVEL, seg=1,
            axes="xyz", flat=False):
        """Axis-aligned box between two corners (local to the stack).

        axes: which edge directions are bevelled ('x' = edges parallel to X).
        """
        x0, x1 = min(x0, x1), max(x0, x1)
        y0, y1 = min(y0, y1), max(y0, y1)
        z0, z1 = min(z0, z1), max(z0, z1)
        size = Vector((x1 - x0, y1 - y0, z1 - z0))
        if min(size) <= 0:
            return
        c = Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        tmp = bmesh.new()
        bmesh.ops.create_cube(tmp, size=1.0, matrix=Matrix.LocRotScale(c, None, size))
        if bevel and axes:
            idx = {"x": 0, "y": 1, "z": 2}
            want = {idx[a] for a in axes}
            edges = []
            dims = []
            for e in tmp.edges:
                d = e.verts[1].co - e.verts[0].co
                ax = max(range(3), key=lambda i: abs(d[i]))
                if ax in want:
                    edges.append(e)
            # bevel must not exceed the smaller of the two face sizes it touches
            for i in want:
                others = [size[j] for j in range(3) if j != i]
                dims.append(min(others))
            w = min(bevel, 0.45 * min(dims)) if dims else 0
            _bevel(tmp, edges, w, seg)
        self._commit(mat, tmp, flat=flat)

    def boxc(self, mat, cx, cy, cz, sx, sy, sz, **kw):
        self.box(mat, cx - sx / 2, cy - sy / 2, cz - sz / 2,
                 cx + sx / 2, cy + sy / 2, cz + sz / 2, **kw)

    def cyl(self, mat, x, y, z, r, h, n=16, r2=None, bevel=0.0, seg=1,
            axis="z", caps=True, flat=False):
        """Cylinder/cone. (x,y,z) is the centre of the start cap, extending +h
        along `axis`."""
        tmp = bmesh.new()
        r2 = r if r2 is None else r2
        bmesh.ops.create_cone(tmp, cap_ends=caps, cap_tris=False, segments=n,
                              radius1=r, radius2=r2, depth=h,
                              matrix=Matrix.Translation((0, 0, h / 2)))
        if bevel and caps:
            w = min(bevel, 0.45 * min(r, r2 if r2 > 0 else r, h))
            _bevel(tmp, _sharp_edges(tmp, 0.9), w, seg)
        rot = {"z": Matrix.Identity(4),
               "x": Matrix.Rotation(math.radians(90), 4, "Y"),
               "y": Matrix.Rotation(math.radians(-90), 4, "X")}[axis]
        self._commit(mat, tmp, flat=flat, local=Matrix.Translation((x, y, z)) @ rot)

    def rod(self, mat, p0, p1, r, n=8, r2=None, bevel=0.0, caps=True):
        """Cylinder between two points."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        L = d.length
        if L < 1e-6:
            return
        q = Vector((0, 0, 1)).rotation_difference(d.normalized())
        tmp = bmesh.new()
        r2 = r if r2 is None else r2
        bmesh.ops.create_cone(tmp, cap_ends=caps, cap_tris=False, segments=n,
                              radius1=r, radius2=r2, depth=L,
                              matrix=Matrix.Translation((0, 0, L / 2)))
        if bevel and caps:
            _bevel(tmp, _sharp_edges(tmp, 0.9), min(bevel, 0.45 * min(r, L)), 1)
        self._commit(mat, tmp, local=Matrix.Translation(p0) @ q.to_matrix().to_4x4())

    def sphere(self, mat, cx, cy, cz, r, u=12, v=8, scale=(1, 1, 1), flat=False):
        tmp = bmesh.new()
        bmesh.ops.create_uvsphere(tmp, u_segments=u, v_segments=v, radius=r)
        self._commit(mat, tmp, flat=flat,
                     local=Matrix.LocRotScale(Vector((cx, cy, cz)), None, Vector(scale)))

    def ico(self, mat, cx, cy, cz, r, subdiv=2, scale=(1, 1, 1), jitter=0.0, flat=False, rng=None):
        """Icosphere; subdiv=1 is the 20-face icosahedron, 2 has 80 faces."""
        tmp = bmesh.new()
        bmesh.ops.create_icosphere(tmp, subdivisions=subdiv, radius=r)
        if jitter:
            rng = rng or self.rng
            for vert in tmp.verts:
                k = 1.0 + rng.uniform(-jitter, jitter)
                vert.co *= k
        self._commit(mat, tmp, flat=flat,
                     local=Matrix.LocRotScale(Vector((cx, cy, cz)), None, Vector(scale)))

    def loft(self, mat, rings, cap0=True, cap1=True, closed=True, flat=False,
             bevel=0.0, recalc=True):
        """Skin a list of rings (each a list of points, same count).

        closed: rings are closed loops (tube) vs open polylines (ribbon)."""
        tmp = bmesh.new()
        vs = [[tmp.verts.new(Vector(p)) for p in ring] for ring in rings]
        n = len(rings[0])
        segs = n if closed else n - 1
        for i in range(len(vs) - 1):
            a, b = vs[i], vs[i + 1]
            for j in range(segs):
                k = (j + 1) % n
                quad = [a[j], a[k], b[k], b[j]]
                # collapse degenerate quads (shared points) into triangles
                uniq = []
                for qv in quad:
                    if all((qv.co - u.co).length > 1e-7 for u in uniq):
                        uniq.append(qv)
                if len(uniq) >= 3:
                    try:
                        tmp.faces.new(uniq)
                    except ValueError:
                        pass
        if closed and cap0:
            try:
                tmp.faces.new(list(reversed(vs[0])))
            except ValueError:
                pass
        if closed and cap1:
            try:
                tmp.faces.new(vs[-1])
            except ValueError:
                pass
        bmesh.ops.remove_doubles(tmp, verts=tmp.verts, dist=1e-6)
        if recalc:
            bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        if bevel:
            _bevel(tmp, _sharp_edges(tmp, 0.9), bevel, 1)
        self._commit(mat, tmp, flat=flat)

    def loft_multi(self, rings, face_mat, cap0=None, cap1=None):
        """Closed-ring loft whose faces get different materials.

        face_mat(i, j) -> material for the quad between ring i and i+1,
        ring points j and j+1. cap0/cap1: material for the end caps (or None).
        """
        tmp = bmesh.new()
        vs = [[tmp.verts.new(Vector(p)) for p in ring] for ring in rings]
        n = len(rings[0])
        groups = {}
        for i in range(len(vs) - 1):
            a, b2 = vs[i], vs[i + 1]
            for j in range(n):
                k = (j + 1) % n
                quad = [a[j], a[k], b2[k], b2[j]]
                uniq = []
                for qv in quad:
                    if all((qv.co - u.co).length > 1e-7 for u in uniq):
                        uniq.append(qv)
                if len(uniq) < 3:
                    continue
                try:
                    f = tmp.faces.new(uniq)
                except ValueError:
                    continue
                groups.setdefault(face_mat(i, j), []).append(f)
        for cap, ring, rev in ((cap0, vs[0], True), (cap1, vs[-1], False)):
            if cap:
                try:
                    f = tmp.faces.new(list(reversed(ring)) if rev else ring)
                    groups.setdefault(cap, []).append(f)
                except ValueError:
                    pass
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        tmp.faces.index_update()
        idx = {mat: {f.index for f in fs} for mat, fs in groups.items()}
        for mat, keep in idx.items():
            part = tmp.copy()
            part.faces.ensure_lookup_table()
            drop = [f for f in part.faces if f.index not in keep]
            if drop:
                bmesh.ops.delete(part, geom=drop, context="FACES")
            loose = [v for v in part.verts if not v.link_faces]
            if loose:
                bmesh.ops.delete(part, geom=loose, context="VERTS")
            self._commit(mat, part)
        tmp.free()

    def prism(self, mat, pts, a0, a1, axis="y", bevel=DEFAULT_BEVEL, seg=1, flat=False):
        """Extrude a 2D polygon along an axis.

        axis='y': pts are (x, z), extruded from y=a0 to y=a1.
        axis='x': pts are (y, z), extruded from x=a0 to x=a1.
        axis='z': pts are (x, y), extruded from z=a0 to z=a1.
        """
        def P(p, a):
            u, v = p
            if axis == "y":
                return Vector((u, a, v))
            if axis == "x":
                return Vector((a, u, v))
            return Vector((u, v, a))
        tmp = bmesh.new()
        f0 = [tmp.verts.new(P(p, a0)) for p in pts]
        f1 = [tmp.verts.new(P(p, a1)) for p in pts]
        n = len(pts)
        tmp.faces.new(f0)
        tmp.faces.new(list(reversed(f1)))
        for j in range(n):
            k = (j + 1) % n
            tmp.faces.new([f0[j], f1[j], f1[k], f0[k]])
        bmesh.ops.recalc_face_normals(tmp, faces=tmp.faces)
        if bevel:
            span = abs(a1 - a0)
            _bevel(tmp, _sharp_edges(tmp, 0.6), min(bevel, 0.45 * span), seg)
        self._commit(mat, tmp, flat=flat)

    def poly(self, mat, pts, flat=False):
        """Single polygon; winding gives the normal (counter-clockwise = front)."""
        tmp = bmesh.new()
        vs = [tmp.verts.new(Vector(p)) for p in pts]
        tmp.faces.new(vs)
        self._commit(mat, tmp, flat=flat)

    def quad_y(self, mat, x0, z0, x1, z1, y, facing=-1):
        """Rectangle in an XZ plane at depth y, facing -Y (facing=-1) or +Y."""
        if facing < 0:
            self.poly(mat, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)])
        else:
            self.poly(mat, [(x0, y, z0), (x0, y, z1), (x1, y, z1), (x1, y, z0)])

    def quad_z(self, mat, x0, y0, x1, y1, z, facing=1):
        """Rectangle in an XY plane at height z, facing up (+1) or down (-1)."""
        if facing > 0:
            self.poly(mat, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)])
        else:
            self.poly(mat, [(x0, y0, z), (x0, y1, z), (x1, y1, z), (x1, y0, z)])

    def text(self, mat, s, x, y, z, size, align="CENTER", depth=0.0, res=2, valign="CENTER", offset=0.0):
        """Flat (or extruded) text standing in the XZ plane, readable from -Y.
        (x, y, z) is the anchor; front face at y."""
        cu = bpy.data.curves.new("__txt", "FONT")
        cu.body = s
        cu.size = size
        cu.align_x = align
        cu.align_y = valign
        cu.resolution_u = res
        cu.offset = offset
        if depth:
            cu.extrude = depth / 2
        ob = bpy.data.objects.new("__txt", cu)
        bpy.context.scene.collection.objects.link(ob)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)
        tmp = bmesh.new()
        tmp.from_mesh(me)
        bpy.data.meshes.remove(me)
        # text lies in XY facing +Z; stand it up so it faces -Y
        local = Matrix.Translation((x, y - depth / 2, z)) @ Matrix.Rotation(math.radians(90), 4, "X")
        self._commit(mat, tmp, flat=True, local=local)

    # -------------------------------------------------------------- utilities
    def tri_count(self):
        n = 0
        for bm in self.bms.values():
            for f in bm.faces:
                n += len(f.verts) - 2
        return n


# ----------------------------------------------------------- profile helpers
def rounded_rect(cx, cz, w, h, r, n=3, y=0.0):
    """Closed rounded rectangle in the XZ plane at depth y, CCW seen from -Y."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    pts = []
    corners = [(cx + w / 2 - r, cz - h / 2 + r, -90), (cx + w / 2 - r, cz + h / 2 - r, 0),
               (cx - w / 2 + r, cz + h / 2 - r, 90), (cx - w / 2 + r, cz - h / 2 + r, 180)]
    for (ox, oz, a0) in corners:
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ox + r * math.cos(a), y, oz + r * math.sin(a)))
    return pts


def superellipse(w, h, n=16, p=4.0, cx=0.0, cz=0.0):
    """Superellipse points (2D) of half-sizes w, h."""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        c, s = math.cos(a), math.sin(a)
        x = w * math.copysign(abs(c) ** (2 / p), c)
        z = h * math.copysign(abs(s) ** (2 / p), s)
        pts.append((cx + x, cz + z))
    return pts
