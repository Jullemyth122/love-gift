# Build, clean, dress, rig, and animate Kirana (fluffy baby flame-point Persian kitten in sheer pink tulle tutu & bow).
# Runs in Blender 5.1+ headless:
#   blender --background --factory-startup --python blender/cats/kirana_rig.py
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Euler, Quaternion, Matrix

ROOT_DIR = r"c:\Full Stack Production\love-gift"
RAW_GLB = os.path.join(ROOT_DIR, r"blender\cats\source\kirana_raw.glb")
OUT_GLB = os.path.join(ROOT_DIR, r"blender\out\cat-kirana.v1.glb")
OUT_BLEND = os.path.join(ROOT_DIR, r"blender\out\kirana_rig.blend")
PREVIEW_DIR = r"C:\Users\Julle myth\.t3\userdata\providers\antigravity\ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32\antigravity-acp\brain\e6a2a66a-c520-4730-8227-cc663302f70a\scratch\kirana"

os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(PREVIEW_DIR, exist_ok=True)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=RAW_GLB)

body = [o for o in bpy.context.scene.objects if o.type == 'MESH'][0]
body.name = "KiranaBody"
bpy.context.view_layer.objects.active = body
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

# 1. Shift kitten cleanly so paw bottoms rest on z = 0, centered on x = 0, facing -Y
verts_raw = np.array([v.co[:] for v in body.data.vertices])
Z_SHIFT = -float(verts_raw[:, 2].min())
X_SHIFT = -0.5 * (float(verts_raw[:, 0].min()) + float(verts_raw[:, 0].max()))
for v in body.data.vertices:
    v.co.x += X_SHIFT
    v.co.z += Z_SHIFT
body.data.update()
print(f"Shifted Kirana: X_SHIFT={X_SHIFT:.4f}, Z_SHIFT={Z_SHIFT:.4f}")

# 2. Surgical cleanup of TRELLIS cheek whisker-fin artifacts & tiny front-elbow spurs + texture inpainting
bm = bmesh.new()
bm.from_mesh(body.data)
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()

# Cheek/muzzle plush ellipsoid center (in shifted space: head center ~ (0, -0.345, 0.415))
HEAD_C = Vector((0.0, -0.345, 0.420))
# Clamp protruding flat whisker-fin vertices right below eye level (z in [0.315, 0.405], y < -0.39) onto smooth round cheeks
flap_verts = set()
for v in bm.verts:
    co = v.co
    # Cheek whisker-fin region (below eyes, jutting out past plush cheeks or forward past snout)
    if 0.310 <= co.z <= 0.408 and co.y < -0.385:
        # Ellipsoid radius of clean round baby kitten cheek
        ex = co.x / 0.124
        ey = (co.y - (-0.345)) / 0.136
        ez = (co.z - 0.412) / 0.118
        r2 = ex * ex + ey * ey + ez * ez
        if r2 > 1.0:
            scale = 1.0 / math.sqrt(r2)
            co.x *= scale
            co.y = -0.345 + (co.y + 0.345) * scale
            co.z = 0.412 + (co.z - 0.412) * scale
            flap_verts.add(v)
    # Also tuck tiny downward spur right behind front elbows (y in [-0.18, -0.11], z in [0.04, 0.15])
    if -0.185 <= co.y <= -0.105 and 0.035 <= co.z <= 0.155 and abs(co.x) < 0.10:
        # Gently pull sharp dangling spur upward into the smooth underside of the elbow/chest
        if co.z < 0.115 and co.y > -0.165:
            co.z = max(co.z, 0.105 + (co.y + 0.165) * 0.45)
            flap_verts.add(v)

# Localized Laplacian smooth ONLY on modified cheek/elbow vertices + 1-ring neighbors
smooth_verts = set(flap_verts)
for v in list(flap_verts):
    for e in v.link_edges:
        smooth_verts.add(e.other_vert(v))
for _ in range(5):
    new_pos = {}
    for v in smooth_verts:
        nbrs = [e.other_vert(v).co for e in v.link_edges]
        if nbrs:
            avg = sum(nbrs, Vector((0, 0, 0))) / len(nbrs)
            new_pos[v] = v.co.lerp(avg, 0.45)
    for v, p in new_pos.items():
        v.co = p

# Clean dark whisker smudge texels on the 1024x1024 fur texture right in that cheek-flap zone
mat = body.data.materials[0]
mat.name = "KiranaFur"
img = None
for n in mat.node_tree.nodes:
    if n.type == 'TEX_IMAGE' and n.image:
        img = n.image
        break

