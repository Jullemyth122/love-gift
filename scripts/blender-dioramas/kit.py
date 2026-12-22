"""
Aphrodite Blender 5.1 Studio Toolkit for the 12 Low-Poly Christmas Dioramas.
Builds sculpted, beveled, displaced, BVH-AO-baked stylized low-poly miniatures
and exports lightweight glTF 2.0 (.glb) assets with named animation nodes.

Axis convention:
  Blender (+X right, -Y front, +Z up) -> glTF/Three.js (+X right, +Y up, +Z front).
  Ground surface sits at Z = 0.0; DIORAMA_BASE extends down to Z = -1.15.
"""

import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree


# ---------------------------------------------------------------------------
# Scene Reset & Material Library
# ---------------------------------------------------------------------------

PALETTE = {
    # Snow & Ice
    "snow":           ((0.91, 0.95, 1.00), 0.86, 0.0, None, 0.0),
    "snow_blue":      ((0.82, 0.90, 0.98), 0.86, 0.0, None, 0.0),
    "snow_seam":      ((0.68, 0.80, 0.93), 0.90, 0.0, None, 0.0),
    "ice_pond":       ((0.52, 0.85, 0.98), 0.05, 0.08, None, 0.0),
    "ice_deep":       ((0.14, 0.39, 0.58), 0.28, 0.0, None, 0.0),
    "ice_frost":      ((0.82, 0.94, 1.00), 0.34, 0.0, None, 0.0),
    "ice_sheen":      ((0.92, 0.98, 1.00), 0.04, 0.12, None, 0.0),
    "ice_rim":        ((0.76, 0.92, 0.99), 0.24, 0.0, None, 0.0),
    "water_stream":   ((0.28, 0.68, 0.88), 0.08, 0.08, None, 0.0),
    # Earth & Stone
    "earth":          ((0.44, 0.28, 0.17), 0.94, 0.0, None, 0.0),
    "earth_dark":     ((0.30, 0.18, 0.11), 0.95, 0.0, None, 0.0),
    "cobble_light":   ((0.62, 0.65, 0.71), 0.88, 0.0, None, 0.0),
    "cobble_mid":     ((0.48, 0.51, 0.57), 0.90, 0.0, None, 0.0),
    "cobble_dark":    ((0.34, 0.37, 0.43), 0.92, 0.0, None, 0.0),
    "stone_warm":     ((0.58, 0.55, 0.51), 0.90, 0.0, None, 0.0),
    "stone_mortar":   ((0.42, 0.40, 0.38), 0.94, 0.0, None, 0.0),
    # Wood & Timber
    "log_warm":       ((0.55, 0.30, 0.14), 0.78, 0.0, None, 0.0),
    "log_mid":        ((0.42, 0.22, 0.10), 0.82, 0.0, None, 0.0),
    "log_dark":       ((0.27, 0.14, 0.07), 0.85, 0.0, None, 0.0),
    "log_cut":        ((0.76, 0.56, 0.35), 0.82, 0.0, None, 0.0),
    "timber_honey":   ((0.68, 0.44, 0.22), 0.76, 0.0, None, 0.0),
    "timber_plank":   ((0.58, 0.36, 0.18), 0.78, 0.0, None, 0.0),
    "plaster_cream":  ((0.95, 0.87, 0.72), 0.84, 0.0, None, 0.0),
    "plaster_warm":   ((0.90, 0.79, 0.62), 0.84, 0.0, None, 0.0),
    "bark":           ((0.29, 0.17, 0.09), 0.90, 0.0, None, 0.0),
    # Foliage
    "pine_dark":      ((0.10, 0.33, 0.19), 0.82, 0.0, None, 0.0),
    "pine_mid":       ((0.15, 0.43, 0.24), 0.80, 0.0, None, 0.0),
    "pine_bright":    ((0.20, 0.52, 0.28), 0.78, 0.0, None, 0.0),
    "wreath_green":   ((0.13, 0.42, 0.20), 0.76, 0.0, None, 0.0),
    # Festive & Fabrics
    "festive_red":    ((0.76, 0.14, 0.14), 0.56, 0.0, None, 0.0),
    "crimson_dark":   ((0.52, 0.08, 0.10), 0.62, 0.0, None, 0.0),
    "festive_green":  ((0.14, 0.48, 0.24), 0.58, 0.0, None, 0.0),
    "festive_blue":   ((0.16, 0.42, 0.72), 0.54, 0.0, None, 0.0),
    "festive_teal":   ((0.14, 0.56, 0.58), 0.54, 0.0, None, 0.0),
    "festive_purple": ((0.46, 0.22, 0.58), 0.54, 0.0, None, 0.0),
    "festive_gold":   ((0.90, 0.68, 0.18), 0.28, 0.75, None, 0.0),
    "brass":          ((0.85, 0.63, 0.20), 0.30, 0.80, None, 0.0),
    "silver_steel":   ((0.76, 0.80, 0.86), 0.25, 0.82, None, 0.0),
    "iron_dark":      ((0.16, 0.18, 0.22), 0.42, 0.55, None, 0.0),
    "loco_black":     ((0.13, 0.14, 0.17), 0.38, 0.50, None, 0.0),
    "chalkboard":     ((0.14, 0.17, 0.19), 0.88, 0.0, None, 0.0),
    # Gingerbread & Bakery
    "gingerbread":    ((0.56, 0.30, 0.13), 0.84, 0.0, None, 0.0),
    "gingy_cookie":   ((0.52, 0.26, 0.095), 0.80, 0.0, None, 0.0),
    "baker_ginger":   ((0.66, 0.36, 0.13), 0.72, 0.0, None, 0.0),
    "choc_cookie":    ((0.76, 0.52, 0.24), 0.82, 0.0, None, 0.0),
    "choc_dark":      ((0.20, 0.09, 0.04), 0.38, 0.0, None, 0.0),
    "choc_cocoa":     ((0.36, 0.18, 0.09), 0.22, 0.0, None, 0.0),
    "gumdrop_pink":   ((0.96, 0.26, 0.44), 0.20, 0.0, None, 0.0),
    "ginger_roof":    ((0.46, 0.23, 0.10), 0.82, 0.0, None, 0.0),
    "icing_white":    ((0.98, 0.96, 0.92), 0.42, 0.0, None, 0.0),
    "icing_blue":     ((0.20, 0.64, 0.96), 0.28, 0.0, None, 0.0),
    "candy_red":      ((0.86, 0.14, 0.18), 0.22, 0.0, None, 0.0),
    "gumdrop_red":    ((0.88, 0.16, 0.22), 0.24, 0.0, None, 0.0),
    "gumdrop_green":  ((0.18, 0.74, 0.32), 0.24, 0.0, None, 0.0),
    "gumdrop_yellow": ((0.96, 0.80, 0.16), 0.24, 0.0, None, 0.0),
    "gumdrop_orange": ((0.95, 0.46, 0.12), 0.24, 0.0, None, 0.0),
    "gumdrop_teal":   ((0.18, 0.76, 0.72), 0.24, 0.0, None, 0.0),
    "gumdrop_purple": ((0.56, 0.16, 0.78), 0.22, 0.0, None, 0.0),
    "bread_crust":    ((0.74, 0.46, 0.19), 0.78, 0.0, None, 0.0),
    "pretzel":        ((0.58, 0.30, 0.11), 0.55, 0.0, None, 0.0),
    # Awnings & Rugs
    "awning_orange":  ((0.84, 0.39, 0.12), 0.78, 0.0, None, 0.0),
    "awning_red":     ((0.76, 0.16, 0.15), 0.78, 0.0, None, 0.0),
    "awning_cream":   ((0.95, 0.91, 0.82), 0.82, 0.0, None, 0.0),
    "rug_red":        ((0.66, 0.14, 0.15), 0.90, 0.0, None, 0.0),
    "rug_gold":       ((0.82, 0.60, 0.22), 0.88, 0.0, None, 0.0),
    "armchair":       ((0.56, 0.29, 0.16), 0.84, 0.0, None, 0.0),
    "cushion":        ((0.72, 0.42, 0.24), 0.86, 0.0, None, 0.0),
    # Characters & Animals
    "reindeer_fur":   ((0.50, 0.31, 0.17), 0.84, 0.0, None, 0.0),
    "reindeer_light": ((0.76, 0.61, 0.45), 0.86, 0.0, None, 0.0),
    "antler":         ((0.33, 0.21, 0.12), 0.76, 0.0, None, 0.0),
    "hoof":           ((0.14, 0.10, 0.08), 0.60, 0.0, None, 0.0),
    "skin_peach":     ((0.94, 0.74, 0.60), 0.70, 0.0, None, 0.0),
    "hair_brown":     ((0.28, 0.16, 0.09), 0.80, 0.0, None, 0.0),
    "coat_navy":      ((0.13, 0.23, 0.42), 0.76, 0.0, None, 0.0),
    "coat_red":       ((0.76, 0.18, 0.20), 0.74, 0.0, None, 0.0),
    "coat_mustard":   ((0.84, 0.60, 0.18), 0.76, 0.0, None, 0.0),
    "coat_teal":      ((0.16, 0.48, 0.54), 0.74, 0.0, None, 0.0),
    "white_fur":      ((0.96, 0.96, 0.98), 0.88, 0.0, None, 0.0),
    "conveyor_belt":  ((0.22, 0.24, 0.28), 0.72, 0.15, None, 0.0),
    # Smoke
    "smoke":          ((0.88, 0.91, 0.96), 0.94, 0.0, None, 0.0),
    # Emissives (Bloom Triggers!)
    "window_glow":    ((1.00, 0.76, 0.34), 0.25, 0.0, (1.00, 0.67, 0.24), 2.3),
    "lantern_glow":   ((1.00, 0.82, 0.42), 0.20, 0.0, (1.00, 0.70, 0.26), 2.8),
    "bulb_glow":      ((1.00, 0.84, 0.46), 0.20, 0.0, (1.00, 0.72, 0.28), 2.6),
    "fire_core":      ((1.00, 0.92, 0.56), 0.20, 0.0, (1.00, 0.82, 0.32), 3.4),
    "fire_outer":     ((1.00, 0.48, 0.14), 0.25, 0.0, (1.00, 0.42, 0.10), 2.6),
    "star_glow":      ((1.00, 0.91, 0.48), 0.18, 0.2, (1.00, 0.82, 0.28), 3.2),
    "igloo_glow":     ((1.00, 0.74, 0.34), 0.30, 0.0, (1.00, 0.62, 0.22), 2.0),
    "window_night":   ((0.18, 0.32, 0.54), 0.18, 0.0, (0.24, 0.44, 0.72), 0.55),
}

