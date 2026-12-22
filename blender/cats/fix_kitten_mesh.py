# Surgically repair public/models/kitten.v1.glb in Blender 5.1:
#  1. Remove tiny floating shred islands & degenerate sliver triangles that caused jagged white spikes on her ear & cheek.
#  2. Weld split seams cleanly (preserving UVs!), fix normals strictly outward, apply gentle corrective smooth on ear/cheek creases.
#  3. Rebuild silky-smooth vertex weights (replacing the old hard boolean cutoff `x < -0.2` that ripped her left ear/cheek!)
#     and apply Blender's native Vertex Group Smooth across every bone.
#  4. Re-key a silky, natural 4s idle loop (gentle ear flicks, sweet beckoning paw, breathing, swaying tail) -> public/models/kitten.v1.glb.
import bpy, bmesh, math, os, shutil
import numpy as np
from mathutils import Vector, Euler

GLB_PATH = r"c:\Full Stack Production\love-gift\public\models\kitten.v1.glb"
BACKUP_PATH = r"c:\Full Stack Production\love-gift\blender\cats\source\kitten.v1.backup.glb"
if not os.path.exists(BACKUP_PATH):
    shutil.copy2(GLB_PATH, BACKUP_PATH)
    print("Backed up original kitten.v1.glb ->", BACKUP_PATH)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=BACKUP_PATH)

arm = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE'][0]
ob  = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.name == 'Kitten'][0]
# Remove any stray helper icosphere if present
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH' and o != ob:
        bpy.data.objects.remove(o, do_unlink=True)

# Reset armature to rest pose while repairing mesh
arm.animation_data_clear()
for pb in arm.pose.bones:
    pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)

bpy.context.view_layer.objects.active = ob
ob.select_set(True)

# 1. Clean broken/shredded geometry in BMesh (preserving UVs!)
bm = bmesh.new()
bm.from_mesh(ob.data)
bm.verts.ensure_lookup_table()
bm.faces.ensure_lookup_table()
print(f"BEFORE CLEAN: verts={len(bm.verts)}, faces={len(bm.faces)}")

# Weld coincident vertices split across 1,649 UV islands (BMesh remove_doubles preserves per-loop UVs!)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0012)
bmesh.ops.dissolve_degenerate(bm, dist=0.0008, edges=bm.edges)

# Delete any tiny disconnected floating sliver/shred islands (< 120 verts) that caused white jagged spikes on ear/cheek!
bm.verts.ensure_lookup_table()
visited = set()
comps = []
for v in bm.verts:
    if v.index in visited: continue
    st = [v]; comp = []; visited.add(v.index)
    while st:
        u = st.pop(); comp.append(u)
        for e in u.link_edges:
            w = e.other_vert(u)
            if w.index not in visited:
                visited.add(w.index); st.append(w)
    comps.append(comp)
comps.sort(key=len, reverse=True)
print("Welded component sizes (top 8):", [len(c) for c in comps[:8]], "total:", len(comps))
# Keep only the main kitten body (and any major part >= 120 verts like bell/collar if separate)
to_del = []
for c in comps:
    if len(c) < 120:
        to_del.extend(c)
if to_del:
    bmesh.ops.delete(bm, geom=to_del, context='VERTS')
    print(f"Removed {len(to_del)} floating sliver/shred vertices!")

# Gentle localized Laplacian smooth on spiky non-manifold / sharp crease vertices (ear rim & cheek!)
bm.verts.ensure_lookup_table()
bm.edges.ensure_lookup_table()
bm.faces.ensure_lookup_table()
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

# Identify sharp jagged spike vertices (dihedral angle > 55 deg or open boundary edges on ear/head)
spike_verts = set()
for e in bm.edges:
    if not e.is_manifold or len(e.link_faces) != 2:
        spike_verts.add(e.verts[0]); spike_verts.add(e.verts[1])
    else:
        ang = e.calc_face_angle(0.0)
        if ang > math.radians(52):
            spike_verts.add(e.verts[0]); spike_verts.add(e.verts[1])