if img:
    W, H = img.size[0], img.size[1]
    pix = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)
    uv_layer = bm.loops.layers.uv.active
    # Paint over any dark pixels mapped to faces in the cheek-flap / lower-snout artifact zone (excluding eyes & nose)
    cleaned_px = 0
    for f in bm.faces:
        c = f.calc_center_median()
        # Exclude eyes (z > 0.398 and |x| in [0.025, 0.075]) and pink nose (|x| < 0.024, z in [0.375, 0.405])
        in_cheek_flap = (0.315 <= c.z <= 0.404 and c.y < -0.370 and abs(c.x) > 0.028)
        in_chin_shadow = (0.310 <= c.z <= 0.376 and c.y < -0.415)
        if not (in_cheek_flap or in_chin_shadow):
            continue
        uvs = [l[uv_layer].uv for l in f.loops]
        u0 = max(0, int(min(u.x for u in uvs) * W) - 2)
        u1 = min(W - 1, int(max(u.x for u in uvs) * W) + 2)
        v0 = max(0, int(min(u.y for u in uvs) * H) - 2)
        v1 = min(H - 1, int(max(u.y for u in uvs) * H) + 2)
        patch = pix[v0:v1+1, u0:u1+1]
        lum = 0.299 * patch[:,:,0] + 0.587 * patch[:,:,1] + 0.114 * patch[:,:,2]
        # Replace dark smudge artifact pixels (< 0.62) with soft warm plush white-cream fur
        mask = lum < 0.62
        if np.any(mask):
            cleaned_px += int(mask.sum())
            patch[mask, 0] = 0.87
            patch[mask, 1] = 0.84
            patch[mask, 2] = 0.80
            pix[v0:v1+1, u0:u1+1] = patch
    img.pixels.foreach_set(pix.ravel())
    img.pack()
    print(f"Cleaned {cleaned_px} dark cheek-artifact texels in KiranaFur texture.")

# Upgrade fur material shading so her plush coat looks ultra-soft, velvety, and bright in Three.js & Blender
bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
if bsdf:
    bsdf.inputs["Roughness"].default_value = 0.86
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.22
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.65
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.55

bm.to_mesh(body.data)
bm.free()
body.data.update()
for p in body.data.polygons:
    p.use_smooth = True

# 3. Preserve Kirana's real sculpted eyes & subtle glossy sheen (no overlapping fake spheres!)
eyes_obj = None

# 4. Delicate 3D Translucent Ivory Kitten Whiskers (3 curving fine strands per cheek)
whisker_mat = bpy.data.materials.new("KiranaWhiskers")
whisker_mat.use_nodes = True
w_bsdf = whisker_mat.node_tree.nodes.get("Principled BSDF")
w_bsdf.inputs["Base Color"].default_value = (0.97, 0.95, 0.92, 1.0)
w_bsdf.inputs["Roughness"].default_value = 0.45

w_bm = bmesh.new()
for side in (-1.0, 1.0):
    for idx, (dz, dy, tilt_z, length) in enumerate([
        (0.004, -0.002, 0.012, 0.072),
        (-0.005, 0.000, -0.005, 0.078),
        (-0.014, 0.003, -0.020, 0.068),
    ]):
        p0 = Vector((side * 0.036, -0.472 + dy, 0.386 + dz))
        segs = 6
        ring_prev = None
        for s in range(segs + 1):
            t = s / segs
            p = Vector((
                p0.x + side * length * t,
                p0.y + 0.018 * (t * t),
                p0.z + tilt_z * t - 0.014 * (t * t),
            ))
            rad = (1.0 - 0.82 * t) * 0.0014
            # small 5-sided ring around X-tangent
            ring = []
            for k in range(5):
                a = k * (2.0 * math.pi / 5.0)
                ring.append(w_bm.verts.new(p + Vector((0.0, math.cos(a) * rad, math.sin(a) * rad))))
            if ring_prev:
                for k in range(5):
                    k2 = (k + 1) % 5
                    w_bm.faces.new((ring_prev[k], ring_prev[k2], ring[k2], ring[k]))
            ring_prev = ring
w_mesh = bpy.data.meshes.new("KiranaWhiskersMesh")
w_bm.to_mesh(w_mesh); w_bm.free()
for p in w_mesh.polygons: p.use_smooth = True
w_mesh.materials.append(whisker_mat)
whiskers_obj = bpy.data.objects.new("KiranaWhiskers", w_mesh)
bpy.context.scene.collection.objects.link(whiskers_obj)

# 5. Signature Kirana Voluminous Multi-Layered Sheer Pink Tulle Tutu Ruff (4 ruffled sheer organza layers + satin collar!)
def make_tulle_texture():
    # Crisp procedural sheer woven tulle mesh texture (soft baby-pink with delicate micro-diamond net & radial edge softness)
    S = 512
    img_t = bpy.data.images.new("KiranaTulleTex", width=S, height=S, alpha=True)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    u = xx / S   # around circumference
    v = yy / S   # 0 = collar root, 1 = outer airy ruffled edge
    # Fine diagonal tulle net pattern
    grid1 = np.abs(np.sin((u * 96.0 + v * 28.0) * math.pi))
    grid2 = np.abs(np.sin((u * 96.0 - v * 28.0) * math.pi))
    net = 0.72 + 0.28 * np.maximum(grid1 ** 6, grid2 ** 6)
    # Soft gradient: richer blush-rose at the gathered collar, dreamy translucent pastel pink outward, soft hem at v=1
    r = np.clip(0.98 - 0.04 * (1.0 - v), 0, 1)
    g = np.clip(0.68 + 0.12 * v, 0, 1)
    b = np.clip(0.80 + 0.08 * v, 0, 1)
    # Alpha: gathered dense at collar root, airy sheer mid-ruffle, delicate curled hem lip at outer edge
    edge_hem = np.exp(-((v - 0.96) / 0.03) ** 2) * 0.24
    fade_tip = 1.0 - ss(0.96, 1.0, v) * 0.35
    alpha = np.clip((0.54 - 0.22 * v + edge_hem) * net * fade_tip, 0.16, 0.78)
    rgba = np.stack([r, g, b, alpha], axis=-1)
    img_t.pixels.foreach_set(rgba.ravel())
    img_t.pack()
    return img_t

