import {createRequire} from 'node:module';const {chromium}=createRequire('E:/DBD-deep-sea/package.json')('playwright');
const b=await chromium.launch(),O='D:/claude-tmp/dsv/';
for(const [n,w,h] of [['card',720,540],['wide',960,540]]){const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});await p.goto('http://127.0.0.1:3310/deep-sea.html');await p.waitForTimeout(500);
 await p.evaluate(([w,h])=>{document.querySelector('#gate .rest').remove();const S=document.querySelector('#gate').style,f=w>800?165:138;S.cssText='padding:0;overflow:hidden;display:block';const fl=document.querySelector('.fleet'),t=document.querySelector('#gate h1');
  fl.style.cssText='position:absolute;left:0;right:0;bottom:4px;--fw:'+f+'px';S.setProperty('--fw',f+'px');t.style.cssText='position:absolute;left:0;right:0;top:'+(w>800?14:16)+'px;margin:0;font-size:'+(w>800?128:122)+'px;letter-spacing:.03em;-webkit-text-stroke:3px #fff3d0;text-shadow:0 3px 0 #c98a37,0 7px 0 #7a4b16,0 11px 0 #4a2a0c,0 18px 26px #000d;z-index:3';
  scene(h-46,.3);const d=document.querySelector('#deep');document.querySelectorAll('#deep img').forEach(e=>{e.style.animation='none';e.style.opacity=0});const C=document.querySelector('#cabin');const k=w>800?1.02:1.0;
  const wh=d.querySelector('img[src*=whale]');wh.style.cssText='position:absolute;opacity:1;animation:none;width:'+(w>800?.54:.74)*w+'px;left:'+(w>800?.225:.12)*w+'px;top:'+h*.35+'px;transform:rotate(-7deg)';document.querySelector('#dim').style.opacity=.35;document.querySelector('#dark').style.opacity=0;
  document.querySelectorAll('.w').forEach((e,i)=>e.classList.toggle('on',i<2))},[w,h]);
 await p.waitForTimeout(2200);await p.screenshot({path:O+'ds-'+n+'.png'})}
await b.close()
