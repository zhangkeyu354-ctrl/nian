"""UNO reference rectification and reproducible path tracing. Never uses a system font."""
from pathlib import Path
import cv2, numpy as np, json
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
REF=ROOT/'docs/uno/reference'
OUT=ROOT/'apps/web/public/assets/un'
(OUT/'cards').mkdir(parents=True,exist_ok=True)
(REF/'rectified').mkdir(exist_ok=True)
QUADS={
 '1':[(48,149),(113,133),(164,199),(100,221)],
 '2':[(136,128),(199,109),(244,163),(181,188)],
 '3':[(203,102),(266,82),(310,137),(248,160)],
 '4':[(271,80),(330,56),(378,107),(316,135)],
 '5':[(105,220),(172,199),(221,265),(155,295)],
 '6':[(185,195),(249,170),(301,229),(235,259)],
 '7':[(266,169),(331,140),(383,201),(318,232)],
 '8':[(338,142),(402,116),(454,174),(390,207)],
 '9':[(161,300),(229,272),(283,338),(214,374)],
 '0':[(241,270),(310,242),(368,309),(299,338)],
 'skip':[(405,203),(469,176),(525,240),(460,269)],
 'reverse':[(218,389),(285,359),(355,443),(285,477)],
 'draw2':[(325,233),(393,207),(449,270),(380,300)],
 'wild':[(88,70),(149,49),(180,98),(120,121)],
 'wild-draw4':[(307,353),(376,323),(446,405),(373,439)],
 'back':[(228,24),(280,6),(323,53),(272,72)]}
src=cv2.imread(str(REF/'retail-grid.jpg'))
paths={}
for name,q in QUADS.items():
 matrix=cv2.getPerspectiveTransform(np.float32(q),np.float32([(0,0),(200,0),(200,300),(0,300)]))
 im=cv2.warpPerspective(src,matrix,(200,300))
 cv2.imwrite(str(REF/'rectified'/f'{name}.png'),im)
 if name not in [str(x) for x in range(10)]+['skip','reverse','draw2']:continue
 # White printed numeral inside its black contour, excluding the peripheral ellipse and corners.
 hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
 mask=cv2.inRange(hsv,np.array([0,0,160]),np.array([180,90,255]))
 roi=np.zeros_like(mask);roi[78:217,46:161]=mask[78:217,46:161]
 count,labels,stats,cents=cv2.connectedComponentsWithStats(roi)
 candidates=[i for i in range(1,count) if stats[i,cv2.CC_STAT_AREA]>400]
 if name!='reverse':candidates=[max(candidates,key=lambda i:stats[i,cv2.CC_STAT_AREA])]
 component=np.uint8(np.isin(labels,candidates))*255
 contours,hierarchy=cv2.findContours(component,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)
 # Subpixel smoothing, retaining actual traced silhouette (no font substitution).
 cmds=[]
 for contour in contours:
  if cv2.contourArea(contour)<30:continue
  pts=cv2.approxPolyDP(contour,1.6,True)[:,0,:].astype(float)
  # Quadratic midpoint contour is smooth at all joints.
  mids=(pts+np.roll(pts,-1,axis=0))/2
  d=f'M{mids[-1,0]:.1f} {mids[-1,1]:.1f}'
  for pt,mid in zip(pts,mids):d+=f'Q{pt[0]:.1f} {pt[1]:.1f} {mid[0]:.1f} {mid[1]:.1f}'
  cmds.append(d+'Z')
 paths[name]=''.join(cmds)
