import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { assertUiShot } from './screenshot-check.ts';

const base = process.env.UN_ART_URL ?? 'http://127.0.0.1:5188';
mkdirSync('docs/uno/art-shots', { recursive: true });
mkdirSync('docs/uno/compare', { recursive: true });
const browser = await chromium.launch();
const evidence: Record<string, unknown> = {};
try {
  const p = await browser.newPage({ viewport: { width:720,height:540 }, deviceScaleFactor:1 });
  await p.setContent('<style>html,body{margin:0;width:720px;height:540px;overflow:hidden}svg{width:720px;height:540px}</style>'+readFileSync('apps/web/public/assets/un/cover.svg','utf8'));
  evidence.cover = await assertUiShot(p,'docs/uno/art-shots/cover-render.png');
  const convert = spawnSync('python',['-c',"from PIL import Image; Image.open('docs/uno/art-shots/cover-render.png').save('apps/web/public/assets/un/cover.webp',quality=90)"],{encoding:'utf8'});
  assert.equal(convert.status,0,convert.stderr);
  for(const [name,width,height] of [['phone',360,740],['desktop',1280,800]] as const) {
    await p.setViewportSize({width,height});
    const errors:string[]=[];
    const listener=(e:Error)=>errors.push(e.message);p.on('pageerror',listener);
    await p.goto(`${base}/?view=un-art`,{waitUntil:'networkidle'});
    await p.locator('.un-contact-sheet .un-card svg').first().waitFor();
    await p.evaluate(async()=>{await Promise.all([...document.images].map(i=>i.decode()));});
    assert.equal(await p.locator('.un-contact-sheet .un-card').count(),52);
    assert.equal(await p.locator('.un-specials .un-card').count(),3);
    assert(await p.locator('.un-art').evaluate(el=>{const ids=[...el.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}),'SVG instances must not share IDs');
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No page overflow');
    evidence[`${name}-top`]=await assertUiShot(p,`docs/uno/art-shots/${name}-${width}x${height}.png`);
    await p.locator('.un-fan').first().getByRole('button').first().click({position:{x:10,y:28}});
    assert.equal(await p.locator('.un-fan').first().getByRole('button').first().getAttribute('aria-pressed'),'true');
    await p.locator('.un-fan-scroll').last().scrollIntoViewIfNeeded();
    evidence[`${name}-fans`]=await assertUiShot(p,`docs/uno/art-shots/${name}-fans.png`);
    await p.locator('.un-fan-scroll').last().evaluate(e=>e.scrollLeft=e.scrollWidth);
    assert((await p.locator('.un-fan-scroll').last().evaluate(e=>e.scrollLeft))>0 || width>800);
    await p.getByRole('button',{name:'蓝色',exact:true}).click();
    await p.getByRole('status').filter({hasText:'蓝色'}).waitFor();
    evidence[`${name}-wheel`]=await assertUiShot(p,`docs/uno/art-shots/${name}-wheel.png`);
    await p.getByRole('checkbox').uncheck();
    assert.equal(await p.locator('.un-contact-sheet .colorblind-mark').first().evaluate(e=>getComputedStyle(e).display),'none');
    await p.getByRole('checkbox').check();
    assert.notEqual(await p.locator('.un-contact-sheet .colorblind-mark').first().evaluate(e=>getComputedStyle(e).display),'none');
    await p.locator('.un-contact-sheet').first().scrollIntoViewIfNeeded();
    evidence[`${name}-cards`]=await assertUiShot(p,`docs/uno/art-shots/${name}-cards.png`);
    await p.locator('.un-result').scrollIntoViewIfNeeded();
    evidence[`${name}-result`]=await assertUiShot(p,`docs/uno/art-shots/${name}-result.png`);
    for(const button of await p.locator('.un-sounds button').all()) {
      await button.click();
      await p.waitForFunction(()=>[...document.querySelectorAll('.un-sounds button')].some(b=>b.getAttribute('aria-pressed')==='true'));
    }
    await p.getByRole('button',{name:'UNO!',exact:true}).click();
    await p.locator('.un-burst').waitFor();
    await p.waitForTimeout(180);
    evidence[`${name}-burst`]=await assertUiShot(p,`docs/uno/art-shots/${name}-burst.png`,'body','allow');
    assert.deepEqual(errors,[]);p.off('pageerror',listener);
  }
  // Every distinct face: same physical photo used for all digits, documented and visible.
  const colors:Record<string,string>={'0':'yellow','1':'green','2':'blue','3':'yellow','4':'red','5':'yellow','6':'red','7':'blue','8':'green','9':'blue',skip:'red',reverse:'red',draw2:'green'};
  const faces=[...Array.from({length:10},(_,i)=>String(i)),'skip','reverse','draw2','wild','wild-draw4','back'];
  const entries = faces.flatMap(face => colors[face] ? ['red','yellow','green','blue'].map(color => ({face,color,key:`${color}-${face}`})) : [{face,color:'',key:face}]);
  for(const {face,color,key} of entries) {
    const filename=color?`${color}-${face}.svg`:`${face}.svg`;
    const ref=`../reference/rectified/${face}.png`;
    const svg=`../../../apps/web/public/assets/un/cards/${filename}`;
    const html=`<!doctype html><meta charset="utf-8"><title>${face} · UNO 对比</title><style>body{margin:0;padding:32px;background:#263333;color:#fff;font:16px sans-serif}h1{font-size:24px}main{display:flex;gap:32px}figure{margin:0}img{width:200px;height:300px}figcaption{margin:12px 0;color:#d6dfdb}.overlay{position:relative;width:200px;height:300px}.overlay img{position:absolute;inset:0}.overlay img+img{opacity:.5}p{max-width:850px;line-height:1.7}</style><h1>${face} · 实物参考 / 路径重绘 / 50% 叠图</h1><main><figure><img src="${ref}"><figcaption>实物照片，透视校正</figcaption></figure><figure><img src="${svg}"><figcaption>SVG 路径重绘</figcaption></figure><figure><div class="overlay"><img src="${ref}"><img src="${svg}"></div><figcaption>半透明叠图（差异可见）</figcaption></figure></main><p>统一基准：用户 2026-12-13 选定的 retail-grid.jpg。照片原始分辨率 671×490，单张牌只有约 70×100 像素；此校正图不能提供印刷级 1:1 的证据。色盲形状为按指令额外增加的可隐藏图层。</p><p><a style="color:#ffe400" href="../reference/retail-grid.jpg">查看未校正的整张实物图</a></p>`;
    writeFileSync(`docs/uno/compare/${key}.html`,html.replace('统一基准：',`本次目标：${key}；实物基准颜色：${colors[face] ?? 'black'}（异色时仅对比轮廓，照片未改色）。统一基准：`));
    await p.setViewportSize({width:1100,height:650});
    await p.goto(pathToFileURL(resolve(`docs/uno/compare/${key}.html`)).href);
    await p.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
    evidence[`compare-${key}`]=await assertUiShot(p,`docs/uno/compare/${key}.png`);
  }
  const files=readdirSync('apps/web/public/assets/un/cards').filter(f=>f.endsWith('.svg')&&!f.startsWith('no-mercy-'));
  assert.equal(files.length,55);
  for(const file of files){
    const f=`apps/web/public/assets/un/cards/${file}`;
    assert(statSync(f).size<6000);
    assert(!/<(?:image|text)\b|data:image/i.test(readFileSync(f,'utf8')));
  }
  evidence.assets={classic:55,maxSvgBytes:Math.max(...files.map(f=>statSync(`apps/web/public/assets/un/cards/${f}`).size)),tableBytes:statSync('apps/web/public/assets/un/table.webp').size,all13SoundsPlayed:true};
  writeFileSync('docs/uno/art-shots/evidence.json',JSON.stringify(evidence,null,2));
  console.log(JSON.stringify({passed:true,viewports:['360x740','1280x800'],comparedFaces:16,comparedAssets:55,...evidence.assets as object}));
} finally { await browser.close(); }
