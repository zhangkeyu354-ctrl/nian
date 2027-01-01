"""现代艺术的音效，全部现场合成。用法：python3 sound.py（要 numpy 和 ffmpeg）。改完把时间表写进 moa/sfx.ts。"""
import numpy as np, subprocess, pathlib, wave, re
src = (pathlib.Path(__file__).parents[1] / "collect-art/sound.py").read_text(); exec(src[src.index("SR = 44100"):src.index("def flap")].replace('root = pathlib.Path(__file__).parents[2]; out = root / "apps/web/public/assets/dy/sound.mp3"', ''))
root = pathlib.Path(__file__).parents[2]
piano = lambda f, s=1.6, d=.5: modes(s, [(f, d, .8), (f * 2.001, d * .7, .35), (f * 3.003, d * .45, .18), (f * 4.01, d * .3, .09), (f * 5.02, d * .2, .05)]) + .05 * hit(s, 400, 3000, .01)
bell = lambda f, s=1.2, d=.45: modes(s, [(f, d, .7), (f * 2.76, d * .5, .25), (f * 5.4, d * .25, .12)])
knock = lambda f=210: mix(.5, (0, modes(.5, [(f, .05, 1), (f * 2.3, .03, .5), (f * 4.1, .015, .3), (f * .5, .07, .5)]), 1), (0, hit(.1, 700, 6000, .005), .6))
coin = lambda f: modes(.35, [(f, .07, .6), (f * 1.52, .05, .4), (f * 2.3, .03, .25)]); N = lambda n: 440 * 2 ** ((n - 69) / 12)
C = dict(
    tap=mix(.09, (0, hit(.05, 900, 5000, .008), .5)), sheet=mix(.22, (0, swish(.2, 900, 5000), .4)),
    pick=mix(.2, (0, swish(.12, 1200, 6000), .35), (.06, wood(620, .1, .02), .35)),
    hang=mix(.6, (0, swish(.22, 300, 2200), .35), (.20, wood(170, .25, .05), .8), (.27, wood(240, .15, .03), .35), (.33, hit(.05, 2000, 7000, .006), .2)),
    bid=mix(.35, (0, wood(700, .2, .03), .6), (.01, bell(1050, .33, .09), .25)), out=mix(.25, (0, wood(260, .2, .035), .5)),
    seal=mix(.5, (0, swish(.24, 1500, 8000), .5), (.27, hit(.12, 200, 1800, .03), .8)), open=mix(.34, (0, swish(.18, 1800, 9000, .9), .6), (.15, wood(900, .15, .02), .4)),
    tick=mix(.08, (0, wood(1500, .07, .008), .5)), tock=room(mix(.3, (0, wood(330, .25, .04), .8)), .15),
    gavel=room(mix(.9, (0, knock(200), 1), (.17, knock(185), .6)), .30, .9), dot=mix(.25, (0, hit(.06, 300, 2400, .012), .7), (.02, tone(.2, 320, .04, bend=-2), .3)),
    coins=mix(.95, *[(i * .075 + R.random() * .02, coin(2100 + 260 * R.integers(0, 6)), .32) for i in range(9)]), fly=mix(.45, (0, swish(.42, 400, 3600), .6)),
    turn=room(mix(.8, (0, piano(N(76), .7, .22), .5), (.11, piano(N(83), .7, .25), .5)), .12), stop=room(mix(1.5, (0, bell(330, 1.4, .5), .7), (.02, bell(247, 1.4, .5), .6), (0, knock(120), .5)), .25, .9),
    rank=room(mix(.9, (0, piano(N(72), .85, .3), .5), (0, piano(N(79), .85, .3), .35)), .2), cash=room(mix(1.3, *[(i * .05, coin(1900 + 140 * i), .22) for i in range(12)], (.55, piano(N(84), .7, .25), .4)), .1),
    win=room(mix(3.2, *[(a, piano(N(n), 2.4, .8), k) for a, n, k in ((0, 60, .5), (0, 67, .4), (.16, 72, .5), (.32, 76, .5), (.48, 79, .5), (.80, 84, .55), (.80, 76, .35), (.80, 60, .4), (1.30, 88, .4))]), .25, 1.1),
)
y, table, at = [], [], 0.
for k, x in C.items():
    x = x / np.abs(x).max() * .8; x[-200:] *= np.linspace(1, 0, 200); table.append(f"  {k}: [{at:.3f}, {len(x) / SR:.3f}],"); pad = np.zeros(int(SR * .06)); y += [x, pad]; at += (len(x) + len(pad)) / SR
y = np.concatenate(y); p = "/tmp/moa.wav"
with wave.open(p, "wb") as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32000).astype("<i2").tobytes())
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", p, "-b:a", "80k", str(root / "apps/web/public/assets/moa/sound.mp3")], check=True)
f = root / "apps/web/src/moa/sfx.ts"; s = f.read_text(); f.write_text(re.sub(r"(const clips = \{\n).*?(\n\} as const)", lambda m: m[1] + "\n".join(table) + m[2], s, flags=re.S)); print(at, "秒")
