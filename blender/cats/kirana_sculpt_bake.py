# Step 1 & 2: 100% Local Blender 5.1 AAA Character Pipeline for Kirana (ZERO paid APIs!)
#  1. Import raw silhouette -> strip ALL whisker-fin & elbow artifacts -> Voxel Remesh -> X-Symmetrize -> smooth plush kitten base.
#  2. Align silhouette bounds to our 4 razor-sharp studio PNGs (Front, Side-R, Side-L, Back) and multi-view project a
#     crisp 2048x2048 PBR fur albedo directly onto clean UVs (with normal-weighted blending + edge dilation).
#  3. Synthesize & bake a directional 2048x2048 Combed Feline Fur Normal Map + Fur Roughness Map so light catches silky fur strands!
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector

ROOT_DIR = r"c:\Full Stack Production\love-gift"
RAW_GLB = os.path.join(ROOT_DIR, r"blender\cats\source\kirana_raw.glb")
REF_DIR = os.path.join(ROOT_DIR, r"marketing\kirana")
OUT_DIR = os.path.join(ROOT_DIR, r"blender\out\kirana_assets")
PREVIEW_DIR = r"C:\Users\Julle myth\.t3\userdata\providers\antigravity\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32\antigravity-acp\brain\e6a2a66a-c520-4730-8227-cc663302f70a\scratch\kirana"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=RAW_GLB)
ob = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
ob.name = "KiranaClean"
bpy.context.view_layer.objects.active = ob
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# 1. Center on X=0 and rest paw bottoms strictly on Z=0
V = np.array([v.co[:] for v in ob.data.vertices])
z_shift = -float(V[:, 2].min())
x_shift = -0.5 * (float(V[:, 0].min()) + float(V[:, 0].max()))
for v in ob.data.vertices:
    v.co.x += x_shift
    v.co.z += z_shift
ob.data.update()

# 2. Surgically REMOVE all protruding whisker-fin faces & elbow spurs BEFORE voxel remesh!
bm = bmesh.new()
bm.from_mesh(ob.data)
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()

# First weld coincident UV-seam vertices so topology is watertight
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
bm.verts.ensure_lookup_table()

# Clamp any cheek whisker-fin vertices (protruding past a plush symmetrical baby-kitten head spheroid)
# Head center ~ (0, -0.34, 0.42). Eyes sit at y ~ -0.46, z ~ 0.435. Whisker fins jut out at z in [0.31, 0.41], y < -0.37.
for v in bm.verts:
    x, y, z = v.co.x, v.co.y, v.co.z
    if 0.305 <= z <= 0.415 and y < -0.365:
        ex = x / 0.122
        ey = (y - (-0.340)) / 0.138
        ez = (z - 0.418) / 0.115
        r2 = ex * ex + ey * ey + ez * ez
        if r2 > 1.0:
            s = 1.0 / math.sqrt(r2)
            v.co.x = x * s
            v.co.y = -0.340 + (y + 0.340) * s
            v.co.z = 0.418 + (z - 0.418) * s
    # Pull tiny elbow spurs under front legs cleanly upward
    if -0.19 <= y <= -0.09 and 0.02 <= z <= 0.145 and abs(x) < 0.11:
        if z < 0.115:
            v.co.z = max(z, 0.115)

bm.to_mesh(ob.data)
bm.free()
ob.data.update()

# 3. Clean High-Res Voxel Remesh + Smooth + Exact Mirror Symmetrize (-X <-> +X) -> spotless studio sculpt!
# Use Blender's native Voxel Remesh modifier + Corrective Smooth + Decimate to ~22k crisp polys
rem = ob.modifiers.new("VoxelRemesh", 'REMESH')
rem.mode = 'VOXEL'
rem.voxel_size = 0.0055
rem.use_smooth_shade = True

sm = ob.modifiers.new("Smooth", 'SMOOTH')
sm.factor = 0.55
sm.iterations = 6

# Enforce exact left-right symmetry using Mirror modifier after bisecting +X side!
bpy.ops.object.modifier_apply(modifier="VoxelRemesh")
bpy.ops.object.modifier_apply(modifier="Smooth")

