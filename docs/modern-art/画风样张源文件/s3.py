import sys,io,math; from eng import *
from PIL import Image
def rast(body):
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="2400" viewBox="0 0 480 600"><defs><linearGradient id="v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".95"/></linearGradient><linearGradient id="u" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-opacity="0"/><stop offset="1" stop-opacity=".9"/></linearGradient><linearGradient id="h" x1="0" y1="0" x2="1" y2="0"><stop offset=".35" stop-opacity="0"/><stop offset="1" stop-opacity=".85"/></linearGradient><radialGradient id="o" cx=".35" cy=".3" r=".8"><stop offset=".3" stop-opacity="0"/><stop offset="1" stop-opacity=".9"/></radialGradient></defs>{body}</svg>'
    import cairosvg; b=cairosvg.svg2png(bytestring=svg.encode());return np.array(Image.open(io.BytesIO(b)).convert('RGBA'))[...,3].astype(np.float32)/255
def ht(t,ang,per=17):
    h,w=t.shape;y,x=np.mgrid[0:h,0:w].astype(np.float32);a=math.radians(ang);u=(x*math.cos(a)+y*math.sin(a))*np.pi/per;v=(-x*math.sin(a)+y*math.cos(a))*np.pi/per
    s=.5+.25*(np.cos(2*u)+np.cos(2*v)); return sm(-.07,.07,t-(1-s)*.98-.01)*(t>.02)
def press(paper,inks,name,seed):
    r=np.random.default_rng(seed);h,w=2400,1920;C=np.ones((h,w,3),np.float32)*hexc(paper).astype(np.float32);C*=(1+.012*noise(r,8,w,h,oct=2))[...,None]
    for col,(dx,dy),solid,tone,ang in inks:
        m=rast(solid) if solid else np.zeros((h,w),np.float32)
        if tone: m=np.maximum(m,ht(rast(tone),ang))
        m=np.roll(np.roll(m,dy,0),dx,1); tx=1-.10*sm(.9,2.2,noise(r,5,w,h,oct=2)+.5*noise(r,300,w,h))-.03*sm(0,2,noise(r,200,w,h)); m=(m*tx)[...,None]; ci=hexc(col).astype(np.float32)
        # semi-opaque ink: mostly cover, slightly multiply
        C=C*(1-m)+m*(ci*(.95+.05*C))
    C=C[24:-24,20:-20];save(cv2.resize(C.astype(np.float32),(W,H),interpolation=cv2.INTER_AREA),name)
K='#1a1420'
def el(cx,cy,rx,ry=None,**k): return f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry or rx}" '+' '.join(f'{a.replace("_","-")}="{b}"' for a,b in k.items())+'/>'
def P(d,**k): return f'<path d="{d}" '+' '.join(f'{a.replace("_","-")}="{b}"' for a,b in k.items())+'/>'
def ln(w=7,**k): return dict(fill='none',stroke='#000',stroke_width=w,stroke_linecap='round',stroke_linejoin='round',**k)
def R(x,y,w,h,rx=0,**k): return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" '+' '.join(f'{a.replace("_","-")}="{b}"' for a,b in k.items())+'/>'
def fruit0():
    # big watermelon wedge, tilted, hard shadow
    g=lambda s:f'<g transform="translate(232 262) rotate(-24) scale(1.12)">{s}</g>'
    out='M-205 -60 A 212 212 0 0 0 205 -60 Z';fl='M-176 -60 A 182 182 0 0 0 176 -60 Z';wh='M-190 -60 A 197 197 0 0 0 190 -60 Z'
    seeds=''.join(f'<path transform="translate({x} {y}) rotate({a})" d="M0 -11 C7 -3 7 9 0 11 C-7 9 -7 -3 0 -11Z"/>' for x,y,a in [(-120,-32,35),(-70,-10,20),(-22,-34,5),(30,-8,-6),(78,-34,-22),(122,-22,-35),(-92,34,28),(-38,42,10),(18,48,-4),(70,30,-20),(-8,88,0),(-58,82,16),(46,84,-14)])
    press('#f9efe0',[('#ffc62e',(0,0),R(-10,-10,500,620),None,0),('#f28a1c',(0,0),None,R(0,260,480,340,fill='url(#v)'),30),
     ('#1a1420',(0,0),f'<g transform="translate(256 296) rotate(-24) scale(1.12)">{P(out)}</g>',None,0),
     ('#1f9a5a',(0,0),g(P(out)),None,0),('#fff6e6',(4,-3),g(P(wh)),None,0),('#f2395a',(-5,4),g(P(fl)),None,0),('#b3123e',(0,0),None,g(P(fl,fill='url(#h)')),15),
     (K,(5,4),g(P(out,**ln(8))+P('M-205 -60 L205 -60',**ln(8))+seeds+P('M-188 -2 L-198 2M-165 52 L-176 60M-126 97 L-134 108M-74 128 L-78 141M-14 141 L-14 154M48 134 L52 147M104 110 L112 122M150 70 L160 79M180 18 L191 23',**ln(6)))+''.join(f'<path transform="translate({x} {y}) rotate({a}) scale(1.3)" d="M0 -11 C7 -3 7 9 0 11 C-7 9 -7 -3 0 -11Z"/>' for x,y,a in [(70,90,40),(130,60,-20),(60,520,20),(150,560,-35),(410,540,15)]),None,0)],'s3_fruit0',1)