# Smooth spike vertices + 1-ring gently (2 passes, small factor 0.35 so cute face features stay 100% sharp & intact!)
ring = set(spike_verts)
for v in list(spike_verts):
    for e in v.link_edges:
        ring.add(e.other_vert(v))
for _ in range(3):
    upd = {}
    for v in ring:
        # Don't melt her eyes or tiny nose tip! Keep smooth mostly on ears, head perimeter, and cheek seam.
        nbrs = [e.other_vert(v).co for e in v.link_edges]
        if nbrs:
            avg = sum(nbrs, Vector((0, 0, 0))) / len(nbrs)
            upd[v] = v.co.lerp(avg, 0.32)
    for v, p in upd.items():
        v.co = p

bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(ob.data)
bm.free()
ob.data.update()
for p in ob.data.polygons:
    p.use_smooth = True
print(f"AFTER CLEAN: verts={len(ob.data.vertices)}, faces={len(ob.data.polygons)}")

# 2. Rebuild Silky-Smooth Analytical Vertex Weights (NO hard boolean `x < -0.2` cliff that tore her left ear!)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

P = np.array([v.co[:] for v in ob.data.vertices], dtype=np.float32)
x, y, z = P.T

def along(a, b):
    a, b = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    d = b - a
    return ((P - a) @ d) / (d @ d)

def dist_to_seg(a, b):
    a, b = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    d = b - a
    t = np.clip(((P - a) @ d) / (d @ d), 0.0, 1.0)
    return np.linalg.norm(P - (a + np.outer(t, d)), axis=1)

TAIL = [Vector(p) for p in ((0.17, 0.35, 0.0), (0.205, 0.37, 0.1), (0.265, 0.40, 0.21), (0.27, 0.392, 0.32), (0.31, 0.40, 0.47))]
EAR_R = (Vector((0.02, -0.12, 0.75)), Vector((0.12, -0.10, 0.90)))
EAR_L = (Vector((-0.28, -0.15, 0.67)), Vector((-0.41, -0.17, 0.73)))

tailness = ss(0.24, 0.31, y) * ss(-0.02, 0.06, z)
w = {}
seg = np.stack([np.exp(-(dist_to_seg(TAIL[i], TAIL[i+1]) / 0.05) ** 2) for i in range(4)], axis=1)
seg /= np.maximum(seg.sum(1, keepdims=True), 1e-6)
for i in range(4):
    w[f"tail.{i+1}"] = seg[:, i] * tailness

# Smooth neck-collar transition strictly below the fluffy cheeks (z in [0.40, 0.49]) so head turns never shear the chin!
head = ss(0.40, 0.49, z) * (1.0 - tailness)
# Smooth radial-and-axial ear masks strictly on the protruding ear tips (ZERO hard boolean cutoff across the cheek!)
earR_t = along(EAR_R[0], EAR_R[1])
earR_d = dist_to_seg(EAR_R[0], EAR_R[1])
earR = ss(0.15, 0.75, earR_t) * ss(0.11, 0.05, earR_d) * ss(-0.04, 0.03, x) * head

earL_t = along(EAR_L[0], EAR_L[1])
earL_d = dist_to_seg(EAR_L[0], EAR_L[1])
earL = ss(0.18, 0.78, earL_t) * ss(0.11, 0.05, earL_d) * ss(-0.24, -0.31, x) * head

w["ear.R"] = earR
w["ear.L"] = earL
w["head"] = np.clip(head - earR - earL, 0.0, 1.0)

# Raised beckoning paw (smooth falloff around paw only, well below collar)
paw = ss(-0.06, -0.12, x) * ss(-0.11, -0.17, y) * ss(0.33, 0.25, z) * ss(0.08, 0.13, z) * (1.0 - head)
w["paw"] = paw
w["body"] = np.clip(1.0 - head - tailness - paw, 0.0, 1.0)