EMISSIVE_MATS = {k for k, v in PALETTE.items() if v[3] is not None}

_MAT_CACHE = {}


def reset_scene():
    """Clears all objects, meshes, materials, curves, lights, cameras."""
    _MAT_CACHE.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0


def get_mat(name: str):
    """Returns a cached Principled BSDF material wired to vertex color 'Col' for baked AO."""
    if name in _MAT_CACHE and _MAT_CACHE[name].name in bpy.data.materials:
        return _MAT_CACHE[name]
    color, rough, metal, em_col, em_str = PALETTE[name]
    mat = bpy.data.materials.new(name=f"mat_{name}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal

    if em_col is not None:
        bsdf.inputs["Base Color"].default_value = (*color, 1.0)
        bsdf.inputs["Emission Color"].default_value = (*em_col, 1.0)
        bsdf.inputs["Emission Strength"].default_value = em_str
    else:
        # Multiply base color with vertex-baked AO attribute 'Col'
        # Blender's glTF 2.0 exporter recognizes Mix(MULTIPLY) with Color Attribute
        # and writes baseColorFactor + COLOR_0 cleanly!
        vc = nt.nodes.new("ShaderNodeVertexColor")
        vc.layer_name = "Col"
        mix = nt.nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["A"].default_value = (*color, 1.0)
        nt.links.new(vc.outputs["Color"], mix.inputs["B"])
        nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])

    if name == "ice_pond":
        bsdf.inputs["IOR"].default_value = 1.31
        bsdf.inputs["Alpha"].default_value = 0.68
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 1.0
            bsdf.inputs["Coat Roughness"].default_value = 0.03
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = 0.92
    elif name == "ice_sheen":
        bsdf.inputs["Alpha"].default_value = 0.36
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 1.0
            bsdf.inputs["Coat Roughness"].default_value = 0.02
    elif name == "water_stream":
        bsdf.inputs["IOR"].default_value = 1.33
        bsdf.inputs["Alpha"].default_value = 0.78
        if "Coat Weight" in bsdf.inputs:
            bsdf.inputs["Coat Weight"].default_value = 0.85
            bsdf.inputs["Coat Roughness"].default_value = 0.05

    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    _MAT_CACHE[name] = mat
    return mat


# ---------------------------------------------------------------------------
# Mesh / Object Creation Helpers
# ---------------------------------------------------------------------------

def link_obj(obj, parent=None):
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def make_empty(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    emp = bpy.data.objects.new(name, None)
    emp.location = Vector(loc)
    emp.rotation_euler = Euler(rot)
    return link_obj(emp, parent)


def finish_bmesh(bm, name, mat_name, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1),
                 smooth=False, parent=None, recalc=True):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    else:
        mesh.polygons.foreach_set("use_smooth", [False] * len(mesh.polygons))
    mesh.materials.append(get_mat(mat_name))
    obj = bpy.data.objects.new(name, mesh)
    obj.location = Vector(loc)
    obj.rotation_euler = Euler(rot)
    obj.scale = Vector(scale)
    return link_obj(obj, parent)


def apply_modifiers(obj):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_mesh = bpy.data.meshes.new_from_object(eval_obj)
    old_mesh = obj.data
    obj.modifiers.clear()
    obj.data = new_mesh
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)
    return obj


def add_bevel_mod(obj, width=0.04, segments=2, angle_limit=math.radians(28)):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = angle_limit
    mod.harden_normals = False
    return mod


def add_box(name, size, loc=(0, 0, 0), rot=(0, 0, 0), mat="timber_plank",
            bevel=0.035, segs=2, smooth=False, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.35),
            segments=segs, affect="EDGES", clamp_overlap=True
        )
    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, smooth=smooth, parent=parent)


def add_cylinder(name, r_bottom, r_top, height, segs=12, loc=(0, 0, 0), rot=(0, 0, 0),
                 mat="log_warm", bevel=0.02, smooth=False, cap_ends=True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm, cap_ends=cap_ends, cap_tris=False, segments=segs,
        radius1=r_bottom, radius2=r_top, depth=height
    )
    if bevel > 0 and cap_ends:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(
                bm, geom=cap_edges, offset=min(bevel, min(r_bottom or 0.1, r_top or 0.1, height) * 0.35),
                segments=1, affect="EDGES", clamp_overlap=True
            )
    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, smooth=smooth, parent=parent)


def add_sphere(name, radius, segs=14, rings=10, loc=(0, 0, 0), scale=(1, 1, 1),
               mat="snow", smooth=True, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    return finish_bmesh(bm, name, mat, loc=loc, scale=scale, smooth=smooth, parent=parent)


def add_ico(name, radius, subdiv=2, loc=(0, 0, 0), scale=(1, 1, 1),
            mat="snow", smooth=False, displace=0.0, seed=1, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    if displace > 0:
        rng = random.Random(seed)
        for v in bm.verts:
            n = (math.sin(v.co.x * 3.1 + seed) * math.cos(v.co.y * 2.7 - seed) +
                 math.sin(v.co.z * 3.9 + seed * 1.7) * 0.5)
            v.co *= (1.0 + displace * (n * 0.55 + (rng.random() - 0.5) * 0.35))
    return finish_bmesh(bm, name, mat, loc=loc, scale=scale, smooth=smooth, parent=parent)


def add_torus(name, major_r, minor_r, maj_segs=20, min_segs=8, loc=(0, 0, 0),
              rot=(0, 0, 0), scale=(1, 1, 1), mat="wreath_green", bumpy=0.0,
              seed=1, smooth=False, parent=None):
    bm = bmesh.new()
    verts_grid = []
    for i in range(maj_segs):
        theta = (i / maj_segs) * math.tau
        ct, st = math.cos(theta), math.sin(theta)
        ring = []
        for j in range(min_segs):
            phi = (j / min_segs) * math.tau
            bump = 1.0 + bumpy * (math.sin(theta * 5 + phi * 2 + seed) * 0.6 + math.cos(theta * 9 - seed) * 0.4)
            r = minor_r * bump
            x = (major_r + r * math.cos(phi)) * ct
            y = (major_r + r * math.cos(phi)) * st
            z = r * math.sin(phi)
            ring.append(bm.verts.new((x, y, z)))
        verts_grid.append(ring)
    for i in range(maj_segs):
        ni = (i + 1) % maj_segs
        for j in range(min_segs):
            nj = (j + 1) % min_segs
            bm.faces.new((verts_grid[i][j], verts_grid[ni][j], verts_grid[ni][nj], verts_grid[i][nj]))
    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, scale=scale, smooth=smooth, parent=parent)


def add_prism_roof(name, width, depth, ridge_h, overhang=0.0, thickness=0.18,
                   loc=(0, 0, 0), rot=(0, 0, 0), mat="snow", snow_puff=0.06,
                   seed=1, parent=None):
    """Sculpted pitched roof slab with thick overhanging eaves and puffy snow relief."""
    w = width * 0.5 + overhang
    d = depth * 0.5 + overhang
    nx = 10
    ny = 8
    bm = bmesh.new()

    top_grid = []
    bot_grid = []
    for iy in range(ny + 1):
        ty = iy / ny
        y = -d + ty * 2 * d
        top_row = []
        bot_row = []
        for ix in range(nx + 1):
            tx = ix / nx
            u = tx * 2 - 1  # -1..+1
            x = u * w
            z_base = ridge_h * (1.0 - abs(u))
            # Soft rounded peak & drooping snow eaves
            peak_round = -0.05 * ridge_h * math.exp(- (u * 4.5) ** 2)
            edge_droop = -0.07 * (abs(u) ** 3)
            puff = 0.0
            if snow_puff > 0:
                edge_fade = 1.0 - 0.35 * max(abs(u), abs(ty * 2 - 1)) ** 4
                puff = snow_puff * edge_fade * (
                    0.6 * math.sin(x * 1.9 + seed) * math.cos(y * 1.7 - seed)
                    + 0.4 * math.sin((x + y) * 2.8 + seed * 2.1)
                )
            zt = z_base + thickness + peak_round + edge_droop + puff
            zb = z_base + peak_round * 0.4
            top_row.append(bm.verts.new((x, y, zt)))
            bot_row.append(bm.verts.new((x, y, zb)))
        top_grid.append(top_row)
        bot_grid.append(bot_row)

    for iy in range(ny):
        for ix in range(nx):
            bm.faces.new((top_grid[iy][ix], top_grid[iy][ix + 1], top_grid[iy + 1][ix + 1], top_grid[iy + 1][ix]))
            bm.faces.new((bot_grid[iy][ix], bot_grid[iy + 1][ix], bot_grid[iy + 1][ix + 1], bot_grid[iy][ix + 1]))
    # Stitch perimeter sides
    for ix in range(nx):
        bm.faces.new((bot_grid[0][ix], bot_grid[0][ix + 1], top_grid[0][ix + 1], top_grid[0][ix]))
        bm.faces.new((top_grid[ny][ix], top_grid[ny][ix + 1], bot_grid[ny][ix + 1], bot_grid[ny][ix]))
    for iy in range(ny):
        bm.faces.new((top_grid[iy][0], top_grid[iy + 1][0], bot_grid[iy + 1][0], bot_grid[iy][0]))
        bm.faces.new((bot_grid[iy][nx], bot_grid[iy + 1][nx], top_grid[iy + 1][nx], top_grid[iy][nx]))

    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, smooth=False, parent=parent)


