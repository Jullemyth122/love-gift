"""
A low-poly cat for Aphrodite, built in Blender: sitting tall, faceted like cut paper, a tabby coat painted facet by
facet, rigged (spine, neck, head, ears, eyelids, tail, legs) with an idle loop and a tap reaction, exported as glTF.

  blender --background --factory-startup --python blender/lowpoly_cat.py -- <out-dir> [coat ...]
Coats: ginger, brown. Each gets a render and a .glb.

Shapes are written in the cat's own frame (x to its left, y up, z toward the viewer, as in three.js) and turned into
Blender's (z up, -y forward), so the glTF faces +z with y up.
"""
import math, os, sys, time
import bpy, bmesh
import numpy as np
from mathutils import Matrix, Vector, Quaternion

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = ARGS[0] if ARGS else os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
COATS = ARGS[1:] or ["ginger", "brown"]
os.makedirs(OUT, exist_ok=True)
T0 = time.time()


def log(*items):
    print(f"CAT {time.time() - T0:6.1f}s", *items, flush=True)


C3 = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # cat (x, y, z) -> Blender (x, -z, y)
C4 = C3.to_4x4()
CN = np.array(C3)


def V(x, y, z):
    return Vector((x, y, z))


def place(at=(0, 0, 0), pitch=0.0, yaw=0.0, roll=0.0, scale=1.0):
    r = Matrix.Rotation(yaw, 4, "Y") @ Matrix.Rotation(pitch, 4, "X") @ Matrix.Rotation(roll, 4, "Z")
    return Matrix.Translation(V(*at)) @ r @ Matrix.Scale(scale, 4)


def to_blender(m):
    return C4 @ m @ C4.inverted()


# ---------------------------------------------------------------- the sculpt: one smooth distance field

def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


