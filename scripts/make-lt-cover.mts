/** 手绘平涂套色封面；运行：npx tsx scripts/make-lt-cover.mts */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const INK='#2a211c', PAPER='#f3e6c9', RED='#c2452d', OCHRE='#d69a35', TEAL='#3f6b67', BROWN='#8a5631', WALL='#33241d';
const SERIF="KaiTi, STKaiti, 'Kaiti SC', 'Songti SC', SimSun, serif";
const path=(d:string,c:string)=>`<path d="${d}" fill="${c}"/>`;
const ellipse=(x:number,y:number,rx:number,ry:number,c:string)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
function back(x:number,y:number,r:number,s=1){return `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})"><rect x="3" y="3" width="56" height="79" rx="4" fill="${INK}"/><rect width="56" height="79" rx="4" fill="${PAPER}"/><rect x="4" y="4" width="48" height="71" rx="2" fill="${RED}"/>${Array.from({length:4},(_,j)=>Array.from({length:3},(_,i)=>path(`M${12+i*16} ${12+j*17}l5 6-5 6-5-6z`,PAPER)).join('')).join('')}</g>`;}
function cup(x:number,y:number,s=1,poison=false){const c=poison?TEAL:OCHRE;return `<g transform="translate(${x} ${y}) scale(${s})">${path('M28 8h10q14 1 11 15-2 12-16 10v-7q8 1 9-6 1-6-7-5z',c)}${path('M0 0h34l-3 34q-2 9-13 9T3 34z',c)}${path('M3 0h28v6H3z',INK)}${path('M13 40h9v10h11v5H3v-5h10z',c)}</g>`;}
function patron(k:number,x:number,y:number,angle:number){
const coat=[TEAL,BROWN,INK,PAPER][k];
let hat='',features='';
if(k===0){hat=path('M-44-31q-2-57 43-57 39 2 43 57z',RED)+`<rect x="-48" y="-39" width="94" height="17" rx="6" fill="${RED}"/>`+path('M-29-68l3-12h5l-3 12zm16-5 2-12h5l-2 12zm17 0v-12h5v12z',BROWN);features=path('M-41 9q4 63 39 65 35-5 43-65L22 23 0 18-22 25z',PAPER)+path('M-22 25q20-14 42 0l-21 8z',BROWN);}
if(k===1){hat=Array.from({length:7},(_,i)=>{const a=(i*30+180)*Math.PI/180;return ellipse(Math.cos(a)*44,-20+Math.sin(a)*39,17,18,OCHRE)}).join('');features=path('M-38 47q37 14 76-2l-6 20-29 6-8 27-15-8 5-23-25-4z',RED);}
if(k===2){hat=path('M-34-96h64l5 66h-73z',INK)+path('M-35-44h68v12h-68z',RED)+`<rect x="-56" y="-32" width="111" height="12" rx="4" fill="${INK}"/>`;features=path('M-27 18q13-13 26 0 15-13 28 0-12 12-27 1-12 12-27-1z',INK)+ellipse(0,40,9,12,INK);}
if(k===3){hat=ellipse(-30,-49,22,24,PAPER)+ellipse(0,-62,27,27,PAPER)+ellipse(31,-49,22,24,PAPER)+path('M-37-48h75v27h-75z',PAPER)+path('M-37-27h75v6h-75z',OCHRE);features=path('M-15 34l11-3 9 4 11-2v5l-11 2-10-4-10 3z',INK);}
const eyes=k===1?path('M-28-7l21 5-2 5-20-5zm37 5 21-9 2 5-21 9z',INK):ellipse(-19,-3,k===2?4:3.5,k===2?5:4,INK)+ellipse(19,-3,k===2?4:3.5,k===2?5:4,INK);
return `<g transform="translate(${x} ${y}) rotate(${angle})">${path('M-71 157l6-71q3-36 62-36 62 0 70 39l9 68z',coat)}${k===2?path('M-25 57 0 112 25 57 0 67z',PAPER)+path('M-15 67 0 76 15 67 0 86z',RED):''}${k===3?path('M-34 66h65l16 91h-95z',OCHRE):''}${ellipse(2,6,k===3?53:45,55,OCHRE)}${ellipse(-1,3,k===3?51:43,54,PAPER)}${ellipse(-30,17,8,5,RED)}${ellipse(30,17,8,5,RED)}${eyes}${features}${hat}${k===0?path('M-28-16l20-5 1 5-20 5zm38-6 20 7-2 5-20-7z',INK):''}${k===2?path('M-29-15l19-7 2 4-19 7zm39-7 19 5-1 5-19-6z',INK):''}</g>`;
}
function scene(){return `
${path('M72 355V208q0-22 22-22h63q23 0 23 23v146zm408 0V197q0-20 21-20h69q20 0 20 20v158z',BROWN)}
${patron(0,118,240,-10)}${patron(2,451,221,8)}${patron(1,287,208,9)}${patron(3,594,277,-9)}
${path('M111 422h440l-14 99h-34l-21-77H191l-26 77h-33z',INK)}
${ellipse(350,420,287,93,INK)}${ellipse(350,401,287,91,BROWN)}${ellipse(347,394,281,84,OCHRE)}
${path('M94 390q236-30 507 2v5q-270-28-507-1zm33 38q204-22 443-2v4q-232-17-443 3z',BROWN)}
${back(282,350,-17,.78)}${back(333,362,12,.78)}${back(228,366,-30,.78)}
${cup(417,358,.83,true)}${ellipse(198,446,23,29,PAPER)}${ellipse(489,456,23,30,PAPER)}${cup(184,419,.75)}${cup(474,429,.78)}
${path('M80 329q11-22 33-9l73 46-10 27-83-33z',TEAL)}${path('M173 361q12-12 26-5l35 9 16-2q8 1 5 8l-20 6 16 8q5 7-3 9l-24-6-25 1q-23-2-26-28z',PAPER)}
${path('M551 357q-14-26-26-19l-24 29 14 23 33-13z',PAPER)}${path('M569 355q13-22 26-10l-16 44-37 4-6-19z',PAPER)}
<g transform="translate(515 323) rotate(-8)">${cup(0,0,.9)}${path('M-8 21q9-8 15 2l5 16q-8 11-17 2z',PAPER)}</g>
${path('M501 310l-8-11 4-3 7 11zm45-3 5-13 4 2-5 13zm-55 55-11 5-2-4 11-5z',OCHRE)}
`;}
function cover(w:number,h:number){const wide=w>800;return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="${WALL}"/>
${path(wide?'M406 0h12v630h-12zm620 0h10v630h-10z':'M42 0h9v540h-9zm626 0h9v540h-9z',INK)}
<g transform="${wide?'translate(401 68)':'translate(0 0)'}"><circle cx="355" cy="226" r="180" fill="${BROWN}"/>${path('M352 0h6v111h-6z',INK)}${path('M313 117q40-45 82 0z',INK)}${path('M333 119h44l-9 18h-25z',PAPER)}${scene()}</g>
${wide?`<g fill="${PAPER}" font-family="${SERIF}" font-size="124" font-weight="900"><text x="59" y="259">吹牛</text><text x="59" y="399">酒馆</text></g>${path('M71 431h230v5H71zm64 13h106v3H135z',RED)}`:`<text x="169" y="105" fill="${PAPER}" font-family="${SERIF}" font-size="88" font-weight="900" letter-spacing="5">吹牛酒馆</text>`}
</svg>`;}
const outDir='art-originals/liars-tavern';
mkdirSync(outDir,{recursive:true});
const browser=await chromium.launch();
try{for(const [kind,w,h] of [['card',720,540],['wide',1120,630]] as const){
const svg=cover(w,h);writeFileSync(`${outDir}/lt-${kind}.svg`,svg);
const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
await page.setContent(`<body style="margin:0">${svg}</body>`);
const data=await page.evaluate(async({svg,w,h})=>{await document.fonts.ready;const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d')!.drawImage(img,0,0);return c.toDataURL('image/webp',.95);},{svg,w,h});
writeFileSync(`apps/web/public/assets/hall/lt-${kind}.webp`,Buffer.from(data.split(',')[1],'base64'));
// 预览实际压缩后的 WebP；临时截图不写入原稿目录。
await page.setContent(`<body style="margin:0"><img src="${data}" width="${w}" height="${h}"></body>`);await page.locator('img').evaluate(async(e:HTMLImageElement)=>e.decode());
const preview=join(tmpdir(),`lt-${kind}-preview.png`);await page.screenshot({path:preview});console.log(`已生成 ${kind}：${w}×${h}；预览 ${preview}`);await page.close();
}}finally{await browser.close();}
console.log('修改文件：scripts/make-lt-cover.mts、art-originals/liars-tavern/lt-card.svg、lt-wide.svg，以及大厅 lt-card.webp、lt-wide.webp。画面：圆木桌旁四位酒客，船长压牌、卷毛婶怀疑、高帽先生惊讶、面包师端杯发抖，配红色扣牌、金色酒杯与青绿毒酒杯；纯手写 SVG 平涂，无 AI 生图。');

