#!/usr/bin/env python3
"""狗运当骰的网页图片：把插画从平涂底色上抠下来，院子去掉蚯蚓、拆成草皮和泥土，拼一张宽屏草地。

原图在 git 历史 1622c755 的 apps/web/public/assets/spots/（dog-*.webp、trick-*.webp、yard-strip.webp、table-bg.webp、bust/win/aila.webp）。
用法：git worktree 或 git show 取出原图到一个文件夹，然后
  python3 scripts/spots-art/build.py <原图文件夹> apps/web/public/assets/spots
需要 numpy、scipy、Pillow。
"""
import sys, glob, os
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as nd

SRC, OUT = sys.argv[1], sys.argv[2]
load = lambda n: np.asarray(Image.open(f"{SRC}/{n}.webp").convert("RGB")).astype(np.float32)


def cut(a, tol=26, hole=500, bg=None):
    """平涂底色 → 透明。边缘按「墨线压在底色上」或「白色压在底色上」反算透明度，不留一圈底色。"""
    edge = bg[None] if bg is not None else np.concatenate([a[:4].reshape(-1, 3), a[-4:].reshape(-1, 3), a[:, :4].reshape(-1, 3), a[:, -4:].reshape(-1, 3)])
    bg = np.median(edge, 0)
    dist = np.abs(a - bg).max(2)
    lab, n = nd.label(dist < tol)
    size = nd.sum_labels(np.ones_like(lab), lab, np.arange(n + 1)); size[0] = 0
    rim = np.zeros(n + 1, bool); rim[np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))] = True; rim[0] = False
    back = rim[lab] | (size[lab] >= hole)  # 狗身上围起来的小块底色（舌头、脚垫）留着
    near = nd.binary_dilation(back, iterations=3) & ~back
    dark = (a / bg).min(2)
    light = ((a - bg) / np.maximum(255 - bg, 1)).min(2)
    alpha = np.where(back, 0.0, 1.0)
    ink = near & (dark < 1) & (light <= 0)
    alpha[ink] = np.clip(1 - dark[ink], 0, 1)
    white = near & (light > 0)
    alpha[white] = np.clip(light[white] * 1.15, 0, 1)
    rgb = a.copy()
    k = alpha[..., None].clip(1e-3)
    mixed = np.clip((a - bg * (1 - k)) / k, 0, 255)
    rgb[near] = mixed[near]
    # 底色里的淡影子和飞白：当作半透明的墨
    shade = (a.mean(2) / bg.mean())
    faint = back & (shade < .93)
    alpha[faint] = (1 - shade[faint]).clip(0, 1); rgb[faint] = 20
    rgb[alpha == 0] = 0
    return Image.fromarray(np.dstack([rgb, alpha * 255]).round().astype(np.uint8), "RGBA")


def trim(im, pad=4):
    x0, y0, x1, y1 = im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
    return im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))


def save(im, name, box=None, q=84):
    if box: im.thumbnail(box, Image.LANCZOS)
    im.save(f"{OUT}/{name}.webp", quality=q, method=6)


def yard():
    """去掉蚯蚓：拿左边同一深度的泥土盖过去，边缘羽化。天空抠透明，左右镜像接成一条能无限重复的长条。"""
    a = load("yard-strip")
    h, w, _ = a.shape
    m = np.zeros((h, w), np.float32); m[252:362, 752:956] = 1
    s = np.clip(nd.gaussian_filter(m, 6) * 1.7 - .1, 0, 1)[..., None]
    a = np.clip(a * (1 - s) + np.roll(a, 555, 1) * s, 0, 255)
    sky = np.asarray(cut(a, 40, 200, np.median(a[:40].reshape(-1, 3), 0))).copy()
    sky[178:, :, :3] = a[178:]; sky[178:, :, 3] = 255
    strip = np.concatenate([sky, sky[:, ::-1]], 1)[60:]
    return Image.fromarray(strip, "RGBA").resize((1500, 255), Image.LANCZOS)


def lawn():
    """把竖幅草地拆成羽化小块随机拼成宽屏，花只点缀在四角。"""
    a = load("table-bg"); h, w, _ = a.shape
    rng = np.random.default_rng(7); W, H, P = 1600, 1000, 250
    yy, xx = np.mgrid[0:P, 0:P]; r = np.hypot(yy - P / 2, xx - P / 2) / (P / 2)
    f = np.clip((1 - r) * 2.2, 0, 1)[..., None] ** 1.5 + 1e-4
    acc = np.zeros((H + 2 * P, W + 2 * P, 3)); wt = np.zeros((H + 2 * P, W + 2 * P, 1))
    for y in range(0, H + P, 95):
        for x in range(0, W + P, 95):
            sx, sy = rng.integers(60, w - P - 60 + 1), rng.integers(150, h - P - 170)
            t = a[sy:sy + P, sx:sx + P]
            if rng.random() < .5: t = t[:, ::-1]
            acc[y:y + P, x:x + P] += t * f; wt[y:y + P, x:x + P] += f
    o = (acc / np.maximum(wt, 1e-4))[P // 2:P // 2 + H, P // 2:P // 2 + W]
    o = o + (o - nd.gaussian_filter(o, (30, 30, 0))) * .9  # 补回平均掉的笔触
    gy, gx = np.mgrid[0:260, 0:200]; g = (np.clip((1 - gx / 200) * 2.4, 0, 1) * np.clip((1 - gy / 260) * 2.4, 0, 1))[..., None]
    for fy in (0, 1):
        for fx in (0, 1):
            src = a[h - 260:, :200] if fy else a[:260, :200]
            src = src[::-1] if fy else src
            t = o[::-1] if fy else o; t = t[:, ::-1] if fx else t
            t[:260, :200] = t[:260, :200] * (1 - g) + src * g
    return Image.fromarray(np.clip(o, 0, 255).astype(np.uint8))


def ground():
    save(yard(), "yard", q=80)
    save(lawn(), "lawn", q=72)


def one(job):
    n, tol, hole, box = job
    save(trim(cut(load(n), tol, hole)), "cut-" + n, box)


def main():
    names = lambda p: [os.path.basename(f)[:-5] for f in sorted(glob.glob(f"{SRC}/{p}-*.webp"))]
    jobs = [(n, 26, 1300, (460, 380)) for n in names("dog")] + [(n, 30, 150, (360, 230)) for n in names("trick")] + [(n, 26, 500, (600, 600)) for n in ("bust", "win", "aila")]
    with Pool() as pool:
        pool.map(one, jobs)
    ground()


if __name__ == "__main__":
    main()
