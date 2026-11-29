"""
Three domestic cats side by side, built procedurally in Blender (4.x and 5.x): a Siamese, a Maine Coon and a Persian.

  blender --background --factory-startup --python blender/cat_breeds.py -- [out-dir] [--no-render]

Or open it in Blender's Text Editor and press Run Script: it then (re)builds the cats in the open file and skips the
renders and the glTF export.

Each cat is
  * an all-quad base mesh (3-5k quads for the whole cat), stored as one half (+X) with a Mirror modifier that merges the
    centre seam, then a Subdivision Surface modifier (viewport 1 = medium poly, render 2 = high poly), left unapplied;
  * real-world size in metres, +Y forward, Z up, its origin on the floor between the four paws, transforms applied
    (only the rig's location moves the cats apart);
  * rigged: Rig_<Breed> with pelvis, 5 spine bones, 2 neck bones, head, jaw, ears, four legs down to the paws and 8 tail
    bones, skinned with automatic weights. The cat faces +Y, so its own left is -X: .L bones sit at -X, .R at +X.

How it is built, the way you'd box-model a cat by hand:
  1. The trunk is one tube of rings running rump -> hips -> chest -> neck -> head -> nose. Only the +X half is built:
     9 vertices per ring, from the top centre line round the right side to the bottom centre line (16 around in full).
  2. Each leg and each ear grows out of a 2x2 patch of the trunk's faces: the patch's 8 boundary vertices become the first
     ring of an 8-sided tube that follows the joints, closed by a 2x2 quad cap (the paw, the ear tip).
  3. The tail grows out of a quad grid that caps the rump, and the nose is a domed quad grid that caps the head.
  4. The half is mirrored (seam welded), subdivided once and kept as the base mesh; the rig is skinned on the whole cat
     with bone-heat weights; then the -X half is deleted again and a Mirror modifier brings it back.
Every limb segment has two rings between its joints (doubled by the applied subdivision), so each joint has 3+ edge
loops around it: shoulders, elbows, wrists, hips, knees, ankles, neck, jaw, and every tail bone.
"""
import json
import math
import os
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


# ===================================================================================== 0. settings

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
_here = globals().get("__file__", "")
HERE = os.path.dirname(os.path.abspath(_here)) if _here and os.path.exists(_here) else (bpy.path.abspath("//") or os.getcwd())
OUT = next((os.path.abspath(a) for a in ARGS if not a.startswith("--")), os.path.join(HERE, "out"))
BACKGROUND = bpy.app.background   # renders and glTF export only when run from the command line

APPLIED_LEVELS = 1      # subdivision levels baked into the base mesh (the hand-built cage is ~1k quads)
TRUNK_INFLATE = 1.03    # subdivision pulls rings in a little; these put the radii back
LIMB_INFLATE = 1.10     # (8-sided rings shrink more than 16-sided ones)
LIMB_RINGS = 2          # rings between two joints of a leg or the tail
TAIL_BONES = 8
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


# ===================================================================================== 1. the breeds
# Every number is in metres, in the cat's own frame: x to its right, y forward, z up. They are written before the
# paws are centred, so read the y values relative to each other.

BODY_KEYS = ("rump", "hips", "loin", "waist", "ribs", "chest", "front")
NECK_KEYS = ("neck_base", "neck_top")
HEAD_KEYS = ("skull", "cranium", "muzzle", "nose")
FRONT_KEYS = ("scapula", "shoulder", "elbow", "wrist", "front_paw", "front_toe")
HIND_KEYS = ("hip", "knee", "hock", "hind_paw", "hind_toe")
EAR_KEYS = ("ear_base", "ear_mid", "ear_tip", "ear_tuft")


