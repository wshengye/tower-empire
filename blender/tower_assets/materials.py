"""Material palette for Tower Empire assets.

Principled BSDF only (base colour, metallic, roughness, emission, alpha), no
image textures. Name prefixes are part of the game contract:

    EMIT_*   emissive surface, dimmed by the game (strength 2-5)
    GLASS_*  transparent glass (alpha 0.25-0.4, roughness ~0.05)
    TINT_*   per-instance colour from the game (light grey base)

Colours are written as sRGB hex for readability and converted to linear,
which is what Blender colour sockets and glTF factors expect.
"""

import bpy


def srgb(hex_str):
    h = hex_str.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


def M(color, rough=0.5, metal=0.0, emit=None, strength=0.0, alpha=1.0, double=False):
    return dict(color=color, rough=rough, metal=metal, emit=emit,
                strength=strength, alpha=alpha, double=double)


PALETTE = {
    # --- paints / plaster -------------------------------------------------
    "paint_white":      M("#ECEAE4", 0.85),
    "paint_warm":       M("#D8CFC1", 0.85),
    "paint_grey":       M("#A9ADB1", 0.8),
    "paint_charcoal":   M("#383B40", 0.75),
    "paint_teal":       M("#2E6A6E", 0.7),
    "paint_navy":       M("#2A3852", 0.7),
    "paint_green":      M("#35574A", 0.7),
    "paint_terracotta": M("#B0624A", 0.75),
    "paint_line":       M("#EEEDE6", 0.6),
    "paint_yellow":     M("#E2B02A", 0.6),
    "paint_stripe":     M("#2F7FA0", 0.6),
    "plaster_dark":     M("#2A2826", 0.8),
    # --- woods --------------------------------------------------------------
    "oak":              M("#B8875A", 0.45),
    "oak_light":        M("#D2B188", 0.45),
    "walnut":           M("#5E3D27", 0.4),
    "wood_dark":        M("#3A2517", 0.4),
    "wood_floor":       M("#A48867", 0.35),
    "wood_floor_dark":  M("#6A4A33", 0.3),
    # --- stone / concrete / tile -------------------------------------------
    "stone_light":      M("#E7E2D9", 0.12),
    "stone_pale":       M("#F1EEE8", 0.1),
    "stone_warm":       M("#C9BCA9", 0.2),
    "stone_dark":       M("#2D2E32", 0.15),
    "marble":           M("#EFECE6", 0.08),
    "terrazzo":         M("#D9D2C6", 0.25),
    "concrete":         M("#9B9993", 0.9),
    "concrete_dark":    M("#6D6B67", 0.9),
    "concrete_floor":   M("#85837D", 0.7),
    "tile_white":       M("#E6EAEA", 0.2),
    "tile_accent":      M("#2C7B97", 0.25),
    "tile_dark":        M("#2F3438", 0.3),
    "ballast":          M("#57534D", 1.0),
    "grout":            M("#55585A", 0.9),
    # --- metals ------------------------------------------------------------
    "metal_brushed":    M("#C7C9CC", 0.32, 1.0),
    "metal_dark":       M("#4B4E54", 0.35, 1.0),
    "metal_black":      M("#1E1F22", 0.45, 0.6),
    "metal_frame":      M("#2A2C30", 0.4, 0.8),
    "chrome":           M("#E6E6E6", 0.1, 1.0),
    "steel_rail":       M("#9EA2A6", 0.3, 1.0),
    "gold":             M("#D7A64C", 0.25, 1.0),
    "brass":            M("#B8914F", 0.3, 1.0),
    "copper":           M("#B8734A", 0.3, 1.0),
    # --- fabrics / soft -----------------------------------------------------
    "fabric_grey":      M("#787B80", 0.95),
    "fabric_charcoal":  M("#3E4146", 0.95),
    "fabric_blue":      M("#3C5A80", 0.95),
    "fabric_mustard":   M("#C4963A", 0.95),
    "fabric_green":     M("#4C6A5B", 0.95),
    "fabric_terracotta": M("#A35A43", 0.95),
    "fabric_cream":     M("#E4DCCD", 0.95),
    "velvet_green":     M("#2F4F43", 0.8),
    "leather_tan":      M("#8B5838", 0.55),
    "leather_black":    M("#232325", 0.5),
    "carpet":           M("#5D6670", 1.0),
    "carpet_warm":      M("#7C7368", 1.0),
    "rug":              M("#B9A790", 1.0),
    "rug_blue":         M("#4E6378", 1.0),
    "bedding":          M("#ECE8E0", 0.9),
    # --- plants -------------------------------------------------------------
    "plant":            M("#3D6B3A", 0.6),
    "plant_dark":       M("#2A4D2C", 0.6),
    "soil":             M("#3A2C22", 1.0),
    "pot_white":        M("#E7E4DE", 0.35),
    "pot_dark":         M("#33302D", 0.5),
    "bark":             M("#4A3B2D", 0.9),
    "leaves":           M("#4B7A3A", 0.7),
    "leaves_dark":      M("#335E2E", 0.7),
    # --- misc ----------------------------------------------------------------
    "ceramic":          M("#F2F1EE", 0.15),
    "rubber":           M("#18191A", 0.75),
    "screen_bezel":     M("#121315", 0.25, 0.3),
    "plastic_white":    M("#E9E9E7", 0.35),
    "plastic_dark":     M("#2B2D30", 0.4),
    "bottle_green":     M("#1F4A2B", 0.08),
    "bottle_amber":     M("#7A471A", 0.08),
    "bottle_clear":     M("#B9C7C4", 0.05),
    "food":             M("#C78B4A", 0.6),
    "prod_red":         M("#C4453A", 0.45),
    "prod_blue":        M("#3B6AC0", 0.45),
    "prod_yellow":      M("#E2B43B", 0.45),
    "prod_green":       M("#4C9E68", 0.45),
    "prod_white":       M("#ECECEA", 0.4),
    "prod_pink":        M("#D7859A", 0.45),
    "tactile_yellow":   M("#E3B321", 0.6),
    "facade_spandrel":  M("#2B3138", 0.3, 0.5),
    "facade_light":     M("#B9BEC4", 0.5, 0.2),
    "facade_stone":     M("#C9C3B8", 0.7),
    "facade_dark":      M("#3A4048", 0.45, 0.3),
    "facade_blue":      M("#4E6476", 0.35, 0.4),
    "facade_bronze":    M("#5C4E42", 0.4, 0.5),
    "tyre":             M("#141414", 0.85),
    "trim_black":       M("#0F1012", 0.3, 0.2),
    "train_body":       M("#DDE1E4", 0.3, 0.6),
    "train_dark":       M("#24282D", 0.35, 0.4),
    # --- people ---------------------------------------------------------------
    "TINT_top":         M("#CCCCCC", 0.8),
    "TINT_bottom":      M("#CCCCCC", 0.8),
    "skin":             M("#B88B70", 0.6),
    "hair":             M("#2B211B", 0.55),
    "shoes":            M("#1F1F22", 0.45),
    # --- vehicles -------------------------------------------------------------
    "TINT_paint":       M("#D0D0D0", 0.25, 0.5),
    # --- glass ------------------------------------------------------------------
    "GLASS_partition":  M("#DCE7EA", 0.05, alpha=0.25),
    "GLASS_door":       M("#D3E3EA", 0.05, alpha=0.3),
    "GLASS_window":     M("#C7DDF2", 0.05, alpha=0.3),
    "GLASS_cabin":      M("#D6E4EA", 0.05, alpha=0.28),
    "GLASS_rail":       M("#D9E8E6", 0.05, alpha=0.28),
    "GLASS_case":       M("#E2EEF0", 0.05, alpha=0.25),
    "GLASS_facade":     M("#7E9FB4", 0.05, alpha=0.4),
    "GLASS_windows":    M("#161C22", 0.05, alpha=0.4),
    # --- emissive ------------------------------------------------------------
    "EMIT_ceiling":     M("#E9ECF0", 0.4, emit="#F3F6FF", strength=3.0),
    "EMIT_warm":        M("#EFE6D8", 0.4, emit="#FFD6A0", strength=3.0),
    "EMIT_screen":      M("#0E1318", 0.2, emit="#8FC0F5", strength=2.5),
    "EMIT_sign":        M("#E8E3DA", 0.4, emit="#FFF0D2", strength=3.0),
    "EMIT_sign_red":    M("#B94A3B", 0.4, emit="#FF5A3C", strength=3.0),
    "EMIT_sign_green":  M("#4E9A63", 0.4, emit="#5CFF8A", strength=3.0),
    "EMIT_sign_amber":  M("#C99A3E", 0.4, emit="#FFB43C", strength=3.0),
    "EMIT_sign_blue":   M("#3E78B8", 0.4, emit="#4FB2FF", strength=3.0),
    "EMIT_shelf":       M("#E9DCC8", 0.4, emit="#FFC98A", strength=3.0),
    "EMIT_indicator":   M("#3A2A16", 0.3, emit="#FFB547", strength=4.0),
    "EMIT_cabin":       M("#EEF1F5", 0.4, emit="#F2F6FF", strength=3.0),
    "EMIT_strip":       M("#CFE8F5", 0.4, emit="#8FD8FF", strength=4.0),
    "EMIT_guide":       M("#3B2B1A", 0.4, emit="#FFB043", strength=3.0),
    "EMIT_lights":      M("#EEF2F8", 0.2, emit="#F0F5FF", strength=5.0),
    "EMIT_tail":        M("#6A1414", 0.2, emit="#FF2A22", strength=4.0),
    "EMIT_stripe":      M("#BFE9F7", 0.3, emit="#40D2FF", strength=4.0),
    "EMIT_windows":     M("#2B3440", 0.3, emit="#FFD7A0", strength=2.5),
    "EMIT_interior":    M("#E6EAEE", 0.4, emit="#EAF2FF", strength=2.5),
    "EMIT_lamp":        M("#F3EEE4", 0.3, emit="#FFE2B8", strength=5.0),
    "EMIT_edge":        M("#D9EEF8", 0.3, emit="#BCE6FF", strength=4.0),
}