def fruit1():
    n=9;seg=''.join(P(f'M0 -18 C16 -46 42 -104 44 -128 Q42 -146 0 -150 Q-42 -146 -44 -128 C-42 -104 -16 -46 0 -18Z',transform=f'rotate({i*360/n})') for i in range(n))
    f=lambda x,y,s,b:f'<g transform="translate({x} {y}) scale({s})">{b}</g>'
    L=[(205,225,1.08),(372,462,.62),(92,482,.44)]
    al=lambda b:''.join(f(x,y,s,b) for x,y,s in L)
    leaf='M330 92 C380 40 440 50 462 90 C430 130 370 130 330 92Z'
    press('#f9efe0',[('#1f5fd0',(0,0),R(-10,-10,500,620),None,0),('#163f9e',(0,0),None,R(0,0,480,420,fill='url(#u)'),30),(K,(0,0),''.join(el(x+16*s+6,y+22*s+6,190*s) for x,y,s in L),None,0),
     ('#ff8a1f',(0,0),''.join(el(x,y,190*s) for x,y,s in L),None,0),('#fff0cf',(4,3),al(el(0,0,166)),None,0),('#ffb02e',(-4,3),al(seg),None,0),('#f2571c',(0,0),None,al(f'<g fill="url(#h)">{seg}</g>'),15),
     ('#2fb06a',(0,0),P(leaf),None,0),(K,(5,4),al(el(0,0,190,**ln(8)))+al(f'<g fill="none" stroke="#000" stroke-width="5" stroke-linejoin="round">{seg}</g>')+P(leaf,**ln(7))+P('M330 92 C370 84 420 84 450 90',**ln(5)),None,0)],'s3_fruit1',2)
def phone0():
    body='M95 470 C100 380 130 330 165 300 L315 300 C350 330 380 380 385 470 Q386 496 360 496 L120 496 Q94 496 95 470Z'
    hs='M60 232 C60 170 150 140 240 140 C330 140 420 170 420 232 L420 262 Q420 284 398 284 L350 284 Q330 284 328 262 L326 236 C300 222 180 222 154 236 L152 262 Q150 284 130 284 L82 284 Q60 284 60 262Z'
    cr='M165 300 L172 262 L200 262 L204 282 L276 282 L280 262 L308 262 L315 300Z'
    hole=''.join(el(240+55*math.cos(a),402+55*math.sin(a),12.5) for a in [math.radians(40+i*29) for i in range(10)])
    cord='M96 470 '+' '.join(f'q-16 {-8 if i%2 else 14} -6 {18}' for i in range(0)) 
    coil='M382 470 '+''.join(f'c26 -22 30 20 6 10 ' if i%2==0 else 'c22 -16 26 22 4 12 ' for i in range(9))
    press('#f9efe0',[('#f7a8c0',(0,0),R(-10,-10,500,620),None,0),('#ef6f9c',(0,0),None,el(240,310,260,260,opacity='.34'),30),('#fff3de',(0,0),el(240,330,212),None,0),
     (K,(0,0),f'<g transform="translate(16 18)">{P(body)}{P(hs)}</g>',None,0),
     ('#e8302a',(0,0),P(body)+P(hs)+P(cr),None,0),('#8f0f22',(0,0),None,P(body,fill='url(#h)')+P(hs,fill='url(#v)'),15),
     ('#ffb3a8',(0,0),P('M84 226 C92 190 160 166 226 164 C160 176 110 198 104 236Z')+P('M118 462 C124 400 142 360 166 332 C152 370 142 410 138 462Z'),None,0),
     ('#fff3de',(3,-3),el(240,402,82),None,0),('#2a8f9a',(-3,3),hole,None,0),('#ffc62e',(3,3),el(240,402,29),None,0),
     (K,(5,4),P(body,**ln(8))+P(hs,**ln(8))+P(cr,**ln(7))+el(240,402,82,**ln(7))+f'<g fill="none" stroke="#000" stroke-width="5">{hole}</g>'+el(240,402,29,**ln(6))+P('M30 120 L8 98M60 92 L48 62M450 120 L472 98M420 92 L432 62M240 104 L240 70',**ln(8)),None,0)],'s3_phone0',3)
