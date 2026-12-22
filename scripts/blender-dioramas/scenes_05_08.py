"""
Blender 5.1 Diorama Builders: Scenes 05–08
  05 | Winter Steam Train (train.glb)
  06 | Gingerbread Cottage (gingerbreadCottage.glb)
  07 | Christmas Market (market.glb)
  08 | Ice Skating Pond (skatingPond.glb)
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
    add_rising_smoke, add_firewood_pile, add_string_lights, add_skater,
    bake_scene_ao, export_glb, render_preview,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS = os.path.join(REPO_ROOT, "public", "models", "christmas")
OUT_PREVIEWS = os.path.join(SCRIPT_DIR, "previews")


# ===========================================================================
# 05 | WINTER STEAM TRAIN
# ===========================================================================
def build_05_train():
    reset_scene()
    root = make_empty("Diorama_05_Train")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Track bed angled gently along X (slight diagonal for rich 3/4 view)
    trk = make_empty("track_group", (-0.15, 0.35, 0.0), (0, 0, -0.18), parent=root)
    # Raised snowy gravel ballast bed
    add_box("ballast", (8.8, 1.85, 0.14), loc=(0, 0, 0.06), mat="cobble_dark", bevel=0.05, segs=1, parent=trk)
    # Wooden railroad ties (sleepers)
    for i in range(18):
        tx = -4.05 + i * 0.475
        add_box(f"tie_{i}", (0.18, 1.56, 0.09), loc=(tx, 0, 0.14), mat="log_dark", bevel=0.015, segs=1, parent=trk)
    # Twin steel rails
    for sy in (-0.54, 0.54):
        add_box(f"rail_{sy}", (8.6, 0.075, 0.09), loc=(0, sy, 0.22), mat="silver_steel", bevel=0.012, segs=1, parent=trk)

    # Classic Red & Black Steam Locomotive + Coupled Flatbed Gift Car!
    # Faces -X (front-left) like the reference image! Wait: camera is at (+X, -Y) looking at (0,0),
    # so facing -X puts the locomotive front prow + cowcatcher + glowing headlamp prominently on the left-front!
    # Actually let's check reference 05: locomotive faces DOWN-LEFT (-X, -Y), flatbed trails UP-RIGHT (+X, +Y)!
    # With camera at (+11, -11, 8.8), down-left on screen is (-X, -Y), so locomotive facing (-X) in trk rotated by +0.18
    # faces cleanly toward front-left! Let's angle trk at +0.22 so -X points left-front toward viewer!
    trk.rotation_euler = (0, 0, 0.22)

    train = make_empty("ANIM_TRAIN_RIG", (-0.15, 0.0, 0.26), parent=trk)

    # --- Locomotive (x = -2.5 .. +0.3) ---
    # Heavy chassis frame & red buffer beam
    add_box("loco_chassis", (3.05, 1.24, 0.24), loc=(-1.05, 0, 0.42), mat="loco_black", bevel=0.03, segs=1, parent=train)
    add_box("loco_bumper",  (0.18, 1.38, 0.30), loc=(-2.60, 0, 0.42), mat="festive_red", bevel=0.03, segs=1, parent=train)
    # Slanted iron cowcatcher plow at front (-X)!
    add_cylinder("cowcatcher", 0.62, 0.14, 0.66, segs=3, loc=(-2.82, 0, 0.22),
                 rot=(0, -math.pi * 0.5, 0), mat="festive_red", bevel=0.02, parent=train)
    for ci in range(-2, 3):
        add_box(f"cow_bar_{ci}", (0.58, 0.04, 0.05), loc=(-2.84, ci * 0.20, 0.22),
                rot=(0, 0.52, ci * 0.18), mat="loco_black", bevel=0.005, segs=1, parent=train)

    # Cylindrical black boiler + brass boiler bands + front smokebox door
    add_cylinder("boiler", 0.58, 0.56, 2.05, segs=14, loc=(-1.42, 0, 1.06),
                 rot=(0, math.pi * 0.5, 0), mat="loco_black", bevel=0.03, parent=train)
    for bx in (-2.28, -1.78, -1.24, -0.70):
        add_torus(f"band_{bx}", 0.585, 0.032, maj_segs=16, min_segs=6, loc=(bx, 0, 1.06),
                  rot=(0, math.pi * 0.5, 0), mat="brass", parent=train)
    # Smokebox nose cone + bright warm glowing brass headlamp!
    add_cylinder("nose_cap", 0.50, 0.36, 0.14, segs=12, loc=(-2.48, 0, 1.06),
                 rot=(0, math.pi * 0.5, 0), mat="iron_dark", bevel=0.02, parent=train)
    add_cylinder("headlamp_body", 0.17, 0.14, 0.26, segs=10, loc=(-2.52, 0, 1.56),
                 rot=(0, math.pi * 0.5, 0), mat="brass", bevel=0.02, parent=train)
    add_cylinder("headlamp_lens", 0.135, 0.135, 0.05, segs=10, loc=(-2.66, 0, 1.56),
                 rot=(0, math.pi * 0.5, 0), mat="lantern_glow", bevel=0.005, parent=train)

    # Flared tall smokestack + brass rim + steam dome + brass bell!
    add_cylinder("stack_base", 0.16, 0.24, 0.72, segs=10, loc=(-2.12, 0, 1.88), mat="loco_black", bevel=0.02, parent=train)
    add_torus("stack_rim", 0.24, 0.045, maj_segs=12, min_segs=6, loc=(-2.12, 0, 2.24), mat="brass", parent=train)
    add_sphere("steam_dome", 0.26, segs=10, rings=8, loc=(-1.28, 0, 1.66), scale=(1.0, 1.0, 1.18), mat="brass", parent=train)
    add_cylinder("sand_dome", 0.19, 0.16, 0.30, segs=10, loc=(-0.82, 0, 1.68), mat="festive_red", bevel=0.02, parent=train)

    # Billowing low-poly white steam clouds trailing back from smokestack!
    add_rising_smoke("loco_smoke", loc=(-2.12, 0, 2.48), scale=1.35, drift=(0.58, 0.04), parent=train)

    # Crimson Engineer's Cab with glowing multipane side windows & snow-capped curved roof
    add_box("cab_box", (1.22, 1.38, 1.48), loc=(0.06, 0, 1.24), mat="festive_red", bevel=0.04, segs=2, parent=train)
    add_box("cab_trim", (1.28, 1.44, 0.14), loc=(0.06, 0, 0.62), mat="festive_gold", bevel=0.02, segs=1, parent=train)
    for sy in (-1, 1):
        add_box(f"cab_win_{sy}", (0.64, 0.06, 0.56), loc=(0.06, sy * 0.70, 1.46), mat="window_glow", bevel=0.01, segs=1, parent=train)
        add_box(f"cab_wf_{sy}",  (0.72, 0.09, 0.07), loc=(0.06, sy * 0.71, 1.18), mat="brass", bevel=0.01, segs=1, parent=train)
    add_box("cab_roof", (1.48, 1.62, 0.16), loc=(0.04, 0, 2.04), mat="loco_black", bevel=0.04, segs=2, parent=train)
    add_ico("cab_roof_snow", 0.28, subdiv=1, loc=(0.04, 0, 2.18), scale=(2.5, 2.6, 0.42), mat="snow", seed=501, parent=train)

    # 3 Pairs of Spoked Red Driving Wheels + Steel Connecting Side Rods!
    for wi, wx in enumerate((-2.02, -1.14, -0.20)):
        r_wh = 0.28 if wi == 0 else 0.36
        for sy in (-0.64, 0.64):
            add_cylinder(f"wh_{wi}_{sy}", r_wh, r_wh, 0.12, segs=12, loc=(wx, sy, r_wh),
                         rot=(math.pi * 0.5, 0, 0), mat="festive_red", bevel=0.018, parent=train)
            add_torus(f"wh_rim_{wi}_{sy}", r_wh, 0.032, maj_segs=14, min_segs=6, loc=(wx, sy, r_wh),
                      rot=(math.pi * 0.5, 0, 0), mat="silver_steel", parent=train)
            add_cylinder(f"wh_hub_{wi}_{sy}", 0.09, 0.09, 0.16, segs=8, loc=(wx, sy, r_wh),
                         rot=(math.pi * 0.5, 0, 0), mat="brass", bevel=0.01, parent=train)
    for sy in (-0.72, 0.72):
        add_box(f"side_rod_{sy}", (2.05, 0.045, 0.08), loc=(-1.12, sy, 0.34), mat="silver_steel", bevel=0.008, segs=1, parent=train)

    # --- Coupled Flatbed Car carrying 3 Oversized Festive Gifts (x = +1.05 .. +3.55) ---
    add_cylinder("coupler", 0.06, 0.06, 0.58, segs=6, loc=(0.86, 0, 0.42), rot=(0, math.pi * 0.5, 0), mat="iron_dark", bevel=0.01, parent=train)
    add_box("flat_bed", (2.52, 1.34, 0.20), loc=(2.32, 0, 0.54), mat="timber_plank", bevel=0.03, segs=1, parent=train)
    add_box("flat_frame", (2.36, 1.18, 0.16), loc=(2.32, 0, 0.38), mat="iron_dark", bevel=0.02, segs=1, parent=train)
    for wx in (1.56, 3.08):
        for sy in (-0.64, 0.64):
            add_cylinder(f"fwh_{wx}_{sy}", 0.25, 0.25, 0.10, segs=10, loc=(wx, sy, 0.25),
                         rot=(math.pi * 0.5, 0, 0), mat="iron_dark", bevel=0.015, parent=train)
            add_torus(f"fwh_r_{wx}_{sy}", 0.25, 0.028, maj_segs=12, min_segs=6, loc=(wx, sy, 0.25),
                      rot=(math.pi * 0.5, 0, 0), mat="silver_steel", parent=train)

    # 3 Oversized Holiday Gift Boxes piled cleanly on the flatbed!
    add_gift_box("train_g1", (0.78, 0.86, 0.88), loc=(1.55, 0.0, 0.64), rot_z=0.06, mat_box="festive_teal", mat_ribbon="festive_gold", parent=train)
    add_gift_box("train_g2", (0.82, 0.88, 1.02), loc=(2.42, 0.04, 0.64), rot_z=-0.08, mat_box="festive_red", mat_ribbon="festive_gold", parent=train)
    add_gift_box("train_g3", (0.68, 0.78, 0.74), loc=(3.20, -0.02, 0.64), rot_z=0.10, mat_box="festive_gold", mat_ribbon="festive_red", parent=train)

    # Tall Cross-Braced Wooden Watchtower / Signal Tower cleanly BEHIND-RIGHT of flatbed (zero obstruction!)
    wt = make_empty("watchtower", (3.35, 2.25, 0.0), (0, 0, 0.22), parent=root)
    tw_h = 2.65
    for sx in (-0.62, 0.62):
        for sy in (-0.62, 0.62):
            add_box(f"wt_p_{sx}_{sy}", (0.14, 0.14, tw_h), loc=(sx * 0.92, sy * 0.92, tw_h * 0.5),
                    rot=(sy * 0.06, -sx * 0.06, 0), mat="log_warm", bevel=0.02, segs=1, parent=wt)
    # Cross X-braces on all 4 sides
    for face in range(4):
        ang = face * math.pi * 0.5
        fx, fy = math.sin(ang) * 0.58, -math.cos(ang) * 0.58
        for s in (-1, 1):
            add_box(f"wt_br_{face}_{s}", (1.55, 0.07, 0.09), loc=(fx, fy, tw_h * 0.45),
                    rot=(0, s * 0.82, ang), mat="timber_plank", bevel=0.01, segs=1, parent=wt)
    # Upper lookout deck + railings + pitched snow roof
    add_box("wt_deck", (1.68, 1.68, 0.16), loc=(0, 0, tw_h), mat="timber_honey", bevel=0.025, segs=1, parent=wt)
    for sx in (-0.72, 0.72):
        for sy in (-0.72, 0.72):
            add_box(f"wt_up_{sx}_{sy}", (0.11, 0.11, 1.12), loc=(sx, sy, tw_h + 0.58), mat="log_warm", bevel=0.015, segs=1, parent=wt)
    for side in range(4):
        a = side * math.pi * 0.5
        add_box(f"wt_rl_{side}", (1.52, 0.08, 0.10), loc=(math.sin(a) * 0.72, -math.cos(a) * 0.72, tw_h + 0.48),
                rot=(0, 0, a), mat="timber_plank", bevel=0.012, segs=1, parent=wt)
    add_prism_roof("wt_roof", 1.82, 1.82, 0.72, overhang=0.22, thickness=0.22, loc=(0, 0, tw_h + 1.12), mat="snow", snow_puff=0.05, seed=55, parent=wt)
    add_box("wt_lamp", (0.22, 0.22, 0.28), loc=(0, 0, tw_h + 0.84), mat="lantern_glow", bevel=0.01, segs=1, parent=wt)

    # Front foreground details: wooden station bench & firewood stack (zero track overlap!)
    add_firewood_pile("tr_wood", loc=(1.15, -2.55, 0.0), rot_z=0.35, scale=0.92, parent=root)
    # Small station bench
    bn = make_empty("tr_bench", (-1.15, -2.65, 0.0), (0, 0, 0.22), parent=root)
    add_box("trb_s", (1.35, 0.40, 0.08), loc=(0, 0, 0.36), mat="timber_honey", bevel=0.015, segs=1, parent=bn)
    add_box("trb_b", (1.35, 0.08, 0.26), loc=(0, 0.18, 0.56), mat="timber_plank", bevel=0.015, segs=1, parent=bn)
    for sx in (-0.52, 0.52):
        add_box(f"trb_l{sx}", (0.08, 0.36, 0.36), loc=(sx, 0, 0.18), mat="iron_dark", bevel=0.01, segs=1, parent=bn)

    # Framing pines behind track (generous breathing room clear of watchtower & cars!)
    add_sculpted_pine("tr_p1", loc=(-3.55, 2.35, 0.0), scale=1.18, seed=511, parent=root)
    add_sculpted_pine("tr_p2", loc=(-2.20, 3.25, 0.0), scale=0.98, seed=512, parent=root)
    add_sculpted_pine("tr_p3", loc=(-0.15, 3.35, 0.0), scale=1.02, seed=513, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.45)
    export_glb(os.path.join(OUT_MODELS, "train.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "05_train.png"), cam_loc=(11.5, -11.5, 8.8), target=(0.0, 0.0, 1.35))


# ===========================================================================
# 06 | GINGERBREAD COTTAGE
# ===========================================================================
def add_candy_cane(name, loc=(0, 0, 0), rot_z=0.0, height=1.25, parent=None):
    """Curved red-and-white striped candy cane pillar."""
    g = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    r = 0.095
    # Alternating stacked beveled segments along vertical shaft + curved top hook!
    pts = [
        (0, 0, 0.0), (0, 0, height * 0.20), (0, 0, height * 0.40),
        (0, 0, height * 0.60), (0, 0, height * 0.80),
        (0.05, 0, height * 0.94), (0.18, 0, height * 1.02),
        (0.32, 0, height * 0.96), (0.37, 0, height * 0.82),
    ]
    for i in range(len(pts) - 1):
        p0, p1 = pts[i], pts[i + 1]
        mat_c = "candy_red" if i % 2 == 0 else "icing_white"
        add_tube_curve(f"{name}_s{i}", [p0, p1], radius=r, bevel_res=3, mat=mat_c, parent=g)
    return g


def build_06_gingerbread():
    reset_scene()
    root = make_empty("Diorama_06_Gingerbread")
    add_diorama_base(size=10.0, style="snow", parent=root)

    house = make_empty("gb_house", (0.0, 0.45, 0.0), parent=root)
    hw, hd, hh = 3.95, 3.35, 2.08
    ridge_h = 1.92

    # Warm baked gingerbread walls + foundation frosting skirt
    add_box("gb_walls", (hw, hd, hh), loc=(0, 0, hh * 0.5), mat="gingerbread", bevel=0.06, segs=2, parent=house)
    add_gable_wall("gb_gable", hw, hd, ridge_h, loc=(0, 0, hh), mat="gingerbread", parent=house)

    # Piped white icing trim along all 4 vertical corners + scalloped base frosting!
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_cylinder(f"gb_ic_c_{sx}_{sy}", 0.11, 0.11, hh + 0.08, segs=8,
                         loc=(sx * hw * 0.5, sy * hd * 0.5, hh * 0.5), mat="icing_white", bevel=0.02, parent=house)
    # Scalloped base icing pearls wrapping front & sides
    for i in range(9):
        x = -hw * 0.48 + (i / 8) * hw * 0.96
        add_sphere(f"gb_bf_{i}", 0.13, segs=8, rings=6, loc=(x, -hd * 0.5 - 0.06, 0.11), mat="icing_white", parent=house)
    for i in range(8):
        y = -hd * 0.46 + (i / 7) * hd * 0.92
        for sx in (-1, 1):
            add_sphere(f"gb_bs_{sx}_{i}", 0.13, segs=8, rings=6, loc=(sx * (hw * 0.5 + 0.06), y, 0.11), mat="icing_white", parent=house)

    # Rich dark-gingerbread pitched roof + diamond lattice white icing piping + snowy frosting eaves!
    add_prism_roof("gb_roof", hw + 0.08, hd + 0.12, ridge_h, overhang=0.42, thickness=0.22,
                   loc=(0, 0, hh - 0.04), mat="ginger_roof", snow_puff=0.0, parent=house)
    # Thick frosted white icing cap along ridge & gable eaves
    add_cylinder("gb_ridge_ic", 0.18, 0.18, hd + 1.05, segs=10, loc=(0, 0, hh + ridge_h + 0.18),
                 rot=(math.pi * 0.5, 0, 0), mat="icing_white", bevel=0.04, parent=house)

    # Exact mathematically clipped diamond-lattice piped white icing grid spanning 100% of BOTH roof slopes!
    slope_w = hw * 0.5 + 0.44
    y_min = -hd * 0.5 - 0.34
    y_max = hd * 0.5 + 0.34

    def roof_pt(side_sign, u_frac, y_val):
        # u_frac in [0, 1] from ridge (0) down to eave (1)
        x = side_sign * (0.10 + u_frac * (slope_w - 0.16))
        z = hh + ridge_h * (1.0 - u_frac) + 0.205
        return (x, y_val, z)

    for side in (-1, 1):
        # Span y_start across the full range [-4.8 .. +4.8] so BOTH +45 and -45 diagonals cover 100% of roof!
        diag_span = 2.05
        for k in range(-7, 13):
            y_start = -4.6 + k * 0.72
            for d_sign, tag in ((1, "A"), (-1, "B")):
                u0, u1 = 0.0, 1.0
                if d_sign > 0:
                    u0 = max(u0, (y_min - y_start) / diag_span)
                    u1 = min(u1, (y_max - y_start) / diag_span)
                else:
                    u0 = max(u0, (y_start - y_max) / diag_span)
                    u1 = min(u1, (y_start - y_min) / diag_span)
                if u1 - u0 > 0.08:
                    p0 = roof_pt(side, u0, y_start + d_sign * u0 * diag_span)
                    p1 = roof_pt(side, u1, y_start + d_sign * u1 * diag_span)
                    add_tube_curve(f"gb_lat{tag}_{side}_{k}", [p0, p1], radius=0.048, bevel_res=2, mat="icing_white", parent=house)

        # Continuous wavy scalloped white frosting drizzle along left & right roof eaves!
        eave_pts = []
        for bi in range(29):
            t = bi / 28.0
            by = -hd * 0.5 - 0.40 + t * (hd + 0.80)
            wave = math.sin(t * math.pi * 12.0) * 0.075
            eave_pts.append((side * (slope_w + 0.03), by, hh + 0.08 + wave))
        add_tube_curve(f"gb_eave_w_{side}", eave_pts, radius=0.115, bevel_res=3, mat="icing_white", parent=house)

        # Continuous wavy scalloped icing drizzle along BOTH front (-Y) and back (+Y) gable edges!
        for sy_g, gtag in ((-1, "F"), (1, "B")):
            g_pts = []
            for gi in range(17):
                t = gi / 16.0
                gx = side * slope_w * t
                gz = hh + ridge_h * (1.0 - t) + 0.16 + math.sin(t * math.pi * 6.0) * 0.055
                g_pts.append((gx, sy_g * (hd * 0.5 + 0.43), gz))
            add_tube_curve(f"gb_gw_{gtag}_{side}", g_pts, radius=0.11, bevel_res=3, mat="icing_white", parent=house)
            if sy_g == -1:
                for gi in (1, 3, 5):
                    t = gi / 6.0
                    gx = side * slope_w * t
                    gz = hh + ridge_h * (1.0 - t) + 0.16
                    add_sphere(f"gb_gdot_{side}_{gi}", 0.095, segs=8, rings=6, loc=(gx, -hd * 0.5 - 0.53, gz),
                               mat=("gumdrop_red", "gumdrop_green", "gumdrop_yellow")[gi // 2], parent=house)

    # Back wall frosted glowing window + corner scallops so 360-degree view is complete!
    add_multipane_window("gb_wb1", 0.88, 0.82, loc=(0.0, hd * 0.5 + 0.04, 1.15), rot=(0, 0, math.pi), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_wl1", 0.82, 0.82, loc=(-hw * 0.5 - 0.04, -0.78, 1.15), rot=(0, 0, -math.pi * 0.5), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_wl2", 0.82, 0.82, loc=(-hw * 0.5 - 0.04, 0.78, 1.15), rot=(0, 0, -math.pi * 0.5), mat_frame="icing_white", parent=house)

    # Iconic pitched frosted roof dormer with glowing window on right roof slope (matching high-res ref 06!)
    drm = make_empty("gb_dormer", (1.18, -0.10, hh + 0.82), (0, 0, math.pi * 0.5), parent=house)
    add_box("gb_dm_body", (1.05, 0.92, 0.78), loc=(0, 0, 0.34), mat="gingerbread", bevel=0.03, segs=1, parent=drm)
    add_gable_wall("gb_dm_gab", 1.05, 0.92, 0.55, loc=(0, 0, 0.72), mat="gingerbread", parent=drm)
    add_prism_roof("gb_dm_rf", 1.12, 1.05, 0.58, overhang=0.14, thickness=0.16, loc=(0, 0, 0.70), mat="icing_white", snow_puff=0.04, seed=66, parent=drm)
    add_multipane_window("gb_dm_win", 0.56, 0.54, loc=(0, -0.47, 0.42), mat_frame="icing_white", snow_sill=False, parent=drm)

    # Frosted gingerbread chimney on back-left roof
    add_stone_chimney("gb_chim", w=0.68, d=0.68, h=1.65, loc=(-1.05, 0.35, hh + 0.95), parent=house)
    add_rising_smoke("gb_smoke", loc=(-1.05, 0.35, hh + 2.82), scale=0.92, drift=(0.20, 0.14), parent=house)

    # Arched frosted doorway + wreath + colorful candy buttons!
    add_box("gb_door_ic", (1.16, 0.18, 1.48), loc=(0, -hd * 0.5 - 0.04, 0.76), mat="icing_white", bevel=0.06, segs=2, parent=house)
    add_box("gb_door",    (0.86, 0.16, 1.32), loc=(0, -hd * 0.5 - 0.08, 0.68), mat="log_warm", bevel=0.03, segs=1, parent=house)
    add_wreath("gb_wreath", loc=(0, -hd * 0.5 - 0.19, 1.05), rot=(math.pi * 0.5, 0, 0), radius=0.25, parent=house)
    # Frosted multipane glowing windows on front, attic & sides!
    add_multipane_window("gb_wfL", 0.82, 0.82, loc=(-1.24, -hd * 0.5 - 0.04, 1.15), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_wfR", 0.82, 0.82, loc=(1.24, -hd * 0.5 - 0.04, 1.15), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_watt", 0.66, 0.66, loc=(0, -hd * 0.5 - 0.04, hh + 0.72), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_wr1", 0.82, 0.82, loc=(hw * 0.5 + 0.04, -0.78, 1.15), rot=(0, 0, math.pi * 0.5), mat_frame="icing_white", parent=house)
    add_multipane_window("gb_wr2", 0.82, 0.82, loc=(hw * 0.5 + 0.04, 0.78, 1.15), rot=(0, 0, math.pi * 0.5), mat_frame="icing_white", parent=house)

    # Candy-cane pillars flanking the cottage & front garden!
    add_candy_cane("cc_1", loc=(-2.48, -1.65, 0.0), rot_z=0.35, height=1.22, parent=root)
    add_candy_cane("cc_2", loc=(2.48, -1.65, 0.0),  rot_z=math.pi - 0.35, height=1.22, parent=root)
    add_candy_cane("cc_3", loc=(-1.35, -3.15, 0.0), rot_z=0.15, height=1.02, parent=root)
    add_candy_cane("cc_4", loc=(1.35, -3.15, 0.0),  rot_z=math.pi - 0.15, height=1.02, parent=root)

    # Candy stepping stones leading from doorway to front edge
    for i, (sx, sy) in enumerate([(0.0, -1.85), (0.18, -2.55), (-0.12, -3.22), (0.12, -3.88)]):
        add_cylinder(f"gb_st_{i}", 0.35, 0.32, 0.11, segs=8, loc=(sx, sy, 0.04), mat="cobble_light", bevel=0.03, parent=root)

    # Glossy colorful gumdrop garden border!
    gumdrops = [
        (-2.25, -2.65, "gumdrop_red", 0.30), (-1.75, -3.55, "gumdrop_green", 0.28),
        (-0.85, -3.72, "gumdrop_yellow", 0.29), (0.95, -3.72, "gumdrop_orange", 0.30),
        (1.82, -3.42, "gumdrop_teal", 0.28),   (2.38, -2.62, "gumdrop_red", 0.29),
        (-2.92, -1.85, "gumdrop_yellow", 0.26), (2.98, -1.82, "gumdrop_green", 0.27),
    ]
    for i, (gx, gy, gm, gr) in enumerate(gumdrops):
        add_cylinder(f"gum_{i}", gr, gr * 0.56, gr * 1.18, segs=10, loc=(gx, gy, gr * 0.58), mat=gm, bevel=gr * 0.28, smooth=True, parent=root)

    # Snow-frosted pine trees framing both sides
    add_sculpted_pine("gb_p1", loc=(-3.48, 0.85, 0.0), scale=1.15, seed=601, parent=root)
    add_sculpted_pine("gb_p2", loc=(-2.92, 3.05, 0.0), scale=1.02, seed=602, parent=root)
    add_sculpted_pine("gb_p3", loc=(3.48, 0.85, 0.0),  scale=1.10, seed=603, parent=root)
    add_sculpted_pine("gb_p4", loc=(3.05, 3.05, 0.0),  scale=0.96, seed=604, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.45)
    export_glb(os.path.join(OUT_MODELS, "gingerbreadCottage.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "06_gingerbread.png"), cam_loc=(11.2, -11.4, 8.8), target=(0.0, 0.1, 1.5))


# ===========================================================================
# 07 | CHRISTMAS MARKET
# ===========================================================================
def add_market_stall(name, loc, rot_z, stripe_mat, parent=None):
    """Artisan wooden holiday market stall with striped scalloped awning, shelves, pretzels & string lights."""
    st = make_empty(name, loc, (0, 0, rot_z), parent=parent)
    sw, sd, sh = 3.15, 1.72, 2.25

    # Wooden floor deck + lower counter enclosure + plank front
    add_box(f"{name}_deck", (sw, sd, 0.14), loc=(0, 0, 0.07), mat="timber_plank", bevel=0.02, segs=1, parent=st)
    add_box(f"{name}_front", (sw - 0.12, 0.18, 0.92), loc=(0, -sd * 0.5 + 0.10, 0.58), mat="log_warm", bevel=0.025, segs=1, parent=st)
    add_box(f"{name}_back",  (sw - 0.12, 0.14, sh - 0.12), loc=(0, sd * 0.5 - 0.08, 0.12 + (sh - 0.12) * 0.5), mat="timber_plank", bevel=0.02, segs=1, parent=st)
    for sx in (-1, 1):
        add_box(f"{name}_side{sx}", (0.14, sd - 0.16, 0.92), loc=(sx * (sw * 0.5 - 0.08), 0, 0.58), mat="log_mid", bevel=0.02, segs=1, parent=st)
    # Chunky overhanging wooden counter top
    add_box(f"{name}_cnt", (sw + 0.18, 0.62, 0.12), loc=(0, -sd * 0.5 + 0.16, 1.06), mat="timber_honey", bevel=0.025, segs=2, parent=st)
    # Corner timber posts supporting awning roof
    for sx in (-1, 1):
        for sy in (-1, 1):
            add_box(f"{name}_post_{sx}_{sy}", (0.15, 0.15, sh), loc=(sx * (sw * 0.5 - 0.08), sy * (sd * 0.5 - 0.08), sh * 0.5 + 0.08),
                    mat="log_dark", bevel=0.02, segs=1, parent=st)
    # Back display shelf with bread loaves & cocoa jars
    add_box(f"{name}_sh1", (sw - 0.36, 0.36, 0.08), loc=(0, sd * 0.5 - 0.30, 1.38), mat="timber_honey", bevel=0.015, segs=1, parent=st)
    for bi in range(4):
        bx = -0.98 + bi * 0.65
        add_ico(f"{name}_loaf_{bi}", 0.16, subdiv=1, loc=(bx, sd * 0.5 - 0.28, 1.54), scale=(1.25, 0.85, 0.72), mat="bread_crust", parent=st)
    # Counter treats: pretzels, cocoa mugs, pastry basket!
    for pi, px in enumerate((-0.95, -0.35, 0.35, 0.95)):
        if pi % 2 == 0:
            add_torus(f"{name}_pretz_{pi}", 0.14, 0.048, maj_segs=12, min_segs=6,
                      loc=(px, -sd * 0.5 + 0.16, 1.17), rot=(0.25, 0, 0), mat="pretzel", parent=st)
        else:
            add_cylinder(f"{name}_mug_{pi}", 0.09, 0.10, 0.20, segs=8, loc=(px, -sd * 0.5 + 0.14, 1.22), mat="festive_red" if pi == 1 else "icing_white", bevel=0.015, parent=st)
    # Warm interior lantern glow hanging under stall canopy
    add_sphere(f"{name}_gl", 0.13, segs=8, rings=6, loc=(0, 0, sh - 0.22), mat="lantern_glow", parent=st)

    # Alternating striped pitched awning (9 clean colorful stripes + scalloped valance!)
    n_stripes = 9
    aw_w = sw + 0.46
    aw_d = sd + 0.68
    st_w = aw_w / n_stripes
    for i in range(n_stripes):
        sx = -aw_w * 0.5 + (i + 0.5) * st_w
        smat = stripe_mat if i % 2 == 0 else "awning_cream"
        # Front slope
        add_box(f"{name}_af_{i}", (st_w - 0.008, aw_d * 0.56, 0.12),
                loc=(sx, -aw_d * 0.24, sh + 0.30), rot=(0.36, 0, 0), mat=smat, bevel=0.015, segs=1, parent=st)
        # Back slope
        add_box(f"{name}_ab_{i}", (st_w - 0.008, aw_d * 0.56, 0.12),
                loc=(sx, aw_d * 0.24, sh + 0.30), rot=(-0.36, 0, 0), mat=smat, bevel=0.015, segs=1, parent=st)
        # Scalloped front valance flap
        add_cylinder(f"{name}_val_{i}", st_w * 0.48, st_w * 0.48, 0.08, segs=8,
                     loc=(sx, -aw_d * 0.50, sh + 0.02), rot=(math.pi * 0.5, 0, 0), mat=smat, bevel=0.01, parent=st)
    # Snow ridge frosting along awning peak
    add_ico(f"{name}_sn", 0.18, subdiv=1, loc=(0, 0, sh + 0.56), scale=(aw_w * 2.6, 1.35, 0.52), mat="snow", seed=77, parent=st)
    # Warm glowing festoon string lights draped under front eave!
    add_string_lights(f"{name}_sl", (-sw * 0.52, -aw_d * 0.48, sh - 0.06), (sw * 0.52, -aw_d * 0.48, sh - 0.06), sag=0.18, bulbs=6, bulb_r=0.055, parent=st)
    # Evergreen garland + festive wreath across stall gable & counter front!
    add_wreath(f"{name}_wr", loc=(0, -aw_d * 0.46, sh + 0.14), rot=(math.pi * 0.5, 0, 0), radius=0.26, parent=st)
    add_tube_curve(f"{name}_gar", [(-sw * 0.46, -sd * 0.5 - 0.06, 0.94), (0, -sd * 0.5 - 0.10, 0.80), (sw * 0.46, -sd * 0.5 - 0.06, 0.94)],
                   radius=0.075, bevel_res=2, mat="wreath_green", parent=st)
    return st


def build_07_market():
    reset_scene()
    root = make_empty("Diorama_07_Market")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # TWO angled festive market stalls forming a warm open V-square (clean gap between awnings!)
    st_l = add_market_stall("stall_left",  loc=(-2.18, 0.95, 0.0), rot_z=-0.38, stripe_mat="awning_orange", parent=root)
    st_l.scale = Vector((1.04, 1.04, 1.04))
    st_r = add_market_stall("stall_right", loc=(2.20, 0.88, 0.0),  rot_z=0.38,  stripe_mat="awning_red", parent=root)
    st_r.scale = Vector((1.04, 1.04, 1.04))

    # Wooden crates overflowing with pretzels/bread & iron-banded oak barrels flanking the stalls!
    def add_barrel(bname, bloc, sc=1.0):
        bg = make_empty(bname, bloc, parent=root)
        bg.scale = Vector((sc, sc, sc))
        add_cylinder(f"{bname}_b", 0.28, 0.28, 0.72, segs=10, loc=(0, 0, 0.36), mat="log_warm", bevel=0.03, parent=bg)
        for hz in (0.16, 0.56):
            add_torus(f"{bname}_h{hz}", 0.295, 0.026, maj_segs=12, min_segs=6, loc=(0, 0, hz), mat="iron_dark", parent=bg)

    add_barrel("bar_1", (-3.55, -0.35, 0.0), 1.05)
    add_barrel("bar_2", (3.55, -0.45, 0.0), 1.0)
    add_barrel("bar_3", (3.22, -1.18, 0.0), 0.86)

    # Wooden crates with baked goods beside front corners
    for ci, (cx, cy, cr) in enumerate([(-3.12, -1.12, 0.25), (2.72, -1.65, -0.30)]):
        cg = make_empty(f"crate_{ci}", (cx, cy, 0.0), (0, 0, cr), parent=root)
        add_box(f"cr_b_{ci}", (0.68, 0.52, 0.44), loc=(0, 0, 0.22), mat="timber_plank", bevel=0.025, segs=1, parent=cg)
        add_ico(f"cr_l1_{ci}", 0.16, subdiv=1, loc=(-0.14, 0, 0.46), scale=(1.2, 0.9, 0.75), mat="bread_crust", parent=cg)
        add_ico(f"cr_l2_{ci}", 0.15, subdiv=1, loc=(0.14, 0.04, 0.46), scale=(1.1, 0.9, 0.75), mat="pretzel", parent=cg)

    # Charming wooden A-frame chalkboard menu sign standing in front plaza angled cleanly toward viewer!
    sign = make_empty("chalk_sign", (0.28, -2.55, 0.0), (0, 0, -0.32), parent=root)
    add_box("sg_f", (0.76, 0.06, 1.08), loc=(0, -0.18, 0.52), rot=(-0.24, 0, 0), mat="timber_honey", bevel=0.02, segs=1, parent=sign)
    add_box("sg_b", (0.76, 0.06, 1.08), loc=(0,  0.18, 0.52), rot=(0.24, 0, 0),  mat="timber_honey", bevel=0.02, segs=1, parent=sign)
    add_box("sg_ch", (0.62, 0.03, 0.78), loc=(0, -0.22, 0.56), rot=(-0.24, 0, 0), mat="chalkboard", bevel=0.005, segs=1, parent=sign)
    # Little chalk menu lines
    for li, lz in enumerate((0.76, 0.62, 0.48)):
        add_box(f"sg_ln{li}", (0.42 - li * 0.06, 0.02, 0.03), loc=(0, -0.25 + (0.56 - lz) * 0.24, lz), rot=(-0.24, 0, 0), mat="icing_white", bevel=0, segs=1, parent=sign)

    # Gift boxes & warm corner lamp post
    add_gift_box("mk_g1", (0.52, 0.48, 0.44), loc=(-1.65, -2.45, 0.0), rot_z=0.35, mat_box="festive_red", mat_ribbon="festive_gold", parent=root)
    add_lantern_post("mk_lamp", loc=(-2.65, -2.55, 0.0), height=2.15, parent=root)

    # Framing pines behind stalls
    add_sculpted_pine("mk_p1", loc=(-3.82, 2.55, 0.0), scale=1.08, seed=701, parent=root)
    add_sculpted_pine("mk_p2", loc=(0.05, 3.55, 0.0),  scale=1.18, seed=702, parent=root)
    add_sculpted_pine("mk_p3", loc=(3.82, 2.55, 0.0),  scale=1.05, seed=703, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.42)
    export_glb(os.path.join(OUT_MODELS, "market.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "07_market.png"),
        cam_loc=(11.2, -11.4, 8.6),
        target=(0.0, 0.2, 1.35),
        extra_lights=[(-1.8, 0.7, 2.0, 120.0, (1.0, 0.74, 0.38)), (1.8, 0.6, 2.0, 120.0, (1.0, 0.74, 0.38))],
    )


# ===========================================================================
# 08 | ICE SKATING POND (Multi-Layer Recessed Crystal Ice Glass Basin!)
# ===========================================================================
def build_08_skating_pond():
    reset_scene()
    root = make_empty("Diorama_08_SkatingPond")
    add_diorama_base(size=10.0, style="snow", parent=root)

    import bmesh
    from kit import finish_bmesh

    # --- Real Multi-Layer Frozen Crystal Skating Pond ---
    # Sculpted organic pond basin center (-0.20, -0.82), slightly oval (rx=3.35, ry=2.95)
    pcx, pcy = -0.20, -0.82
    prx, pry = 3.32, 2.88

    # 1. Deep Glacial Teal-Navy Under-Ice Lakebed (sits beneath the crystal glass for real optical depth!)
    bm_deep = bmesh.new()
    segs = 36
    c_deep = bm_deep.verts.new((pcx, pcy, -0.04))
    r_deep = []
    for i in range(segs):
        a = (i / segs) * math.tau
        wob = 1.0 + 0.05 * math.sin(a * 3.0 + 0.4) + 0.03 * math.cos(a * 5.0 - 0.7)
        r_deep.append(bm_deep.verts.new((pcx + math.cos(a) * prx * 0.96 * wob, pcy + math.sin(a) * pry * 0.96 * wob, -0.02)))
    for i in range(segs):
        bm_deep.faces.new((c_deep, r_deep[i], r_deep[(i + 1) % segs]))
    finish_bmesh(bm_deep, "pond_deep_bed", "ice_deep", smooth=True, parent=root)

    # 2. Inner Frosted Ice Shelf Rim (organic snowy-frost crystal ledge beneath the glass shoreline!)
    bm_fr = bmesh.new()
    outer_fr, inner_fr = [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        wob = 1.0 + 0.05 * math.sin(a * 3.0 + 0.4) + 0.03 * math.cos(a * 5.0 - 0.7)
        in_wob = 0.78 + 0.06 * math.sin(a * 4.0 - 0.5)
        outer_fr.append(bm_fr.verts.new((pcx + math.cos(a) * prx * 1.01 * wob, pcy + math.sin(a) * pry * 1.01 * wob, 0.035)))
        inner_fr.append(bm_fr.verts.new((pcx + math.cos(a) * prx * in_wob * wob, pcy + math.sin(a) * pry * in_wob * wob, 0.005)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm_fr.faces.new((inner_fr[i], outer_fr[i], outer_fr[ni], inner_fr[ni]))
    finish_bmesh(bm_fr, "pond_frost_shelf", "ice_frost", smooth=True, parent=root)

    # 3. Raised Beveled Snowbank Rim Lip framing the recessed crystal pond basin cleanly!
    bm_lip = bmesh.new()
    lip_in, lip_top, lip_out = [], [], []
    for i in range(segs):
        a = (i / segs) * math.tau
        wob = 1.0 + 0.05 * math.sin(a * 3.0 + 0.4) + 0.03 * math.cos(a * 5.0 - 0.7)
        lip_in.append(bm_lip.verts.new((pcx + math.cos(a) * prx * 0.99 * wob, pcy + math.sin(a) * pry * 0.99 * wob, 0.02)))
        lip_top.append(bm_lip.verts.new((pcx + math.cos(a) * (prx + 0.24) * wob, pcy + math.sin(a) * (pry + 0.22) * wob, 0.20)))
        lip_out.append(bm_lip.verts.new((pcx + math.cos(a) * (prx + 0.62) * wob, pcy + math.sin(a) * (pry + 0.56) * wob, 0.01)))
    for i in range(segs):
        ni = (i + 1) % segs
        bm_lip.faces.new((lip_in[i], lip_top[i], lip_top[ni], lip_in[ni]))
        bm_lip.faces.new((lip_top[i], lip_out[i], lip_out[ni], lip_top[ni]))
    finish_bmesh(bm_lip, "pond_snow_rim", "snow", smooth=True, parent=root)

    # 4. Translucent Glossy Crystal Skating Ice Sheet (sits cleanly over deep bed + frost rim!)
    bm_ice = bmesh.new()
    c_ice = bm_ice.verts.new((pcx, pcy, 0.065))
    r_ice = []
    for i in range(segs):
        a = (i / segs) * math.tau
        wob = 1.0 + 0.05 * math.sin(a * 3.0 + 0.4) + 0.03 * math.cos(a * 5.0 - 0.7)
        r_ice.append(bm_ice.verts.new((pcx + math.cos(a) * prx * 1.02 * wob, pcy + math.sin(a) * pry * 1.02 * wob, 0.065)))
    for i in range(segs):
        bm_ice.faces.new((c_ice, r_ice[i], r_ice[(i + 1) % segs]))
    finish_bmesh(bm_ice, "pond_crystal_ice", "ice_pond", smooth=True, parent=root)

    # 5. Subtle Organic Crystalline Ice-Crack Facet Veins & Hairline Skate Arcs (NO flat grey rectangles!)
    crack_lines = [
        [(-2.2, -0.6, 0.073), (-1.1, -0.9, 0.073), (-0.3, -1.6, 0.073), (0.6, -2.1, 0.073)],
        [(-1.1, -0.9, 0.073), (-0.5, -0.2, 0.073), (0.5, 0.1, 0.073)],
        [(0.9, -1.7, 0.073), (1.7, -1.1, 0.073), (2.4, -0.8, 0.073)],
    ]
    for ci, cpts in enumerate(crack_lines):
        add_tube_curve(f"ice_crk_{ci}", cpts, radius=0.010, bevel_res=2, mat="ice_sheen", parent=root)

    # Ultra-delicate hairline skate-blade carving arcs
    for si, (sx, sy, sr) in enumerate([(-0.65, -1.15, 0.88), (0.58, -1.05, 0.72)]):
        add_torus(f"skate_tr_{si}", sr, 0.009, maj_segs=28, min_segs=5, loc=(sx, sy, 0.073),
                  scale=(1.22, 0.74, 0.25), mat="ice_sheen", parent=root)

    # Rustic Wooden Pier / Dock jutting boldly & cleanly over the crystal pond from back-left!
    dock = make_empty("pond_dock", (-2.62, 0.48, 0.12), (0, 0, -0.78), parent=root)
    for pi in range(7):
        add_box(f"dk_pl_{pi}", (1.24, 0.23, 0.09), loc=(0, -pi * 0.27, 0.30),
                mat="timber_honey" if pi % 2 == 0 else "timber_plank", bevel=0.015, segs=1, parent=dock)
    for sx in (-0.52, 0.52):
        for py in (-0.08, -0.82, -1.56):
            add_cylinder(f"dk_p_{sx}_{py}", 0.072, 0.072, 0.84, segs=7, loc=(sx, py, 0.38), mat="log_dark", bevel=0.015, parent=dock)
            add_ico(f"dk_sn_{sx}_{py}", 0.078, subdiv=1, loc=(sx, py, 0.81), scale=(1.1, 1.1, 0.48), mat="snow", seed=81, parent=dock)
        # Side wooden dock rope/rail beam
        add_box(f"dk_rl_{sx}", (0.065, 1.56, 0.075), loc=(sx, -0.82, 0.64), mat="timber_honey", bevel=0.01, segs=1, parent=dock)

    # Detailed Octagonal Snowy Wooden Gazebo perched on back-right shoreline with warm eave fairy lights!
    gaz = make_empty("pond_gazebo", (2.22, 2.12, 0.14), (0, 0, 0.22), parent=root)
    gz_r = 1.48
    gz_h = 1.92
    add_cylinder("gz_deck", gz_r + 0.14, gz_r + 0.14, 0.24, segs=8, loc=(0, 0, 0.12), mat="timber_plank", bevel=0.03, parent=gaz)
    add_box("gz_step", (0.95, 0.44, 0.14), loc=(-0.95, -0.95, 0.04), rot=(0, 0, -math.pi * 0.25), mat="timber_honey", bevel=0.02, segs=1, parent=gaz)
    for i in range(8):
        a = (i / 8.0) * math.tau + math.pi / 8.0
        na = ((i + 1) / 8.0) * math.tau + math.pi / 8.0
        px, py = math.cos(a) * gz_r, math.sin(a) * gz_r
        nx, ny = math.cos(na) * gz_r, math.sin(na) * gz_r
        add_box(f"gz_col_{i}", (0.12, 0.12, gz_h), loc=(px, py, 0.24 + gz_h * 0.5), rot=(0, 0, a), mat="log_warm", bevel=0.018, segs=1, parent=gaz)
        # Warm eave fairy light bulbs along every octagonal bay!
        mx, my = (px + nx) * 0.5, (py + ny) * 0.5
        add_sphere(f"gz_b1_{i}", 0.055, segs=8, rings=6, loc=(mx * 1.02, my * 1.02, 0.24 + gz_h - 0.08), mat="bulb_glow", parent=gaz)
        if i != 5:
            seg_len = math.hypot(nx - px, ny - py)
            seg_ang = math.atan2(ny - py, nx - px)
            add_box(f"gz_rlT_{i}", (seg_len, 0.08, 0.09), loc=(mx, my, 0.88), rot=(0, 0, seg_ang), mat="timber_honey", bevel=0.012, segs=1, parent=gaz)
            add_box(f"gz_rlB_{i}", (seg_len, 0.07, 0.08), loc=(mx, my, 0.42), rot=(0, 0, seg_ang), mat="timber_plank", bevel=0.01, segs=1, parent=gaz)
    add_sphere("gz_light", 0.20, segs=10, rings=8, loc=(0, 0, gz_h - 0.05), mat="lantern_glow", parent=gaz)
    add_cylinder("gz_roof_w", gz_r + 0.42, 0.18, 0.96, segs=8, loc=(0, 0, 0.24 + gz_h + 0.44), mat="log_dark", bevel=0.03, parent=gaz)
    add_cylinder("gz_roof_sn", gz_r + 0.48, 0.14, 0.94, segs=8, loc=(0, 0, 0.24 + gz_h + 0.54), mat="snow", bevel=0.04, parent=gaz)
    add_sphere("gz_finial", 0.14, segs=8, rings=6, loc=(0, 0, 0.24 + gz_h + 1.06), mat="brass", parent=gaz)

    # Warm glowing festoon string lights draped across poles from dock to gazebo!
    pole_a = (-2.98, 1.55, 2.35)
    pole_b = (-0.58, 2.75, 2.45)
    pole_c = (1.15, 2.45, 2.35)
    for pi, (px, py, ph) in enumerate([pole_a, pole_b]):
        add_cylinder(f"str_p_{pi}", 0.065, 0.055, ph, segs=7, loc=(px, py, ph * 0.5), mat="log_dark", bevel=0.01, parent=root)
    add_string_lights("pond_sl1", pole_a, pole_b, sag=0.38, bulbs=6, bulb_r=0.06, parent=root)
    add_string_lights("pond_sl2", pole_b, pole_c, sag=0.32, bulbs=5, bulb_r=0.06, parent=root)

    # TWO Stylized Low-Poly Skaters mid-glide with skate blades touching the crystal ice cleanly!
    add_skater("ANIM_SKATER_A", loc=(-1.05, -1.25, 0.075), rot_z=-0.25, scale=1.08, coat="coat_red",  scarf="scarf_gold", pose=0, parent=root)
    add_skater("ANIM_SKATER_B", loc=(0.82, -0.78, 0.075),  rot_z=2.35,  scale=1.08, coat="coat_teal", scarf="scarf_red",  pose=1, parent=root)

    # Surrounding lush evergreen snow-dusted pine trees cleanly behind shoreline!
    add_sculpted_pine("pd_p1", loc=(-3.82, 0.55, 0.0), scale=1.02, seed=811, parent=root)
    add_sculpted_pine("pd_p2", loc=(-3.25, 2.85, 0.0), scale=1.18, seed=812, parent=root)
    add_sculpted_pine("pd_p3", loc=(-0.75, 3.65, 0.0), scale=1.06, seed=813, parent=root)
    add_sculpted_pine("pd_p4", loc=(3.82, 2.45, 0.0),  scale=1.02, seed=814, parent=root)

    bake_scene_ao(ao_radius=1.15, ao_strength=0.40)
    export_glb(os.path.join(OUT_MODELS, "skatingPond.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "08_skatingPond.png"),
        cam_loc=(11.2, -11.4, 8.8),
        target=(0.0, 0.0, 1.25),
        extra_lights=[(2.2, 2.1, 1.9, 130.0, (1.0, 0.78, 0.42))],
    )


if __name__ == "__main__":
    build_05_train()
    build_06_gingerbread()
    build_07_market()
    build_08_skating_pond()
    print("[DONE] Scenes 05-08 built, baked, exported, and previewed!")