def _apply(mat, spec):
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.bl_idname == "ShaderNodeBsdfPrincipled"), None)
    if bsdf is None:
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        out = next((n for n in nt.nodes if n.bl_idname == "ShaderNodeOutputMaterial"), None)
        if out is None:
            out = nt.nodes.new("ShaderNodeOutputMaterial")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    col = srgb(spec["color"]) if isinstance(spec["color"], str) else spec["color"]
    bsdf.inputs["Base Color"].default_value = (*col, 1.0)
    bsdf.inputs["Metallic"].default_value = spec["metal"]
    bsdf.inputs["Roughness"].default_value = spec["rough"]
    if spec["emit"]:
        e = srgb(spec["emit"]) if isinstance(spec["emit"], str) else spec["emit"]
        bsdf.inputs["Emission Color"].default_value = (*e, 1.0)
        bsdf.inputs["Emission Strength"].default_value = spec["strength"]
    else:
        bsdf.inputs["Emission Strength"].default_value = 0.0
    bsdf.inputs["Alpha"].default_value = spec["alpha"]
    if spec["alpha"] < 1.0:
        # BLENDED makes the glTF exporter write alphaMode BLEND.
        mat.surface_render_method = "BLENDED"
    mat.use_backface_culling = not spec["double"]
    mat.diffuse_color = (*col, spec["alpha"])
    mat.metallic = spec["metal"]
    mat.roughness = spec["rough"]