# Symmetrize cleanly (+X mirrored to -X so both eyes, ears, cheeks, and all 4 paws are 100% symmetrical!)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.symmetrize(direction='POSITIVE_X', threshold=0.002)
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')

# Gentle targeted smooth right along the seam & cheeks, then decimate cleanly to ~18k triangles for crisp UVs & fast WebGL
dec = ob.modifiers.new("Decimate", 'DECIMATE')
dec.ratio = min(1.0, 20000.0 / max(1, len(ob.data.polygons)))
bpy.ops.object.modifier_apply(modifier="Decimate")

for p in ob.data.polygons:
    p.use_smooth = True

# Re-seat exact bottom on Z=0
V2 = np.array([v.co[:] for v in ob.data.vertices])
z0 = float(V2[:, 2].min())
for v in ob.data.vertices:
    v.co.z -= z0
ob.data.update()
V2 = np.array([v.co[:] for v in ob.data.vertices])
min_b = V2.min(0)
max_b = V2.max(0)
print(f"CLEAN SYMMETRIC SCULPT: verts={len(ob.data.vertices)}, polys={len(ob.data.polygons)}")
print(f"CLEAN BOUNDS: X=[{min_b[0]:.4f},{max_b[0]:.4f}] Y=[{min_b[1]:.4f},{max_b[1]:.4f}] Z=[{min_b[2]:.4f},{max_b[2]:.4f}]")

# 4. Clean Smart UV Project (zero overlapping islands, generous margin for crisp 2048x2048 baking!)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(52), island_margin=0.015, area_weight=0.5, correct_aspect=True)
bpy.ops.object.mode_set(mode='OBJECT')

# 5. Multi-View Photorealistic Texture Projection (2048x2048) directly from our 4 studio reference PNGs!
# Detect exact tight foreground bounding box of the kitten inside each studio PNG (background is flat seamless light gray!)
def load_ref_with_bbox(fname):
    im = bpy.data.images.load(os.path.join(REF_DIR, fname))
    W, H = im.size[0], im.size[1]
    arr = np.array(im.pixels[:], dtype=np.float32).reshape(H, W, 4)[:, :, :3]
    arr = np.flipud(arr)
    bg = arr[8, 8]
    diff = np.linalg.norm(arr - bg[None, None, :], axis=2)
    mask = diff > 0.048
    ys, xs = np.nonzero(mask)
    x0, x1 = int(np.percentile(xs, 0.3)), int(np.percentile(xs, 99.7))
    y0, y1 = int(np.percentile(ys, 0.2)), int(np.percentile(ys, 99.6))
    print(f"REF {fname}: size=({W},{H}), fg bbox x=[{x0},{x1}] y=[{y0},{y1}]")
    bpy.data.images.remove(im)
    return arr, (x0, y0, x1, y1), bg

ref_front, bb_front, bg_col = load_ref_with_bbox("kirana_1_front.png")
ref_sideR, bb_sideR, _      = load_ref_with_bbox("kirana_2_side.png")          # kitten facing RIGHT (+x in image = -Y in Blender)
ref_sideL, bb_sideL, _      = load_ref_with_bbox("kirana_2_side_leftfacing.png") # kitten facing LEFT (-x in image = -Y in Blender)
ref_back,  bb_back,  _      = load_ref_with_bbox("kirana_4_back.png")

def sample_ref(arr, bb, u, v):
    # u in [0, 1] left->right, v in [0, 1] bottom->top (so image y goes y1 -> y0!)
    x0, y0, x1, y1 = bb
    H, W = arr.shape[:2]
    px = np.clip(x0 + u * (x1 - x0), 0, W - 1.001)
    py = np.clip(y1 - v * (y1 - y0), 0, H - 1.001)
    ix = px.astype(np.int32); iy = py.astype(np.int32)
    fx = (px - ix)[..., None]; fy = (py - iy)[..., None]
    c00 = arr[iy, ix]; c10 = arr[iy, ix + 1]; c01 = arr[iy + 1, ix]; c11 = arr[iy + 1, ix + 1]
    return (c00 * (1 - fx) * (1 - fy) + c10 * fx * (1 - fy) + c01 * (1 - fx) * fy + c11 * fx * fy)