class Part:
    """An ellipsoid or a tapered limb, how softly it melts into the rest, and what it is (for painting)."""

    def __init__(self, kind, tag, k=0.04, frame=None, c=(0, 0, 0), r=(1, 1, 1), angles=(0, 0, 0), a=(0, 0, 0), b=(0, 1, 0),
                 ra=0.0, rb=0.0, squash=1.0, cut=False):
        frame = frame or Matrix.Identity(4)
        local = frame @ place(c, *angles) if kind == "ellipsoid" else frame
        inv = local.inverted()
        self.kind, self.tag, self.k, self.cut, self.squash = kind, tag, k, cut, squash
        self.local = local
        self.R, self.t, self.s = np.array(inv.to_3x3()), np.array(inv.translation), local.to_scale()[0]
        self.r = np.array(r, float)
        self.a, self.b, self.ra, self.rb = np.array(a, float), np.array(b, float), ra, rb

    def extent(self):
        if self.kind == "ellipsoid":
            return np.array(self.local.translation), float(self.r.max() * self.s)
        mid = self.local @ V(*((self.a + self.b) / 2))
        return np.array(mid), float((np.linalg.norm(self.b - self.a) / 2 + max(self.ra, self.rb)) * self.s)

    def sdf(self, P):
        Q = P @ self.R.T + self.t
        if self.squash != 1.0:
            Q = Q * np.array((1.0, 1.0, self.squash))
        if self.kind == "ellipsoid":
            k0 = np.linalg.norm(Q / self.r, axis=1)
            k1 = np.linalg.norm(Q / (self.r * self.r), axis=1)
            d = k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)
        else:
            ba = self.b - self.a
            l2 = ba @ ba
            rr = self.ra - self.rb
            a2 = l2 - rr * rr
            il2 = 1.0 / l2
            pa = Q - self.a
            y = pa @ ba
            z = y - l2
            x2 = np.sum((pa * l2 - np.outer(y, ba)) ** 2, axis=1)
            y2, z2 = y * y * l2, z * z * l2
            kk = np.sign(rr) * rr * rr * x2
            d = np.where(np.sign(z) * a2 * z2 > kk, np.sqrt(x2 + z2) * il2 - self.rb,
                         np.where(np.sign(y) * a2 * y2 < kk, np.sqrt(x2 + y2) * il2 - self.ra,
                                  (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - self.ra))
        return d / self.squash * self.s


def E(tag, c, r, angles=(0, 0, 0), k=0.04, frame=None, cut=False):
    return Part("ellipsoid", tag, k, frame, c=c, r=r, angles=angles, cut=cut)


def L(tag, a, b, ra, rb, k=0.04, frame=None, squash=1.0, cut=False):
    return Part("limb", tag, k, frame, a=a, b=b, ra=ra, rb=rb, squash=squash, cut=cut)


def field(parts, P):
    d = None
    for p in parts:
        v = p.sdf(P)
        d = v if d is None else (smax(d, -v, p.k) if p.cut else smin(d, v, p.k))
    return smax(d, -P[:, 1], 0.006)  # flat where it sits on the ground


def surface(parts, step):
    """The field as a mesh (surface nets), measured exactly only near the skin."""
    lo, hi = np.full(3, np.inf), np.full(3, -np.inf)
    for p in parts:
        if not p.cut:
            c, r = p.extent()
            lo, hi = np.minimum(lo, c - r), np.maximum(hi, c + r)
    lo, hi = lo - step * 3, hi + step * 3
    lo[1] = -step * 3
    n = np.ceil((hi - lo) / step).astype(int) + 1
    xs, ys, zs = (lo[i] + np.arange(n[i]) * step for i in range(3))
    S = 4
    cn = (n - 1) // S + 2
    cx, cy, cz = (lo[i] + np.arange(cn[i]) * step * S for i in range(3))
    coarse = field(parts, np.stack(np.meshgrid(cx, cy, cz, indexing="ij"), -1).reshape(-1, 3)).reshape(cn)
    band = step * S * 1.8
    F = np.empty(n, dtype=np.float32)
    plane = np.stack(np.meshgrid(xs, ys, indexing="ij"), -1).reshape(-1, 2)
    ix, iy = np.meshgrid(np.rint(np.arange(n[0]) / S).astype(int), np.rint(np.arange(n[1]) / S).astype(int), indexing="ij")
    for k, z in enumerate(zs):
        near = coarse[ix, iy, min(cn[2] - 1, int(round(k / S)))].reshape(-1)
        out = near.astype(np.float32)
        m = np.abs(near) < band
        if m.any():
            out[m] = field(parts, np.column_stack((plane[m], np.full(int(m.sum()), z))))
        F[:, :, k] = out.reshape(n[0], n[1])
    inside = F < 0
    corners = [(0, 0, 0), (1, 0, 0), (0, 1, 0), (1, 1, 0), (0, 0, 1), (1, 0, 1), (0, 1, 1), (1, 1, 1)]
    cell = lambda o: inside[o[0]:n[0] - 1 + o[0], o[1]:n[1] - 1 + o[1], o[2]:n[2] - 1 + o[2]]
    any_in, all_in = np.zeros(n - 1, bool), np.ones(n - 1, bool)
    for o in corners:
        c = cell(o)
        any_in |= c
        all_in &= c
    ci = np.nonzero(any_in & ~all_in)
    vid = np.full(n - 1, -1, dtype=np.int64)
    vid[ci] = np.arange(len(ci[0]))
    acc, num = np.zeros((len(ci[0]), 3)), np.zeros(len(ci[0]))
    base = np.column_stack(ci).astype(float)
    for e0, e1 in [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]:
        o0, o1 = np.array(corners[e0]), np.array(corners[e1])
        f0 = F[ci[0] + o0[0], ci[1] + o0[1], ci[2] + o0[2]]
        f1 = F[ci[0] + o1[0], ci[1] + o1[1], ci[2] + o1[2]]
        m = (f0 < 0) != (f1 < 0)
        t = np.where(m, f0 / np.where(m, f0 - f1, 1.0), 0.0)
        acc += m[:, None] * (base + o0 + t[:, None] * (o1 - o0))
        num += m
    verts = lo + acc / np.maximum(num, 1)[:, None] * step
    quads = []
    for axis in range(3):
        a1, a2 = [x for x in range(3) if x != axis]
        sl0, sl1 = [slice(1, -1)] * 3, [slice(1, -1)] * 3
        sl0[axis], sl1[axis] = slice(0, -1), slice(1, None)
        change = inside[tuple(sl0)] != inside[tuple(sl1)]
        idx = np.nonzero(change)
        g = [idx[0].copy(), idx[1].copy(), idx[2].copy()]
        g[a1] += 1
        g[a2] += 1
        flip = inside[tuple(sl0)][idx]
        ring = []
        for da, db in ((-1, -1), (0, -1), (0, 0), (-1, 0)):
            q = [g[0].copy(), g[1].copy(), g[2].copy()]
            q[a1] += da
            q[a2] += db
            ring.append(vid[q[0], q[1], q[2]])
        ring = np.column_stack(ring)
        ring[flip] = ring[flip][:, ::-1]
        quads.append(ring[(ring >= 0).all(axis=1)])
    return verts, np.concatenate(quads)


# ---------------------------------------------------------------- the cat, sitting tall

# The eye: an almond a wide and b tall, sitting in a shallow socket, looking forward and a little out.
EYE = dict(x=0.031, y=0.013, z=0.0575, a=0.0215, b=0.0128, r=0.021, yaw=0.34, roll=0.22)


class Cat:
    def __init__(self):
        s = (-1, 1)
        self.body = [
            *[E("thigh", (k * 0.088, 0.125, -0.07), (0.09, 0.125, 0.14)) for k in s],
            E("torso", (0, 0.13, -0.085), (0.112, 0.124, 0.128), k=0.06),
            E("torso", (0, 0.29, -0.015), (0.1, 0.19, 0.105), (0.3, 0, 0), k=0.07),
            E("chest", (0, 0.335, 0.055), (0.094, 0.125, 0.082), k=0.05),
            L("neck", (0, 0.41, 0.05), (0, 0.5, 0.1), 0.074, 0.06, k=0.05),
        ]
        for k in s:
            self.body += [
                L("leg", (k * 0.048, 0.32, 0.085), (k * 0.046, 0.034, 0.118), 0.04, 0.027, k=0.025),  # sturdy front legs
                E("paw", (k * 0.103, 0.022, 0.0), (0.029, 0.02, 0.068), (0, k * -0.1, 0), k=0.03),
                E("paw", (k * 0.046, 0.022, 0.13), (0.031, 0.022, 0.035), k=0.015),
                E("paw", (k * 0.107, 0.018, 0.062), (0.025, 0.018, 0.03), k=0.015),
            ]
        # A big, broad head with wide cheeks, sitting low on a short neck.
        self.neck = V(0, 0.485, 0.1)
        self.head_center = self.neck + V(0, 0.036, 0.03)
        self.head_frame = place(tuple(self.head_center), 0.04, 0, 0, 1.16)
        hf = self.head_frame
        self.head = [
            E("cranium", (0, 0.022, -0.02), (0.074, 0.062, 0.072), k=0.04, frame=hf),
            E("cranium", (0, 0.014, 0.024), (0.056, 0.05, 0.048), k=0.03, frame=hf),
            *[E("cheek", (k * 0.042, -0.018, 0.006), (0.054, 0.044, 0.056), k=0.035, frame=hf) for k in s],
            L("bridge", (0, 0.026, 0.05), (0, -0.002, 0.088), 0.019, 0.012, k=0.02, frame=hf),
            E("muzzle", (0, -0.026, 0.06), (0.03, 0.022, 0.032), k=0.02, frame=hf),
            *[E("muzzle", (k * 0.0145, -0.03, 0.078), (0.0175, 0.0135, 0.015), k=0.01, frame=hf) for k in s],
            E("chin", (0, -0.047, 0.064), (0.014, 0.0095, 0.013), k=0.01, frame=hf),
            E("neck", (0, -0.05, -0.045), (0.062, 0.06, 0.058), k=0.03, frame=hf),
            *[E("cranium", (k * 0.045, 0.056, -0.03), (0.026, 0.012, 0.02), k=0.015, frame=hf) for k in s],  # where the ears grow
        ]
        self.ears = [hf @ place((k * 0.045, 0.058, -0.03), -0.12, k * 0.36, -k * 0.32) for k in s]
        # Shallow almond sockets for the eyes to sit in.
        self.cuts = [E("socket", (k * EYE["x"], EYE["y"], EYE["z"] - 0.002), (EYE["a"] * 1.08, EYE["b"] * 1.1, 0.013),
                       (0, k * EYE["yaw"], k * EYE["roll"]), k=0.004, frame=hf, cut=True) for k in s]
        # The tail: out of the back of the seat, down to the floor, round the right side to the front paws.
        self.tail = []
        for i in range(24):
            u = i / 23
            if u < 0.14:
                q = u / 0.14
                self.tail.append(V(0.02 * q, 0.1 + (0.026 - 0.1) * q * q * (3 - 2 * q), -0.16 + (-0.27 + 0.16) * q))
            else:
                q = (u - 0.14) / 0.86
                phi = q * 2.8
                up = max(0.0, (q - 0.7) / 0.3) ** 2 * 0.03
                self.tail.append(V(-0.25 * math.sin(phi), 0.026 + up, -(0.27 - q * 0.05) * math.cos(phi)))
        self.tail_parts = []
        for i in range(23):
            u0, u1 = i / 23, (i + 1) / 23
            taper = lambda u: 0.028 * (1 - 0.3 * u) * (math.sqrt(max(0.0, 1 - ((u - 0.9) / 0.1) ** 2)) if u > 0.9 else 1)
            self.tail_parts.append(L("tail", tuple(self.tail[i]), tuple(self.tail[i + 1]), max(0.004, taper(u0)), max(0.003, taper(u1)), k=0.0004 if i else 0.02))
        self.parts = self.body + self.head  # the tail is made on its own, as a clean faceted tube

    def eye_frame(self, side):
        return self.head_frame @ place((side * EYE["x"], EYE["y"], EYE["z"]), 0, side * EYE["yaw"], side * EYE["roll"])


# ---------------------------------------------------------------- the coat, facet by facet

PALETTES = {
    "ginger": dict(name="ginger", base="#e8822a", dark="#b8521a", light="#f4d9b4", white="#fbf4e9", ear="#f2a7a0", nose="#f08b9c", iris=("#8fae3c", "#c2b346"), bg="#7fc2c9"),
    "brown": dict(name="brown", bands=True, base="#8a5634", dark="#3a2216", light="#c4946b", white="#f2eadd", ear="#d99a8e", nose="#d98a90", iris=("#b18a2a", "#d8b346"), bg="#c9cfb4"),
}


def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def coat(cat, pal, P, N):
    """One flat color per facet: crisp stripes, a white bib, muzzle and paws, pink ears and nose."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    nx, ny, nz = N[:, 0], N[:, 1], N[:, 2]
    ax = np.abs(x)
    # Which part each facet is on.
    tags = {}
    for p in cat.parts:
        tags[p.tag] = np.minimum(tags.get(p.tag, np.inf), p.sdf(P))
    names = list(tags)
    which = np.array(names)[np.argmin(np.stack([tags[t] for t in names]), axis=0)]
    inv = np.array(cat.head_frame.inverted())
    H = P @ inv[:3, :3].T + inv[:3, 3]
    hn = N @ inv[:3, :3].T
    hx, hy, hz = H[:, 0], H[:, 1], H[:, 2]
    hax = np.abs(hx)
    tail_u = np.zeros(len(P))
    best = np.full(len(P), np.inf)
    for i, p in enumerate(cat.tail_parts):
        v = p.sdf(P)
        tail_u = np.where(v < best, i / 23, tail_u)
        best = np.minimum(best, v)
    wav = np.sin(x * 30 + z * 17) * 0.5
    stripe = np.zeros(len(P), bool)
    along = y * 0.87 + z * 0.49
    bands = pal.get("bands", False)
    if bands:
        stripe |= np.isin(which, ["torso", "chest"]) & (np.sin(y * 62 + ax * 4 + wav * 0.2) > 0.35) & (nz < 0.55)
    else:
        stripe |= np.isin(which, ["torso", "chest"]) & (np.sin(along * 44 + wav * 0.4 + ax * 5) > 0.42) & (nz < 0.55)
    stripe |= (which == "thigh") & (np.sin((y * 0.75 - z * 0.65) * 48 + wav * 0.6) > 0.35)
    stripe |= (which == "leg") & (np.sin(y * 52) > 0.55) & (y > 0.1) & (nz < 0.6)
    stripe |= (which == "neck") & (np.sin(y * 75 + z * 20) > 0.55) & (ny > -0.2) & (nz < 0.4)
    stripe |= (which == "tail") & ((np.sin(tail_u * 36) > 0.35) | (tail_u > 0.88))
    face = np.isin(which, ["cranium", "cheek", "bridge"])
    stripe |= face & (hn[:, 2] > 0.2) & (hy > 0.034) & (hax < 0.045) & (np.sin(hx * (150 - (hy - 0.03) * 900)) > 0.55)  # the "M"
    stripe |= face & (hn[:, 1] > 0.45) & (hz < -0.005) & (np.sin(hx * 95) > 0.5)                                       # crown
    stripe |= face & (hax > 0.058) & (hy > -0.022) & (hy < 0.002) & (np.sin((hy + hax * 0.4) * 115) > 0.6)            # cheek lines
    white = np.zeros(len(P), bool)
    white |= (which == "chest") & (nz > 0.15) & (ax < 0.075)
    white |= (which == "neck") & (nz > 0.05) & (ny < 0.6) & (ax < 0.065)
    white |= (which == "torso") & (nz > 0.45) & (ax < 0.05) & (y > 0.16) & (y < 0.4)
    white |= np.isin(which, ["muzzle", "chin"])
    white |= (which == "cheek") & (hy < -0.026)
    white |= (which == "paw") | ((which == "leg") & (y < 0.062))
    light = (ny < -0.4) | ((which == "cheek") & (hy < -0.012)) | ((which == "bridge") & (hax > 0.008))
    col = np.tile(lin(pal["base"]), (len(P), 1))
    col[light] = lin(pal["light"])
    col[stripe] = lin(pal["dark"])
    col[white & ~stripe] = lin(pal["white"])
    col[white & stripe & np.isin(which, ["leg"])] = lin(pal["white"])
    # Inside the ears: pink.
    for f in cat.ears:
        fi = np.array(f.inverted())
        q = P @ fi[:3, :3].T + fi[:3, 3]
        qn = N @ fi[:3, :3].T
        inner = (which == "ear") & (qn[:, 2] > 0.25) & (q[:, 2] > -0.004) & (q[:, 1] > 0.006) & (np.abs(q[:, 0]) < 0.034 * (1 - q[:, 1] / 0.095))
        col[inner] = lin(pal["ear"])
    # The nose: a pink triangle on the tip of the muzzle.
    tip = np.sqrt(hx ** 2 + ((hy + 0.006) * 1.3) ** 2 + ((hz - 0.095) * 0.5) ** 2)
    # Every facet a touch lighter or darker, as cut paper catches the light.
    rnd = np.random.default_rng(7).uniform(0.965, 1.03, len(P))
    return np.clip(col * rnd[:, None], 0, 1)


# ---------------------------------------------------------------- building

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def select_only(*objs, active=None):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def apply_modifiers(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def facet_colors(obj, colors):
    """Gives each face its own flat color (on its corners), and flat shading."""
    me = obj.data
    attr = me.color_attributes.new("Col", "FLOAT_COLOR", "CORNER")
    loops = np.empty(len(me.loops), dtype=np.int64)
    for poly in me.polygons:
        poly.use_smooth = False
        loops[poly.loop_start:poly.loop_start + poly.loop_total] = poly.index
    rgba = np.column_stack((colors[loops], np.ones(len(loops)))).astype(np.float32)
    attr.data.foreach_set("color", rgba.reshape(-1))
    me.color_attributes.active_color = attr


def vertex_color_material(name, roughness=0.75):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    return m


def faces_of(obj):
    me = obj.data
    P = np.array([p.center for p in me.polygons]) @ CN
    N = np.array([p.normal for p in me.polygons]) @ CN
    return P, N


def body_mesh(cat, quads=1300):
    verts, q = surface(cat.parts + cat.cuts, 0.003)
    me = bpy.data.meshes.new("Cat")
    me.from_pydata((verts @ CN.T).tolist(), [], q.tolist())
    me.validate()
    obj = link(bpy.data.objects.new("Cat", me))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for mod, settings in (("REMESH", dict(mode="VOXEL", voxel_size=0.004)), ("SMOOTH", dict(iterations=4, factor=0.5))):
        m = obj.modifiers.new(mod.lower(), mod)
        for k, v in settings.items():
            setattr(m, k, v)
    apply_modifiers(obj)
    m = obj.modifiers.new("lighter", "DECIMATE")  # the quad remesher only takes it once it's lighter
    m.ratio = 20000 / len(obj.data.polygons)
    apply_modifiers(obj)
    select_only(obj)
    result = bpy.ops.object.quadriflow_remesh(target_faces=quads, use_mesh_symmetry=True, use_preserve_sharp=False, seed=3)
    if result != {"FINISHED"}:
        m = obj.modifiers.new("fallback", "DECIMATE")
        m.ratio = quads * 2 / len(obj.data.polygons)
        apply_modifiers(obj)
    log("body", len(obj.data.polygons), "quads", "(quad remesh)" if result == {"FINISHED"} else "(decimated)")
    return obj


def triangulate(obj):
    """Splits each painted quad into two facets of the same color: clean bands, cut-paper facets."""
    m = obj.modifiers.new("facets", "TRIANGULATE")
    m.quad_method, m.ngon_method = "BEAUTY", "BEAUTY"
    apply_modifiers(obj)
    for p in obj.data.polygons:
        p.use_smooth = False
    log("body", len(obj.data.polygons), "facets")


def low_sphere(name, radius, rings=6, segments=10):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return link(bpy.data.objects.new(name, me))


def piece(name, verts, faces, colors, roughness=0.6, frame=None):
    """A small made mesh with one flat color per face, placed by a cat-frame transform."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    obj = link(bpy.data.objects.new(name, me))
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    facet_colors(obj, np.array([lin(c) for c in colors]))
    me.materials.append(vertex_color_material(name, roughness))
    if frame is not None:
        obj.matrix_world = to_blender(frame) @ C4  # verts are given in the cat's frame
    return obj


def eyes(cat, pal):
    """Almond eyes: a dark rim, a two-tone iris domed out of the socket, a black slit pupil, a bright glint."""
    a, b = EYE["a"], EYE["b"]
    n = 16
    out = []
    for side, tag in ((1, "L"), (-1, "R")):
        verts, faces, colors = [], [], []

        def ring(scale, z):
            start = len(verts)
            for i in range(n):
                t = 2 * math.pi * i / n
                verts.append((a * scale * math.cos(t), b * scale * math.sin(t) * (1 - 0.3 * math.cos(t) ** 2), z))
            return start

        rim, edge, inner = ring(1.16, -0.0012), ring(1.0, 0.0018), ring(0.56, 0.0056)
        centre = len(verts)
        verts.append((0, 0, 0.0068))
        for i in range(n):
            j = (i + 1) % n
            faces.append((rim + i, rim + j, edge + j, edge + i)); colors.append("#1b130e")
            faces.append((edge + i, edge + j, inner + j, inner + i)); colors.append(pal["iris"][0])
            faces.append((inner + i, inner + j, centre)); colors.append(pal["iris"][1])
        # The pupil: a slit standing just proud of the dome.
        p = len(verts)
        verts += [(0, 0.86 * b, 0.0042), (0.2 * a, 0, 0.0075), (0, -0.86 * b, 0.0042), (-0.2 * a, 0, 0.0075)]
        faces += [(p, p + 1, p + 3), (p + 1, p + 2, p + 3)]; colors += ["#0b0807", "#0b0807"]
        g = len(verts)  # the glint, up and to the left
        verts += [(-0.42 * a, 0.42 * b, 0.0056), (-0.24 * a, 0.5 * b, 0.0052), (-0.33 * a, 0.25 * b, 0.0064)]
        faces.append((g, g + 1, g + 2)); colors.append("#ffffff")
        out.append(piece(f"Cat_Eye_{tag}", verts, faces, colors, 0.18, cat.eye_frame(side)))
    return out


def ears(cat, pal):
    """Crisp triangular ears: a coat-colored rim and back, a pink cup inside with pale tufts at its base."""
    w, h = 0.041, 0.094
    out = []
    for k, tag, frame in ((-1, "R", cat.ears[0]), (1, "L", cat.ears[1])):
        X = lambda x: -k * x  # the inner edge is toward the middle of the head
        P = {
            "Bi": (X(-w), 0, 0.004), "Mi": (X(-w * 0.5), h * 0.52, 0.0), "T": (0, h, -0.005), "Mo": (X(w * 0.52), h * 0.5, -0.003), "Bo": (X(w), 0, 0),
            "Bii": (X(-w * 0.58), h * 0.11, 0.007), "Mii": (X(-w * 0.3), h * 0.5, 0.004), "Ti": (0, h * 0.8, 0.0015),
            "Moi": (X(w * 0.32), h * 0.48, 0.002), "Boi": (X(w * 0.6), h * 0.11, 0.006),
            "C": (0, h * 0.34, -0.006), "Bb": (0, 0.004, -0.022),
        }
        names = list(P)
        idx = {nm: i for i, nm in enumerate(names)}
        F = lambda *ns: tuple(idx[x] for x in ns)
        coatc, pink, tuft = pal["base"] if "ear_back" not in pal else pal["ear_back"], pal["ear"], pal["light"]
        faces = [F("Bi", "Mi", "Mii", "Bii"), F("Mi", "T", "Ti", "Mii"), F("T", "Mo", "Moi", "Ti"), F("Mo", "Bo", "Boi", "Moi"), F("Bo", "Bi", "Bii", "Boi"),
                 F("C", "Bii", "Mii"), F("C", "Mii", "Ti"), F("C", "Ti", "Moi"), F("C", "Moi", "Boi"), F("C", "Boi", "Bii"),
                 F("Mi", "Bi", "Bb"), F("T", "Mi", "Bb"), F("Mo", "T", "Bb"), F("Bo", "Mo", "Bb"), F("Bi", "Bo", "Bb")]
        colors = [coatc] * 5 + [tuft, pink, pink, pink, tuft] + [coatc] * 5
        colors[1] = colors[2] = pal["dark"] if "brown" in pal.get("name", "") else coatc
        out.append(piece(f"Cat_Ear_{tag}", [P[nm] for nm in names], faces, colors, 0.7, frame))
    return out


def tail(cat, pal, arm):
    """A six-sided faceted tail along the cat's tail curve, ringed with stripes, dark at the tip, on the six tail bones."""
    pts = cat.tail
    n, sides = len(pts), 6
    verts, faces, colors, ring_of = [], [], [], []
    up = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        u = i / (n - 1)
        d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        a = d.cross(up)
        a = a.normalized() if a.length > 1e-6 else Vector((1, 0, 0))
        b = d.cross(a).normalized()
        r = 0.027 * (1 - 0.35 * u) * (math.sqrt(max(0.0, 1 - ((u - 0.9) / 0.1) ** 2)) if u > 0.9 else 1)
        for k in range(sides):
            t = 2 * math.pi * (k + 0.5 * (i % 2)) / sides  # each ring turned half a facet: triangles, not boxes
            verts.append(p + (a * math.cos(t) + b * math.sin(t)) * max(r, 0.0015))
            ring_of.append(i)
    tip = len(verts)
    verts.append(pts[-1] + (pts[-1] - pts[-2]).normalized() * 0.004)
    ring_of.append(n - 1)
    for i in range(n - 1):
        u = i / (n - 1)
        band = pal["dark"] if (math.sin(u * 34) > 0.3 or u > 0.86) else pal["base"]
        for k in range(sides):
            a0, a1 = i * sides + k, i * sides + (k + 1) % sides
            b0, b1 = (i + 1) * sides + k, (i + 1) * sides + (k + 1) % sides
            under = verts[a0].y < pts[i].y - 0.01
            faces += [(a0, a1, b1), (a0, b1, b0)]
            colors += [pal["light"] if under and band == pal["base"] else band] * 2
    for k in range(sides):
        faces.append(((n - 1) * sides + k, (n - 1) * sides + (k + 1) % sides, tip))
        colors.append(pal["dark"])
    obj = piece("Cat_Tail", [C3 @ v for v in verts], faces, colors, 0.75)
    obj.matrix_world = Matrix.Identity(4)
    for p in obj.data.polygons:
        p.use_smooth = False
    # Each ring rides on its tail bone, blending into the next across the joints.
    idx = [0, 4, 8, 12, 16, 20, 23]
    groups = [obj.vertex_groups.new(name=f"tail.{j}") for j in range(6)]
    pelvis = obj.vertex_groups.new(name="pelvis")
    for vi, ring in enumerate(ring_of):
        j = min(5, max(0, next(j for j in range(6) if ring <= idx[j + 1])))
        lo, hi = idx[j], idx[j + 1]
        f = (ring - lo) / (hi - lo)
        if ring <= 1:
            pelvis.add([vi], 1.0 - ring * 0.5, "REPLACE")
        groups[j].add([vi], 1.0 - 0.5 * max(0.0, f - 0.5), "REPLACE")
        if j < 5 and f > 0.5:
            groups[j + 1].add([vi], f - 0.5, "REPLACE")
    obj.parent = arm
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm
    return obj


def nose_and_mouth(cat, pal):
    """A pink triangular nose on the tip of the muzzle, and the dark line from it down to the mouth."""
    verts = [(-0.0115, -0.004, 0.094), (0.0115, -0.004, 0.094), (0, -0.0155, 0.0935), (0, -0.0085, 0.1005), (0, -0.0015, 0.088)]
    faces = [(0, 1, 3), (0, 3, 2), (3, 1, 2), (0, 4, 1)]
    nose = piece("Cat_Nose", verts, faces, [pal["nose"], pal["nose"], pal["nose"], "#b86a72"], 0.4, cat.head_frame)
    d = 0.0011
    pts = [((0, -0.0152, 0.0945), (0, -0.0245, 0.0915)), ((0, -0.0245, 0.0915), (0.0125, -0.0275, 0.0845)), ((0, -0.0245, 0.0915), (-0.0125, -0.0275, 0.0845))]
    verts, faces = [], []
    for p0, p1 in pts:
        i = len(verts)
        verts += [(p0[0] - d, p0[1], p0[2] + 0.0012), (p0[0] + d, p0[1], p0[2] + 0.0012), (p1[0] + d, p1[1], p1[2] + 0.0012), (p1[0] - d, p1[1], p1[2] + 0.0012)]
        faces.append((i, i + 1, i + 2, i + 3))
    mouth = piece("Cat_Mouth", verts, faces, ["#3a2620"] * len(faces), 0.6, cat.head_frame)
    return nose, mouth


def whiskers(cat):
    bm = bmesh.new()
    hf = cat.head_frame
    for s in (-1, 1):
        for k in range(3):
            o, spread = (k - 1) * 0.004, (k - 1) * 0.03
            a, b = V(s * 0.02, -0.027 + o, 0.082), V(s * 0.13, -0.035 + spread, 0.062)
            pa, pb = C3 @ (hf @ a), C3 @ (hf @ b)
            d = (pb - pa).normalized()
            n = d.cross(Vector((0, 0, 1))).normalized() * 0.0012
            m = d.cross(n).normalized() * 0.0012
            ring_a = [bm.verts.new(pa + n * math.cos(t) + m * math.sin(t)) for t in (0, 2.1, 4.2)]
            tip = bm.verts.new(pb)
            for i in range(3):
                bm.faces.new((ring_a[i], ring_a[(i + 1) % 3], tip))
    me = bpy.data.meshes.new("Cat_Whiskers")
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new("Cat_Whiskers", me))
    facet_colors(obj, np.tile(lin("#fbf8f2"), (len(me.polygons), 1)))
    me.materials.append(vertex_color_material("Cat_Whiskers", 0.4))
    return obj