def register(name, color, rough=0.5, metal=0.0, emit=None, strength=0.0, alpha=1.0, double=False):
    """Add a palette entry from a room module (call at import time).

    Same rules as PALETTE: EMIT_* need emit + strength 2..5, GLASS_* alpha
    0.25..0.4, TINT_* a light base colour. Registering an existing name is
    fine only with identical values, so two modules can't silently disagree.
    """
    spec = M(color, rough, metal, emit, strength, alpha, double)
    if name.startswith("EMIT_") and emit:
        # The glTF exporter folds the colour into the strength: what lands in
        # KHR_materials_emissive_strength is strength x brightest linear channel,
        # and anything <= 1 is written as plain emissiveFactor (strength 1).
        exported = strength * max(srgb(emit) if isinstance(emit, str) else emit)
        if not 2.0 <= exported <= 5.0:
            print(f"WARNING: {name} exports emissive strength {exported:.2f} (verify wants 2..5)")
    if name in PALETTE and PALETTE[name] != spec:
        raise ValueError(f"material '{name}' already in the palette with other values")
    PALETTE[name] = spec


_overrides = {}


def override(name, **kw):
    """Per-asset tweak of a palette entry (cleared by reset())."""
    _overrides[name] = kw


def reset():
    _overrides.clear()
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)


def spec_for(name):
    if name not in PALETTE:
        raise KeyError(f"material '{name}' is not in the palette")
    spec = dict(PALETTE[name])
    spec.update(_overrides.get(name, {}))
    return spec


def get(name):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name)
        _apply(mat, spec_for(name))
    return mat
