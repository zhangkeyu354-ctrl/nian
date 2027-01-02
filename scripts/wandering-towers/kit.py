"""巫师飞塔的建模小工具：拼零件、展 UV、烘焙颜色（含阴影和环境光），导出成网页读的二进制。"""
import bpy, bmesh, math, random, struct, json, os
from mathutils import Vector, Matrix, noise

S = bpy.context.scene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    global S; S = bpy.context.scene
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = int(os.environ.get('SPP', 48)); S.cycles.use_denoising = False
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True
    nt = w.node_tree; bg = nt.nodes.get('Background') or nt.nodes.new('ShaderNodeBackground')
    # 天光：上面亮一点、下面暗一点，烘出来有体积感
    tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); mr = nt.nodes.new('ShaderNodeMapRange')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], mr.inputs[0]); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1; mr.inputs[3].default_value = .55; mr.inputs[4].default_value = 1.25
    nt.links.new(mr.outputs[0], bg.inputs['Strength']); bg.inputs['Color'].default_value = (1, 1, 1, 1)
    out = nt.nodes.get('World Output') or nt.nodes.new('ShaderNodeOutputWorld'); nt.links.new(bg.outputs[0], out.inputs[0])

def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
_m = {}
def mat(color, jitter=.06, grain=.12, scale=7, glow=0, key=None):
    """带一点色差和斑驳的颜色。jitter 是零件之间的深浅差，grain 是同一块上的斑驳。"""
    k = (color, jitter, grain, scale, glow, key)
    if k in _m and _m[k].name in bpy.data.materials: return _m[k]
    m = bpy.data.materials.new(color + ('*' if glow else '')); m.use_nodes = True; nt = m.node_tree; n = nt.nodes; l = nt.links
    b = n.get('Principled BSDF'); c = lin(color); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    at = n.new('ShaderNodeAttribute'); at.attribute_name = 'rnd'; tx = n.new('ShaderNodeTexNoise'); tx.inputs['Scale'].default_value = scale; tx.inputs['Detail'].default_value = 5
    co = n.new('ShaderNodeNewGeometry'); l.new(co.outputs['Position'], tx.inputs['Vector'])
    def math_(op, a, b_): x = n.new('ShaderNodeMath'); x.operation = op; (l.new(a, x.inputs[0]) if hasattr(a, 'links') else setattr(x.inputs[0], 'default_value', a)); (l.new(b_, x.inputs[1]) if hasattr(b_, 'links') else setattr(x.inputs[1], 'default_value', b_)); return x.outputs[0]
    v = math_('ADD', math_('MULTIPLY', math_('SUBTRACT', at.outputs['Fac'], .5), jitter * 4), math_('MULTIPLY', math_('SUBTRACT', tx.outputs['Fac'], .5), grain * 4))
    hs = n.new('ShaderNodeHueSaturation'); hs.inputs['Color'].default_value = (*c, 1); l.new(math_('ADD', v, 1.0), hs.inputs['Value']); l.new(math_('ADD', math_('MULTIPLY', math_('SUBTRACT', at.outputs['Fac'], .5), jitter * .22), .5), hs.inputs['Hue'])
    l.new(hs.outputs[0], b.inputs['Base Color'])
    _m[k] = m; return m