def srgb(*c):
    """sRGB 0-1 to linear, for colour attributes."""
    c = np.array(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


BREEDS = [
    dict(
        name="Siamese", slug="siamese", offset=-0.5,
        # Slender: a long, narrow body on long fine legs, a deep keel of a chest tucking up to a slim waist, a wedge
        # head and very large ears.
        # Trunk, back to front: (y, z, half-width, half-height).
        body=[(-0.168, 0.205, 0.026, 0.030), (-0.140, 0.210, 0.038, 0.046), (-0.088, 0.216, 0.035, 0.042),
              (-0.030, 0.214, 0.034, 0.042), (0.035, 0.204, 0.040, 0.058), (0.095, 0.196, 0.042, 0.064),
              (0.135, 0.206, 0.036, 0.052)],
        neck=[(0.160, 0.234, 0.030, 0.032), (0.178, 0.258, 0.027, 0.028)],
        # The wedge: each point narrower than the last, straight lines from the ears to the nose.
        head=[(0.194, 0.282, 0.027, 0.027), (0.212, 0.290, 0.030, 0.028), (0.238, 0.280, 0.020, 0.019), (0.253, 0.275, 0.013, 0.013)],
        # Ears: root (rig only), middle, tip[, tuft]: (x, y, z, half-width, half-thickness). ear_k: which ring
        # segment of the head they grow from (1 = high on the head, 2 = lower and wider set).
        ears=[(0.018, 0.208, 0.312, 0.027, 0.015), (0.031, 0.206, 0.336, 0.018, 0.008), (0.043, 0.204, 0.360, 0.003, 0.002)],
        ear_k=1,
        # Legs: (x, y, z, half-width, half-depth); the scapula and hip socket are rig-only, and set how thick the leg
        # is where it leaves the body. hind_k: the trunk ring segment the thigh grows from (4 = the flank).
        front=[(0.020, 0.100, 0.228, 0.017, 0.013), (0.028, 0.145, 0.168, 0.021, 0.024), (0.029, 0.110, 0.118, 0.016, 0.018),
               (0.026, 0.126, 0.034, 0.0105, 0.011), (0.026, 0.139, 0.010, 0.0155, 0.0105), (0.026, 0.157, 0.009, 0.014, 0.008)],
        hind=[(0.030, -0.128, 0.198, 0.031, 0.040), (0.036, -0.082, 0.128, 0.019, 0.024), (0.029, -0.160, 0.058, 0.0105, 0.013),
              (0.027, -0.146, 0.010, 0.0155, 0.0105), (0.027, -0.128, 0.009, 0.014, 0.008)],
        hind_k=4,
        tail=dict(length=0.27, angle=-12, r0=0.012, r1=0.0055, bulge=0.0),
        eye=dict(dir=(0.62, 1.0, 0.24), r=0.0090, squash=(1.0, 0.85, 0.75), iris=srgb(0.30, 0.55, 0.92)),
        nose_dome=0.7, face_flat=None,
        coat="points",
    ),
    dict(
        name="MaineCoon", slug="maine-coon", offset=0.0,
        # Large and muscular: a long rectangular body, broad deep chest, thick legs on big paws, a neck ruff, a square
        # muzzle, tall tufted ears and a long, bushy tail.
        body=[(-0.212, 0.246, 0.040, 0.044), (-0.180, 0.252, 0.062, 0.070), (-0.110, 0.258, 0.058, 0.064),
              (-0.035, 0.254, 0.060, 0.068), (0.045, 0.244, 0.067, 0.086), (0.118, 0.234, 0.070, 0.092),
              (0.165, 0.248, 0.060, 0.076)],
        neck=[(0.198, 0.278, 0.054, 0.056), (0.218, 0.306, 0.050, 0.050)],
        head=[(0.234, 0.330, 0.048, 0.043), (0.258, 0.338, 0.055, 0.046), (0.292, 0.321, 0.037, 0.031), (0.309, 0.315, 0.023, 0.022)],
        ears=[(0.028, 0.252, 0.375, 0.030, 0.016), (0.039, 0.250, 0.405, 0.021, 0.009), (0.048, 0.248, 0.432, 0.004, 0.0025),
              (0.050, 0.247, 0.450, 0.0009, 0.0009)],  # the lynx tip
        ear_k=1,
        front=[(0.032, 0.122, 0.285, 0.027, 0.021), (0.042, 0.176, 0.205, 0.034, 0.038), (0.043, 0.133, 0.140, 0.026, 0.029),
               (0.040, 0.153, 0.040, 0.018, 0.019), (0.040, 0.169, 0.013, 0.024, 0.0145), (0.040, 0.193, 0.012, 0.022, 0.0105)],
        hind=[(0.048, -0.165, 0.238, 0.046, 0.058), (0.055, -0.106, 0.152, 0.030, 0.036), (0.046, -0.200, 0.068, 0.017, 0.021),
              (0.044, -0.183, 0.013, 0.023, 0.0145), (0.044, -0.160, 0.012, 0.021, 0.0105)],
        hind_k=4,
        tail=dict(length=0.36, angle=-10, r0=0.025, r1=0.013, bulge=0.012),
        eye=dict(dir=(0.52, 1.0, 0.2), r=0.0122, squash=(1.0, 0.92, 0.85), iris=srgb(0.66, 0.68, 0.22)),
        nose_dome=0.6, face_flat=None,
        coat="tabby",
    ),
    dict(
        name="Persian", slug="persian", offset=0.5,
        # Cobby: a short, deep, round body low on short thick legs, a short thick neck, a big round head with a flat face,
        # small round-tipped ears set wide and low, and a short full tail.
        body=[(-0.146, 0.168, 0.040, 0.044), (-0.115, 0.170, 0.066, 0.070), (-0.065, 0.173, 0.067, 0.070),
              (-0.010, 0.171, 0.069, 0.073), (0.045, 0.168, 0.071, 0.079), (0.092, 0.165, 0.068, 0.078),
              (0.124, 0.178, 0.058, 0.064)],
        neck=[(0.143, 0.204, 0.056, 0.056), (0.156, 0.226, 0.055, 0.054)],
        head=[(0.164, 0.246, 0.054, 0.050), (0.185, 0.254, 0.058, 0.051), (0.214, 0.242, 0.036, 0.031), (0.224, 0.238, 0.020, 0.018)],
        ears=[(0.034, 0.180, 0.290, 0.022, 0.012), (0.043, 0.179, 0.305, 0.015, 0.007), (0.050, 0.178, 0.317, 0.005, 0.003)],
        ear_k=2,
        front=[(0.032, 0.090, 0.205, 0.027, 0.021), (0.044, 0.135, 0.140, 0.032, 0.035), (0.046, 0.105, 0.098, 0.026, 0.029),
               (0.044, 0.118, 0.030, 0.019, 0.020), (0.044, 0.129, 0.012, 0.023, 0.0145), (0.044, 0.150, 0.011, 0.021, 0.0105)],
        hind=[(0.050, -0.105, 0.162, 0.046, 0.054), (0.056, -0.067, 0.100, 0.031, 0.036), (0.048, -0.128, 0.046, 0.019, 0.022),
              (0.046, -0.116, 0.012, 0.023, 0.0145), (0.046, -0.097, 0.011, 0.021, 0.0105)],
        hind_k=4,
        tail=dict(length=0.22, angle=-10, r0=0.026, r1=0.012, bulge=0.012),
        eye=dict(dir=(0.36, 1.0, 0.1), r=0.0135, squash=(1.0, 1.0, 0.95), iris=srgb(0.90, 0.48, 0.12)),
        nose_dome=0.25, face_flat=dict(at=0.230, keep=0.3),  # the face in front of y=0.230 is pressed back to 30%
        coat="cream",
    ),
]


# ===================================================================================== 2. the joints

class Joints:
    """Every named joint of one cat: its position and its two radii, already centred between the paws."""

    def __init__(self, b):
        cy = (b["front"][4][1] + b["hind"][3][1]) / 2  # the paws' midpoint along the body
        self.P = lambda x, y, z: Vector((x, y - cy, z))
        self.cy = cy
        self.j = {}
        for keys, rows in ((BODY_KEYS, b["body"]), (NECK_KEYS, b["neck"]), (HEAD_KEYS, b["head"])):
            for n, (y, z, rx, rz) in zip(keys, rows):
                self.j[n] = (self.P(0, y, z), (rx, rz))
        for side, sfx in ((1, ".R"), (-1, ".L")):
            for keys, rows in ((FRONT_KEYS, b["front"]), (HIND_KEYS, b["hind"]), (EAR_KEYS, b["ears"])):
                for n, (x, y, z, r1, r2) in zip(keys, rows):
                    self.j[n + sfx] = (self.P(side * x, y, z), (r1, r2))
        # The tail: from high on the rump, straight back and a little down, in TAIL_BONES equal bones.
        t = b["tail"]
        rump, (_, rz) = self.j["rump"]
        root = rump + Vector((0, -rz * 0.55, rz * 0.3))
        a = math.radians(t["angle"])
        d = Vector((0, -math.cos(a), math.sin(a)))
        for k in range(TAIL_BONES + 1):
            u = k / TAIL_BONES
            r = t["r0"] + (t["r1"] - t["r0"]) * u + t["bulge"] * math.sin(math.pi * u)
            self.j[f"tail_{k}"] = (root + d * t["length"] * u, (r, r))
        self.tail_dir = d

    def at(self, name):
        return self.j[name][0].copy()

    def radius(self, name):
        return self.j[name][1]


# ===================================================================================== 3. the half cage (box modelling in code)

def catmull(pts, u):
    """A Catmull-Rom spline through pts (Vectors) at parameter u in [0, len-1]."""
    n = len(pts)
    i = min(int(math.floor(u)), n - 2)
    t = u - i
    p0, p1, p2, p3 = pts[max(i - 1, 0)], pts[i], pts[i + 1], pts[min(i + 2, n - 1)]
    return 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)


