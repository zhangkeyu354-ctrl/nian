"""瞎掰王的网页素材：标题字体子集、桌面木纹、头像去杂点。

用法：python3 scripts/xb-studio/build.py <ZCOOLQingKeHuangYou-Regular.ttf>
字体从 google/fonts 的 ofl/zcoolqingkehuangyou 下载；加了新词条后重跑一次，标题才不会缺字。
需要 pip install fonttools brotli pillow numpy scipy。
"""
import glob, hashlib, json, os, re, subprocess, sys
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
OUT = os.path.join(ROOT, "apps/web/public/assets/xiabaiwang-v4")


def font(src):
    topics = open(os.path.join(ROOT, "packages/xiabaiwang/src/topics.ts"), encoding="utf8").read()
    text = "".join(re.findall(r'question"?:\s*["\'`](.*?)["\'`]', topics))
    for f in glob.glob(os.path.join(ROOT, "apps/web/src/xb/*.ts*")) + [os.path.join(ROOT, "packages/xiabaiwang/src/rules.ts")]:
        text += open(f, encoding="utf8").read()
    chars = sorted({c for c in text if ord(c) >= 32} | set(map(chr, range(32, 127))))
    subprocess.run([sys.executable, "-m", "fontTools.subset", src, "--unicodes=" + ",".join(f"{ord(c):x}" for c in chars),
                    "--flavor=woff2", "--output-file=" + os.path.join(OUT, "radio-display.woff2")], check=True)


def desk():
    """从录音室原图裁一条桌面，左右镜像拼成能横向循环的木纹。"""
    im = Image.open(os.path.join(OUT, "studio-high.webp")).convert("RGB").crop((520, 720, 1000, 850))
    a = np.asarray(im).astype(float)
    a *= a.mean() / ndimage.gaussian_filter(a.mean(2), 60)[..., None]  # 抹平台灯留下的明暗
    im = Image.fromarray(a.clip(0, 255).astype("uint8"))
    w, h = im.size
    tile = Image.new("RGB", (w * 2, h))
    tile.paste(im, (0, 0)); tile.paste(im.transpose(Image.FLIP_LEFT_RIGHT), (w, 0))
    tile.save(os.path.join(OUT, "desk.webp"), quality=78, method=6)


def hosts():
    """抠图时留在边上的小黑点放大后会露出来，只留最大的一块。"""
    for i in range(1, 11):
        p = os.path.join(OUT, f"host-{i}.webp")
        a = np.asarray(Image.open(p).convert("RGBA")).copy()
        lab, n = ndimage.label(a[..., 3] > 8)
        if n < 2:
            continue
        size = ndimage.sum_labels(np.ones_like(lab), lab, range(1, n + 1))
        a[(lab != 1 + int(np.argmax(size))) & (lab > 0)] = 0
        Image.fromarray(a).save(p, quality=88, method=6)
        print(p, n - 1)


def manifest():
    files = sorted(f for f in os.listdir(OUT) if f != "manifest.json" and f != "OFL.txt")
    data = {f: {"bytes": os.path.getsize(os.path.join(OUT, f)), "sha256": hashlib.sha256(open(os.path.join(OUT, f), "rb").read()).hexdigest()} for f in files}
    open(os.path.join(OUT, "manifest.json"), "w").write(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    hosts(); desk(); font(sys.argv[1]); manifest()