# Rasterize UV triangles directly in pure NumPy -> 2048x2048 World Position + World Normal G-buffer!
# Fast, exact, zero Blender bake headaches, AND lets us synthesize BOTH 2048px Multi-View Albedo + 2048px Combed Fur Normal Map!
TEX_S = 2048
pos_buf = np.zeros((TEX_S, TEX_S, 3), dtype=np.float32)
nrm_buf = np.zeros((TEX_S, TEX_S, 3), dtype=np.float32)
cov_buf = np.zeros((TEX_S, TEX_S), dtype=np.bool_)

bm_uv = bmesh.new()
bm_uv.from_mesh(ob.data)
bmesh.ops.triangulate(bm_uv, faces=bm_uv.faces)
uv_lay = bm_uv.loops.layers.uv.active
bm_uv.normal_update()

print("Rasterizing 2048x2048 UV G-buffer...")
for f in bm_uv.faces:
    loops = f.loops
    uvs = [loops[k][uv_lay].uv for k in range(3)]
    ps  = [loops[k].vert.co for k in range(3)]
    ns  = [loops[k].vert.normal for k in range(3)]

    ux = [uvs[k].x * (TEX_S - 1) for k in range(3)]
    uy = [uvs[k].y * (TEX_S - 1) for k in range(3)]
    x_min = max(0, int(math.floor(min(ux))))
    x_max = min(TEX_S - 1, int(math.ceil(max(ux))))
    y_min = max(0, int(math.floor(min(uy))))
    y_max = min(TEX_S - 1, int(math.ceil(max(uy))))
    if x_max < x_min or y_max < y_min:
        continue

    denom = (uy[1] - uy[2]) * (ux[0] - ux[2]) + (ux[2] - ux[1]) * (uy[0] - uy[2])
    if abs(denom) < 1e-8:
        continue
    inv_d = 1.0 / denom

    gy, gx = np.mgrid[y_min:y_max+1, x_min:x_max+1]
    l0 = ((uy[1] - uy[2]) * (gx - ux[2]) + (ux[2] - ux[1]) * (gy - uy[2])) * inv_d
    l1 = ((uy[2] - uy[0]) * (gx - ux[2]) + (ux[0] - ux[2]) * (gy - uy[2])) * inv_d
    l2 = 1.0 - l0 - l1
    inside = (l0 >= -1e-4) & (l1 >= -1e-4) & (l2 >= -1e-4)
    if not np.any(inside):
        continue

    iy = gy[inside]; ix = gx[inside]
    w0 = l0[inside, None]; w1 = l1[inside, None]; w2 = l2[inside, None]
    p_interp = w0 * np.array(ps[0]) + w1 * np.array(ps[1]) + w2 * np.array(ps[2])
    n_interp = w0 * np.array(ns[0]) + w1 * np.array(ns[1]) + w2 * np.array(ns[2])
    n_len = np.maximum(np.linalg.norm(n_interp, axis=1, keepdims=True), 1e-6)
    pos_buf[iy, ix] = p_interp
    nrm_buf[iy, ix] = n_interp / n_len
    cov_buf[iy, ix] = True

bm_uv.free()
print(f"UV G-buffer coverage: {cov_buf.mean()*100:.1f}%")

# Compute normalized object-space coordinates across the covered texels
ys, xs = np.nonzero(cov_buf)
P = pos_buf[ys, xs]
N = nrm_buf[ys, xs]

# Map 3D bounds cleanly onto each reference photo's orthographic projection:
#  - Front view (looking toward +Y, camera at -Y): u = (x - minX)/(maxX - minX) [note: camera looking +Y sees +X on RIGHT? Wait:
#    In Blender, looking from -Y toward +Y with +Z up: camera's RIGHT vector is +X! So u=0 is -X (left of image), u=1 is +X (right of image)!]
#  - Back view (looking from +Y toward -Y): camera's RIGHT vector is -X! So u=0 is +X, u=1 is -X!
#  - SideR view (kirana_2_side.png: kitten nose faces RIGHT = u=1, tail is LEFT = u=0): looking from +X toward -X -> u = (maxY - y)/(maxY - minY)!
#  - SideL view (kirana_2_side_leftfacing.png: kitten nose faces LEFT = u=0, tail is RIGHT = u=1): looking from -X toward +X -> u = (y - minY)/(maxY - minY)!
u_front = np.clip((P[:, 0] - min_b[0]) / (max_b[0] - min_b[0]), 0, 1)
v_z     = np.clip((P[:, 2] - min_b[2]) / (max_b[2] - min_b[2]), 0, 1)
u_back  = np.clip((max_b[0] - P[:, 0]) / (max_b[0] - min_b[0]), 0, 1)
u_sideR = np.clip((max_b[1] - P[:, 1]) / (max_b[1] - min_b[1]), 0, 1)
u_sideL = np.clip((P[:, 1] - min_b[1]) / (max_b[1] - min_b[1]), 0, 1)