# ---------------------------------------------------------------- the rig

def bones(cat):
    """(name, head, tail, parent) in the cat's frame."""
    t = cat.tail
    B = [("root", V(0, 0, 0.06), V(0, 0, -0.06), None),
         ("pelvis", V(0, 0.12, -0.13), V(0, 0.2, -0.06), "root"), ("spine", V(0, 0.2, -0.06), V(0, 0.3, -0.01), "pelvis"),
         ("chest", V(0, 0.3, -0.01), V(0, 0.41, 0.05), "spine"), ("neck", V(0, 0.41, 0.05), cat.neck, "chest"),
         ("head", cat.neck.copy(), cat.head_frame @ V(0, 0.0, 0.09), "neck")]
    for sd, k in (("L", 1), ("R", -1)):
        B += [(f"upperarm.{sd}", V(k * 0.047, 0.33, 0.085), V(k * 0.046, 0.18, 0.1), "chest"),
              (f"forearm.{sd}", V(k * 0.046, 0.18, 0.1), V(k * 0.045, 0.034, 0.118), f"upperarm.{sd}"),
              (f"hand.{sd}", V(k * 0.045, 0.034, 0.118), V(k * 0.045, 0.012, 0.15), f"forearm.{sd}"),
              (f"thigh.{sd}", V(k * 0.088, 0.2, -0.08), V(k * 0.1, 0.07, -0.01), "pelvis"),
              (f"foot.{sd}", V(k * 0.1, 0.07, -0.01), V(k * 0.107, 0.012, 0.08), f"thigh.{sd}")]
        f = cat.ears[0 if k < 0 else 1]
        B.append((f"ear.{sd}", f @ V(0, 0, 0), f @ V(0, 0.08, -0.004), "head"))
        e = cat.eye_frame(k)
        B.append((f"lid.{sd}", e @ V(0, 0, 0), e @ V(0, 0, 0.02), "head"))
    idx = [0, 4, 8, 12, 16, 20, 23]
    prev = "pelvis"
    for j in range(6):
        B.append((f"tail.{j}", t[idx[j]].copy(), t[idx[j + 1]].copy(), prev))
        prev = f"tail.{j}"
    return B


