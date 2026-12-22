"""
Blender 5.1 Hero Diorama Builder: Scene 13
  13 | Gingerbread Baking Table (gingerbreadBaker.glb)
       Vibrant low-poly sitting & waving Gingerbread Man in Santa hat & emerald scarf
       perched on a brushed aluminum baking sheet over a warm planked wooden kitchen table
       with draped glowing fairy lights, mini decorated Christmas tree, steaming hot cocoa
       mug with marshmallows, chocolate-chip cookies, frosted snowflake & star cookies,
       mini gingerbread cookie, flour dusting, crumbs, and striped peppermint candy cane.
"""

import math
import os
import random
import sys
import bmesh
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from kit import (
    reset_scene, make_empty, add_box, add_cylinder, add_sphere, add_ico, add_torus,
    add_tube_curve, finish_bmesh,
    bake_scene_ao, export_glb, render_preview,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS = os.path.join(REPO_ROOT, "public", "models", "christmas")
OUT_PREVIEWS = os.path.join(SCRIPT_DIR, "previews")


def add_extruded_star(name, outer_r, inner_r, points=5, thickness=0.07, loc=(0, 0, 0),
                      rot_z=0.0, mat="choc_cookie", bevel=0.012, parent=None):
    """Builds a crisp beveled flat-shaded low-poly star or snowflake cookie cutout."""
    bm = bmesh.new()
    outline = []
    n = points * 2
    for i in range(n):
        a = (i / n) * math.tau + math.pi * 0.5
        r = outer_r if i % 2 == 0 else inner_r
        outline.append((math.cos(a) * r, math.sin(a) * r))
    bot = [bm.verts.new((x, y, 0.0)) for (x, y) in outline]
    top = [bm.verts.new((x, y, thickness)) for (x, y) in outline]
    f_b = bm.faces.new(list(reversed(bot)))
    f_t = bm.faces.new(top)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(f_t.edges) + list(f_b.edges), offset=bevel, segments=1, affect="EDGES", clamp_overlap=True)
    obj = finish_bmesh(bm, name, mat, loc=loc, rot=(0, 0, rot_z), smooth=False, parent=parent)
    return obj


def add_choc_chip_cookie(name, loc=(0, 0, 0), radius=0.31, seed=1, parent=None):
    """Plump golden low-poly chocolate chip cookie studded with dark chocolate morsels."""
    rng = random.Random(seed)
    g = make_empty(name, loc, (0, 0, rng.uniform(0, math.tau)), parent=parent)
    # Slightly organic plump cookie mound
    add_cylinder(f"{name}_dough", radius, radius * 0.86, 0.09, segs=11, loc=(0, 0, 0.045),
                 mat="choc_cookie", bevel=0.025, parent=g)
    add_ico(f"{name}_top", radius * 0.92, subdiv=1, loc=(0, 0, 0.052),
            scale=(1.0, 1.0, 0.24), mat="choc_cookie", seed=seed + 7, parent=g)
    # 7-8 dark faceted chocolate chips nestled cleanly into the cookie surface
    chip_spots = [
        (0.02, 0.03), (-0.11, 0.09), (0.12, 0.08), (-0.13, -0.07),
        (0.09, -0.11), (-0.01, -0.14), (0.16, -0.01), (-0.04, 0.14),
    ]
    for ci, (cx, cy) in enumerate(chip_spots):
        if math.hypot(cx, cy) > radius * 0.72:
            continue
        cr = rng.uniform(0.034, 0.046)
        cz = 0.095 - (math.hypot(cx, cy) / radius) * 0.028
        add_ico(f"{name}_ch_{ci}", cr, subdiv=1, loc=(cx + rng.uniform(-0.01, 0.01), cy + rng.uniform(-0.01, 0.01), cz),
                scale=(1.0, 1.0, 0.78), mat="choc_dark", seed=seed * 13 + ci, parent=g)
    return g


