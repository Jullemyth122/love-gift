# Coat textures for the realistic cat ("An Animated Cat" by Evil_Katz, CC BY 4.0): the artist's black fur keeps its
# strands and shading, re-dyed by where each texel sits on the cat (posmap.npz), so stripes ring the legs and tail,
# the belly and bib are pale, and the eyes, mouth and paw pads stay as painted.
import numpy as np, sys
from PIL import Image, ImageFilter
R = 1024
d = np.load("posmap.npz"); pos, nor, hit, isl = d["pos"], d["nor"], d["hit"], d["island"]
X, Y, Z = pos[..., 0], pos[..., 1], pos[..., 2]
NX, NY, NZ = (nor / np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-6)).transpose(2, 0, 1)
src = Image.open("animated/textures/Material_81_baseColor.png").convert("RGB").resize((R, R), Image.LANCZOS)
T = np.asarray(src).astype(np.float32) / 255
L = T @ np.array([0.2126, 0.7152, 0.0722], np.float32)
Lb = np.asarray(Image.fromarray((L * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
mx, mn = T.max(2), T.min(2); sat = (mx - mn) / np.maximum(mx, 1e-3)

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
rng = np.random.default_rng(7)
def noise(f, seed, octaves=3):
    r = np.random.default_rng(seed); out = np.zeros_like(X)
    for o in range(octaves):
        for _ in range(3):
            k = r.normal(size=3); k /= np.linalg.norm(k); ph = r.uniform(0, 6.283)
            out += np.sin((X * k[0] + Y * k[1] + Z * k[2]) * f * 2 ** o + ph) / 2 ** o
    return out / 3

fur = hit & np.isin(isl, [41, 42, 44])
nose = isl == 46
# Painted bits inside the fur islands that keep their own color: the inner ears' skin, a few warm patches.
inner_ear = (isl == 42) & (Y > 17.6) & (sat > 0.22)
detail = np.clip(L / np.maximum(Lb, 0.02), 0.35, 2.2)      # the strands
form = np.clip(Lb / 0.14, 0.55, 1.7) ** 0.35                # the artist's soft shading

# Regions, soft-edged.
tail = ss(-12.5, -14.5, X)
paws = ss(3.0, 1.4, Y)
legs = ss(8.0, 6.0, Y)
head = ss(9.0, 10.5, X) * ss(12.5, 13.8, Y)
ears = ss(18.8, 19.8, Y) * head
belly = ss(-0.1, -0.55, NY) * ss(4, 6.5, Y) * (1 - head) * (1 - tail)
chest = ss(4.0, 7.5, X) * ss(0.1, 0.55, NX) * ss(15.0, 13.0, Y) * ss(4, 7, Y)
chin = ss(15.6, 14.6, Y) * ss(10.5, 12.5, X) * ss(0.2, -0.4, NY)
muzzle = ss(12.6, 13.4, X) * ss(16.6, 15.8, Y) * head
pale_under = np.clip(belly + chest + chin, 0, 1)
dorsal = ss(0.55, 0.85, NY) * ss(1.6, 0.6, np.abs(Z)) * (1 - head) * (1 - tail)

def stripes(wobble=1.6, width=0.62, seed=3):
    """Mackerel tabby: narrow, wavering, broken bands down the sides, rings round the legs and tail, lines on the brow."""
    n = noise(0.35, seed) * wobble
    torso = np.sin(X * 1.9 + n + 0.8 * np.sin(Y * 0.55 + n * 0.5))
    leg = np.sin(Y * 2.4 + n * 0.6)
    tl = np.sin(X * 1.9 + n * 0.4)
    forehead = np.sin(Z * 5.2 + n * 0.3) * ss(17.0, 18.5, Y) * ss(0.2, 0.6, NY) + np.sin(Y * 3.0 + n) * (1 - ss(0.3, 0.6, NY))
    s = np.where(tail > 0.5, tl, np.where(legs > 0.5, leg, np.where(head > 0.5, forehead, torso)))
    band = ss(width, width + 0.22, s)
    band *= ss(-0.35, 0.15, noise(0.55, seed + 1)) * 0.35 + 0.65 * ss(-0.6, -0.1, noise(0.9, seed + 2)) + 0.0
    band = np.clip(np.maximum(band, dorsal * 0.85), 0, 1)
    return band * (1 - 0.8 * pale_under) * (1 - paws * 0.7)

def hexc(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
def solid(c): return np.broadcast_to(hexc(c), X.shape + (3,)).copy()
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
original = T.copy()

def shade(col, strand=0.5):
    return col * (1 - strand + strand * detail[..., None]) * form[..., None]

def coat(name):
    if name == "black": return None
    if name == "gray":
        c = mix(solid("#6f7887"), solid("#9aa3b0"), noise(0.6, 9) * 0.25 + 0.25)
        return shade(c, 0.55), "green"
    if name == "white":
        return shade(mix(solid("#f3f0ea"), solid("#e6e0d6"), ss(0.5, 1, form)), 0.35), "blue"
    if name == "cream":
        s = stripes(width=0.75, seed=5) * 0.35
        c = mix(mix(solid("#ecd3a8"), solid("#d7b27e"), s), solid("#f6ead6"), pale_under)
        return shade(c, 0.4), "amber"
    if name == "ginger":
        s = stripes(seed=11)
        c = mix(mix(solid("#e39a4c"), solid("#b0602a"), s * 0.85), solid("#f3d6ab"), pale_under * 0.85)
        return shade(c, 0.45), "amber"
    if name == "brown-tabby":
        s = stripes(seed=13)
        c = mix(mix(solid("#8f7457"), solid("#2e241b"), s * 0.85), solid("#cdb391"), pale_under * 0.8)
        return shade(c, 0.5), "green"
    if name == "silver-tabby":
        s = stripes(seed=17)
        c = mix(mix(solid("#c3c6c9"), solid("#3a3a3f"), s * 0.85), solid("#ebe9e4"), pale_under * 0.85)
        return shade(c, 0.45), "green"
    if name == "tuxedo":
        white = np.clip(pale_under * 1.4 + paws + muzzle * ss(0.0, 0.4, -NZ * 0 + 1), 0, 1)
        white = ss(0.35, 0.6, white + noise(0.5, 21) * 0.15)
        return mix(original, shade(solid("#f2efe9"), 0.35), white), "green"
    if name == "calico":
        n1, n2 = noise(0.22, 31), noise(0.25, 37)
        orange = ss(0.12, 0.22, n1) * (1 - pale_under) * (1 - paws)
        black = ss(0.15, 0.25, n2) * (1 - orange) * (1 - pale_under) * (1 - paws)
        c = shade(solid("#f3efe8"), 0.35)
        c = mix(c, shade(solid("#d9822b"), 0.45), orange)
        c = mix(c, original * 1.1, black)
        return c, "amber"
    if name == "siamese":
        face = ss(3.2, 1.8, np.sqrt((X - 14.2) ** 2 + (Y - 15.6) ** 2 * 0.8 + Z ** 2 * 0.6)) * head
        point = np.clip(face * 1.2 + ears + ss(6.5, 2.5, Y) * 0.9 + ss(-12.0, -15.0, X), 0, 1)
        c = mix(solid("#efe4d0"), solid("#d9c6a6"), ss(0.3, 0.9, NY) * (1 - head))
        c = mix(c, solid("#3e2c22"), point)
        return shade(c, 0.4), "blue"
    raise SystemExit("unknown coat " + name)

EYE = (np.arange(R)[None, :] > 0.70 * R) & (np.arange(R)[:, None] > 0.73 * R)
def eyes(img, tone):
    if tone == "green": return img
    import colorsys
    e = img[EYE]
    hsv = np.array([colorsys.rgb_to_hsv(*p) for p in e])
    iris = (hsv[:, 1] > 0.25) & (hsv[:, 2] > 0.15)
    hsv[iris, 0] = {"blue": 0.57, "amber": 0.1}[tone]
    if tone == "blue": hsv[iris, 1] *= 0.85
    img[EYE] = np.array([colorsys.hsv_to_rgb(*p) for p in hsv]); return img

def build(name):
    r = coat(name)
    if r is None: return T.copy()
    c, eye = r
    out = T.copy()
    # Where the paint itself is colored (skin, gums, eyes), it stays; the fur takes the coat.
    keep = np.clip(ss(0.2, 0.4, sat) * (L > 0.06), 0, 1)
    k = fur & ~inner_ear
    out[k] = mix(c, T, keep)[k]
    if name not in ("black", "tuxedo", "gray", "brown-tabby"):
        pink = mix(T, hexc("#c98a86") * (0.6 + 0.4 * detail[..., None]), np.ones(X.shape) * 0.85)
        out[nose] = pink[nose]
        out[inner_ear] = mix(T, hexc("#d9a09a") * (0.55 + 0.45 * detail[..., None]), np.ones(X.shape) * 0.7)[inner_ear]
    return eyes(np.clip(out, 0, 1), eye)

TUFT = {"black": "#3a3638", "gray": "#a3abb7", "white": "#f4f1ec", "cream": "#f1dcb8", "ginger": "#f0b06a", "brown-tabby": "#a58b6d",
        "silver-tabby": "#d8dadc", "tuxedo": "#3a3638", "calico": "#f3efe8", "siamese": "#d9cdb9"}

if __name__ == "__main__":
    tuft = np.asarray(Image.open("animated/textures/Material_93_baseColor.png").convert("RGBA")).astype(np.float32) / 255
    lum = tuft[..., :3].mean(2, keepdims=True); top = np.percentile(lum[tuft[..., 3] > 0.5], 97)
    white = np.concatenate([np.clip(lum / top, 0, 1).repeat(3, 2), tuft[..., 3:]], 2)
    Image.fromarray((white * 255 + 0.5).astype(np.uint8), "RGBA").save("coats/tuft-white.png")
    for name in sys.argv[1:]:
        tone = hexc(TUFT[name]) if name != "black" else None
        t = white.copy(); t[..., :3] = t[..., :3] * (tone if tone is not None else hexc("#3a3638"))
        Image.fromarray((t * 255 + 0.5).astype(np.uint8), "RGBA").save(f"coats/tuft-{name}.png")
        img = Image.fromarray((build(name) * 255 + 0.5).astype(np.uint8))
        img.save(f"coats/{name}.webp", quality=88, method=6)
        img.resize((512, 512)).save(f"coats/{name}.png")
        print(name, "ok")
