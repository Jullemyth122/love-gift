import bpy, sys, os, numpy as np
argv = sys.argv[sys.argv.index("--")+1:]
root = argv[0]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(root, "chibi", "scene.gltf"))
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
for o in bpy.context.scene.objects: o.select_set(False)
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
bpy.ops.object.join()
ob = bpy.context.view_layer.objects.active
# bake the import's parent transforms into the mesh
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
print("tris before", sum(len(p.vertices) - 2 for p in ob.data.polygons))
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=0.0005); bpy.ops.object.mode_set(mode='OBJECT')
# keep only the first UV map (all four are the same)
while len(ob.data.uv_layers) > 1: ob.data.uv_layers.remove(ob.data.uv_layers[-1])
m = ob.modifiers.new("dec", 'DECIMATE'); m.ratio = float(argv[1]); m.use_collapse_triangulate = True
bpy.ops.object.modifier_apply(modifier="dec")
print("tris after", sum(len(p.vertices) - 2 for p in ob.data.polygons))
for o in list(bpy.context.scene.objects):
    if o != ob: bpy.data.objects.remove(o)
ob.name = "Kitten"
co = np.zeros(len(ob.data.vertices) * 3); ob.data.vertices.foreach_get("co", co)
np.save(os.path.join(root, "chibi_verts.npy"), co.reshape(-1, 3))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root, "chibi_dec.blend"))
