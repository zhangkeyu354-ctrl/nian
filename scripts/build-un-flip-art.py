"""Trace standard UNO Flip physical photographs; never uses font glyphs.

Only writes Flip art and its research evidence. Rebuild with Python/OpenCV/Pillow.
Photographic lighting is removed; paths retain the physical printed outlines.
"""
from pathlib import Path
import cv2, numpy as np, json, hashlib, re, fitz
from PIL import Image, ImageDraw

ROOT=Path(__file__).resolve().parents[1]
DOC=ROOT/'docs/uno/flip'; REF=DOC/'reference'; OUT=ROOT/'apps/web/public/assets/un/cards/flip'
OUT.mkdir(parents=True,exist_ok=True); (REF/'rectified').mkdir(exist_ok=True)
COLORS={'red':'#ED1C24','yellow':'#FFDE00','green':'#00A651','blue':'#0072BC','pink':'#E5007E','teal':'#00A79D','orange':'#F7941D','purple':'#7B3F98'}
mapping=[]; images={}; urls=json.loads((REF/'download-urls.json').read_text())
pdf=fitz.open(REF/'mattel-GDR44-instructions.pdf'); drawings=pdf[0].get_drawings()

def vector_path(drawing,source,target):
    """Copy the official PDF's cubic outlines into a measured photographic box."""
    sx,sy,ex,ey=source;tx,ty,ux,uy=target
    def point(p):return f'{tx+(p.x-sx)*(ux-tx)/(ex-sx):.2f},{ty+(p.y-sy)*(uy-ty)/(ey-sy):.2f}'
    result='';last=None
    for item in drawing['items']:
        kind=item[0]
        if kind in ('l','c'):
            first=item[1]
            if last is None or abs(last.x-first.x)+abs(last.y-first.y)>.0001:
                if result:result+='Z'
                result+='M'+point(first)
            if kind=='l':result+='L'+point(item[2]);last=item[2]
            else:result+='C'+' '.join(point(p) for p in item[2:]);last=item[4]
        elif kind=='re':
            r=item[1];result+='M'+point(r.tl)+'L'+point(r.tr)+'L'+point(r.br)+'L'+point(r.bl)+'Z';last=None
        else:raise ValueError(kind)
    return result+'Z'

