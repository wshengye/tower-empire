"""Environment: skyline towers, street props, facade panel, roof crown."""

import math

WIN = "EMIT_windows"
OFF = 0.06   # window faces sit this far proud of the facade


# ------------------------------------------------------------- window grids
def _win_front(b, x0, x1, z0, z1, y, nx, nz, fx=0.72, fz=0.62):
    """Window quads on a face of constant y facing -Y."""
    cw, ch = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz):
            cx, cz = x0 + (i + 0.5) * cw, z0 + (k + 0.5) * ch
            b.quad_y(WIN, cx - cw * fx / 2, cz - ch * fz / 2, cx + cw * fx / 2, cz + ch * fz / 2, y - OFF)


def _win_side(b, y0, y1, z0, z1, x, nx, nz, facing, fx=0.72, fz=0.62):
    """Window quads on a face of constant x facing +X (facing=1) or -X."""
    cw, ch = (y1 - y0) / nx, (z1 - z0) / nz
    xo = x + facing * OFF
    for i in range(nx):
        for k in range(nz):
            cy, cz = y0 + (i + 0.5) * cw, z0 + (k + 0.5) * ch
            ya, yb = cy - cw * fx / 2, cy + cw * fx / 2
            za, zb = cz - ch * fz / 2, cz + ch * fz / 2
            if facing > 0:
                b.poly(WIN, [(xo, ya, za), (xo, yb, za), (xo, yb, zb), (xo, ya, zb)])
            else:
                b.poly(WIN, [(xo, yb, za), (xo, ya, za), (xo, ya, zb), (xo, yb, zb)])


def _tower_box(b, mat, w, d, z0, z1, cx=0.0, cy=0.0):
    b.box(mat, cx - w / 2, cy - d / 2, z0, cx + w / 2, cy + d / 2, z1, bevel=0)


# =====================================================================
# Skyline towers (background). Origin bottom-centre.
# =====================================================================
def skyline_a(b):
    """Slab tower with a set-back crown, 172 m."""
    w, d = 32.0, 24.0
    _tower_box(b, "facade_blue", w, d, 0, 150)
    _tower_box(b, "facade_blue", w - 6, d - 6, 150, 164)
    _tower_box(b, "facade_light", 12, 10, 164, 172)
    _tower_box(b, "facade_light", w + 0.6, d + 0.6, 0, 8)
    b.box("facade_light", -0.8, -d / 2 - 0.5, 8, 0.8, -d / 2, 150, bevel=0)
    _win_front(b, -w / 2 + 1, -1.2, 10, 148, -d / 2, 3, 22)
    _win_front(b, 1.2, w / 2 - 1, 10, 148, -d / 2, 3, 22)
    _win_front(b, -w / 2 + 4, w / 2 - 4, 151, 163, -d / 2 + 3, 5, 2)
    for s in (-1, 1):
        _win_side(b, -d / 2 + 1, d / 2 - 1, 10, 148, s * w / 2, 2, 22, s)
    _win_front(b, -w / 2 + 1, w / 2 - 1, 1.5, 6.5, -d / 2 - 0.3, 4, 1, fx=0.9, fz=0.8)


def skyline_b(b):
    """Twelve-sided tower with a tapered crown and spire, 220 m."""
    r = 14.0
    n = 12
    b.cyl("facade_dark", 0, 0, 0, r, 188, n=n, bevel=0)
    b.cyl("facade_dark", 0, 0, 188, r, 14, n=n, r2=8.5, bevel=0)
    b.cyl("facade_light", 0, 0, 202, 4.0, 4, n=8, r2=2.5, bevel=0)
    b.cyl("metal_brushed", 0, 0, 206, 0.6, 14, n=6, r2=0.08, bevel=0)
    b.cyl("facade_light", 0, 0, 0, r + 1.5, 7, n=n, bevel=0)
    # ribbon windows on the five facets that face the camera
    apo = r * math.cos(math.pi / n)
    side = 2 * r * math.sin(math.pi / n)
    for f in range(n):
        a = 2 * math.pi * (f + 0.5) / n          # facet normal angle (create_cone vertex 0 at +X)
        nx_, ny_ = math.cos(a), math.sin(a)
        if ny_ > -0.45:
            continue
        cx, cy = nx_ * (apo + OFF), ny_ * (apo + OFF)
        tx, ty = -ny_, nx_                        # tangent along the facet
        hw = side * 0.42
        z = 9.0
        while z < 186:
            za, zb = z, z + 2.3
            pa = (cx - tx * hw, cy - ty * hw)
            pb = (cx + tx * hw, cy + ty * hw)
            b.poly(WIN, [(pa[0], pa[1], za), (pb[0], pb[1], za), (pb[0], pb[1], zb), (pa[0], pa[1], zb)])
            z += 4.4
    _fix_winding(b)


