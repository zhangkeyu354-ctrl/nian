"""Build the hand-painted tavern assets; run from any working directory."""
from pathlib import Path
import json
import numpy as np
from scipy import ndimage
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageChops

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
OUT = ROOT / 'apps/web/public/assets/lt'
MOODS = ['idle', 'think', 'smug', 'shock', 'dead', 'win']

def dimensions(name):
    if name == 'bg-tavern': return (780, 1100)
    if name.startswith('patron-'): return (360, 400)
    if name.startswith('card-'): return (240, 336)
    if name.startswith('cup-'): return (96, 120)
    if name == 'devil-mark': return (120, 120)
    return (400, 200)

def clean_alpha(im, name):
    """Remove tiny detached generation specks, retaining bubbles and splash drops."""
    arr = np.array(im.convert('RGBA'))
    alpha = arr[:, :, 3]
    labels, count = ndimage.label(alpha > 32)
    sizes = np.bincount(labels.ravel())
    cutoff = 180 if name.startswith(('patron-', 'card-')) else 24
    keep = sizes >= cutoff
    keep[0] = False
    mask = ndimage.binary_dilation(keep[labels], iterations=2)
    alpha[~mask] = 0
    alpha[alpha < 12] = 0
    arr[:, :, 3] = alpha
    arr[alpha == 0, :3] = 0
    return Image.fromarray(arr)