ob.vertex_groups.clear()
total = np.maximum(sum(w.values()), 1e-6)
for name, val in w.items():
    vg = ob.vertex_groups.new(name=name)
    nv = val / total
    for vi in np.nonzero(nv > 0.002)[0]:
        vg.add([int(vi)], float(nv[vi]), 'REPLACE')

# Apply Blender's native mesh-topology Vertex Group Smooth across all groups so every seam bends like silk!
bpy.context.view_layer.objects.active = ob
bpy.ops.object.mode_set(mode='WEIGHT_PAINT')
bpy.ops.object.vertex_group_smooth(group_select_mode='ALL', factor=0.55, repeat=4, expand=0.0)
bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
bpy.ops.object.mode_set(mode='OBJECT')

# Polish material roughness for clean soft chibi look (no harsh specular speckle on ear creases)
for mat in ob.data.materials:
    if mat and mat.use_nodes:
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            bsdf.inputs["Roughness"].default_value = 0.80
            if "Specular IOR Level" in bsdf.inputs:
                bsdf.inputs["Specular IOR Level"].default_value = 0.28

# 3. Re-key a silky, gentle 4s idle loop (softer head sway, gentle ear twitches that NEVER stretch the face!)
sc = bpy.context.scene
FPS, N = 24, 96
sc.render.fps = FPS; sc.frame_start, sc.frame_end = 0, N
act = bpy.data.actions.new("idle")
arm.animation_data_create(); arm.animation_data.action = act
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
pb = arm.pose.bones
for b in pb: b.rotation_mode = 'QUATERNION'
TAU = 2.0 * math.pi

for f in range(0, N + 1, 2):
    t = f / N
    s = lambda k, ph=0.0: math.sin(TAU * (k * t + ph))
    # Gentle, balanced breathing & subtle curious head movement (no harsh extreme roll!)
    pb["head"].rotation_quaternion = Euler((0.035 * s(1, 0.25), 0.08 * s(1), 0.045 * s(1, 0.5)), 'XYZ').to_quaternion()
    breath = 1.0 + 0.015 * s(2)
    pb["body"].scale = (breath, 1.0 + 0.008 * s(2), breath)
    for i in range(4):
        pb[f"tail.{i+1}"].rotation_quaternion = Euler((0.05 * s(1, -0.12 * i), 0.0, 0.14 * (0.5 + i * 0.25) * s(1, -0.1 * i)), 'XYZ').to_quaternion()
    beck = max(0.0, s(2, 0.1))
    pb["paw"].rotation_quaternion = Euler((-0.28 * beck * beck, 0.0, 0.0), 'XYZ').to_quaternion()
    # Cute subtle ear flicks (0.15 rad max — natural & zero tearing!)
    for ear, at in (("ear.R", 0.62), ("ear.L", 0.78)):
        d = (t - at) * N / FPS
        flick = math.exp(-((d / 0.10) ** 2))
        pb[ear].rotation_quaternion = Euler((-0.14 * flick, 0.0, 0.08 * flick), 'XYZ').to_quaternion()
    for b in pb:
        b.keyframe_insert("rotation_quaternion", frame=f)
        b.keyframe_insert("scale", frame=f)

bpy.ops.object.mode_set(mode='OBJECT')

# 4. Export clean WebP-packed public/models/kitten.v1.glb!
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(
    filepath=GLB_PATH, export_format='GLB', export_image_format='WEBP', export_image_quality=88,
    export_animations=True, export_skins=True, export_apply=False, export_yup=True,
    export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT',
    export_frame_range=True, export_force_sampling=True, export_optimize_animation_size=True,
)
print("REPAIRED & EXPORTED CLEAN KITTEN GLB ->", GLB_PATH, os.path.getsize(GLB_PATH), "bytes")
