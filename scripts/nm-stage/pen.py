"""牛栏木框（顶视，透明底，网页当九宫格边框用）：python pen.py <输出.png>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
s, bg = setup(720, 288, 96, True, .15); bg.inputs[0].default_value = (1, .92, .8, 1); bg.inputs[1].default_value = .5
rail = grain(mat('rail', '#9a5f30', .55, Coat_Weight=.2, Coat_Roughness=.4), 2.2, .5, .02, (.35, 9, 9), ('#6e3d1c', '#b87a42')); railv = grain(mat('railv', '#9a5f30', .55, Coat_Weight=.2), 2.2, .5, .02, (9, .35, 9), ('#6e3d1c', '#b87a42'))
post = grain(mat('post', '#7d4a24', .6), 5, .5, .02, mix=('#5a3116', '#96602f')); brass = mat('brass', '#e0a43c', .25, 1)
hx, hy = 4.86, 1.86
for sy in (-1, 1): box((0, sy * hy, .12), (hx * 2, .15, .16), rail, .05); 
for sx in (-1, 1): box((sx * hx, 0, .12), (.15, hy * 2, .16), railv, .05)
for sx in (-1, 1):
    for sy in (-1, 1): box((sx * (hx - .02), sy * (hy - .02), .2), (.27, .27, .34), post, .07); lathe([(0, .05), (.045, .045), (.075, .015), (.08, 0)], (sx * (hx - .02), sy * (hy - .02), .37), brass, 24)
light('AREA', (-3, 4, 7), (0, 0, 0), 520, (1, .9, .74), 3)
camera(s, (0, 0, 10), (0, 0, 0), ortho=10.2); render(s, sys.argv[1])
