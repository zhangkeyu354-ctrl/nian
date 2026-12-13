import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertUiShot } from './screenshot-check.ts';
import { flipArt, type FlipSide, type FlipColor, type FlipFace } from '../apps/web/src/un/card-art.ts';

const out='docs/uno/flip', dir='apps/web/public/assets/un/cards/flip';
mkdirSync(`${out}/compare`,{recursive:true});mkdirSync(`${out}/shots`,{recursive:true});
const rows: {file:string;side:FlipSide;color:FlipColor|null;face:FlipFace;bytes:number}[]=JSON.parse(readFileSync(`${out}/manifest.json`,'utf8'));
const refs: {card:string;source:string;native_card_width_px:number}[]=JSON.parse(readFileSync(`${out}/reference-mapping.json`,'utf8'));
assert.equal(rows.length,108);assert.equal(new Set(rows.map(r=>r.file)).size,108);
assert.equal(readdirSync(dir).length,108);assert(refs.every(r=>r.native_card_width_px>=300));
const evidence:Record<string,unknown>={base:process.env.UN_ART_URL??'http://127.0.0.1:3398',baseline:'4265cd24'};
for (const r of rows) {
  const text=readFileSync(`${dir}/${r.file}`,'utf8');
  assert(statSync(`${dir}/${r.file}`).size<6000,r.file);
  assert(/viewBox="0 0 200 300"/.test(text),r.file);
  assert(!/<(?:image|text)\b|data:image|font-family/i.test(text),r.file);
  assert.equal(flipArt(r.side,r.color,r.face),`/assets/un/cards/flip/${r.file}`);
  assert.equal(/colorblind-mark/.test(text),r.color!==null);
}
assert.throws(()=>flipArt('light','pink','1'),/UNKNOWN_CARD/);
assert.throws(()=>flipArt('dark','red','1'),/UNKNOWN_CARD/);
assert.throws(()=>flipArt('light',null,'wild-draw-color'),/UNKNOWN_CARD/);
const oldDir='apps/web/public/assets/un/cards';
const oldFiles=readdirSync(oldDir).filter(f=>f.endsWith('.svg'));
for (const file of oldFiles) assert(execFileSync('git',['show',`4265cd24:${oldDir}/${file}`]).equals(readFileSync(`${oldDir}/${file}`)),`Prior art changed: ${file}`);
assert.equal(execFileSync('git',['diff','4265cd24','--','packages','apps/server','apps/web/src/GameHall.tsx','apps/web/src/GameLobby.tsx','apps/web/src/main.tsx','apps/web/src/un/Uno.tsx','apps/web/src/un/un-net.ts','apps/web/src/un/uno.css']).toString(),'');