def phone1():
    b=R(52,200,376,270,28);sp=''.join(el(150+i*18*1.0+(9 if j%2 else 0),290+j*16,5) for j in range(9) for i in range(-4,5) if (i*18+(9 if j%2 else 0))**2+((j-4)*16)**2<70**2)
    w='M10 130 '+''.join(f'q14 {(-1)**i*a} 28 0 ' for i,a in enumerate([30,60,90,60,30,70,110,80,40,70,100,60,30,50,80,50,30]))
    press('#f9efe0',[('#2fb5a5',(0,0),R(-10,-10,500,620),None,0),('#14786e',(0,0),None,R(0,300,480,300,fill='url(#v)'),30),('#ffe14a',(0,0),''.join(P(f'M240 330 L{240+700*math.cos(a)} {330+700*math.sin(a)} L{240+700*math.cos(a+.13)} {330+700*math.sin(a+.13)}Z') for a in [i*math.pi/12 for i in range(24)]),None,0),
     (K,(0,0),R(70,222,376,270,28),None,0),('#ff6a3a',(0,0),b,None,0),('#c22c1a',(0,0),None,R(52,200,376,270,28,fill='url(#v)'),15),('#fff3de',(3,3),el(150,354,86)+R(262,236,140,74,10),None,0),('#f7a8c0',(-3,3),R(262,330,140,40,8),None,0),('#1f5fd0',(0,0),el(296,418,26)+el(368,418,26),None,0),
     (K,(5,4),R(52,200,376,270,28,**ln(8))+el(150,354,86,**ln(7))+sp+R(262,236,140,74,10,**ln(6))+R(262,330,140,40,8,**ln(6))+el(296,418,26,**ln(6))+el(368,418,26,**ln(6))+P('M296 418 L308 400M368 418 L352 404',**ln(6))+P('M276 290 v-16 M292 290 v-26 M308 290 v-16 M324 290 v-26 M340 290 v-16 M356 290 v-26 M372 290 v-16 M388 290 v-26',**ln(4))+P('M100 200 L100 168 Q100 150 118 150 L300 150 Q318 150 318 168 L318 200',**ln(9))+P('M390 200 L452 60',**ln(6))+el(453,56,10)+R(92,470,44,20,4)+R(344,470,44,20,4),None,0),('#e8302a',(3,-3),P('M334 240 L334 306',**ln(5)),None,0)],'s3_phone1',4)
