"""近景 3D 用的模型：把 tiles.py、pieces.py 捏好的东西减面、烤上环境光遮蔽，写成网页直接读的小文件。
python3 bake3d.py 输出目录 名字…（tile-forest-0 coast-3-1 city settlement road token-8 robber）；不带名字就列出全部。
文件（gzip）：头 4 个 uint32 = 顶点数、索引数、颜色套数、零件数；接着 位置 int16×4（×8192，第四个是零件顺序 0–32767）、法线 int8×4（第四个是发光 0–127）、颜色 uint8×4×套数、索引 uint32。y 朝上，z 朝镜头。"""
import sys, math, gzip, os, random; from kit import *; import tiles, pieces, props, sea; from mathutils import Matrix
COL = list(pieces.COLORS)
JOBS = {f"tile-{k}-{v}": (lambda f=f, v=v: f(v), 34000 if k == "pasture" else 15000) for k, (f, n) in tiles.TILES.items() for v in range(n)}
JOBS |= {f"coast-{k}-{v}": (lambda k=k, v=v: tiles.coast(k, v), 2600) for k in range(6) for v in range(2)}
JOBS |= {f"token-{n}": (lambda n=n: pieces.token(n), 1800) for n in (2, 3, 4, 5, 6, 8, 9, 10, 11, 12)}
JOBS |= {"robber": (pieces.robber, 5000), "city": (lambda c="red": pieces.city(c), 26000), "settlement": (lambda c="red": pieces.settlement(c), 14000), "road": (lambda c="red": pieces.road(c, 0), 5000)}
def sails():
    """风车的四片叶子，轴心在原点，朝着 -y"""
    w = mat("wood", "#7a5230", .85); q = mat("sail", "#fbf4e2", .9)
    for k in range(4):
        a = k * math.pi / 2; c, s = math.cos(a), math.sin(a); L = .23; prim("box", w, (c * L / 2, 0, s * L / 2), (L, .012, .012), (0, -a, 0)); prim("box", q, (c * L * .62 - s * .028, .005, s * L * .62 + c * .028), (L * .7, .006, .05), (0, -a, 0))
JOBS |= {"pier": (lambda: props.pier(0), 5000), "scaf": (lambda: pieces.scaffold(.74, 0, .74), 5000), "sails": (sails, 1000)}
MULTI = ("city", "settlement", "road")
JOBS |= {f"tile-gold-{v}": (lambda v=v: sea.gold(v), 17000) for v in range(2)} | {f"tile-fog-{v}": (lambda v=v: sea.fog(v), 13000) for v in range(2)} | {f"ship-{k}": (lambda c="red", k=k: sea.ship(c, k), 6500) for k in range(3)} | {f"pirate-{k}": (lambda k=k: sea.ship("red", k, True, True, 1.32), 8000) for k in (1, 2)}
JOBS |= {f"war-{k}": (lambda c="red", k=k: sea.ship(c, k, True), 8500) for k in range(3)} | {"fort": (lambda c="red": sea.fort(c), 15000), "lair": (sea.lair, 2600)} | {f"wonder-{k}": (lambda k=k: sea.wonder(k), 24000) for k in sea.WONDERS}
def slabs(parts):
    """奇观按高度切成四级，切口封上；返回新的零件和每件在第几级（0 是底座）、同级里谁先谁后"""
    import bmesh; zs = [(m @ v.co).z for _, me, m, _ in parts for v in me.vertices]; lo, hi = .062, max(zs); cut = [lo + (hi - lo) * i / 4 for i in range(5)]; out = []; lev = []
    for n, me, m, k in parts:
        z = [(m @ v.co).z for v in me.vertices]; a, b = min(z), max(z)
        if b <= lo + .012 or n.startswith(("wbase",)): out.append((n, me, m, k)); lev.append((0, 0)); continue
        for i in range(4):
            if b <= cut[i] + 1e-4 and i or a >= cut[i + 1] - 1e-4 and i < 3: continue
            bm = bmesh.new(); bm.from_mesh(me); bm.transform(m)
            for h, up in ((cut[i], False), (cut[i + 1], True)):
                if up and i == 3 or not up and (i == 0 or a >= h - 1e-4) or up and b <= h + 1e-4: continue
                g = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, h), plane_no=(0, 0, 1 if up else -1), clear_outer=True); e = [x for x in g["geom_cut"] if isinstance(x, bmesh.types.BMEdge) and x.is_valid]
                if e:
                    try: bmesh.ops.holes_fill(bm, edges=e, sides=0)
                    except Exception: pass
            if not bm.faces: bm.free(); continue
            q = bpy.data.meshes.new(n + str(i)); bm.to_mesh(q); lz = min(v.co.z for v in bm.verts); cy = sum(v.co.y for v in bm.verts) / len(bm.verts); bm.free(); [q.materials.append(x) for x in me.materials]; q.calc_loop_triangles(); out.append((n, q, Matrix(), len(q.loop_triangles))); lev.append((i + 1, lz - cy * .05))
    val = [-1.] * len(out)
    for L in range(1, 5): ids = sorted([i for i, x in enumerate(lev) if x[0] == L], key=lambda i: lev[i][1]); [val.__setitem__(i, (L - 1) / 4 + .005 + .19 * r / max(1, len(ids) - 1)) for r, i in enumerate(ids)]
    return out, val