def disc(gx, gz):
    """Square grid coordinates (-1..1) to a disc, so a quad grid fills a round cap evenly."""
    return gx * math.sqrt(max(0.0, 1 - gz * gz / 2)), gz * math.sqrt(max(0.0, 1 - gx * gx / 2))


# The 4x4 quad grid that caps a 16-around ring (rump, nose). Grid columns i run from 2 (centre line) to 4 (+X side),
# rows j from 0 (bottom) to 4 (top); these are the ring's 9 half-vertices k = 0 (top) .. 8 (bottom) on the grid's edge.
CAP_EDGE = {(2, 4): 0, (3, 4): 1, (4, 4): 2, (4, 3): 3, (4, 2): 4, (4, 1): 5, (4, 0): 6, (3, 0): 7, (2, 0): 8}


class Cage:
    """A bmesh being built from quads only."""

    def __init__(self):
        self.bm = bmesh.new()

    def v(self, co):
        return self.bm.verts.new(co)

    def quad(self, a, b, c, d):
        self.bm.faces.new((a, b, c, d))


def trunk_stations(J, b):
    """Where the trunk's rings go: closer together on the head (for the ears and eyes) than on the body."""
    names = BODY_KEYS + NECK_KEYS + HEAD_KEYS
    pts = [J.at(n) for n in names]
    rad = [Vector(J.radius(n)) for n in names]
    body_step = J.radius("shoulder.R")[0] * 1.05        # so a 2x2 patch is about as long as the upper arm is thick
    head_step = max(0.010, J.radius("cranium")[0] * 0.42)
    us = []
    for i in range(len(names) - 1):
        step = body_step if i < 6 else (body_step + head_step) / 2 if i < 8 else head_step
        m = max(1, round((pts[i + 1] - pts[i]).length / step))
        us += [i + k / m for k in range(m)]
    us.append(len(names) - 1)
    stations = []
    for u in us:
        c = catmull(pts, u)
        t = (catmull(pts, min(u + 0.01, len(names) - 1)) - catmull(pts, max(u - 0.01, 0))).normalized()
        r = catmull(rad, u)
        stations.append(dict(u=u, c=c, t=t, rx=r.x * TRUNK_INFLATE, rz=r.y * TRUNK_INFLATE))
    return stations, {n: us.index(i) for i, n in enumerate(names)}


def ring_up(t):
    """The trunk ring's 'up' axis: Z made perpendicular to the ring's direction."""
    return (Z - t * Z.dot(t)).normalized()


def grow_tube(cage, boundary, angles, start, keys, rings_between, inflate, cap_push):
    """Extrudes an 8-sided tube out of a 2x2 patch.

    boundary: the patch's 8 edge vertices in loop order (rear corner first); angles: where each sits round the new rings
    (0 = outward, 90 deg = forward); start: (half-width, half-depth) where the tube leaves the body; keys:
    [(centre, (half-width, half-depth)), ...] the joints the tube runs through.
    Frames are carried down the tube by parallel transport, so it bends at the joints without twisting.
    """
    p0 = sum((v.co for v in boundary), Vector()) / len(boundary)
    pts, rad = [p0], [start]
    for c, r in keys:
        a, ra = pts[-1], rad[-1]
        for k in range(1, rings_between + 1):
            t = k / (rings_between + 1)
            pts.append(a.lerp(c, t))
            rad.append((ra[0] + (r[0] - ra[0]) * t, ra[1] + (r[1] - ra[1]) * t))
        pts.append(c)
        rad.append(r)
    t0 = (pts[1] - p0).normalized()
    u = (X - t0 * X.dot(t0)).normalized()
    v = (Y - t0 * Y.dot(t0) - u * Y.dot(u)).normalized()
    prev, prev_t = list(boundary), t0
    for i in range(1, len(pts)):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[i - 1]).normalized()
        q = prev_t.rotation_difference(t)
        u, v, prev_t = q @ u, q @ v, t
        ru, rv = rad[i][0] * inflate, rad[i][1] * inflate
        ring = [cage.v(pts[i] + u * (ru * math.cos(a)) + v * (rv * math.sin(a))) for a in angles]
        for j in range(8):
            cage.quad(prev[j], prev[(j + 1) % 8], ring[(j + 1) % 8], ring[j])
        prev = ring
    tip = cage.v(pts[-1] + prev_t * cap_push)  # a 2x2 cap: corners are the even ring vertices
    for m in range(4):
        cage.quad(prev[2 * m], prev[2 * m + 1], tip, prev[2 * m - 1])


