"""Original, deterministic paper-print cover. Pillow + Noto CJK (SC face).
Run from anywhere: python scripts/make-cz-cover.py [output-directory]"""
from pathlib import Path
import random
import sys

from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "apps/web/public/assets/hall"
OUT.mkdir(parents=True, exist_ok=True)
FONT_DIR = Path("/usr/share/fonts/opentype/noto")
S = 2
PAPER = "#f3e8d0"
INK = "#17322e"
GREEN = "#244941"
RED = "#aa3f30"
RUBY = "#8f3329"
GOLD = "#c49c56"
PALE = "#e2d2ad"

def pt(*xy):
    return tuple(round(x * S) for x in xy)

def font(size, serif=True, bold=True):
    name = f"Noto{'Serif' if serif else 'Sans'}CJK-{'Bold' if bold else 'Regular'}.ttc"
    return ImageFont.truetype(str(FONT_DIR / name), round(size*S), index=2)

def line(d, points, color, width=1):
    d.line([pt(*p) for p in points], fill=color, width=round(width*S), joint="curve")

def text(d, x, y, label, size, color=INK, anchor="mm", serif=True, bold=True):
    d.text(pt(x,y), label, font=font(size, serif, bold), fill=color, anchor=anchor)

def grain(im, seed):
    rng = random.Random(seed)
    source = Image.new("L", im.size)
    source.putdata([rng.randrange(256) for _ in range(im.width*im.height)])
    source = source.filter(ImageFilter.GaussianBlur(.24))
    a = source.point(lambda v: max(0, (v-117)//7))
    im.paste("#241f16", (0,0), a)
    b = source.point(lambda v: max(0, (114-v)//10))
    im.paste("#ffefd1", (0,0), b)

def tile(w,h,face,angle,caption,is_red=False):
    layer=Image.new("RGBA",pt(w+28,h+38))
    d=ImageDraw.Draw(layer)
    x,y=12,12
    d.rounded_rectangle(pt(x+4,y+9,x+w+8,y+h+11),radius=5*S,fill="#162d27")
    d.rounded_rectangle(pt(x+1,y+4,x+w+2,y+h+6),radius=5*S,fill="#6e3928" if is_red else "#a2926d")
    d.rounded_rectangle(pt(x,y,x+w,y+h),radius=5*S,fill=RED if is_red else PAPER,outline="#742b23" if is_red else "#cfba8c",width=2*S)
    d.rounded_rectangle(pt(x+8,y+8,x+w-8,y+h-8),radius=2*S,outline="#d39c68" if is_red else "#ad956b",width=S)
    if is_red:
        for dx in range(13,round(w-12),9):
            for dy in range(16,round(h-12),9):
                if ((dx+dy)//9)%2==0:
                    d.ellipse(pt(x+dx,y+dy,x+dx+1.7,y+dy+1.7),fill="#ca684a")
        tri = [(x+w*.20,y+h*.49),(x+w*.50,y+h*.20),(x+w*.80,y+h*.49),(x+w*.50,y+h*.78),(x+w*.20,y+h*.49)]
        d.polygon([pt(*p) for p in tri[:-1]],fill=RUBY)
        line(d,tri,"#dabe90",1)
    text(d,x+w*.50,y+h*.49,face,w*(.49 if is_red else .55),PAPER if is_red else INK)
    text(d,x+w*.50,y+h*.84,caption,max(10,w*.086),PAPER if is_red else "#685b43",serif=False)
    return layer.rotate(angle,Image.Resampling.BICUBIC,expand=True)

def stamp(im,cx,cy,label):
    z=62
    block=Image.new("RGBA",pt(z+14,z+14))
    d=ImageDraw.Draw(block)
    d.rounded_rectangle(pt(7,7,z+7,z+7),radius=5*S,outline=RED,width=3*S)
    d.rounded_rectangle(pt(12,12,z+2,z+2),radius=2*S,outline="#bd7255",width=S)
    text(d,z/2+7,z/2+7,label,21,RED)
    block=block.rotate(-9,Image.Resampling.BICUBIC,expand=True)
    im.paste(block,(round(cx*S-block.width/2),round(cy*S-block.height/2)),block)

def cover(w,h,kind):
    wide=kind=="wide"
    im=Image.new("RGB",pt(w,h),PAPER)
    d=ImageDraw.Draw(im)
    split=w*(.59 if wide else .605)
    d.polygon([pt(split-25,0),pt(w,0),pt(w,h),pt(split-65,h)],fill=GREEN)
    # A deliberately offset ink pass on the print edge.
    line(d,[(split-20,0),(split-59,h)],"#b89b64",2)
    line(d,[(split-15,0),(split-54,h)],"#69816b",1)
    for x in range(round(split),w,12):
        for y in range(5,h,12):
            if (x+y)%7<5:
                d.ellipse(pt(x,y,x+1.5,y+1.5),fill="#527468")
    # Cropping guides and stationer details, kept outside the big title.
    x=62 if not wide else 92
    top=61 if not wide else 103
    line(d,[(x,top+22),(x+65,top+22)],RED,3)
    text(d,x,top,"联机桌游   /   05—06 人",14,"#725542","lm",False)
    if wide:
        text(d,x,top+129,"猜字解底",111,INK,"lm")
        text(d,x+2,top+245,"猜中藏字，揭开谜底",23,"#745445","lm",False)
        line(d,[(x,top+293),(x+365,top+293)],"#9a8564",1)
        stamp(im,x+439,top+279,"字局")
    else:
        # The two rows preserve a bold silhouette even on a two-column phone hall.
        text(d,x-3,top+113,"猜字",121,INK,"lm")
        text(d,x-1,top+244,"解底",121,INK,"lm")
        text(d,x+1,top+354,"猜中藏字，揭开谜底",19,"#745445","lm",False)
        line(d,[(x,top+390),(x+247,top+390)],"#9a8564",1)
        stamp(im,x+286,top+351,"字局")
    # One large hidden card, with two visibly subordinate clue slips.
    cx=w*(.797 if wide else .782)
    cy=h*(.52 if wide else .53)
    size=h*(.263 if wide else .287)
    for config in [(-.63,.41,"日",16,"线索"),(.60,.39,"月",-14,"线索"),(0,-.26,"？",-8,"中心字")]:
        dx,dy,label,turn,cap=config
        main=label=="？"
        art=tile(size*(1 if main else .60),size*(1.24 if main else .80),label,turn,cap,main)
        im.paste(art,(round((cx+size*dx)*S-art.width/2),round((cy+size*dy)*S-art.height/2)),art)
    grain(im,w+h)
    im.resize((w,h),Image.Resampling.LANCZOS).save(OUT/f"cz-{kind}.webp","WEBP",quality=88,method=6)

cover(720,540,"card")
cover(1120,630,"wide")