def rig(cat, body, parts):
    arm = link(bpy.data.objects.new("CatRig", bpy.data.armatures.new("CatRig")))
    select_only(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, h, t, parent in bones(cat):
        b = arm.data.edit_bones.new(name)
        b.head, b.tail = C3 @ h, C3 @ t
        if parent:
            b.parent = arm.data.edit_bones[parent]
            b.use_connect = (b.parent.tail - b.head).length < 1e-5
        b.use_deform = name not in ("root",) and not name.startswith("lid")
    bpy.ops.object.mode_set(mode="OBJECT")
    select_only(body, arm, active=arm)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    bpy.context.view_layer.update()
    for obj, bone in parts:
        world = obj.matrix_world.copy()
        obj.parent, obj.parent_type, obj.parent_bone = arm, "BONE", bone
        bpy.context.view_layer.update()
        obj.matrix_world = world
    log("rigged", len(arm.data.bones), "bones")
    return arm


# ---------------------------------------------------------------- animation

def animate(arm):
    """An eight-second idle loop, and a reaction for when it's tapped."""
    fps = 24
    bpy.context.scene.render.fps = fps
    arm.animation_data_create()
    rest = {b.name: b.matrix_local.to_3x3().inverted() for b in arm.data.bones}
    names = [b.name for b in arm.data.bones if b.name != "root"]
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
    tails = [n for n in names if n.startswith("tail")]
    wave = lambda t, period, phase=0.0: math.sin(2 * math.pi * t / period + phase)
    pulse = lambda t, at, n: math.sin(math.pi * (t - at) / n) if at <= t <= at + n else 0.0
    ease = lambda t, a, b: 0.0 if t <= a else 1.0 if t >= b else (lambda q: q * q * (3 - 2 * q))((t - a) / (b - a))

    def turn(name, axis, angle):  # an axis in the cat's frame
        return Quaternion((rest[name] @ (C3 @ V(*axis))).normalized(), angle)

    def sample(name, seconds, motion):
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        arm.animation_data.action = act
        frames = int(round(seconds * fps))
        for f in range(0, frames + 1, 2):
            pose = motion(f / fps)
            for b in names:
                q = Quaternion()
                for axis, angle in pose.get(b, ()):
                    q = turn(b, axis, angle) @ q
                pb = arm.pose.bones[b]
                pb.rotation_quaternion = q
                pb.keyframe_insert("rotation_quaternion", frame=f + 1)
                if b.startswith("lid"):
                    shut = pose.get("blink", 0.0)
                    pb.scale = (1, 1, 1) if shut <= 0 else (1, 1, max(0.08, 1 - shut))
                    pb.keyframe_insert("scale", frame=f + 1)
        log("animated", name, frames, "frames")

    def blink(t, quick, slow):
        c = max([pulse(t, q, 0.16) for q in quick] + [0.0])
        for a in slow:  # a slow blink: a cat's "I love you"
            c = max(c, ease(t, a, a + 0.45) * (1 - ease(t, a + 0.85, a + 1.5)))
        return c

    T = 8.0

    def idle(t):
        breath = wave(t, 2.0) * 0.014
        yaw = 0.3 * wave(t, T) + 0.1 * wave(t, T / 3, 1.0)
        p = {"chest": [(X, -breath)], "spine": [(X, breath * 0.5)],
             "neck": [(Y, yaw * 0.4), (X, -0.04 * wave(t, T / 2))],
             "head": [(Y, yaw * 0.6), (X, -0.07 * wave(t, T / 2, 0.6)), (Z, 0.08 * wave(t, T, 1.3))]}
        for i, b in enumerate(tails):
            amp = 0.06 * (0.3 + i / len(tails)) * (0.2 if i < 2 else 1)
            p[b] = [(Y, amp * wave(t, T / 4, -i * 0.6))]
        for side, at in (("L", 2.0), ("R", 5.6)):
            k = pulse(t, at, 0.32)
            p[f"ear.{side}"] = [(X, -0.3 * k), (Y, (0.5 if side == "L" else -0.5) * k)]
        p["blink"] = blink(t, (1.2, 7.0), (4.4,))
        return p

    def react(t):
        """Tapped: ears up, a curious head tilt, the tail tip lifts, a slow blink and a little wave of the paw."""
        up = ease(t, 0.0, 0.35) * (1 - ease(t, 1.9, 2.4))
        paw = ease(t, 0.25, 0.6) * (1 - ease(t, 1.5, 1.95))
        shake = 0.22 * math.sin(t * 2 * math.pi * 2.6) * ease(t, 0.55, 0.7) * (1 - ease(t, 1.3, 1.5))
        p = {"ear.L": [(X, -0.18 * up), (Y, -0.15 * up)], "ear.R": [(X, -0.18 * up), (Y, 0.15 * up)],
             "head": [(Z, 0.28 * up), (X, -0.15 * up)], "neck": [(X, -0.06 * up)],
             "upperarm.L": [(X, -0.85 * paw)], "forearm.L": [(X, (-0.35 + shake) * paw)], "hand.L": [(X, 0.65 * paw)]}
        for i, b in enumerate(tails[-3:]):
            p[b] = [(X, 0.3 * up)]
        p["blink"] = blink(t, (), (0.85,))
        return p

    sample("idle", T, idle)
    sample("react", 2.4, react)
    arm.animation_data.action = bpy.data.actions["idle"]


# ---------------------------------------------------------------- renders and export

def studio(pal):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "OPTIX"
    prefs.get_devices()
    for dev in prefs.devices:
        dev.use = dev.type == "OPTIX"
    scene.cycles.device, scene.cycles.samples, scene.cycles.use_denoising = "GPU", 96, True
    scene.view_settings.view_transform = "Standard"
    scene.view_settings.exposure = -0.75
    scene.render.resolution_x = scene.render.resolution_y = 900
    world = bpy.data.worlds.new("world")
    scene.world = world
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (*lin(pal["bg"]), 1)
    bg.inputs[1].default_value = 0.6
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=4)
    me = bpy.data.meshes.new("floor")
    bm.to_mesh(me)
    floor = link(bpy.data.objects.new("floor", me))
    fm = bpy.data.materials.new("floor")
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*(lin(pal["bg"]) * 0.85), 1)
    floor.data.materials.append(fm)
    for loc, energy, size in (((1.3, -1.1, 1.5), 150, 0.6), ((-1.6, -0.8, 0.6), 18, 2.0), ((0.2, 1.4, 1.2), 70, 0.8)):
        light = link(bpy.data.objects.new("light", bpy.data.lights.new("light", "AREA")))
        light.data.energy, light.data.size = energy, size
        light.location = loc
        light.rotation_euler = (Vector((0, 0, 0.25)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam = link(bpy.data.objects.new("camera", bpy.data.cameras.new("camera")))
    cam.data.lens = 70
    scene.camera = cam
    target = Vector((0, 0, 0.3))
    cam.location = target + Vector((0.42, -1.75, 0.1))
    cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    return scene


def render(scene, path, frame):
    scene.frame_set(frame)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    log("rendered", os.path.basename(path))


def export(arm, path):
    objs = [arm] + [o for o in bpy.data.objects if o.parent == arm or (o.parent and o.parent.parent == arm)]
    select_only(*objs, active=arm)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
                              export_animations=True, export_animation_mode="ACTIONS", export_force_sampling=True,
                              export_skins=True, export_def_bones=False, export_materials="EXPORT")
    log("exported", os.path.basename(path), f"{os.path.getsize(path) / 1e3:.0f} kB")


def main():
    for name in COATS:
        pal = PALETTES[name]
        fresh()
        cat = Cat()
        body = body_mesh(cat)
        P, N = faces_of(body)
        triangulate(body)
        P, N = faces_of(body)
        facet_colors(body, coat(cat, pal, P, N))
        body.data.materials.append(vertex_color_material("Cat_Coat"))
        eye_objs = eyes(cat, pal)
        ear_objs = ears(cat, pal)
        nose, mouth = nose_and_mouth(cat, pal)
        w = whiskers(cat)
        arm = rig(cat, body, [(eye_objs[0], "lid.L"), (eye_objs[1], "lid.R"), (ear_objs[0], "ear.R"), (ear_objs[1], "ear.L"),
                              (nose, "head"), (mouth, "head"), (w, "head")])
        tail(cat, pal, arm)
        animate(arm)
        scene = studio(pal)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"lowpoly-{name}.blend"))
        render(scene, os.path.join(OUT, f"lowpoly-{name}.png"), 40)
        arm.animation_data.action = bpy.data.actions["react"]  # mid-reaction: the paw wave and head tilt
        render(scene, os.path.join(OUT, f"lowpoly-{name}-tapped.png"), 26)
        arm.animation_data.action = bpy.data.actions["idle"]
        export(arm, os.path.join(OUT, f"lowpoly-{name}.glb"))


if __name__ == "__main__":
    main()