def _fix_winding(b):
    """Make window quads face away from the tower axis."""
    import bmesh  # noqa: F401
    bm = b.bms.get(WIN)
    if bm is None:
        return
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.x * c.x + f.normal.y * c.y < 0:
            f.normal_flip()


def skyline_c(b):
    """Stepped stone tower, 132 m."""
    tiers = [(40, 30, 0, 52), (30, 24, 52, 96), (20, 18, 96, 126), (12, 12, 126, 132)]
    for (w, d, z0, z1) in tiers:
        _tower_box(b, "facade_stone", w, d, z0, z1)
        _tower_box(b, "facade_light", w + 0.8, d + 0.8, z1 - 1.0, z1)
    _win_front(b, -19, 19, 4, 50, -15, 8, 9)
    _win_front(b, -14, 14, 54, 94, -12, 6, 9)
    _win_front(b, -9, 9, 98, 124, -9, 4, 6)
    for s in (-1, 1):
        _win_side(b, -14, 14, 4, 50, s * 20, 3, 10, s)
        _win_side(b, -11, 11, 54, 94, s * 15, 2, 9, s)


def skyline_d(b):
    """Twin slabs joined by a sky bridge, 112 m."""
    for (cx, h) in ((-9.0, 112.0), (9.0, 96.0)):
        _tower_box(b, "facade_bronze", 14, 22, 0, h, cx=cx)
        _tower_box(b, "facade_light", 15, 23, h - 2, h, cx=cx)
        _win_front(b, cx - 6, cx + 6, 3, h - 3, -11, 3, int(h / 5.2))
        s = -1 if cx < 0 else 1
        _win_side(b, -10, 10, 3, h - 3, cx + s * 7, 2, int(h / 6.5), s)
    b.box("GLASS_facade", -2.2, -6, 70, 2.2, 6, 76, bevel=0)
    b.box("facade_light", -2.2, -6.2, 69.4, 2.2, 6.2, 70, bevel=0)
    b.box("facade_light", -2.2, -6.2, 76, 2.2, 6.2, 76.6, bevel=0)


def skyline_e(b):
    """Tapered obelisk with a slanted top, 218 m."""
    w0, w1, h = 26.0, 13.0, 200.0
    ring = lambda w, z: [(-w / 2, -w / 2, z), (w / 2, -w / 2, z), (w / 2, w / 2, z), (-w / 2, w / 2, z)]
    b.loft("facade_light", [ring(w0, 0), ring(w1, h)])
    # slanted crown: a wedge rising toward the back
    top = [(-w1 / 2, -w1 / 2, h), (w1 / 2, -w1 / 2, h), (w1 / 2, w1 / 2, h + 18), (-w1 / 2, w1 / 2, h + 18)]
    base = ring(w1, h)
    b.loft("facade_blue", [base, top])
    # ribbon windows following the taper on the front and both sides
    nb = 34
    for k in range(nb):
        z0 = 6 + k * (h - 12) / nb
        z1 = z0 + 2.6
        wa = w0 + (w1 - w0) * z0 / h
        wb = w0 + (w1 - w0) * z1 / h
        for c in range(3):
            fa0, fa1 = -0.46 + c * 0.32, -0.46 + c * 0.32 + 0.28
            ya, yb = -wa / 2 - OFF, -wb / 2 - OFF
            b.poly(WIN, [(fa0 * wa, ya, z0), (fa1 * wa, ya, z0), (fa1 * wb, yb, z1), (fa0 * wb, yb, z1)])
        for s in (-1, 1):
            xa, xb = s * (wa / 2 + OFF), s * (wb / 2 + OFF)
            pts = [(xa, -0.4 * wa, z0), (xa, 0.4 * wa, z0), (xb, 0.4 * wb, z1), (xb, -0.4 * wb, z1)]
            b.poly(WIN, pts if s > 0 else [pts[1], pts[0], pts[3], pts[2]])


