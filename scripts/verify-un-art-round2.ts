import { chromium } from 'playwright';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertUiShot } from './screenshot-check.ts';
import { cardArt, UN_COLORS, UN_NOMERCY_FACES } from '../apps/web/src/un/card-art.ts';

const out='docs/uno/round2';mkdirSync(`${out}/compare`,{recursive:true});mkdirSync(`${out}/shots`,{recursive:true});
const base=process.env.UN_ART_URL??'http://127.0.0.1:5188';
const dir='apps/web/public/assets/un/cards';
const rebuilt=['red-draw2.svg','yellow-draw2.svg','green-draw2.svg','blue-draw2.svg','wild-draw4.svg','back.svg'];
const refs: {face:string;file:string;native_card_width_px:number}[]=JSON.parse(readFileSync(`${out}/reference-mapping.json`,'utf8'));
assert(refs.every(r=>r.native_card_width_px>=300));
const nm:{file:string;face:string;color:string|null;reference:string}[]=JSON.parse(readFileSync(`${out}/nomercy-manifest.json`,'utf8'));
const evidence:Record<string,unknown>={};
const classic=readdirSync(dir).filter(f=>!f.startsWith('no-mercy-'));
assert.equal(classic.length,55);
for(const file of classic){
  const previous=execFileSync('git',['show',`542c061b:${dir}/${file}`]);
  const now=readFileSync(`${dir}/${file}`);
  if(rebuilt.includes(file))assert(!previous.equals(now),`Rejected card must change: ${file}`);
  else assert(previous.equals(now),`Accepted art changed: ${file}`);
}
for(const f of readdirSync(dir).filter(f=>f.endsWith('.svg'))){
  assert(statSync(`${dir}/${f}`).size<6000,f);
  assert(!/<(?:image|text)\b|data:image/i.test(readFileSync(`${dir}/${f}`,'utf8')),f);
}
for(const face of UN_NOMERCY_FACES){
  const colored=['no-mercy-colored-draw4','no-mercy-discard-color','no-mercy-skip-all'].includes(face);
  for(const c of colored?UN_COLORS:[null]) assert(statSync(`apps/web/public${cardArt(c,face).split('?')[0]}`).size>0);
}
const browser=await chromium.launch();
try{
  const p=await browser.newPage({viewport:{width:1100,height:720}});
  const rows=[...rebuilt.map(file=>({file,ref:file.endsWith('-draw2.svg')?'draw2':file.replace('.svg',''),before:`${dir}/${file}`,classic:true})),...nm.map(m=>({file:m.file,ref:m.reference.replace('.png',''),before:`apps/web/public/assets/un/drafts/${m.face}.svg`,classic:false}))];
  // Dedicated all-new-art contact sheet is also useful before the UI checks.
  const gallery=`<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:20px;background:#152929;color:white;font:15px sans-serif}.grid{display:grid;grid-template-columns:repeat(7,1fr);gap:20px}figure{margin:0}svg{width:100%;height:auto}figcaption{font-size:12px;overflow-wrap:anywhere}</style><h1>UNO · 第二轮返工</h1><div class="grid">${rows.map(r=>`<figure>${readFileSync(`${dir}/${r.file}`,'utf8')}<figcaption>${r.file}</figcaption></figure>`).join('')}</div>`;
  writeFileSync(`${out}/contact.html`,gallery);await p.setViewportSize({width:1400,height:1500});await p.setContent(gallery);
  evidence.contact=await assertUiShot(p,`${out}/shots/contact.png`);
  for(const r of rows){
    const before=r.classic?execFileSync('git',['show',`542c061b:${r.before}`]).toString():readFileSync(r.before,'utf8');
    const key=r.file.replace('.svg','');
    const b64=Buffer.from(before).toString('base64');
    const html=`<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#203333;color:#f4efe4;font:15px sans-serif}h1{font-size:22px}.row{display:flex;gap:28px}figure{margin:0}img{width:200px;height:300px}figcaption{margin-top:10px}.overlay{position:relative;width:200px;height:300px}.overlay img{position:absolute;inset:0}.overlay img+img{opacity:.5}p{max-width:950px;line-height:1.7}</style><h1>${key} · 高清实物 / 第一轮 / 第二轮 / 50% 叠图</h1><div class="row"><figure><img src="../reference/rectified/${r.ref}.png"><figcaption>实物参考（透视校正）</figcaption></figure><figure><img src="data:image/svg+xml;base64,${b64}"><figcaption>${r.classic?'第一轮未通过':'原有草稿'}</figcaption></figure><figure><img src="../../../../${dir}/${r.file}"><figcaption>本轮成品 SVG</figcaption></figure><figure><div class="overlay"><img src="../reference/rectified/${r.ref}.png"><img src="../../../../${dir}/${r.file}"></div><figcaption>第二轮 50% 叠图</figcaption></figure></div><p>参考原生牌宽 ≥300px，具体尺寸、原图、校正坐标见 reference-mapping.json。异色变体共享同种图案参考，只比较图案轮廓；未将参考照片改色。无情版保留黑边/黑椭圆，按用户要求统一纯色与干净线条，省略磨损颗粒；色盲辅助仍为独立可关图层。</p>`;
    writeFileSync(`${out}/compare/${key}.html`,html);
    await p.setViewportSize({width:1100,height:650});await p.goto(pathToFileURL(resolve(`${out}/compare/${key}.html`)).href);
    await p.evaluate(async()=>Promise.all([...document.images].map(i=>i.decode())));
    evidence[key]=await assertUiShot(p,`${out}/compare/${key}.png`);
  }
  const errors:string[]=[];p.on('pageerror',e=>errors.push(e.message));
  for(const [name,width,height] of [['phone',360,740],['desktop',1280,800]] as const){
    await p.setViewportSize({width,height});
    await p.goto(`${base}/?view=un-art`,{waitUntil:'networkidle'});
    await p.locator('.un-nm-sheet').waitFor();assert.equal(await p.locator('.un-nm-sheet .un-card').count(),16);
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    evidence[`${name}-top`]=await assertUiShot(p,`${out}/shots/${name}-${width}x${height}.png`);
    await p.locator('.un-nm-sheet').scrollIntoViewIfNeeded();
    evidence[`${name}-nm`]=await assertUiShot(p,`${out}/shots/${name}-nomercy.png`);
    await p.getByRole('checkbox').uncheck();
    assert.equal(await p.locator('.un-nm-sheet .colorblind-mark').first().evaluate(e=>getComputedStyle(e).display),'none');
    await p.getByRole('checkbox').check();
  }
  assert.deepEqual(errors,[]);
  evidence.summary={acceptedClassicUnchanged:49,rebuiltClassic:6,nomercyFaces:16,legacyFilenameAliases:3,comparisons:rows.length,nativeReferenceMinWidth:Math.min(...refs.map(r=>r.native_card_width_px)),svgMaxBytes:Math.max(...readdirSync(dir).filter(f=>f.endsWith('.svg')).map(f=>statSync(`${dir}/${f}`).size)),consolePageErrors:errors};
  writeFileSync(`${out}/evidence.json`,JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence.summary));
}finally{await browser.close();}
