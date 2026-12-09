"""Extract the Alef groove centre line from the reference mockup.

Usage: python -I trace_centerline.py <reference.jpeg> <outdir>
Writes centerline.json (ordered points from red end to green end, reference px)
and markers.json (red/green circle centres and radii, reference px).
"""
import json
import sys
from collections import deque

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

src, out = sys.argv[1], sys.argv[2]
a = np.asarray(Image.open(src).convert("RGB")).astype(int)
r, g, b = a[..., 0], a[..., 1], a[..., 2]
H, W = r.shape

# --- markers -------------------------------------------------------------
def blob(mask):
    lab, n = ndi.label(mask)
    sizes = ndi.sum(mask, lab, range(1, n + 1))
    k = int(np.argmax(sizes)) + 1
    ys, xs = np.where(lab == k)
    cy, cx = ys.mean(), xs.mean()
    rad = np.sqrt(len(xs) / np.pi)
    return float(cx), float(cy), float(rad)

roi = np.zeros_like(r, bool); roi[90:190, 480:660] = True
red = blob(roi & (r > 170) & (g < 110) & (b < 110))
green = blob(roi & (g > r) & (g > b + 20) & (r < 150))

# --- groove mask ---------------------------------------------------------
m = b < 100
m[:60] = 0; m[610:] = 0; m[:, :200] = 0; m[:, 680:] = 0
yy, xx = np.mgrid[0:H, 0:W]
for cx, cy, rad in (red, green):
    m &= (xx - cx) ** 2 + (yy - cy) ** 2 > (rad + 9) ** 2
m = ndi.binary_closing(m, iterations=2)
lab, n = ndi.label(m)
sizes = ndi.sum(m, lab, range(1, n + 1))
m = lab == (int(np.argmax(sizes)) + 1)

# --- Zhang-Suen thinning ---------------------------------------------------
def thin(img):
    img = img.copy().astype(np.uint8)
    changed = True
    while changed:
        changed = False
        for step in (0, 1):
            p = np.pad(img, 1)
            P2 = p[:-2, 1:-1]; P3 = p[:-2, 2:]; P4 = p[1:-1, 2:]; P5 = p[2:, 2:]
            P6 = p[2:, 1:-1]; P7 = p[2:, :-2]; P8 = p[1:-1, :-2]; P9 = p[:-2, :-2]
            nb = [P2, P3, P4, P5, P6, P7, P8, P9]
            B = sum(x.astype(int) for x in nb)
            seq = nb + [P2]
            A = sum(((seq[i] == 0) & (seq[i + 1] == 1)).astype(int) for i in range(8))
            if step == 0:
                c = (P2 * P4 * P6 == 0) & (P4 * P6 * P8 == 0)
            else:
                c = (P2 * P4 * P8 == 0) & (P2 * P6 * P8 == 0)
            rm = (img == 1) & (B >= 2) & (B <= 6) & (A == 1) & c
            if rm.any():
                img[rm] = 0
                changed = True
    return img.astype(bool)

sk = thin(m)
pts = set(zip(*np.where(sk)))  # (y, x)

def nbrs(p):
    y, x = p
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if (dy or dx) and (y + dy, x + dx) in pts:
                yield (y + dy, x + dx)

def bfs(start):
    prev = {start: None}
    q = deque([start]); last = start
    while q:
        p = q.popleft(); last = p
        for nb in nbrs(p):
            if nb not in prev:
                prev[nb] = p; q.append(nb)
    return prev, last

# endpoint nearest the red marker = start
start = min(pts, key=lambda p: (p[1] - red[0]) ** 2 + (p[0] - red[1]) ** 2)
prev, _ = bfs(start)
end = min(prev, key=lambda p: (p[1] - green[0]) ** 2 + (p[0] - green[1]) ** 2)
path = []
p = end
while p is not None:
    path.append((int(p[1]), int(p[0]))); p = prev[p]
path.reverse()

json.dump({"points": path}, open(f"{out}/centerline.json", "w"))
json.dump({"red": red, "green": green}, open(f"{out}/markers.json", "w"))
print("skeleton px", len(pts), "path px", len(path), "red", red, "green", green)
print("start", path[0], "end", path[-1])
