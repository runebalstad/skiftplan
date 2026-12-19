import sys
import numpy as np
from PIL import Image
from collections import deque

src, out, *colors = sys.argv[1:]
im = np.array(Image.open(src).convert('RGBA'))
h, w = im.shape[:2]
alpha = im[..., 3].astype(float) / 255
grey = im[..., :3].mean(axis=2)
# The shape is grey on transparent/white: coverage = how "ink" a pixel is.
ink = alpha * np.clip((255 - grey) / (255 - 139), 0, 1)
mask = ink > 0.5

# 1) Separate the arcs: ignore the top and bottom bars where they join.
ys = np.where(mask.any(axis=1))[0]
top, bot = ys.min(), ys.max()
cut = int((bot - top) * 0.09)
core = mask.copy(); core[: top + cut] = False; core[bot - cut + 1:] = False

# 2) Label connected arcs by flood fill, seeded along the middle row.
label = np.zeros((h, w), np.int8)
mid = (top + bot) // 2
runs, inrun = [], False
for x in range(w):
    if core[mid, x] and not inrun: start, inrun = x, True
    if not core[mid, x] and inrun: runs.append((start, x)); inrun = False
print('arcs found on middle row:', len(runs), runs)
for i, (a, b) in enumerate(runs, start=1):
    q = deque([(mid, (a + b) // 2)]); label[mid, (a + b) // 2] = i
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and core[ny, nx] and label[ny, nx] == 0:
                label[ny, nx] = i; q.append((ny, nx))

# 3) Grow labels into the bars (and anti-aliased edges) step by step.
grow = (ink > 0.02)
for _ in range(400):
    todo = grow & (label == 0)
    if not todo.any(): break
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        shifted = np.roll(label, (dy, dx), axis=(0, 1))
        fill = todo & (shifted > 0) & (label == 0)
        label[fill] = shifted[fill]

# 4) Paint: colour per arc, keep the original edge softness as alpha.
rgb = np.array([[int(c[i:i + 2], 16) for i in (1, 3, 5)] for c in colors], np.uint8)
outim = np.zeros((h, w, 4), np.uint8)
for i in range(1, len(runs) + 1):
    sel = label == i
    outim[sel, :3] = rgb[(i - 1) % len(rgb)]
outim[..., 3] = (np.clip(ink, 0, 1) * 255).astype(np.uint8)
Image.fromarray(outim).save(out)
print('unlabelled ink pixels:', int(((ink > 0.02) & (label == 0)).sum()))
