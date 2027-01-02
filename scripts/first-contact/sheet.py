"""一种材质的全套图，按 1/N 份分工。 python3 sheet.py 材质 输出目录 第几份 共几份"""
import sys,os; from relief import *; from items import ITEMS; import cast
st,out,a,n=sys.argv[1],os.path.abspath(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); os.makedirs(out,exist_ok=True)
J=[(lambda i=i,f=f: item(st,f(),f'{out}/{i:02d}.png',i+1)) for i,(_,f) in enumerate(ITEMS)]
J+=[(lambda k=k,f=f: sprite(st,cast.T(f(),0,4,.92),f'{out}/{k}.png',360)) for k,f in dict(ar=cast.alien_r,ab=cast.alien_b,ag=cast.alien_g).items()]
J+=[(lambda i=i: sprite(st,cast.T(cast.human(i),0,0,.95),f'{out}/h{i}.png',180)) for i in range(4)]
J+=[lambda: sprite(st,cast.T(cast.saucer(),50,60,1),f'{out}/ufo.png',640,box=220)]
J+=[lambda: plate(st,cast.land(st),f'{out}/land.png',480,240,1440,dict(enamel='#0d1a44',stone='#dcc59a',clay='#8fd0e0')[st])]
J+=[lambda: plate(st,[],f'{out}/ground.png',300,300,900,dict(enamel='#0b1740',stone='#c9a871',clay='#f4a765')[st],seed=9)]
for i,j in enumerate(J[25:]+J[:25]):
    if i%n==a: j()
