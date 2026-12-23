"""供给木托盘的木纹底：一整块旧胡桃木，细看有年轮、节疤和磨亮的地方。python tray.py <输出.png>"""
import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene
s.render.engine = "CYCLES"; s.cycles.samples = 32; s.cycles.use_denoising = True; s.render.resolution_x, s.render.resolution_y = 1000, 700
s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"
w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[1].default_value = .5
c = bpy.data.cameras.new("c"); o = bpy.data.objects.new("c", c); o.location = (0, 0, 9); c.type = "ORTHO"; c.ortho_scale = 10; bpy.context.collection.objects.link(o); s.camera = o
l = bpy.data.lights.new("l", "AREA"); l.energy = 520; l.size = 3; l.color = (1, .82, .62); q = bpy.data.objects.new("l", l); q.location = (-5, 6, 4); q.rotation_euler = (-.9, -.7, 0); bpy.context.collection.objects.link(q)
bpy.ops.mesh.primitive_plane_add(size=12); p = bpy.context.object; m = bpy.data.materials.new("w"); m.use_nodes = True; p.data.materials.append(m); N, L = m.node_tree.nodes, m.node_tree.links; b = N["Principled BSDF"]
g = N.new("ShaderNodeNewGeometry"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.16, 1.5, 1); L.new(g.outputs["Position"], mp.inputs[0])
wv = N.new("ShaderNodeTexWave"); wv.bands_direction = "Y"; wv.inputs["Scale"].default_value = .55; wv.inputs["Distortion"].default_value = 9; wv.inputs["Detail"].default_value = 5; wv.inputs["Detail Scale"].default_value = 1.1; L.new(mp.outputs[0], wv.inputs["Vector"])
m2 = N.new("ShaderNodeMapping"); m2.inputs["Scale"].default_value = (.7, 26, 1); L.new(g.outputs["Position"], m2.inputs[0]); n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 2; n.inputs["Detail"].default_value = 6; L.new(m2.outputs[0], n.inputs["Vector"])
mx = N.new("ShaderNodeMath"); mx.operation = "ADD"; a = N.new("ShaderNodeMath"); a.operation = "MULTIPLY"; a.inputs[1].default_value = .55; L.new(wv.outputs[1], a.inputs[0]); a2 = N.new("ShaderNodeMath"); a2.operation = "MULTIPLY"; a2.inputs[1].default_value = .55; L.new(n.outputs[0], a2.inputs[0]); L.new(a.outputs[0], mx.inputs[0]); L.new(a2.outputs[0], mx.inputs[1])
r = N.new("ShaderNodeValToRGB"); e = r.color_ramp.elements; e[0].position = .2; e[0].color = (.062, .033, .019, 1); e[1].position = .85; e[1].color = (.135, .072, .038, 1); L.new(mx.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = .55
bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = .2; bp.inputs["Distance"].default_value = .03; L.new(mx.outputs[0], bp.inputs["Height"]); L.new(bp.outputs[0], b.inputs["Normal"])
s.render.filepath = sys.argv[1]; bpy.ops.render.render(write_still=True)