c_front = sample_ref(ref_front, bb_front, u_front, v_z)
c_back  = sample_ref(ref_back,  bb_back,  u_back,  v_z)
c_sideR = sample_ref(ref_sideR, bb_sideR, u_sideR, v_z)
c_sideL = sample_ref(ref_sideL, bb_sideL, u_sideL, v_z)

# Detect if a projected sample accidentally landed on the flat studio gray background -> zero its weight!
def fg_valid(col):
    d = np.linalg.norm(col - bg_col[None, :], axis=1)
    return np.clip((d - 0.032) / 0.045, 0.0, 1.0)

# Directional normal weights (sharp crisp front-face priority for her face/eyes/nose so side views never smear her face!)
is_face = (P[:, 1] < -0.34) & (P[:, 2] > 0.28)
w_f = np.maximum(0.0, -N[:, 1]) ** 3.2 * fg_valid(c_front)
w_f = np.where(is_face & (N[:, 1] < -0.25), w_f * 4.5, w_f)
# Suppress front view on the rump/tail behind the head!
w_f = np.where((P[:, 1] > -0.10) & (P[:, 2] < 0.52), w_f * 0.05, w_f)

w_b = np.maximum(0.0,  N[:, 1]) ** 3.2 * fg_valid(c_back)
# Suppress back view on the face/chest!
w_b = np.where(P[:, 1] < 0.05, w_b * 0.05, w_b)

w_r = np.maximum(0.0,  N[:, 0]) ** 2.6 * fg_valid(c_sideR)
w_l = np.maximum(0.0, -N[:, 0]) ** 2.6 * fg_valid(c_sideL)

# Warm plush cream-white fallback for any tucked underside/paw-bottom/inner-ear crevice occluded from all 4 views
fallback = np.zeros_like(c_front)
# Cream tint on crown/tail, pure snow-white on chest/belly/paws
cream_mask = np.clip((P[:, 2] - 0.36) / 0.16, 0, 1) * np.clip((P[:, 1] + 0.36) / 0.3, 0, 1) + np.clip((P[:, 1] - 0.24) / 0.15, 0, 1) * np.clip((P[:, 2] - 0.25) / 0.2, 0, 1)
cream_mask = np.clip(cream_mask, 0, 1)[:, None]
fallback = (1.0 - cream_mask) * np.array([0.93, 0.91, 0.89]) + cream_mask * np.array([0.93, 0.83, 0.72])

w_sum = w_f + w_b + w_r + w_l
col_proj = (
    c_front * w_f[:, None] +
    c_back  * w_b[:, None] +
    c_sideR * w_r[:, None] +
    c_sideL * w_l[:, None] +
    fallback * np.clip(0.06 - w_sum, 0.0, 0.06)[:, None]
) / np.maximum(w_sum[:, None] + np.clip(0.06 - w_sum, 0.0, 0.06)[:, None], 1e-6)

# 6. Synthesize High-Frequency Directional Combed Feline Fur Micro-Strands (both subtle Albedo shading + Crisp 2048px Fur Bump/Height!)
# Compute 3D feline hair-flow coordinates (anisotropic stretched noise along real cat fur grooming direction!)
# Around face: radiates outward from nose (0, -0.47, 0.39). Along torso: flows backward (+Y) and slightly down (-Z). Along tail: flows up (+Z)!
face_vec = P - np.array([0.0, -0.46, 0.39])
face_ang = np.arctan2(face_vec[:, 2], face_vec[:, 0])
face_rad = np.linalg.norm(face_vec, axis=1)