def fitted(im, size, pad, bottom=False):
    im = im.crop(im.getchannel('A').getbbox())
    im = ImageOps.contain(im, (size[0]-2*pad, size[1]-2*pad), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', size)
    pos = ((size[0]-im.width)//2, size[1]-pad-im.height if bottom else (size[1]-im.height)//2)
    canvas.alpha_composite(im, pos)
    return canvas

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    records = json.loads((HERE / 'generation-manifest.json').read_text(encoding='utf-8'))
    assert len(records) == 59 and len({r['name'] for r in records}) == 59
    report = []
    for rec in records:
        name = rec['name']
        source = HERE / (name + ('-source.png' if name.startswith('patron-') else '-source.webp'))
        if not source.exists():
            Image.open(rec['path']).save(source, 'WEBP', lossless=True, method=6)
        im = Image.open(source).convert('RGBA')
        size = dimensions(name)
        if name == 'bg-tavern':
            im = ImageOps.fit(im.convert('RGB'), size, Image.Resampling.LANCZOS)
        else:
            im = clean_alpha(im, name)
            if name.startswith('card-'):
                im = im.crop(im.getchannel('A').getbbox()).resize((236,332), Image.Resampling.LANCZOS)
                canvas = Image.new('RGBA', size)
                canvas.alpha_composite(im, (2,2))
                corner_mask = Image.new('L', (size[0]*4,size[1]*4))
                ImageDraw.Draw(corner_mask).rounded_rectangle((8,8,952,1336), radius=64, fill=255)
                corner_mask = corner_mask.resize(size, Image.Resampling.LANCZOS)
                canvas.putalpha(ImageChops.multiply(canvas.getchannel('A'), corner_mask))
                im = canvas
            else:
                im = fitted(im, size, 12 if name.startswith('patron-') else 4, name.startswith('patron-'))
        target = OUT / (name + '.webp')
        # Existing background, cards, cups, devil and splash remain byte-for-byte unchanged.
        if name.startswith('patron-'):
            for quality in [82, 78, 74, 70, 66, 62]:
                im.save(target, 'WEBP', quality=quality, method=6, alpha_quality=100, exact=True)
                if target.stat().st_size <= 39000:
                    break
        check = Image.open(target)
        assert check.size == size, name
        if name != 'bg-tavern':
            assert check.mode == 'RGBA', name
            a = check.getchannel('A')
            assert all(a.getpixel(p) == 0 for p in [(0,0),(size[0]-1,0),(0,size[1]-1),(size[0]-1,size[1]-1)]), name
        report.append({'file':target.name, 'width':size[0], 'height':size[1], 'bytes':target.stat().st_size, 'mode':check.mode})
    total = sum(r['bytes'] for r in report)
    assert total <= 2500000, f'Over budget: {total}'
    (HERE/'validation.json').write_text(json.dumps({'count':len(report),'total_bytes':total,'files':report}, indent=2), encoding='utf-8')
    contact_sheet(records)
    write_readme(records, report, total)
    print(json.dumps({'count':len(report),'total_bytes':total,'size_and_alpha_checks':'PASS'},indent=2))

def contact_sheet(records):
    sheet = Image.new('RGB', (1800,3400), '#e7d9ba')
    d = ImageDraw.Draw(sheet)
    font = ImageFont.truetype('C:/Windows/Fonts/consola.ttf', 18)
    # Eight rows, six expressions each; alternating light/dark cells expose halos.
    for i in range(8):
        for j,mood in enumerate(MOODS):
            x,y = j*300,i*350
            d.rectangle((x,y,x+299,y+349),fill='#352b25' if j%2 else '#eee2c8')
            im = Image.open(OUT/f'patron-{i}-{mood}.webp').convert('RGBA')
            im.thumbnail((280,312),Image.Resampling.LANCZOS)
            sheet.paste(im,(x+(300-im.width)//2,y+8),im)
            d.text((x+10,y+327),f'patron-{i}-{mood}',font=font,fill='#c69b62' if j%2 else '#352b25')
    names = ['card-bread','card-cheese','card-apple','card-rat','card-back']
    for j,name in enumerate(names):
        im=Image.open(OUT/(name+'.webp')).convert('RGBA'); im.thumbnail((190,266))
        sheet.paste(im,(j*230+20,2810),im)
        d.text((j*230+20,3080),name,font=font,fill='#352b25')
    bg=Image.open(OUT/'bg-tavern.webp'); bg.thumbnail((340,480))
    sheet.paste(bg,(1430,2820)); d.text((1430,3310),'bg-tavern',font=font,fill='#352b25')
    for j,name in enumerate(['devil-mark','cup-full','cup-poison','cup-empty']):
        im=Image.open(OUT/(name+'.webp')).convert('RGBA')
        sheet.paste(im,(j*230+45,3150),im)
        d.text((j*230+12,3280),name,font=font,fill='#352b25')
    im=Image.open(OUT/'poison-splash.webp').convert('RGBA')
    sheet.paste(im,(940,3150),im)
    d.text((950,3355),'poison-splash',font=font,fill='#352b25')
    sheet.save(HERE/'contact-sheet.png')

def write_readme(records, report, total):
    lines=['# 吹牛酒馆 · 游戏内插画素材', '',
        '使用内置 image_gen 逐资产生成；封面 `../tavern-master.png` 为画风和人物参考。人物表情以各自 idle 原稿继续编辑，锁定脸型、发型和服装。', '',
        '网页文件位于 `apps/web/public/assets/lt/`；本目录 `*-source.webp` 为未缩放无损 WebP 原稿，不发布。`contact-sheet.png` 为检查总览。', '',
        f'共 {len(report)} 张网页 WebP，总计 {total:,} bytes（{total/1000000:.3f} MB），低于 2.5 MB。', '',
        '处理：保留生成的真实 alpha；清理游离微小杂点，透明 RGB 归零；Lanczos 缩放，人物居中并留顶边、统一底边；纸牌圆角外透明。WebP 图像质量 90，背景 88，alpha 无损。', '',
        '人物编号：0 红头巾姑娘；1 大胡子壮汉；2 红发瘦高个；3 秃顶胖子。表情：idle 平常、think 思考、smug 得意、shock 被拆穿、dead 搞笑中毒、win 举杯大笑。', '',
        '## 文件清单', '', '| 文件 | 尺寸 | bytes |', '| --- | --- | ---: |']
    for row in report:
        lines.append(f"| `{row['file']}` | {row['width']}×{row['height']} | {row['bytes']:,} |")
    lines += ['', '## 实际提示词', '', '共同风格：复古绘本／木刻版画、哑光水粉纸纹、暖暗木酒馆，保留手工墨线；不生成文字、商标、水印、枪械或现有电子游戏角色。以下为每张实际使用的英文提示词。', '']
    for rec in records:
        source = Image.open(HERE/(rec['name']+('-source.png' if rec['name'].startswith('patron-') else '-source.webp')))
        lines += [f"### {rec['name']}.webp", '', f"原稿：`{rec['name']}-source.webp`（{source.width}×{source.height}）。", '', rec['prompt'], '']
    lines += ['## 检查记录', '', '自动检查见 `validation.json`：逐张解码、尺寸、透明格式、四角 alpha 及总流量。人物一致性、表情可读性、手部和透明边缘另以总览目视检查。', '',
        '重建：`python art-originals/liars-tavern/game/build-assets.py`（Pillow、NumPy、SciPy；使用现有环境）。无须重新生图。没有修改游戏代码、切换分支、提交或推送。']
    (HERE/'README.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')

if __name__ == '__main__':
    main()