def cat(k):
    face='M92 210 L78 78 Q80 58 98 70 L186 138 Q240 122 294 138 L382 70 Q400 58 402 78 L388 210 C424 290 410 400 330 446 Q240 490 150 446 C70 400 56 290 92 210Z'
    bodyp='M60 640 C60 520 100 450 160 430 L320 430 C380 450 420 520 420 640Z'
    st='M240 132 L226 196 L240 186 L254 196Z M186 142 L190 198 L206 176Z M294 142 L290 198 L274 176Z M72 300 L134 314 L70 330Z M68 350 L128 346 L80 380Z M408 300 L346 314 L410 330Z M412 350 L352 346 L400 380Z'
    gl='M96 232 L384 232 Q392 300 336 308 Q280 310 258 262 Q240 250 222 262 Q200 310 144 308 Q88 300 96 232Z'
    pal=[('#1f5fd0','#163f9e','#ff8a1f','#c9431a','#fff0d8','#ffe14a'),('#f2395a','#a8123e','#2a2430','#000000','#fff0d8','#2fd0c0')][k]
    eyes=''
    inks=[(pal[0],(0,0),R(-10,-10,500,620),None,0),(pal[1],(0,0),None,R(0,0,480,600,fill='url(#v)'),30),(pal[5],(0,0),el(240,290,236),None,0),(K,(0,0),f'<g transform="translate(14 16)">{P(face)}{P(bodyp)}</g>',None,0),
     (pal[2],(0,0),P(bodyp)+P(face),None,0),(pal[3] if k==0 else '#5a5068',(0,0),P(st) if k==0 else None,P(face,fill='url(#h)') if k==0 else P('M92 210 L78 78 Q80 58 98 70 L186 138 C130 200 110 300 130 420 C70 380 60 290 92 210Z',opacity='.5'),15),
     ('#f7a8c0',(4,3),P('M104 176 L98 94 L154 140Z')+P('M376 176 L382 94 L326 140Z')+P('M222 330 Q240 322 258 330 Q252 350 240 354 Q228 350 222 330Z'),None,0),
     (pal[4],(-4,3),P('M240 342 C200 330 150 360 160 404 C170 444 220 448 240 430 C260 448 310 444 320 404 C330 360 280 330 240 342Z')+P('M190 470 C200 520 280 520 290 470 L300 640 L180 640Z'),None,0),
     ('#f7a8c0',(4,3),P('M222 334 Q240 326 258 334 Q252 352 240 356 Q228 352 222 334Z'),None,0),
     (K,(5,4),(P(face,**ln(8)) if k==0 else P(face,fill='none',stroke='#000',stroke_width=8))+P(gl)+P('M240 356 L240 380 M240 380 Q222 404 200 392 M240 380 Q258 404 280 392',**ln(7))+P('M170 380 L60 362M172 396 L64 404M310 380 L420 362M308 396 L416 404',**ln(5))+P('M182 372h.1M196 384h.1M298 372h.1M284 384h.1',**ln(8)),None,0),
     (['#f2395a','#ffe14a'][k],(0,0),P('M106 242 L214 242 Q210 296 148 298 Q104 292 106 242Z')+P('M374 242 L266 242 Q270 296 332 298 Q376 292 374 242Z'),None,0),
     (['#8f0f3a','#f2571c'][k],(0,0),None,P('M106 242 L214 242 Q210 296 148 298 Q104 292 106 242Z',fill='url(#v)')+P('M374 242 L266 242 Q270 296 332 298 Q376 292 374 242Z',fill='url(#v)'),45),
     ('#fff8ea',(0,0),P('M124 250 L146 250 L128 288 Q114 276 124 250Z M152 250 L160 250 L138 294 L133 291Z')+P('M286 250 L308 250 L290 284 Q276 274 286 250Z M314 250 L322 250 L300 292 L295 289Z'),None,0)]
    press('#f9efe0',inks,f's3_cat{k}',5+k)
def palm(x,y,h,lean,s=1):
    tr=f'M{x-9*s} {y} Q{x+lean*.3-4} {y-h*.5} {x+lean-5*s} {y-h} L{x+lean+5*s} {y-h} Q{x+lean*.3+14*s} {y-h*.5} {x+12*s} {y}Z';cx,cy=x+lean,y-h;f=''
    for a,l in [(-175,105),(-150,112),(-120,96),(-88,84),(-58,96),(-28,112),(-2,105),(18,70),(165,72)]:
        t=math.radians(a);ex,ey=cx+math.cos(t)*l*s,cy+math.sin(t)*l*s*.8+30*s;mx,my=cx+math.cos(t)*l*.55*s,cy+math.sin(t)*l*.62*s-16*s
        f+=f'M{cx} {cy} Q{mx} {my-12*s} {ex} {ey} Q{mx} {my+18*s} {cx} {cy+5*s}Z'
    return tr,f