def make_tulle_material():
    m = bpy.data.materials.new("KiranaTulle")
    m.use_nodes = True
    m.blend_method = 'BLEND'
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = make_tulle_texture()
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
    bsdf.inputs["Roughness"].default_value = 0.62
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.85
    if "Sheen Roughness" in bsdf.inputs:
        bsdf.inputs["Sheen Roughness"].default_value = 0.40
    return m

def make_satin_material(name, color_rgba):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = color_rgba
    bsdf.inputs["Roughness"].default_value = 0.28
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.65
    if "Sheen Weight" in bsdf.inputs:
        bsdf.inputs["Sheen Weight"].default_value = 0.90
    if "Coat Weight" in bsdf.inputs:
        bsdf.inputs["Coat Weight"].default_value = 0.35
    return m

tulle_mat = make_tulle_material()
bow_satin_mat = make_satin_material("KiranaBowSatin", (0.94, 0.42, 0.62, 1.0))
collar_satin_mat = make_satin_material("KiranaCollarSatin", (0.96, 0.62, 0.75, 1.0))

# Collar plane sits right around Kirana's plush neck/shoulders, tilted back so it hugs behind her ears & clears her cheeks!
COLLAR_ORIGIN = Vector((0.0, -0.175, 0.305))
COLLAR_TILT = math.radians(-38.0)  # rotates collar cleanly onto shoulders/neck behind her fluffy cheeks!
COLLAR_MAT = Matrix.Translation(COLLAR_ORIGIN) @ Matrix.Rotation(COLLAR_TILT, 4, 'X')

tutu_bm = bmesh.new()
uv_tutu = tutu_bm.loops.layers.uv.new("UVMap")

# Build 4 voluminous ruffled tulle tiers radiating out from the neck/shoulder collar
tiers = [
    # (rx_in, rz_in, span_out, y_offset, freq1, amp1, freq2, amp2, phase, flare_back)
    (0.118, 0.110, 0.155, -0.022, 13, 0.032, 23, 0.011, 0.0,  0.035),
    (0.120, 0.112, 0.180, -0.004, 15, 0.040, 27, 0.013, 0.8,  0.055),
    (0.122, 0.114, 0.190,  0.014, 14, 0.044, 25, 0.014, 1.7,  0.072),
    (0.120, 0.112, 0.165,  0.030, 12, 0.036, 21, 0.012, 2.5,  0.088),
]
NU, NV = 96, 12
for rx0, rz0, span, yoff, f1, a1, f2, a2, ph, flare in tiers:
    grid = []
    for j in range(NV + 1):
        v = j / NV
        row = []
        for i in range(NU):
            u = i / NU
            ang = u * 2.0 * math.pi  # 0 = +X (left), pi/2 = +Z (top behind head), pi = -X (right), 3pi/2 = -Z (under chin)
            # Keep the ruffle slightly shorter right under her chin/front chest (sin(ang) < 0) so her fluffy white chest & face stay super clear!
            chin_trim = 0.52 + 0.48 * ss(-0.95, 0.35, math.sin(ang))
            # Extra lush ballerina poof on the sides & shoulders!
            side_poof = 1.0 + 0.24 * (math.cos(ang) ** 2)
            r_reach = span * chin_trim * side_poof
            rx = rx0 + r_reach * (v ** 0.92)
            rz = rz0 + r_reach * (v ** 0.92) * 0.92
            # Multi-frequency ruffled tulle pleats that grow dramatically toward the outer scalloped edge
            ruffle_y = (a1 * math.sin(ang * f1 + ph) + a2 * math.sin(ang * f2 - ph * 1.4)) * (v ** 1.35)
            ruffle_r = 0.012 * math.cos(ang * f1 + ph) * (v ** 1.4)
            # Natural gentle sweep backward toward shoulders/back so it flows like Kirana's real TikTok tutu!
            local_p = Vector((
                math.cos(ang) * (rx + ruffle_r),
                yoff + flare * (v ** 1.15) + ruffle_y,
                math.sin(ang) * (rz + ruffle_r),
            ))
            world_p = COLLAR_MAT @ local_p
            # Never clip below the floor
            world_p.z = max(world_p.z, 0.075)
            row.append(tutu_bm.verts.new(world_p))
        grid.append(row)
    for j in range(NV):
        for i in range(NU):
            i2 = (i + 1) % NU
            f = tutu_bm.faces.new((grid[j][i], grid[j][i2], grid[j+1][i2], grid[j+1][i]))
            f.loops[0][uv_tutu].uv = (i / NU, j / NV)
            f.loops[1][uv_tutu].uv = ((i + 1) / NU, j / NV)
            f.loops[2][uv_tutu].uv = ((i + 1) / NU, (j + 1) / NV)
            f.loops[3][uv_tutu].uv = (i / NU, (j + 1) / NV)

