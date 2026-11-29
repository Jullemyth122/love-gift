# Packs "An Animated Cat" (Evil_Katz, CC BY 4.0) into one GLB for the web: geometry, rig and animation untouched;
# the body/eye atlas (shared by two materials) stored once as a 1024 WebP, the fur-tuft cards as a white WebP the
# page tints per coat.
import json, struct, io
from PIL import Image
g = json.load(open("animated/scene.gltf")); binary = bytearray(open("animated/scene.bin", "rb").read())
def webp(path, **kw):
    buf = io.BytesIO(); Image.open(path).save(buf, "WEBP", **kw); return buf.getvalue()
imgs = [webp("coats/black.webp", quality=88, method=6), webp("coats/tuft-white.png", quality=90, method=6)]
views = []
for data in imgs:
    while len(binary) % 4: binary.append(0)
    views.append(len(g["bufferViews"])); g["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(data)}); binary += data
g["images"] = [{"bufferView": views[0], "mimeType": "image/webp", "name": "coat"}, {"bufferView": views[1], "mimeType": "image/webp", "name": "tufts"}]
g["textures"] = [{"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 0}}}, {"sampler": 0, "extensions": {"EXT_texture_webp": {"source": 1}}}]
for m in g["materials"]:
    t = 1 if m["name"] == "Material_93" else 0
    m["pbrMetallicRoughness"]["baseColorTexture"]["index"] = t
    if t: m["pbrMetallicRoughness"]["baseColorFactor"] = [0.041, 0.037, 0.039, 1]   # the black coat's tufts (#3a3638, linear)
g["materials"][0]["name"] = "Coat"; g["materials"][1]["name"] = "Eyes"; g["materials"][2]["name"] = "Tufts"
g["extensionsUsed"] = ["EXT_texture_webp"]; g["extensionsRequired"] = ["EXT_texture_webp"]
for b in g["buffers"]: b.pop("uri", None)
while len(binary) % 4: binary.append(0)
g["buffers"][0]["byteLength"] = len(binary)
j = json.dumps(g, separators=(",", ":")).encode()
while len(j) % 4: j += b" "
out = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(binary)) + struct.pack("<II", len(j), 0x4E4F534A) + j + struct.pack("<II", len(binary), 0x004E4942) + binary
open("cat-realistic.glb", "wb").write(out); print("GLB", len(out))
