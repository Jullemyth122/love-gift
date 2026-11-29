# Coats for the chibi kitten (Cato Berg, CC BY 4.0): its painted fur re-dyed, keeping its shading and peach markings
# as darker shades; the eyes, collar, bell, nose and inner ears stay as painted.
import numpy as np, colorsys, sys
from PIL import Image
src = Image.open("chibi/textures/Material.001_baseColor.png").convert("RGB").resize((1024, 1024), Image.LANCZOS)
T = np.asarray(src).astype(np.float32) / 255
mx, mn = T.max(2), T.min(2); sat = (mx - mn) / np.maximum(mx, 1e-3); val = mx
hue = np.zeros_like(mx)
r, g, b = T[..., 0], T[..., 1], T[..., 2]; dlt = np.maximum(mx - mn, 1e-6)
hue = np.where(mx == r, ((g - b) / dlt) % 6, np.where(mx == g, (b - r) / dlt + 2, (r - g) / dlt + 4)) / 6
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
keep = np.clip(ss(0.1, 0.2, sat) * ((hue > 0.33) & (hue < 0.62)) + ss(0.3, 0.42, sat) * (hue < 0.12) + ss(0.33, 0.45, sat) * ((hue > 0.11) & (hue < 0.18))
              + ss(0.22, 0.35, sat) * ((hue < 0.035) | (hue > 0.93)), 0, 1)
# The inner ears: texels near the vertices of the ears' front faces (from the decimated mesh's UVs).
from PIL import ImageFilter
V = np.load("chibi_verts.npy"); UV = np.load("chibi_uv.npy")
near = (np.linalg.norm(V - [0.05, -0.12, 0.82], axis=1) < 0.1) | (np.linalg.norm(V - [-0.35, -0.17, 0.69], axis=1) < 0.1)
mask = np.zeros((1024, 1024), np.uint8)
mask[np.clip(((1 - UV[near, 1]) * 1024).astype(int), 0, 1023), np.clip((UV[near, 0] * 1024).astype(int), 0, 1023)] = 255
mask = np.asarray(Image.fromarray(mask).filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
keep = np.clip(keep - ss(0.3, 0.42, sat) * (hue < 0.12) * (1 - mask), 0, 1)
L = T @ np.array([0.2126, 0.7152, 0.0722], np.float32)
peach = ss(0.08, 0.22, sat) * ((hue > 0.02) & (hue < 0.12))
fur_light = np.percentile(L[(keep < 0.1) & (sat < 0.08)], 90)
shade = np.clip(L / fur_light, 0, 1.15)
COATS = {"ginger": ("#f0a65a", "#c4672a"), "gray": ("#a9b0ba", "#6d7480"), "black": ("#3a3539", "#211e21"), "cream": ("#f2dfbf", "#d9b98a"), "brown": ("#a07a56", "#6b4a30")}
def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
for name in sys.argv[1:]:
    if name == "white": out = T
    else:
        base, mark = COATS[name]
        c = hexc(base)[None, None] * (1 - peach[..., None]) + hexc(mark)[None, None] * peach[..., None]
        c = c * shade[..., None] ** 1.1
        out = c * (1 - keep[..., None]) + T * keep[..., None]
    Image.fromarray((np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f"coats/kitten-{name}.webp", quality=86, method=6)
    print(name)
