"""Author-built vector-like sketch cover. Requires Pillow and Noto CJK; no external artwork."""
from pathlib import Path
from math import sin, cos, pi
import random

from PIL import Image, ImageDraw, ImageFont
ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "apps/web/public/assets/hall"
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
INK = "#352542"
CREAM = "#fff0cf"
PURPLE = "#926bbc"

def art(w, h):
    k = h/540
    def n(x): return int(x*k)
    def b(p): return tuple(n(x) for x in p)
    img = Image.new("RGB", (w, h), "#c5a5e3")
    d = ImageDraw.Draw(img)
    rng = random.Random(7)
    for y in range(h):
        z = y/h
        d.line((0, y,w,y), fill=(int(206-35*z),int(179-38*z),int(230-24*z)))
    for y in range(n(20), h, max(1,n(17))):
        for x in range(n(20), w, max(1,n(17))):
            d.ellipse((x-1,y-1,x+1,y+1), fill=rng.choice(["#b58ed5","#d4b5eb","#b499cd"]))
    cx = w/k * .72
    d.ellipse(b((cx-167,75,cx+166,449)), fill="#a076c7", outline="#e3c5f5",width=n(4))
    for i in range(22):
        a=i*2*pi/22
        d.line(b((cx+155*cos(a),258+170*sin(a),cx+174*cos(a),258+190*sin(a))), fill="#e7c9f4",width=n(2))
    def star(x,y,sz,col="#fff0cf"):
        d.line(b((x-sz,y,x+sz,y)), fill=col,width=max(2,n(sz//3)))
        d.line(b((x,y-sz,x,y+sz)), fill=col,width=max(2,n(sz//3)))
    def paper(x,y,angle,mode):
        im=Image.new("RGBA",(n(171),n(182)),(0,0,0,0))
        p=ImageDraw.Draw(im)
        def xy(*pts):return [tuple(n(t) for t in z) for z in pts]
        p.rounded_rectangle(b((9,15,165,177)),radius=n(11),fill="#6c4996")
        p.rounded_rectangle(b((5,7,160,166)),radius=n(10),fill="#fff5dc",outline=INK,width=n(4))
        p.line(b((19,146,145,146)), fill="#ddc0ab",width=n(2))
        if mode=="bird":
            p.ellipse(b((27,57,114,129)),fill="#98caac",outline=INK,width=n(4))
            p.polygon(xy((96,80),(131,80),(141,91),(109,104)),fill="#ef9c66",outline=INK,width=n(3))
            p.arc(b((44,72,91,111)),18,151,fill="#547c7b",width=n(5))
            p.ellipse(b((88,73,95,81)),fill=INK)
            p.line(xy((51,128),(49,138),(42,141),(56,140)), fill=INK,width=n(3))
            p.line(xy((76,128),(76,137),(70,142),(84,141)), fill=INK,width=n(3))
            p.line(xy((56,57),(64,46),(74,55),(78,45),(87,59)),fill=INK,width=n(3),joint="curve")
            p.ellipse(b((83,91,103,101)),fill="#eca6a3")
        else:
            p.arc(b((23,78,76,122)),120,270,fill=INK,width=n(4))
            p.polygon(xy((31,112),(13,104),(19,121),(12,131),(40,130)),fill="#c19cde",outline=INK,width=n(3))
            p.ellipse(b((34,62,121,132)),fill="#eb9ead",outline=INK,width=n(4))
            p.polygon(xy((111,79),(135,75),(143,93),(132,112),(113,106)),fill="#edba81",outline=INK,width=n(3))
            p.arc(b((49,74,82,106)),12,170,fill="#a65880",width=n(4))
            p.line(xy((92,92),(99,88),(104,91)), fill=INK,width=n(3))
            p.line(xy((121,95),(133,93)),fill=INK,width=n(3))
        p.line(b((29,20,47,20)),fill="#b58db0",width=n(2))
        p.line(b((29,25,40,25)),fill="#ccb1c5",width=n(2))
        if mode=="fish":
            p.rounded_rectangle(b((102,18,145,38)),radius=n(3),outline="#b55170",width=n(2),fill="#f9d7cd")
            p.text(b((108,18)),"可疑",font=ImageFont.truetype(FONT,n(12),index=2),fill="#a13e60")
        im=im.rotate(angle,expand=True,resample=Image.Resampling.BICUBIC)
        img.paste(im,(n(x),n(y)),im)
    left = max(26,w/k*.065)
    paper(cx-141,155,17,"bird")
    paper(cx-35,124,-15,"bird")
    paper(cx-48,224,0,"fish")
    # A pen, little ink flicks and paper corners, no characters borrowed from the reference.
    d.polygon([b(x) for x in [(cx+119,320),(cx+137,322),(cx+107,424),(cx+92,443),(cx+89,420)]],fill="#ffe197",outline=INK,width=n(4))
    d.polygon([b(x) for x in [(cx+119,320),(cx+137,322),(cx+132,340),(cx+113,338)]],fill="#f19da2",outline=INK,width=n(3))
    d.polygon([b(x) for x in [(cx+92,443),(cx+88,426),(cx+102,430)]],fill=INK)
    star(cx-138,114,10);star(cx+133,129,11);star(cx-140,372,12);star(cx+143,240,7)
    d.line(b((cx+144,202,cx+158,193)),fill="#f3c695",width=n(4))
    d.line(b((cx-113,420,cx-126,409)),fill="#f3c695",width=n(4))
    f=ImageFont.truetype(FONT,n(87 if w/h>1.55 else 79),index=2)
    f2=ImageFont.truetype(FONT,n(19),index=2)
    f3=ImageFont.truetype(FONT,n(16),index=2)
    d.rounded_rectangle(b((left,114,left+156,149)),radius=n(16),fill="#ffecd2",outline="#785490",width=n(2))
    d.text(b((left+13,117)),"画画派对 · 3–12 人",font=f3,fill=INK)
    for y,text,color in [(155,"画里",INK),(239,"有鬼","#9c3056")]:
        d.text(b((left+3,y+5)),text,font=f,fill="#683c8a",stroke_width=n(5),stroke_fill="#683c8a")
        d.text(b((left,y)),text,font=f,fill=color,stroke_width=n(5),stroke_fill="#fff4d9")
    d.line(b((left+1,356,left+138,348)),fill="#f5d1a1",width=n(6))
    d.text(b((left+2,378)),"画着画着，谁在装懂？",font=f2,fill="#392945")
    img=img.resize((w//2,h//2),Image.Resampling.LANCZOS) if w>1500 else img
    return img
if __name__=="__main__":
    for tag,(w,h) in {"card":(720,540),"wide":(1120,630)}.items():
        art(w*2,h*2).resize((w,h),Image.Resampling.LANCZOS).save(ASSETS / ("di-"+tag+".webp"),quality=86,method=6)
