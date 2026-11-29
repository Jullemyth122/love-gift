# blender --background --factory-startup --python blender/fish/inspect.py -- <file.fbx>...
# Prints what each model holds: meshes, materials, bones, actions, bounds.
import sys, bpy, mathutils
files = sys.argv[sys.argv.index("--") + 1:]
for path in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path)
    print("=====", path)
    for o in bpy.data.objects:
        print("object", o.name, o.type, "parent", o.parent.name if o.parent else None, "loc", tuple(round(v, 3) for v in o.location), "rot", tuple(round(v, 3) for v in o.rotation_euler), "scale", tuple(round(v, 3) for v in o.scale))
        if o.type == "MESH":
            ws = [o.matrix_world @ mathutils.Vector(c) for c in o.bound_box]
            print("  verts", len(o.data.vertices), "faces", len(o.data.polygons), "mats", [m.name for m in o.data.materials], "vgroups", [g.name for g in o.vertex_groups])
            print("  world bounds", tuple(round(min(v[i] for v in ws), 3) for i in range(3)), tuple(round(max(v[i] for v in ws), 3) for i in range(3)))
        if o.type == "ARMATURE":
            for b in o.data.bones:
                print("  bone", b.name, "parent", b.parent.name if b.parent else None, "head", tuple(round(v, 3) for v in (o.matrix_world @ b.head_local)), "tail", tuple(round(v, 3) for v in (o.matrix_world @ b.tail_local)))
    for a in bpy.data.actions:
        print("action", a.name, "frames", tuple(a.frame_range))