def add_snowflake_cookie(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0, parent=None):
    """Frosted 6-pointed gingerbread snowflake cookie with intricate crisp white piped icing."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))
    add_extruded_star(f"{name}_base", outer_r=0.33, inner_r=0.17, points=6, thickness=0.068,
                      mat="baker_ginger", bevel=0.014, parent=g)
    # White piped snowflake arms + chevron V-twigs + center ring
    iz = 0.076
    add_torus(f"{name}_ring", 0.065, 0.011, maj_segs=10, min_segs=5, loc=(0, 0, iz), mat="icing_white", parent=g)
    for k in range(6):
        a = (k / 6.0) * math.tau + math.pi * 0.5
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy, dx
        add_tube_curve(f"{name}_sp_{k}", [(dx * 0.06, dy * 0.06, iz), (dx * 0.27, dy * 0.27, iz)],
                       radius=0.011, bevel_res=1, mat="icing_white", parent=g)
        for dist, span in ((0.14, 0.055), (0.21, 0.048)):
            bx, by = dx * dist, dy * dist
            add_tube_curve(f"{name}_v_{k}_{dist}", [
                (bx + px * span + dx * 0.032, by + py * span + dy * 0.032, iz),
                (bx, by, iz),
                (bx - px * span + dx * 0.032, by - py * span + dy * 0.032, iz),
            ], radius=0.009, bevel_res=1, mat="icing_white", parent=g)
    return g


def add_sugar_star_cookie(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0, parent=None):
    """Thick golden 5-pointed butter star cookie glazed with glossy bright white icing."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))
    add_extruded_star(f"{name}_dough", outer_r=0.31, inner_r=0.145, points=5, thickness=0.072,
                      mat="choc_cookie", bevel=0.015, parent=g)
    add_extruded_star(f"{name}_glaze", outer_r=0.265, inner_r=0.122, points=5, thickness=0.022,
                      loc=(0, 0, 0.068), mat="icing_white", bevel=0.008, parent=g)
    return g


def add_mini_flat_gingy(name, loc=(0, 0, 0), rot_z=0.0, parent=None):
    """Cute flat laying-down mini gingerbread man cookie with white icing outline & green bow tie."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    # Build tiny flat gingerbread silhouette lying in X-Y plane (thickness along +Z)
    right_pts = []
    hc_y, hr = 0.21, 0.088
    for i in range(9):
        a = math.radians(90.0 - i * 18.0)
        right_pts.append((math.cos(a) * hr, hc_y + math.sin(a) * hr))
    right_pts.extend([(0.052, 0.132), (0.162, 0.124), (0.190, 0.092), (0.165, 0.062), (0.078, 0.062),
                      (0.082, -0.02), (0.105, -0.165), (0.070, -0.205), (0.032, -0.165), (0.018, -0.055)])
    outline = [(0.0, hc_y + hr)] + right_pts[1:] + [(0.0, -0.045)] + [(-x, y) for (x, y) in reversed(right_pts[1:])]
    bm = bmesh.new()
    h = 0.058
    bot = [bm.verts.new((x, y, 0.0)) for (x, y) in outline]
    top = [bm.verts.new((x, y, h)) for (x, y) in outline]
    fb = bm.faces.new(list(reversed(bot)))
    ft = bm.faces.new(top)
    n = len(outline)
    for i in range(n):
        ni = (i + 1) % n
        bm.faces.new((bot[i], bot[ni], top[ni], top[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(ft.edges) + list(fb.edges), offset=0.012, segments=1, affect="EDGES", clamp_overlap=True)
    finish_bmesh(bm, f"{name}_body", "baker_ginger", smooth=False, parent=g)
    # Crisp white piped outline trace + tiny face + emerald green bow tie!
    iz = h + 0.008
    ring_pts = [(x * 0.85, y * 0.85 + 0.01, iz) for (x, y) in outline[::2]] + [(outline[0][0] * 0.85, outline[0][1] * 0.85 + 0.01, iz)]
    add_tube_curve(f"{name}_out", ring_pts, radius=0.009, bevel_res=1, mat="icing_white", parent=g)
    for sx in (-1, 1):
        add_sphere(f"{name}_e_{sx}", 0.014, segs=6, rings=5, loc=(sx * 0.032, hc_y + 0.018, iz + 0.004), mat="icing_white", parent=g)
        add_box(f"{name}_bow_{sx}", (0.036, 0.026, 0.016), loc=(sx * 0.022, 0.115, iz + 0.004),
                rot=(0, 0, sx * 0.18), mat="festive_green", bevel=0.004, segs=1, parent=g)
    add_tube_curve(f"{name}_sm", [(-0.036, hc_y - 0.022, iz + 0.003), (0, hc_y - 0.040, iz + 0.003), (0.036, hc_y - 0.022, iz + 0.003)],
                   radius=0.008, bevel_res=1, mat="icing_white", parent=g)
    return g


def add_peppermint_candy_cane(name, loc=(0, 0, 0), rot_z=0.0, parent=None):
    """Striped red-and-white glossy peppermint candy cane lying flat on the table."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    pts = []
    # Straight shaft along +Y then classic J-hook curl
    for i in range(9):
        pts.append((0.0, -0.32 + i * 0.072, 0.055))
    hook_cx, hook_cy, hook_r = -0.145, 0.256, 0.145
    for i in range(1, 10):
        a = (i / 9.0) * math.pi
        pts.append((hook_cx + math.cos(a) * hook_r, hook_cy + math.sin(a) * hook_r, 0.055))
    # Build segmented alternating red-and-white candy stripes along the smooth cane curve!
    for i in range(len(pts) - 1):
        p0, p1 = Vector(pts[i]), Vector(pts[i + 1])
        mid = (p0 + p1) * 0.5
        seg = p1 - p0
        seg_len = seg.length + 0.012
        ang = math.atan2(seg.y, seg.x)
        c = add_cylinder(f"{name}_s_{i}", 0.052, 0.052, seg_len, segs=9, loc=tuple(mid),
                         rot=(0, math.pi * 0.5, ang), mat="candy_red" if i % 2 == 0 else "icing_white", bevel=0.006, parent=g)
    add_sphere(f"{name}_c0", 0.050, segs=8, rings=6, loc=pts[0], mat="candy_red", parent=g)
    add_sphere(f"{name}_c1", 0.050, segs=8, rings=6, loc=pts[-1], mat="icing_white", parent=g)
    return g


