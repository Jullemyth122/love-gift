# Fripouille's download has a body mesh whose skin no longer matches its skeleton. The mesh itself is a fine standing
# cat, and its vertex weights still say which bone moves which part: so the skeleton is rebuilt from the mesh (each
# joint where its bone's weights meet its parent's), with the same bone names and hierarchy, and the mesh re-skinned to
# it with its own weights. The eyes are carried over by the same change of place. Exported as a GLB with WebP textures.
import bpy, sys, numpy as np
from mathutils import Matrix, Vector
argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
S = bpy.context.scene.objects
old = next(o for o in S if o.type == "ARMATURE")
body, eye = S["Object_9"], S["Object_7"]
dg = bpy.context.evaluated_depsgraph_get()
eye_world = [eye.evaluated_get(dg).matrix_world @ v.co for v in eye.evaluated_get(dg).data.vertices]
old_heads = {b.name: old.matrix_world @ b.head_local for b in old.data.bones}

# (The body was modelled upside down: turn it over, about its length.)
for v in body.data.vertices: v.co = Vector((v.co.x, -v.co.y, -v.co.z))
body.data.update()
V = np.array([tuple(v.co) for v in body.data.vertices])
gname = {g.index: g.name for g in body.vertex_groups}
W = {}
for i, v in enumerate(body.data.vertices):
    for g in v.groups:
        if g.weight > 0: W.setdefault(gname[g.group], {})[i] = g.weight
bones = list(old.data.bones)
parent = {b.name: (b.parent.name if b.parent else None) for b in bones}
children = {b.name: [c.name for c in b.children] for b in bones}
head = {}
def centroid(ws):
    idx = np.array(list(ws.keys())); w = np.array(list(ws.values()))
    return Vector((V[idx] * w[:, None]).sum(0) / w.sum())
for b in bones:
    n, p = b.name, parent[b.name]
    mine = W.get(n, {})
    if p and mine and W.get(p):
        both = {i: min(w, W[p][i]) for i, w in mine.items() if i in W[p] and min(w, W[p][i]) > 0.05}
        if len(both) >= 6: head[n] = centroid(both); continue
    if mine: head[n] = centroid(mine)
# Bones with no weights of their own: the root under the pelvis, the ends past their parents.
order = [b.name for b in bones]
for n in order:
    if n in head: continue
    p = parent[n]
    if p is None:
        mn = V.min(0); mx = V.max(0); head[n] = Vector(((mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, mn[2]))
for _ in range(3):
    for n in order:
        if n in head: continue
        p = parent[n]
        if p in head and parent[p] in head:
            d = head[p] - head[parent[p]]
            head[n] = head[p] + d * 0.6
        elif p in head: head[n] = head[p] + Vector((0, 0, 1))
print("HEADS", {n: tuple(round(x) for x in head[n]) for n in ("Bone_01", "Bone.004_05", "Bone.018_09", "Bone.010_19" if "Bone.010_19" in head else "Bone.010_019")})

# The new armature.
arm_data = bpy.data.armatures.new("Rig"); arm = bpy.data.objects.new("Rig", arm_data)
bpy.context.scene.collection.objects.link(arm)
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode="EDIT")
eb = {}
for n in order:
    e = arm_data.edit_bones.new(n); e.head = head[n]; eb[n] = e
for n in order:
    e = eb[n]
    kids = [c for c in children[n] if c in head]
    if kids: tail = sum((head[c] for c in kids), Vector()) / len(kids)
    else:
        p = parent[n]; d = (head[n] - head[p]) if p else Vector((0, 0, 1))
        tail = head[n] + d.normalized() * max(d.length * 0.5, 5)
    if (tail - e.head).length < 1e-3: tail = e.head + Vector((0, 0, 5))
    e.tail = tail
    if parent[n]: e.parent = eb[parent[n]]
bpy.ops.object.mode_set(mode="OBJECT")

# The body, skinned to it with its own weights.
def reskin(o):
    o.parent = None; o.matrix_world = Matrix.Identity(4); o.modifiers.clear()
    o.parent = arm
    m = o.modifiers.new("Armature", "ARMATURE"); m.object = arm
reskin(body)
# The eyes: the original eye mesh can't be placed again, so new glossy eyeballs go into the two eye sockets (the holes
# in the head), each as big as its socket, moving with the head.
import bmesh
bm = bmesh.new(); bm.from_mesh(body.data); bm.edges.ensure_lookup_table()
edges = [e for e in bm.edges if e.is_boundary]
seen, loops = set(), []
for e in edges:
    if e.index in seen: continue
    stack, verts = [e], set()
    while stack:
        x = stack.pop()
        if x.index in seen: continue
        seen.add(x.index)
        for v in x.verts:
            verts.add(v.index)
            for y in v.link_edges:
                if y.is_boundary and y.index not in seen: stack.append(y)
    loops.append(verts)
H = head["Bone.004_05"]
cands = []
for vs in loops:
    pts = [Vector(V[i]) for i in vs]; c = sum(pts, Vector()) / len(pts); r = sum((p - c).length for p in pts) / len(pts)
    cands.append(((c - H).length, c, r, len(pts)))
cands.sort(key=lambda x: x[0])
print("LOOPS", [(round(d), [round(x) for x in c], round(r), n) for d, c, r, n in cands[:6]])
near = [x for x in cands if x[0] < 250 and 8 < x[2] < 120]
best = None
for i in range(len(near)):
    for j in range(i + 1, len(near)):
        a, b = near[i], near[j]
        gap = (a[1] - b[1]).length
        if gap < 60: continue
        score = abs(a[2] - b[2]) + abs(a[1].z - b[1].z) + abs(a[1].x - b[1].x)
        if best is None or score < best[0]: best = (score, a, b)
sockets = [best[1], best[2]] if best else []
print("SOCKETS", [([round(x) for x in c], round(r)) for _, c, r, _ in sockets])
bpy.data.objects.remove(eye, do_unlink=True)
mat = bpy.data.materials.new("Eye"); mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.03, 0.022, 0.01, 1); bsdf.inputs["Roughness"].default_value = 0.08
eyes = []
for _, c, r, _ in sockets:
    me = bpy.data.meshes.new("eye"); bmx = bmesh.new()
    # Sunk into the socket, toward the middle of the head, so only its front shows.
    inward = (H - c).normalized()
    bmesh.ops.create_uvsphere(bmx, u_segments=16, v_segments=12, radius=r * 1.05)
    bmesh.ops.translate(bmx, verts=bmx.verts, vec=c + inward * r * 0.62); bmx.to_mesh(me); bmx.free()
    o = bpy.data.objects.new("Eye", me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(mat)
    g = o.vertex_groups.new(name="Bone.004_05"); g.add(list(range(len(me.vertices))), 1.0, "REPLACE")
    eyes.append(o)
if len(eyes) == 2:
    bpy.context.view_layer.objects.active = eyes[0]
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in eyes: o.select_set(True)
    bpy.ops.object.join()
eye = bpy.context.view_layer.objects.active if eyes else None
if eye: reskin(eye)
for o in list(bpy.context.scene.objects):
    if o not in (arm, body, eye): bpy.data.objects.remove(o, do_unlink=True)
for img in bpy.data.images:
    if img.size[0] > 1024: img.scale(1024, 1024)
mn, mx = V.min(0), V.max(0)
print("BODY", [round(x) for x in mn], [round(x) for x in mx])
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animations=False, export_yup=True, export_image_format="WEBP", export_skins=True)
print("EXPORTED")