tutu_mesh = bpy.data.meshes.new("KiranaTutuMesh")
tutu_bm.to_mesh(tutu_mesh); tutu_bm.free()
for p in tutu_mesh.polygons: p.use_smooth = True
tutu_mesh.materials.append(tulle_mat)
tutu_obj = bpy.data.objects.new("KiranaTutu", tutu_mesh)
bpy.context.scene.collection.objects.link(tutu_obj)

# Satin collar ribbon band tucked right at the root of the tulle ruff
col_bm = bmesh.new()
CN, CR = 48, 8
cgrid = []
for i in range(CN):
    ang = (i / CN) * 2.0 * math.pi
    cx, cz = math.cos(ang) * 0.121, math.sin(ang) * 0.113
    ring = []
    for k in range(CR):
        ka = (k / CR) * 2.0 * math.pi
        lp = Vector((cx + math.cos(ang) * math.cos(ka) * 0.011, 0.004 + math.sin(ka) * 0.016, cz + math.sin(ang) * math.cos(ka) * 0.011))
        ring.append(col_bm.verts.new(COLLAR_MAT @ lp))
    cgrid.append(ring)
for i in range(CN):
    i2 = (i + 1) % CN
    for k in range(CR):
        k2 = (k + 1) % CR
        col_bm.faces.new((cgrid[i][k], cgrid[i2][k], cgrid[i2][k2], cgrid[i][k2]))
col_mesh = bpy.data.meshes.new("KiranaCollarMesh")
col_bm.to_mesh(col_mesh); col_bm.free()
for p in col_mesh.polygons: p.use_smooth = True
col_mesh.materials.append(collar_satin_mat)
collar_obj = bpy.data.objects.new("KiranaCollar", col_mesh)
bpy.context.scene.collection.objects.link(collar_obj)

# 6. Signature Tiny Pink Satin Forehead Ribbon Bow (perched playfully off-center right above Kirana's brow/ear!)
def add_ribbon_strip(bm_out, pts, width, thick=0.0018):
    n = len(pts)
    prev = None
    for i, p in enumerate(pts):
        t_prev = pts[max(0, i - 1)]
        t_next = pts[min(n - 1, i + 1)]
        tan = (t_next - t_prev).normalized()
        # Ribbon face normal mostly along -Y (facing forward)
        ref = Vector((0.0, -1.0, 0.25)).normalized()
        if abs(tan.dot(ref)) > 0.92:
            ref = Vector((1.0, 0.0, 0.0))
        side = tan.cross(ref).normalized()
        norm = side.cross(tan).normalized()
        # 4-corner thin ribbon cross-section (real 3D thickness, crisp glossy highlight!)
        w = width * (0.65 + 0.35 * math.sin((i / max(1, n - 1)) * math.pi))
        ring = [
            bm_out.verts.new(p - side * (w * 0.5) + norm * (thick * 0.5)),
            bm_out.verts.new(p + side * (w * 0.5) + norm * (thick * 0.5)),
            bm_out.verts.new(p + side * (w * 0.5) - norm * (thick * 0.5)),
            bm_out.verts.new(p - side * (w * 0.5) - norm * (thick * 0.5)),
        ]
        if prev:
            for k in range(4):
                k2 = (k + 1) % 4
                bm_out.faces.new((prev[k], prev[k2], ring[k2], ring[k]))
        prev = ring

bow_bm = bmesh.new()
# Build dainty coquette satin bow in local space centered at origin, then place on Kirana's forehead!
for side in (-1.0, 1.0):
    # Plump curved satin loop
    lpts = []
    for k in range(25):
        a = (k / 24.0) * 2.0 * math.pi
        lx = side * (0.022 * (1.0 - math.cos(a)) * 0.5 + 0.004)
        lz = 0.014 * math.sin(a) + 0.003 * (1.0 - math.cos(a))
        ly = -0.011 * math.sin(a * 0.5) * math.sin(a * 0.5) - 0.003 * math.sin(a)
        lpts.append(Vector((lx, ly, lz)))
    add_ribbon_strip(bow_bm, lpts, width=0.011, thick=0.0022)
    # Dainty fluttering satin tail hanging softly down along her brow
    tpts = []
    for k in range(13):
        t = k / 12.0
        tx = side * (0.004 + 0.016 * t + 0.004 * math.sin(t * math.pi))
        tz = -0.003 - 0.032 * t
        ty = -0.006 - 0.005 * math.sin(t * math.pi)
        tpts.append(Vector((tx, ty, tz)))
    add_ribbon_strip(bow_bm, tpts, width=0.009, thick=0.0020)

# Plump center satin bow knot
knot = bmesh.ops.create_uvsphere(bow_bm, u_segments=14, v_segments=10, radius=0.0075)
for v in knot["verts"]:
    v.co.x *= 0.95; v.co.y *= 0.72; v.co.z *= 0.85