def add_mini_table_tree(name, loc=(0, 0, 0), parent=None):
    """Vibrant faceted low-poly tabletop Christmas tree with colorful jewel ornaments & star topper."""
    g = make_empty(name, loc, parent=parent)
    add_cylinder(f"{name}_trk", 0.11, 0.09, 0.26, segs=7, loc=(0, 0, 0.13), mat="bark", bevel=0.015, parent=g)
    tiers = [
        (0.54, 0.10, 0.56, 0.42, "pine_dark"),
        (0.43, 0.08, 0.52, 0.72, "pine_mid"),
        (0.32, 0.06, 0.46, 1.00, "pine_bright"),
        (0.20, 0.01, 0.36, 1.24, "pine_bright"),
    ]
    orn_mats = ("festive_red", "festive_blue", "festive_gold", "gumdrop_pink", "festive_teal")
    oi = 0
    for ti, (rb, rt, h, zc, tmat) in enumerate(tiers):
        # Sculpted faceted zig-zag star-cone pine boughs
        bm = bmesh.new()
        n = 12
        ring_b = []
        ring_t = []
        for k in range(n):
            a = (k / n) * math.tau + ti * 0.28
            rr = rb * (1.08 if k % 2 == 0 else 0.80)
            ring_b.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, zc - h * 0.45)))
            ring_t.append(bm.verts.new((math.cos(a) * rt, math.sin(a) * rt, zc + h * 0.55)))
        bot_c = bm.verts.new((0, 0, zc - h * 0.48))
        top_c = bm.verts.new((0, 0, zc + h * 0.58))
        for k in range(n):
            nk = (k + 1) % n
            bm.faces.new((bot_c, ring_b[nk], ring_b[k]))
            bm.faces.new((ring_b[k], ring_b[nk], ring_t[nk], ring_t[k]))
            bm.faces.new((top_c, ring_t[k], ring_t[nk]))
        finish_bmesh(bm, f"{name}_tier_{ti}", tmat, smooth=False, parent=g)
        if ti < 3:
            for ok in range(4):
                oa = (ok / 4.0) * math.tau + ti * 0.75 + 0.3
                orad = rb * 0.84
                add_ico(f"{name}_orn_{oi}", 0.052, subdiv=1,
                        loc=(math.cos(oa) * orad, math.sin(oa) * orad, zc - h * 0.22),
                        mat=orn_mats[oi % len(orn_mats)], parent=g)
                oi += 1
    # Glowing 5-point golden star topper
    star = add_extruded_star(f"{name}_star", outer_r=0.16, inner_r=0.068, points=5, thickness=0.05,
                             loc=(0, 0, 1.54), mat="star_glow", bevel=0.01, parent=g)
    star.rotation_euler = (math.pi * 0.5, 0, 0.22)
    return g


