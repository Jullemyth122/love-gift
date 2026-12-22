"""
Blender 5.1 Diorama Builders: Scenes 09–12
  09 | Santa's Workshop (workshop.glb)
  10 | Windmill & Bakery (windmillBakery.glb)
  11 | Nutcracker Guard (nutcracker.glb)
  12 | Winter Camp & Igloo (iglooCamp.glb)
"""

import math
import os
import random
import sys
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from kit import (
    reset_scene, make_empty, add_box, add_cylinder, add_sphere, add_ico, add_torus,
    add_prism_roof, add_gable_wall, add_tube_curve, add_extruded_poly,
    add_diorama_base, add_sculpted_pine, add_wooden_fence, add_gift_box,
    add_lantern_post, add_wreath, add_multipane_window, add_stone_chimney,
    add_rising_smoke, add_firewood_pile, add_campfire_flames,
    add_string_lights, add_reindeer,
    bake_scene_ao, export_glb, render_preview,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS = os.path.join(REPO_ROOT, "public", "models", "christmas")
OUT_PREVIEWS = os.path.join(SCRIPT_DIR, "previews")


# ===========================================================================
# 09 | SANTA'S WORKSHOP (Cutaway Timber Barn + Conveyor + Waterwheel)
# ===========================================================================
def build_09_workshop():
    reset_scene()
    root = make_empty("Diorama_09_Workshop")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Barn cutaway footprint sits slightly left (-X) leaving clean separation for the right rocky creek!
    barn = make_empty("workshop_barn", (-0.68, 0.25, 0.0), parent=root)
    bw, bd, bh = 5.4, 5.1, 2.82
    ridge_h = 1.62

    # Warm honey-oak wooden workshop floor planks + stone foundation wall on right edge (zero creek overlap!)
    n_pl = 10
    pw = bw / n_pl
    for i in range(n_pl):
        px = -bw * 0.5 + (i + 0.5) * pw
        add_box(f"ws_fl_{i}", (pw - 0.02, bd, 0.18), loc=(px, 0, 0.09),
                mat="timber_honey" if i % 2 == 0 else "timber_plank", bevel=0.015, segs=1, parent=barn)
    add_box("ws_stone_edge", (0.28, bd + 0.12, 0.34), loc=(bw * 0.5 + 0.04, 0, 0.17), mat="stone_warm", bevel=0.04, segs=1, parent=barn)

    # Cutaway Back Wall (+Y), Left Wall (-X), and Right Mill Wall (+X)
    # Bright warm cream-plaster + honey-wood wainscoting inside so every toy, conveyor & hearth pops!
    add_box("ws_wall_back", (bw + 0.20, 0.28, bh), loc=(0, bd * 0.5, 0.14 + bh * 0.5), mat="plaster_warm", bevel=0.03, segs=1, parent=barn)
    add_box("ws_back_wain", (bw, 0.08, 1.05), loc=(0, bd * 0.5 - 0.14, 0.66), mat="timber_honey", bevel=0.015, segs=1, parent=barn)
    add_box("ws_wall_left", (0.28, bd, bh), loc=(-bw * 0.5, 0, 0.14 + bh * 0.5), mat="plaster_cream", bevel=0.03, segs=1, parent=barn)
    add_box("ws_left_wain", (0.08, bd, 1.05), loc=(-bw * 0.5 + 0.14, 0, 0.66), mat="timber_honey", bevel=0.015, segs=1, parent=barn)
    # Right side wall (+X) stands cleanly toward the back supporting the roof & waterwheel axle
    add_box("ws_wall_right", (0.28, bd * 0.66, bh), loc=(bw * 0.5, bd * 0.17, 0.14 + bh * 0.5), mat="log_warm", bevel=0.03, segs=1, parent=barn)
    # Heavy corner timber posts + exposed A-frame roof rafters!
    for sx in (-bw * 0.5, bw * 0.5):
        for sy in (-bd * 0.5, bd * 0.5):
            if sx > 0 and sy < 0:
                continue  # keep front-right cutaway wide open!
            add_box(f"ws_post_{sx}_{sy}", (0.24, 0.24, bh + 0.10), loc=(sx, sy, 0.14 + bh * 0.5), mat="log_dark", bevel=0.025, segs=1, parent=barn)

    # Back gable attic triangle + open cutaway ceiling rafters (ONLY behind the open cutaway line so nothing crosses the camera view!)
    add_gable_wall("ws_gable_b", bw, 0.28, ridge_h, loc=(0, bd * 0.5, bh + 0.12), mat="timber_honey", parent=barn)
    slope_len = math.hypot(bw * 0.5 + 0.36, ridge_h + 0.08)
    slope_ang = math.atan2(ridge_h, bw * 0.5)
    for ry in (-0.35, 1.10, bd * 0.5 - 0.15):
        for sx in (-1, 1):
            add_box(f"ws_raf_{ry}_{sx}", (slope_len, 0.15, 0.17),
                    loc=(sx * (bw * 0.25 + 0.08), ry, bh + 0.10 + ridge_h * 0.5),
                    rot=(0, sx * slope_ang, 0), mat="log_dark", bevel=0.02, segs=1, parent=barn)
    add_box("ws_ridge_beam", (0.22, bd * 0.65, 0.22), loc=(0, bd * 0.18, bh + ridge_h + 0.08), mat="log_dark", bevel=0.02, segs=1, parent=barn)
    # Charming snowy wooden entry steps on the front-left cutaway edge (matching high-res ref 09!)
    for si in range(2):
        add_box(f"ws_step_{si}", (1.35, 0.42, 0.14), loc=(-1.75, -bd * 0.5 - 0.22 - si * 0.36, 0.14 - si * 0.08),
                mat="timber_honey", bevel=0.02, segs=1, parent=barn)
        add_box(f"ws_step_sn_{si}", (1.28, 0.34, 0.05), loc=(-1.75, -bd * 0.5 - 0.22 - si * 0.36, 0.22 - si * 0.08),
                mat="snow", bevel=0.015, segs=1, parent=barn)

    # Thick overhanging snow-blanketed barn roof (cut back generously on the front half so interior is bright & open!)
    add_prism_roof("ws_roof_w", bw + 0.10, bd * 0.62, ridge_h, overhang=0.38, thickness=0.14,
                   loc=(0, bd * 0.20, bh + 0.06), mat="log_dark", snow_puff=0.0, parent=barn)
    add_prism_roof("ws_roof_sn", bw + 0.18, bd * 0.64, ridge_h + 0.02, overhang=0.42, thickness=0.28,
                   loc=(0, bd * 0.20, bh + 0.20), mat="snow", snow_puff=0.08, seed=901, parent=barn)

    # Stone chimney rising from back-right roof + billowing smoke!
    add_stone_chimney("ws_chim", w=0.72, d=0.72, h=1.45, loc=(1.45, 1.55, bh + 0.95), parent=barn)
    add_rising_smoke("ws_smoke", loc=(1.45, 1.55, bh + 2.60), scale=0.95, drift=(0.22, 0.12), parent=barn)

    # Warm hanging brass pendant lamp suspended from center ridge beam + gable string lights!
    add_cylinder("ws_cord", 0.025, 0.025, 1.05, segs=6, loc=(-0.10, -0.35, bh + ridge_h - 0.46), mat="iron_dark", bevel=0, parent=barn)
    add_cylinder("ws_shade", 0.36, 0.12, 0.22, segs=10, loc=(-0.10, -0.35, bh + ridge_h - 1.02), mat="brass", bevel=0.02, parent=barn)
    add_sphere("ws_bulb", 0.18, segs=10, rings=8, loc=(-0.10, -0.35, bh + ridge_h - 1.15), mat="lantern_glow", parent=barn)
    add_string_lights("ws_slL", (-bw * 0.5, -0.35, bh + 0.04), (0, -0.35, bh + ridge_h - 0.08), sag=0.06, bulbs=5, bulb_r=0.06, parent=barn)
    add_string_lights("ws_slR", (0, -0.35, bh + ridge_h - 0.08), (bw * 0.5, -0.35, bh + 0.04), sag=0.06, bulbs=5, bulb_r=0.06, parent=barn)

    # --- INTERIOR: Gift Conveyor Belt along Left Wall (-X) ---
    conv = make_empty("conveyor", (-1.85, -0.15, 0.16), parent=barn)
    add_box("cv_frame", (0.98, 4.15, 0.20), loc=(0, 0, 0.72), mat="iron_dark", bevel=0.025, segs=1, parent=conv)
    add_box("cv_belt",  (0.84, 4.02, 0.08), loc=(0, 0, 0.84), mat="conveyor_belt", bevel=0.015, segs=1, parent=conv)
    for ly in (-1.75, -0.58, 0.58, 1.75):
        for sx in (-0.42, 0.42):
            add_box(f"cv_leg_{ly}_{sx}", (0.10, 0.10, 0.68), loc=(sx, ly, 0.34), mat="log_dark", bevel=0.012, segs=1, parent=conv)
        add_cylinder(f"cv_rol_{ly}", 0.065, 0.065, 0.88, segs=8, loc=(0, ly, 0.82), rot=(0, math.pi * 0.5, 0), mat="silver_steel", bevel=0.008, parent=conv)
    # 4 Animated Gift Boxes riding down the conveyor belt (`ANIM_CONVEYOR_GIFT_0..3`)!
    belt_gifts = [
        (-1.45, "festive_red",   "festive_gold", (0.50, 0.50, 0.46)),
        (-0.45, "festive_green", "festive_red",  (0.46, 0.46, 0.52)),
        ( 0.55, "festive_blue",  "icing_white",  (0.52, 0.48, 0.44)),
        ( 1.50, "festive_gold",  "festive_red",  (0.46, 0.46, 0.48)),
    ]
    for i, (gy, gmb, gmr, gsz) in enumerate(belt_gifts):
        add_gift_box(f"ANIM_CONVEYOR_GIFT_{i}", size=gsz, loc=(0, gy, 0.88), rot_z=0.12 * (i % 2 - 0.5), mat_box=gmb, mat_ribbon=gmr, parent=conv)

    # Wall tool rack on Left Wall above conveyor belt!
    add_box("tool_rail", (0.08, 2.25, 0.14), loc=(-bw * 0.5 + 0.18, -0.15, 1.95), mat="log_dark", bevel=0.015, segs=1, parent=barn)
    for ti, ty in enumerate((-0.85, -0.35, 0.15, 0.65)):
        add_box(f"tool_h_{ti}", (0.06, 0.06, 0.36), loc=(-bw * 0.5 + 0.23, ty, 1.78), mat="timber_honey", bevel=0.01, segs=1, parent=barn)
        add_box(f"tool_t_{ti}", (0.07, 0.18, 0.10), loc=(-bw * 0.5 + 0.23, ty, 1.62), mat="silver_steel" if ti % 2 == 0 else "festive_red", bevel=0.01, segs=1, parent=barn)

    # --- INTERIOR: Toy-Filled Shelving Unit + Cozy Back Hearth on Back Wall (+Y) ---
    shelf = make_empty("toy_shelf", (1.35, bd * 0.5 - 0.48, 0.16), parent=barn)
    add_box("sh_back", (1.68, 0.10, 2.15), loc=(0, 0.24, 1.08), mat="log_mid", bevel=0.015, segs=1, parent=shelf)
    for sx in (-0.80, 0.80):
        add_box(f"sh_sd_{sx}", (0.12, 0.54, 2.18), loc=(sx, 0, 1.09), mat="log_warm", bevel=0.018, segs=1, parent=shelf)
    toy_colors = ("festive_red", "festive_blue", "festive_gold", "festive_green", "festive_teal", "festive_purple")
    for row, sz in enumerate((0.46, 1.05, 1.64, 2.16)):
        add_box(f"sh_pl_{row}", (1.66, 0.54, 0.08), loc=(0, 0, sz), mat="timber_honey", bevel=0.012, segs=1, parent=shelf)
        if row < 3:
            for col in range(3):
                tx = -0.48 + col * 0.48
                tm = toy_colors[(row * 3 + col) % len(toy_colors)]
                if (row + col) % 2 == 0:
                    add_box(f"toy_b_{row}_{col}", (0.28, 0.26, 0.30), loc=(tx, -0.02, sz + 0.19), rot=(0, 0, 0.15 * col), mat=tm, bevel=0.02, segs=1, parent=shelf)
                else:
                    add_sphere(f"toy_s_{row}_{col}", 0.14, segs=8, rings=6, loc=(tx, -0.02, sz + 0.18), mat=tm, parent=shelf)

    # Cozy stone workshop stove/hearth on back-center wall with dark recessed firebox + hearth logs + procedural fire host
    add_box("ws_hearth", (1.28, 0.72, 1.68), loc=(-0.45, bd * 0.5 - 0.42, 0.98), mat="stone_warm", bevel=0.04, segs=1, parent=barn)
    add_box("ws_firebox_trim", (0.78, 0.10, 0.70), loc=(-0.45, bd * 0.5 - 0.76, 0.58), mat="iron_dark", bevel=0.02, segs=1, parent=barn)
    add_box("ws_firebox", (0.64, 0.18, 0.58), loc=(-0.45, bd * 0.5 - 0.72, 0.56), mat="loco_black", bevel=0.015, segs=1, parent=barn)
    for li, (lx, lr) in enumerate([(-0.10, 0.32), (0.10, -0.32)]):
        add_cylinder(f"ws_hlog_{li}", 0.055, 0.05, 0.46, segs=7, loc=(-0.45 + lx, bd * 0.5 - 0.79, 0.34 + li * 0.03),
                     rot=(0.12, math.pi * 0.5, lr), mat="log_dark", bevel=0.01, parent=barn)
    add_campfire_flames("ws_flames", loc=(-0.45, bd * 0.5 - 0.80, 0.36), scale=0.68, parent=barn)

    # --- INTERIOR: Central Wooden Toymaker's Workbench + Iconic Shrek-Style Gingy Cookie Doll + Toys ---
    wb = make_empty("workbench", (0.35, -0.82, 0.18), (0, 0, -0.08), parent=barn)
    add_box("wb_top", (1.82, 1.02, 0.12), loc=(0, 0, 0.76), mat="timber_honey", bevel=0.025, segs=2, parent=wb)
    for sx in (-0.76, 0.76):
        for sy in (-0.40, 0.40):
            add_box(f"wb_l_{sx}_{sy}", (0.12, 0.12, 0.74), loc=(sx, sy, 0.37), mat="log_dark", bevel=0.015, segs=1, parent=wb)
    add_gift_box("wb_g1", (0.38, 0.38, 0.34), loc=(-0.54, 0.06, 0.82), rot_z=0.22, mat_box="festive_red", mat_ribbon="festive_gold", parent=wb)
    # Miniature painted wooden toy train on front-left of workbench
    add_box("wb_trn", (0.34, 0.16, 0.16), loc=(-0.06, -0.24, 0.90), mat="festive_blue", bevel=0.02, segs=1, parent=wb)
    add_cylinder("wb_trns", 0.05, 0.06, 0.12, segs=7, loc=(-0.17, -0.24, 1.02), mat="festive_gold", bevel=0.01, parent=wb)

    # Iconic Shrek-style Gingerbread Cookie Guy ("Gingy") — REAL THIN flat baked cookie-cutter silhouette!
    # Extruded from a single continuous gingerbread-man outline (thickness = 0.076, crisp flat front/back + baked bevel rim),
    # standing on a slim silver cookie baking sheet on the toymaker's workbench facing the 3/4 camera!
    add_box("wb_cookie_tray", (0.76, 0.56, 0.024), loc=(0.36, 0.04, 0.832), rot=(0, 0, 0.26), mat="silver_steel", bevel=0.008, segs=1, parent=wb)
    gingy = make_empty("ANIM_GINGY", (0.36, 0.04, 0.844), (0, 0, 0.26), parent=wb)

    import bmesh
    from kit import finish_bmesh

    # Build right-half 2D cookie-cutter silhouette (x >= 0, z in [0.0, 0.87]), then mirror for 100% clean symmetry!
    right_pts = []
    # 1. Head circular arc from top crown (90 deg) down to neck pinch (-56 deg)
    hc_z, hr = 0.702, 0.162
    for i in range(11):
        a = math.radians(90.0 - i * 14.6)  # +90 -> -56 deg
        right_pts.append((math.cos(a) * hr, hc_z + math.sin(a) * hr))
    # 2. Smooth neck-to-shoulder fillet + upper edge of outstretched cookie arm
    right_pts.extend([
        (0.088, 0.556),
        (0.145, 0.548),
        (0.242, 0.544),
    ])
    # 3. Rounded semicircular cookie hand tip
    arm_cx, arm_cz, arm_r = 0.248, 0.486, 0.058
    for i in range(7):
        a = math.radians(82.0 - i * 28.0)  # +82 -> -86 deg
        right_pts.append((arm_cx + math.cos(a) * arm_r, arm_cz + math.sin(a) * arm_r))
    # 4. Lower arm edge into armpit & clean straight-curved cookie torso side
    right_pts.extend([
        (0.142, 0.426),
        (0.130, 0.408),
        (0.134, 0.335),
        (0.145, 0.255),
        (0.165, 0.072),
    ])
    # 5. Rounded semicircular cookie foot touching z = 0.004 cleanly on the silver baking tray
    ft_cx, ft_cz, ft_r = 0.104, 0.066, 0.062
    for i in range(8):
        a = math.radians(-4.0 - i * 24.5)  # -4 -> -175.5 deg
        right_pts.append((ft_cx + math.cos(a) * ft_r, ft_cz + math.sin(a) * ft_r))
    # 6. Inner leg rising cleanly into rounded crotch arch
    right_pts.extend([
        (0.044, 0.145),
        (0.032, 0.198),
        (0.015, 0.214),
    ])

    # Assemble full closed CCW 2D cookie-cutter loop in X-Z plane
    outline_2d = [(0.0, hc_z + hr)] + right_pts[1:] + [(0.0, 0.218)] + [(-x, z) for (x, z) in reversed(right_pts[1:])]

    # Extrude thin baked cookie slab (y in [-half_t, +half_t], total thickness = 0.076) with smooth baked-edge bevel!
    half_t = 0.038
    bm_g = bmesh.new()
    front_v = [bm_g.verts.new((x, -half_t, z)) for (x, z) in outline_2d]
    back_v  = [bm_g.verts.new((x,  half_t, z)) for (x, z) in outline_2d]
    n_v = len(outline_2d)
    f_front = bm_g.faces.new(front_v)
    f_back  = bm_g.faces.new(list(reversed(back_v)))
    for i in range(n_v):
        ni = (i + 1) % n_v
        bm_g.faces.new((front_v[i], back_v[i], back_v[ni], front_v[ni]))
    bmesh.ops.recalc_face_normals(bm_g, faces=bm_g.faces)
    rim_edges = list(f_front.edges) + list(f_back.edges)
    bmesh.ops.bevel(bm_g, geom=rim_edges, offset=0.017, segments=2, affect='EDGES', clamp_overlap=True)
    # Tiny flat planar inset on front & back cookie faces isolates smooth rim normals -> ZERO diagonal crease across flat face!
    flat_faces = [f for f in bm_g.faces if abs(f.normal.y) > 0.99]
    bmesh.ops.inset_individual(bm_g, faces=flat_faces, thickness=0.008, depth=0.0)
    finish_bmesh(bm_g, "gn_cookie_body", "gingy_cookie", smooth=True, parent=gingy)

    # All piped frosting & gumdrops sit cleanly flush on the flat front cookie face (y = -half_t = -0.038)!
    fy = -half_t - 0.004

    # 1. Crisp wavy white piped icing on wrists, ankles & chest collar (flat on cookie face!)
    for sx in (-1, 1):
        # Wrist zigzag across arm front
        wri_pts = [
            (sx * 0.228, fy, 0.534),
            (sx * 0.244, fy, 0.510),
            (sx * 0.224, fy, 0.486),
            (sx * 0.244, fy, 0.462),
            (sx * 0.228, fy, 0.438),
        ]
        add_tube_curve(f"gn_wri_{sx}", wri_pts, radius=0.010, bevel_res=2, mat="icing_white", parent=gingy)
        # Ankle zigzag across lower leg front
        ank_pts = [
            (sx * 0.056, fy, 0.104),
            (sx * 0.080, fy, 0.084),
            (sx * 0.105, fy, 0.104),
            (sx * 0.130, fy, 0.084),
            (sx * 0.154, fy, 0.104),
        ]
        add_tube_curve(f"gn_ank_{sx}", ank_pts, radius=0.010, bevel_res=2, mat="icing_white", parent=gingy)

    # Wavy white icing trim across upper chest
    collar_pts = [
        (-0.102, fy, 0.516), (-0.068, fy, 0.498), (-0.034, fy, 0.516),
        ( 0.000, fy, 0.498), ( 0.034, fy, 0.516), ( 0.068, fy, 0.498), ( 0.102, fy, 0.516),
    ]
    add_tube_curve("gn_collar", collar_pts, radius=0.010, bevel_res=2, mat="icing_white", parent=gingy)

    # 2. Iconic Shrek Purple Gumdrop Buttons ("Not my gumdrop buttons!!") pressed cleanly onto cookie front
    for bi, bz in enumerate((0.415, 0.305)):
        add_sphere(f"gn_gumdrop_{bi}", 0.036, segs=12, rings=8, loc=(0.0, fy - 0.004, bz),
                   scale=(1.0, 0.52, 1.0), mat="gumdrop_purple", parent=gingy)

    # 3. Expressive Shrek Gingy Face piped cleanly onto the flat round cookie head!
    for sx in (-1, 1):
        # Sky-blue round frosting eyes + crisp white icing specular catchlight
        add_sphere(f"gn_eye_{sx}", 0.028, segs=12, rings=8, loc=(sx * 0.058, fy - 0.002, 0.722),
                   scale=(1.0, 0.42, 1.0), mat="icing_blue", parent=gingy)
        add_sphere(f"gn_eyehi_{sx}", 0.009, segs=6, rings=5, loc=(sx * 0.050, fy - 0.012, 0.731),
                   mat="icing_white", parent=gingy)
        # Expressive curved bright-red piped icing eyebrows!
        eb_pts = [
            (sx * 0.026, fy - 0.002, 0.764),
            (sx * 0.058, fy - 0.003, 0.782),
            (sx * 0.092, fy - 0.002, 0.768),
        ]
        add_tube_curve(f"gn_brow_{sx}", eb_pts, radius=0.011, bevel_res=2, mat="candy_red", parent=gingy)
    # Cheerful wide red-and-white piped icing smile!
    smile_pts = [
        (-0.072, fy - 0.002, 0.668),
        (-0.036, fy - 0.004, 0.638),
        ( 0.000, fy - 0.004, 0.630),
        ( 0.036, fy - 0.004, 0.638),
        ( 0.072, fy - 0.002, 0.668),
    ]
    add_tube_curve("gn_smile_red", smile_pts, radius=0.012, bevel_res=2, mat="candy_red", parent=gingy)
    smile_in = [
        (-0.050, fy - 0.007, 0.662),
        ( 0.000, fy - 0.009, 0.642),
        ( 0.050, fy - 0.007, 0.662),
    ]
    add_tube_curve("gn_smile_wh", smile_in, radius=0.008, bevel_res=2, mat="icing_white", parent=gingy)

    add_gift_box("ws_fl_g1", (0.54, 0.50, 0.48), loc=(-0.78, -1.78, 0.18), rot_z=0.28, mat_box="festive_red", mat_ribbon="festive_gold", parent=barn)
    add_gift_box("ws_fl_g2", (0.44, 0.44, 0.42), loc=(1.32, -1.62, 0.18), rot_z=-0.24, mat_box="festive_teal", mat_ribbon="icing_white", parent=barn)

    # --- EXTERIOR RIGHT (+X): Rotating Wooden Waterwheel + Clean Recessed Crystal Millstream! ---
    wx = bw * 0.5 + 0.58
    add_cylinder("ww_axle", 0.13, 0.13, 1.02, segs=10, loc=(bw * 0.5 + 0.38, 0.25, 1.18),
                 rot=(0, math.pi * 0.5, 0), mat="log_dark", bevel=0.02, parent=barn)
    ww = make_empty("ANIM_WATERWHEEL", (wx, 0.25, 1.18), parent=barn)
    wheel_r = 1.18
    for sx in (-0.26, 0.26):
        add_torus(f"ww_rim_{sx}", wheel_r, 0.085, maj_segs=18, min_segs=6, loc=(sx, 0, 0),
                  rot=(0, math.pi * 0.5, 0), mat="log_warm", parent=ww)
    for si in range(8):
        a = (si / 8.0) * math.tau
        for sx in (-0.26, 0.26):
            add_box(f"ww_sp_{si}_{sx}", (0.07, 0.10, wheel_r * 1.96), loc=(sx, 0, 0),
                    rot=(a, 0, 0), mat="timber_plank", bevel=0.012, segs=1, parent=ww)
        py, pz = math.cos(a) * wheel_r, math.sin(a) * wheel_r
        add_box(f"ww_pad_{si}", (0.58, 0.08, 0.30), loc=(0, py, pz),
                rot=(a + math.pi * 0.5, 0, 0), mat="timber_honey", bevel=0.015, segs=1, parent=ww)
    add_cylinder("ww_hub", 0.24, 0.24, 0.68, segs=10, loc=(0, 0, 0), rot=(0, math.pi * 0.5, 0), mat="iron_dark", bevel=0.02, parent=ww)

    # Clean Crystal Millstream strictly outside the right stone foundation wall (ZERO floor overlap!)
    stream_pts = [
        (wx + 0.04,  2.85),
        (wx + 0.06,  1.45),
        (wx + 0.02,  0.15),
        (wx + 0.04, -1.25),
        (wx - 0.18, -2.55),
    ]
    for i in range(len(stream_pts) - 1):
        p0, p1 = stream_pts[i], stream_pts[i + 1]
        mx, my = (p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5
        seg_l = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 0.32
        seg_a = math.atan2(p1[1] - p0[1], p1[0] - p0[0])
        add_box(f"st_bed_{i}", (seg_l, 1.18, 0.05), loc=(mx, my, 0.01), rot=(0, 0, seg_a), mat="ice_deep", bevel=0.02, segs=1, parent=barn)
        add_box(f"stream_{i}", (seg_l, 1.12, 0.04), loc=(mx, my, 0.055), rot=(0, 0, seg_a), mat="water_stream", bevel=0.015, segs=1, parent=barn)
    # Sculpted river cobbles strictly along outer creek bank!
    rng = random.Random(909)
    for i, (sx, sy) in enumerate(stream_pts):
        for side in (-1, 1):
            rx = sx + side * (0.64 + rng.uniform(-0.04, 0.08))
            ry = sy + rng.uniform(-0.18, 0.18)
            if rx < bw * 0.5 + 0.24:
                continue
            add_ico(f"creek_rk_{i}_{side}", rng.uniform(0.18, 0.26), subdiv=1, loc=(rx, ry, 0.11),
                    scale=(1.2, 1.0, 0.65), mat=rng.choice(("cobble_light", "cobble_mid", "stone_warm")), seed=i * 5 + side, parent=barn)

    # Framing snow-dusted pine trees cleanly BEHIND the millstream (never blocking waterwheel!)
    add_sculpted_pine("ws_p1", loc=(3.82, 2.85, 0.0), scale=1.08, seed=911, parent=root)
    add_sculpted_pine("ws_p2", loc=(3.95, 0.95, 0.0), scale=0.88, seed=912, parent=root)

    bake_scene_ao(ao_radius=1.20, ao_strength=0.38)
    export_glb(os.path.join(OUT_MODELS, "workshop.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "09_workshop.png"),
        cam_loc=(11.5, -11.8, 8.8),
        target=(-0.2, 0.0, 1.55),
        extra_lights=[(-0.78, -0.1, 2.95, 260.0, (1.0, 0.78, 0.44)), (-1.1, 1.9, 1.0, 140.0, (1.0, 0.60, 0.22))],
    )


# ===========================================================================
# 10 | WINDMILL & BAKERY
# ===========================================================================
def build_10_windmill_bakery():
    reset_scene()
    root = make_empty("Diorama_10_WindmillBakery")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # --- Tapered Stone & Timber Windmill Tower cleanly left-forward (100% sail clearance!) ---
    wm = make_empty("windmill", (-1.92, 0.25, 0.0), (0, 0, -0.18), parent=root)
    # Stone lower base drum (octagonal)
    add_cylinder("wm_base", 1.38, 1.18, 1.35, segs=8, loc=(0, 0, 0.68), mat="stone_warm", bevel=0.04, parent=wm)
    # Tapered cream plaster upper tower + wooden trim rings
    add_cylinder("wm_shaft", 1.16, 0.84, 2.55, segs=8, loc=(0, 0, 1.35 + 1.27), mat="plaster_cream", bevel=0.03, parent=wm)
    add_torus("wm_ring1", 1.18, 0.075, maj_segs=16, min_segs=6, loc=(0, 0, 1.36), mat="log_warm", parent=wm)
    add_torus("wm_ring2", 0.90, 0.068, maj_segs=16, min_segs=6, loc=(0, 0, 3.82), mat="log_dark", parent=wm)
    # Sculpted conical snow-dusted windmill cap!
    add_cylinder("wm_cap_w", 1.06, 0.10, 1.05, segs=8, loc=(0, 0, 4.34), mat="log_dark", bevel=0.03, parent=wm)
    add_cylinder("wm_cap_s", 1.10, 0.08, 1.02, segs=8, loc=(0, 0, 4.44), mat="snow", bevel=0.04, parent=wm)
    # Arched wooden windmill door + warm upper glowing window
    add_box("wm_door_f", (0.76, 0.16, 1.18), loc=(0, -1.26, 0.59), mat="log_dark", bevel=0.025, segs=1, parent=wm)
    add_box("wm_door",   (0.58, 0.14, 1.08), loc=(0, -1.30, 0.55), mat="timber_honey", bevel=0.02, segs=1, parent=wm)
    add_multipane_window("wm_win", 0.58, 0.66, loc=(0, -1.04, 2.48), mat_frame="log_dark", parent=wm)

    # Rotating 4-Sail Lattice Windmill Hub (`ANIM_SAILS` facing -Y front with full 360-deg clearance!)
    add_cylinder("wm_nacelle", 0.24, 0.20, 0.78, segs=10, loc=(0, -1.08, 3.78), rot=(math.pi * 0.5, 0, 0), mat="log_dark", bevel=0.02, parent=wm)
    sails = make_empty("ANIM_SAILS", (0, -1.42, 3.78), (0, math.radians(22), 0), parent=wm)
    add_sphere("sail_hub", 0.24, segs=10, rings=8, loc=(0, -0.05, 0), mat="brass", parent=sails)
    sail_len = 2.02
    for i in range(4):
        ang = i * math.pi * 0.5 + math.pi * 0.25
        arm = make_empty(f"sail_arm_{i}", (0, 0, 0), (0, ang, 0), parent=sails)
        # Main wooden spar extending along +Z in arm's local frame (rotated in X-Z plane via rot Y!)
        add_box(f"sp_{i}", (0.10, 0.10, sail_len), loc=(0, 0, sail_len * 0.5 + 0.12), mat="log_dark", bevel=0.015, segs=1, parent=arm)
        # Offset wooden sail lattice panel + cream canvas sailcloth!
        add_box(f"canvas_{i}", (0.58, 0.04, sail_len - 0.56), loc=(0.33, 0.02, sail_len * 0.5 + 0.34), mat="awning_cream", bevel=0.008, segs=1, parent=arm)
        # Outer border rails + 4 cross rungs for unmistakable Dutch windmill silhouette!
        add_box(f"s_out_{i}", (0.06, 0.07, sail_len - 0.52), loc=(0.62, 0.0, sail_len * 0.5 + 0.34), mat="log_warm", bevel=0.01, segs=1, parent=arm)
        for ri in range(4):
            rz = 0.64 + ri * 0.40
            add_box(f"s_rng_{i}_{ri}", (0.64, 0.07, 0.055), loc=(0.32, 0.0, rz), mat="log_warm", bevel=0.008, segs=1, parent=arm)

    # --- Attached Cozy Snowy Bakery Cottage on Right (+X, clean clearance from windmill sails!) ---
    bak = make_empty("bakery", (1.62, 0.55, 0.0), parent=root)
    bw, bd, bh = 2.95, 2.65, 1.78
    ridge_h = 1.42
    add_box("bak_found", (bw + 0.16, bd + 0.16, 0.28), loc=(0, 0, 0.14), mat="cobble_mid", bevel=0.04, segs=1, parent=bak)
    add_box("bak_walls", (bw, bd, bh), loc=(0, 0, 0.24 + bh * 0.5), mat="plaster_cream", bevel=0.04, segs=1, parent=bak)
    add_gable_wall("bak_gable", bw, bd, ridge_h, loc=(0, 0, 0.24 + bh), mat="plaster_warm", parent=bak)
    # Half-timber framing beams on front & right walls!
    for sx in (-bw * 0.48, 0.0, bw * 0.48):
        add_box(f"bak_tm_{sx}", (0.12, bd + 0.08, bh), loc=(sx, 0, 0.24 + bh * 0.5), mat="log_dark", bevel=0.015, segs=1, parent=bak)
    add_box("bak_tm_mid", (bw + 0.08, bd + 0.08, 0.12), loc=(0, 0, 0.24 + bh), mat="log_dark", bevel=0.015, segs=1, parent=bak)
    # Thick snow-blanketed pitched bakery roof + charming attic dormer window & firewood stack (matching high-res ref 10!)
    add_prism_roof("bak_roof_w", bw, bd, ridge_h, overhang=0.36, thickness=0.14, loc=(0, 0, 0.20 + bh), mat="log_dark", snow_puff=0.0, parent=bak)
    add_prism_roof("bak_roof_s", bw + 0.08, bd + 0.10, ridge_h + 0.02, overhang=0.40, thickness=0.26, loc=(0, 0, 0.34 + bh), mat="snow", snow_puff=0.07, seed=1001, parent=bak)
    bdm = make_empty("bak_dormer", (-0.52, -0.82, bh + 0.82), (0, 0, 0), parent=bak)
    add_box("bdm_b", (0.86, 0.78, 0.64), loc=(0, 0, 0.28), mat="plaster_cream", bevel=0.025, segs=1, parent=bdm)
    add_prism_roof("bdm_r", 0.96, 0.88, 0.44, overhang=0.12, thickness=0.14, loc=(0, 0, 0.58), mat="snow", snow_puff=0.04, seed=1019, parent=bdm)
    add_multipane_window("bdm_w", 0.48, 0.44, loc=(0, -0.41, 0.34), mat_frame="log_dark", snow_sill=False, parent=bdm)
    add_firewood_pile("bak_wood", loc=(2.42, -1.65, 0.0), rot_z=-0.28, scale=0.88, parent=root)
    # Smoking stone bakery chimney!
    add_stone_chimney("bak_chim", w=0.62, d=0.62, h=1.42, loc=(0.68, 0.35, bh + 0.92), parent=bak)
    add_rising_smoke("bak_smoke", loc=(0.68, 0.35, bh + 2.52), scale=0.88, drift=(0.22, 0.14), parent=bak)
    # Warm glowing bakery storefront display window + striped red-and-cream awning + loaves!
    add_multipane_window("bak_shop_w", 1.15, 0.88, loc=(0.56, -bd * 0.5 - 0.04, 1.05), mat_frame="log_dark", snow_sill=True, parent=bak)
    # Striped bakery awning above shop window
    for ai in range(5):
        ax = 0.02 + ai * 0.27
        add_box(f"bak_aw_{ai}", (0.26, 0.62, 0.08), loc=(ax, -bd * 0.5 - 0.28, 1.62), rot=(0.45, 0, 0),
                mat="awning_red" if ai % 2 == 0 else "awning_cream", bevel=0.012, segs=1, parent=bak)
    # Bakery wooden front door + side glowing window
    add_box("bak_door", (0.72, 0.12, 1.24), loc=(-0.72, -bd * 0.5 - 0.05, 0.86), mat="timber_honey", bevel=0.02, segs=1, parent=bak)
    add_multipane_window("bak_side_w", 0.82, 0.78, loc=(bw * 0.5 + 0.05, 0.0, 1.12), rot=(0, 0, math.pi * 0.5), mat_frame="log_dark", parent=bak)

    # Rustic wooden fences, lantern post, stepping stones & framing pines!
    add_wooden_fence("wb_f1", (-3.85, -3.25), (-1.45, -3.25), posts=3, parent=root)
    add_wooden_fence("wb_f2", (1.65, -3.25),  (3.85, -3.25),  posts=3, parent=root)
    add_lantern_post("wb_lamp", loc=(-2.35, -2.15, 0.0), height=1.95, parent=root)
    for i, (px, py) in enumerate([(0.65, -1.75), (0.35, -2.42), (0.58, -3.12)]):
        add_cylinder(f"wb_st_{i}", 0.34, 0.31, 0.10, segs=7, loc=(px, py, 0.03), mat="cobble_light", bevel=0.02, parent=root)
    add_sculpted_pine("wb_p1", loc=(-3.58, 1.25, 0.0), scale=1.15, seed=1011, parent=root)
    add_sculpted_pine("wb_p2", loc=(-2.85, 3.25, 0.0), scale=1.02, seed=1012, parent=root)
    add_sculpted_pine("wb_p3", loc=(3.68, 2.25, 0.0),  scale=1.06, seed=1013, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.45)
    export_glb(os.path.join(OUT_MODELS, "windmillBakery.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "10_windmillBakery.png"), cam_loc=(11.5, -11.8, 9.0), target=(0.0, 0.2, 1.85))


# ===========================================================================
# 11 | NUTCRACKER GUARD
# ===========================================================================
def add_nutcracker_soldier(name, loc=(0, 0, 0), rot_z=0.0, scale=1.0,
                           tunic_mat="festive_red", staff_side=1, parent=None):
    """Tall painted ceremonial Nutcracker soldier with shako hat, white mustache, gold epaulets & halberd!"""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    g.scale = Vector((scale, scale, scale))

    # Decorative crimson-and-gold round pedestal base
    add_cylinder(f"{name}_ped", 0.56, 0.50, 0.22, segs=12, loc=(0, 0, 0.11), mat="crimson_dark", bevel=0.025, parent=g)
    add_torus(f"{name}_pedg", 0.52, 0.032, maj_segs=14, min_segs=6, loc=(0, 0, 0.22), mat="festive_gold", parent=g)

    # Glossy black boots + royal blue trousers
    for sx in (-0.17, 0.17):
        add_box(f"{name}_ft_{sx}", (0.20, 0.34, 0.16), loc=(sx, -0.04, 0.30), mat="loco_black", bevel=0.03, segs=1, parent=g)
        add_cylinder(f"{name}_bt_{sx}", 0.12, 0.13, 0.50, segs=10, loc=(sx, 0, 0.58), mat="loco_black", bevel=0.02, parent=g)
        add_cylinder(f"{name}_lg_{sx}", 0.125, 0.135, 0.42, segs=10, loc=(sx, 0, 1.00), mat="coat_navy", bevel=0.015, parent=g)

    # Festive Military Tunic + Black Belt + Gold Buckle + Gold Cross-Straps & Epaulets!
    add_cylinder(f"{name}_skirt", 0.34, 0.28, 0.32, segs=12, loc=(0, 0, 1.24), mat=tunic_mat, bevel=0.025, parent=g)
    add_box(f"{name}_torso", (0.58, 0.42, 0.86), loc=(0, 0, 1.72), mat=tunic_mat, bevel=0.06, segs=2, parent=g)
    add_box(f"{name}_belt",  (0.62, 0.46, 0.14), loc=(0, 0, 1.40), mat="loco_black", bevel=0.02, segs=1, parent=g)
    add_box(f"{name}_buck",  (0.18, 0.08, 0.16), loc=(0, -0.24, 1.40), mat="festive_gold", bevel=0.015, segs=1, parent=g)
    # 3 Horizontal gold military chest frogs + buttons
    for bi, bz in enumerate((1.62, 1.80, 1.98)):
        add_box(f"{name}_frg_{bi}", (0.38, 0.05, 0.045), loc=(0, -0.22, bz), mat="festive_gold", bevel=0.008, segs=1, parent=g)
        for bx in (-0.18, 0.18):
            add_sphere(f"{name}_btn_{bi}_{bx}", 0.038, segs=6, rings=5, loc=(bx, -0.24, bz), mat="festive_gold", parent=g)
    # Golden shoulder epaulets + straight arms + white gloves
    for sx in (-1, 1):
        add_sphere(f"{name}_ep_{sx}", 0.14, segs=8, rings=6, loc=(sx * 0.36, 0, 2.08), scale=(1.1, 1.0, 0.72), mat="festive_gold", parent=g)
        add_cylinder(f"{name}_arm_{sx}", 0.095, 0.105, 0.72, segs=8, loc=(sx * 0.39, -0.02, 1.66), mat=tunic_mat, bevel=0.02, parent=g)
        add_sphere(f"{name}_glv_{sx}", 0.105, segs=8, rings=6, loc=(sx * 0.39, -0.04, 1.26), mat="white_fur", parent=g)

    # Painted Nutcracker Head + Rosy Cheeks + Sculpted White Mustache & Goatee Beard!
    add_cylinder(f"{name}_head", 0.25, 0.25, 0.52, segs=12, loc=(0, 0, 2.40), mat="skin_peach", bevel=0.04, parent=g)
    # Eyes & rosy cheeks
    for sx in (-0.10, 0.10):
        add_sphere(f"{name}_eye_{sx}", 0.035, segs=6, rings=5, loc=(sx, -0.24, 2.48), mat="loco_black", parent=g)
        add_sphere(f"{name}_chk_{sx}", 0.048, segs=6, rings=5, loc=(sx * 1.45, -0.22, 2.38), mat="festive_red", parent=g)
    add_sphere(f"{name}_nose", 0.052, segs=8, rings=6, loc=(0, -0.26, 2.42), mat="skin_peach", parent=g)
    # Curly white mustache wings + white goatee beard + side hair puffs
    for sx in (-1, 1):
        add_ico(f"{name}_mst_{sx}", 0.095, subdiv=1, loc=(sx * 0.12, -0.26, 2.33), scale=(1.45, 0.65, 0.65), mat="white_fur", parent=g)
        add_ico(f"{name}_hr_{sx}",  0.11, subdiv=1, loc=(sx * 0.25, 0.04, 2.42), scale=(0.65, 1.15, 1.35), mat="white_fur", parent=g)
    add_box(f"{name}_beard", (0.20, 0.10, 0.24), loc=(0, -0.24, 2.18), mat="white_fur", bevel=0.03, segs=1, parent=g)

    # Tall Ceremonial Shako Hat with gold visor, gold band & crest medallion!
    add_cylinder(f"{name}_hat", 0.28, 0.32, 0.62, segs=12, loc=(0, 0, 2.94), mat="loco_black", bevel=0.03, parent=g)
    add_torus(f"{name}_hband", 0.30, 0.035, maj_segs=14, min_segs=6, loc=(0, 0, 2.74), mat="festive_gold", parent=g)
    add_box(f"{name}_visor", (0.42, 0.22, 0.05), loc=(0, -0.24, 2.66), rot=(0.25, 0, 0), mat="festive_gold", bevel=0.015, segs=1, parent=g)
    add_sphere(f"{name}_crest", 0.085, segs=8, rings=6, loc=(0, -0.31, 2.98), mat="festive_gold", parent=g)

    # Tall Gleaming Ceremonial Halberd / Golden Staff held cleanly at the soldier's side!
    sx = staff_side * 0.44
    add_cylinder(f"{name}_stf", 0.036, 0.036, 2.85, segs=8, loc=(sx, -0.06, 1.62), mat="timber_honey", bevel=0.008, parent=g)
    add_cylinder(f"{name}_spr", 0.11, 0.01, 0.36, segs=4, loc=(sx, -0.06, 3.18), mat="festive_gold", bevel=0.01, parent=g)
    add_box(f"{name}_axe", (0.24, 0.04, 0.26), loc=(sx + staff_side * 0.10, -0.06, 2.90), mat="festive_gold", bevel=0.012, segs=1, parent=g)
    return g


def build_11_nutcracker():
    reset_scene()
    root = make_empty("Diorama_11_Nutcracker")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Cobblestone guard courtyard path leading cleanly from the sentry house!
    rng = random.Random(111)
    for row in range(6):
        for col in range(3):
            px = (col - 1) * 0.72 + (0.14 if row % 2 else -0.14)
            py = -0.35 - row * 0.68
            add_box(f"nc_cob_{row}_{col}", (0.60, 0.56, 0.10), loc=(px, py, 0.04),
                    rot=(0, 0, rng.uniform(-0.08, 0.08)),
                    mat=rng.choice(("cobble_light", "cobble_mid")), bevel=0.025, segs=1, parent=root)

    # Festive Red-and-White Striped Guardhouse centered back!
    gh = make_empty("guardhouse", (0.0, 0.85, 0.0), parent=root)
    gw, gd, gh_h = 2.65, 2.35, 2.65
    ridge_h = 1.25
    add_box("gh_base", (gw + 0.22, gd + 0.22, 0.24), loc=(0, 0, 0.12), mat="cobble_mid", bevel=0.04, segs=1, parent=gh)
    add_box("gh_core", (gw, gd, gh_h), loc=(0, 0, 0.24 + gh_h * 0.5), mat="festive_red", bevel=0.04, segs=1, parent=gh)
    # Crisp white vertical festive stripes wrapping front & side walls!
    for sx in (-1.08, -0.58, 0.58, 1.08):
        add_box(f"gh_stF_{sx}", (0.24, 0.06, gh_h), loc=(sx, -gd * 0.5 - 0.01, 0.24 + gh_h * 0.5), mat="icing_white", bevel=0.01, segs=1, parent=gh)
    for sy in (-0.75, 0.0, 0.75):
        for sx in (-1, 1):
            add_box(f"gh_stS_{sx}_{sy}", (0.06, 0.26, gh_h), loc=(sx * (gw * 0.5 + 0.01), sy, 0.24 + gh_h * 0.5), mat="icing_white", bevel=0.01, segs=1, parent=gh)
    # Recessed dark-crimson arched sentry doorway framed in crisp white trim!
    add_box("gh_arch_f", (1.28, 0.14, 1.88), loc=(0, -gd * 0.5 - 0.03, 1.16), mat="icing_white", bevel=0.03, segs=1, parent=gh)
    add_box("gh_arch_i", (0.98, 0.16, 1.72), loc=(0, -gd * 0.5 - 0.05, 1.08), mat="crimson_dark", bevel=0.02, segs=1, parent=gh)
    add_cylinder("gh_arch_t", 0.49, 0.49, 0.16, segs=12, loc=(0, -gd * 0.5 - 0.05, 1.94), rot=(math.pi * 0.5, 0, 0), mat="crimson_dark", bevel=0.01, parent=gh)
    add_torus("gh_arch_ring", 0.56, 0.085, maj_segs=16, min_segs=6, loc=(0, -gd * 0.5 - 0.04, 1.94), rot=(math.pi * 0.5, 0, 0), mat="icing_white", parent=gh)
    # Glowing lantern tucked inside sentry booth arch!
    add_sphere("gh_lamp", 0.14, segs=8, rings=6, loc=(0, -gd * 0.5 - 0.02, 2.08), mat="lantern_glow", parent=gh)
    # Gable + thick snow-capped roof + large holiday holly wreath!
    add_gable_wall("gh_gab", gw, gd, ridge_h, loc=(0, 0, 0.24 + gh_h), mat="festive_red", parent=gh)
    add_prism_roof("gh_rw", gw + 0.08, gd + 0.10, ridge_h, overhang=0.36, thickness=0.14, loc=(0, 0, 0.20 + gh_h), mat="festive_green", snow_puff=0.0, parent=gh)
    add_prism_roof("gh_rs", gw + 0.14, gd + 0.16, ridge_h + 0.02, overhang=0.40, thickness=0.28, loc=(0, 0, 0.34 + gh_h), mat="snow", snow_puff=0.07, seed=1101, parent=gh)
    add_wreath("gh_wreath", loc=(0, -gd * 0.5 - 0.14, 2.75), rot=(math.pi * 0.5, 0, 0), radius=0.42, parent=gh)

    # TWO Tall Painted Ceremonial Nutcracker Soldiers flanking the guardhouse!
    add_nutcracker_soldier("ANIM_NUTCRACKER_L", loc=(-1.95, -0.82, 0.0), rot_z=0.18,  scale=1.18, tunic_mat="festive_red", staff_side=-1, parent=root)
    add_nutcracker_soldier("ANIM_NUTCRACKER_R", loc=(1.95, -0.82, 0.0),  rot_z=-0.18, scale=1.18, tunic_mat="festive_red", staff_side=1,  parent=root)

    # Festive scattered gift boxes around the soldiers & path!
    add_gift_box("nc_g1", (0.58, 0.54, 0.52), loc=(-2.85, -2.15, 0.0), rot_z=0.35,  mat_box="festive_gold", mat_ribbon="festive_red", parent=root)
    add_gift_box("nc_g2", (0.52, 0.52, 0.58), loc=(0.82, -2.95, 0.0),  rot_z=-0.28, mat_box="festive_blue", mat_ribbon="icing_white", parent=root)
    add_gift_box("nc_g3", (0.56, 0.50, 0.48), loc=(1.42, -2.55, 0.0),  rot_z=0.22,  mat_box="festive_red",  mat_ribbon="festive_gold", parent=root)
    add_gift_box("nc_g4", (0.48, 0.48, 0.44), loc=(-1.15, -2.85, 0.0), rot_z=-0.18, mat_box="festive_green", mat_ribbon="festive_gold", parent=root)

    # Snow-frosted pine trees framing the left & right flanks (clear of both pedestals!)
    add_sculpted_pine("nc_p1", loc=(-3.48, 1.35, 0.0), scale=1.18, seed=1111, parent=root)
    add_sculpted_pine("nc_p2", loc=(-3.45, -0.35, 0.0), scale=0.88, seed=1112, parent=root)
    add_sculpted_pine("nc_p3", loc=(3.48, 1.35, 0.0),  scale=1.18, seed=1113, parent=root)
    add_sculpted_pine("nc_p4", loc=(3.55, -0.25, 0.0), scale=0.88, seed=1114, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.45)
    export_glb(os.path.join(OUT_MODELS, "nutcracker.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "11_nutcracker.png"), cam_loc=(11.2, -11.5, 8.8), target=(0.0, 0.0, 1.65))


# ===========================================================================
# 12 | WINTER CAMP & IGLOO (Seamless Tightly Fitted Curved Snow-Block Dome!)
# ===========================================================================
def build_12_igloo_camp():
    reset_scene()
    root = make_empty("Diorama_12_IglooCamp")
    add_diorama_base(size=10.0, style="snow", parent=root)

    import bmesh
    from kit import finish_bmesh

    # --- Seamless Tightly-Fitted Curved Snow-Block Igloo with a REAL Open Walk-In Archway Hole! ---
    ig = make_empty("igloo", (0.28, 1.25, 0.0), (0, 0, 0.22), parent=root)
    R = 2.02
    H_SCALE = 0.96

    # Build contoured spherical curved trapezoid snow-blocks with razor-tight seams AND a real cutout doorway!
    # Also build an inner mortar shell AND hollow glowing interior chamber that BOTH cut out the exact archway!
    bm_bl = bmesh.new()
    bm_bl2 = bmesh.new()
    bm_seam = bmesh.new()
    bm_inside = bmesh.new()

    bands = [
        (0.0,  14.0, 16),
        (14.0, 28.0, 16),
        (28.0, 42.0, 14),
        (42.0, 56.0, 12),
        (56.0, 69.0, 10),
        (69.0, 81.0,  6),
    ]
    d_lat = math.radians(0.85)

    def sph(rad, lat, lon):
        return (rad * math.cos(lat) * math.cos(lon),
                rad * math.cos(lat) * math.sin(lon),
                rad * H_SCALE * math.sin(lat))

    for bi, (lat0_d, lat1_d, n_seg) in enumerate(bands):
        lat0_full = math.radians(lat0_d)
        lat1_full = math.radians(lat1_d)
        lat0 = lat0_full + d_lat
        lat1 = lat1_full - d_lat
        d_lon = (math.tau / n_seg) * 0.032
        for k in range(n_seg):
            a0_full = ((k + (0.5 if bi % 2 else 0.0)) / n_seg) * math.tau
            a1_full = ((k + 1.0 + (0.5 if bi % 2 else 0.0)) / n_seg) * math.tau
            a0 = a0_full + d_lon
            a1 = a1_full - d_lon
            amid = (a0 + a1) * 0.5
            lat_mid = (lat0_full + lat1_full) * 0.5
            mx, my, mz = sph(R, lat_mid, amid)
            # Exact semicircular tunnel hole cutout matching tun_r_in = 0.66 (ZERO side cheek gaps!)
            in_door_hole = (my < -0.5) and (mx * mx + max(0.0, mz - 0.14) ** 2 < 0.72 ** 2)
            if in_door_hole:
                continue

            # 1. Outer beveled curved snow block
            target_bm = bm_bl if (bi + k) % 4 != 0 else bm_bl2
            r_in = R - 0.07
            r_out = R + 0.045
            vi0 = target_bm.verts.new(sph(r_in,  lat0, a0))
            vi1 = target_bm.verts.new(sph(r_in,  lat0, a1))
            vi2 = target_bm.verts.new(sph(r_in,  lat1, a1))
            vi3 = target_bm.verts.new(sph(r_in,  lat1, a0))
            vo0 = target_bm.verts.new(sph(r_out, lat0, a0))
            vo1 = target_bm.verts.new(sph(r_out, lat0, a1))
            vo2 = target_bm.verts.new(sph(r_out, lat1, a1))
            vo3 = target_bm.verts.new(sph(r_out, lat1, a0))
            target_bm.faces.new((vo0, vo1, vo2, vo3))
            target_bm.faces.new((vi0, vi1, vo1, vo0))
            target_bm.faces.new((vi1, vi2, vo2, vo1))
            target_bm.faces.new((vi2, vi3, vo3, vo2))
            target_bm.faces.new((vi3, vi0, vo0, vo3))

            # 2. Airtight seam backing shell overlapping slightly so ZERO light ever leaks through mortar seams!
            rs = R - 0.05
            ov = 0.008
            vs0 = bm_seam.verts.new(sph(rs, max(0.0, lat0_full - ov), a0_full - ov))
            vs1 = bm_seam.verts.new(sph(rs, max(0.0, lat0_full - ov), a1_full + ov))
            vs2 = bm_seam.verts.new(sph(rs, lat1_full + ov, a1_full + ov))
            vs3 = bm_seam.verts.new(sph(rs, lat1_full + ov, a0_full - ov))
            bm_seam.faces.new((vs0, vs1, vs2, vs3))

            # 3. Hollow warm interior chamber wall (inward-facing normals so looking INTO the hole sees deep glowing interior!)
            rc = R - 0.14
            vc0 = bm_inside.verts.new(sph(rc, lat0_full, a0_full))
            vc1 = bm_inside.verts.new(sph(rc, lat0_full, a1_full))
            vc2 = bm_inside.verts.new(sph(rc, lat1_full, a1_full))
            vc3 = bm_inside.verts.new(sph(rc, lat1_full, a0_full))
            bm_inside.faces.new((vc3, vc2, vc1, vc0))  # reversed winding -> faces INWARD!

    # Smooth slightly-domed keystone snow cap sealing the crown seamlessly!
    cap_lat = math.radians(80.5)
    cap_top = bm_bl.verts.new((0, 0, (R + 0.05) * H_SCALE))
    cap_seam_top = bm_seam.verts.new((0, 0, (R - 0.04) * H_SCALE))
    cap_in_top = bm_inside.verts.new((0, 0, (R - 0.14) * H_SCALE))
    cap_ring, cap_seam_ring, cap_in_ring = [], [], []
    for i in range(12):
        a = (i / 12.0) * math.tau
        cap_ring.append(bm_bl.verts.new(sph(R + 0.045, cap_lat, a)))
        cap_seam_ring.append(bm_seam.verts.new(sph(R - 0.04, cap_lat - 0.02, a)))
        cap_in_ring.append(bm_inside.verts.new(sph(R - 0.14, cap_lat, a)))
    for i in range(12):
        ni = (i + 1) % 12
        bm_bl.faces.new((cap_top, cap_ring[i], cap_ring[ni]))
        bm_seam.faces.new((cap_seam_top, cap_seam_ring[i], cap_seam_ring[ni]))
        bm_inside.faces.new((cap_in_top, cap_in_ring[ni], cap_in_ring[i]))

    finish_bmesh(bm_bl,     "ig_blocks_main", "snow", smooth=False, parent=ig)
    finish_bmesh(bm_bl2,    "ig_blocks_alt",  "snow_blue", smooth=False, parent=ig)
    finish_bmesh(bm_seam,   "ig_mortar_open", "snow_seam", smooth=False, parent=ig, recalc=False)
    finish_bmesh(bm_inside, "ig_interior",    "igloo_glow", smooth=True, parent=ig, recalc=False)

    # Seamless Smooth Curved Barrel-Vault Entrance Tunnel (tun_r_out=0.92 hugs dome with ZERO side gaps!)
    bm_tun = bmesh.new()
    tun_r_in = 0.64
    tun_r_out = 0.92
    tun_rings = [-(R - 0.48), -(R - 0.04), -(R + 0.42), -(R + 0.86)]
    arch_segs = 10
    for ri in range(len(tun_rings) - 1):
        y0 = tun_rings[ri] - 0.014
        y1 = tun_rings[ri + 1] + 0.014
        for ai in range(arch_segs):
            a0 = (ai / arch_segs) * math.pi + 0.015
            a1 = ((ai + 1) / arch_segs) * math.pi - 0.015
            def arc_p(rad, ang, yv):
                return (math.cos(ang) * rad, yv, max(0.0, 0.14 + math.sin(ang) * rad * 1.06))
            p_i00 = bm_tun.verts.new(arc_p(tun_r_in,  a0, y0))
            p_i10 = bm_tun.verts.new(arc_p(tun_r_in,  a1, y0))
            p_i11 = bm_tun.verts.new(arc_p(tun_r_in,  a1, y1))
            p_i01 = bm_tun.verts.new(arc_p(tun_r_in,  a0, y1))
            p_o00 = bm_tun.verts.new(arc_p(tun_r_out, a0, y0))
            p_o10 = bm_tun.verts.new(arc_p(tun_r_out, a1, y0))
            p_o11 = bm_tun.verts.new(arc_p(tun_r_out, a1, y1))
            p_o01 = bm_tun.verts.new(arc_p(tun_r_out, a0, y1))
            bm_tun.faces.new((p_o00, p_o01, p_o11, p_o10))
            bm_tun.faces.new((p_i00, p_i10, p_i11, p_i01))
            bm_tun.faces.new((p_i01, p_i11, p_o11, p_o01))
            bm_tun.faces.new((p_i00, p_o00, p_o10, p_i10))
            bm_tun.faces.new((p_i00, p_i01, p_o01, p_o00))
            bm_tun.faces.new((p_i10, p_o10, p_o11, p_i11))
    finish_bmesh(bm_tun, "ig_tunnel_vault", "snow", smooth=False, parent=ig)

    # Cozy warm lantern + glowing hearth rug sitting DEEP INSIDE the hollow igloo chamber (y = 0.25)!
    add_cylinder("ig_in_floor", R - 0.28, R - 0.28, 0.04, segs=16, loc=(0, 0.0, 0.02), mat="timber_honey", bevel=0.01, parent=ig)
    add_cylinder("ig_in_lamp",  0.22, 0.16, 0.36, segs=8, loc=(0, 0.25, 0.20), mat="lantern_glow", bevel=0.03, parent=ig)

    # --- Crackling Campfire with Stone Ring & Crossed Charred Logs on Front-Left! ---
    cf = make_empty("campfire", (-2.28, -1.38, 0.0), parent=root)
    for si in range(10):
        a = (si / 10.0) * math.tau
        sr = 0.76 + (0.04 if si % 2 else -0.03)
        add_ico(f"cf_st_{si}", 0.20, subdiv=1, loc=(math.cos(a) * sr, math.sin(a) * sr, 0.12),
                scale=(1.15, 0.95, 0.72), mat="cobble_mid" if si % 2 == 0 else "stone_warm", seed=1200 + si, parent=cf)
    for li in range(4):
        a = li * math.pi * 0.25 + 0.2
        add_cylinder(f"cf_lg_{li}", 0.085, 0.08, 0.95, segs=7, loc=(0, 0, 0.16 + li * 0.03),
                     rot=(0.18, math.pi * 0.5, a), mat="log_dark", bevel=0.015, parent=cf)
    add_campfire_flames("cf_flames", loc=(0, 0, 0.18), scale=1.42, parent=cf)

    # Stacked firewood pile & rustic log seating beside campfire!
    add_firewood_pile("camp_wood", loc=(-3.18, 0.52, 0.0), rot_z=0.52, scale=1.08, parent=root)
    add_cylinder("seat_log", 0.22, 0.21, 1.55, segs=8, loc=(-1.35, -3.02, 0.20), rot=(0, math.pi * 0.5, 0.32), mat="log_warm", bevel=0.025, parent=root)

    # Lone Sculpted Standing Reindeer with generous clearance in the Right Snowy Clearing (zero tunnel graze!)
    add_reindeer("ANIM_REINDEER_IDLE", loc=(3.48, -0.95, 0.0), rot_z=-2.42, scale=1.14, pose="stand", harness=False, parent=root)

    # Sculpted evergreen snow-dusted pines framing the winter camp!
    add_sculpted_pine("ig_p1", loc=(-3.42, 2.05, 0.0), scale=1.18, seed=1211, parent=root)
    add_sculpted_pine("ig_p2", loc=(-2.25, 3.25, 0.0), scale=0.96, seed=1212, parent=root)
    add_sculpted_pine("ig_p3", loc=(3.52, 2.15, 0.0),  scale=1.08, seed=1213, parent=root)

    bake_scene_ao(ao_radius=1.15, ao_strength=0.40)
    export_glb(os.path.join(OUT_MODELS, "iglooCamp.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "12_iglooCamp.png"),
        cam_loc=(11.2, -11.4, 8.8),
        target=(0.0, 0.0, 1.25),
        extra_lights=[(-2.28, -1.38, 0.85, 200.0, (1.0, 0.56, 0.18)), (0.65, -0.55, 0.72, 110.0, (1.0, 0.72, 0.30))],
    )


if __name__ == "__main__":
    build_09_workshop()
    build_10_windmill_bakery()
    build_11_nutcracker()
    build_12_igloo_camp()
    print("[DONE] Scenes 09-12 built, baked, exported, and previewed!")