# Place bow cleanly ON TOP of Kirana's forehead fur just off-center near her left brow/ear (zero clipping!)
BOW_POS = Vector((0.048, -0.464, 0.514))
BOW_ROT = Euler((math.radians(-22), math.radians(18), math.radians(-18)), 'XYZ').to_matrix().to_4x4()
BOW_MAT = Matrix.Translation(BOW_POS) @ BOW_ROT
bmesh.ops.transform(bow_bm, matrix=BOW_MAT, verts=bow_bm.verts)

bow_mesh = bpy.data.meshes.new("KiranaBowMesh")
bow_bm.to_mesh(bow_mesh); bow_bm.free()
for p in bow_mesh.polygons: p.use_smooth = True
bow_mesh.materials.append(bow_satin_mat)
bow_obj = bpy.data.objects.new("KiranaBow", bow_mesh)
bpy.context.scene.collection.objects.link(bow_obj)

# 7. Full Professional 20-Bone Quadruped + Tutu Secondary-Motion Armature (`KiranaRig`)
arm_data = bpy.data.armatures.new("KiranaRig")
arm = bpy.data.objects.new("KiranaRig", arm_data)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones

def make_bone(name, head, tail, parent=None, connect=False):
    b = eb.new(name)
    b.head = Vector(head)
    b.tail = Vector(tail)
    if parent:
        b.parent = eb[parent]
        b.use_connect = connect
    return b

# Spine & head chain (ground z = 0, facing -Y)
make_bone("root",   (0.0, -0.02, 0.00), (0.0, -0.02, 0.14))
make_bone("pelvis", (0.0,  0.14, 0.22), (0.0,  0.00, 0.23), parent="root")
make_bone("spine",  (0.0,  0.00, 0.23), (0.0, -0.14, 0.25), parent="pelvis", connect=True)
make_bone("chest",  (0.0, -0.14, 0.25), (0.0, -0.25, 0.29), parent="spine", connect=True)
make_bone("neck",   (0.0, -0.25, 0.29), (0.0, -0.32, 0.37), parent="chest", connect=True)
make_bone("head",   (0.0, -0.32, 0.37), (0.0, -0.36, 0.54), parent="neck", connect=True)
make_bone("ear.R",  (-0.075, -0.34, 0.48), (-0.115, -0.35, 0.56), parent="head")
make_bone("ear.L",  ( 0.075, -0.34, 0.48), ( 0.115, -0.35, 0.56), parent="head")

# 4-segment upright fluffy cream tail
TAIL_PTS = [
    (0.0, 0.27, 0.28),
    (0.0, 0.35, 0.39),
    (0.0, 0.42, 0.51),
    (0.0, 0.45, 0.65),
    (0.0, 0.42, 0.80),
]
for i in range(4):
    make_bone(f"tail.{i+1}", TAIL_PTS[i], TAIL_PTS[i+1], parent="pelvis" if i == 0 else f"tail.{i}", connect=(i > 0))

# Articulated 4-legged quadruped limbs (upper + lower paw!)
# Front-Right (-X, -Y) & Front-Left (+X, -Y)
make_bone("leg_FR.upper", (-0.056, -0.215, 0.235), (-0.056, -0.222, 0.110), parent="chest")
make_bone("leg_FR.lower", (-0.056, -0.222, 0.110), (-0.056, -0.230, 0.008), parent="leg_FR.upper", connect=True)
make_bone("leg_FL.upper", ( 0.056, -0.215, 0.235), ( 0.056, -0.222, 0.110), parent="chest")
make_bone("leg_FL.lower", ( 0.056, -0.222, 0.110), ( 0.056, -0.230, 0.008), parent="leg_FL.upper", connect=True)
# Back-Right (-X, +Y) & Back-Left (+X, +Y)
make_bone("leg_BR.upper", (-0.078,  0.125, 0.220), (-0.079,  0.135, 0.105), parent="pelvis")
make_bone("leg_BR.lower", (-0.079,  0.135, 0.105), (-0.079,  0.130, 0.008), parent="leg_BR.upper", connect=True)
make_bone("leg_BL.upper", ( 0.078,  0.125, 0.220), ( 0.079,  0.135, 0.105), parent="pelvis")
make_bone("leg_BL.lower", ( 0.079,  0.135, 0.105), ( 0.079,  0.130, 0.008), parent="leg_BL.upper", connect=True)

# 4 secondary-motion tutu bounce bones radiating from collar center
make_bone("tutu.L", ( 0.11, -0.20, 0.295), ( 0.28, -0.17, 0.30), parent="chest")
make_bone("tutu.R", (-0.11, -0.20, 0.295), (-0.28, -0.17, 0.30), parent="chest")
make_bone("tutu.B", ( 0.00, -0.16, 0.385), ( 0.00, -0.05, 0.51), parent="chest")
make_bone("tutu.F", ( 0.00, -0.25, 0.205), ( 0.00, -0.32, 0.14), parent="chest")

bpy.ops.object.mode_set(mode='OBJECT')

# 8. Smooth Analytical Weight Painting on KiranaBody (zero spiky skin tearing!)
P = np.array([v.co[:] for v in body.data.vertices])
x, y, z = P.T

def seg_weight(a, b, sigma):
    a, b = np.array(a), np.array(b)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0.0, 1.0)
    dist = np.linalg.norm(P - (a + np.outer(t, d)), axis=1)
    return np.exp(-(dist / sigma) ** 2)