def add_hot_cocoa_mug(name, loc=(0, 0, 0), rot_z=-0.32, parent=None):
    """Faceted cream ceramic mug filled with glossy hot chocolate & 3 plump white marshmallows."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    # Faceted mug outer body with hollow interior cup cavity
    bm = bmesh.new()
    segs = 10
    profile_out = [(0.26, 0.0), (0.35, 0.16), (0.37, 0.56), (0.35, 0.72)]
    profile_in  = [(0.30, 0.72), (0.29, 0.56), (0.26, 0.12)]
    rings = []
    for rad, z in profile_out + profile_in:
        rings.append([bm.verts.new((math.cos(k / segs * math.tau) * rad, math.sin(k / segs * math.tau) * rad, z)) for k in range(segs)])
    bot_c = bm.verts.new((0, 0, 0.0))
    in_c  = bm.verts.new((0, 0, 0.12))
    for k in range(segs):
        nk = (k + 1) % segs
        bm.faces.new((bot_c, rings[0][nk], rings[0][k]))
        for ri in range(len(rings) - 1):
            bm.faces.new((rings[ri][k], rings[ri][nk], rings[ri + 1][nk], rings[ri + 1][k]))
        bm.faces.new((in_c, rings[-1][k], rings[-1][nk]))
    finish_bmesh(bm, f"{name}_cup", "plaster_cream", smooth=False, parent=g)
    # Chunky faceted mug handle on +X side
    h_pts = [(0.34, 0, 0.58), (0.52, 0, 0.54), (0.56, 0, 0.38), (0.50, 0, 0.22), (0.32, 0, 0.20)]
    add_tube_curve(f"{name}_hdl", h_pts, radius=0.048, bevel_res=1, mat="plaster_cream", parent=g)
    # Glossy warm hot chocolate surface
    add_cylinder(f"{name}_cocoa", 0.30, 0.30, 0.04, segs=10, loc=(0, 0, 0.58), mat="choc_cocoa", bevel=0.0, parent=g)
    # 3 Plump white floating marshmallows
    mm = make_empty("ANIM_MARSHMALLOWS", (0, 0, 0.61), parent=g)
    for mi, (mx, my, mr, rx, ry) in enumerate([
        (-0.08, 0.07, 0.3, 0.12, -0.10),
        ( 0.09, 0.04, -0.4, -0.08, 0.14),
        ( 0.00, -0.09, 0.9, 0.10, 0.06),
    ]):
        add_cylinder(f"{name}_mm_{mi}", 0.072, 0.072, 0.095, segs=8, loc=(mx, my, 0.01),
                     rot=(rx, ry, mr), mat="icing_white", bevel=0.022, parent=mm)
    # Anchor node for Three.js real-time procedural rising cocoa steam wisps!
    make_empty("ANIM_COCOA_STEAM", (0, 0, 0.68), parent=g)
    return g


def add_hero_sitting_gingy(parent=None):
    """
    Vibrant, energetic low-poly Gingerbread Man sitting joyfully on the front rim of the
    baking sheet with dangling knees/feet over the table edge, Santa hat, emerald knit scarf,
    3 pink/green/pink faceted gumdrop buttons, crisp white icing trim, and an animated waving arm!
    """
    # Seated cleanly right on the front lip of the baking tray so thighs rest on the wooden front plank
    # and knees bend right past the front table edge (`y = -1.41`) with ZERO wood intersection!
    gingy = make_empty("ANIM_BAKER_GINGY", (-0.06, -0.82, 1.98), (0, 0, -0.10), parent=parent)

    # 1. Faceted chunky cookie torso (resting upright on the front tray edge)
    add_box("hg_torso", (0.76, 0.27, 0.80), loc=(0.0, 0.0, 0.42), mat="baker_ginger", bevel=0.07, segs=1, parent=gingy)
    # Crisp white wavy waist icing zig-zag across lower front hem
    waist_pts = [
        (-0.33, -0.145, 0.11), (-0.22, -0.150, 0.06), (-0.11, -0.150, 0.11),
        ( 0.00, -0.150, 0.06), ( 0.11, -0.150, 0.11), ( 0.22, -0.150, 0.06), ( 0.33, -0.145, 0.11),
    ]
    add_tube_curve("hg_waist_ic", waist_pts, radius=0.022, bevel_res=1, mat="icing_white", parent=gingy)

    # 2. Three vibrant faceted jewel gumdrop buttons (pink, green, pink — matching reference!)
    for bi, (bz, bmat) in enumerate([(0.59, "gumdrop_pink"), (0.42, "gumdrop_green"), (0.25, "gumdrop_pink")]):
        add_ico(f"hg_btn_{bi}", 0.066, subdiv=1, loc=(0.0, -0.155, bz), scale=(1.0, 0.62, 1.0), mat=bmat, parent=gingy)

    # 3. Seated Thighs + Dangling Animated Lower Legs hanging 100% CLEAR in front of the wooden table edge!
    for sx, lname in ((-1, "ANIM_LEG_L"), (1, "ANIM_LEG_R")):
        # Horizontal thigh resting flat across the front wooden table plank (-Y)
        add_box(f"hg_thigh_{sx}", (0.27, 0.66, 0.24), loc=(sx * 0.22, -0.34, 0.02),
                rot=(0.03, 0, sx * 0.05), mat="baker_ginger", bevel=0.055, segs=1, parent=gingy)
        # 3 crisp parallel white piped icing stripes across the knee cap!
        for ki in (-1, 0, 1):
            kx = sx * 0.22 + ki * 0.068
            add_tube_curve(f"hg_kn_{sx}_{ki}", [
                (kx, -0.44, 0.150),
                (kx, -0.59, 0.142),
                (kx, -0.66, 0.085),
            ], radius=0.015, bevel_res=1, mat="icing_white", parent=gingy)
        # Dangling lower shin + foot pivoting cleanly PAST the front table edge (`y = -0.72` -> world y = -1.54 < -1.41!)
        leg_piv = make_empty(lname, (sx * 0.23, -0.68, -0.02), (0.06 if sx < 0 else -0.06, 0, 0), parent=gingy)
        add_box(f"hg_shin_{sx}", (0.25, 0.22, 0.56), loc=(0, -0.04, -0.26),
                mat="baker_ginger", bevel=0.05, segs=1, parent=leg_piv)
        add_box(f"hg_foot_{sx}", (0.26, 0.36, 0.20), loc=(0, -0.12, -0.54),
                mat="baker_ginger", bevel=0.05, segs=1, parent=leg_piv)
        # Wavy white piped icing cuff across ankle front
        ank_pts = [
            (-0.105, -0.160, -0.40), (-0.052, -0.165, -0.44),
            ( 0.000, -0.165, -0.39), ( 0.052, -0.165, -0.44), ( 0.105, -0.160, -0.40),
        ]
        add_tube_curve(f"hg_ank_{sx}", ank_pts, radius=0.018, bevel_res=1, mat="icing_white", parent=leg_piv)

    # 4. Right Arm (viewer's left, -X) sloping smoothly DOWNWARD to rest beside his thigh with wrist icing cuff!
    add_box("hg_arm_r", (0.24, 0.23, 0.64), loc=(-0.48, -0.06, 0.42),
            rot=(-0.12, 0.40, 0.0), mat="baker_ginger", bevel=0.055, segs=1, parent=gingy)
    rw_pts = [
        (-0.67, -0.14, 0.26), (-0.61, -0.17, 0.21), (-0.56, -0.17, 0.25), (-0.50, -0.15, 0.20),
    ]
    add_tube_curve("hg_rwri", rw_pts, radius=0.017, bevel_res=1, mat="icing_white", parent=gingy)

    # 5. Left Arm (viewer's right, +X) RAISED UP HIGH & WAVING JOYFULLY (`ANIM_WAVE_ARM`)!
    wave_piv = make_empty("ANIM_WAVE_ARM", (0.35, 0.0, 0.64), (0, 0, 0), parent=gingy)
    # Smoothly angled upper arm -> elbow -> waving mitten hand + thumb
    add_box("hg_arm_u", (0.38, 0.22, 0.24), loc=(0.18, 0.0, 0.06),
            rot=(0, -0.42, 0), mat="baker_ginger", bevel=0.055, segs=1, parent=wave_piv)
    add_box("hg_arm_f", (0.25, 0.21, 0.44), loc=(0.39, -0.02, 0.26),
            rot=(0, 0.28, 0), mat="baker_ginger", bevel=0.055, segs=1, parent=wave_piv)
    add_box("hg_hand", (0.28, 0.20, 0.29), loc=(0.47, -0.03, 0.49),
            rot=(0, 0.22, 0), mat="baker_ginger", bevel=0.06, segs=1, parent=wave_piv)
    add_box("hg_thumb", (0.14, 0.14, 0.16), loc=(0.31, -0.04, 0.45),
            rot=(0, -0.58, 0), mat="baker_ginger", bevel=0.035, segs=1, parent=wave_piv)
    # Wavy white piped icing wrist cuff on waving hand
    lw_pts = [
        (0.32, -0.145, 0.35), (0.38, -0.148, 0.31), (0.45, -0.148, 0.35), (0.51, -0.145, 0.30), (0.56, -0.135, 0.34),
    ]
    add_tube_curve("hg_lwri", lw_pts, radius=0.018, bevel_res=1, mat="icing_white", parent=wave_piv)

    # 6. Cozy Vibrant Emerald-Green Knit Scarf wrapped around his neck + fringed chest tail!
    add_torus("hg_scarf_ring", 0.31, 0.105, maj_segs=12, min_segs=6, loc=(0.0, 0.0, 0.84),
              scale=(1.05, 0.85, 0.92), mat="festive_green", parent=gingy)
    # Scarf hanging tail draped over the right side of chest (+X)
    add_box("hg_scarf_tail", (0.20, 0.09, 0.50), loc=(0.19, -0.19, 0.56),
            rot=(-0.10, 0, -0.08), mat="festive_green", bevel=0.025, segs=1, parent=gingy)
    add_box("hg_scarf_band", (0.21, 0.10, 0.05), loc=(0.20, -0.20, 0.39),
            rot=(-0.10, 0, -0.08), mat="pine_dark", bevel=0.01, segs=1, parent=gingy)
    for fi in range(4):
        fx = 0.125 + fi * 0.052
        add_box(f"hg_frg_{fi}", (0.032, 0.04, 0.09), loc=(fx, -0.215, 0.28), mat="festive_green", bevel=0.008, segs=1, parent=gingy)

    # 7. Joyful Faceted Low-Poly Head + White Piping Face + Tilted Santa Hat (`ANIM_GINGY_HEAD`)!
    head = make_empty("ANIM_GINGY_HEAD", (0.0, 0.0, 1.24), (0, 0, 0), parent=gingy)
    add_ico("hg_head_mesh", 0.44, subdiv=2, loc=(0, 0, 0), scale=(1.06, 0.72, 0.98), mat="baker_ginger", parent=head)
    # Expressive white piped eyebrows & bright faceted white icing eyes (100% visible below Santa hat brim!)
    for sx in (-1, 1):
        add_ico(f"hg_eye_{sx}", 0.068, subdiv=1, loc=(sx * 0.155, -0.295, 0.040),
                scale=(1.0, 0.58, 1.0), mat="icing_white", parent=head)
        add_tube_curve(f"hg_brow_{sx}", [
            (sx * 0.085, -0.295, 0.160),
            (sx * 0.155, -0.290, 0.184),
            (sx * 0.225, -0.268, 0.158),
        ], radius=0.024, bevel_res=1, mat="icing_white", parent=head)
    # Big joyful open white-piped D-smile!
    smile_ring = [
        (-0.165, -0.298, -0.095),
        ( 0.000, -0.320, -0.095),
        ( 0.165, -0.298, -0.095),
        ( 0.130, -0.305, -0.178),
        ( 0.000, -0.318, -0.208),
        (-0.130, -0.305, -0.178),
        (-0.165, -0.298, -0.095),
    ]
    add_tube_curve("hg_smile", smile_ring, radius=0.026, bevel_res=1, mat="icing_white", parent=head)

    # Vibrant Scarlet-Red Low-Poly Santa Hat perched jauntily above his eyebrows!
    hat = make_empty("hg_santa_hat", (0.02, 0.02, 0.305), (0.05, 0.14, 0.0), parent=head)
    # Thick chunky faceted white brim band
    add_torus("hg_hat_brim", 0.41, 0.115, maj_segs=12, min_segs=6, loc=(0, 0, 0.04),
              scale=(1.05, 0.80, 1.05), mat="icing_white", parent=hat)
    # Vibrant low-poly bent red Santa hat cone curving playfully to the right (+X)
    bm_h = bmesh.new()
    h_rings = [
        ((0.00, 0.00, 0.08), 0.40, 0.32),
        ((0.03, 0.01, 0.26), 0.36, 0.29),
        ((0.10, 0.02, 0.45), 0.27, 0.22),
        ((0.24, 0.03, 0.56), 0.18, 0.15),
        ((0.40, 0.04, 0.47), 0.11, 0.10),
        ((0.49, 0.03, 0.28), 0.05, 0.05),
    ]
    h_segs = 10
    ring_verts = []
    for (cx, cy, cz), rx, ry in h_rings:
        ring_verts.append([bm_h.verts.new((cx + math.cos(k / h_segs * math.tau) * rx,
                                           cy + math.sin(k / h_segs * math.tau) * ry, cz)) for k in range(h_segs)])
    tip_v = bm_h.verts.new((0.52, 0.03, 0.18))
    for k in range(h_segs):
        nk = (k + 1) % h_segs
        for ri in range(len(ring_verts) - 1):
            bm_h.faces.new((ring_verts[ri][k], ring_verts[ri][nk], ring_verts[ri + 1][nk], ring_verts[ri + 1][k]))
        bm_h.faces.new((tip_v, ring_verts[-1][k], ring_verts[-1][nk]))
    finish_bmesh(bm_h, "hg_hat_cone", "festive_red", smooth=False, parent=hat)
    # Chunky faceted white pom-pom at hat tip
    add_ico("hg_hat_pom", 0.125, subdiv=1, loc=(0.53, 0.02, 0.14), mat="icing_white", parent=hat)
    return gingy


def build_13_gingerbread_baker():
    reset_scene()
    root = make_empty("Diorama_13_GingerbreadBaker")

    # =====================================================================
    # 1. WARM PLANKED HONEY-OAK KITCHEN BAKING TABLE (top at z = 1.85)
    # =====================================================================
    tw, td, th = 4.45, 2.82, 1.85
    table = make_empty("baking_table", (0, 0, 0), parent=root)

    # 7 individual beveled warm wooden planks running along X with authentic seams
    n_planks = 7
    pd = td / n_planks
    for i in range(n_planks):
        py = -td * 0.5 + (i + 0.5) * pd
        add_box(f"tb_plk_{i}", (tw, pd - 0.022, 0.16), loc=(0, py, th - 0.08),
                mat="timber_honey" if i % 2 == 0 else "timber_plank", bevel=0.022, segs=1, parent=table)
    # Under-table solid wooden apron frame + 4 sturdy faceted legs reaching the procedural house floor (z = 0)!
    add_box("tb_apron", (tw - 0.36, td - 0.36, 0.24), loc=(0, 0, th - 0.27),
            mat="log_warm", bevel=0.025, segs=1, parent=table)
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(f"tb_leg_{sx}_{sy}", (0.24, 0.24, th - 0.16),
                    loc=(sx * (tw * 0.5 - 0.34), sy * (td * 0.5 - 0.34), (th - 0.16) * 0.5),
                    mat="timber_plank", bevel=0.028, segs=1, parent=table)

    # Draped Glowing Warm Fairy String Lights along Front Edge (-Y) and Right Edge (+X)!
    swags = [
        # Front-left swag (clearly avoiding Gingy's dangling legs at x in [-0.45, +0.35]!)
        ((-tw * 0.48, -td * 0.5 - 0.03, th - 0.10), (-0.72, -td * 0.5 - 0.04, th - 0.12), 0.28, 4),
        # Front-right swag
        (( 0.46, -td * 0.5 - 0.04, th - 0.12), (tw * 0.48, -td * 0.5 - 0.03, th - 0.10), 0.30, 5),
        # Right-side swag wrapping around the corner
        (( tw * 0.5 + 0.03, -td * 0.48, th - 0.10), (tw * 0.5 + 0.03, td * 0.44, th - 0.10), 0.26, 4),
    ]
    bulb_idx = 0
    for si, (p0, p1, sag, n_bulbs) in enumerate(swags):
        v0, v1 = Vector(p0), Vector(p1)
        pts = []
        for k in range(13):
            u = k / 12.0
            p = v0.lerp(v1, u)
            p.z -= math.sin(u * math.pi) * sag
            pts.append(tuple(p))
        add_tube_curve(f"tb_cord_{si}", pts, radius=0.015, bevel_res=1, mat="pine_dark", parent=table)
        for bi in range(1, n_bulbs + 1):
            u = bi / (n_bulbs + 1)
            bp = v0.lerp(v1, u)
            bp.z -= math.sin(u * math.pi) * sag
            add_cylinder(f"tb_skt_{bulb_idx}", 0.022, 0.018, 0.045, segs=6, loc=(bp.x, bp.y, bp.z - 0.022), mat="pine_dark", bevel=0, parent=table)
            add_sphere(f"ANIM_FAIRY_BULB_{bulb_idx}", 0.048, segs=7, rings=5, loc=(bp.x, bp.y, bp.z - 0.072),
                       scale=(0.82, 0.82, 1.35), mat="bulb_glow", parent=table)
            bulb_idx += 1

    # =====================================================================
    # 2. BRUSHED ALUMINUM COOKIE BAKING SHEET (angled gently across center)
    # =====================================================================
    tray = make_empty("baking_tray", (-0.06, -0.04, th + 0.002), (0, 0, -0.09), parent=root)
    tr_w, tr_d, tr_h = 2.66, 1.68, 0.115
    add_box("tray_bed", (tr_w - 0.18, tr_d - 0.18, 0.032), loc=(0, 0, 0.016), mat="silver_steel", bevel=0.01, segs=1, parent=tray)
    # 4 Beveled raised metal tray walls + wide flat rolled lip + side handles
    for sy in (-1, 1):
        add_box(f"tray_wy_{sy}", (tr_w, 0.10, tr_h), loc=(0, sy * (tr_d * 0.5 - 0.05), tr_h * 0.5),
                rot=(sy * 0.22, 0, 0), mat="silver_steel", bevel=0.018, segs=1, parent=tray)
    for sx in (-1, 1):
        add_box(f"tray_wx_{sx}", (0.10, tr_d, tr_h), loc=(sx * (tr_w * 0.5 - 0.05), 0, tr_h * 0.5),
                rot=(0, -sx * 0.22, 0), mat="silver_steel", bevel=0.018, segs=1, parent=tray)
        # Wide ergonomic cookie-sheet side ear handle
        add_box(f"tray_hdl_{sx}", (0.16, 0.72, 0.035), loc=(sx * (tr_w * 0.5 + 0.07), 0, tr_h - 0.015),
                mat="silver_steel", bevel=0.012, segs=1, parent=tray)

    # =====================================================================
    # 3. ASSORTED FRESHLY BAKED CHRISTMAS COOKIES + CANDY CANE + FLOUR
    # =====================================================================
    # Cookies inside the brushed aluminum baking sheet (`z = 0.032` in tray space)
    add_choc_chip_cookie("ck_choc_1", loc=(-0.86, -0.34, 0.032), radius=0.29, seed=131, parent=tray)
    add_choc_chip_cookie("ck_choc_2", loc=(-0.60,  0.34, 0.032), radius=0.30, seed=132, parent=tray)
    add_choc_chip_cookie("ck_choc_3", loc=( 0.66, -0.44, 0.032), radius=0.29, seed=133, parent=tray)
    add_snowflake_cookie("ck_snow_tray", loc=(0.44, 0.20, 0.032), rot_z=0.32, scale=0.92, parent=tray)
    add_mini_flat_gingy("ck_mini_gingy", loc=(0.94, 0.08, 0.032), rot_z=-0.26, parent=tray)

    # Cookies, flour dusting, crumbs & candy cane directly on the warm wooden tabletop (`z = th`)
    add_snowflake_cookie("ck_snow_tbl", loc=(-1.42, 0.04, th), rot_z=-0.28, scale=0.96, parent=root)
    add_sugar_star_cookie("ck_star_L",  loc=(-1.78, -0.58, th), rot_z=0.45, scale=0.98, parent=root)
    add_sugar_star_cookie("ck_star_R",  loc=( 1.82,  0.04, th), rot_z=-0.35, scale=0.94, parent=root)
    add_peppermint_candy_cane("candy_cane", loc=(1.54, -0.82, th), rot_z=-0.42, parent=root)

    # Soft flour dusting pile + tiny crispy cookie crumbs on the wooden table
    add_ico("flour_main", 0.24, subdiv=1, loc=(1.68, -0.34, th + 0.015), scale=(1.2, 0.95, 0.16), mat="icing_white", seed=139, parent=root)
    rng = random.Random(1303)
    for fi in range(7):
        ang = rng.uniform(0, math.tau)
        rad = rng.uniform(0.18, 0.34)
        add_ico(f"flour_sp_{fi}", rng.uniform(0.025, 0.055), subdiv=1,
                loc=(1.68 + math.cos(ang) * rad, -0.34 + math.sin(ang) * rad, th + 0.008),
                scale=(1.2, 1.0, 0.28), mat="icing_white", seed=140 + fi, parent=root)
    for ci, (cx, cy, cr) in enumerate([
        (-1.45, -0.78, 0.055), (-1.36, -0.82, 0.028), (1.35, -0.25, 0.032), (0.36, -0.22, 0.035),
    ]):
        add_ico(f"crumb_{ci}", cr, subdiv=1, loc=(cx, cy, th + cr * 0.55),
                scale=(1.1, 0.9, 0.72), mat="baker_ginger", seed=160 + ci, parent=root)

    # =====================================================================
    # 4. MINI DECORATED CHRISTMAS TREE & STEAMING HOT COCOA MUG
    # =====================================================================
    add_mini_table_tree("mini_tree", loc=(-1.32, 0.88, th), parent=root)
    add_hot_cocoa_mug("cocoa_mug", loc=(1.30, 0.76, th), rot_z=-0.28, parent=root)

    # =====================================================================
    # 5. HERO SITTING & WAVING GINGERBREAD MAN IN SANTA HAT & EMERALD SCARF
    # =====================================================================
    add_hero_sitting_gingy(parent=root)

    bake_scene_ao(ao_radius=0.85, ao_strength=0.34)
    export_glb(os.path.join(OUT_MODELS, "gingerbreadBaker.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "13_gingerbreadBaker.png"),
        cam_loc=(1.85, -5.65, 4.35),
        target=(0.0, -0.10, 2.38),
        extra_lights=[(-2.5, -3.5, 4.8, 320.0, (1.0, 0.92, 0.82)), (3.2, -2.5, 4.0, 220.0, (1.0, 0.84, 0.72))],
    )


if __name__ == "__main__":
    build_13_gingerbread_baker()
    print("[DONE] Scene 13 (Gingerbread Baking Table) built, baked, exported, and previewed!")