def skyline_f(b):
    """Mid-rise stone block with rooftop plant, 52 m."""
    w, d, h = 38.0, 32.0, 46.0
    _tower_box(b, "facade_stone", w, d, 0, h)
    _tower_box(b, "facade_light", w + 0.8, d + 0.8, h - 1.2, h + 1.0)
    _tower_box(b, "facade_dark", w + 0.4, d + 0.4, 0, 5)
    _tower_box(b, "metal_dark", 10, 8, h + 1.0, h + 5.0, cx=-6, cy=4)
    _tower_box(b, "metal_dark", 6, 6, h + 1.0, h + 4.0, cx=9, cy=-2)
    _tower_box(b, "facade_light", 4, 4, h + 1.0, h + 6.0, cx=12, cy=8)
    _win_front(b, -w / 2 + 1, w / 2 - 1, 6.5, h - 2, -d / 2, 9, 10, fx=0.6, fz=0.55)
    _win_front(b, -w / 2 + 1, w / 2 - 1, 0.8, 4.2, -d / 2 - 0.2, 5, 1, fx=0.85, fz=0.85)
    for s in (-1, 1):
        _win_side(b, -d / 2 + 1, d / 2 - 1, 6.5, h - 2, s * w / 2, 6, 10, s, fx=0.6, fz=0.55)


# =====================================================================
# Street props
# =====================================================================
def tree(b):
    rng = b.rng
    ring = lambda z, r, ox=0.0, oy=0.0: [(ox + r * math.cos(2 * math.pi * k / 7),
                                          oy + r * math.sin(2 * math.pi * k / 7), z) for k in range(7)]
    b.loft("bark", [ring(0.0, 0.2), ring(0.3, 0.15), ring(1.6, 0.12, 0.02, 0.0),
                    ring(2.9, 0.095, -0.05, 0.03), ring(3.9, 0.06, 0.02, 0.05)])
    for (dx, dy, z0, z1) in ((0.9, 0.2, 2.5, 3.8), (-0.8, -0.3, 2.7, 4.0), (0.1, 0.8, 3.0, 4.3), (-0.2, -0.7, 3.2, 4.6)):
        b.rod("bark", (dx * 0.05, dy * 0.05, z0), (dx, dy, z1), 0.06, n=5, r2=0.025)
    blobs = [(0.0, 0.0, 4.5, 1.35, "leaves"), (0.95, 0.25, 3.95, 1.0, "leaves_dark"),
             (-0.9, -0.3, 4.1, 1.05, "leaves"), (0.2, 0.9, 4.25, 0.95, "leaves_dark"),
             (-0.25, -0.85, 4.4, 0.95, "leaves_dark"), (0.35, -0.2, 5.25, 0.85, "leaves"),
             (-0.45, 0.45, 5.0, 0.8, "leaves")]
    for (x, y, z, r, mat) in blobs:
        b.ico(mat, x, y, z, r, jitter=0.16, scale=(1.0, 1.0, 0.85), rng=rng)


