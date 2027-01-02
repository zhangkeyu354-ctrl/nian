"""物品和泥板：画稿鼓成厚厚一块泥，竖起来打光。 python3 itemclay.py 输出目录 第几份 共几份 [名字,...]；名字 t0 t1 t2 是泥板"""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import clay, numpy as np; from clay import *
from PIL import Image, ImageFilter; from scipy import ndimage as nd
from draw import P,S,E
from relief import mask, dome, noise, lin as l3, hexs
RES=420
PAL=dict(COL); PAL.update(O='#b06c3c',D='#6f4229',K='#322b38')
def sheet(H,C,inside,px,path,extra=1.16,shadow=True,fp=1.):
    n=H.shape[0]; reset(px,px,extra,(0,0,0),samples=20,elev=-9)
    ii=np.full((n,n),-1); yy,xx=np.nonzero(inside); ii[yy,xx]=np.arange(len(yy)); x=(xx+.5)/n-.5; z=.5-(yy+.5)/n
    V=np.stack([x,-H[yy,xx]/100,z],-1).astype('f'); q=inside[:-1,:-1]&inside[1:,:-1]&inside[1:,1:]&inside[:-1,1:]; a,b=np.nonzero(q); F=np.stack([ii[a,b],ii[a+1,b],ii[a+1,b+1],ii[a,b+1]],-1).astype('i')
    me=bpy.data.meshes.new('m'); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype='i')); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update(calc_edges=True)
    at=me.color_attributes.new('c','FLOAT_COLOR','POINT'); cc=np.ones((len(V),4),'f'); cc[:,:3]=C[yy,xx]; at.data.foreach_set('color',cc.ravel())
    m=mat('W').copy(); nt=m.node_tree; p=nt.nodes['Principled BSDF']; A=nt.nodes.new('ShaderNodeVertexColor'); A.layer_name='c'
    # 指纹按物品大小缩放
    for k in nt.nodes:
        if k.type=='MAPPING': k.inputs['Scale'].default_value=(2.5,2.5,2.5)
        if k.type=='BUMP': k.inputs['Distance'].default_value*=.4; k.inputs['Strength'].default_value*=fp
    mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; nn=[k for k in nt.nodes if k.type=='TEX_NOISE'][0]; r=nt.nodes.new('ShaderNodeMapRange'); r.inputs[3].default_value=.84; r.inputs[4].default_value=1.12; r.inputs[1].default_value=.3; r.inputs[2].default_value=.7
    nt.links.new(nn.outputs[0],r.inputs[0]); nt.links.new(A.outputs[0],mx.inputs[6]); nt.links.new(r.outputs[0],mx.inputs[7]); nt.links.new(mx.outputs[2],p.inputs['Base Color'])
    me.materials.append(m); o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); shot(path)
    im=Image.open(path).convert('RGBA')
    if shadow:
        al=im.split()[3]; s=Image.new('RGBA',im.size,(0,0,0,0))
        for dx,dy,b,op in((.012,.018,.010,.50),(.030,.045,.032,.34)):
            sh=Image.new('L',im.size,0); sh.paste(al,(int(dx*px),int(dy*px))); sh=sh.filter(ImageFilter.GaussianBlur(b*px)).point(lambda v:int(v*op)); q=Image.new('RGBA',im.size,(66,30,14,255)); q.putalpha(sh); s.alpha_composite(q)
        s.alpha_composite(im); im=s
    im.save(path)
