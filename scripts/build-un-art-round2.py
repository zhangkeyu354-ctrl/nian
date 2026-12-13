"""UNO round two. Writes only six rejected classic faces and No Mercy finals.

No font conversion. The back mark is traced from a >1000px-wide physical card;
the function icons are constructed from individually referenced straight edges.
Run after build-un-art.py if rebuilding the first-round set from scratch.
"""
from pathlib import Path
import cv2, numpy as np, json, re, hashlib, subprocess

ROOT=Path(__file__).resolve().parents[1]
REF=ROOT/'docs/uno/round2/reference'
OUT=ROOT/'apps/web/public/assets/un/cards'
COLORS={'red':'#ED1C24','yellow':'#FFDE00','green':'#00A651','blue':'#0072BC'}
OUT.mkdir(parents=True,exist_ok=True)
(REF/'rectified').mkdir(exist_ok=True)
records=[]

def rectify(name,file,quad):
    im=cv2.imread(str(REF/file));pts=np.float32(quad)
    native_width=min(np.linalg.norm(pts[1]-pts[0]),np.linalg.norm(pts[2]-pts[3]))
    assert native_width>=300,(name,native_width)
    m=cv2.getPerspectiveTransform(pts,np.float32([(0,0),(600,0),(600,900),(0,900)]))
    r=cv2.warpPerspective(im,m,(600,900))
    cv2.imwrite(str(REF/'rectified'/f'{name}.png'),r)
    records.append({'face':name,'file':file,'native_card_width_px':round(float(native_width),1),'quad':quad,'sha256':hashlib.sha256((REF/file).read_bytes()).hexdigest()})
    return r

back=rectify('back','classic-wild4-photo.jpg',[[363,499],[1730,474],[1818,2439],[507,2493]])
draw2=rectify('draw2','draw2-physical.jpg',[[242,201],[962,201],[1085,1404],[137,1413]])
wild4=rectify('wild-draw4','classic-wild4-front.jpg',[[4,4],[590,4],[590,914],[4,914]])
SOURCES={'colored-draw4':'Draw-Four-Card.jpg','draw6':'Wild-Draw-6-Card.jpg','draw10':'Wild-Draw-10-Card.jpg','discard-color':'Discard-All-Card.jpg','skip-all':'Skip-Everyone-Card.jpg','reverse-draw4':'Wild-Reverse-Draw4-Card.jpg','color-roulette':'nm-roulette-front.jpg'}
for face,file in SOURCES.items():rectify('no-mercy-'+face,file,[[2,3],[425,3],[425,672],[2,672]])

def contour_paths(mask,epsilon=1.5,min_area=30):
    contours,_=cv2.findContours(mask,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)
    ds=[]
    for c in contours:
        if cv2.contourArea(c)<min_area:continue
        pts=cv2.approxPolyDP(c,epsilon,True)[:,0,:]/3
        mids=(pts+np.roll(pts,-1,axis=0))/2
        d=f'M{mids[-1,0]:.1f},{mids[-1,1]:.1f}'
        for i,pt in enumerate(pts):
            a=pt-pts[i-1];b=pts[(i+1)%len(pts)]-pt
            cosine=np.dot(a,b)/(max(np.linalg.norm(a)*np.linalg.norm(b),.001))
            mid=mids[i]
            if cosine<.707: d+=f'L{pt[0]:.1f},{pt[1]:.1f}L{mid[0]:.1f},{mid[1]:.1f}'
            else:d+=f'Q{pt[0]:.1f},{pt[1]:.1f} {mid[0]:.1f},{mid[1]:.1f}'
        ds.append(d+'Z')
    return ''.join(ds)