class Kit:
    def __init__(self, name, seed=1): self.name = name; self.parts = []; self.r = random.Random(seed)
    def add(self, bm, m, M=None, smooth=True, rnd=None):
        me = bpy.data.meshes.new('p'); 
        if M is not None: bm.transform(M)
        bm.normal_update(); bm.to_mesh(me); bm.free()
        a = me.attributes.new('rnd', 'FLOAT', 'FACE'); v = self.r.random() if rnd is None else rnd
        for d in a.data: d.value = v
        me.materials.append(m)
        for p in me.polygons: p.use_smooth = smooth
        o = bpy.data.objects.new('p', me); S.collection.objects.link(o); self.parts.append(o); return o
    def box(self, size, at=(0, 0, 0), rot=(0, 0, 0), m=None, bevel=.02, seg=1, taper=1, M=None):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); 
        for v in bm.verts:
            k = taper if v.co.z > 0 else 1; v.co = Vector((v.co.x * size[0] * k, v.co.y * size[1] * k, v.co.z * size[2]))
        if bevel: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .45), segments=seg, affect='EDGES', profile=.6)
        T = Matrix.Translation(at) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
        return self.add(bm, m, (M @ T) if M is not None else T, smooth=False)
    def lathe(self, prof, m, seg=32, at=(0, 0, 0), squash=(1, 1), M=None, smooth=True, wob=0, flip=None, start=0, end=2 * math.pi):
        """prof 是 [(半径, 高度)]，绕竖轴转一圈。"""
        bm = bmesh.new(); rings = []; full = abs(end - start - 2 * math.pi) < 1e-6; n = seg if full else seg + 1
        for r, z in prof:
            if r < 1e-5: rings.append([bm.verts.new((0, 0, z))]); continue
            rings.append([bm.verts.new((r * (1 + wob * math.sin(3 * (start + (end - start) * i / seg) + z * 5)) * math.cos(start + (end - start) * i / seg) * squash[0], r * math.sin(start + (end - start) * i / seg) * squash[1], z)) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(seg):
                j = (i + 1) % n
                if len(a) == 1 and len(b) == 1: continue
                if len(a) == 1: bm.faces.new((a[0], b[j], b[i]))
                elif len(b) == 1: bm.faces.new((a[i], a[j], b[0]))
                else: bm.faces.new((a[i], a[j], b[j], b[i]))
        # 剖面从里往外写还是从外往里写都行，这里统一翻成朝外
        bm.normal_update(); c0 = Vector((0, 0, min(z for _, z in prof) - .3))
        if flip if flip is not None else sum(f.normal.dot(f.calc_center_median() - c0) * f.calc_area() for f in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        T = Matrix.Translation(at); return self.add(bm, m, (M @ T) if M is not None else T, smooth)
    def ball(self, r, at, m, scale=(1, 1, 1), sub=2, noisy=0, smooth=True, M=None):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r); seed = self.r.random() * 50
        for v in bm.verts:
            if noisy: v.co *= 1 + noisy * noise.noise(v.co * (2.2 / r) + Vector((seed, 0, 0)))
            v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
        T = Matrix.Translation(at); return self.add(bm, m, (M @ T) if M is not None else T, smooth)
    def poly(self, pts, depth, m, M, bevel=.008, rnd=None):
        """平面图形拉出厚度，pts 是 xz 平面上的点，正面朝 -y。"""
        bm = bmesh.new(); f = bm.faces.new([bm.verts.new((x, 0, z)) for x, z in pts]); 
        e = bmesh.ops.extrude_face_region(bm, geom=[f]); vs = [g for g in e['geom'] if isinstance(g, bmesh.types.BMVert)]; bmesh.ops.translate(bm, verts=vs, vec=(0, -depth, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.y + depth) < 1e-5 and abs(e.verts[1].co.y + depth) < 1e-5], offset=bevel, segments=1, affect='EDGES')
        return self.add(bm, m, M, smooth=False, rnd=rnd)
    def tube(self, pts, r, m, seg=8, M=None, taper=1):
        bm = bmesh.new(); rings = []; n = len(pts)
        for i, p in enumerate(pts):
            p = Vector(p); d = (Vector(pts[min(i + 1, n - 1)]) - Vector(pts[max(i - 1, 0)])).normalized(); u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u); rr = r * (1 + (taper - 1) * i / (n - 1))
            rings.append([bm.verts.new(p + (u * math.cos(2 * math.pi * k / seg) + w * math.sin(2 * math.pi * k / seg)) * rr) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); return self.add(bm, m, M)

    def bake(self, out, px=512, ground=True, glow=None, shadow=.0):
        """合并、展开、烘焙，写出 png 和几何。返回几何数据。"""
        bpy.ops.object.select_all(action='DESELECT')
        for o in self.parts: o.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active; o.name = self.name
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris()
        bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004, area_weight=.3); bpy.ops.uv.pack_islands(margin=.004, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
        img = bpy.data.images.new(self.name, px, px, alpha=False)
        for s in o.material_slots:
            nt = s.material.node_tree; t = nt.nodes.get('bake') or nt.nodes.new('ShaderNodeTexImage'); t.name = 'bake'; t.image = img; nt.nodes.active = t
        g = None
        if ground:
            bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, -.005)); g = bpy.context.object; g.data.materials.append(mat('#9a8f86', 0, 0, key='g'))
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        S.render.bake.margin = 6; S.render.bake.use_pass_direct = True; S.render.bake.use_pass_indirect = True; S.render.bake.use_pass_color = True
        bpy.ops.object.bake(type='DIFFUSE'); img.filepath_raw = os.path.join(out, self.name + '.png'); img.file_format = 'PNG'; img.save()
        if g: bpy.data.objects.remove(g)
        geo = pack(o); print(self.name, 'tris', len(geo['idx']) // 3, 'verts', len(geo['pos']) // 3); self.obj = o; return geo

def pack(o):
    me = o.data; uv = me.uv_layers.active.data; key = {}; pos = []; nor = []; uvs = []; idx = []
    cn = me.corner_normals
    for p in me.polygons:
        for li in p.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co; n = cn[li].vector; t = uv[li].uv
            k = (round(v.x, 4), round(v.y, 4), round(v.z, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2), round(t.x, 4), round(t.y, 4))
            if k not in key: key[k] = len(key); pos += [v.x, v.z, -v.y]; nor += [n.x, n.z, -n.y]; uvs += [t.x, t.y]
            idx.append(key[k])
    return dict(pos=pos, nor=nor, uv=uvs, idx=idx)

def write(path, models):
    """所有模型写进一个文件：开头 4 字节是说明的长度，接着 JSON 说明，再接数据。"""
    head = {}; blob = bytearray()
    def put(b):
        while len(blob) % 4: blob.append(0)
        at = len(blob); blob.extend(b); return at
    for name, g in models.items():
        R = max(abs(x) for x in g['pos']); n = len(g['pos']) // 3
        q = [max(-32767, min(32767, round(x / R * 32767))) for x in g['pos']]; qn = [max(-127, min(127, round(x * 127))) for x in g['nor']]; qu = [max(0, min(65535, round(x * 65535))) for x in g['uv']]
        head[name] = dict(n=n, r=R, p=put(struct.pack(f'<{len(q)}h', *q)), o=put(struct.pack(f'<{len(qn)}b', *qn)), u=put(struct.pack(f'<{len(qu)}H', *qu)), i=put(struct.pack(f'<{len(g["idx"])}H', *g['idx'])), c=len(g['idx']))
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
    open(path, 'wb').write(struct.pack('<I', len(h)) + h + blob)
