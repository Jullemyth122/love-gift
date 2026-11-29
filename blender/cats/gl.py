import json, numpy as np, struct, sys, os
def load(d):
    g = json.load(open(os.path.join(d, "scene.gltf")))
    b = open(os.path.join(d, g["buffers"][0]["uri"]), "rb").read()
    def acc(i):
        a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]
        n = {"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}[a["type"]]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a["componentType"]]
        off = v.get("byteOffset",0) + a.get("byteOffset",0)
        stride = v.get("byteStride", 0); item = np.dtype(dt).itemsize*n
        if stride and stride != item:
            raw = np.frombuffer(b, np.uint8, count=stride*(a["count"]-1)+item, offset=off)
            arr = np.lib.stride_tricks.as_strided(raw, (a["count"], item), (stride, 1)).copy().view(dt).reshape(a["count"], n)
        else:
            arr = np.frombuffer(b, dt, count=a["count"]*n, offset=off).reshape(a["count"], n)
        return arr
    return g, acc
