"""神秘导语的小岛：六边形边长是 1 个单位，相机和农场主同一个俯角（ag-stage/kit.py），前后方向缩成 0.788。
网页里的格子按 packages/landmarks/src/hex.ts 的 center() 排，y 乘 SQUASH，贴图才对得齐。"""
import sys, os, math
_d = os.path.dirname(os.path.abspath(__file__)); sys.path += [os.path.join(_d, "..", "ag-stage"), os.path.join(_d, "..", "lv-stage")]
import bpy, numpy as np
from mathutils import Vector
import kit
from kit import box, cyl, ball, rod, mesh, slab, paint, grain, lin, mix, put, done, shoot, rnd, SQUASH
from lvkit import mat, palm
S3 = math.sqrt(3)
HEXES = [(q, r) for q in range(-3, 4) for r in range(-3, 4) if abs(q + r) <= 3]
center = lambda q, r: (1.5 * q, -S3 * (r + q / 2))
"""一张小图：2.4 见方，格子中心在横向正中、纵向 62% 处"""
CELL = 2.4
def sprite(px=264, samples=40, w=CELL, down=.62):
    kit.stage(px, px, w, (0, (down - .5) * w / SQUASH, 0), True, samples); s = bpy.context.scene
    s.cycles.max_bounces = 5; s.cycles.diffuse_bounces = 3; s.cycles.glossy_bounces = 3; s.cycles.transmission_bounces = 5
    kit.catcher(9)
def hexagon(r, z, h, m, bevel=.04, x=0, y=0):
    return cyl(x, y, z, r, h, m, bevel, (0, 0, math.pi / 6), 6)
def hexdist(x, y):
    """离格子边还有多远（格子内是正数），并返回属于哪格"""
    q = x / 1.5; r = -y / S3 - q / 2; s = -q - r; a, b, c = np.round(q), np.round(r), np.round(s); da, db, dc = abs(a - q), abs(b - r), abs(c - s)
    a = np.where((da > db) & (da > dc), -b - c, a); b = np.where((db >= da) & (db > dc), -a - c, b); X, Y = x - 1.5 * a, y + S3 * (b + a / 2); X, Y = abs(X), abs(Y)
    return S3 / 2 - np.maximum(Y, X * S3 / 2 + Y / 2), a, b
def bump(m, scale, strength, detail=4, rough=None):
    N, L = m.node_tree.nodes, m.node_tree.links; g, n, b = N.new("ShaderNodeNewGeometry"), N.new("ShaderNodeTexNoise"), N.new("ShaderNodeBump"); n.inputs["Scale"].default_value = scale; n.inputs["Detail"].default_value = detail; b.inputs["Strength"].default_value = strength; b.inputs["Distance"].default_value = .03
    L.new(g.outputs["Position"], n.inputs["Vector"]); L.new(n.outputs[0], b.inputs["Height"]); L.new(b.outputs[0], N["Principled BSDF"].inputs["Normal"]); return m