def patch(T, s, k0):
    """The 8 edge vertices of the 2x2 face patch centred on ring s, ring-vertex k0+1, in loop order (rear, k0 first)."""
    return [T[s - 1][k0], T[s - 1][k0 + 1], T[s - 1][k0 + 2], T[s][k0 + 2], T[s + 1][k0 + 2], T[s + 1][k0 + 1], T[s + 1][k0], T[s][k0]]


def build_half_cage(J, b):
    cage = Cage()
    stations, key_station = trunk_stations(J, b)
    S = len(stations)

    # --- 3a. trunk rings, +X half: k = 0 top centre .. 8 bottom centre
    T = []
    for st in stations:
        up = ring_up(st["t"])
        ring = []
        for k in range(9):
            th = math.pi * k / 8
            p = st["c"] + X * (st["rx"] * math.sin(th)) + up * (st["rz"] * math.cos(th))
            if k in (0, 8):
                p.x = 0.0
            ring.append(cage.v(p))
        T.append(ring)

    # --- 3b. where legs and ears leave the trunk: 2x2 patches of trunk faces that won't be made
    nearest = lambda y, lo, hi: min(range(max(1, lo), min(S - 1, hi)), key=lambda s: abs(stations[s]["c"].y - y))
    body_end, head_start = key_station["front"], key_station["skull"]
    front_s = nearest((J.at("shoulder.R").y + J.at("elbow.R").y) / 2, 1, body_end)
    hind_s = nearest(J.at("hip.R").y, 1, body_end)
    ear_s = nearest(J.at("ear_base.R").y, head_start, S - 1)
    ek, hk = b["ear_k"], b["hind_k"]
    holes = {(s, k) for s in (front_s - 1, front_s) for k in (5, 6)}
    holes |= {(s, k) for s in (hind_s - 1, hind_s) for k in (hk, hk + 1)}
    holes |= {(s, k) for s in (ear_s - 1, ear_s) for k in (ek, ek + 1)}
    for s in range(S - 1):
        for k in range(8):
            if (s, k) not in holes:
                cage.quad(T[s][k], T[s][k + 1], T[s + 1][k + 1], T[s + 1][k])

    # --- 3c. legs: out of the lower side of the chest and the hips, down through every joint to a capped paw.
    # Round the tube, the patch reads rear-outer, rear, rear-inner, inner, front-inner, front, front-outer, outer.
    leg_angles = [math.radians(315 - 45 * i) for i in range(8)]
    for s, k0, keys in ((front_s, 5, ("shoulder", "elbow", "wrist", "front_paw", "front_toe")),
                        (hind_s, hk, ("hip", "knee", "hock", "hind_paw", "hind_toe"))):
        # The shoulder / hip joint sits in the patch itself: it only sets how thick the leg is where it leaves the body.
        path = [(J.at(n + ".R"), J.radius(n + ".R")) for n in keys[1:]]
        grow_tube(cage, patch(T, s, k0), leg_angles, J.radius(keys[0] + ".R"), path, LIMB_RINGS, LIMB_INFLATE, path[-1][1][1] * 0.6)

    # --- 3d. ears: out of the top of the head, flat (wide across, thin front to back), capped at the tip.
    ear_angles = [math.radians(225 + 45 * i) for i in range(8)]
    ear_keys = [n for n in EAR_KEYS[1:] if n + ".R" in J.j]
    grow_tube(cage, patch(T, ear_s, ek), ear_angles, J.radius("ear_base.R"), [(J.at(n + ".R"), J.radius(n + ".R")) for n in ear_keys],
              1, 1.0, J.radius(ear_keys[-1] + ".R")[0] * 0.5)

    # --- 3e. the rump: a 4x4 grid cap whose middle 2x2 opens into the tail
    G = {ij: T[0][k] for ij, k in CAP_EDGE.items()}
    root, (r0, _) = J.at("tail_0"), J.radius("tail_0")
    td = J.tail_dir
    tup = ring_up(td)
    tail_half = [(2, 3), (3, 3), (3, 2), (3, 1), (2, 1)]  # tail ring, top -> +X side -> bottom
    tail_ring = []
    for k, ij in enumerate(tail_half):
        th = math.pi * k / 4
        p = root + tup * (r0 * LIMB_INFLATE * math.cos(th)) + X * (r0 * LIMB_INFLATE * math.sin(th))
        if k in (0, 4):
            p.x = 0.0
        G[ij] = cage.v(p)
        tail_ring.append(G[ij])
    for i, j in ((2, 0), (3, 0), (3, 1), (3, 2), (3, 3), (2, 3)):
        cage.quad(G[(i, j)], G[(i + 1, j)], G[(i + 1, j + 1)], G[(i, j + 1)])

    # --- 3f. the tail: half rings (5 vertices) through every tail joint, LIMB_RINGS between joints, a rounded tip
    prev = tail_ring
    for bone in range(1, TAIL_BONES + 1):
        a, b_ = J.at(f"tail_{bone - 1}"), J.at(f"tail_{bone}")
        ra, rb = J.radius(f"tail_{bone - 1}")[0], J.radius(f"tail_{bone}")[0]
        for k in range(1, LIMB_RINGS + 2):
            t = k / (LIMB_RINGS + 1)
            c, r = a.lerp(b_, t), (ra + (rb - ra) * t) * LIMB_INFLATE
            if bone == TAIL_BONES and k == LIMB_RINGS + 1:
                r *= 0.75
            ring = []
            for m in range(5):
                th = math.pi * m / 4
                p = c + tup * (r * math.cos(th)) + X * (r * math.sin(th))
                if m in (0, 4):
                    p.x = 0.0
                ring.append(cage.v(p))
            for m in range(4):
                cage.quad(prev[m], prev[m + 1], ring[m + 1], ring[m])
            prev = ring
    tip = cage.v(J.at(f"tail_{TAIL_BONES}") + td * J.radius(f"tail_{TAIL_BONES}")[0] * 0.8)
    cage.quad(prev[0], prev[1], prev[2], tip)
    cage.quad(prev[2], prev[3], prev[4], tip)

    # --- 3g. the nose: a domed 4x4 grid capping the last head ring (the mouth stays closed: no opening is cut)
    last = stations[-1]
    up = ring_up(last["t"])
    G = {ij: T[-1][k] for ij, k in CAP_EDGE.items()}
    for i in (2, 3):
        for j in (1, 2, 3):
            gx, gz = disc((i - 2) / 2, (j - 2) / 2)
            dome = (1 - (gx * gx + gz * gz)) * last["rz"] * b["nose_dome"]
            p = last["c"] + X * (last["rx"] * gx) + up * (last["rz"] * gz) + last["t"] * dome
            if i == 2:
                p.x = 0.0
            G[(i, j)] = cage.v(p)
    for i in (2, 3):
        for j in range(4):
            cage.quad(G[(i, j)], G[(i + 1, j)], G[(i + 1, j + 1)], G[(i, j + 1)])

    # Vertices the patches left in the middle of each hole.
    bmesh.ops.delete(cage.bm, geom=[v for v in cage.bm.verts if not v.link_faces], context="VERTS")
    return cage.bm


