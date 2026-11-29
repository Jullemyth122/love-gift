# Rig and animate the decimated chibi kitten ("Chibi Kitten With Bell" by Cato Berg, CC BY 4.0).
# Blender axes: up +Z, the kitten faces -Y, its tail stands up at +X/+Y, its raised paw is at -X.
import bpy, sys, os, math, numpy as np
from mathutils import Vector, Quaternion, Euler
root = sys.argv[sys.argv.index("--")+1]
out = sys.argv[sys.argv.index("--")+2]
bpy.ops.wm.open_mainfile(filepath=os.path.join(root, "chibi_dec.blend"))
ob = bpy.data.objects["Kitten"]
sc = bpy.context.scene

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ---- bones (head, tail) ----
NECK = Vector((-0.05, -0.06, 0.44)); HEAD_TOP = Vector((-0.08, -0.12, 0.80))
TAIL = [Vector(p) for p in ((0.17, 0.35, 0.0), (0.205, 0.37, 0.1), (0.265, 0.40, 0.21), (0.27, 0.392, 0.32), (0.31, 0.40, 0.47))]
EAR_R = (Vector((0.0, -0.12, 0.74)), Vector((0.1, -0.1, 0.9)))
EAR_L = (Vector((-0.26, -0.15, 0.66)), Vector((-0.41, -0.17, 0.72)))
SHOULDER = Vector((-0.11, -0.14, 0.31)); PAW = Vector((-0.17, -0.23, 0.17))
BODY = (Vector((0.0, 0.12, 0.04)), Vector((-0.04, -0.04, 0.42)))

arm_data = bpy.data.armatures.new("KittenRig"); arm = bpy.data.objects.new("KittenRig", arm_data)
sc.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm; arm.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
def bone(name, h, t, parent=None, roll=0):
    b = eb.new(name); b.head, b.tail = h, t; b.roll = roll
    if parent: b.parent = eb[parent]; b.use_connect = False
    return b
bone("root", Vector((0, 0.05, 0)), Vector((0, 0.05, 0.1)))
bone("body", *BODY, parent="root")
bone("head", NECK, HEAD_TOP, parent="body")
bone("ear.R", *EAR_R, parent="head"); bone("ear.L", *EAR_L, parent="head")
for i in range(4): bone(f"tail.{i+1}", TAIL[i], TAIL[i+1], parent="root" if i == 0 else f"tail.{i}")
bone("paw", SHOULDER, PAW, parent="body")
bpy.ops.object.mode_set(mode='OBJECT')

# ---- weights, by place ----
co = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get("co", co); P = co.reshape(-1, 3)
x, y, z = P.T
def along(a, b):
    a, b = np.array(a), np.array(b); d = b - a
    t = ((P - a) @ d) / (d @ d); return t
tailness = ss(0.24, 0.30, y) * ss(-0.02, 0.06, z)
w = {}
# The tail: each vertex to the segment nearest it along the tail's line, blended across joints.
seg = np.zeros((len(P), 4))
for i in range(4):
    a, b = np.array(TAIL[i]), np.array(TAIL[i+1]); t = np.clip(along(a, b), 0, 1)
    dist = np.linalg.norm(P - (a + np.outer(t, b - a)), axis=1)
    seg[:, i] = np.exp(-(dist / 0.045) ** 2)
seg /= np.maximum(seg.sum(1, keepdims=True), 1e-6)
for i in range(4): w[f"tail.{i+1}"] = seg[:, i] * tailness
# The head above the collar; the ears inside it.
head = ss(0.43, 0.50, z) * (1 - tailness)
earR = ss(0.55, 0.85, along(EAR_R[0] - (EAR_R[1] - EAR_R[0]) * 0.6, EAR_R[1]) ) * head
earL = ss(0.55, 0.85, along(EAR_L[0] - (EAR_L[1] - EAR_L[0]) * 0.6, EAR_L[1]) ) * head
earR *= (x > -0.12); earL *= (x < -0.2)
w["ear.R"] = earR; w["ear.L"] = earL; w["head"] = head - earR - earL
# The raised paw, from the elbow down.
paw = ss(-0.07, -0.12, x) * ss(-0.12, -0.17, y) * ss(0.33, 0.27, z) * ss(0.08, 0.12, z) * (1 - head)
w["paw"] = paw
w["body"] = np.clip(1 - head - tailness - paw, 0, 1)
total = sum(w.values()); total = np.maximum(total, 1e-6)
for name, val in w.items():
    g = ob.vertex_groups.new(name=name); val = val / total
    for i in np.nonzero(val > 0.002)[0]: g.add([int(i)], float(val[i]), 'REPLACE')
ob.parent = arm
mod = ob.modifiers.new("rig", 'ARMATURE'); mod.object = arm

# ---- the loop: 4 s at 24 fps ----
FPS, N = 24, 96
sc.render.fps = FPS; sc.frame_start, sc.frame_end = 0, N
act = bpy.data.actions.new("idle"); arm.animation_data_create(); arm.animation_data.action = act
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='POSE')
pb = arm.pose.bones
for b in pb: b.rotation_mode = 'QUATERNION'
TAU = 2 * math.pi
def key(f):
    t = f / N
    s = lambda k, ph=0: math.sin(TAU * (k * t + ph))
    # bone axes: Y along the bone, X across it, Z the other way
    pb["head"].rotation_quaternion = Euler((0.06 * s(1, 0.25), 0.16 * s(1), 0.11 * s(1, 0.5)), 'XYZ').to_quaternion()
    breath = 1 + 0.018 * s(2)
    pb["body"].scale = (breath, 1 + 0.01 * s(2), breath)
    for i in range(4):
        pb[f"tail.{i+1}"].rotation_quaternion = Euler((0.06 * s(1, -0.12 * i), 0, 0.16 * (0.5 + i * 0.25) * s(1, -0.1 * i)), 'XYZ').to_quaternion()
    # The raised paw beckons twice a loop.
    beck = max(0.0, s(2, 0.1)); pb["paw"].rotation_quaternion = Euler((-0.35 * beck * beck, 0, 0), 'XYZ').to_quaternion()
    # An ear flick at 2.6 s, the other at 3.1 s.
    for ear, at in (("ear.R", 0.65), ("ear.L", 0.78)):
        d = (t - at) * N / FPS; flick = math.exp(-(d / 0.09) ** 2)
        pb[ear].rotation_quaternion = Euler((-0.35 * flick, 0, 0.2 * flick), 'XYZ').to_quaternion()
    for b in pb:
        b.keyframe_insert("rotation_quaternion", frame=f)
        b.keyframe_insert("scale", frame=f)
for f in range(0, N + 1, 2): key(f)
bpy.ops.object.mode_set(mode='OBJECT')
# textures down to web size
for img in bpy.data.images:
    if img.size[0] > 1024: img.scale(1024, 1024)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root, "chibi_rig.blend"))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='WEBP', export_image_quality=85,
    export_animations=True, export_skins=True, export_apply=False, export_yup=True, export_texcoords=True, export_normals=True,
    export_tangents=False, export_materials='EXPORT', export_frame_range=True, export_force_sampling=True, export_optimize_animation_size=True)
print("EXPORTED", os.path.getsize(out))
