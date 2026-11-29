# Rasterise the realistic cat's body mesh into its UV space: for every texel, the bind-pose position and normal it shows.
import sys; sys.path.insert(0, ".")
from gl import load
import numpy as np
R = 1024
g, acc = load("animated")
P = acc(g["meshes"][0]["primitives"][0]["attributes"]["POSITION"]).astype(np.float64)
N = acc(g["meshes"][0]["primitives"][0]["attributes"]["NORMAL"]).astype(np.float64)
U = acc(g["meshes"][0]["primitives"][0]["attributes"]["TEXCOORD_0"]).astype(np.float64)
I = acc(g["meshes"][0]["primitives"][0]["indices"]).reshape(-1, 3)
parent = list(range(len(P)))
def find(a):
    while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
    return a
for a, b, c in I:
    for x, y in ((a, b), (b, c)):
        rx, ry = find(int(x)), find(int(y))
        if rx != ry: parent[rx] = ry
roots = {}
isl = np.array([roots.setdefault(find(int(t[0])), len(roots)) + 1 for t in I])
island = np.zeros((R, R), np.int32)
pos = np.zeros((R, R, 3)); nor = np.zeros((R, R, 3)); hit = np.zeros((R, R), bool)
uv = U * R - 0.5
for (a, b, c), k in zip(I, isl):
    A, B, C = uv[a], uv[b], uv[c]
    x0, y0 = np.floor(np.minimum(np.minimum(A, B), C)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(A, B), C)).astype(int)
    x0, y0 = max(x0 - 1, 0), max(y0 - 1, 0); x1, y1 = min(x1 + 1, R - 1), min(y1 + 1, R - 1)
    xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
    d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1])
    if abs(d) < 1e-12: continue
    w0 = ((B[1] - C[1]) * (xs - C[0]) + (C[0] - B[0]) * (ys - C[1])) / d
    w1 = ((C[1] - A[1]) * (xs - C[0]) + (A[0] - C[0]) * (ys - C[1])) / d
    w2 = 1 - w0 - w1
    m = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
    if not m.any(): continue
    W = np.stack([w0[m], w1[m], w2[m]], 1)
    pos[ys[m], xs[m]] = W @ P[[a, b, c]]
    nor[ys[m], xs[m]] = W @ N[[a, b, c]]
    hit[ys[m], xs[m]] = True
    island[ys[m], xs[m]] = k
# grow the map a few texels past the island edges so filtering never pulls in the black gutter
for _ in range(6):
    for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
        sh = np.roll(np.roll(hit, dy, 0), dx, 1); fill = sh & ~hit
        pos[fill] = np.roll(np.roll(pos, dy, 0), dx, 1)[fill]; island[fill] = np.roll(np.roll(island, dy, 0), dx, 1)[fill]; nor[fill] = np.roll(np.roll(nor, dy, 0), dx, 1)[fill]
        hit |= fill
np.savez_compressed("posmap.npz", pos=pos.astype(np.float32), nor=nor.astype(np.float32), hit=hit, island=island)
print("covered", hit.mean().round(3))