def add_gable_wall(name, width, depth, ridge_h, loc=(0, 0, 0), rot=(0, 0, 0),
                   mat="log_warm", parent=None):
    """Triangular attic gable fill under a pitched roof."""
    hw, hd = width * 0.5, depth * 0.5
    bm = bmesh.new()
    v0 = bm.verts.new((-hw, -hd, 0))
    v1 = bm.verts.new((hw, -hd, 0))
    v2 = bm.verts.new((0, -hd, ridge_h))
    v3 = bm.verts.new((-hw, hd, 0))
    v4 = bm.verts.new((hw, hd, 0))
    v5 = bm.verts.new((0, hd, ridge_h))
    bm.faces.new((v0, v1, v2))
    bm.faces.new((v4, v3, v5))
    bm.faces.new((v0, v3, v4, v1))
    bm.faces.new((v1, v4, v5, v2))
    bm.faces.new((v2, v5, v3, v0))
    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, smooth=False, parent=parent)


def add_tube_curve(name, points, radius=0.05, bevel_res=3, mat="iron_dark",
                   closed=False, loc=(0, 0, 0), rot=(0, 0, 0), parent=None):
    """Creates a smooth extruded 3D tube along control points and converts to mesh."""
    curve_data = bpy.data.curves.new(name + "_crv", "CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = radius
    curve_data.bevel_resolution = bevel_res
    curve_data.use_fill_caps = True
    spline = curve_data.splines.new("POLY")
    spline.points.add(len(points) - 1)
    for i, p in enumerate(points):
        spline.points[i].co = (p[0], p[1], p[2], 1.0)
    spline.use_cyclic_u = closed
    cobj = bpy.data.objects.new(name, curve_data)
    cobj.location = Vector(loc)
    cobj.rotation_euler = Euler(rot)
    link_obj(cobj, parent)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = cobj.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(eval_obj)
    mesh.materials.append(get_mat(mat))
    bpy.data.objects.remove(cobj, do_unlink=True)
    bpy.data.curves.remove(curve_data)
    mobj = bpy.data.objects.new(name, mesh)
    mobj.location = Vector(loc)
    mobj.rotation_euler = Euler(rot)
    return link_obj(mobj, parent)


def add_extruded_poly(name, pts_2d, depth, loc=(0, 0, 0), rot=(0, 0, 0),
                      mat="festive_red", bevel=0.025, smooth=False, parent=None):
    """Extrudes a 2D polygon along Z (centered around 0) with optional bevel."""
    bm = bmesh.new()
    bot = [bm.verts.new((x, y, -depth * 0.5)) for (x, y) in pts_2d]
    top = [bm.verts.new((x, y, depth * 0.5)) for (x, y) in pts_2d]
    bm.faces.new(list(reversed(bot)))
    bm.faces.new(top)
    n = len(pts_2d)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    if bevel > 0:
        bmesh.ops.bevel(
            bm, geom=list(bm.edges), offset=min(bevel, depth * 0.3),
            segments=1, affect="EDGES", clamp_overlap=True
        )
    return finish_bmesh(bm, name, mat, loc=loc, rot=rot, smooth=smooth, parent=parent)


# ---------------------------------------------------------------------------
# Signature Shared Props (Sculpted, Beveled, Non-Slop!)
# ---------------------------------------------------------------------------

def add_diorama_base(size=10.0, snow_h=0.38, earth_h=0.78, style="snow",
                     recess_pond=False, parent=None):
    """
    Chamfered isometric earth-and-snow island named 'DIORAMA_BASE' so Aphrodite can
    hide it cleanly when grounding scenes directly into the snowy moonlit landscape.
    Top surface sits at Z = 0.0.
    """
    base = make_empty("DIORAMA_BASE", (0, 0, 0), parent=parent)
    hs = size * 0.5
    chamfer = 0.72

    def oct_pts(r, c):
        return [
            (-r + c, -r), (r - c, -r),
            (r, -r + c), (r, r - c),
            (r - c, r), (-r + c, r),
            (-r, r - c), (-r, -r + c),
        ]

    # Lower earth plinth (slightly tapered downward like a miniature diorama slice)
    bm = bmesh.new()
    top_p = oct_pts(hs - 0.08, chamfer)
    bot_p = oct_pts(hs - 0.34, chamfer * 0.85)
    z_top = -snow_h + 0.04
    z_bot = -(snow_h + earth_h)
    tv = [bm.verts.new((x, y, z_top)) for x, y in top_p]
    bv = [bm.verts.new((x, y, z_bot)) for x, y in bot_p]
    bm.faces.new(tv)
    bm.faces.new(list(reversed(bv)))
    for i in range(len(tv)):
        ni = (i + 1) % len(tv)
        bm.faces.new((bv[i], bv[ni], tv[ni], tv[i]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.07, segments=2, affect="EDGES", clamp_overlap=True)
    finish_bmesh(bm, "base_earth", "earth", parent=base)

    # Dark lower rim band for crisp miniature craft look
    bm2 = bmesh.new()
    mid_p = oct_pts(hs - 0.24, chamfer * 0.9)
    z_mid = z_bot + 0.24
    mv = [bm2.verts.new((x, y, z_mid)) for x, y in mid_p]
    bv2 = [bm2.verts.new((x, y, z_bot - 0.02)) for x, y in bot_p]
    bm2.faces.new(mv)
    bm2.faces.new(list(reversed(bv2)))
    for i in range(len(mv)):
        ni = (i + 1) % len(mv)
        bm2.faces.new((bv2[i], bv2[ni], mv[ni], mv[i]))
    finish_bmesh(bm2, "base_earth_rim", "earth_dark", parent=base)

    if style == "snow":
        # Thick puffy overhanging snow blanket on top
        bm3 = bmesh.new()
        sp_top = oct_pts(hs + 0.05, chamfer)
        sp_bot = oct_pts(hs + 0.02, chamfer)
        tv3 = [bm3.verts.new((x, y, 0.0)) for x, y in sp_top]
        bv3 = [bm3.verts.new((x, y, -snow_h)) for x, y in sp_bot]
        bm3.faces.new(tv3)
        bm3.faces.new(list(reversed(bv3)))
        for i in range(len(tv3)):
            ni = (i + 1) % len(tv3)
            bm3.faces.new((bv3[i], bv3[ni], tv3[ni], tv3[i]))
        bmesh.ops.bevel(bm3, geom=list(bm3.edges), offset=0.11, segments=2, affect="EDGES", clamp_overlap=True)
        finish_bmesh(bm3, "base_snow", "snow", parent=base)
    elif style == "wood":
        bm3 = bmesh.new()
        sp_top = oct_pts(hs + 0.02, chamfer * 0.5)
        tv3 = [bm3.verts.new((x, y, 0.0)) for x, y in sp_top]
        bv3 = [bm3.verts.new((x, y, -snow_h)) for x, y in sp_top]
        bm3.faces.new(tv3)
        bm3.faces.new(list(reversed(bv3)))
        for i in range(len(tv3)):
            ni = (i + 1) % len(tv3)
            bm3.faces.new((bv3[i], bv3[ni], tv3[ni], tv3[i]))
        bmesh.ops.bevel(bm3, geom=list(bm3.edges), offset=0.06, segments=2, affect="EDGES", clamp_overlap=True)
        finish_bmesh(bm3, "base_wood_deck", "log_dark", parent=base)

    return base


def add_sculpted_pine(name, loc=(0, 0, 0), scale=1.0, seed=1, parent=None):
    """
    Rich stylized low-poly evergreen with scalloped 8-lobe bough tiers,
    drooping white snow frosting on every tier, and tapered bark trunk.
    """
    g = make_empty(name, loc, parent=parent)
    rng = random.Random(seed)
    yaw = rng.uniform(0, math.tau)
    g.rotation_euler = Euler((0, 0, yaw))
    g.scale = Vector((scale, scale, scale))

    # Tapered bark trunk
    add_cylinder(f"{name}_trunk", 0.22, 0.13, 0.72, segs=8, loc=(0, 0, 0.34), mat="bark", bevel=0.02, parent=g)

    tiers = [
        # (z_bot, height, r_bot, r_top, lobes, mat)
        (0.55, 0.98, 1.02, 0.34, 8, "pine_dark"),
        (1.18, 0.92, 0.82, 0.26, 8, "pine_mid"),
        (1.78, 0.82, 0.60, 0.16, 7, "pine_mid"),
        (2.30, 0.72, 0.38, 0.02, 7, "pine_bright"),
    ]
    for idx, (zb, h, rb, rt, lobes, mat_name) in enumerate(tiers):
        segs = lobes * 2
        bm = bmesh.new()
        bot_ring = []
        mid_ring = []
        top_ring = []
        for i in range(segs):
            a = (i / segs) * math.tau + idx * 0.35
            is_tip = (i % 2 == 0)
            lobe_r = rb * (1.08 if is_tip else 0.80)
            droop = -0.10 if is_tip else 0.03
            bot_ring.append(bm.verts.new((math.cos(a) * lobe_r, math.sin(a) * lobe_r, zb + droop)))
            mr = (rb * 0.56 + rt * 0.44) * (1.03 if is_tip else 0.92)
            mid_ring.append(bm.verts.new((math.cos(a) * mr, math.sin(a) * mr, zb + h * 0.54)))
            top_ring.append(bm.verts.new((math.cos(a) * rt, math.sin(a) * rt, zb + h)))
        bot_center = bm.verts.new((0, 0, zb + 0.08))
        top_center = bm.verts.new((0, 0, zb + h + (0.06 if idx == 3 else 0.0)))
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((bot_ring[i], bot_ring[ni], mid_ring[ni], mid_ring[i]))
            bm.faces.new((mid_ring[i], mid_ring[ni], top_ring[ni], top_ring[i]))
            bm.faces.new((bot_center, bot_ring[ni], bot_ring[i]))
            if rt > 0.03:
                bm.faces.new((top_center, top_ring[i], top_ring[ni]))
        finish_bmesh(bm, f"{name}_tier{idx}", mat_name, parent=g)

        # Crisp snow frosting dusting the upper 35% of each tier so lush evergreen boughs stay dominant!
        sbm = bmesh.new()
        s_bot = []
        s_top = []
        snow_z0 = zb + h * (0.56 if idx < 3 else 0.42)
        snow_r0 = (rb * 0.46 + rt * 0.54) if idx < 3 else rb * 0.62
        for i in range(segs):
            a = (i / segs) * math.tau + idx * 0.35
            is_tip = (i % 2 == 0)
            sr = snow_r0 * (1.14 if is_tip else 0.90)
            sdroop = -0.05 if is_tip else 0.04
            s_bot.append(sbm.verts.new((math.cos(a) * sr, math.sin(a) * sr, snow_z0 + sdroop)))
            st = max(0.02, rt * 1.14)
            s_top.append(sbm.verts.new((math.cos(a) * st, math.sin(a) * st, zb + h + 0.05)))
        sc_top = sbm.verts.new((0, 0, zb + h + (0.10 if idx == 3 else 0.06)))
        sc_bot = sbm.verts.new((0, 0, snow_z0 + 0.04))
        for i in range(segs):
            ni = (i + 1) % segs
            sbm.faces.new((s_bot[i], s_bot[ni], s_top[ni], s_top[i]))
            sbm.faces.new((sc_top, s_top[i], s_top[ni]))
            sbm.faces.new((sc_bot, s_bot[ni], s_bot[i]))
        finish_bmesh(sbm, f"{name}_snow{idx}", "snow", parent=g)

    return g


def add_wooden_fence(name, p0, p1, posts=3, height=0.68, mat="timber_plank",
                     snow_caps=True, parent=None):
    v0 = Vector((p0[0], p0[1], 0.0))
    v1 = Vector((p1[0], p1[1], 0.0))
    diff = v1 - v0
    length = diff.length
    angle = math.atan2(diff.y, diff.x)
    g = make_empty(name, (v0.x, v0.y, 0.0), (0, 0, angle), parent=parent)

    for i in range(posts):
        t = i / max(1, posts - 1)
        x = t * length
        add_box(f"{name}_p{i}", (0.13, 0.13, height), loc=(x, 0, height * 0.5),
                mat=mat, bevel=0.02, segs=1, parent=g)
        if snow_caps:
            add_ico(f"{name}_ps{i}", 0.095, subdiv=1, loc=(x, 0, height + 0.03),
                    scale=(1.1, 1.1, 0.55), mat="snow", seed=i + 3, parent=g)

    # Two beveled horizontal rails
    for r_i, rz in enumerate((height * 0.34, height * 0.72)):
        add_box(f"{name}_r{r_i}", (length + 0.08, 0.065, 0.095), loc=(length * 0.5, 0.055, rz),
                mat="timber_honey" if r_i == 1 else mat, bevel=0.015, segs=1, parent=g)
    return g


def add_gift_box(name, size=(0.55, 0.55, 0.52), loc=(0, 0, 0), rot_z=0.0,
                 mat_box="festive_red", mat_ribbon="festive_gold", parent=None):
    w, d, h = size
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    # Main body
    add_box(f"{name}_body", (w, d, h * 0.84), loc=(0, 0, h * 0.42),
            mat=mat_box, bevel=0.03, segs=2, parent=g)
    # Slight overhanging lid
    add_box(f"{name}_lid", (w + 0.05, d + 0.05, h * 0.22), loc=(0, 0, h * 0.89),
            mat=mat_box, bevel=0.025, segs=2, parent=g)
    # Crossed ribbons
    rw = min(w, d) * 0.19
    add_box(f"{name}_rx", (w + 0.075, rw, h + 0.03), loc=(0, 0, h * 0.51),
            mat=mat_ribbon, bevel=0.01, segs=1, parent=g)
    add_box(f"{name}_ry", (rw, d + 0.075, h + 0.03), loc=(0, 0, h * 0.51),
            mat=mat_ribbon, bevel=0.01, segs=1, parent=g)
    # Sculpted 2-loop ribbon bow
    for side in (-1, 1):
        add_torus(f"{name}_bow{side}", rw * 0.85, rw * 0.32, maj_segs=10, min_segs=6,
                  loc=(side * rw * 0.72, 0, h + rw * 0.45),
                  rot=(math.radians(90), side * math.radians(24), 0),
                  scale=(1.1, 0.75, 1.0), mat=mat_ribbon, parent=g)
    add_sphere(f"{name}_knot", rw * 0.42, segs=8, rings=6, loc=(0, 0, h + rw * 0.3), mat=mat_ribbon, parent=g)
    return g


def add_lantern_post(name, loc=(0, 0, 0), height=2.05, scale=1.0, parent=None):
    g = make_empty(name, loc, parent=parent)
    g.scale = Vector((scale, scale, scale))
    add_cylinder(f"{name}_foot", 0.20, 0.13, 0.22, segs=8, loc=(0, 0, 0.11), mat="iron_dark", bevel=0.02, parent=g)
    add_cylinder(f"{name}_pole", 0.075, 0.055, height - 0.55, segs=8, loc=(0, 0, 0.22 + (height - 0.55) * 0.5), mat="iron_dark", bevel=0.01, parent=g)
    ly = height - 0.34
    add_cylinder(f"{name}_collar", 0.14, 0.17, 0.08, segs=6, loc=(0, 0, ly), mat="iron_dark", bevel=0.01, parent=g)
    # Glowing amber glass lantern core (tapered hexagonal prism)
    add_cylinder(f"{name}_glass", 0.11, 0.15, 0.32, segs=6, loc=(0, 0, ly + 0.20), mat="lantern_glow", bevel=0.01, parent=g)
    # 4 corner iron struts
    for i in range(4):
        a = i * math.pi * 0.5 + math.pi * 0.25
        add_box(f"{name}_s{i}", (0.026, 0.026, 0.34),
                loc=(math.cos(a) * 0.145, math.sin(a) * 0.145, ly + 0.20),
                mat="iron_dark", bevel=0.004, segs=1, parent=g)
    # Cap + finial + snow tuft
    add_cylinder(f"{name}_cap", 0.24, 0.04, 0.18, segs=6, loc=(0, 0, ly + 0.44), mat="iron_dark", bevel=0.01, parent=g)
    add_sphere(f"{name}_fin", 0.045, segs=8, rings=6, loc=(0, 0, ly + 0.56), mat="brass", parent=g)
    add_ico(f"{name}_snow", 0.13, subdiv=1, loc=(0, 0, ly + 0.50), scale=(1.1, 1.1, 0.48), mat="snow", seed=7, parent=g)
    return g


def add_ground_lantern(name, loc=(0, 0, 0), scale=1.0, parent=None):
    g = make_empty(name, loc, parent=parent)
    g.scale = Vector((scale, scale, scale))
    add_box(f"{name}_b", (0.34, 0.34, 0.08), loc=(0, 0, 0.04), mat="iron_dark", bevel=0.015, segs=1, parent=g)
    add_box(f"{name}_gl", (0.24, 0.24, 0.32), loc=(0, 0, 0.24), mat="lantern_glow", bevel=0.01, segs=1, parent=g)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(f"{name}_p{sx}{sy}", (0.032, 0.032, 0.34), loc=(sx * 0.135, sy * 0.135, 0.24), mat="iron_dark", bevel=0.005, segs=1, parent=g)
    add_cylinder(f"{name}_cap", 0.27, 0.06, 0.14, segs=4, loc=(0, 0, 0.47), rot=(0, 0, math.pi * 0.25), mat="iron_dark", bevel=0.01, parent=g)
    add_torus(f"{name}_ring", 0.065, 0.016, maj_segs=10, min_segs=6, loc=(0, 0, 0.58), rot=(math.pi * 0.5, 0, 0), mat="brass", parent=g)
    return g


def add_wreath(name, loc=(0, 0, 0), rot=(0, 0, 0), radius=0.34, parent=None):
    g = make_empty(name, loc, rot, parent=parent)
    add_torus(f"{name}_ring", radius, radius * 0.30, maj_segs=16, min_segs=7,
              mat="wreath_green", bumpy=0.22, seed=11, parent=g)
    # Red bow at top/bottom
    add_box(f"{name}_bow", (radius * 0.55, radius * 0.18, radius * 0.22),
            loc=(0, -radius * 0.18, -radius * 0.92), mat="festive_red", bevel=0.02, segs=1, parent=g)
    for s in (-1, 1):
        add_box(f"{name}_tail{s}", (radius * 0.16, radius * 0.12, radius * 0.36),
                loc=(s * radius * 0.14, -radius * 0.16, -radius * 1.12),
                rot=(0, s * 0.22, 0), mat="festive_red", bevel=0.015, segs=1, parent=g)
    # 6 festive berries
    for i in range(6):
        a = (i / 6) * math.tau + 0.3
        add_sphere(f"{name}_b{i}", radius * 0.11, segs=6, rings=5,
                   loc=(math.cos(a) * radius, -radius * 0.26, math.sin(a) * radius),
                   mat="festive_red" if i % 2 == 0 else "festive_gold", parent=g)
    return g


def add_multipane_window(name, w, h, loc=(0, 0, 0), rot=(0, 0, 0),
                         mat_frame="log_dark", mat_glow="window_glow",
                         snow_sill=True, cols=2, rows=2, shutters=False, parent=None):
    """Window facing -Y (front in Blender -> +Z in Three.js)."""
    g = make_empty(name, loc, rot, parent=parent)
    # Warm glowing recessed pane
    add_box(f"{name}_pane", (w - 0.08, 0.05, h - 0.08), loc=(0, 0.01, 0),
            mat=mat_glow, bevel=0.005, segs=1, parent=g)
    # Outer frame
    ft = 0.065
    fd = 0.11
    add_box(f"{name}_ft", (w + 0.04, fd, ft), loc=(0, -0.02, h * 0.5), mat=mat_frame, bevel=0.01, segs=1, parent=g)
    add_box(f"{name}_fb", (w + 0.12, fd + 0.06, ft * 1.1), loc=(0, -0.04, -h * 0.5), mat=mat_frame, bevel=0.015, segs=1, parent=g)
    add_box(f"{name}_fl", (ft, fd, h), loc=(-w * 0.5, -0.02, 0), mat=mat_frame, bevel=0.01, segs=1, parent=g)
    add_box(f"{name}_fr", (ft, fd, h), loc=(w * 0.5, -0.02, 0), mat=mat_frame, bevel=0.01, segs=1, parent=g)
    # Inner mullions
    for c in range(1, cols):
        mx = -w * 0.5 + (c / cols) * w
        add_box(f"{name}_mc{c}", (0.04, 0.075, h - 0.06), loc=(mx, -0.015, 0), mat=mat_frame, bevel=0.006, segs=1, parent=g)
    for r in range(1, rows):
        mz = -h * 0.5 + (r / rows) * h
        add_box(f"{name}_mr{r}", (w - 0.06, 0.075, 0.04), loc=(0, -0.015, mz), mat=mat_frame, bevel=0.006, segs=1, parent=g)
    if snow_sill:
        add_ico(f"{name}_sill", 0.10, subdiv=1, loc=(0, -0.08, -h * 0.5 + 0.055),
                scale=(w * 5.1, 0.75, 0.52), mat="snow", seed=int(abs(loc[0] * 17 + loc[1] * 13)) + 2, parent=g)
    if shutters:
        for side in (-1, 1):
            add_box(f"{name}_sh{side}", (w * 0.36, 0.05, h * 0.96),
                    loc=(side * (w * 0.5 + w * 0.21), -0.04, 0),
                    rot=(0, 0, side * -0.18), mat="festive_red", bevel=0.012, segs=1, parent=g)
    return g


def add_stone_chimney(name, w=0.72, d=0.72, h=1.8, loc=(0, 0, 0), rot=(0, 0, 0),
                      snow_cap=True, parent=None):
    g = make_empty(name, loc, rot, parent=parent)
    # Tapered mortar core
    add_box(f"{name}_core", (w, d, h), loc=(0, 0, h * 0.5), mat="stone_mortar", bevel=0.03, segs=1, parent=g)
    # Staggered protruding beveled cobblestones on all 4 faces
    rng = random.Random(int(abs(loc[0] * 31 + loc[1] * 19 + 7)))
    rows = max(3, int(h / 0.26))
    row_h = h / rows
    for r in range(rows):
        zc = (r + 0.5) * row_h
        for face in range(4):
            n_st = 2
            for s in range(n_st):
                off = ((s + 0.5) / n_st - 0.5) * (w if face < 2 else d) * 0.92 + (0.06 if r % 2 else -0.06)
                sw = (w if face < 2 else d) * 0.44
                sh = row_h * 0.82
                st_mat = rng.choice(("stone_warm", "cobble_light", "cobble_mid"))
                if face == 0:
                    pos = (off, -d * 0.5 - 0.02, zc); sz = (sw, 0.09, sh)
                elif face == 1:
                    pos = (off, d * 0.5 + 0.02, zc); sz = (sw, 0.09, sh)
                elif face == 2:
                    pos = (-w * 0.5 - 0.02, off, zc); sz = (0.09, sw, sh)
                else:
                    pos = (w * 0.5 + 0.02, off, zc); sz = (0.09, sw, sh)
                add_box(f"{name}_st_{r}_{face}_{s}", sz, loc=pos, mat=st_mat, bevel=0.018, segs=1, parent=g)
    # Crown rim
    add_box(f"{name}_rim", (w + 0.18, d + 0.18, 0.14), loc=(0, 0, h + 0.06), mat="cobble_light", bevel=0.025, segs=1, parent=g)
    add_box(f"{name}_flue", (w * 0.52, d * 0.52, 0.08), loc=(0, 0, h + 0.11), mat="iron_dark", bevel=0.01, segs=1, parent=g)
    if snow_cap:
        for sx in (-1, 1):
            add_ico(f"{name}_sn{sx}", 0.17, subdiv=1, loc=(sx * w * 0.34, 0, h + 0.16),
                    scale=(1.2, 2.2, 0.55), mat="snow", seed=sx + 9, parent=g)
    return g


def add_rising_smoke(name, loc=(0, 0, 0), scale=1.0, drift=(0.15, 0.12), parent=None):
    """4 billowing sculpted low-poly smoke clouds named ANIM_SMOKE_0..3."""
    g = make_empty(name, loc, parent=parent)
    for i in range(4):
        frac = i / 3.0
        r = (0.20 + frac * 0.20) * scale
        px = drift[0] * i * 0.85 * scale
        py = drift[1] * i * 0.65 * scale
        pz = (0.22 + i * 0.44) * scale
        add_ico(f"ANIM_SMOKE_{i}", r, subdiv=2, loc=(px, py, pz),
                scale=(1.15, 1.0, 0.92), mat="smoke", displace=0.18, seed=101 + i * 7, parent=g)
    return g


def add_firewood_pile(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0, parent=None):
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))
    rows = [(0.11, 4), (0.29, 3), (0.46, 2)]
    idx = 0
    for zc, count in rows:
        for i in range(count):
            y = (i - (count - 1) * 0.5) * 0.21
            add_cylinder(f"{name}_l{idx}", 0.095, 0.09, 0.78, segs=7,
                         loc=(0, y, zc), rot=(0, math.pi * 0.5, 0),
                         mat="log_warm" if idx % 2 == 0 else "log_mid", bevel=0.015, parent=g)
            # Light cut ends
            for sx in (-1, 1):
                add_cylinder(f"{name}_e{idx}_{sx}", 0.072, 0.072, 0.02, segs=7,
                             loc=(sx * 0.395, y, zc), rot=(0, math.pi * 0.5, 0),
                             mat="log_cut", bevel=0.0, parent=g)
            idx += 1
    # Snow tuft on top logs
    add_ico(f"{name}_sn", 0.16, subdiv=1, loc=(0, 0, 0.58), scale=(2.1, 1.1, 0.45), mat="snow", seed=23, parent=g)
    return g