arrow_img=cv2.imread(str(REF/'rectified/no-mercy-reverse-draw4.png'))
arrow_hsv=cv2.cvtColor(arrow_img,cv2.COLOR_BGR2HSV)
arrow_mask=cv2.inRange(arrow_hsv,np.array([0,0,150]),np.array([180,75,255]))
arrow_mask=cv2.morphologyEx(arrow_mask,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
arrow_roi=np.zeros_like(arrow_mask);arrow_roi[240:670,135:510]=arrow_mask[240:670,135:510]
ac,al,ast,_=cv2.connectedComponentsWithStats(arrow_roi)
arrow_ids=[i for i in range(1,ac) if ast[i,4]>500 and ast[i,0]>135 and ast[i,1]>240 and ast[i,0]+ast[i,2]<510 and ast[i,1]+ast[i,3]<670]
assert len(arrow_ids)==2,arrow_ids
reverse_arrow_path=contour_paths(np.uint8(np.isin(al,arrow_ids))*255,2.6,100)
(ROOT/'docs/uno/round2/reverse-arrow-path.json').write_text(json.dumps({'source':'Wild-Reverse-Draw4-Card.jpg','path':reverse_arrow_path},indent=2))

# Trace actual yellow ink. Keep straight vertices; never replace every vertex
# with a quadratic midpoint (that rounded away the first round's letter stems).
hsv=cv2.cvtColor(back,cv2.COLOR_BGR2HSV)
mask=cv2.inRange(hsv,np.array([17,90,90]),np.array([48,255,255]))
mask[:260]=0;mask[660:]=0
count,labels,stats,_=cv2.connectedComponentsWithStats(mask)
ids=[i for i in range(1,count) if stats[i,4]>800]
logo_path=contour_paths(np.uint8(np.isin(labels,ids))*255,1.7,100)
(ROOT/'docs/uno/round2/back-letter-path.json').write_text(json.dumps({'source':'classic-wild4-photo.jpg','path':logo_path},indent=2))

def border(bg='#1A1A1A',nm=False):
    return f'<rect width="200" height="300" rx="16" fill="{"#1A1A1A" if nm else "white"}"/><rect x="10" y="10" width="180" height="280" rx="9" fill="{bg}"/>'
def oval(stroke='white',fill='none'):
    return f'<ellipse cx="100" cy="150" rx="73" ry="130" transform="rotate(30 100 150)" fill="{fill}" stroke="{stroke}" stroke-width="5"/>'
def tile(x,y,w,h,color='white',angle=0):
    return f'<g transform="rotate({angle} {x+w/2} {y+h/2})"><rect x="{x+2}" y="{y+4}" width="{w}" height="{h}" rx="3" fill="#111"/><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="{color}" stroke="#111" stroke-width="2.6"/></g>'

# Individually drawn corner lettering, measured against the large front photos.
# 42-unit width leaves the whole mark in the 56-unit exposed hand strip.
P='M2 30H14V18H27V30H39V43H27V55H14V43H2Z'
N2='M45 27C45 10 55 2 70 2 87 2 96 11 96 26 96 39 89 47 76 57L64 68H97V83H44V70C44 61 51 53 63 43L76 32C82 26 80 18 73 18 66 18 64 22 64 29Z'
N4='M72 3H91V48H101V64H91V83H72V64H41V48ZM72 25L56 48H72Z'
N6='M89 9L81 23C65 15 57 27 55 39 62 34 67 33 73 33 90 33 99 43 99 59 99 76 88 86 71 86 47 86 39 71 39 48 39 18 55 -1 76 2ZM71 49C62 49 58 53 58 60S62 71 70 71 81 67 81 60 78 49 71 49Z'
N10='M47 22L63 3H77V83H59V27L47 33ZM109 2C88 2 83 17 83 43S88 85 109 85 135 69 135 43 130 2 109 2ZM109 19C116 19 117 29 117 43S116 68 109 68 101 58 101 43 102 19 109 19Z'
def index(n,outlined=False,width_target=42,x=11,y=21):
    digit={2:N2,4:N4,6:N6,10:N10}[n]
    width=135 if n==10 else 101 if n==4 else 99
    scale=width_target/width
    # Outline-only black +4 is the current classic Wild Draw Four printing.
    paint='fill="white" stroke="#111" stroke-width="6" paint-order="stroke fill" stroke-linejoin="round"'
    if outlined:
        scale=40/width
        return f'<g transform="translate({x} {y}) scale({scale:.4f})" fill-rule="evenodd" stroke-linejoin="round" paint-order="stroke fill"><path d="{P+digit}" fill="#111" stroke="#111" stroke-width="18"/><path d="{P+digit}" fill="#111" stroke="white" stroke-width="13"/></g>'
    return f'<g transform="translate({x} {y}) scale({scale:.4f})" {paint}><path d="{P+digit}" fill-rule="evenodd"/></g>'
def corners(body):return body+f'<g transform="translate(200 300) rotate(180)">{body}</g>'
def aid(color):
    shapes={'red':'<circle cx="30" cy="76" r="7"/>','yellow':'<path d="M30 67L39 76 30 85 21 76Z"/>','green':'<path d="M30 67L39 84H21Z"/>','blue':'<rect x="23" y="69" width="14" height="14"/>'}
    return f'<g class="colorblind-mark" fill="white" stroke="#111" stroke-width="1.2">{shapes[color]}</g>'
def svg(title,body):return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" role="img"><title>{title}</title>{body}</svg>'
def write(name,body):
    text=svg(name,body)
    assert len(text.encode())<6000,(name,len(text))
    (OUT/name).write_text(text,encoding='utf8')

# No call to the round-one generator: the 49 accepted classic SVGs stay byte-identical.
for color,bg in COLORS.items():
    body=border(bg)+oval()+tile(92,96,44,75)+tile(63,133,44,75)+corners(index(2))+aid(color)
    write(f'{color}-draw2.svg',body)

old=subprocess.check_output(['git','show','542c061b:apps/web/public/assets/un/cards/wild-draw4.svg'],cwd=ROOT).decode()
# Preserve the already integrated centre illustration; replace the two tiny indices.
middle=old[old.index('<rect width='):old.index('<g fill="white" stroke="#111" stroke-width=".8"')]
write('wild-draw4.svg',middle+corners(index(4,True)))
mark='<use href="#un-r2-logo"/>'
back_body=border()+ '<ellipse cx="100" cy="150" rx="81" ry="122" transform="rotate(30 100 150)" fill="#ED1C24"/>'
back_body+=f'<defs><path id="un-r2-logo" d="{logo_path}" fill-rule="evenodd"/></defs><g stroke-linejoin="round" paint-order="stroke fill"><g transform="translate(-3 5)" fill="#111" stroke="white" stroke-width="5.4">{mark}</g><g fill="#FFDE00" stroke="#111" stroke-width="1.8">{mark}</g></g>'
write('back.svg',back_body)

def white_tiles4():return ''.join(tile(*t) for t in [(122,82,39,61),(74,104,39,61),(48,147,39,61),(95,126,39,61)])
def back_tile(x,y,w,h):
    return tile(x,y,w,h,'#111')+f'<rect x="{x+3}" y="{y+3}" width="{w-6}" height="{h-6}" rx="2" fill="none" stroke="white" stroke-width="1.6"/><ellipse cx="{x+w/2}" cy="{y+h/2}" rx="{w*.25}" ry="{h*.40}" transform="rotate(30 {x+w/2} {y+h/2})" fill="white"/>'
def draw_six():
    positions=[(99,57,45,70,'blue'),(128,82,43,71,'red'),(67,83,44,70,'yellow'),(99,140,44,70,'green'),(35,132,44,71,'red'),(66,165,45,70,'blue')]
    return ''.join(tile(x,y,w,h,COLORS[c]) for x,y,w,h,c in positions)
def draw_ten():
    positions=[(108,43,43,66,'yellow'),(56,66,43,66,'blue'),(133,69,41,65,'green')]
    s=''.join(tile(x,y,w,h,COLORS[c]) for x,y,w,h,c in positions)
    s+=tile(29,114,41,65,COLORS['yellow'])+back_tile(84,88,40,64)
    s+=tile(56,141,43,67,COLORS['green'])+tile(107,119,44,66,COLORS['blue'])+tile(132,144,43,65,COLORS['red'])
    return s+tile(29,189,41,66,COLORS['red'])+back_tile(85,186,43,65)
def fan_cards(x,y,scale=1):
    return f'<g transform="translate({x} {y}) scale({scale})">'+''.join(f'<g transform="rotate({a} 16.5 52)">'+tile(0,0,33,52)+'</g>' for a in [-28,-10,10,28])+'</g>'
def discard():
    s=fan_cards(107,100,1)
    s+='<path d="M147 154Q144 176 120 190L127 192 108 203 111 182 116 186Q137 174 141 156Z" fill="#111"/>'
    for y in [240,236,232,228]:s+=f'<path d="M46 {y}L96 {y+2} 104 {y-25} 56 {y-27}Z" fill="white" stroke="#111" stroke-width="1.5"/>'
    return s
def skip_all():
    return '<path d="M143 140A52 52 0 1 0 134 192L124 181A38 38 0 1 1 130 140H117L143 167 166 140Z" fill="white" stroke="#111" stroke-width="2.6" stroke-linejoin="round"/>'
def reverse_four():
    s=''.join(tile(x,y,w,h,COLORS[c]) for x,y,w,h,c in [(126,70,38,62,'yellow'),(88,91,38,62,'blue'),(54,171,38,62,'green'),(104,148,38,62,'red')])
    return s+reverse_arrows()
def reverse_arrows():
    return f'<path d="{reverse_arrow_path}" fill="white" stroke="#111" stroke-width="3" stroke-linejoin="round"/>'
roulette_img=cv2.imread(str(REF/'rectified/no-mercy-color-roulette.png'))
roulette_hsv=cv2.cvtColor(roulette_img,cv2.COLOR_BGR2HSV)
roulette_symbol='';roulette_data={}
for c,lo,hi in [('yellow',18,37),('blue',88,135),('red',0,12),('green',38,85)]:
    mask=cv2.inRange(roulette_hsv,np.array([lo,85,60]),np.array([hi,255,255]))
    if c=='red':mask|=cv2.inRange(roulette_hsv,np.array([170,85,60]),np.array([180,255,255]))
    roi=np.zeros_like(mask);roi[220:660,70:550]=mask[220:660,70:550]
    roi=cv2.morphologyEx(roi,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    count,labels,stats,_=cv2.connectedComponentsWithStats(roi)
    i=max(range(1,count),key=lambda i:stats[i,4]);face_mask=np.uint8(labels==i)*255
    # Only clean tiny print flecks; preserve the measured eyes and frown holes.
    ds=contour_paths(face_mask,2.2,65)
    cs,_=cv2.findContours(face_mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    outer=np.zeros_like(face_mask);cv2.drawContours(outer,cs,-1,255,-1)
    outline=contour_paths(outer,2.2,65)
    holes_mask=outer-face_mask
    hc,_=cv2.findContours(holes_mask,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE)
    solid_features=np.zeros_like(holes_mask)
    cv2.drawContours(solid_features,hc,-1,255,-1)
    holes=contour_paths(solid_features,2.2,65)
    roulette_data[c]={'outline':outline,'face_features':holes}
    roulette_symbol+=f'<path d="{outline}" fill="{COLORS[c]}" stroke="#111" stroke-width="2" stroke-linejoin="round"/><path d="{holes}" fill="#111" fill-rule="evenodd"/>'
    if c=='blue':
        # A specular white streak crosses the photographed blue frown. Replace
        # that reflection with the measured clean blue ink and black mouth arc.
        roulette_symbol+='<path d="M118 153Q135 144 151 162L148 172Q133 157 118 169Z" fill="#0072BC"/><path d="M122 162Q134 150 145 163" fill="none" stroke="#111" stroke-width="3.3" stroke-linecap="round"/>'
(ROOT/'docs/uno/round2/roulette-face-paths.json').write_text(json.dumps(roulette_data,indent=2))
def roulette():return '<use href="#nm-r2-roulette"/>'
CENTRES={'colored-draw4':white_tiles4,'draw6':draw_six,'draw10':draw_ten,'discard-color':discard,'skip-all':skip_all,'reverse-draw4':reverse_four,'color-roulette':roulette}
manifest=[]
for face,fn in CENTRES.items():
    colors=list(COLORS) if face in ['colored-draw4','discard-color','skip-all'] else [None]
    for color in colors:
        body=border(COLORS.get(color,'#1A1A1A'),True)+oval('#111' if color else 'white','none' if color else 'white')
        if face=='color-roulette':body+=f'<defs><g id="nm-r2-roulette">{roulette_symbol}</g></defs>'
        centre=fn();body+=centre
        if face in ['colored-draw4','draw6','draw10']:body+=corners(index({'colored-draw4':4,'draw6':6,'draw10':10}[face]))
        else:
            small=f'<g transform="translate(2 5) scale(.25)">{centre}</g>'
            if face=='discard-color':small=fan_cards(18,24,.45)+'<path d="M42 35H54L49 31M54 35L49 40" fill="none" stroke="#111" stroke-width="2"/>'
            if face=='reverse-draw4':small='<g transform="translate(4 5) scale(.17)">'+reverse_arrows()+'</g>'+index(4,width_target=23,x=30,y=25)
            body+=corners(small)
        if color:body+=aid(color)
        name=f'no-mercy-{face}'+(f'-{color}' if color else '')+'.svg'
        write(name,body);manifest.append({'file':name,'face':'no-mercy-'+face,'color':color,'reference':'no-mercy-'+face+'.png'})
        if color==('green' if face=='discard-color' else 'red'):write(f'no-mercy-{face}.svg',body)

(ROOT/'docs/uno/round2/reference-mapping.json').write_text(json.dumps(records,indent=2),encoding='utf8')
(ROOT/'docs/uno/round2/nomercy-manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf8')
print('Rebuilt 6 rejected classic files; wrote 16 No Mercy color/wild faces + 3 legacy-name aliases.')