def colour(m):
    p = m.node_tree.nodes["Principled BSDF"]; c = np.array(p.inputs["Base Color"].default_value[:3]); e = p.inputs["Emission Strength"].default_value; vary = 0
    for n in m.node_tree.nodes:
        if n.type == "MAP_RANGE": vary = n.inputs[4].default_value - 1
        if n.type == "RGB": c = np.array(n.outputs[0].default_value[:3])
    return c, float(e) if m.name.startswith(("win", "clouds")) or e < 5 else 1., vary, any(n.type == "VERTEX_COLOR" for n in m.node_tree.nodes)
def gather():
    """场景里每个看得见的东西各算一个零件"""
    dg = bpy.context.evaluated_depsgraph_get(); out = []
    for o in bpy.context.scene.objects:
        if o.type not in ("MESH", "FONT") or o.matrix_world.translation.z < -100 or getattr(o, "is_shadow_catcher", False): continue
        for md in o.modifiers:
            if md.type == "BEVEL": md.segments = 1
    dg.update()
    for o in bpy.context.scene.objects:
        if o.type not in ("MESH", "FONT") or o.matrix_world.translation.z < -100 or getattr(o, "is_shadow_catcher", False): continue
        ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
        if not me.loop_triangles: continue
        out.append((o.name, bpy.data.meshes.new_from_object(ev, depsgraph=dg), o.matrix_world.copy(), len(me.loop_triangles)))
    return out
def build(fn, budget, paint=None, cut=False):
    reset(); random.seed(7); fn(); bpy.context.view_layer.update(); parts = gather(); val = None
    if cut: parts, val = slabs(parts)
    total = sum(p[3] for p in parts); keep = []
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    lo = [min((m @ v.co).z for v in me.vertices) for _, me, m, _ in parts]; rank = {i: r for r, i in enumerate(sorted(range(len(parts)), key=lambda i: (round(lo[i], 2), -parts[i][2].translation.y)))}
    small = sum(min(p[3], 40 if len(parts) < 700 else 14) for p in parts); ratio = min(1, max(.02, (budget - small) / max(1, total - small)))
    for i, (n, me, m, k) in enumerate(parts):
        o = bpy.data.objects.new(n, me); o.matrix_world = m; bpy.context.scene.collection.objects.link(o); a = me.attributes.new("part", "FLOAT", "POINT"); a.data.foreach_set("value", [val[i] if val else rank[i] / max(1, len(parts) - 1)] * len(me.vertices))
        want = min(1, ratio * (1.6 if k < 4000 else .9)); floor = 40 if len(parts) < 700 else 14
        if k > floor and want < 1: d = o.modifiers.new("d", "DECIMATE"); d.ratio = max(want, floor / k)
        keep.append(o)
    dg = bpy.context.evaluated_depsgraph_get(); fin = []
    for o in keep: q = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); fin.append((o.matrix_world.copy(), q))
    for o in keep: bpy.data.objects.remove(o)
    objs = []
    for m, q in fin:
        o = bpy.data.objects.new("p", q); o.matrix_world = m; bpy.context.scene.collection.objects.link(o); objs.append(o); a = q.color_attributes.new("AO", "BYTE_COLOR", "CORNER"); q.color_attributes.active_color = a
    s = bpy.context.scene; s.cycles.samples = 32; s.world.light_settings.distance = .5; s.render.bake.target = "VERTEX_COLORS"; s.render.bake.use_clear = True
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.update()
    V = []; N = []; C = []; G = []; P = []; mats = []
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.make_single_user(object=True, obdata=True); bpy.ops.object.join(); j = bpy.context.object; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); j.data.color_attributes.active_color = j.data.color_attributes["AO"]; bpy.ops.object.bake(type="AO")
    me = j.data; me.calc_loop_triangles(); L = len(me.loops); ao = np.zeros(L * 4, np.float32); me.color_attributes["AO"].data.foreach_get("color", ao); ao = ao.reshape(-1, 4)[:, 0]
    vi = np.zeros(L, np.int32); me.loops.foreach_get("vertex_index", vi); co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)[vi]; nr = np.zeros(L * 3, np.float32); me.corner_normals.foreach_get("vector", nr); nr = nr.reshape(-1, 3)
    pt = np.zeros(len(me.vertices), np.float32); me.attributes["part"].data.foreach_get("value", pt); pt = pt[vi]; mi = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get("material_index", mi); lt = np.zeros(len(me.polygons), np.int32); me.polygons.foreach_get("loop_total", lt); lm = np.repeat(mi, lt)
    col = np.ones((L, 3)); glow = np.zeros(L); vc = me.color_attributes.get("Col"); vcv = None
    if vc:
        k = np.zeros(len(vc.data) * 4, np.float32); vc.data.foreach_get("color", k); vcv = k.reshape(-1, 4); vcv = vcv[vi] if vc.domain == "POINT" else vcv
    names = []
    for x, m in enumerate(me.materials):
        c, e, vary, isv = colour(m); q = lm == x; names.append(m.name); base = vcv[q][:, :3] if isv and vcv is not None else np.repeat(c[None], q.sum(), 0); rnd = 1 + vary * (np.modf(np.abs(np.sin(pt[q] * 9187.3)) * 437.5)[0] * 2 - 1); col[q] = base * rnd[:, None]; glow[q] = min(1, e)
    tri = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("loops", tri); alpha = vcv[:, 3] if vcv is not None else np.ones(L)
    return dict(co=co, n=nr, part=pt, col=col, ao=ao, glow=glow, tri=tri, parts=len(parts), total=total, mats=lm, names=names, alpha=np.where(np.isin(lm, [i for i, m in enumerate(names) if m.startswith("beach")]), alpha, 1))
