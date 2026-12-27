// node docs/mz/样张/build.mjs <霞鹜漫黑.ttf>  →  牌桌样张.html（要 pip install fonttools brotli）
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { deflateSync, crc32 } from 'node:zlib';
import { draw, INK, PAPER } from '../../../scripts/mz-art/pen.mjs'; import { SAMPLE } from '../../../scripts/mz-art/drawings-sample.mjs'; import { HATS, WINNER, ARROW } from '../../../scripts/mz-art/hats.mjs';
const here = new URL('.', import.meta.url), src = readFileSync(new URL('src.html', here), 'utf8');
const art = { pics: Object.fromEntries(Object.entries(SAMPLE).map(([k, o]) => [k, draw(o, k)])), hats: HATS.map(([k, o]) => draw(o, k)), crown: HATS.map(([k, o]) => draw([...o.slice(0, 5), ...WINNER], k)), arrow: { b: draw(ARROW(INK), 'b'), w: draw(ARROW(PAPER), 'w') } };
const dir = mkdtempSync(tmpdir() + '/mz-'), chars = [...new Set(src + Object.keys(SAMPLE).join('') + '基础版流行文化隐姓埋名大厅开房间人数普通困难选玩法')].join('');
writeFileSync(dir + '/c.txt', chars); execFileSync('python3', ['-m', 'fontTools.subset', process.argv[2], `--text-file=${dir}/c.txt`, '--flavor=woff2', `--output-file=${dir}/f.woff2`]);
// 布纹：64×64 斜纹，明暗只差几个百分点
const n = 64, raw = Buffer.alloc((n * 4 + 1) * n); let h = 7; const rnd = () => (h = Math.imul(h, 48271) >>> 0) / 2 ** 32;
const row = [...Array(n)].map(rnd), col = [...Array(n)].map(rnd);
for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const up = (x + y) % 4 < 2, i = y * (n * 4 + 1) + 1 + x * 4, v = up ? 255 : 110, a = up ? 8 + col[x] * 20 : 5 + row[y] * 14; raw[i] = v; raw[i + 1] = up ? 240 : 58; raw[i + 2] = up ? 200 : 0; raw[i + 3] = a; }
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(8 + b.length); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc32(b), 4 + b.length); return o; };
const hd = Buffer.alloc(13); hd.writeUInt32BE(n, 0); hd.writeUInt32BE(n, 4); hd[8] = 8; hd[9] = 6;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
const out = src.replace('/*FONT*/', () => 'data:font/woff2;base64,' + readFileSync(dir + '/f.woff2').toString('base64')).replace('/*WEAVE*/', () => 'data:image/png;base64,' + png.toString('base64')).replace('/*ART*/', () => JSON.stringify(art));
writeFileSync(new URL('牌桌样张.html', here), out); console.log(Math.round(out.length / 1024) + ' KB');