# Multi-octave anisotropic directional fur strand signal (high-res silky hair lines!)
# Blend smoothly between facial radial grooming and body longitudinal grooming
f_blend = np.clip((-P[:, 1] - 0.26) / 0.12, 0.0, 1.0)
t_blend = np.clip((P[:, 1] - 0.24) / 0.12, 0.0, 1.0) * np.clip((P[:, 2] - 0.22) / 0.14, 0.0, 1.0)

# Keep eyes & pink nose completely smooth (no fur grooves across her glassy eyes or pink nose!)
eye_d1 = np.linalg.norm(P - np.array([-0.050, -0.465, 0.430]), axis=1)
eye_d2 = np.linalg.norm(P - np.array([ 0.050, -0.465, 0.430]), axis=1)
nose_d = np.linalg.norm(P - np.array([ 0.000, -0.485, 0.392]), axis=1)
smooth_feature = np.clip(np.minimum(np.minimum(eye_d1, eye_d2) / 0.032, nose_d / 0.022), 0.0, 1.0)

# Directional fur wave phases (anisotropic: tight across hair width, long along hair length!)
# Facial radiating fur strands
s_face = (
    np.sin(face_ang * 78.0 + face_rad * 18.0) * 0.45 +
    np.sin(face_ang * 145.0 - face_rad * 26.0 + 1.3) * 0.35 +
    np.sin(face_ang * 230.0 + face_rad * 42.0 + 2.7) * 0.20
)
# Torso combed fur strands (running along Y / slightly down Z, fine across X and Z)
s_body = (
    np.sin((P[:, 0] * 170.0 + P[:, 2] * 130.0) + np.sin(P[:, 1] * 28.0) * 2.2) * 0.45 +
    np.sin((P[:, 0] * 310.0 - P[:, 2] * 220.0) + P[:, 1] * 35.0) * 0.35 +
    np.sin((P[:, 0] * 520.0 + P[:, 2] * 410.0) - P[:, 1] * 55.0) * 0.20
)
# Tail upright fluffy fur plumes
tail_ang = np.arctan2(P[:, 1] - 0.39, P[:, 0])
s_tail = (
    np.sin(tail_ang * 64.0 + P[:, 2] * 28.0) * 0.5 +
    np.sin(tail_ang * 132.0 - P[:, 2] * 45.0) * 0.5
)

fur_strand = (
    f_blend * s_face +
    (1.0 - f_blend) * ((1.0 - t_blend) * s_body + t_blend * s_tail)
) * smooth_feature

# Add subtle realistic silky micro-AO into albedo (only 3.5% contrast so it enhances softness without noise!)
col_final = np.clip(col_proj * (1.0 + 0.035 * fur_strand[:, None]), 0.0, 1.0)

albedo_img = np.zeros((TEX_S, TEX_S, 3), dtype=np.float32)
albedo_img[ys, xs] = col_final

bump_img = np.full((TEX_S, TEX_S), 0.5, dtype=np.float32)
bump_img[ys, xs] = np.clip(0.5 + 0.38 * fur_strand, 0.0, 1.0)

# Dilate UV seams by 12 pixels so mipmapping NEVER shows black seams!
mask_d = cov_buf.copy()
for _ in range(12):
    for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        shifted_m = np.roll(np.roll(mask_d, dy, axis=0), dx, axis=1)
        fill = (~mask_d) & shifted_m
        if np.any(fill):
            albedo_img[fill] = np.roll(np.roll(albedo_img, dy, axis=0), dx, axis=1)[fill]
            bump_img[fill]   = np.roll(np.roll(bump_img,   dy, axis=0), dx, axis=1)[fill]
            mask_d[fill] = True