def add_campfire_flames(name, loc=(0, 0, 0), scale=1.0, parent=None):
    """Sculpted layered glowing teardrop flame tongues named ANIM_FLAME_0..2."""
    g = make_empty(name, loc, parent=parent)
    g.scale = Vector((scale, scale, scale))
    specs = [
        ("ANIM_FLAME_0", (0.0, 0.0, 0.0),    (0.24, 0.24, 0.62), "fire_outer",  0.14),
        ("ANIM_FLAME_1", (-0.15, 0.06, 0.0), (0.16, 0.16, 0.44), "fire_outer", -0.28),
        ("ANIM_FLAME_2", (0.12, -0.05, 0.0), (0.15, 0.15, 0.46), "fire_core",   0.22),
    ]
    for fname, floc, fscale, fmat, tilt in specs:
        bm = bmesh.new()
        rings = 6
        segs = 8
        ring_v = []
        for ri in range(rings):
            t = ri / (rings - 1)  # 0..1
            # Teardrop bulge: plump lower belly tapering gracefully into flicked flame tip
            rad = math.sin(t * math.pi) ** 0.72 * (1.0 - 0.35 * t)
            rad = max(0.02, rad)
            cx = tilt * (t ** 1.6) * 0.28
            cy = -tilt * (t ** 1.8) * 0.12
            z = t * fscale[2]
            row = []
            for si in range(segs):
                a = (si / segs) * math.tau
                row.append(bm.verts.new((cx + math.cos(a) * fscale[0] * rad,
                                         cy + math.sin(a) * fscale[1] * rad, z)))
            ring_v.append(row)
        bot_c = bm.verts.new((0, 0, 0))
        top_c = bm.verts.new((tilt * 0.30, -tilt * 0.14, fscale[2] * 1.04))
        for si in range(segs):
            nsi = (si + 1) % segs
            bm.faces.new((bot_c, ring_v[0][nsi], ring_v[0][si]))
            bm.faces.new((top_c, ring_v[-1][si], ring_v[-1][nsi]))
            for ri in range(rings - 1):
                bm.faces.new((ring_v[ri][si], ring_v[ri][nsi], ring_v[ri + 1][nsi], ring_v[ri + 1][si]))
        finish_bmesh(bm, fname, fmat, loc=floc, parent=g)
    return g