def pool0():
    t1,f1=palm(392,372,262,-22,1.15);t2,f2=palm(70,352,150,18,.72)
    wav=''.join(P(f'M{x} {y} q14 -12 28 0 t28 0 t28 0',**ln(6)) for x,y in [(60,450),(210,430),(120,505),(290,490),(330,552),(60,560),(200,548)])
    press('#f9efe0',[('#ff9a6a',(0,0),R(-10,-10,500,360),None,0),('#f2395a',(0,0),None,R(0,0,480,350,fill='url(#u)'),30),('#ffe14a',(0,0),el(186,232,104),None,0),('#ff7a2a',(0,0),None,f'<g clip-path="inset(0)">{el(186,232,104,fill="url(#v)")}</g>',15),
      ('#fff3de',(0,0),P('M-10 300 L150 300 L150 262 L330 262 L330 300 L490 300 L490 400 L-10 400Z')+P('M138 262 L342 262 L342 248 L138 248Z'),None,0),('#2a8f9a',(0,0),R(168,284,60,60)+R(246,284,66,60),None,0),('#f7a8c0',(3,3),R(-10,344,500,40),None,0),
      ('#1fb8d0',(0,0),P('M-10 384 L490 384 L490 620 L-10 620Z'),None,0),('#1457a8',(0,0),None,R(0,384,480,216,fill='url(#v)'),30),('#e9fbff',(3,-2),f'<g>{wav}</g>',None,0),
      ('#ffc62e',(0,0),el(250,470,64,30),None,0),('#f2395a',(0,0),P('M190 460 A64 30 0 0 1 216 444 L232 458 A26 11 0 0 0 226 466Z M284 444 A64 30 0 0 1 310 462 L276 467 A26 11 0 0 0 268 459Z M222 496 A64 30 0 0 0 274 498 L262 480 A26 11 0 0 1 240 480Z'),None,0),('#1fb8d0',(0,0),el(250,469,27,11),None,0),
      ('#158a5a',(0,0),P(f1)+P(f2),None,0),(K,(4,4),P(t1)+P(t2)+P(f1,**ln(4))+P(f2,**ln(3))+P('M-10 384 L490 384',**ln(7))+el(250,470,64,30,**ln(6))+el(250,469,27,11,**ln(5))+R(168,284,60,60,**ln(6))+R(246,284,66,60,**ln(6))+P('M138 248 L342 248 L342 262 L138 262Z',**ln(6))+P('M198 284 V344 M279 284 V344',**ln(4)),None,0)],'s3_pool0',7)
def pool1():
    cact=lambda x,y,s:f'<g transform="translate({x} {y}) scale({s})"><path d="M-22 0 L-22 -84 L-52 -84 Q-78 -84 -78 -110 L-78 -160 Q-78 -176 -63 -176 Q-48 -176 -48 -160 L-48 -116 L-22 -116 L-22 -220 Q-22 -244 0 -244 Q22 -244 22 -220 L22 -76 L44 -76 L44 -130 Q44 -146 59 -146 Q74 -146 74 -130 L74 -70 Q74 -44 48 -44 L22 -44 L22 0Z"/></g>'
    rd='M150 620 L226 352 L254 352 L330 620Z'
    press('#f9efe0',[('#ffd23a',(0,0),R(-10,-10,500,620),None,0),('#ff7a2a',(0,0),None,R(0,0,480,360,fill='url(#u)'),30),('#fff3de',(0,0),el(240,232,128),None,0),('#f2395a',(0,0),el(240,232,112),None,0),
      ('#7a3fa8',(0,0),P('M-10 360 L-10 286 L60 286 L84 322 L128 322 L150 262 L214 262 L236 330 L300 330 L322 240 L392 240 L412 306 L490 306 L490 360Z'),None,0),('#3a1a6a',(0,0),None,P('M-10 360 L-10 286 L60 286 L84 322 L128 322 L150 262 L214 262 L236 330 L300 330 L322 240 L392 240 L412 306 L490 306 L490 360Z',fill='url(#v)'),15),('#e8582a',(0,0),R(-10,352,500,260),None,0),('#9a2418',(0,0),None,R(0,352,480,248,fill='url(#v)',opacity='.8'),30),
      (K,(0,0),P(rd),None,0),('#fff3de',(0,0),P('M237 372 L243 372 L244 392 L236 392Z M234 410 L246 410 L248 444 L232 444Z M230 470 L250 470 L254 520 L226 520Z M222 554 L258 554 L264 620 L216 620Z'),None,0),
      (K,(4,4),P('M-10 352 L490 352',**ln(7))+P('M-10 286 L60 286 L84 322 L128 322 L150 262 L214 262 L236 330 L300 330 L322 240 L392 240 L412 306 L490 306',**ln(6)),None,0),
      ('#158a5a',(0,0),cact(398,500,1.15)+cact(66,440,.62),None,0),('#0a4a38',(0,0),None,f'<g fill="url(#h)">{cact(398,500,1.15)}</g>',45),
      (K,(4,4),f'<g fill="none" stroke="#000" stroke-width="6">{cact(398,500,1.15)}{cact(66,440,.62)}</g>'+P('M398 250 V480 M386 260 V300 M410 290 V340 M386 360 V420',**ln(4))+P('M120 120 q16 -18 30 0 q16 -18 30 0M310 92 q12 -14 23 0 q12 -14 23 0',**ln(6)),None,0)],'s3_pool1',8)
