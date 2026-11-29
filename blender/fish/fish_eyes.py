# Quaternius's CC0 animated fish, made ready for the sea scene:
#   blender --background --factory-startup --python blender/fish/fish_eyes.py -- <in.fbx> <out.glb> <eye_at> <eye_up> <eye_size>
# · eyes: the models have none. Each side gets a round cartoon eye (white eyeball, big dark pupil looking a little
#   forward, a white glint), set into the head where a ray from the side meets the skin, weighted to the Face bone so
#   it swims with the head;
# · one material: each face's original color baked into a color attribute (one draw per fish; the scene can recolor
#   a school by swapping those colors);
# · the artist's own Swim action kept, exported as a skinned GLB (nose toward +z in three.js).
# Made from source/Animated Fish Pack by Quaternius.zip (FBX folder) with:
#   Fish1.fbx -> public/models/fish/snapper.v1.glb    0.11 0.25 0.042
#   Fish2.fbx -> public/models/fish/tang.v1.glb       0.10 0.20 0.036
#   Fish3.fbx -> public/models/fish/clownfish.v1.glb  0.12 0.25 0.045
# eye_at: how far back from the nose (share of the length); eye_up: how far above the middle of the head (share of
# its height); eye_size: eyeball radius (share of the length).
import sys, bpy, bmesh
from mathutils import Vector

src, out, eye_at, eye_up, eye_size = sys.argv[sys.argv.index("--") + 1:]
eye_at, eye_up, eye_size = float(eye_at), float(eye_up), float(eye_size)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=src)
fish = next(o for o in bpy.data.objects if o.type == "MESH")
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
mesh = fish.data

def base_color(mat):
    if mat.use_nodes:
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                return tuple(n.inputs["Base Color"].default_value)
    return tuple(mat.diffuse_color)

# Bake each face's material color into a color attribute.
colors = mesh.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
for poly in mesh.polygons:
    c = base_color(mesh.materials[poly.material_index])
    for li in poly.loop_indices:
        colors.data[li].color = (c[0], c[1], c[2], 1.0)
print("colors", {m.name: tuple(round(v, 4) for v in base_color(m)[:3]) for m in mesh.materials})

# Where the eyes go: a ray from each side at the eye's place along the head.
ys = [v.co.y for v in mesh.vertices]
nose, tail = min(ys), max(ys)
length = tail - nose
y_eye = nose + eye_at * length
near = [v.co for v in mesh.vertices if abs(v.co.y - y_eye) < length * 0.06]
zlo, zhi = min(c.z for c in near), max(c.z for c in near)
z_eye = (zlo + zhi) / 2 + eye_up * (zhi - zlo) / 2
r = eye_size * length
print("length", round(length, 3), "eye y", round(y_eye, 3), "z", round(z_eye, 3), "r", round(r, 3))

bm = bmesh.new()
col_layer = bm.loops.layers.float_color.new("Col")
def sphere(center, radius, color, segs=16, rings=10):
    made = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=radius)
    for v in made["verts"]:
        v.co += center
    faces = {f for v in made["verts"] for f in v.link_faces}
    for f in faces:
        f.smooth = True
        for loop in f.loops:
            loop[col_layer] = color
for side in (1, -1):
    hit, point, normal, _ = fish.ray_cast(Vector((side * 50, y_eye, z_eye)), Vector((-side, 0, 0)))
    assert hit, "no head found for the eye"
    normal = normal.normalized()
    # Facing out of the head, turned a little forward (toward the nose, -y) so the fish looks where it swims.
    look = (normal + Vector((0, -0.35, 0.05))).normalized()
    centre = point - normal * r * 0.35
    sphere(centre, r, (0.97, 0.97, 0.95, 1.0))
    sphere(centre + look * r * 0.52, r * 0.62, (0.015, 0.018, 0.03, 1.0))
    sphere(centre + look * r * 0.98 + Vector((0, -0.12, 0.3)) * r, r * 0.2, (1.0, 1.0, 1.0, 1.0), 10, 6)
eyes_mesh = bpy.data.meshes.new("Eyes")
bm.to_mesh(eyes_mesh)
bm.free()
eyes = bpy.data.objects.new("Eyes", eyes_mesh)
bpy.context.collection.objects.link(eyes)
eyes.parent = fish.parent
eyes.matrix_world = fish.matrix_world.copy()
group = eyes.vertex_groups.new(name="Face")
group.add(list(range(len(eyes_mesh.vertices))), 1.0, "REPLACE")

# One material reading the baked colors.
mat = bpy.data.materials.new("Fish")
mat.use_nodes = True
bsdf = mat.node_tree.nodes["Principled BSDF"]
attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Col"
mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
bsdf.inputs["Roughness"].default_value = 0.45
mesh.materials.clear()
mesh.materials.append(mat)
eyes_mesh.materials.append(mat)

bpy.ops.object.select_all(action="DESELECT")
eyes.select_set(True)
fish.select_set(True)
bpy.context.view_layer.objects.active = fish
bpy.ops.object.join()
fish.data.color_attributes.active_color = fish.data.color_attributes["Col"]
for poly in fish.data.polygons:
    poly.material_index = 0
# (Exactly one modifier: the armature, so the eyes are skinned like the body.)
assert any(m.type == "ARMATURE" for m in fish.modifiers)

for a in bpy.data.actions:
    a.name = "Swim"
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animations=True, export_skins=True, export_yup=True,
                          export_vertex_color="ACTIVE", export_all_vertex_colors=False, export_materials="EXPORT",
                          export_texcoords=False, export_normals=True, export_morph=False)
print("wrote", out)
