"""Check real, local source files against native pixel crop and final decoded WebP, not a copyright judgement."""
from argparse import ArgumentParser
from hashlib import sha256
import json
from pathlib import Path
from PIL import Image

ap = ArgumentParser(description="核对卡斯卡迪亚 13 项图片的原始字节、精确裁切及正式文件；不会上传任何素材")
ap.add_argument("ledger", type=Path, help="填好的 JSON；source_file 相对它同级目录")
ap.add_argument("--assets", type=Path, default=Path("apps/web/public/assets"))
args = ap.parse_args()
rows = json.loads(args.ledger.read_text(encoding="utf-8"))["items"]
want = {**{"ca/terrain/"+k+".webp":(512,512) for k in ("mountain","forest","prairie","wetland","river")},
        **{"ca/wildlife/"+k+".webp":(384,384) for k in ("bear","elk","salmon","hawk","fox")},
        "ca/park.webp":(1200,500),"hall/ca-card.webp":(720,540),"hall/ca-wide.webp":(1120,630)}
def require(ok, message):
    if not ok:
        raise ValueError(message)
def digest(path):
    with path.open("rb") as stream:
        return sha256(stream.read()).hexdigest()
def loaded_size(path):
    with Image.open(path) as im:
        im.load()
        return im.size
require(sorted(row["release_asset"] for row in rows)==sorted(want),"必须有13个准确且无重复的目标文件名")
root=args.ledger.resolve().parent
seen={}
for row in rows:
    asset=row["release_asset"]
    require(row.get("source_file") and row.get("source_receipt") and row.get("art_origin")=="本项目原创制作", asset+"：原图、制作来源或回执没有填齐")
    src=(root/row["source_file"]).resolve()
    require(src.is_relative_to(root) and src.is_file(),asset+"：请把原始导出放在来源记录的同级或子目录")
    if src not in seen:
        seen[src]=(loaded_size(src),digest(src))
    (sw,sh),sha=seen[src]
    require((sw,sh)==tuple(row["source_native_px"]) and sha==row["source_sha256"],asset+"：原图实测像素或 SHA 不符")
    box=row["crop_xywh"]
    require(len(box)==4 and all(type(val) is int for val in box),asset+"：非整数裁框")
    left,top,cw,ch=box
    require(min(left,top)>=0 and cw>0 and ch>0 and left+cw<=sw and top+ch<=sh,asset+"：原图裁框越界")
    final=args.assets/asset
    fw,fh=loaded_size(final)
    require(digest(final)==row["release_sha256"],asset+"：正式图 SHA 不符")
    require(cw>=fw and ch>=fh,asset+"：裁下来的原生部分小于正式文件；拒绝把缩略图放大为高清")
    minw,minh=want[asset]
    require(fw>=minw and fh>=minh,asset+"：成品低于本项最低像素")
    print(f"{asset}\t原图 {sw}×{sh}；原生裁框 {cw}×{ch}；输出 {fw}×{fh}；SHA 匹配")
print("13/13 原图、裁框、正式文件和 SHA 已对上。来源/授权、细节及可辨识度仍需独立目视和来源回执核对。")