const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:760,height:480}});
  const comparisonRows=[];
  for (const r of rows) {
    const key=r.file.replace('.svg',''),ref=refs.find(s=>s.card===key)!;
    const svgUrl=`../../../../${dir}/${r.file}`;
    const html=`<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:22px;background:#203333;color:#f7f0df;font:14px sans-serif}h1{font-size:20px;margin:0 0 16px}.row{display:flex;gap:24px}figure{margin:0}img,.overlay{width:200px;height:300px}figcaption{margin-top:8px}.overlay{position:relative}.overlay img{position:absolute;inset:0}.overlay img+img{opacity:.5}p{font-size:12px;line-height:1.5}</style><h1>${key}</h1><div class="row"><figure><img src="../reference/rectified/${key}.jpg"><figcaption>实物 · 透视校正</figcaption></figure><figure><img src="${svgUrl}"><figcaption>SVG · 色盲层开启</figcaption></figure><figure><div class="overlay"><img src="../reference/rectified/${key}.jpg"><img src="${svgUrl}"></div><figcaption>50% 叠图</figcaption></figure></div><p>原图 ${ref.source}；裁切前单牌短边 ${ref.native_card_width_px}px。照片未改色；拍摄偏色、反光与印刷渐变需结合原图判断。角标按 22px 露出要求内移；色盲形状是独立可关层。</p>`;
    writeFileSync(`${out}/compare/${key}.html`,html);
    await page.goto(pathToFileURL(resolve(`${out}/compare/${key}.html`)).href);
    await page.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
    comparisonRows.push({file:r.file,shot:await assertUiShot(page,`${out}/compare/${key}.png`)});
  }
  evidence.comparisons=comparisonRows;
  writeFileSync(`${out}/compare/index.html`,`<!doctype html><meta charset="utf-8"><title>UNO Flip · 108 张逐牌对比</title><style>body{font:16px sans-serif;background:#203333;color:white;padding:24px}a{color:#ffe366}ul{columns:4;line-height:2}</style><h1>UNO Flip · 原版 / SVG / 叠图</h1><ul>${rows.map(r=>`<li><a href="${r.file.replace('.svg','.html')}">${r.file}</a></li>`).join('')}</ul>`);
  for (const side of ['light','dark']) {
    const html=`<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:22px;background:#203333;color:white;font:12px sans-serif}h1{font-size:24px}.grid{display:grid;grid-template-columns:repeat(13,1fr);gap:12px}figure{margin:0}img{width:90px;height:135px}figcaption{overflow-wrap:anywhere;max-width:90px;min-height:38px;margin-top:5px}</style><h1>UNO Flip · ${side} · 54</h1><div class="grid">${rows.filter(r=>r.side===side).map(r=>`<figure><img src="../../../${dir}/${r.file}"><figcaption>${r.file}</figcaption></figure>`).join('')}</div>`;
    writeFileSync(`${out}/contact-${side}.html`,html);await page.setViewportSize({width:1380,height:1100});
    await page.goto(pathToFileURL(resolve(`${out}/contact-${side}.html`)).href);
    await page.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
    evidence[`contact-${side}`]=await assertUiShot(page,`${out}/shots/contact-${side}.png`);
  }
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  for (const [name,width,height] of [['phone',360,740],['desktop',1280,800]] as const) {
    await page.setViewportSize({width,height});
    await page.goto(`${evidence.base}/?view=un-art`,{waitUntil:'networkidle'});
    await page.locator('.un-flip-gallery').waitFor();
    assert.equal(await page.locator('.un-flip-sheet .un-card').count(),108);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const ids=await page.locator('.un-flip-gallery [id]').evaluateAll(es=>es.map(e=>e.id));
    assert.equal(ids.length,new Set(ids).size,'Inline SVG IDs must be unique');
    const sizes=await page.locator('.un-flip-hand .colorblind-mark').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect(),c=e.closest('.un-card')!.getBoundingClientRect();return {x:r.x-c.x,right:r.right-c.x,width:r.width};}));
    assert(sizes.every(b=>b.x>=0&&b.right<=22&&b.width>=5),'Aid must fit exposed strip');
    const indices=await page.locator('.un-flip-sheet .flip-corner-index').evaluateAll(es=>es.flatMap(e=>{
      const r=e.getBoundingClientRect(),c=e.closest('.un-card')!.getBoundingClientRect();
      return r.y-c.y<c.height/2?[{left:(r.left-c.left)*100/c.width,right:(r.right-c.left)*100/c.width}]:[];
    }));
    assert.equal(indices.length,106); // two plain wilds use a miniature quadrant instead of an index.
    assert(indices.every(b=>b.left>0&&b.right<=22.5),'Complete index must fit 22px exposed at 100px card width');
    const wildIndices=await page.locator('.un-flip-sheet .flip-wild-index').evaluateAll(es=>es.map(e=>{
      // DOM bounds rotate the ellipse's rectangular box and overestimate ink.
      // Use the exact transformed ellipse extent, including its visible stroke.
      const ellipse=e.querySelector('ellipse') as SVGEllipseElement;
      const m=ellipse.getScreenCTM()!,c=e.closest('.un-card')!.getBoundingClientRect();
      const center=m.a*ellipse.cx.baseVal.value+m.c*ellipse.cy.baseVal.value+m.e;
      const radius=Math.hypot(m.a*ellipse.rx.baseVal.value,m.c*ellipse.ry.baseVal.value);
      const stroke=Number.parseFloat(getComputedStyle(ellipse).strokeWidth)/2*Math.hypot(m.a,m.c);
      return (center+radius+stroke-c.left)*100/c.width;
    }));
    assert.equal(wildIndices.length,2);assert(wildIndices.every(right=>right<=22));
    for (const side of ['light','dark']) {
      const section=page.locator(`.un-flip-${side}`);
      await section.locator('h3').evaluate(e=>e.scrollIntoView({block:'start'}));
      evidence[`${name}-${side}-hands`]=await assertUiShot(page,`${out}/shots/${name}-${width}x${height}-${side}-hands.png`);
      await section.locator('.un-flip-sheet').evaluate(e=>e.scrollIntoView({block:'start'}));
      evidence[`${name}-${side}-cards`]=await assertUiShot(page,`${out}/shots/${name}-${width}x${height}-${side}-cards.png`);
    }
    for (const width of ['28','34','22']) {await page.locator('.un-flip-exposure select').selectOption(width);assert.equal(await page.locator('.un-flip-hand').first().evaluate(e=>(e as HTMLElement).style.width),`${Number(width)*6+100}px`);}
    await page.getByRole('checkbox').uncheck();
    assert.equal(await page.locator('.un-flip-sheet .colorblind-mark').first().evaluate(e=>getComputedStyle(e).display),'none');
    await page.getByRole('checkbox').check();
    for(const r of rows){const response=await page.request.get(`${evidence.base}${flipArt(r.side,r.color,r.face)}`);assert.equal(response.status(),200,r.file);assert((await response.text()).includes('<svg'));}
  }
  assert.deepEqual(errors,[]);evidence.browserErrors=errors;
  evidence.assets={count:rows.length,maxBytes:Math.max(...rows.map(r=>statSync(`${dir}/${r.file}`).size)),minNativeReferenceWidth:Math.min(...refs.map(r=>r.native_card_width_px)),priorArtUnchanged:oldFiles.length};
  writeFileSync(`${out}/verification.json`,JSON.stringify(evidence,null,2)+'\n');
  console.log('PASS: 108 SVGs, 108 reference comparisons, both viewports, 22–34px hand strips, hidden aid layer, all URLs, prior art/protected source unchanged.');
} finally {await browser.close();}