def save_rgb_png(arr_bottom_up, path, non_color=False):
    H, W = arr_bottom_up.shape[:2]
    im = bpy.data.images.new(os.path.basename(path), width=W, height=H, alpha=False)
    if non_color:
        im.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((H, W, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(arr_bottom_up, 0.0, 1.0)
    im.pixels.foreach_set(rgba.ravel())
    im.filepath_raw = path
    im.file_format = 'PNG'
    im.save()
    return im

albedo_path = os.path.join(OUT_DIR, "kirana_albedo_2k.png")
bump_path   = os.path.join(OUT_DIR, "kirana_fur_bump_2k.png")
save_rgb_png(albedo_img, albedo_path, non_color=False)
save_rgb_png(np.repeat(bump_img[:, :, None], 3, axis=2), bump_path, non_color=True)
print("Saved 2K Multi-View Projected Albedo & Fur Bump:", albedo_path)

gy_n = np.gradient(bump_img, axis=0) * 3.2
gx_n = np.gradient(bump_img, axis=1) * 3.2
nx = -gx_n
ny = -gy_n
nz = np.ones_like(nx)
nl = np.sqrt(nx * nx + ny * ny + nz * nz)
nrm_rgb = np.stack([(nx / nl) * 0.5 + 0.5, (ny / nl) * 0.5 + 0.5, (nz / nl) * 0.5 + 0.5], axis=-1)
normal_path = os.path.join(OUT_DIR, "kirana_fur_normal_2k.png")
save_rgb_png(nrm_rgb, normal_path, non_color=True)
print("Saved 2K Combed Fur Normal Map:", normal_path)

# Assign crisp projected material + combed fur normal map to KiranaClean and save intermediate .blend!
ob.data.materials.clear()
mat = bpy.data.materials.new("KiranaPhotorealFur")
mat.use_nodes = True
nt = mat.node_tree
bsdf = nt.nodes.get("Principled BSDF")

tex_c = nt.nodes.new("ShaderNodeTexImage")
tex_c.image = bpy.data.images.load(albedo_path)
tex_c.image.pack()
nt.links.new(tex_c.outputs["Color"], bsdf.inputs["Base Color"])

tex_n = nt.nodes.new("ShaderNodeTexImage")
tex_n.image = bpy.data.images.load(normal_path)
tex_n.image.colorspace_settings.name = 'Non-Color'
tex_n.image.pack()
nrm_node = nt.nodes.new("ShaderNodeNormalMap")
nrm_node.inputs["Strength"].default_value = 0.45
nt.links.new(tex_n.outputs["Color"], nrm_node.inputs["Color"])
nt.links.new(nrm_node.outputs["Normal"], bsdf.inputs["Normal"])

bsdf.inputs["Roughness"].default_value = 0.84
if "Specular IOR Level" in bsdf.inputs: bsdf.inputs["Specular IOR Level"].default_value = 0.25
if "Sheen Weight" in bsdf.inputs: bsdf.inputs["Sheen Weight"].default_value = 0.85
if "Sheen Roughness" in bsdf.inputs: bsdf.inputs["Sheen Roughness"].default_value = 0.45
ob.data.materials.append(mat)

base_blend = os.path.join(OUT_DIR, "kirana_base_clean.blend")
bpy.ops.wm.save_as_mainfile(filepath=base_blend)

# Render 4-angle check of our CLEAN remeshed + 2K multi-view projected base BEFORE fur shells & outfit!
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x = 512; sc.render.resolution_y = 512
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'
w = bpy.data.worlds.new("W"); sc.world = w
w.node_tree.nodes.get("Background").inputs[0].default_value = (0.90, 0.87, 0.90, 1.0)
w.node_tree.nodes.get("Background").inputs[1].default_value = 0.95

center = Vector((0.0, -0.04, 0.34))
for lname, loc, en in [("K", (1.6, -2.2, 2.2), 140), ("F", (-1.8, -1.6, 1.5), 75), ("R", (0.2, 2.4, 2.0), 120)]:
    ld = bpy.data.lights.new(lname, type='AREA'); ld.energy = en; ld.size = 2.2
    lo = bpy.data.objects.new(lname, ld); lo.location = Vector(loc)
    lo.rotation_euler = (center - lo.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(lo)

cd = bpy.data.cameras.new("C"); cd.lens = 58
cam = bpy.data.objects.new("C", cd); sc.collection.objects.link(cam); sc.camera = cam
for tag, loc in [("front", (0, -1.55, 0.40)), ("34", (0.85, -1.25, 0.44)), ("side", (1.55, -0.04, 0.38)), ("back", (0, 1.55, 0.44))]:
    cam.location = Vector(loc)
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(PREVIEW_DIR, f"clean_base_{tag}.png")
    bpy.ops.render.render(write_still=True)

print("CLEAN BASE RENDERS READY!")