def add_string_lights(name, p0, p1, sag=0.35, bulbs=6, bulb_r=0.055, parent=None):
    v0 = Vector(p0)
    v1 = Vector(p1)
    pts = []
    steps = 12
    for i in range(steps + 1):
        t = i / steps
        p = v0.lerp(v1, t)
        p.z -= sag * 4.0 * t * (1.0 - t)
        pts.append(p)
    g = make_empty(name, (0, 0, 0), parent=parent)
    add_tube_curve(f"{name}_wire", pts, radius=0.014, bevel_res=2, mat="iron_dark", parent=g)
    for i in range(1, bulbs + 1):
        t = i / (bulbs + 1)
        p = v0.lerp(v1, t)
        p.z -= sag * 4.0 * t * (1.0 - t) + bulb_r * 1.15
        add_sphere(f"{name}_b{i}", bulb_r, segs=8, rings=6, loc=p, scale=(0.85, 0.85, 1.25), mat="bulb_glow", parent=g)
    return g


def add_christmas_tree(name, loc=(0, 0, 0), scale=1.0, with_star=True, parent=None):
    """Grand decorated low-poly Christmas tree with garland, baubles & glowing star."""
    g = make_empty(name, loc, parent=parent)
    g.scale = Vector((scale, scale, scale))
    add_cylinder(f"{name}_trunk", 0.30, 0.22, 0.78, segs=8, loc=(0, 0, 0.38), mat="bark", bevel=0.02, parent=g)

    tiers = [
        (0.62, 1.35, 1.55, 0.56, 10, "pine_dark"),
        (1.48, 1.25, 1.25, 0.42, 10, "pine_mid"),
        (2.30, 1.15, 0.94, 0.26, 9,  "pine_mid"),
        (3.08, 1.02, 0.62, 0.04, 8,  "pine_bright"),
    ]
    for idx, (zb, h, rb, rt, lobes, mat_name) in enumerate(tiers):
        segs = lobes * 2
        bm = bmesh.new()
        br, mr, tr = [], [], []
        for i in range(segs):
            a = (i / segs) * math.tau + idx * 0.31
            tip = (i % 2 == 0)
            r1 = rb * (1.08 if tip else 0.83)
            dz = -0.10 if tip else 0.02
            br.append(bm.verts.new((math.cos(a) * r1, math.sin(a) * r1, zb + dz)))
            rm = (rb * 0.55 + rt * 0.45) * (1.03 if tip else 0.92)
            mr.append(bm.verts.new((math.cos(a) * rm, math.sin(a) * rm, zb + h * 0.52)))
            tr.append(bm.verts.new((math.cos(a) * rt, math.sin(a) * rt, zb + h)))
        bc = bm.verts.new((0, 0, zb + 0.1))
        tc = bm.verts.new((0, 0, zb + h + 0.05))
        for i in range(segs):
            ni = (i + 1) % segs
            bm.faces.new((br[i], br[ni], mr[ni], mr[i]))
            bm.faces.new((mr[i], mr[ni], tr[ni], tr[i]))
            bm.faces.new((bc, br[ni], br[i]))
            bm.faces.new((tc, tr[i], tr[ni]))
        finish_bmesh(bm, f"{name}_tier{idx}", mat_name, parent=g)

        # Glowing warm lights & colorful baubles tucked around each tier
        n_orn = 8 - idx
        orn_mats = ("festive_red", "festive_gold", "bulb_glow", "festive_blue", "festive_red", "bulb_glow")
        for k in range(n_orn):
            a = (k / n_orn) * math.tau + idx * 0.72
            frac = 0.25 + (k % 2) * 0.35
            r = rb * (1.0 - frac) + rt * frac + 0.03
            z = zb + h * frac
            om = orn_mats[(k + idx) % len(orn_mats)]
            rad = 0.095 if om != "bulb_glow" else 0.072
            add_sphere(f"{name}_o{idx}_{k}", rad, segs=8, rings=6,
                       loc=(math.cos(a) * r, math.sin(a) * r, z), mat=om, parent=g)

    # Spiral golden garland ribbon wrapping the tree
    gar_pts = []
    for i in range(38):
        t = i / 37.0
        a = t * math.tau * 3.1
        z = 0.82 + t * 2.95
        r = 1.48 * (1.0 - t * 0.78) + 0.05 * math.sin(t * 28.0)
        gar_pts.append((math.cos(a) * r, math.sin(a) * r, z))
    add_tube_curve(f"{name}_garland", gar_pts, radius=0.042, bevel_res=2, mat="festive_gold", parent=g)

    if with_star:
        # Sculpted 5-pointed 3D star topper
        star_pts = []
        for i in range(10):
            a = math.pi * 0.5 + i * math.pi / 5.0
            r = 0.38 if i % 2 == 0 else 0.16
            star_pts.append((math.cos(a) * r, math.sin(a) * r))
        add_extruded_poly("ANIM_STAR_TOPPER", star_pts, 0.12,
                          loc=(0, 0, 4.32), rot=(math.pi * 0.5, 0, 0),
                          mat="star_glow", bevel=0.025, parent=g)
    return g


