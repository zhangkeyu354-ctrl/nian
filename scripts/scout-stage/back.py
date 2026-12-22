import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from lib3 import *
mode,out,q=sys.argv[1],sys.argv[2],float(sys.argv[3])
W,H=(960,1180) if mode=='p' else (2200,740)
s=reset(int(W*q),int(H*q),64 if q==1 else 40)
world((.05,.03,.09),.25)
# 背幕：深青紫丝绒，竖褶
bw=30 if mode=='w' else 16
x=np.linspace(-bw/2,bw/2,1600); z=np.linspace(-.05,16,40); X,Z=np.meshgrid(x,z); u=X/bw+.5
Y=5.2+.26*folds(u,7,int(bw*1.35))*(1-.12*np.cos(Z*.6))
grid('back',X,Y,Z,velvet('bk',lin('#3a3a72'),(.75,.7,1),.45))
# 地板：一块块木板
wood=bpy.data.materials.new('wood'); wood.use_nodes=True; N=wood.node_tree.nodes; L=wood.node_tree.links; p=N['Principled BSDF']
tc=N.new('ShaderNodeTexCoord'); oi=N.new('ShaderNodeObjectInfo'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(13,.32,1)
ad=N.new('ShaderNodeVectorMath'); ad.operation='ADD'; cx=N.new('ShaderNodeCombineXYZ'); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=97
L.new(oi.outputs['Random'],mu.inputs[0]); L.new(mu.outputs[0],cx.inputs[2]); L.new(mu.outputs[0],cx.inputs[1]); L.new(tc.outputs['Object'],ad.inputs[0]); L.new(cx.outputs[0],ad.inputs[1]); L.new(ad.outputs[0],mp.inputs[0])
no=N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=2.2; no.inputs['Detail'].default_value=9; no.inputs['Distortion'].default_value=.35; L.new(mp.outputs[0],no.inputs['Vector'])
cr=N.new('ShaderNodeValToRGB'); e=cr.color_ramp.elements; e[0].position=.3; e[0].color=(*lin('#5a2c18'),1); e[1].position=.72; e[1].color=(*lin('#b4713d'),1); L.new(no.outputs[0],cr.inputs[0])
hs=N.new('ShaderNodeHueSaturation'); mr=N.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value=.72; mr.inputs['To Max'].default_value=1.18
L.new(oi.outputs['Random'],mr.inputs[0]); L.new(mr.outputs[0],hs.inputs['Value']); L.new(cr.outputs[0],hs.inputs['Color']); L.new(hs.outputs[0],p.inputs['Base Color'])
rr=N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value=.22; rr.inputs['To Max'].default_value=.42; L.new(no.outputs[0],rr.inputs[0]); L.new(rr.outputs[0],p.inputs['Roughness'])
b=N.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.12; b.inputs['Distance'].default_value=.01; L.new(no.outputs[0],b.inputs['Height']); L.new(b.outputs[0],p.inputs['Normal'])
p.inputs['Coat Weight'].default_value=.35; p.inputs['Coat Roughness'].default_value=.18
rs=np.random.RandomState(3); pw=.42
for i in range(int(-bw/2/pw),int(bw/2/pw)+1):
    y=-6+rs.uniform(-3,0)
    while y<5.6:
        l=rs.uniform(3,5.5); bpy.ops.mesh.primitive_cube_add(size=1,location=(i*pw,y+l/2,-.05)); o=bpy.context.object; o.scale=(pw-.012,l-.012,.1); bpy.ops.object.transform_apply(location=False,scale=True)
        m=o.modifiers.new('b','BEVEL'); m.width=.009; m.segments=2; o.data.materials.append(wood); y+=l
# 灯光
TY=.2 if mode=='p' else .9
warm=(1,.80,.55)
light('SPOT',(-3.6,-3,8.5),(.1,TY,0),3400,warm,.35,ang=.74,blend=1)
light('SPOT',(3.6,-3,8.5),(-.1,TY,0),3400,warm,.35,ang=.74,blend=1)
light('SPOT',(0,-1,9),(0,TY,0),1500,(1,.88,.7),.5,ang=1.0,blend=.9)
# 背幕底部的天幕灯：由下往上渐隐
for i in np.arange(-bw/2+1,bw/2,2.0): light('SPOT',(i,3.7,.12),(i,5.3,3.4),150,(.62,.55,1) if abs(i)>2.6 else (1,.62,.62),.25,ang=2.1,blend=1)
light('AREA',(0,-6,8),(0,5,3.5),420,(.72,.78,1),8)
if mode=='p': cam((0,-9.2,2.6),(0,5,2.6),36,shift=(0,-.02))
else: cam((0,-9.2,2.35),(0,5,2.35),30,shift=(0,-.085))
go(out)
