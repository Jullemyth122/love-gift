# Slims Fripouille's GLB for the scene (and turns its body's triangles the right way round, below): only the base color stays as a texture (Blender exports the roughness/metal
# texture as an occlusion map too, its red channel near black; the extra maps also push a skinned cat past the GPU's
# texture units in a busy scene, and its coat then drew black). The fur gets a plain roughness instead. Images and
# buffer views nothing uses any more are dropped and the binary packed again.
import json, struct, sys
src, out = sys.argv[1], sys.argv[2]
b = open(src, "rb").read()
jl = struct.unpack("<I", b[12:16])[0]; g = json.loads(b[20:20 + jl])
bl = struct.unpack("<I", b[20 + jl:24 + jl])[0]; binary = b[28 + jl:28 + jl + bl]
for m in g["materials"]:
    m.pop("occlusionTexture", None); m.pop("normalTexture", None)
    pbr = m.get("pbrMetallicRoughness", {})
    if pbr.pop("metallicRoughnessTexture", None) is not None: pbr["roughnessFactor"] = 0.78; pbr["metallicFactor"] = 0
used_tex = sorted({m["pbrMetallicRoughness"]["baseColorTexture"]["index"] for m in g["materials"] if "baseColorTexture" in m.get("pbrMetallicRoughness", {})})
tex_map = {old: new for new, old in enumerate(used_tex)}
g["textures"] = [g["textures"][i] for i in used_tex]
for m in g["materials"]:
    t = m.get("pbrMetallicRoughness", {}).get("baseColorTexture")
    if t: t["index"] = tex_map[t["index"]]
def src_of(t): return t.get("extensions", {}).get("EXT_texture_webp", {}).get("source", t.get("source"))
used_img = sorted({src_of(t) for t in g["textures"]})
img_map = {old: new for new, old in enumerate(used_img)}
g["images"] = [g["images"][i] for i in used_img]
for t in g["textures"]:
    if "extensions" in t: t["extensions"]["EXT_texture_webp"]["source"] = img_map[src_of(t)]
    else: t["source"] = img_map[t["source"]]
# The body's triangles come out of the rebuild wound inside out (their normals point the right way): a double-sided
# material then lights it from the wrong side, and the cat drew dark whenever the light was in front of it. Turned
# back the right way round, in place.
import array
binary = bytearray(binary)
fur = {i for i, m in enumerate(g["materials"]) if m.get("name") == "SHD_frip"}
for mesh in g["meshes"]:
    for prim in mesh["primitives"]:
        if prim.get("material") not in fur or "indices" not in prim: continue
        acc = g["accessors"][prim["indices"]]; bv = g["bufferViews"][acc["bufferView"]]
        code = {5121: "B", 5123: "H", 5125: "I"}[acc["componentType"]]
        start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0); size = array.array(code).itemsize
        ids = array.array(code, bytes(binary[start:start + acc["count"] * size]))
        for f in range(0, len(ids) - 2, 3): ids[f + 1], ids[f + 2] = ids[f + 2], ids[f + 1]
        binary[start:start + acc["count"] * size] = ids.tobytes()
        print("rewound", mesh.get("name"), acc["count"] // 3, "triangles")
binary = bytes(binary)
# Which buffer views are still used: accessors' and images'.
used_bv = sorted({a["bufferView"] for a in g["accessors"] if "bufferView" in a} | {i["bufferView"] for i in g["images"] if "bufferView" in i})
bv_map, new_bin, views = {}, bytearray(), []
for old in used_bv:
    v = dict(g["bufferViews"][old]); o = v.get("byteOffset", 0)
    while len(new_bin) % 4: new_bin.append(0)
    data = binary[o:o + v["byteLength"]]; v["byteOffset"] = len(new_bin); new_bin += data
    bv_map[old] = len(views); views.append(v)
g["bufferViews"] = views
for a in g["accessors"]:
    if "bufferView" in a: a["bufferView"] = bv_map[a["bufferView"]]
for i in g["images"]:
    if "bufferView" in i: i["bufferView"] = bv_map[i["bufferView"]]
while len(new_bin) % 4: new_bin.append(0)
g["buffers"][0]["byteLength"] = len(new_bin)
j = json.dumps(g, separators=(",", ":")).encode()
while len(j) % 4: j += b" "
out_b = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(new_bin)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(new_bin), 0x004E4942) + bytes(new_bin)
open(out, "wb").write(out_b); print("ok", len(out_b))