def add_reindeer(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0, pose="stride",
                 harness=False, parent=None):
    """
    Sculpted stylized low-poly stag with arched neck, tapered snout, ears,
    articulated 4 legs with hooves, fluffy tail, and multi-tine branching antlers!
    Faces +X locally.
    """
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))

    # Torso (slightly barrel-chested, smooth subdivided low-poly)
    add_ico(f"{name}_body", 0.34, subdiv=2, loc=(0.0, 0.0, 0.96),
            scale=(1.72, 0.78, 0.88), mat="reindeer_fur", smooth=False, parent=g)
    # Warm lighter chest & belly tuft
    add_ico(f"{name}_chest", 0.25, subdiv=1, loc=(0.38, 0.0, 0.94),
            scale=(0.88, 0.86, 0.96), mat="reindeer_light", parent=g)
    # Arched neck
    add_cylinder(f"{name}_neck", 0.19, 0.13, 0.56, segs=8,
                 loc=(0.48, 0.0, 1.24), rot=(0, math.radians(24), 0),
                 mat="reindeer_fur", bevel=0.02, parent=g)
    # Sculpted head + tapered muzzle
    add_ico(f"{name}_head", 0.16, subdiv=2, loc=(0.64, 0.0, 1.50),
            scale=(1.22, 0.84, 0.90), mat="reindeer_fur", parent=g)
    add_cylinder(f"{name}_snout", 0.11, 0.068, 0.26, segs=8,
                 loc=(0.84, 0.0, 1.44), rot=(0, math.radians(98), 0),
                 mat="reindeer_light", bevel=0.015, parent=g)
    add_sphere(f"{name}_nose", 0.048, segs=8, rings=6, loc=(0.97, 0.0, 1.43),
               mat="festive_red" if harness else "hoof", parent=g)
    # Eyes
    for sy in (-1, 1):
        add_sphere(f"{name}_eye{sy}", 0.028, segs=6, rings=5,
                   loc=(0.74, sy * 0.12, 1.53), mat="hoof", parent=g)
    # Pointed ears
    for sy in (-1, 1):
        add_cylinder(f"{name}_ear{sy}", 0.052, 0.012, 0.17, segs=6,
                     loc=(0.56, sy * 0.14, 1.63), rot=(sy * 0.65, -0.35, 0),
                     mat="reindeer_fur", bevel=0.005, parent=g)
    # Fluffy tail
    add_ico(f"{name}_tail", 0.10, subdiv=1, loc=(-0.56, 0.0, 1.04),
            scale=(1.25, 0.72, 0.85), mat="reindeer_light", parent=g)

    # Multi-tine branching antlers (curved tubes!)
    for sy in (-1, 1):
        main_beam = [
            (0.62, sy * 0.08, 1.61),
            (0.56, sy * 0.22, 1.84),
            (0.64, sy * 0.34, 2.06),
            (0.76, sy * 0.32, 2.22),
        ]
        add_tube_curve(f"{name}_antM{sy}", main_beam, radius=0.026, bevel_res=2, mat="antler", parent=g)
        tine1 = [(0.59, sy * 0.20, 1.80), (0.76, sy * 0.24, 1.94)]
        add_tube_curve(f"{name}_antT1{sy}", tine1, radius=0.019, bevel_res=2, mat="antler", parent=g)
        tine2 = [(0.63, sy * 0.32, 2.00), (0.80, sy * 0.42, 2.09)]
        add_tube_curve(f"{name}_antT2{sy}", tine2, radius=0.018, bevel_res=2, mat="antler", parent=g)
        tine3 = [(0.60, sy * 0.27, 1.92), (0.50, sy * 0.34, 2.06)]
        add_tube_curve(f"{name}_antT3{sy}", tine3, radius=0.016, bevel_res=2, mat="antler", parent=g)

    # 4 Articulated Legs (upper + lower + hoof)
    leg_cfg = [
        ("fl",  0.34,  0.15,  0.24 if pose == "stride" else  0.04, -0.30 if pose == "stride" else -0.02),
        ("fr",  0.34, -0.15, -0.22 if pose == "stride" else -0.04,  0.12 if pose == "stride" else  0.02),
        ("bl", -0.36,  0.15, -0.24 if pose == "stride" else -0.04,  0.18 if pose == "stride" else  0.02),
        ("br", -0.36, -0.15,  0.22 if pose == "stride" else  0.04, -0.16 if pose == "stride" else -0.02),
    ]
    for lname, lx, ly, hip_pitch, knee_pitch in leg_cfg:
        hip = make_empty(f"{name}_hip_{lname}", (lx, ly, 0.80), (0, hip_pitch, 0), parent=g)
        add_cylinder(f"{name}_up_{lname}", 0.072, 0.092, 0.44, segs=7, loc=(0, 0, -0.20), mat="reindeer_fur", bevel=0.01, parent=hip)
        knee = make_empty(f"{name}_kn_{lname}", (0, 0, -0.40), (0, knee_pitch, 0), parent=hip)
        add_cylinder(f"{name}_lo_{lname}", 0.048, 0.065, 0.40, segs=7, loc=(0, 0, -0.19), mat="reindeer_fur", bevel=0.008, parent=knee)
        add_cylinder(f"{name}_hf_{lname}", 0.060, 0.048, 0.08, segs=7, loc=(0.01, 0, -0.39), mat="hoof", bevel=0.006, parent=knee)

    if harness:
        # Festive red leather collar + golden jingle bells
        add_torus(f"{name}_collar", 0.22, 0.042, maj_segs=14, min_segs=6,
                  loc=(0.44, 0.0, 1.09), rot=(0, math.radians(62), 0), mat="festive_red", parent=g)
        add_torus(f"{name}_girth", 0.30, 0.036, maj_segs=14, min_segs=6,
                  loc=(0.08, 0.0, 0.96), rot=(0, math.radians(90), 0), mat="festive_red", parent=g)
        for bi in range(4):
            a = bi * math.pi * 0.5
            add_sphere(f"{name}_bell{bi}", 0.038, segs=6, rings=5,
                       loc=(0.46, math.sin(a) * 0.23, 1.06 + math.cos(a) * 0.14), mat="festive_gold", parent=g)
    return g


