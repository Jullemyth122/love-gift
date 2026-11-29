import bpy, sys, os, numpy as np
root = sys.argv[sys.argv.index("--")+1]
bpy.ops.wm.open_mainfile(filepath=os.path.join(root, "chibi_dec.blend"))
me = bpy.data.objects["Kitten"].data
uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get("uv", uv); uv = uv.reshape(-1, 2)
vi = np.zeros(len(me.loops), int); me.loops.foreach_get("vertex_index", vi)
out = np.zeros((len(me.vertices), 2)); out[vi] = uv
np.save(os.path.join(root, "chibi_uv.npy"), out)
