import cv2, numpy as np
from pathlib import Path

Path(".tmp").mkdir(exist_ok=True)
c = cv2.VideoCapture("out/preview-v2.mp4")
assert c.get(cv2.CAP_PROP_FPS) == 30 and c.get(cv2.CAP_PROP_FRAME_COUNT) == 1350
a = []
keys = [36, 126, 260, 340, 425, 534, 659, 711, 757, 806, 864, 1030, 1150, 1244, 1326]
for i in range(1350):
    ok, b = c.read()
    assert ok and b.shape == (1280, 720, 3), i
    if i in keys:
        a.append(cv2.resize(b, (300, 533), interpolation=3))
    if i % 10 == 5:
        if i % 300 == 5:
            row = []
        row.append(cv2.resize(b, (143, 254), interpolation=3))
        if len(row) == 30:
            cv2.imwrite(
                ".tmp/grid" + str(i // 300) + ".jpg",
                np.vstack([np.hstack(row[k : k + 6]) for k in range(0, 30, 6)]),
            )
cv2.imwrite(
    "out/storyboard-v2.jpg",
    np.vstack([np.hstack(a[i : i + 3]) for i in range(0, 15, 3)]),
    [1, 96],
)
print("Decoded 1350 frames")