def add_skater(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0, coat="coat_red",
               scarf="scarf_gold", pose=0, parent=None):
    """Charming stylized low-poly ice skater with flared winter coat, scarf, beanie & curved blades."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))
    scarf_mat = "coat_mustard" if scarf == "scarf_gold" else "festive_red"
    # Legs (one planted, one gracefully extended behind!)
    add_cylinder(f"{name}_legL", 0.062, 0.072, 0.48, segs=7, loc=(0, 0.08, 0.30), rot=(0.06, 0.08, 0), mat="coat_navy", bevel=0.01, parent=g)
    add_cylinder(f"{name}_legR", 0.062, 0.072, 0.48, segs=7, loc=(-0.16, -0.09, 0.34), rot=(-0.12, -0.48, 0), mat="coat_navy", bevel=0.01, parent=g)
    # Skate boots & silver blades
    add_box(f"{name}_bootL", (0.20, 0.10, 0.11), loc=(0.03, 0.08, 0.09), mat="hoof", bevel=0.02, segs=1, parent=g)
    add_box(f"{name}_bldL", (0.25, 0.02, 0.045), loc=(0.04, 0.08, 0.025), mat="silver_steel", bevel=0.004, segs=1, parent=g)
    add_box(f"{name}_bootR", (0.20, 0.10, 0.11), loc=(-0.28, -0.11, 0.18), rot=(0, -0.45, 0), mat="hoof", bevel=0.02, segs=1, parent=g)
    add_box(f"{name}_bldR", (0.25, 0.02, 0.045), loc=(-0.30, -0.11, 0.11), rot=(0, -0.45, 0), mat="silver_steel", bevel=0.004, segs=1, parent=g)
    # Flared winter coat torso
    add_cylinder(f"{name}_coat", 0.24, 0.15, 0.56, segs=10, loc=(0.02, 0, 0.78), rot=(0, 0.12, 0), mat=coat, bevel=0.03, parent=g)
    # Scarf + flowing scarf tail
    add_torus(f"{name}_scarf", 0.15, 0.045, maj_segs=12, min_segs=6, loc=(0.05, 0, 1.07), mat=scarf_mat, parent=g)
    add_box(f"{name}_stail", (0.28, 0.08, 0.035), loc=(-0.14, 0.08, 1.01), rot=(0.2, 0.35, 0.35), mat=scarf_mat, bevel=0.01, segs=1, parent=g)
    # Head + knit beanie + white pom-pom
    add_sphere(f"{name}_head", 0.16, segs=12, rings=8, loc=(0.06, 0, 1.24), mat="skin_peach", parent=g)
    add_sphere(f"{name}_hat", 0.172, segs=12, rings=8, loc=(0.05, 0, 1.29), scale=(1.0, 1.0, 0.82), mat=scarf_mat, parent=g)
    add_torus(f"{name}_hbrim", 0.162, 0.036, maj_segs=12, min_segs=6, loc=(0.055, 0, 1.26), mat="white_fur", parent=g)
    add_sphere(f"{name}_pom", 0.062, segs=8, rings=6, loc=(0.02, 0, 1.44), mat="white_fur", parent=g)
    # Outstretched balanced arms + mittens
    for sy in (-1, 1):
        pitch = 0.35 if (sy == 1 and pose == 0) else -0.25
        add_cylinder(f"{name}_arm{sy}", 0.052, 0.062, 0.38, segs=7,
                     loc=(0.04 + pitch * 0.18, sy * 0.27, 0.94),
                     rot=(sy * 1.15, pitch, 0), mat=coat, bevel=0.01, parent=g)
        add_sphere(f"{name}_mit{sy}", 0.058, segs=8, rings=6,
                   loc=(0.06 + pitch * 0.34, sy * 0.44, 0.88), mat="white_fur", parent=g)
    return g


# ---------------------------------------------------------------------------
# Fast Blender BVH Raycast Ambient Occlusion & Hand-Painted Vertex Shading
# ---------------------------------------------------------------------------

def _fibonacci_hemisphere(n=14):
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = (i + 0.5) / n  # 0..1 hemisphere
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))
    return dirs


_HEMI_DIRS = _fibonacci_hemisphere(14)


def bake_scene_ao(ao_radius=1.15, ao_strength=0.46):
    """
    Builds a single world-space BVHTree of all opaque non-emissive meshes in the scene,
    then bakes soft raycast Ambient Occlusion + subtle vertical warmth & upward sky bounce
    into every mesh's 'Col' color attribute. Runs in ~0.8-1.5s and exports into glTF COLOR_0!
    """
    bpy.context.view_layer.update()
    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]

    # Build combined world-space BVHTree of occluders (skip smoke & pure emissive bulbs)
    occ_bm = bmesh.new()
    for obj in mesh_objs:
        if obj.name.startswith("ANIM_SMOKE") or obj.name.startswith("ANIM_FLAME"):
            continue
        mat_names = [m.name.replace("mat_", "") for m in obj.data.materials if m]
        if any(mn in ("smoke", "bulb_glow", "fire_core", "fire_outer", "ice_pond", "ice_sheen", "water_stream") for mn in mat_names):
            continue
        tmp = bmesh.new()
        tmp.from_mesh(obj.data)
        tmp.transform(obj.matrix_world)
        v_map = {}
        for v in tmp.verts:
            v_map[v.index] = occ_bm.verts.new(v.co)
        for f in tmp.faces:
            try:
                occ_bm.faces.new([v_map[v.index] for v in f.verts])
            except ValueError:
                pass
        tmp.free()

    bmesh.ops.triangulate(occ_bm, faces=occ_bm.faces)
    bvh = BVHTree.FromBMesh(occ_bm)
    occ_bm.free()

    for obj in mesh_objs:
        mesh = obj.data
        mat_names = [m.name.replace("mat_", "") for m in mesh.materials if m]
        is_emissive = any(mn in EMISSIVE_MATS for mn in mat_names)
        is_anim = obj.name.startswith("ANIM_") or (obj.parent and obj.parent.name.startswith("ANIM_"))

        # Ensure 'Col' vertex color attribute exists (FLOAT_COLOR on CORNER domain)
        if "Col" in mesh.color_attributes:
            col_attr = mesh.color_attributes["Col"]
        else:
            col_attr = mesh.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")

        if is_emissive:
            for i in range(len(col_attr.data)):
                col_attr.data[i].color = (1.0, 1.0, 1.0, 1.0)
            continue

        mw = obj.matrix_world
        nw = mw.to_3x3().inverted_safe().transposed()
        verts = mesh.vertices
        polys = mesh.polygons
        loops = mesh.loops

        # Cache per-vertex AO for smooth meshes; per-face-corner for sharp faceted shading!
        for poly in polys:
            fn = (nw @ poly.normal).normalized()
            if fn.length < 1e-5:
                fn = Vector((0, 0, 1))
            # Orthonormal tangent frame around face normal
            up_ref = Vector((0, 0, 1)) if abs(fn.z) < 0.92 else Vector((1, 0, 0))
            tx = up_ref.cross(fn).normalized()
            ty = fn.cross(tx)

            for li in poly.loop_indices:
                v = verts[loops[li].vertex_index]
                p = mw @ v.co
                origin = p + fn * 0.025

                if is_anim:
                    # Lighter self-independent height shading on moving parts so shadows don't smear
                    occ = 0.14 * max(0.0, 1.0 - max(0.0, p.z) * 0.45)
                else:
                    hits = 0.0
                    for d in _HEMI_DIRS:
                        world_dir = tx * d.x + ty * d.y + fn * d.z
                        hit_loc, _hn, _hi, dist = bvh.ray_cast(origin, world_dir, ao_radius)
                        if hit_loc is not None:
                            # Closer occluders darken more smoothly
                            hits += (1.0 - dist / ao_radius) ** 0.75
                    occ = hits / len(_HEMI_DIRS)

                ao = max(0.46, 1.0 - occ * ao_strength)
                # Subtle studio gradient: slight warm lift on top surfaces, crisp cool crevice tone
                top_lift = 0.93 + 0.11 * max(0.0, fn.z)
                h_lift = 0.95 + 0.07 * min(1.0, max(0.0, p.z / 3.8))
                val = min(1.05, ao * top_lift * h_lift)
                r = min(1.0, val * (0.98 + 0.04 * max(0.0, fn.z)))
                g = min(1.0, val * 0.995)
                b = min(1.0, val * (1.03 - 0.03 * max(0.0, fn.z)))
                col_attr.data[li].color = (r, g, b, 1.0)


# ---------------------------------------------------------------------------
# Export (.glb) & Studio Preview Rendering (Blender 5.1 EEVEE)
# ---------------------------------------------------------------------------

def _is_under_prefix(obj, prefix: str) -> bool:
    cur = obj
    while cur is not None:
        if cur.name.startswith(prefix):
            return True
        cur = cur.parent
    return False


def _merge_mesh_group(objs, name, parent=None):
    """Merges a list of same-material mesh objects in world space, preserving Col vertex colors."""
    if not objs:
        return None
    mat = objs[0].data.materials[0] if objs[0].data.materials else None
    bm = bmesh.new()
    col_layer = bm.loops.layers.color.new("Col")

    for obj in objs:
        mw = obj.matrix_world
        src_mesh = obj.data
        src_bm = bmesh.new()
        src_bm.from_mesh(src_mesh)
        src_col = src_bm.loops.layers.color.get("Col")
        src_bm.transform(mw)

        vmap = {v.index: bm.verts.new(v.co) for v in src_bm.verts}
        for f in src_bm.faces:
            try:
                nf = bm.faces.new([vmap[v.index] for v in f.verts])
                nf.smooth = f.smooth
                if src_col is not None:
                    for sl, nl in zip(f.loops, nf.loops):
                        nl[col_layer] = sl[src_col]
                else:
                    for nl in nf.loops:
                        nl[col_layer] = (1.0, 1.0, 1.0, 1.0)
            except ValueError:
                pass
        src_bm.free()

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if mat is not None:
        mesh.materials.append(mat)
    merged = bpy.data.objects.new(name, mesh)
    link_obj(merged, parent)
    # Remove original unmerged objects
    for obj in objs:
        old_data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if old_data.users == 0:
            bpy.data.meshes.remove(old_data)
    return merged


def optimize_for_export():
    """
    Merges static meshes by material (dropping draw calls from ~200 -> ~15 per diorama!)
    while keeping DIORAMA_BASE cleanly toggleable and every ANIM_* subtree intact!
    """
    bpy.context.view_layer.update()
    root = next((o for o in bpy.data.objects if o.parent is None and o.type == "EMPTY"), None)
    base_node = bpy.data.objects.get("DIORAMA_BASE")

    static_buckets = {}
    base_buckets = {}
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            continue
        if _is_under_prefix(obj, "ANIM_"):
            continue
        mat_key = obj.data.materials[0].name if obj.data.materials else "default"
        if _is_under_prefix(obj, "DIORAMA_BASE"):
            base_buckets.setdefault(mat_key, []).append(obj)
        else:
            static_buckets.setdefault(mat_key, []).append(obj)

    for mat_key, objs in static_buckets.items():
        if len(objs) > 1:
            _merge_mesh_group(objs, f"static_{mat_key}", parent=root)
    if base_node is not None:
        for mat_key, objs in base_buckets.items():
            if len(objs) > 1:
                _merge_mesh_group(objs, f"base_{mat_key}", parent=base_node)

    # Remove now-empty helper empties (not root, not DIORAMA_BASE, not ANIM_*)
    changed = True
    while changed:
        changed = False
        for obj in list(bpy.data.objects):
            if obj.type == "EMPTY" and obj != root and obj != base_node and not _is_under_prefix(obj, "ANIM_"):
                if len(obj.children) == 0:
                    bpy.data.objects.remove(obj, do_unlink=True)
                    changed = True


def export_glb(filepath: str):
    optimize_for_export()
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_apply=True,
        export_normals=True,
        export_materials="EXPORT",
        export_vertex_color="MATERIAL",
        export_all_vertex_colors=False,
        export_lights=False,
        export_cameras=False,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORT] {filepath} ({size_kb:.1f} KB)")


def render_preview(filepath: str, res=512, cam_loc=(11.8, -11.8, 9.4), target=(0.0, 0.0, 1.35),
                   extra_lights=None, audit_sheet=True):
    """
    Renders a crisp isometric studio preview PNG in Blender 5.1 EEVEE AND (when audit_sheet=True)
    a 4-panel multi-angle + close-up zoom inspection sheet (`*_audit.png`) so every side, back,
    and fine contact seam is visually audited!
    """
    import numpy as np

    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = res
    scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.look = "AgX - Medium High Contrast"

    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.045, 0.075, 0.145, 1.0)
        bg.inputs["Strength"].default_value = 0.95

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 48.0
    cam_obj = bpy.data.objects.new("PreviewCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    created_objs = [cam_obj]

    def add_light(name, ltype, loc, energy, color, size=2.0):
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = color
        if ltype == "AREA":
            ld.size = size
        elif ltype == "POINT":
            ld.shadow_soft_size = size
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = Vector(loc)
        created_objs.append(lo)
        return lo

    key = add_light("KeyMoon", "SUN", (8, -6, 12), 2.5, (0.90, 0.94, 1.0))
    key.rotation_euler = (Vector((0, 0, 0)) - Vector((8, -6, 12))).to_track_quat("-Z", "Y").to_euler()

    warm = add_light("WarmFill", "AREA", (5.5, -7.5, 4.4), 170.0, (1.0, 0.80, 0.56), size=4.2)
    warm.rotation_euler = (Vector((0, 0, 1.0)) - warm.location).to_track_quat("-Z", "Y").to_euler()

    rim = add_light("RimCool", "AREA", (-8.0, 6.0, 6.5), 185.0, (0.68, 0.84, 1.0), size=5.0)
    rim.rotation_euler = (Vector((0, 0, 1.0)) - rim.location).to_track_quat("-Z", "Y").to_euler()

    if extra_lights:
        for idx, (lx, ly, lz, en, col) in enumerate(extra_lights):
            add_light(f"ScenePt_{idx}", "POINT", (lx, ly, lz), en, col, size=0.35)

    def snap(out_path, cloc, ctgt, lens=48.0):
        cam_data.lens = lens
        cam_obj.location = Vector(cloc)
        cam_obj.rotation_euler = (Vector(ctgt) - cam_obj.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = out_path
        bpy.ops.render.render(write_still=True)

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    snap(filepath, cam_loc, target, lens=48.0)

    if audit_sheet:
        # Render 4 angles (Front-3/4, Back-3/4, Left-Side, Tight Close-Up) and stitch into a 2x2 audit sheet!
        r_small = 384
        scene.render.resolution_x = r_small
        scene.render.resolution_y = r_small
        cx, cy, cz = cam_loc
        tx, ty, tz = target
        views = [
            (cam_loc, target, 48.0),                                 # TL: Hero 3/4 Front
            ((-cx * 0.92, -cy * 0.92, cz * 0.96), target, 48.0),     # TR: Opposite Back 3/4
            ((-cx * 0.95, cy * 0.72, cz * 0.82), target, 48.0),      # BL: Left-Front Side
            ((tx + cx * 0.48, ty + cy * 0.48, tz + cz * 0.36), (tx, ty, tz), 52.0),  # BR: Tight Close-Up Zoom!
        ]
        panels = []
        tmp_path = filepath.replace(".png", "_tmp.png")
        for v_loc, v_tgt, v_lens in views:
            snap(tmp_path, v_loc, v_tgt, lens=v_lens)
            img = bpy.data.images.load(tmp_path, check_existing=False)
            px = np.array(img.pixels[:], dtype=np.float32).reshape((r_small, r_small, 4))
            panels.append(px)
            bpy.data.images.remove(img)
        if os.path.exists(tmp_path):
            os.remove(tmp_path)

        # Blender image pixels are bottom-to-top: top row = panels[0]|panels[1], bottom row = panels[2]|panels[3]
        top_row = np.concatenate([panels[0], panels[1]], axis=1)
        bot_row = np.concatenate([panels[2], panels[3]], axis=1)
        grid = np.concatenate([bot_row, top_row], axis=0)
        out_img = bpy.data.images.new("AuditGrid", width=r_small * 2, height=r_small * 2, alpha=True)
        out_img.pixels.foreach_set(grid.ravel())
        audit_path = filepath.replace(".png", "_audit.png")
        out_img.filepath_raw = audit_path
        out_img.file_format = "PNG"
        out_img.save()
        bpy.data.images.remove(out_img)

    for obj in created_objs:
        bpy.data.objects.remove(obj, do_unlink=True)
    scene.world = None
    bpy.data.worlds.remove(world)