def lips(k):
    up='M30 118 C58 92 84 62 102 62 Q114 62 120 74 Q126 62 138 62 C156 62 182 92 210 118 C170 112 150 108 120 114 C90 108 70 112 30 118Z';lo='M30 118 C60 176 90 190 120 190 C150 190 180 176 210 118 C176 136 150 142 120 142 C90 142 64 136 30 118Z';mo='M30 118 C70 112 90 108 120 114 C150 108 170 112 210 118 C176 136 150 142 120 142 C90 142 64 136 30 118Z';te='M62 118 Q120 108 178 118 L170 127 Q120 136 70 127Z'
    eye='M24 128 Q120 30 216 128 Q120 214 24 128Z'
    A=[('#ffe14a','#f2395a','#a80f3a'),('#2fb5a5','#ff8a1f','#c9431a'),('#f7a8c0','#1f5fd0','#122f7a'),('#ff6a3a','#7a3fa8','#3a1a6a')]
    if k: A=[('#1f5fd0','#ffe14a','#f2571c'),('#f2395a','#2fd0c0','#147a86'),('#ffe14a','#7a3fa8','#3a1a6a'),('#2fb06a','#ff8a1f','#c2301a')]
    inks=[]
    for i,(a,b,c) in enumerate(A):
        x,y=(i%2)*240,(i//2)*300;g=lambda s:f'<g transform="translate({x} {y+28})">{s}</g>'
        inks.append((a,(0,0),R(x-4,y-4,248,308),None,0))
        if k==0: inks+= [(b,(r_:=[6,-7,5,-5][i],4),g(P(up)+P(lo)),None,0),(c,(0,0),None,g(P(lo,fill='url(#v)')+P(up,fill='url(#v)',opacity='.8')),15+i*15),('#fff8ea',(0,0),g(P(te)+P('M76 158 Q96 172 118 174 Q96 180 76 158Z')),None,0),
            (K,(4,4),g(P(mo)),None,0),('#fff8ea',(-3,3),g(P(te)),None,0),(K,(4,4),g(P(up,**ln(5))+P(lo,**ln(5))+P('M90 117 V130M106 115 V133M122 114 V134M138 115 V133M152 116 V130',**ln(2.5))),None,0)]
        else:
            ls=''.join(P(f'M{120+math.cos(t)*88:.0f} {128-math.sin(t)*56:.0f} L{120+math.cos(t)*122:.0f} {122-math.sin(t)*92:.0f}',**ln(9)) for t in [math.radians(q) for q in (28,50,72,94,116,138,158)])
            inks+=[('#fff8ea',(0,0),g(P(eye)),None,0),(b,([6,-7,5,-5][i],3),g(el(120,124,45)),None,0),(c,(0,0),None,g(el(120,124,45,fill='url(#v)')),15+i*15),(K,(4,4),g(P(eye,**ln(8))+el(120,124,21)+el(120,124,45,**ln(5))+ls+P('M40 158 Q120 234 206 152',**ln(5))),None,0),('#fff8ea',(0,0),g(el(107,110,10)+el(132,136,5)),None,0)]
    press('#f9efe0',inks,f's3_lips{k}',9+k)
n=sys.argv[1]
if n[:-1] in('cat','lips'): globals()[n[:-1]](int(n[-1]))
else: globals()[n]()