w = {}
# Tail mask (strictly behind rump y > 0.22 & rising z > 0.24)
tail_mask = ss(0.22, 0.29, y) * ss(0.21, 0.29, z)
tseg = np.stack([seg_weight(TAIL_PTS[i], TAIL_PTS[i+1], 0.085) for i in range(4)], axis=1)
tseg /= np.maximum(tseg.sum(1, keepdims=True), 1e-6)
for i in range(4):
    w[f"tail.{i+1}"] = tseg[:, i] * tail_mask

# Head & Ears mask (above/forward of neck plane)
neck_plane = (z - 0.305) * 0.72 + (-y - 0.245) * 0.69
head_mask = ss(0.01, 0.095, neck_plane) * (1.0 - tail_mask)
ear_R = ss(0.465, 0.515, z) * ss(-0.065, -0.095, x) * head_mask
ear_L = ss(0.465, 0.515, z) * ss( 0.065,  0.095, x) * head_mask
w["ear.R"] = ear_R
w["ear.L"] = ear_L
w["head"] = np.clip(head_mask - ear_R - ear_L, 0.0, 1.0)

# Neck transition band
neck_mask = ss(-0.045, 0.015, neck_plane) * (1.0 - head_mask) * (1.0 - tail_mask)
w["neck"] = neck_mask

# Four legs: strictly below z = 0.225 and outside the torso midline
leg_zone = ss(0.235, 0.165, z) * (1.0 - head_mask) * (1.0 - tail_mask)
front_mask = ss(-0.04, -0.14, y)
back_mask  = ss(-0.02,  0.07, y)
right_mask = ss( 0.010, -0.025, x)
left_mask  = ss(-0.010,  0.025, x)

lower_f = ss(0.145, 0.085, z)
upper_f = 1.0 - lower_f

w["leg_FR.upper"] = leg_zone * front_mask * right_mask * upper_f
w["leg_FR.lower"] = leg_zone * front_mask * right_mask * lower_f
w["leg_FL.upper"] = leg_zone * front_mask * left_mask  * upper_f
w["leg_FL.lower"] = leg_zone * front_mask * left_mask  * lower_f
w["leg_BR.upper"] = leg_zone * back_mask  * right_mask * upper_f
w["leg_BR.lower"] = leg_zone * back_mask  * right_mask * lower_f
w["leg_BL.upper"] = leg_zone * back_mask  * left_mask  * upper_f
w["leg_BL.lower"] = leg_zone * back_mask  * left_mask  * lower_f

# Torso split smoothly along Y into chest -> spine -> pelvis
used = sum(w.values())
rem = np.clip(1.0 - used, 0.0, 1.0)
w_chest  = ss( 0.02, -0.15, y)
w_pelvis = ss(-0.02,  0.14, y)
w_spine  = np.clip(1.0 - w_chest - w_pelvis, 0.0, 1.0)
torso_sum = np.maximum(w_chest + w_spine + w_pelvis, 1e-6)
w["chest"]  = rem * (w_chest  / torso_sum)
w["spine"]  = rem * (w_spine  / torso_sum)
w["pelvis"] = rem * (w_pelvis / torso_sum)

def bind_weights(obj, weight_dict):
    obj.vertex_groups.clear()
    total = np.maximum(sum(weight_dict.values()), 1e-6)
    for bname, arr in weight_dict.items():
        norm = arr / total
        idxs = np.nonzero(norm > 0.002)[0]
        if len(idxs) == 0:
            continue
        vg = obj.vertex_groups.new(name=bname)
        for vi in idxs:
            vg.add([int(vi)], float(norm[vi]), 'REPLACE')
    obj.parent = arm
    mod = obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm

bind_weights(body, w)

# Bind whiskers, forehead bow, and collar cleanly to skeleton
for rigid_obj, bname in [(whiskers_obj, "head"), (bow_obj, "head"), (collar_obj, "chest")]:
    vg = rigid_obj.vertex_groups.new(name=bname)
    vg.add(list(range(len(rigid_obj.data.vertices))), 1.0, 'REPLACE')
    rigid_obj.parent = arm
    mod = rigid_obj.modifiers.new("Armature", 'ARMATURE')
    mod.object = arm

# Bind sheer pink tulle tutu smoothly: root stays anchored on `chest`, outer billowing ruffle blends into tutu.L/R/B/F!
PT = np.array([v.co[:] for v in tutu_obj.data.vertices])
inv_collar = COLLAR_MAT.inverted()
LP = np.array([(inv_collar @ Vector(p))[:] for p in PT])
r_rad = np.hypot(LP[:, 0], LP[:, 2])
outer_fac = ss(0.125, 0.245, r_rad)
ang_t = np.arctan2(LP[:, 2], LP[:, 0])
tw = {
    "chest":  1.0 - outer_fac * 0.88,
    "tutu.L": outer_fac * 0.88 * np.clip( np.cos(ang_t), 0.0, 1.0) ** 1.4,
    "tutu.R": outer_fac * 0.88 * np.clip(-np.cos(ang_t), 0.0, 1.0) ** 1.4,
    "tutu.B": outer_fac * 0.88 * np.clip( np.sin(ang_t), 0.0, 1.0) ** 1.4,
    "tutu.F": outer_fac * 0.88 * np.clip(-np.sin(ang_t), 0.0, 1.0) ** 1.4,
}
bind_weights(tutu_obj, tw)