# ===================================================================================== 4. helpers

def link(obj, coll):
    coll.objects.link(obj)
    return obj


def select_only(*objs, active=None):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


def apply_modifiers(obj):
    """Bakes the modifier stack into the mesh (works the same in the UI and in the background)."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    me.name = old.name
    bpy.data.meshes.remove(old)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def node_material(name):
    m = bpy.data.materials.new(name)
    if getattr(m, "node_tree", None) is None:
        m.use_nodes = True  # Blender 4.x; 5.x materials always have nodes
    return m


def color_material(name, layer, roughness, sheen=0.0, coat=0.0):
    """A Principled BSDF whose base colour comes from a colour attribute (exported to glTF as vertex colours)."""
    m = node_material(name)
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = layer
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = roughness
    for socket, value in (("Sheen Weight", sheen), ("Coat Weight", coat)):
        if socket in bsdf.inputs and value:
            bsdf.inputs[socket].default_value = value
    return m


def set_point_colors(me, layer, rgb):
    attr = me.color_attributes.get(layer) or me.color_attributes.new(layer, "FLOAT_COLOR", "POINT")
    rgba = np.column_stack((rgb, np.ones(len(rgb)))).astype(np.float32)
    attr.data.foreach_set("color", rgba.reshape(-1))
    me.color_attributes.active_color = attr


def coords(me):
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    return co.reshape(-1, 3)


def mesh_stats(me):
    """Faces by side count, open edges on the x = 0 seam, and any other edge not shared by exactly two faces."""
    bm = bmesh.new()
    bm.from_mesh(me)
    sides = {}
    for f in bm.faces:
        sides[len(f.verts)] = sides.get(len(f.verts), 0) + 1
    seam = sum(1 for e in bm.edges if len(e.link_faces) == 1 and all(abs(v.co.x) < 1e-6 for v in e.verts))
    bad = sum(1 for e in bm.edges if len(e.link_faces) != 2) - seam
    loose = sum(1 for v in bm.verts if not v.link_faces)
    bm.free()
    return dict(faces=sides, seam_edges=seam, non_manifold_edges=bad, loose_verts=loose)


# ===================================================================================== 5. the mesh

def base_mesh(name, J, b, coll):
    """Half cage -> mirrored (seam welded) -> APPLIED_LEVELS of subdivision: the whole cat's all-quad base mesh."""
    bm = build_half_cage(J, b)
    half_cage = dict(faces=len(bm.faces))
    bmesh.ops.mirror(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], merge_dist=1e-6, axis="X")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = link(bpy.data.objects.new(name, me), coll)
    cage = mesh_stats(me)
    if APPLIED_LEVELS:
        sub = obj.modifiers.new("Base", "SUBSURF")
        sub.levels = sub.render_levels = APPLIED_LEVELS
        sub.quality = 3
        apply_modifiers(obj)
    return obj, dict(half_cage=half_cage, full_cage=cage)


def shape(obj, b, J):
    """Sculpt moves done in code: the Persian's flat face, and paw soles flat on the floor."""
    me = obj.data
    co = coords(me)
    if b["face_flat"]:
        c, (rx, rz) = J.at("cranium"), J.radius("cranium")
        plane = b["face_flat"]["at"] - J.cy
        on_head = np.linalg.norm(co - np.array(c), axis=1) < max(rx, rz) * 2.2
        front = on_head & (co[:, 1] > plane)
        co[front, 1] = plane + (co[front, 1] - plane) * b["face_flat"]["keep"]
    co[:, 2] = np.maximum(co[:, 2], 0.0)  # the soles of the paws
    me.vertices.foreach_set("co", co.reshape(-1))
    me.update()


