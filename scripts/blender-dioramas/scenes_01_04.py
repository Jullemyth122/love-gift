"""
Blender 5.1 Diorama Builders: Scenes 01–04
  01 | Cozy Snowy Cabin (cabin.glb)
  02 | Festive Village Plaza (plaza.glb)
  03 | Santa's Sleigh (sleigh.glb)
  04 | Holiday Fireplace (fireplace.glb)
"""

import math
import os
import random
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from kit import (
    reset_scene, make_empty, add_box, add_cylinder, add_sphere, add_ico, add_torus,
    add_prism_roof, add_gable_wall, add_tube_curve, add_extruded_poly,
    add_diorama_base, add_sculpted_pine, add_wooden_fence, add_gift_box,
    add_lantern_post, add_ground_lantern, add_wreath, add_multipane_window,
    add_stone_chimney, add_rising_smoke, add_firewood_pile, add_campfire_flames,
    add_string_lights, add_christmas_tree, add_reindeer,
    bake_scene_ao, export_glb, render_preview,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
OUT_MODELS = os.path.join(REPO_ROOT, "public", "models", "christmas")
OUT_PREVIEWS = os.path.join(SCRIPT_DIR, "previews")


# ===========================================================================
# 01 | COZY SNOWY CABIN
# ===========================================================================
def build_01_cabin():
    reset_scene()
    root = make_empty("Diorama_01_Cabin")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Soft snowdrift tucked cleanly behind back-right pines (none inside fence!)
    add_ico("drift_br", 1.15, subdiv=2, loc=(3.2, 2.8, 0.02), scale=(1.1, 1.0, 0.16), mat="snow", displace=0.10, seed=17, parent=root)

    # Cabin group (centered slightly back-left for lovely front stepping-stone yard)
    cab = make_empty("cabin_body", (0.15, 0.35, 0.0), parent=root)
    cw, cd, ch = 4.0, 3.3, 2.05

    # Stone foundation plinth
    add_box("cab_found", (cw + 0.24, cd + 0.24, 0.32), loc=(0, 0, 0.16), mat="cobble_mid", bevel=0.05, segs=2, parent=cab)

    # Interlocking notched horizontal log courses on all 4 walls!
    n_logs = 7
    log_r = 0.145
    z0 = 0.34
    z_step = (ch - 0.22) / (n_logs - 1)
    for i in range(n_logs):
        zl = z0 + i * z_step
        mat_l = "log_warm" if i % 2 == 0 else "log_mid"
        # Front & Back X-logs (protruding past corners)
        for sy, tag in ((-1, "f"), (1, "b")):
            y = sy * (cd * 0.5 - 0.06)
            add_cylinder(f"log_x_{tag}_{i}", log_r, log_r, cw + 0.56, segs=8,
                         loc=(0, y, zl), rot=(0, math.pi * 0.5, 0), mat=mat_l, bevel=0.02, parent=cab)
            for sx in (-1, 1):
                add_cylinder(f"log_xc_{tag}_{i}_{sx}", log_r * 0.78, log_r * 0.78, 0.02, segs=8,
                             loc=(sx * (cw * 0.5 + 0.285), y, zl), rot=(0, math.pi * 0.5, 0), mat="log_cut", bevel=0, parent=cab)
        # Left & Right Y-logs (offset half a log height for authentic Lincoln-log interlock!)
        zl_y = zl + z_step * 0.45
        if zl_y < ch + 0.12:
            mat_ly = "log_mid" if i % 2 == 0 else "log_warm"
            for sx, tag in ((-1, "l"), (1, "r")):
                x = sx * (cw * 0.5 - 0.06)
                add_cylinder(f"log_y_{tag}_{i}", log_r, log_r, cd + 0.56, segs=8,
                             loc=(x, 0, zl_y), rot=(math.pi * 0.5, 0, 0), mat=mat_ly, bevel=0.02, parent=cab)
                for sy in (-1, 1):
                    add_cylinder(f"log_yc_{tag}_{i}_{sy}", log_r * 0.78, log_r * 0.78, 0.02, segs=8,
                                 loc=(x, sy * (cd * 0.5 + 0.285), zl_y), rot=(math.pi * 0.5, 0, 0), mat="log_cut", bevel=0, parent=cab)

    # Solid inner dark timber core so there are zero light leaks between log seams
    add_box("cab_core", (cw - 0.22, cd - 0.22, ch - 0.08), loc=(0, 0, 0.28 + (ch - 0.08) * 0.5), mat="log_dark", bevel=0.02, segs=1, parent=cab)

    # Triangular gable attic walls (front -Y and back +Y) with horizontal log siding strips
    ridge_h = 1.68
    add_gable_wall("cab_gable", cw - 0.08, cd - 0.08, ridge_h, loc=(0, 0, ch + 0.12), mat="log_warm", parent=cab)
    # Trim gable bargeboards on front & back
    for sy in (-1, 1):
        for sx in (-1, 1):
            slope_len = math.hypot(cw * 0.5 + 0.46, ridge_h + 0.14)
            slope_ang = math.atan2(ridge_h, cw * 0.5)
            add_box(f"barge_{sy}_{sx}", (slope_len, 0.14, 0.16),
                    loc=(sx * (cw * 0.25 + 0.10), sy * (cd * 0.5 + 0.34), ch + 0.12 + ridge_h * 0.5),
                    rot=(0, sx * slope_ang, 0), mat="log_dark", bevel=0.02, segs=1, parent=cab)

    # Thick sculpted snow-blanketed pitched roof!
    add_prism_roof("cab_roof_wood", cw, cd, ridge_h, overhang=0.42, thickness=0.14,
                   loc=(0, 0, ch + 0.08), mat="log_dark", snow_puff=0.0, parent=cab)
    add_prism_roof("cab_roof_snow", cw + 0.12, cd + 0.14, ridge_h + 0.02, overhang=0.46, thickness=0.30,
                   loc=(0, 0, ch + 0.20), mat="snow", snow_puff=0.09, seed=31, parent=cab)

    # Cozy warm eave fairy lights along front gable
    add_string_lights("cab_eave_l", (-cw * 0.5 - 0.32, -cd * 0.5 - 0.36, ch + 0.14), (0, -cd * 0.5 - 0.36, ch + ridge_h + 0.12), sag=0.04, bulbs=5, bulb_r=0.05, parent=cab)
    add_string_lights("cab_eave_r", (0, -cd * 0.5 - 0.36, ch + ridge_h + 0.12), (cw * 0.5 + 0.32, -cd * 0.5 - 0.36, ch + 0.14), sag=0.04, bulbs=5, bulb_r=0.05, parent=cab)

    # Front timber doorway + stone doorstep + festive wreath!
    add_box("door_frame", (1.02, 0.16, 1.48), loc=(0, -cd * 0.5 - 0.04, 1.04), mat="log_dark", bevel=0.025, segs=1, parent=cab)
    add_box("door_panel", (0.84, 0.12, 1.38), loc=(0, -cd * 0.5 - 0.08, 1.01), mat="timber_honey", bevel=0.02, segs=1, parent=cab)
    add_sphere("door_knob", 0.045, segs=8, rings=6, loc=(0.28, -cd * 0.5 - 0.17, 0.98), mat="brass", parent=cab)
    add_wreath("door_wreath", loc=(0, -cd * 0.5 - 0.17, 1.24), rot=(math.pi * 0.5, 0, 0), radius=0.26, parent=cab)
    add_box("door_step", (1.28, 0.56, 0.22), loc=(0, -cd * 0.5 - 0.34, 0.11), mat="cobble_light", bevel=0.035, segs=2, parent=cab)

    # Glowing multipane windows on front (-Y), right (+X), left (-X), and gable attic!
    add_multipane_window("win_fl", 0.86, 0.86, loc=(-1.28, -cd * 0.5 - 0.06, 1.25), mat_frame="log_dark", parent=cab)
    add_multipane_window("win_fr", 0.86, 0.86, loc=(1.28, -cd * 0.5 - 0.06, 1.25), mat_frame="log_dark", parent=cab)
    add_multipane_window("win_attic", 0.62, 0.62, loc=(0, -cd * 0.5 - 0.04, ch + 0.72), mat_frame="log_dark", cols=2, rows=2, snow_sill=True, parent=cab)
    add_multipane_window("win_r1", 0.88, 0.86, loc=(cw * 0.5 + 0.06, -0.78, 1.25), rot=(0, 0, math.pi * 0.5), mat_frame="log_dark", parent=cab)
    add_multipane_window("win_r2", 0.88, 0.86, loc=(cw * 0.5 + 0.06, 0.78, 1.25), rot=(0, 0, math.pi * 0.5), mat_frame="log_dark", parent=cab)
    add_multipane_window("win_l1", 0.88, 0.86, loc=(-cw * 0.5 - 0.06, 0.0, 1.25), rot=(0, 0, -math.pi * 0.5), mat_frame="log_dark", parent=cab)

    # Cobblestone chimney rising through left roof slope + billowing smoke puffs
    add_stone_chimney("cab_chimney", w=0.78, d=0.78, h=1.85, loc=(-1.12, 0.22, ch + 0.82), parent=cab)
    add_rising_smoke("cab_smoke", loc=(-1.12, 0.22, ch + 2.86), scale=1.08, drift=(0.24, 0.16), parent=cab)

    # Stacked firewood pile tucked at right front corner
    add_firewood_pile("cab_wood", loc=(2.98, -1.65, 0.0), rot_z=-0.35, scale=1.05, parent=root)

    # Stone stepping-stone path leading from doorstep toward front edge
    for i, (px, py, r) in enumerate([(0.15, -2.02, 0.36), (0.32, -2.72, 0.34), (0.02, -3.40, 0.38), (0.28, -4.05, 0.33)]):
        add_cylinder(f"step_{i}", r, r * 0.92, 0.10, segs=7, loc=(px, py, 0.03),
                     rot=(0, 0, i * 0.6), mat="cobble_light" if i % 2 == 0 else "cobble_mid", bevel=0.025, parent=root)

    # Warm glowing lantern post beside path (clear of door wreath!) + rustic wooden fence on front-left
    add_lantern_post("cab_lamp", loc=(2.05, -2.55, 0.0), height=2.05, parent=root)
    add_wooden_fence("fence_fl1", (-3.85, -3.35), (-1.45, -3.35), posts=3, parent=root)
    add_wooden_fence("fence_fl2", (-3.85, -3.35), (-3.85, -1.45), posts=3, parent=root)

    # Sculpted snow-dusted pine trees framing the cabin cleanly (zero roof overlap!)
    add_sculpted_pine("pine_bl1", loc=(-3.45, 0.95, 0.0), scale=1.18, seed=101, parent=root)
    add_sculpted_pine("pine_bl2", loc=(-2.95, 3.05, 0.0), scale=1.05, seed=102, parent=root)
    add_sculpted_pine("pine_br1", loc=(3.48, 2.55, 0.0), scale=1.12, seed=103, parent=root)
    add_sculpted_pine("pine_br2", loc=(3.70, 0.35, 0.0), scale=0.92, seed=104, parent=root)

    bake_scene_ao(ao_radius=1.25, ao_strength=0.48)
    export_glb(os.path.join(OUT_MODELS, "cabin.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "01_cabin.png"), cam_loc=(11.2, -11.6, 8.8), target=(0.1, 0.0, 1.45))


# ===========================================================================
# 02 | FESTIVE VILLAGE PLAZA
# ===========================================================================
def build_02_plaza():
    reset_scene()
    root = make_empty("Diorama_02_Plaza")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Cobblestone square courtyard with concentric sculpted paving stones!
    add_cylinder("plaza_pad", 3.55, 3.52, 0.14, segs=16, loc=(0, 0, 0.04), mat="cobble_dark", bevel=0.03, parent=root)
    rng = random.Random(202)
    rings = [(0.95, 8, 0.42), (1.68, 14, 0.44), (2.42, 20, 0.46), (3.12, 24, 0.44)]
    for ri, (rad, count, sz) in enumerate(rings):
        for k in range(count):
            a = (k / count) * math.tau + ri * 0.22
            px, py = math.cos(a) * rad, math.sin(a) * rad
            cmat = rng.choice(("cobble_light", "cobble_mid", "cobble_light"))
            add_box(f"cob_{ri}_{k}", (sz * rng.uniform(0.85, 1.1), sz * rng.uniform(0.75, 1.0), 0.11),
                    loc=(px, py, 0.075 + rng.uniform(-0.008, 0.01)),
                    rot=(0, 0, a + rng.uniform(-0.15, 0.15)), mat=cmat, bevel=0.028, segs=1, parent=root)

    # Grand Village Christmas Tree right at center (lifted slightly so gift piles shine underneath!)
    add_christmas_tree("plaza_tree", loc=(0, 0, 0.24), scale=1.24, with_star=True, parent=root)

    # Rich clustered gift piles around tree base (cleanly spaced & fully visible!)
    gifts = [
        ((-1.48, -1.25, 0.10), (0.64, 0.56, 0.54), 0.25, "festive_red", "festive_gold"),
        ((-0.55, -1.72, 0.10), (0.58, 0.58, 0.64), -0.18, "festive_blue", "icing_white"),
        ((0.55, -1.68, 0.10),  (0.68, 0.54, 0.48), 0.32, "festive_green", "festive_red"),
        ((1.48, -1.18, 0.10),  (0.54, 0.54, 0.58), -0.40, "festive_gold", "festive_red"),
        ((-1.68, 0.72, 0.10),  (0.62, 0.56, 0.52), 0.55, "festive_purple", "festive_gold"),
        ((1.62, 0.78, 0.10),   (0.58, 0.52, 0.56), -0.22, "festive_red", "icing_white"),
        ((-0.95, -1.18, 0.64), (0.42, 0.42, 0.38), 0.48, "festive_teal", "festive_gold"),
    ]
    for i, (gloc, gsz, grot, gmb, gmr) in enumerate(gifts):
        add_gift_box(f"plaza_g{i}", size=gsz, loc=gloc, rot_z=grot, mat_box=gmb, mat_ribbon=gmr, parent=root)

    # Two park wooden benches with iron legs & snow-dusted tops
    def add_bench(bname, bloc, brot):
        bg = make_empty(bname, bloc, (0, 0, brot), parent=root)
        for sx in (-0.68, 0.68):
            add_box(f"{bname}_legF{sx}", (0.09, 0.10, 0.44), loc=(sx, -0.22, 0.22), mat="iron_dark", bevel=0.015, segs=1, parent=bg)
            add_box(f"{bname}_legB{sx}", (0.09, 0.10, 0.84), loc=(sx, 0.22, 0.42), mat="iron_dark", bevel=0.015, segs=1, parent=bg)
            add_box(f"{bname}_arm{sx}", (0.08, 0.52, 0.07), loc=(sx, 0.0, 0.56), mat="iron_dark", bevel=0.015, segs=1, parent=bg)
        for s_i, sy in enumerate((-0.18, 0.0, 0.16)):
            add_box(f"{bname}_seat{s_i}", (1.68, 0.13, 0.07), loc=(0, sy, 0.44), mat="timber_honey", bevel=0.015, segs=1, parent=bg)
        for b_i, bz in enumerate((0.64, 0.80)):
            add_box(f"{bname}_back{b_i}", (1.68, 0.07, 0.12), loc=(0, 0.23, bz), rot=(0.14, 0, 0), mat="timber_plank", bevel=0.015, segs=1, parent=bg)
        add_ico(f"{bname}_snow", 0.12, subdiv=1, loc=(0, 0.24, 0.88), scale=(6.2, 0.65, 0.45), mat="snow", seed=41, parent=bg)

    add_bench("bench_left",  (-2.75, -0.35, 0.08), -math.pi * 0.44)
    add_bench("bench_right", (2.75, -0.35, 0.08),  math.pi * 0.44)

    # 4 symmetrical warm vintage lamp posts around the square
    for i, (lx, ly) in enumerate([(-2.65, -2.55), (2.65, -2.55), (-2.65, 2.55), (2.65, 2.55)]):
        add_lantern_post(f"plaza_lamp_{i}", loc=(lx, ly, 0.06), height=2.25, parent=root)

    # Perimeter wooden fences with front opening
    add_wooden_fence("pf_fl", (-4.1, -4.1), (-1.45, -4.1), posts=3, parent=root)
    add_wooden_fence("pf_fr", (1.45, -4.1), (4.1, -4.1), posts=3, parent=root)
    add_wooden_fence("pf_l",  (-4.1, -4.1), (-4.1, 1.8), posts=4, parent=root)
    add_wooden_fence("pf_r",  (4.1, -4.1),  (4.1, 1.8), posts=4, parent=root)

    # Framing pines along back edge
    add_sculpted_pine("plaza_p1", loc=(-3.55, 3.35, 0.0), scale=0.92, seed=211, parent=root)
    add_sculpted_pine("plaza_p2", loc=(3.55, 3.35, 0.0), scale=0.96, seed=212, parent=root)

    bake_scene_ao(ao_radius=1.2, ao_strength=0.45)
    export_glb(os.path.join(OUT_MODELS, "plaza.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "02_plaza.png"), cam_loc=(11.6, -11.6, 9.2), target=(0, 0, 1.6))


# ===========================================================================
# 03 | SANTA'S SLEIGH
# ===========================================================================
def build_03_sleigh():
    reset_scene()
    root = make_empty("Diorama_03_Sleigh")
    add_diorama_base(size=10.0, style="snow", parent=root)

    # Sleigh + reindeer master rig scaled heroically (1.16x) to fill the snowy island cleanly!
    hero = make_empty("sleigh_hero", (-0.15, 0.0, 0.0), parent=root)
    hero.scale = (1.16, 1.16, 1.16)

    # Sleigh group positioned on the left (-X), facing +X toward the two reindeer!
    sleigh = make_empty("ANIM_SLEIGH_RIG", (-1.55, 0.15, 0.0), (0, 0, -0.06), parent=hero)

    # Ornate curved golden runners (left & right) with dramatic curled front scroll!
    runner_pts = [
        (-1.65, 0, 0.18), (-1.45, 0, 0.08), (-0.40, 0, 0.08), (0.95, 0, 0.08),
        (1.48, 0, 0.22), (1.72, 0, 0.56), (1.62, 0, 0.86), (1.36, 0, 0.92), (1.26, 0, 0.76),
    ]
    for sy, tag in ((-0.74, "L"), (0.74, "R")):
        pts = [(x, sy, z) for (x, _, z) in runner_pts]
        add_tube_curve(f"runner_{tag}", pts, radius=0.058, bevel_res=3, mat="festive_gold", parent=sleigh)
        # Vertical curved stanchions supporting the sleigh hull
        for sx in (-1.05, 0.0, 0.88):
            add_cylinder(f"strut_{tag}_{sx}", 0.045, 0.045, 0.48, segs=7, loc=(sx, sy, 0.31), mat="festive_gold", bevel=0.008, parent=sleigh)
    # Crossbars between runners
    for sx in (-1.05, 0.88):
        add_cylinder(f"cross_{sx}", 0.04, 0.04, 1.52, segs=7, loc=(sx, 0, 0.34), rot=(math.pi * 0.5, 0, 0), mat="festive_gold", bevel=0.008, parent=sleigh)

    # Sculpted curved crimson side walls (graceful S-curve silhouette matching reference!)
    side_profile = [
        (-1.42, 0.44), (1.10, 0.44), (1.36, 0.80), (1.46, 1.24),
        (1.18, 1.32), (0.88, 1.08), (0.15, 1.06), (-0.55, 1.38),
        (-1.18, 1.72), (-1.56, 1.66), (-1.62, 1.12),
    ]
    for sy, tag in ((-0.74, "L"), (0.74, "R")):
        add_extruded_poly(f"sleigh_side_{tag}", side_profile, 0.13,
                          loc=(0, sy, 0), rot=(math.pi * 0.5, 0, 0),
                          mat="festive_red", bevel=0.025, parent=sleigh)
        # Sweeping golden trim molding tracing the upper crest of each side panel!
        crest_pts = [(x, sy * 1.06, z) for (x, z) in [
            (-1.56, 1.66), (-1.18, 1.72), (-0.55, 1.38), (0.15, 1.06),
            (0.88, 1.08), (1.18, 1.32), (1.46, 1.24),
        ]]
        add_tube_curve(f"sleigh_trim_{tag}", crest_pts, radius=0.048, bevel_res=3, mat="festive_gold", parent=sleigh)

    # Floor deck, curved front dashboard, high velvet backrest & plush seat!
    add_box("sleigh_floor", (2.52, 1.44, 0.16), loc=(-0.12, 0, 0.50), mat="crimson_dark", bevel=0.03, segs=1, parent=sleigh)
    add_box("sleigh_front", (0.14, 1.48, 0.88), loc=(1.22, 0, 0.90), rot=(0, -0.32, 0), mat="festive_red", bevel=0.03, segs=1, parent=sleigh)
    add_box("sleigh_back",  (0.16, 1.50, 1.24), loc=(-1.44, 0, 1.08), rot=(0, -0.18, 0), mat="festive_red", bevel=0.035, segs=1, parent=sleigh)
    add_box("sleigh_seat",  (0.76, 1.34, 0.24), loc=(0.24, 0, 0.72), mat="crimson_dark", bevel=0.06, segs=2, parent=sleigh)
    add_box("sleigh_seatb", (0.22, 1.32, 0.56), loc=(-0.10, 0, 1.02), rot=(0, -0.18, 0), mat="crimson_dark", bevel=0.06, segs=2, parent=sleigh)

    # Overflowing colorful gift stack packed inside the rear cargo bay!
    cargo = [
        ((-0.88, -0.30, 0.58), (0.64, 0.56, 0.66), 0.12, "festive_green", "festive_gold"),
        ((-0.78,  0.32, 0.58), (0.58, 0.56, 0.72), -0.15, "festive_blue", "icing_white"),
        ((-0.34,  0.02, 0.58), (0.52, 0.62, 0.54), 0.08, "festive_gold", "festive_red"),
        ((-0.92,  0.06, 1.24), (0.52, 0.48, 0.48), 0.28, "festive_red", "festive_gold"),
        ((-0.44, -0.26, 1.12), (0.42, 0.42, 0.42), -0.32, "festive_purple", "icing_white"),
        ((-0.46,  0.30, 1.16), (0.40, 0.44, 0.38), 0.22, "festive_teal", "festive_gold"),
    ]
    for i, (cloc, csz, crot, cmb, cmr) in enumerate(cargo):
        add_gift_box(f"sleigh_g{i}", size=csz, loc=cloc, rot_z=crot, mat_box=cmb, mat_ribbon=cmr, parent=sleigh)

    # TWO Sculpted Reindeer harnessed cleanly in front (+X)!
    add_reindeer("ANIM_REINDEER_L", loc=(1.88,  0.86, 0.0), rot_z=-0.06, scale=1.18, pose="stride", harness=True, parent=hero)
    add_reindeer("ANIM_REINDEER_R", loc=(2.28, -0.82, 0.0), rot_z=-0.06, scale=1.18, pose="stride", harness=True, parent=hero)

    # Dual curved golden leather harness reins linking sleigh prow cleanly to BOTH reindeer!
    for idx, (rx, ry) in enumerate([(1.88, 0.86), (2.28, -0.82)]):
        sy = 0.56 if idx == 0 else -0.56
        rein_pts = [
            (-0.34, sy + 0.15, 1.12),
            (0.65, (sy + ry) * 0.52, 0.96),
            (rx + 0.18, ry, 1.16),
            (rx + 0.50, ry, 1.28),
        ]
        add_tube_curve(f"rein_{idx}", rein_pts, radius=0.026, bevel_res=2, mat="festive_gold", parent=hero)
        # Lower trace shaft
        trace_pts = [
            (-0.18, sy + 0.15, 0.62),
            (rx - 0.12, ry, 0.84),
            (rx + 0.46, ry, 1.14),
        ]
        add_tube_curve(f"trace_{idx}", trace_pts, radius=0.022, bevel_res=2, mat="festive_red", parent=hero)

    # Glowing snow lanterns + framing snowy pines & short rustic fence like high-res reference 03!
    add_ground_lantern("sl_lamp1", loc=(-3.65, -2.55, 0.0), scale=1.15, parent=root)
    add_ground_lantern("sl_lamp2", loc=(0.35, -3.55, 0.0), scale=1.12, parent=root)
    add_ground_lantern("sl_lamp3", loc=(3.75, -2.25, 0.0), scale=1.15, parent=root)
    add_wooden_fence("sl_f1", (-2.65, -3.45), (-0.75, -3.45), posts=3, height=0.62, parent=root)
    add_sculpted_pine("sl_p1", loc=(-3.65, 0.95, 0.0), scale=0.88, seed=311, parent=root)
    add_sculpted_pine("sl_p2", loc=(-0.85, 3.25, 0.0), scale=1.08, seed=312, parent=root)
    add_sculpted_pine("sl_p3", loc=(0.65, 3.55, 0.0),  scale=0.78, seed=313, parent=root)

    # Magical golden sparkle trail floating behind the sleigh!
    sparkles = [(-3.45, 0.45, 1.15, 0.13), (-3.95, 0.15, 1.55, 0.10), (-3.72, -0.45, 0.88, 0.11),
                (-4.25, 0.55, 1.92, 0.09), (-3.25, -0.15, 1.72, 0.08)]
    for i, (sx, sy, sz, sr) in enumerate(sparkles):
        add_ico(f"ANIM_SPARKLE_{i}", sr, subdiv=1, loc=(sx, sy, sz), mat="star_glow", parent=hero)

    bake_scene_ao(ao_radius=1.15, ao_strength=0.44)
    export_glb(os.path.join(OUT_MODELS, "sleigh.glb"))
    render_preview(os.path.join(OUT_PREVIEWS, "03_sleigh.png"), cam_loc=(11.0, -11.5, 8.2), target=(0.2, 0.0, 1.25))


# ===========================================================================
# 04 | HOLIDAY FIREPLACE (Isometric Cutaway Interior)
# ===========================================================================
def build_04_fireplace():
    reset_scene()
    root = make_empty("Diorama_04_Fireplace")
    # Clean wooden plinth base (hides cleanly when showBase=false)
    add_diorama_base(size=8.6, snow_h=0.22, earth_h=0.58, style="wood", parent=root)

    rm = 7.4
    hrm = rm * 0.5
    wall_h = 4.35
    wall_t = 0.36

    # Warm honey-oak individual beveled floorboards (zero z-fighting!)
    n_planks = 12
    pw = rm / n_planks
    for i in range(n_planks):
        px = -hrm + (i + 0.5) * pw
        add_box(f"floor_p{i}", (pw - 0.025, rm, 0.16), loc=(px, 0, 0.08),
                mat="timber_honey" if i % 2 == 0 else "timber_plank", bevel=0.018, segs=1, parent=root)

    # Cozy woven red-and-gold area rug with fringe!
    add_box("rug_outer", (3.85, 2.75, 0.045), loc=(0.35, -0.95, 0.185), mat="rug_red", bevel=0.015, segs=1, parent=root)
    add_box("rug_border", (3.25, 2.15, 0.052), loc=(0.35, -0.95, 0.188), mat="rug_gold", bevel=0.01, segs=1, parent=root)
    add_box("rug_inner", (2.88, 1.78, 0.058), loc=(0.35, -0.95, 0.191), mat="rug_red", bevel=0.01, segs=1, parent=root)

    # TWO Cutaway Walls: Back wall (+Y) and Left wall (-X) so camera from (+X, -Y) sees straight inside!
    # Back wall (+Y)
    add_box("wall_back_plaster", (rm + wall_t, wall_t, wall_h), loc=(-wall_t * 0.5, hrm, wall_h * 0.5 + 0.10), mat="plaster_cream", bevel=0.03, segs=1, parent=root)
    add_box("wall_back_wain", (rm, 0.08, 1.28), loc=(0.0, hrm - wall_t * 0.5 - 0.03, 0.74), mat="timber_plank", bevel=0.015, segs=1, parent=root)
    add_box("wall_back_rail", (rm + 0.04, 0.13, 0.12), loc=(0.0, hrm - wall_t * 0.5 - 0.05, 1.40), mat="log_warm", bevel=0.02, segs=1, parent=root)
    add_box("wall_back_crown", (rm + wall_t + 0.12, wall_t + 0.14, 0.18), loc=(-wall_t * 0.5, hrm, wall_h + 0.14), mat="log_mid", bevel=0.025, segs=1, parent=root)

    # Left wall (-X)
    add_box("wall_left_plaster", (wall_t, rm, wall_h), loc=(-hrm - wall_t * 0.5, 0, wall_h * 0.5 + 0.10), mat="plaster_warm", bevel=0.03, segs=1, parent=root)
    add_box("wall_left_wain", (0.08, rm, 1.28), loc=(-hrm + 0.03, 0, 0.74), mat="timber_plank", bevel=0.015, segs=1, parent=root)
    add_box("wall_left_rail", (0.13, rm + 0.04, 0.12), loc=(-hrm + 0.05, 0, 1.40), mat="log_warm", bevel=0.02, segs=1, parent=root)
    add_box("wall_left_crown", (wall_t + 0.14, rm + 0.12, 0.18), loc=(-hrm - wall_t * 0.5, 0, wall_h + 0.14), mat="log_mid", bevel=0.025, segs=1, parent=root)

    # Corner vertical timber post
    add_box("corner_post", (0.28, 0.28, wall_h + 0.12), loc=(-hrm + 0.04, hrm - 0.12, wall_h * 0.5 + 0.12), mat="log_dark", bevel=0.025, segs=1, parent=root)

    # Grand Tapered Stone Hearth & Chimney Breast positioned cleanly left-of-center on Back Wall (+Y)!
    fp = make_empty("hearth", (-0.58, hrm - 0.72, 0.16), parent=root)
    # Stone hearth base slab
    add_box("fp_slab", (2.82, 1.38, 0.20), loc=(0, -0.14, 0.10), mat="cobble_light", bevel=0.035, segs=2, parent=fp)
    # Left & Right stone piers + top stone lintel framing deep recessed firebox
    add_box("fp_pierL", (0.64, 1.12, 1.72), loc=(-0.92, 0.02, 0.96), mat="stone_warm", bevel=0.04, segs=2, parent=fp)
    add_box("fp_pierR", (0.64, 1.12, 1.72), loc=(0.92, 0.02, 0.96), mat="stone_warm", bevel=0.04, segs=2, parent=fp)
    add_box("fp_lintel", (2.52, 1.16, 0.42), loc=(0, 0.02, 1.88), mat="cobble_mid", bevel=0.04, segs=2, parent=fp)
    add_box("fp_back", (1.32, 0.24, 1.65), loc=(0, 0.46, 0.95), mat="iron_dark", bevel=0.02, segs=1, parent=fp)
    # Tapered stone upper chimney breast with protruding decorative stones
    add_cylinder("fp_breast", 1.18, 0.78, 2.22, segs=4, loc=(0, 0.12, 3.16), rot=(0, 0, math.pi * 0.25), mat="stone_warm", bevel=0.04, parent=fp)
    rng = random.Random(404)
    for si, (sx, sz, sw, sh) in enumerate([
        (-0.88, 0.58, 0.42, 0.26), (-0.94, 1.05, 0.46, 0.28), (-0.86, 1.50, 0.40, 0.25),
        (0.88, 0.62, 0.44, 0.26),  (0.94, 1.12, 0.42, 0.28),  (0.86, 1.52, 0.42, 0.25),
        (-0.48, 2.48, 0.44, 0.26), (0.36, 2.68, 0.42, 0.26),  (-0.22, 3.25, 0.46, 0.26),
        (0.40, 3.45, 0.38, 0.24),
    ]):
        add_box(f"fp_stone_{si}", (sw, 0.14, sh), loc=(sx, -0.52 + max(0, (sz - 2.0) * 0.14), sz),
                mat=rng.choice(("cobble_light", "cobble_mid", "stone_warm")), bevel=0.025, segs=1, parent=fp)

    # Heavy beveled wooden mantel shelf + evergreen garland + 2 glowing candles + 4 hanging stockings + wreath!
    add_box("fp_mantel", (2.96, 0.66, 0.18), loc=(0, -0.36, 2.12), mat="log_dark", bevel=0.03, segs=2, parent=fp)
    for cs in (-1.18, 1.18):
        add_cylinder(f"fp_cnd_{cs}", 0.075, 0.072, 0.28, segs=8, loc=(cs, -0.45, 2.35), mat="icing_white", bevel=0.015, parent=fp)
        add_sphere(f"fp_cfl_{cs}", 0.055, segs=6, rings=5, loc=(cs, -0.45, 2.53), scale=(0.7, 0.7, 1.4), mat="fire_core", parent=fp)
    # Garland along mantel edge
    gar_pts = [(-1.32, -0.68, 2.18), (-0.70, -0.72, 2.12), (0, -0.70, 2.18), (0.70, -0.72, 2.12), (1.32, -0.68, 2.18)]
    add_tube_curve("fp_garland", gar_pts, radius=0.095, bevel_res=2, mat="wreath_green", parent=fp)
    # 4 Cozy red-and-white Christmas stockings hanging below mantel
    for k, sx in enumerate((-0.88, -0.30, 0.30, 0.88)):
        add_box(f"st_cuff_{k}", (0.24, 0.11, 0.12), loc=(sx, -0.68, 1.98), mat="white_fur", bevel=0.025, segs=1, parent=fp)
        add_box(f"st_leg_{k}",  (0.20, 0.09, 0.34), loc=(sx, -0.68, 1.76), mat="festive_red", bevel=0.03, segs=1, parent=fp)
        add_ico(f"st_toe_{k}",  0.11, subdiv=1, loc=(sx + 0.08, -0.68, 1.60), scale=(1.35, 0.72, 0.78), mat="festive_red", parent=fp)
    # Wreath centered proudly on the FRONT face of the tapered chimney breast above mantel!
    add_wreath("fp_wreath", loc=(0, -0.76, 3.02), rot=(math.pi * 0.5, 0, 0), radius=0.46, parent=fp)
    # Glowing fire logs + sculpted flickering flame tongues seated deep INSIDE the firebox!
    add_box("fp_embers", (1.05, 0.62, 0.12), loc=(0, 0.08, 0.20), mat="fire_outer", bevel=0.04, segs=1, parent=fp)
    for li, (lx, ly, lr) in enumerate([(-0.18, 0.08, 0.35), (0.18, 0.08, -0.35), (0.0, 0.16, 0.05)]):
        add_cylinder(f"fp_log_{li}", 0.10, 0.09, 0.92, segs=7, loc=(lx, ly, 0.28 + li * 0.04),
                     rot=(0, math.pi * 0.5, lr), mat="log_dark", bevel=0.015, parent=fp)
    add_campfire_flames("fp_flames", loc=(0, 0.08, 0.24), scale=1.35, parent=fp)

    # Framed cozy holiday paintings flanking the fireplace
    for pi, px in enumerate((-2.62, 1.65)):
        add_box(f"frame_{pi}", (0.82, 0.08, 0.98), loc=(px, hrm - 0.22, 2.85), mat="festive_gold", bevel=0.02, segs=1, parent=root)
        add_box(f"art_{pi}",   (0.64, 0.09, 0.80), loc=(px, hrm - 0.24, 2.85), mat="festive_teal" if pi == 0 else "awning_orange", bevel=0.005, segs=1, parent=root)

    # Snowy night paned window on Left Wall (-X) facing INWARD (+X) with draped crimson curtains!
    add_multipane_window("room_win", 1.56, 1.72, loc=(-hrm + 0.10, -0.58, 2.62),
                         rot=(0, 0, math.pi * 0.5), mat_frame="timber_honey", mat_glow="window_night",
                         snow_sill=False, cols=2, rows=2, parent=root)
    # Curtain rod & left/right gathered crimson drapes
    add_cylinder("curt_rod", 0.035, 0.035, 2.25, segs=8, loc=(-hrm + 0.22, -0.58, 3.62), rot=(math.pi * 0.5, 0, 0), mat="brass", bevel=0.01, parent=root)
    for sy in (-1, 1):
        add_box(f"curt_{sy}", (0.16, 0.42, 2.18), loc=(-hrm + 0.20, -0.58 + sy * 0.92, 2.50), mat="festive_red", bevel=0.05, segs=2, parent=root)

    # Plush cozy tufted armchair facing the hearth on the front-left!
    ch_g = make_empty("armchair", (-2.12, -1.18, 0.16), (0, 0, -0.68), parent=root)
    add_box("ch_base", (1.34, 1.24, 0.42), loc=(0, 0, 0.28), mat="armchair", bevel=0.08, segs=2, parent=ch_g)
    add_box("ch_seat", (1.02, 1.08, 0.28), loc=(0, -0.06, 0.58), mat="cushion", bevel=0.09, segs=2, parent=ch_g)
    add_box("ch_pillow", (0.48, 0.22, 0.42), loc=(0.12, 0.24, 0.88), rot=(-0.22, 0.14, -0.18), mat="awning_cream", bevel=0.07, segs=2, parent=ch_g)
    add_box("ch_back", (1.28, 0.34, 1.18), loc=(0, 0.48, 0.94), rot=(-0.14, 0, 0), mat="armchair", bevel=0.10, segs=2, parent=ch_g)
    for sx in (-0.64, 0.64):
        add_box(f"ch_arm{sx}", (0.28, 1.24, 0.42), loc=(sx, -0.02, 0.68), mat="armchair", bevel=0.09, segs=2, parent=ch_g)
    for lx in (-0.52, 0.52):
        for ly in (-0.46, 0.46):
            add_cylinder(f"ch_leg_{lx}_{ly}", 0.05, 0.07, 0.18, segs=7, loc=(lx, ly, 0.09), mat="log_dark", bevel=0.01, parent=ch_g)

    # Decorated indoor Christmas tree + gifts in the back-right corner (cleanly clear of hearth!)
    add_christmas_tree("room_tree", loc=(2.48, 2.02, 0.16), scale=0.78, with_star=True, parent=root)
    add_gift_box("rm_g1", (0.52, 0.48, 0.44), loc=(1.68, 1.02, 0.16), rot_z=0.35, mat_box="festive_red", mat_ribbon="festive_gold", parent=root)
    add_gift_box("rm_g2", (0.46, 0.46, 0.52), loc=(2.52, 0.88, 0.16), rot_z=-0.22, mat_box="festive_blue", mat_ribbon="icing_white", parent=root)
    add_gift_box("rm_g3", (0.44, 0.44, 0.40), loc=(3.02, 1.48, 0.16), rot_z=0.18, mat_box="festive_green", mat_ribbon="festive_red", parent=root)

    bake_scene_ao(ao_radius=1.35, ao_strength=0.40)
    export_glb(os.path.join(OUT_MODELS, "fireplace.glb"))
    render_preview(
        os.path.join(OUT_PREVIEWS, "04_fireplace.png"),
        cam_loc=(11.0, -11.0, 9.0),
        target=(0.0, 0.1, 1.8),
        extra_lights=[(-0.55, 2.35, 1.25, 220.0, (1.0, 0.62, 0.25)), (1.8, 0.6, 2.8, 95.0, (1.0, 0.85, 0.60))],
    )


if __name__ == "__main__":
    build_01_cabin()
    build_02_plaza()
    build_03_sleigh()
    build_04_fireplace()
    print("[DONE] Scenes 01-04 built, baked, exported, and previewed!")