# 9. Bake Seamless Studio Animation Clips: `trot` (viral bouncy baby-kitten trot!) + `idle` (cute breathing/look/wag)
sc = bpy.context.scene
FPS = 30
sc.render.fps = FPS
arm.animation_data_create()
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
pb = arm.pose.bones
for b in pb:
    b.rotation_mode = 'QUATERNION'

TAU = 2.0 * math.pi

def reset_pose():
    for b in pb:
        b.location = (0.0, 0.0, 0.0)
        b.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        b.scale = (1.0, 1.0, 1.0)

def bake_trot():
    act = bpy.data.actions.new("trot")
    arm.animation_data.action = act
    N = 24  # 0.80s brisk adorable baby-kitten trot cycle!
    for f in range(0, N + 1):
        u = f / N
        reset_pose()
        # Diagonal gait: FL + BR step together (phase 0), FR + BL step together (phase 0.5)
        for side, upper_n, lower_n, ph, amp_u, amp_l in [
            ( 1, "leg_FL.upper", "leg_FL.lower", 0.00, 0.42, 0.48),
            (-1, "leg_FR.upper", "leg_FR.lower", 0.50, 0.42, 0.48),
            (-1, "leg_BR.upper", "leg_BR.lower", 0.04, 0.36, 0.40),
            ( 1, "leg_BL.upper", "leg_BL.lower", 0.54, 0.36, 0.40),
        ]:
            s = math.sin(TAU * (u + ph))
            lift = max(0.0, math.cos(TAU * (u + ph)))
            # Swing leg forward/back around X, tuck lower paw nicely during lift
            pb[upper_n].rotation_quaternion = Euler((-amp_u * s, 0.0, 0.0), 'XYZ').to_quaternion()
            pb[lower_n].rotation_quaternion = Euler((amp_l * (lift ** 1.2), 0.0, 0.0), 'XYZ').to_quaternion()

        # Joyful tiny double-step bounce + baby kitten side waddle
        bounce = abs(math.sin(TAU * u))
        pb["root"].location = (0.0, 0.0, 0.016 * bounce)
        waddle = math.sin(TAU * u)
        pb["pelvis"].rotation_quaternion = Euler((0.04 * (bounce - 0.5), 0.055 * waddle, 0.045 * waddle), 'XYZ').to_quaternion()
        pb["chest"].rotation_quaternion  = Euler((-0.03 * (bounce - 0.5), -0.045 * waddle, -0.03 * waddle), 'XYZ').to_quaternion()
        # Cute steady curious head tilted slightly up looking at the camera!
        pb["head"].rotation_quaternion   = Euler((0.06 + 0.035 * math.cos(TAU * 2.0 * u), 0.04 * waddle, -0.035 * waddle), 'XYZ').to_quaternion()
        # Happy upright cream tail wagging left-right
        for i in range(4):
            wag = math.sin(TAU * (u - 0.08 * i))
            pb[f"tail.{i+1}"].rotation_quaternion = Euler((0.04 * math.cos(TAU * 2.0 * u - 0.3 * i), 0.0, (0.09 + 0.05 * i) * wag), 'XYZ').to_quaternion()
        # Secondary-motion spring lag bounce on sheer pink tulle tutu ruff!
        tutu_lag = math.sin(TAU * (2.0 * u - 0.16))
        pb["tutu.L"].rotation_quaternion = Euler((0.0, 0.0,  0.14 * tutu_lag), 'XYZ').to_quaternion()
        pb["tutu.R"].rotation_quaternion = Euler((0.0, 0.0, -0.14 * tutu_lag), 'XYZ').to_quaternion()
        pb["tutu.B"].rotation_quaternion = Euler((0.12 * tutu_lag, 0.0, 0.05 * waddle), 'XYZ').to_quaternion()
        pb["tutu.F"].rotation_quaternion = Euler((-0.08 * tutu_lag, 0.0, 0.0), 'XYZ').to_quaternion()

        for b in pb:
            b.keyframe_insert("location", frame=f)
            b.keyframe_insert("rotation_quaternion", frame=f)
    return act, N