def keep_right_half(obj):
    """Deletes the -X half again (the centre line is an exact edge loop), for the Mirror modifier to rebuild."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    for v in bm.verts:
        if abs(v.co.x) < 1e-6:
            v.co.x = 0.0
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x < -1e-6], context="VERTS")
    bm.to_mesh(me)
    bm.free()
    me.update()


# ===================================================================================== 6. the rig

def bone_specs(J):
    """(name, head, tail, parent, deform) from the joints."""
    K = J.at
    below = lambda name, f: K(name) - Vector((0, 0, J.radius(name)[1] * f))
    B = [("root", Vector((0, -0.06, 0)), Vector((0, 0.06, 0)), None, False),
         ("pelvis", K("hips"), K("rump"), "root", True)]
    spine = ["hips", "loin", "waist", "ribs", "chest", "front"]
    for i in range(5):
        B.append((f"spine.{i + 1:02d}", K(spine[i]), K(spine[i + 1]), "pelvis" if i == 0 else f"spine.{i:02d}", True))
    B += [("neck.01", K("front"), K("neck_base"), "spine.05", True),
          ("neck.02", K("neck_base"), K("neck_top"), "neck.01", True),
          ("head", K("neck_top"), K("nose") + Vector((0, J.radius("nose")[1], 0)), "neck.02", True),
          ("jaw", below("cranium", 0.55), below("nose", 0.8), "head", True)]
    prev = "pelvis"
    for k in range(1, TAIL_BONES + 1):
        B.append((f"tail.{k:02d}", K(f"tail_{k - 1}"), K(f"tail_{k}"), prev, True))
        prev = f"tail.{k:02d}"
    for s in (".L", ".R"):
        B += [(f"shoulder{s}", K(f"scapula{s}"), K(f"shoulder{s}"), "spine.04", True),
              (f"upper_arm{s}", K(f"shoulder{s}"), K(f"elbow{s}"), f"shoulder{s}", True),
              (f"forearm{s}", K(f"elbow{s}"), K(f"wrist{s}"), f"upper_arm{s}", True),
              (f"front_foot{s}", K(f"wrist{s}"), K(f"front_paw{s}"), f"forearm{s}", True),
              (f"front_paw{s}", K(f"front_paw{s}"), K(f"front_toe{s}"), f"front_foot{s}", True),
              (f"thigh{s}", K(f"hip{s}"), K(f"knee{s}"), "pelvis", True),
              (f"shin{s}", K(f"knee{s}"), K(f"hock{s}"), f"thigh{s}", True),
              (f"hind_foot{s}", K(f"hock{s}"), K(f"hind_paw{s}"), f"shin{s}", True),
              (f"hind_paw{s}", K(f"hind_paw{s}"), K(f"hind_toe{s}"), f"hind_foot{s}", True),
              (f"ear{s}", K(f"ear_base{s}"), K(f"ear_tip{s}"), "head", True)]
    return B


def build_rig(name, J, coll):
    arm = link(bpy.data.objects.new(name, bpy.data.armatures.new(name)), coll)
    arm.show_in_front = True
    select_only(arm)
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    for bname, head, tail, parent, deform in bone_specs(J):
        b = eb.new(bname)
        b.head, b.tail = head, tail
        # Rolls: bones lying along the body bend about X with Z up; upright leg bones get Z toward +Y (forward).
        d = (tail - head).normalized()
        b.align_roll(Y if abs(d.z) > 0.7 else Z)
        b.use_deform = deform
        if parent:
            b.parent = eb[parent]
            b.use_connect = (eb[parent].tail - b.head).length < 1e-6
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def skin_to_rig(body, arm):
    """Automatic (bone heat) weights, computed on the whole cat so both sides get the same weights."""
    select_only(body, arm, active=arm)
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    for m in list(body.modifiers):  # rebuilt below, after the Mirror modifier
        body.modifiers.remove(m)
    total = np.zeros(len(body.data.vertices))
    for v in body.data.vertices:
        total[v.index] = sum(g.weight for g in v.groups)
    return int((total < 1e-4).sum())


def weights(obj):
    n = len(obj.data.vertices)
    names = {g.index: g.name for g in obj.vertex_groups}
    W = {nm: np.zeros(n) for nm in names.values()}
    for v in obj.data.vertices:
        for g in v.groups:
            W[names[g.group]][v.index] = g.weight
    return W


def finish_stack(body, arm, levels=1, render_levels=2):
    mir = body.modifiers.new("Mirror", "MIRROR")
    mir.use_axis = (True, False, False)
    mir.use_clip = True
    mir.use_mirror_merge = True
    mir.merge_threshold = 0.0002
    mir.use_mirror_vertex_groups = True   # .R weights become .L on the mirrored side
    a = body.modifiers.new("Armature", "ARMATURE")
    a.object = arm
    sub = body.modifiers.new("Subdivision", "SUBSURF")
    sub.levels, sub.render_levels = levels, render_levels
    sub.quality = 3


# ===================================================================================== 7. coat and eyes

def paint_coat(body, b, J):
    me = body.data
    co = coords(me)
    nrm = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("normal", nrm)
    nrm = nrm.reshape(-1, 3)
    n = len(co)
    W = weights(body)
    group = lambda *stems: sum((w for k, w in W.items() if k.split(".")[0] in stems), np.zeros(n))
    x, y, z = co.T
    nz = nrm[:, 2]
    dist = lambda name: np.linalg.norm(co - np.array(J.at(name)), axis=1)

    lower_leg = group("forearm", "front_foot", "front_paw", "shin", "hind_foot", "hind_paw")
    paws = np.clip(group("front_paw", "hind_paw") + 0.6 * group("front_foot", "hind_foot"), 0, 1)
    tail = group("tail")
    ears = group("ear")
    tail_t = np.clip((J.at("tail_0").y - y) / b["tail"]["length"], 0, 1)
    head_r = max(J.radius("cranium"))
    face = smoothstep(1.9, 0.9, dist("muzzle") / head_r) * (y > J.at("cranium").y - head_r * 0.2)
    chin = smoothstep(0.95, 0.45, dist("muzzle") / head_r) * (z < J.at("muzzle").z - head_r * 0.15)
    nose_tip = J.at("nose") + Vector((0, J.radius("nose")[1] * 0.9, J.radius("nose")[1] * 0.25))
    nose_r = J.radius("cranium")[0] * 0.17  # the leather is small: about a sixth of the skull's width
    nose = smoothstep(1.0, 0.6, np.linalg.norm(co - np.array(nose_tip), axis=1) / nose_r) * (nrm[:, 1] > 0.15)
    inner_ear = ears * smoothstep(0.1, 0.5, nrm[:, 1])
    pads = paws * (z < 0.0015)

    if b["coat"] == "points":  # Siamese: cream body, seal-brown points (mask, ears, legs, tail)
        cream, seal = srgb(0.93, 0.87, 0.76), srgb(0.24, 0.16, 0.12)
        point = np.clip(np.maximum.reduce([smoothstep(0.1, 0.8, lower_leg), tail * (0.45 + 0.55 * tail_t), ears, face]), 0, 1)
        shade = smoothstep(0.2, 0.9, nz) * 0.18  # a faintly warmer back, as real Siamese darken with age
        col = cream[None] * (1 - point[:, None]) + seal[None] * point[:, None]
        col = col * (1 - shade[:, None]) + srgb(0.80, 0.68, 0.52)[None] * shade[:, None]
        nose_col, ear_col = srgb(0.18, 0.12, 0.10), seal
    elif b["coat"] == "tabby":  # Maine Coon: brown classic tabby, cream underside and chin, pale paws
        base, dark, cream = srgb(0.47, 0.32, 0.19), srgb(0.20, 0.13, 0.08), srgb(0.86, 0.77, 0.62)
        trunk = group("spine", "pelvis", "neck", "shoulder", "thigh", "upper_arm")
        stripe = smoothstep(0.25, 0.7, np.sin(y * 95 + 5 * np.sin(z * 45 + x * 30))) * smoothstep(-0.35, 0.15, nz) * trunk
        stripe += smoothstep(0.4, 0.8, np.sin(z * 120)) * lower_leg * (1 - paws)
        stripe += smoothstep(0.2, 0.6, np.sin(tail_t * 40)) * tail + smoothstep(0.85, 0.97, tail_t) * tail
        stripe += smoothstep(0.3, 0.75, np.sin(x * 260)) * group("head") * (nz > 0.45) * (1 - face)  # forehead lines
        stripe = np.clip(stripe, 0, 1)
        light = np.clip(smoothstep(-0.25, -0.65, nz) * (1 - tail) + paws * 0.85 + chin, 0, 1)
        col = base[None] * (1 - stripe[:, None]) + dark[None] * stripe[:, None]
        col = col * (1 - light[:, None]) + cream[None] * light[:, None]
        nose_col, ear_col = srgb(0.62, 0.36, 0.30), srgb(0.85, 0.72, 0.60)
    else:  # Persian: cream, a touch warmer along the back
        cream, warm = srgb(0.96, 0.93, 0.87), srgb(0.90, 0.80, 0.66)
        shade = smoothstep(0.3, 0.95, nz) * 0.35
        col = cream[None] * (1 - shade[:, None]) + warm[None] * shade[:, None]
        nose_col, ear_col = srgb(0.88, 0.58, 0.58), srgb(0.92, 0.70, 0.68)

    for mask, c in ((inner_ear, ear_col), (nose, nose_col), (pads, srgb(0.30, 0.20, 0.20))):
        col = col * (1 - mask[:, None]) + c[None] * mask[:, None]
    set_point_colors(me, "Coat", np.clip(col, 0, 1))


def quad_sphere(name, r, cuts=5):
    """A cube subdivided and pushed onto a sphere: an all-quad eyeball, no pole triangles."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=2.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=cuts, use_grid_fill=True)
    for v in bm.verts:
        v.co = v.co.normalized() * r
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def add_eyes(body, arm, b, J, coll):
    """Eyes set into the face: a ray from the middle of the skull finds the skin, the eyeball sits half inside it."""
    me = body.data
    bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    e = b["eye"]
    c = J.at("cranium")
    d = Vector(e["dir"]).normalized()
    hit, _, _, _ = bvh.ray_cast(c + d * 0.2, -d)
    hit = hit if hit is not None else c + d * max(J.radius("cranium"))
    eyes = []
    for side, sfx in ((1, ".R"), (-1, ".L")):
        ds = Vector((d.x * side, d.y, d.z))
        centre = Vector((hit.x * side, hit.y, hit.z)) - ds * e["r"] * 0.5
        eme = quad_sphere(f"Eye_{b['name']}{sfx}", e["r"])
        # Colour: a dark round pupil, the iris, and a darker rim; +Y is where the eye looks.
        look = coords(eme)[:, 1] / e["r"]
        col = np.tile(e["iris"] * 0.35, (len(look), 1))
        col[look > 0.55] = e["iris"]
        col[look > 0.86] = srgb(0.02, 0.02, 0.02)
        set_point_colors(eme, "EyeColor", col)
        eme.materials.append(bpy.data.materials.get("Eye") or color_material("Eye", "EyeColor", 0.05, coat=1.0))
        eye = link(bpy.data.objects.new(f"Eye_{b['name']}{sfx}", eme), coll)
        rot = ds.to_track_quat("Y", "Z").to_matrix().to_4x4()
        eye.matrix_world = Matrix.Translation(centre) @ rot @ Matrix.Diagonal((*e["squash"], 1.0))
        eyes.append(eye)
    bpy.context.view_layer.update()
    for eye in eyes:  # ride on the head bone, keeping where they are
        world = eye.matrix_world.copy()
        eye.parent, eye.parent_type, eye.parent_bone = arm, "BONE", "head"
        bpy.context.view_layer.update()
        eye.matrix_world = world
    return eyes