def pack(path, b, cols):
    srgb8 = lambda c: (np.clip(np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-6, None) ** (1 / 2.4) - .055), 0, 1) * 255).round().astype(np.uint8)
    pos = np.stack([b["co"][:, 0], b["co"][:, 2], -b["co"][:, 1]], 1); pos = np.concatenate([(pos * 8192).round(), (b["part"][:, None] * 32767).round()], 1).clip(-32768, 32767).astype("<i2"); nr = np.stack([b["n"][:, 0], b["n"][:, 2], -b["n"][:, 1]], 1); nr = np.concatenate([(nr * 127).round(), (b["glow"][:, None] * 127).round()], 1).astype(np.int8)
    nr[:, :3] = (nr[:, :3] // 6) * 6; a8 = (b["alpha"] * b["ao"].clip(0, 1) * 255).round() if False else (b["ao"].clip(0, 1) * 15).round() * 16 + (b["alpha"].clip(0, 1) * 15).round(); cc = [np.concatenate([srgb8(c), a8[:, None].astype(np.uint8)], 1) for c in cols]
    key = np.concatenate([pos.view(np.uint8).reshape(len(pos), -1), nr.view(np.uint8)] + cc, 1); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); ix = inv[b["tri"]]
    order = np.full(len(u), -1); seen = np.unique(ix, return_index=True); order[seen[0][np.argsort(seen[1])]] = np.arange(len(seen[0])); back = np.argsort(np.where(order < 0, 1 << 30, order))[:len(seen[0])]; f = first[back]; ix = order[ix]
    raw = np.array([len(f), len(ix), len(cols), b["parts"]], "<u4").tobytes() + pos[f].tobytes() + nr[f].tobytes() + b"".join(c[f].tobytes() for c in cc) + ix.astype("<u4").tobytes(); z = gzip.compress(raw, 9, mtime=0); open(path, "wb").write(z); return len(f), len(ix) // 3, len(z)
if __name__ == "__main__":
    if len(sys.argv) < 3: print("\n".join(JOBS)); sys.exit()
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    for n in sys.argv[2:]:
        fn, budget = JOBS[n]
        if n in MULTI:
            bs = [build(lambda c=c: fn(c), budget) for c in COL[:1]]; b = bs[0]; cols = []; reset()
            table = {c: pieces.full(c) for c in COL}; red = {m.name.split(".")[0]: k for k, m in table["red"].items()}
            for c in COL:
                x = b["col"].copy()
                for i, nm in enumerate(b["names"]):
                    k = red.get(nm.split(".")[0])
                    if nm.split(".")[0] == "trkred": x[b["mats"] == i] = srgb("#2c3850" if c == "white" else "#efe3c6")[:3]
                    elif k and nm.split(".")[0].endswith("red"): x[b["mats"] == i] = colour(table[c][k])[0]
                cols.append(x)
        elif n.startswith(("ship", "war", "fort")): bs = [build(lambda c=c: fn(c), budget) for c in COL]; b = bs[0]; cols = [x["col"] for x in bs]; assert len({len(c) for c in cols}) == 1
        else: b = build(fn, budget, cut=n.startswith("wonder")); cols = [b["col"]]
        print("ok", n, "原来", b["total"], "顶点/面/字节", *pack(f"{out}/{n}.bin", b, cols), "零件", b["parts"], flush=True)