(ROOT/'docs/uno/traced-number-paths.json').write_text(json.dumps(paths,indent=2),encoding='utf8')
sheet=Image.new('RGB',(1000,900),'#ddd')
for i,n in enumerate([str(x) for x in range(10)]+['skip','reverse','draw2','wild','wild-draw4']):
 sheet.paste(Image.open(REF/'rectified'/f'{n}.png'),((i%5)*200,(i//5)*300))
sheet.save(REF/'rectified-sheet.jpg')
print('Rectified 16 references and traced 10 number silhouettes.')

COLORS={'red':'#ED1C24','yellow':'#FFDE00','green':'#00A651','blue':'#0072BC'}
FLIP={'pink':'#E5007E','cyan':'#00A79D','orange':'#F7941D','purple':'#7B3F98'}
SHAPES=['<circle cx="30" cy="76" r="7"/>','<path d="M30 67L39 76 30 85 21 76Z"/>','<path d="M30 67L39 84H21Z"/>','<rect x="23" y="69" width="14" height="14"/>']
def path(d):return f'<path d="{d}" fill-rule="evenodd"/>'
def cards4():
 return ''.join(f'<rect x="{x}" y="{y}" width="48" height="72" rx="5" fill="{c}" stroke="#111" stroke-width="3"/>' for x,y,c in [(57,125,COLORS['green']),(70,87,COLORS['blue']),(113,62,COLORS['yellow']),(91,111,COLORS['red'])])
def symbol(face):
 if face in paths:
  d=path(paths[face])
  if face in ['6','9']: d+='<path d="M67 212H133V221H67Z"/>'
  return d
 if face=='skip':return '<circle cx="100" cy="150" r="41" fill="none" stroke="currentColor" stroke-width="15"/><path d="M69 180L131 120" fill="none" stroke="currentColor" stroke-width="15"/>'
 if face=='reverse':return '<path d="M82 154L119 117 131 129 138 87 96 94 108 106 70 143Q57 157 72 172L80 179 96 164ZM118 146L81 183 69 171 62 213 104 206 92 194 130 157Q143 143 128 128L120 121 104 136Z"/>'
 if face=='draw2':return '<rect x="92" y="95" width="45" height="77" rx="4"/><rect x="63" y="133" width="45" height="77" rx="4"/>'
 return ''
def plus_number(n):
 # Corner +2/+4, actual traced digit silhouette scaled to match the index.
 return '<path d="M0 8H5V3H9V8H14V12H9V17H5V12H0Z"/>'+f'<g transform="translate(3 -14) scale(.20)">{path(paths[str(n)])}</g>'
def wild_oval():
 return '<g><clipPath id="w"><ellipse cx="100" cy="150" rx="73" ry="130" transform="rotate(30 100 150)"/></clipPath><g clip-path="url(#w)"><path d="M0 0H100V150H0Z" fill="#ED1C24"/><path d="M100 0H200V150H100Z" fill="#0072BC"/><path d="M0 150H100V300H0Z" fill="#FFDE00"/><path d="M100 150H200V300H100Z" fill="#00A651"/></g><ellipse cx="100" cy="150" rx="73" ry="130" transform="rotate(30 100 150)" fill="none" stroke="white" stroke-width="5"/></g>'
# UNO mark: individually drawn closed contours, never text/font or embedded raster.
box=cv2.imread(str(REF/'mattel-box.jpg'))
hsv=cv2.cvtColor(box,cv2.COLOR_BGR2HSV)
mask=cv2.inRange(hsv,np.array([19,130,150]),np.array([40,255,255]));mask[750:]=0;mask[:260]=0
cnts,_=cv2.findContours(mask,cv2.RETR_TREE,cv2.CHAIN_APPROX_SIMPLE)
cmd=[]
for c in cnts:
 if cv2.contourArea(c)<500:continue
 pts=cv2.approxPolyDP(c,2.2,True)[:,0,:].astype(float)
 pts=(pts-np.array([210,280]))*np.array([.26,.26])
 mids=(pts+np.roll(pts,-1,axis=0))/2
 d=f'M{mids[-1,0]:.1f} {mids[-1,1]:.1f}'
 for pt,mid in zip(pts,mids):d+=f'Q{pt[0]:.1f} {pt[1]:.1f} {mid[0]:.1f} {mid[1]:.1f}'
 cmd.append(d+'Z')
LOGO='<path d="'+''.join(cmd)+'" fill-rule="evenodd"/>'
def logo():
 return f'<g transform="translate(14 95) scale(.84)" stroke-linejoin="round"><g transform="translate(-3 5)" fill="#111" stroke="#fff" stroke-width="9">{LOGO}</g><g fill="#FFDE00" stroke="#111" stroke-width="3">{LOGO}</g></g>'
manifest=[]
def svg(face,color=None,draft=False):
 bg=COLORS.get(color,FLIP.get(color,'#1A1A1A'))
 content='<rect width="200" height="300" rx="16" fill="white"/><rect x="10" y="10" width="180" height="280" rx="9" fill="'+bg+'"/>'
 if face=='back':
  content+='<ellipse cx="100" cy="150" rx="81" ry="122" transform="rotate(30 100 150)" fill="#ED1C24"/>'+logo()
 elif face=='wild':
  content+=wild_oval()
  content+='<g transform="translate(9 15) scale(.17)">'+wild_oval().replace('id="w"','id="w1"').replace('url(#w)','url(#w1)')+'</g><g transform="translate(191 285) rotate(180) scale(.17)">'+wild_oval().replace('id="w"','id="w2"').replace('url(#w)','url(#w2)')+'</g>'
 elif face=='wild-draw4':
  content+='<ellipse cx="100" cy="150" rx="73" ry="130" transform="rotate(30 100 150)" fill="white"/>'+cards4()
  idx=plus_number(4)
  content+=f'<g fill="white" stroke="#111" stroke-width=".8" transform="translate(19 22)">{idx}</g><g fill="white" stroke="#111" stroke-width=".8" transform="translate(181 278) rotate(180)">{idx}</g>'
 else:
  content+='<ellipse cx="100" cy="150" rx="73" ry="130" transform="rotate(30 100 150)" fill="none" stroke="white" stroke-width="5"/>'
  g=symbol(face)
  content+=f'<defs><g id="s">{g}</g></defs><g fill="white" color="white" stroke-linejoin="round"><use href="#s" transform="translate(1.6 3)" stroke="#111" stroke-width="5"/><use href="#s" stroke="#111" stroke-width="2.8"/></g>'
  if face=='draw2':idx=plus_number(2); index=f'<g transform="translate(17 22)">{idx}</g>'
  else:
   # All corner marks fit within x17..49, safely inside 28% exposed strip (56 units).
   index='<use href="#s" transform="translate(-5 -3) scale(.32)"/>'
  content+=f'<g fill="white" color="white" stroke="#111" stroke-width="1.8" stroke-linejoin="round">{index}<g transform="translate(200 300) rotate(180)">{index}</g></g>'
  shape=SHAPES[list(COLORS).index(color)] if color in COLORS else SHAPES[list(FLIP).index(color)]
  content+=f'<g class="colorblind-mark" fill="white" stroke="#111" stroke-width="1.2">{shape}</g>'
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300" role="img"><title>'+str(color or '')+' '+face+'</title><style>.hide-colorblind .colorblind-mark{display:none}</style>'+content+'</svg>'
for color in COLORS:
 for face in [str(x) for x in range(10)]+['skip','reverse','draw2']:
  name=f'{color}-{face}.svg';data=svg(face,color);assert len(data.encode())<6000,(name,len(data));(OUT/'cards'/name).write_text(data);manifest.append(name)
for face in ['wild','wild-draw4','back']:
 name=f'{face}.svg';data=svg(face);assert len(data.encode())<6000;(OUT/'cards'/name).write_text(data);manifest.append(name)
(OUT/'drafts').mkdir(exist_ok=True)
for color in FLIP:
 for face in [str(x) for x in range(10)]+['skip','reverse','draw2']:
  (OUT/'drafts'/f'flip-{color}-{face}.svg').write_text(svg(face,color))
for face in ['colored-draw4','draw6','draw10','discard-color','skip-all','reverse-draw4','color-roulette']:
 # Explicit stage-two sketches; no invented final official artwork.
 if face=='colored-draw4':body='<rect x="18" y="18" width="164" height="264" rx="8" fill="#ED1C24"/>'+cards4()
 elif face in ['draw6','draw10']:
  body='<path d="M30 138H47V121H57V138H74V148H57V165H47V148H30Z"/>'
  body+=f'<g transform="translate(25 20) scale(.85)">{path(paths["6"])}</g>' if face=='draw6' else f'<g transform="translate(12 35) scale(.7)">{path(paths["1"])}</g><g transform="translate(76 35) scale(.7)">{path(paths["0"])}</g>'
 elif face=='discard-color':body='<rect x="48" y="103" width="50" height="78" rx="5" transform="rotate(-18 73 142)"/><rect x="93" y="103" width="50" height="78" rx="5" transform="rotate(18 118 142)"/><path d="M80 205H120V190L146 219 120 247V231H80Z"/>'
 elif face=='skip-all':body=symbol('skip')+'<circle cx="40" cy="72" r="12"/><circle cx="100" cy="55" r="12"/><circle cx="160" cy="72" r="12"/>'
 elif face=='reverse-draw4':body='<g transform="translate(10 -48) scale(.9)">'+symbol('reverse')+'</g><g transform="translate(44 130) scale(.9)">'+plus_number(4)+'</g>'
 else:body=wild_oval()+'<circle cx="100" cy="150" r="25" fill="#111"/><path d="M100 109L112 136H88Z" fill="white"/>'
 data='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><title>DRAFT '+face+'</title><rect width="200" height="300" rx="16" fill="white"/><rect x="10" y="10" width="180" height="280" rx="9" fill="#1A1A1A"/><g fill="white" color="white">'+body+'</g></svg>'
 (OUT/'drafts'/f'no-mercy-{face}.svg').write_text(data)
(ROOT/'docs/uno/card-manifest.json').write_text(json.dumps({'classic':manifest,'drafts':'52 Flip palettes + 7 No Mercy rough silhouettes; not final'},indent=2))
(OUT/'uno-burst.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><path d="M11 85L49 64 29 23 91 39 115 6 153 28 202 5 220 37 286 22 271 65 313 82 281 109 300 153 231 141 209 175 164 151 113 177 92 144 23 160 42 115Z" fill="#ED1C24" stroke="#111" stroke-width="5"/><g transform="translate(45 36) scale(.95)" fill="#FFDE00" stroke="#111" stroke-width="4">'+LOGO+'</g><path d="M273 51H290L280 109H267ZM264 119H280L277 135H261Z" fill="#FFDE00" stroke="#111" stroke-width="3"/></svg>')
(OUT/'direction-ring.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><g fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="5"><path d="M64 175A140 140 0 0 1 305 108M336 225A140 140 0 0 1 95 292"/><path d="M282 106L309 108 309 81M118 294L91 292 91 319"/></g></svg>')
# Smooth felt lighting only: no artificial grain/noise.
w,h=1200,900
yy,xx=np.mgrid[:h,:w];light=np.maximum(0,1-((xx-w*.5)/(w*.8))**2-((yy-h*.45)/(h*.9))**2)
pixels=np.stack([10+light*9,25+light*16,25+light*14],axis=-1).astype('uint8')
Image.fromarray(pixels).save(OUT/'table.webp',quality=85)
(OUT/'avatar-demo.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="50" fill="#0072BC"/><circle cx="50" cy="37" r="18" fill="#f4efe4"/><path d="M18 95V85Q18 59 50 59T82 85V95" fill="#f4efe4"/></svg>')
cover='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 540"><rect width="720" height="540" fill="#ED1C24"/><g transform="translate(48 20) scale(2.8)" fill="#FFDE00" stroke-linejoin="round"><g stroke="white" stroke-width="9">'+LOGO+'</g><g stroke="#111" stroke-width="4">'+LOGO+'</g></g>'
for x,y,angle,face,color in [(82,287,-18,'2','yellow'),(208,278,-8,'3','green'),(338,276,3,'4','blue'),(470,258,13,'wild',None)]:
 inner=svg(face,color).split('</style>',1)[1].rsplit('</svg>',1)[0]
 # Prefix defs/IDs to avoid symbol collisions between the four nested cards.
 inner=inner.replace('id="s"',f'id="s{face}"').replace('href="#s"',f'href="#s{face}"')
 cover+=f'<g transform="translate({x} {y}) rotate({angle} 100 150)"><svg width="200" height="300" viewBox="0 0 200 300">{inner}</svg></g>'
cover+='</svg>'
(OUT/'cover.svg').write_text(cover)
print('55 classic SVGs, 59 drafts, burst/ring, table WebP generated.')