def bake_idle():
    act = bpy.data.actions.new("idle")
    arm.animation_data.action = act
    N = 96  # 3.2s gentle breathing, curious head tilt, ear twitch, upright tail sway
    for f in range(0, N + 1, 2):
        u = f / N
        reset_pose()
        br = math.sin(TAU * 2.0 * u)
        pb["chest"].scale = (1.0 + 0.018 * br, 1.0 + 0.012 * br, 1.0 + 0.018 * br)
        pb["head"].rotation_quaternion = Euler((
            0.05 + 0.05 * math.sin(TAU * u + 0.4),
            0.13 * math.sin(TAU * u),
            0.09 * math.sin(TAU * u + 1.2),
        ), 'XYZ').to_quaternion()
        for ear, at in [("ear.R", 0.32), ("ear.L", 0.74)]:
            d = (u - at) * 3.2
            flick = math.exp(-((d / 0.09) ** 2))
            pb[ear].rotation_quaternion = Euler((-0.28 * flick, 0.0, 0.18 * flick), 'XYZ').to_quaternion()
        for i in range(4):
            pb[f"tail.{i+1}"].rotation_quaternion = Euler((
                0.04 * math.sin(TAU * u - 0.12 * i), 0.0,
                (0.08 + 0.04 * i) * math.sin(TAU * u - 0.10 * i),
            ), 'XYZ').to_quaternion()
        pb["tutu.L"].rotation_quaternion = Euler((0.0, 0.0,  0.04 * br), 'XYZ').to_quaternion()
        pb["tutu.R"].rotation_quaternion = Euler((0.0, 0.0, -0.04 * br), 'XYZ').to_quaternion()
        for b in pb:
            b.keyframe_insert("rotation_quaternion", frame=f)
            b.keyframe_insert("scale", frame=f)
    return act, N

trot_act, trot_N = bake_trot()
idle_act, idle_N = bake_idle()

# Push both actions onto NLA tracks so glTF exports BOTH clips cleanly, with `trot` active for preview rendering!
for act_obj, name in [(trot_act, "trot"), (idle_act, "idle")]:
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, act_obj)

arm.animation_data.action = trot_act
sc.frame_start, sc.frame_end = 0, trot_N
bpy.ops.object.mode_set(mode='OBJECT')

# 10. Save .blend and export optimized web-ready .glb (WebP textures + skinning + animations)
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(
    filepath=OUT_GLB,
    export_format='GLB',
    export_image_format='WEBP',
    export_image_quality=88,
    export_animations=True,
    export_skins=True,
    export_apply=False,
    export_yup=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_force_sampling=True,
    export_optimize_animation_size=True,
)
print("EXPORTED RIGGED KIRANA GLB ->", OUT_GLB, os.path.getsize(OUT_GLB), "bytes")

# 11. Render High-End Studio Previews (4-Angle 360° Turntable + 4-Frame Trotting Gait Proof!)
sc.render.engine = 'BLENDER_EEVEE'
sc.render.resolution_x = 640
sc.render.resolution_y = 640
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Punchy'

world = bpy.data.worlds.new("StudioWorld")
sc.world = world
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.93, 0.87, 0.91, 1.0)
bg.inputs[1].default_value = 0.85

# Soft seamless studio floor plane to catch Kirana's contact shadow!
bpy.ops.mesh.primitive_plane_add(size=12.0, location=(0.0, 0.0, -0.002))
floor_obj = bpy.context.active_object
floor_mat = bpy.data.materials.new("StudioFloor")
floor_mat.use_nodes = True
f_bsdf = floor_mat.node_tree.nodes.get("Principled BSDF")
f_bsdf.inputs["Base Color"].default_value = (0.94, 0.88, 0.92, 1.0)
f_bsdf.inputs["Roughness"].default_value = 0.85
floor_obj.data.materials.append(floor_mat)

# Soft 3-point photography studio lighting
center = Vector((0.0, -0.04, 0.34))
for lname, loc, energy, sz, col in [
    ("Key",  ( 1.6, -2.2, 2.2), 140, 2.2, (1.0, 0.97, 0.95)),
    ("Fill", (-1.8, -1.6, 1.5),  75, 2.5, (0.96, 0.94, 1.0)),
    ("Rim",  ( 0.2,  2.4, 2.0), 120, 2.0, (1.0, 0.92, 0.96)),
]:
    ld = bpy.data.lights.new(lname, type='AREA')
    ld.energy = energy; ld.size = sz; ld.color = col
    lo = bpy.data.objects.new(lname, ld)
    lo.location = Vector(loc)
    lo.rotation_euler = (center - lo.location).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(lo)

cam_d = bpy.data.cameras.new("PreviewCam")
cam_d.lens = 58
cam = bpy.data.objects.new("PreviewCam", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam

# A) 4-Angle 360° Turntable at frame 0 (Hero Front 3/4, Front, Left Side, Back)
sc.frame_set(0)
r_dist = 1.65
turntable = [
    ("angle_front",  ( 0.00, -r_dist, 0.42)),
    ("angle_34",     ( 0.92, -1.36,   0.46)),
    ("angle_side",   ( r_dist, -0.05, 0.40)),
    ("angle_back",   ( 0.00,  r_dist, 0.46)),
]
for tag, loc in turntable:
    cam.location = Vector(loc)
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(PREVIEW_DIR, f"kirana_{tag}.png")
    bpy.ops.render.render(write_still=True)

# B) 4-Frame Trotting Gait Proof (Front 3/4 angle across frames 0, 6, 12, 18!)
cam.location = Vector((0.88, -1.38, 0.46))
cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
for idx, fr in enumerate([0, 6, 12, 18]):
    sc.frame_set(fr)
    sc.render.filepath = os.path.join(PREVIEW_DIR, f"kirana_trot_{idx}.png")
    bpy.ops.render.render(write_still=True)

print("ALL KIRANA 360 & TROT PREVIEWS RENDERED.")