# ===================================================================================== 8. one cat

def build_cat(b, coll):
    J = Joints(b)
    body, cage = base_mesh(f"Cat_{b['name']}", J, b, coll)
    shape(body, b, J)
    full = mesh_stats(body.data)
    arm = build_rig(f"Rig_{b['name']}", J, coll)
    unweighted = skin_to_rig(body, arm)
    keep_right_half(body)
    half = mesh_stats(body.data)
    for p in body.data.polygons:
        p.use_smooth = True
    paint_coat(body, b, J)
    body.data.materials.append(color_material(f"Coat_{b['name']}", "Coat", 0.85, sheen=0.4))
    finish_stack(body, arm)
    eyes = add_eyes(body, arm, b, J, coll)

    # Check the mirrored base mesh: what the Subdivision modifier works on.
    sub = body.modifiers["Subdivision"]
    sub.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get()
    ev = bpy.data.meshes.new_from_object(body.evaluated_get(dg))
    mirrored = mesh_stats(ev)
    dims = np.ptp(coords(ev), axis=0)
    bpy.data.meshes.remove(ev)
    sub.show_viewport = True

    arm.location.x = b["offset"]
    stats = dict(**cage, base_full=full, base_half=half, base_mirrored=mirrored, unweighted_verts=unweighted,
                 bones=len(arm.data.bones),
                 size_m=dict(width=round(float(dims[0]), 3), length_nose_to_tail_tip=round(float(dims[1]), 3),
                             height_to_ear_tip=round(float(dims[2]), 3)))
    print(f"CAT {b['name']}", json.dumps(stats), flush=True)
    return dict(body=body, rig=arm, eyes=eyes, stats=stats)


# ===================================================================================== 9. scene, renders, export