def item(ls,path,seed,px=300):
    u=RES/100; f=lambda p:(p[0]*u,p[1]*u); ms=[(c,mask(g,f,RES,RES)) for c,g in ls]; sil=np.zeros((RES,RES))
    for _,m in ms: sil=np.maximum(sil,m)
    sil=nd.gaussian_filter(sil,u*.35); ins=sil>.5; d=nd.distance_transform_edt(ins)/u; H=dome(d,7)*1.0; C=np.zeros((RES,RES,3))+l3(hexs(PAL['G']))
    for i,(c,m) in enumerate(ms):
        b=m>.5
        if not b.any(): continue
        e=nd.distance_transform_edt(b)/u; r=e.max(); R=min(max(r,.9),8); top=nd.gaussian_filter(H,u*.8)+(.6 if i else 0)+dome(e,R)*(.62 if r>4 else .9); H=np.where(b,np.maximum(top,H+.1),H); C=np.where(b[...,None],l3(hexs(PAL.get(c,c)))*(1+.05*np.random.default_rng(seed*31+i).standard_normal()),C)
    H=nd.gaussian_filter(H,u*.28)*np.where(ins,1,0)+noise(RES,RES,u*3,seed)*.28; H=np.where(ins,np.maximum(H,0),0); sheet(H,C,ins,px,path)
def tile(path,seed,px=300,col=None):
    n=RES; u=n/100; yy,xx=np.mgrid[0:n,0:n]; x=(xx+.5)/u-50; y=(yy+.5)/u-50; a=47; R=15; qx=np.abs(x)-(a-R); qy=np.abs(y)-(a-R); sd=-(np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-R)
    sd=sd+noise(n,n,u*9,seed)*.75+noise(n,n,u*3.5,seed+4)*.22; ins=sd>0; H=dome(sd,5.5)*1.05+noise(n,n,u*10,seed+1)*.55+noise(n,n,u*3.5,seed+2)*.16
    # 边上按过的指头印
    r=np.random.default_rng(seed)
    for k in range(7): t=r.uniform(0,6.28); cx,cy=44*np.cos(t)*1.05,44*np.sin(t)*1.05; H-=1.5*np.exp(-(((x-np.clip(cx,-41,41))/5.5)**2+((y-np.clip(cy,-41,41))/4.5)**2))
    C=np.zeros((n,n,3))+l3(hexs(col or ['#eed3a6','#ebcd9c','#f1d9b0'][seed%3])); sheet(np.maximum(H,0),C,ins,px,path,1.06,fp=.42)
def ground(path,col):
    """铺满的泥地，四边能接上"""
    n=RES; u=n/100; H=noise(n,n,u*9,5)*.9+noise(n,n,u*3,6)*.22+6; C=np.zeros((n,n,3))+l3(hexs(col)); sheet(H,C,np.ones((n,n),bool),640,path,.94,False,.35)
if __name__=='__main__':
    from items import ITEMS; from items2 import ITEMS2; from items3 import ITEMS3; ITEMS=ITEMS+ITEMS2+ITEMS3
    out=os.path.abspath(sys.argv[1]); a,n=int(sys.argv[2]),int(sys.argv[3]); os.makedirs(out,exist_ok=True); want=sys.argv[4].split(',') if len(sys.argv)>4 else None
    J=[(f'i{i:02d}',nm,lambda p,i=i,fn=fn: item(fn(),p,i+1)) for i,(nm,fn) in enumerate(ITEMS)]+[(f't{k}',f't{k}',lambda p,k=k: tile(p,k)) for k in range(3)]
    J+=[('bench','bench',lambda p: item([P('D',"1,30 99,30 99,62 1,62",3),P('O',"0,26 100,26 100,44 0,44",4),S('D',"6,35 44,35",1),S('D',"52,37 92,37",1),P('A',"2,47 98,47 98,60 2,60",2)]+[E('G',x,53.5,2.4) for x in (8,29,50,71,92)],p,77,1400)),('slab','slab',lambda p: tile(p,11,300,'#2b2f66')),('slab2','slab2',lambda p: tile(p,15,300,'#2b2f66')),('ground','ground',lambda p: ground(p,'#eaa764')),('paper','paper',lambda p: ground(p,'#f6e0b8'))]
    for q,(k,nm,fn) in enumerate([j for j in J if not want or j[1] in want]):
        if q%n==a: clay.SEED=q; fn(f'{out}/{k}.png')