def street_lamp(b):
    b.box("metal_dark", -0.17, -0.17, 0.0, 0.17, 0.17, 0.5, bevel=0.02, seg=2)
    b.box("metal_dark", -0.22, -0.22, 0.0, 0.22, 0.22, 0.05, bevel=0.01)
    b.cyl("metal_dark", 0, 0, 0.5, 0.075, 5.35, n=12, r2=0.05)
    b.cyl("metal_dark", 0, 0, 2.4, 0.082, 0.05, n=12)
    # slim twin-blade head across the top (symmetric, so the pole is the centre)
    b.box("metal_dark", -0.9, -0.13, 5.85, 0.9, 0.13, 5.97, bevel=0.03, seg=2)
    b.box("metal_dark", -0.12, -0.09, 5.75, 0.12, 0.09, 5.88, bevel=0.02)
    b.box("EMIT_lamp", -0.82, -0.09, 5.84, -0.16, 0.09, 5.855, bevel=0)
    b.box("EMIT_lamp", 0.16, -0.09, 5.84, 0.82, 0.09, 5.855, bevel=0)
    b.box("metal_brushed", -0.9, -0.135, 5.965, 0.9, 0.135, 5.975, bevel=0)


def bench(b):
    L = 1.8
    for x in (-0.72, 0.72):
        # cast side frame: leg + arm, in the YZ plane
        b.prism("metal_black", [(-0.27, 0.0), (-0.2, 0.0), (-0.05, 0.4), (0.18, 0.4), (0.24, 0.0),
                                (0.3, 0.0), (0.25, 0.42), (0.3, 0.86), (0.25, 0.86), (0.19, 0.44),
                                (-0.08, 0.44)],
                x - 0.03, x + 0.03, axis="x", bevel=0.008)
        b.box("metal_black", x - 0.035, -0.3, 0.6, x + 0.035, 0.0, 0.64, bevel=0.012)
        b.rod("metal_black", (x, -0.27, 0.0), (x, -0.25, 0.62), 0.025, n=6)
    for k in range(5):
        y = -0.25 + k * 0.095
        b.box("oak", -L / 2, y, 0.42, L / 2, y + 0.08, 0.455, bevel=0.01)
    for k in range(3):
        with b.at(0, 0.26 + k * 0.012, 0.52 + k * 0.11, rx=-12):
            b.box("oak", -L / 2, -0.02, 0.0, L / 2, 0.02, 0.085, bevel=0.01)


def facade_panel(b):
    W, H, Dp = 2.0, 4.0, 0.15
    # spandrel at slab level, glass above, half-width mullions at the edges so
    # neighbouring panels form full mullions
    b.box("facade_spandrel", 0.0, 0.05, 0.0, W, 0.09, 0.85, bevel=0)
    b.box("GLASS_facade", 0.0, 0.065, 0.85, W, 0.075, H, bevel=0)
    b.box("facade_light", 0.0, 0.0, 0.0, 0.035, Dp, H, bevel=0)
    b.box("facade_light", W - 0.035, 0.0, 0.0, W, Dp, H, bevel=0)
    b.box("facade_light", 0.0, 0.0, 0.0, W, Dp, 0.035, bevel=0)
    b.box("facade_light", 0.0, 0.0, H - 0.035, W, Dp, H, bevel=0)
    b.box("facade_light", 0.035, 0.0, 0.82, W - 0.035, Dp, 0.88, bevel=0.006, axes="x")
    b.box("facade_light", W / 2 - 0.02, 0.02, 0.88, W / 2 + 0.02, Dp, H - 0.035, bevel=0.006, axes="z")
    b.box("metal_brushed", 0.035, 0.0, H - 0.08, W - 0.035, 0.02, H - 0.035, bevel=0)


def roof_crown(b):
    W = 2.0
    b.box("facade_dark", 0.0, 0.02, 0.0, W, 0.14, 1.38, bevel=0)
    b.box("facade_light", 0.0, 0.14, 0.0, W, 0.42, 1.36, bevel=0)
    b.box("metal_brushed", 0.0, 0.0, 1.38, W, 0.5, 1.5, bevel=0.012, axes="x")
    b.box("EMIT_edge", 0.0, 0.0, 1.4, W, 0.02, 1.46, bevel=0)
    for x in (0.0, 1.0, 2.0):
        x0, x1 = max(0.0, x - 0.03), min(W, x + 0.03)
        b.box("metal_brushed", x0, 0.0, 0.0, x1, 0.04, 1.38, bevel=0)