def clear_previous():
    names = [f"{p}_{b['name']}" for b in BREEDS for p in ("Cat", "Rig")] + [f"Eye_{b['name']}{s}" for b in BREEDS for s in (".L", ".R")]
    for nm in names:
        if nm in bpy.data.objects:
            bpy.data.objects.remove(bpy.data.objects[nm], do_unlink=True)


def setup_render(scene):
    scene.render.engine = "CYCLES"
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for kind in ("OPTIX", "CUDA", "HIP", "ONEAPI", "METAL"):
            try:
                prefs.compute_device_type = kind
            except TypeError:
                continue
            prefs.get_devices()
            if any(d.type == kind for d in prefs.devices):
                for d in prefs.devices:
                    d.use = d.type == kind
                scene.cycles.device = "GPU"
                break
    except Exception as err:  # CPU is fine, just slower
        print("CAT render device:", err)
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    transforms = [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items]
    scene.view_settings.view_transform = "AgX" if "AgX" in transforms else "Filmic"
    world = bpy.data.worlds.new("Studio")
    scene.world = world
    if getattr(world, "node_tree", None) is None:
        world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.55, 0.58, 0.62, 1)
    bg.inputs[1].default_value = 0.5
    floor_me = bpy.data.meshes.new("Floor")
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=6)
    bm.to_mesh(floor_me)
    bm.free()
    floor = link(bpy.data.objects.new("Floor", floor_me), scene.collection)
    fm = node_material("Floor")
    next(n for n in fm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.42, 0.44, 0.46, 1)
    floor_me.materials.append(fm)
    sun = link(bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN")), scene.collection)
    sun.data.energy, sun.data.angle = 3.0, math.radians(8)
    sun.rotation_euler = (math.radians(50), 0, math.radians(150))
    fill = link(bpy.data.objects.new("Fill", bpy.data.lights.new("Fill", "AREA")), scene.collection)
    fill.data.energy, fill.data.size = 120, 2.0
    fill.location = (-1.5, 1.6, 1.2)
    fill.rotation_euler = (Vector((0, 0, 0.15)) - fill.location).to_track_quat("-Z", "Y").to_euler()
    cam = link(bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera")), scene.collection)
    scene.camera = cam
    return [floor, sun, fill, cam], cam


def aim(cam, at, frm, lens=None, ortho=None):
    cam.location = Vector(frm)
    cam.rotation_euler = (Vector(at) - cam.location).to_track_quat("-Z", "Y").to_euler()
    if ortho:
        cam.data.type, cam.data.ortho_scale = "ORTHO", ortho
    else:
        cam.data.type, cam.data.lens = "PERSP", lens or 50


def render(scene, path, w, h):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("CAT rendered", os.path.basename(path), flush=True)


def renders(scene, cats):
    staging, cam = setup_render(scene)
    aim(cam, (0, -0.05, 0.17), (1.05, 1.45, 0.62), lens=42)
    render(scene, os.path.join(OUT, "cat_breeds.png"), 1600, 800)
    # Each cat side-on (orthographic), the others hidden.
    for c in cats:
        x = c["rig"].location.x
        for o in cats:
            for obj in (o["body"], *o["eyes"]):
                obj.hide_render = o is not c
        aim(cam, (x, -0.06, 0.2), (x + 2.0, -0.06, 0.2), ortho=0.85)
        render(scene, os.path.join(OUT, f"cat_{c['body'].name[4:].lower()}_side.png"), 1000, 620)
    for o in cats:
        for obj in (o["body"], *o["eyes"]):
            obj.hide_render = False
    # Topology: the base mesh (no subdivision) with its edges drawn on.
    wire_mat = node_material("Wire")
    next(n for n in wire_mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.02, 0.02, 0.03, 1)
    for c in cats:
        b = c["body"]
        b.modifiers["Subdivision"].show_render = False
        b.data.materials.append(wire_mat)
        wf = b.modifiers.new("Wire", "WIREFRAME")
        wf.thickness, wf.use_replace, wf.use_even_offset = 0.0006, False, True
        wf.material_offset = 1
    aim(cam, (0, -0.05, 0.17), (1.05, 1.45, 0.62), lens=42)
    render(scene, os.path.join(OUT, "cat_breeds_wire.png"), 1600, 800)
    for c in cats:
        b = c["body"]
        b.modifiers.remove(b.modifiers["Wire"])
        b.data.materials.pop(index=1)
        b.modifiers["Subdivision"].show_render = True
    for obj in staging:
        bpy.data.objects.remove(obj, do_unlink=True)


def export_glb(cat, slug):
    """One .glb per cat at the origin, with the Mirror and the viewport (level 1) Subdivision applied."""
    rig = cat["rig"]
    x = rig.location.x
    rig.location.x = 0
    bpy.context.view_layer.update()
    select_only(rig, cat["body"], *cat["eyes"], active=rig)
    path = os.path.join(OUT, f"cat-{slug}.glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_apply=True, export_yup=True,
                              export_skins=True, export_animations=False, export_materials="EXPORT")
    rig.location.x = x
    bpy.context.view_layer.update()
    print("CAT exported", os.path.basename(path), f"{os.path.getsize(path) / 1e3:.0f} kB", flush=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    if BACKGROUND:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    else:
        if bpy.context.object and bpy.context.object.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
        clear_previous()
    scene = bpy.context.scene
    scene.unit_settings.system, scene.unit_settings.scale_length = "METRIC", 1.0
    coll = bpy.data.collections.get("Cats") or bpy.data.collections.new("Cats")
    if coll.name not in scene.collection.children:
        scene.collection.children.link(coll)
    cats = [build_cat(b, coll) for b in BREEDS]
    if BACKGROUND:
        with open(os.path.join(OUT, "cat_breeds_stats.json"), "w") as f:
            json.dump({b["name"]: c["stats"] for b, c in zip(BREEDS, cats)}, f, indent=2)
        for b, c in zip(BREEDS, cats):
            export_glb(c, b["slug"])
        if "--no-render" not in ARGS:
            renders(scene, cats)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "cat_breeds.blend"))


if __name__ == "__main__":
    main()