def crop(file,cell,grid):
    im=cv2.imread(str(REF/(file+'.jpg'))); height,width=im.shape[:2]
    small=cv2.resize(im,(1200,900)); gx,gy=grid; col,row=cell
    # Grid cells only isolate a card. Border pixels determine its actual quad.
    if gx==6: xs=[35,250,435,615,775,955,1170]; ys=[7,300,587,892]
    elif gx==4: xs=[45,328,610,888,1150];ys=[35,441,850]
    else: xs=[290,600,900];ys=[10,435,880]
    x0,x1=xs[col],xs[col+1];y0,y1=ys[row],ys[row+1]
    if gx==6 and row<2:y1+=35
    tile=small[y0:y1,x0:x1]; b,g,r=cv2.split(tile);hsv=cv2.cvtColor(tile,cv2.COLOR_BGR2HSV)
    colored='wild' not in file
    if colored:
        mask=cv2.inRange(hsv,np.array([0,135,70]),np.array([180,255,255]))
        mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,np.ones((9,9),np.uint8))
    elif file.startswith('light'):
        mask=np.uint8((b.astype(float)>r.astype(float)*.98)&(hsv[:,:,1]<110)&(hsv[:,:,2]>130))*255
    else:
        mask=np.uint8((b.astype(float)>r.astype(float)*1.04)&(hsv[:,:,2]<145))*255
    cs,_=cv2.findContours(mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    c=max(cs,key=cv2.contourArea); assert cv2.contourArea(c)>8000,(file,cell)
    center,size,angle=cv2.minAreaRect(c)
    if colored:
        # The saturated color field is inset 13/200 horizontally, 13/300 vertically.
        w,h=size
        if w<h:size=(w*200/174,h*300/274)
        else:size=(w*300/274,h*200/174)
    box=cv2.boxPoints((center,size,angle));box+=np.float32([x0,y0])
    # Order clockwise TL TR BR BL.
    s=box.sum(axis=1);diff=np.diff(box,axis=1)[:,0]
    quad=np.float32([box[np.argmin(s)],box[np.argmin(diff)],box[np.argmax(s)],box[np.argmax(diff)]])
    overrides={
        ('dark-numbers-pink',(4,0)):[[796,32],[957,35],[970,283],[806,288]],
        ('dark-numbers-purple',(4,0)):[[803,58],[954,63],[961,295],[807,297]],
        ('light-wild-draw2',(0,0)):[[312,55],[542,48],[553,412],[315,419]],
    }
    if (file,cell) in overrides:quad=np.float32(overrides[(file,cell)])
    quad*=width/1200
    native=min(np.linalg.norm(quad[1]-quad[0]),np.linalg.norm(quad[2]-quad[3]));assert native>=300,(file,cell,native)
    matrix=cv2.getPerspectiveTransform(quad,np.float32([[0,0],[600,0],[600,900],[0,900]]))
    return cv2.warpPerspective(im,matrix,(600,900)),quad.tolist(),float(native)

def add(key,file,cell,grid):
    im,quad,native=crop(file,cell,grid);images[key]=im
    cv2.imwrite(str(REF/'rectified'/f'{key}.jpg'),im,[cv2.IMWRITE_JPEG_QUALITY,92])
    mapping.append({'card':key,'source':file+'.jpg','source_url':urls[file+'.jpg'],'native_card_width_px':round(native,1),'quad':quad,'sha256':hashlib.sha256((REF/(file+'.jpg')).read_bytes()).hexdigest()})

for side,colors in [('light',['red','yellow','green','blue']),('dark',['pink','teal','orange','purple'])]:
    for color in colors:
        for n in range(1,10):add(f'{side}-{color}-{n}',f'{side}-numbers-{color}',(((n-1)%3)*2+(1 if (color=='red' and n==8) else 0),(n-1)//3),(6,3))

orders={'light-draw1':['blue','red','green','yellow'],'light-reverse':['blue','red','green','yellow'],'light-skip':['blue','red','yellow','green'],'light-flip':['blue','red','green','yellow'],'dark-draw5':['orange','teal','purple','pink'],'dark-reverse':['purple','teal','pink','orange'],'dark-skip-everyone':['orange','purple','teal','pink'],'dark-flip':['purple','teal','orange','pink']}
for kind,order in orders.items():
    side,face=kind.split('-',1)
    for i,color in enumerate(order):add(f'{side}-{color}-{face}',kind,(i,0),(4,2))
for kind in ['light-wild','light-wild-draw2','dark-wild','dark-wild-draw-color']:add(kind,kind,(0,0),(2,2))
(DOC/'reference-mapping.json').write_text(json.dumps(mapping,indent=2)+'\n')

def path(mask,eps=1.8,min_area=45):
    cs,_=cv2.findContours(mask,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE);ds=[]
    for c in cs:
        if cv2.contourArea(c)<min_area:continue
        pts=cv2.approxPolyDP(c,eps,True)[:,0,:]/3
        # Quadratic midpoint smoothing only at gentle turns, preserving arrow tips.
        mids=(pts+np.roll(pts,-1,axis=0))/2;d=f'M{mids[-1,0]:.1f},{mids[-1,1]:.1f}'
        for i,pt in enumerate(pts):
            a=pt-pts[i-1];b=pts[(i+1)%len(pts)]-pt
            dot=np.dot(a,b)/max(np.linalg.norm(a)*np.linalg.norm(b),.001);m=mids[i]
            d+=(f'L{pt[0]:.1f},{pt[1]:.1f}L{m[0]:.1f},{m[1]:.1f}' if dot<.72 else f'Q{pt[0]:.1f},{pt[1]:.1f} {m[0]:.1f},{m[1]:.1f}')
        ds.append(d+'Z')
    return ''.join(ds)

def ink(im,side,roi):
    hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV);x0,y0,x1,y1=roi
    mask=cv2.inRange(hsv,np.array([0,0,145]),np.array([180,100,255])) if side=='light' else np.uint8(((hsv[:,:,2]<130)&(hsv[:,:,1]<170))|((hsv[:,:,1]<100)&(hsv[:,:,2]<190)))*255
    cut=np.zeros_like(mask);cut[y0:y1,x0:x1]=mask[y0:y1,x0:x1]
    count,labels,stats,_=cv2.connectedComponentsWithStats(cut)
    good=[i for i in range(1,count) if stats[i,4]>85 and stats[i,0]>x0+1 and stats[i,1]>y0+1 and stats[i,0]+stats[i,2]<x1-1 and stats[i,1]+stats[i,3]<y1-1]
    result=np.uint8(np.isin(labels,good))*255
    return cv2.morphologyEx(result,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))

def symbol(side,face):
    color='blue' if side=='light' else ('teal' if face=='3' else 'pink')
    key=f'{side}-{color}-{face}';im=images[key]
    mask=ink(im,side,(95,220,510,675))
    cv2.imwrite(str(REF/'rectified'/f'mask-{side}-{face}.png'),mask)
    assert np.count_nonzero(mask)>1200,(side,face)
    return path(mask,2.5,180)

# Physical letter placement, exact cubic glyph shapes from Mattel's vector PDF.
uno_draw=next(d for d in drawings if d['fill'] and .8<d['fill'][0]<.9 and 180<d['rect'].x0<181 and d['rect'].y0<60)
uno_path=vector_path(uno_draw,list(uno_draw['rect']),(123,12,188,38))
flip_draw=[]
for d in drawings:
    r=d['rect']
    if d['fill']==(1.,1.,1.) and r.x0>225 and r.x1<342 and r.y0>127 and r.y1<164:
        if not any(abs(r.x0-e['rect'].x0)<.3 and abs(r.y0-e['rect'].y0)<.3 for e in flip_draw):flip_draw.append(d)
flip_path=''.join(vector_path(d,(226,127,342,163),(135,39,187,54)) for d in flip_draw[:8])
brand_svg=f'<defs><path id="b" d="{uno_path}" fill="#D9E021"/></defs><use href="#b" stroke="#111" stroke-width="3.2" transform="translate(-.7 1)"/><use href="#b" stroke="white" stroke-width="1.7"/><use href="#b" stroke="#111" stroke-width=".5"/><path d="{flip_path}" fill="white" stroke="#111" stroke-width="2" paint-order="stroke" fill-rule="evenodd"/>'

def aid(color):
    sh={'red':'<circle cx="26" cy="69" r="6"/>','yellow':'<path d="M26 61L34 69 26 77 18 69Z"/>','green':'<path d="M26 61L34 76H18Z"/>','blue':'<path d="M20 63H32V75H20Z"/>','pink':'<path d="M26 76L18 68C12 60 23 57 26 63 29 57 40 60 34 68Z"/>','teal':'<path d="M26 60L29 66 36 67 31 72 32 79 26 75 20 79 21 72 16 67 23 66Z"/>','orange':'<path d="M22 61H30L35 69 30 77H22L17 69Z"/>','purple':'<path d="M23 60H29V66H35V72H29V78H23V72H17V66H23Z"/>'}[color]
    return f'<g class="colorblind-mark" fill="white" stroke="#111" stroke-width="1.1">{sh}</g>'

def bounds(d):
    nums=np.array([float(n) for n in re.findall(r'-?\d+(?:\.\d+)?',d)]).reshape(-1,2)
    return nums.min(axis=0),nums.max(axis=0)

def placement(side,color,face,d):
    """Fit common clean contours to each individual physical card, not a shop grid."""
    im=images[f'{side}-{color}-{face}'];mask=ink(im,side,(75,195,530,690))
    ys,xs=np.where(mask)
    assert len(xs)>1200,(side,color,face)
    low,high=bounds(d);target_low=np.array([xs.min(),ys.min()])/3;target_high=np.array([xs.max(),ys.max()])/3
    scale=(target_high-target_low)/(high-low);offset=target_low-low*scale
    return f'translate({offset[0]:.3f} {offset[1]:.3f}) scale({scale[0]:.4f} {scale[1]:.4f})'

def measured_oval(side,key):
    im=images[key];h=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
    mask=cv2.inRange(h,np.array([0,0,145]),np.array([180,110,255])) if side=='light' else np.uint8(((h[:,:,2]<130)&(h[:,:,1]<170))|((h[:,:,1]<100)&(h[:,:,2]<190)))*255
    mask=cv2.morphologyEx(mask,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    n,labels,stats,_=cv2.connectedComponentsWithStats(mask);i=1+np.argmax(stats[1:,4]);mask=labels==i
    y,x=np.indices(mask.shape);a=np.deg2rad(31);xx=(x/3-98)*np.cos(a)+(y/3-153)*np.sin(a);yy=-(x/3-98)*np.sin(a)+(y/3-153)*np.cos(a)
    radius=(xx/69)**2+(yy/128)**2
    ys,xs=np.where(mask&(np.abs(radius-1)<.25)&(x>55)&(x<545)&(y>180)&(y<815))
    (cx,cy),(w,h),angle=cv2.fitEllipse(np.float32(np.column_stack((xs,ys))).reshape(-1,1,2))
    cx/=3;cy/=3;rx=w/6;ry=h/6
    assert 85<cx<112 and 130<cy<170 and 58<rx<82 and 110<ry<145 and 20<angle<42,(key,cx,cy,rx,ry,angle)
    color='white' if side=='light' else '#1A1A1A'
    return f'<ellipse cx="{cx:.2f}" cy="{cy:.2f}" rx="{rx:.2f}" ry="{ry:.2f}" transform="rotate({angle:.2f} {cx:.2f} {cy:.2f})" fill="none" stroke="{color}" stroke-width="7.5"/>'

def corners(symbol_id,d,side,key=None):
    low,hi=bounds(d);size=hi-low
    scale=min(27/size[0],37/size[1]);tx=16-low[0]*scale;ty=21-low[1]*scale
    body=f'<use class="flip-corner-index" href="#{symbol_id}" transform="translate({tx:.2f} {ty:.2f}) scale({scale:.4f})"/>'
    foot=f'<g transform="translate(200 300) rotate(180)">{body}</g>'
    if key:
        mask=ink(images[key],side,(340,630,580,865));ys,xs=np.where(mask)
        if len(xs)>80:
            target_low=np.array([xs.min(),ys.min()])/3;target_high=np.array([xs.max(),ys.max()])/3
            sc=(target_high-target_low)/size;off=target_high+low*sc
            foot=f'<use href="#{symbol_id}" transform="translate({off[0]:.2f} {off[1]:.2f}) scale({-sc[0]:.4f} {-sc[1]:.4f})"/>'
    return body+foot

def frame(side,color):
    outer='white' if side=='light' else '#1A1A1A'
    return f'<rect width="200" height="300" rx="13" fill="{outer}"/><rect x="13" y="13" width="174" height="274" rx="18" fill="{color}"/>'

def oval(side):return f'<ellipse cx="98" cy="153" rx="69" ry="128" transform="rotate(31 98 153)" fill="none" stroke="{"white" if side=="light" else "#1A1A1A"}" stroke-width="7.5"/>'

def logo(side):
    bg='white' if side=='light' else '#1A1A1A'
    return f'<path d="M116 11H190V58H133V43H116Z" fill="{bg}"/>'+brand_svg

symbols={}
for side,faces in [('light',[str(n) for n in range(1,10)]+['draw1','reverse','skip','flip']),('dark',[str(n) for n in range(1,10)]+['draw5','reverse','skip-everyone','flip'])]:
    for face in faces:symbols[(side,face)]=symbol(side,face)

def colored(side,color,face):
    d=symbols[(side,face)];fill='white' if side=='light' else '#1A1A1A';stroke='#1A1A1A' if side=='light' else 'white'
    defs=f'<defs><filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="-1.3" dy="2" stdDeviation="0" flood-color="#1A1A1A"/></filter><path id="p" d="{d}" fill-rule="evenodd"/><g id="s" fill="{fill}" stroke="{stroke}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"><use href="#p"/></g><g id="i" fill="{fill}" stroke="{stroke}" stroke-width="6" stroke-linejoin="round" paint-order="stroke"><use href="#p"/></g></defs>'
    paint=COLORS[color]
    if side=='dark':
        edge,center={'pink':('#B22580','#F00899'),'teal':('#008CC0','#00C4D7'),'orange':('#F4784D','#FFCD44'),'purple':('#56349C','#A83DD0')}[color]
        defs+=f'<defs><radialGradient id="g" cx="52%" cy="49%" r="67%"><stop stop-color="{center}"/><stop offset="1" stop-color="{edge}"/></radialGradient></defs>';paint='url(#g)'
    transform=placement(side,color,face,d)
    # A stronger white keyline is present on the physical dark-side printing.
    if side=='dark':defs=defs.replace('stroke-width="2.4"','stroke-width="4"')
    center=f'<g transform="{transform}">'+('<use href="#s" filter="url(#sh)"/>' if side=='light' else '<use href="#s"/>')+'</g>'
    return defs+frame(side,paint)+measured_oval(side,f'{side}-{color}-{face}')+center+corners('i',d,side,f'{side}-{color}-{face}')+logo(side)+aid(color)

def rainbow(side,small=False):
    colors=['red','blue','yellow','green'] if side=='light' else ['teal','orange','pink','purple']
    # The four printed quadrants meet on a slant, not vertical screen quarters.
    chunks=['M0 0H168L100 151H0Z','M168 0H200V151H100Z','M0 151H100L35 300H0Z','M100 151H200V300H35Z']
    bg='white' if side=='light' else '#1A1A1A'
    gradients=''
    if side=='dark':
        centers=[(65,110),(147,114),(63,218),(132,212)]
        tones=[('#00C1DA','#0080B6'),('#FFD349','#F57750'),('#F600A6','#B42BA2'),('#A139CE','#60349A')]
        for i,((x,y),(center,edge)) in enumerate(zip(centers,tones)):
            gradients+=f'<radialGradient id="q{i}" gradientUnits="userSpaceOnUse" cx="{x}" cy="{y}" r="107"><stop stop-color="{center}"/><stop offset="1" stop-color="{edge}"/></radialGradient>'
    return ('<defs>'+gradients+'</defs>' if gradients and not small else '')+'<g clip-path="url(#o)">'+''.join(f'<path d="{d}" fill="{COLORS[c] if side=="light" else f"url(#q{i})"}"/>' for i,(c,d) in enumerate(zip(colors,chunks)))+'</g>'+oval(side)

def wild(side,face):
    defs='<defs><clipPath id="o"><ellipse cx="98" cy="153" rx="69" ry="128" transform="rotate(31 98 153)"/></clipPath></defs>'
    body=frame(side,'#1A1A1A' if side=='light' else 'white')+rainbow(side)
    if face=='wild':
        # Corner uses the same printed quadrant shape, flipped at the foot.
        mini='<g class="flip-wild-index" transform="translate(8 19) scale(.18)">'+rainbow(side,True)+'</g>'
        # The lower marker keeps its physical print size; only the hand index is adapted.
        foot='<g transform="translate(200 300) rotate(180)"><g transform="translate(21 20) scale(.21)">'+rainbow(side,True)+'</g></g>'
        body+=mini+foot
    else:
        im=images[f'{side}-{face}'];mask=ink(im,side,(90,195,515,680));d=path(mask,1.9,50)
        assert len(d)>100,(side,face)
        if side=='dark':
            candidates=[a for a in drawings if a['fill'] and a['fill'][0]<.15 and 157<a['rect'].x0<158 and 1378<a['rect'].y0<1380 and a['rect'].width>13 and len(a['items'])==110]
            official=candidates[-1];lo,hi=bounds(d)
            d=vector_path(official,list(official['rect']),(lo[0],lo[1],hi[0],hi[1]))
        fill='white' if side=='light' else '#1A1A1A';stroke='#1A1A1A' if side=='light' else 'white'
        defs=defs[:-7]+f'<path id="s" d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="2.4" paint-order="stroke" fill-rule="evenodd"/></defs>'
        body+='<use href="#s"/>'+corners('s',d,side,f'{side}-{face}')
    return defs+body+logo(side)

manifest=[]
for row in mapping:
    key=row['card'];parts=key.split('-');side=parts[0]
    if parts[1]=='wild':color=None;face='-'.join(parts[1:]);body=wild(side,face)
    else:color=parts[1];face='-'.join(parts[2:]);body=colored(side,color,face)
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" role="img"><title>{key}</title>{body}</svg>'
    # Round traced path coordinates to half a source pixel at card scale.
    svg=re.sub(r'd="([^"]+)"',lambda m:'d="'+re.sub(r'-?\d+\.\d+',lambda n:format(round(float(n[0]),1),'g'),m[1])+'"',svg)
    (OUT/(key+'.svg')).write_text(svg)
    manifest.append({'file':key+'.svg','side':side,'color':color,'face':face,'bytes':len(svg.encode())})
import subprocess
subprocess.run(['npx.cmd','--yes','--package=svgo@4.1.0','svgo','-f',str(OUT),'--multipass','--precision','1','--quiet'],check=True)
for row in manifest:
    row['bytes']=(OUT/row['file']).stat().st_size
    assert row['bytes']<6000,row
(DOC/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
sheet=Image.new('RGB',(1600,((len(mapping)+11)//12)*170),'#ddd');draw=ImageDraw.Draw(sheet)
for i,row in enumerate(mapping):
    im=Image.open(REF/'rectified'/(row['card']+'.jpg'));im.thumbnail((96,144));x=(i%12)*133;y=(i//12)*170;sheet.paste(im,(x,y));draw.text((x,y+145),row['card'],fill='black')
sheet.save(DOC/'rectification-check.jpg')
print('Written',len(manifest),'cards; max bytes',max(x['bytes'] for x in manifest),'min native width',min(x['native_card_width_px'] for x in mapping))
