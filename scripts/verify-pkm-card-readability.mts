import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { CardTile } from "../apps/web/src/pkm/pkm-pieces.tsx";
import { BALL_NAME, STAGE } from "../apps/web/src/pkm/pkm-view.ts";
import { PKM_BALLS, PKM_KOREAN_CARDS, PKM_STAGES, type PkmStage } from "../packages/splendor-pokemon/src/index.ts";

const testOrigin = "http://pkm-render-test.invalid";
const input = process.env.PKM_ART_DIR;
assert(input, "传入经本人许可的本机素材目录；此测试不发布或打印图片");
const root = resolve(input);
const out = resolve(process.env.PKM_CARD_PROOF ?? "output/pkm-cards");
mkdirSync(out, { recursive: true });
const read = (file: string) => readFileSync(join(root, file));
const assets: Record<string, {file: string; width: number; height: number; source: string; sha256: string}> = JSON.parse(read("asset-preview.json").toString());
const balls: Record<string, {file: string; width: number; height: number; sha256: string}> = JSON.parse(read("ball-preview.json").toString());
const digest = (v: Buffer | string) => createHash("sha256").update(v).digest("hex");
const originals = new Map<string,{ body: Buffer; contentType: string }>();
const inject = (path: string, file: string, contentType: string, sha: string) => {
  const body = read(file);
  assert.equal(digest(body), sha, "私览素材哈希：" + file);
  originals.set(path, { body, contentType });
};
assert.equal(Object.keys(assets).length, 90);
assert.equal(Object.keys(balls).length, 6);
const artManifest = Object.fromEntries(PKM_KOREAN_CARDS.map(card => {
  const a = assets[card.id]!;
  assert.equal(a.file, card.id + ".webp"); assert.deepEqual([a.width,a.height],[600,720]);
  const src = "/__pkm-private/fit/" + a.file;
  inject(src,a.file,"image/webp",a.sha256);
  return [card.id,{ ...a, src }];
}));
const ballManifest = Object.fromEntries(PKM_BALLS.map(color => {
  const a = balls[color]!;
  assert.equal(a.file, "ball-" + color + ".png"); assert.deepEqual([a.width,a.height],[64,64]);
  const src = "/__pkm-private/balls/" + a.file;
  inject(src,a.file,"image/png",a.sha256);
  return [color,{ ...a, src, source:"korean-publisher-token-photo" }];
}));
Object.defineProperty(globalThis, "window", { configurable:true, value: {__PKM_PRIVATE_PRINT__:artManifest, __PKM_PRIVATE_BALLS__:ballManifest} });
Object.defineProperty(globalThis, "location", { configurable:true, value: {hostname:"127.0.0.1"} });

const group = (stage: PkmStage) => h("section",{className:"pkm-tier","data-tier":stage,"data-compact":true},
  h("div",{className:"pkm-tier-cap"},h("h3",null,STAGE[stage])),
  h("div",{className:"pkm-card-grid"},
    PKM_KOREAN_CARDS.filter(card => card.stage===stage).map(card => h(CardTile,{key:card.id,card,stage,selected:false,open:()=>{}}))));
const elite = h("div",{className:"pkm-elite-grid","data-compact":true},group("rare"),group("legendary"));
const market = h("div",{className:"pkm-market"},group(1),group(2),group(3),elite);
const layout = h("section",{className:"pkm-table"}, h("div",{className:"pkm-board-scroll"},market));
const markup = renderToStaticMarkup(h("main",{className:"pkm-world","data-pkm-phase":"playing","data-party":"false"},
  h("div",{className:"pkm-wrap"},layout)));
Reflect.deleteProperty(globalThis,"window"); Reflect.deleteProperty(globalThis,"location");
const css = readFileSync("apps/web/src/pkm/pkm.css","utf8");
const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0}'+css+"</style>"+markup;

const chromiumExe=process.env.PW_CHROME;
const browser = await chromium.launch({...(chromiumExe ? {executablePath:chromiumExe}:{}),args:["--no-sandbox"]});
const sizes=[[360,640],[390,753],[390,844],[844,390],[1366,768],[1920,1080]] as const;
const expected = PKM_KOREAN_CARDS.map(card => ({
  id: card.id, name: card.name, stage: STAGE[card.stage], points: String(card.points),
  reward:[card.bonus.color, String(card.bonus.amount)],
  price: PKM_BALLS.filter(color => color==="master" ? card.requiresMaster : card.cost[color]>0)
    .map(color => [color,String(color==="master"?1:card.cost[color])]),
  evolution: card.evolution ? [card.evolution.toName,card.evolution.color,String(card.evolution.amount)] : null,
  art: [600,720,assets[card.id]!.source],
}));
const sprout = expected.find(card => card.id === "pkm-069-1");
assert.deepEqual(sprout?.evolution, ["口呆花","pink","2"], "印刷参照：喇叭芽进化吃两点粉球折扣");
const lapras = expected.find(card => card.id === "pkm-131-1");
assert.deepEqual(lapras?.reward, ["red","2"], "印刷参照：拉普拉斯给两个红球折扣");
assert(lapras?.price.some(([color, amount]) => color === "master" && amount === "1"), "印刷参照：拉普拉斯需要大师球");
const errors: string[]=[];
const record: unknown[]=[];
try {
  for(const [width,height] of sizes) {
    const context=await browser.newContext({viewport:{width,height},isMobile:width<900,hasTouch:width<900,deviceScaleFactor:1});
    try {
      await context.route(testOrigin+"/**", route=>{
        const path = new URL(route.request().url()).pathname;
        if(path==="/") return route.fulfill({contentType:"text/html; charset=utf-8",body:html});
        const data=originals.get(path);
        return data ? route.fulfill(data) : route.fulfill({status:404,body:"not found"});
      });
      const page=await context.newPage();
      page.on("pageerror",e=>errors.push(e.message));
      page.on("console",e=>{if(e.type()==="error")errors.push(e.text());});
      await page.goto(testOrigin);
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(x=>x.decode()));
      });
      const actual=await page.evaluate(()=>{
        const U = {
          light(rgb: string) {
            const px = (rgb.match(/\d+(?:\.\d+)?/g) ?? []).slice(0, 3).map(x=>Number(x)/255);
            return px.map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i]!,0);
          },
          contrast(a: HTMLElement,b: HTMLElement) {
            const fg=U.light(getComputedStyle(a).color), bg=U.light(getComputedStyle(b).backgroundColor);
            return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
          },
          box(e: Element) { return e.getBoundingClientRect(); },
          contains(a:DOMRect,b:DOMRect) { return b.x>=a.x-.75&&b.y>=a.y-.75&&b.right<=a.right+.75&&b.bottom<=a.bottom+.75; },
          separate(a:DOMRect,b:DOMRect) { return a.bottom<=b.top+.75; },
          sideBySide(a:DOMRect,b:DOMRect) { return a.right<=b.left+.75; },
        };
        const cards=[...document.querySelectorAll<HTMLElement>("button[data-pkm-card]")].map(card=>{
          const C={
            one(sel:string) { return card.querySelector<HTMLElement>(sel)!; },
            t(sel:string) { return C.one(sel).textContent?.trim() ?? ""; },
            pair(node:HTMLElement) { return [node.dataset.color ?? "",node.dataset.count ?? ""]; },
            visibleLabel(node:HTMLElement) { return node.clientHeight>0 && node.scrollWidth<=node.clientWidth+1; },
          };
          const head=C.one(".pkm-card-head"), reward=C.one(".pkm-card-reward"), rewardBadge=C.one(".pkm-card-reward .pkm-badge"),
            identity=C.one(".pkm-card-identity"), name=C.one(".pkm-card-name"), score=C.one(".pkm-card-score"),
            capture=C.one(".pkm-card-costs"), evo=C.one(".pkm-card-evo"), footer=C.one(".pkm-card-footer");
          const picture=card.querySelector<HTMLImageElement>(".pkm-print-sample")!;
          const images=[...card.querySelectorAll<HTMLImageElement>(".pkm-ball-photo")];
          const feeBadges=[...capture.querySelectorAll<HTMLElement>(".pkm-badge")];
          const prices = feeBadges.map(C.pair);
          const rewardIcon=images[0]!;
          const valid = [head,reward,identity,name,score,capture,footer].every(el=>U.contains(U.box(card),U.box(el)))
            && U.separate(U.box(head),U.box(picture)) && (U.separate(U.box(picture),U.box(footer)) || U.sideBySide(U.box(picture),U.box(footer)))
            && U.separate(U.box(identity),U.box(capture)) && (!evo||U.separate(U.box(capture),U.box(evo)))
            && [name,capture,identity].every(C.visibleLabel) && (!evo || C.visibleLabel(evo))
            && Math.abs(U.box(picture).width/U.box(picture).height-5/6)<.003
            && getComputedStyle(picture).objectFit==="contain"
            && images.length === 1+prices.length+(evo?1:0)
            && images.every(img=>img.dataset.pkmBallOrigin==="korean-publisher-token-photo"
               && img.naturalWidth===64 && img.naturalHeight===64 && U.contains(U.box(card),U.box(img)));
          const label = card.getAttribute("aria-label") ?? "";
          return {
            id:card.dataset.pkmCard, name:C.t(".pkm-card-name"), stage:C.t(".pkm-card-stage"), points:C.t(".pkm-card-score"),
            reward:C.pair(rewardBadge), price:prices,
            evolution:evo?[C.t(".pkm-card-next b"),...C.pair(C.one(".pkm-card-evo .pkm-badge"))]:null,
            art:[picture.naturalWidth,picture.naturalHeight,picture.dataset.artOrigin],
            accessibleName:label,
            cardWidth:U.box(card).width, rewardWidth:U.box(rewardIcon).width,
            minCostWidth:Math.min(...feeBadges.map(x=>U.box(x.querySelector(".pkm-ball-icon")!).width)),
            priceFont:parseFloat(getComputedStyle(feeBadges[0]!).fontSize),
            contrast:[U.contrast(rewardBadge,reward),U.contrast(name,footer),
              Math.min(...feeBadges.map(x=>U.contrast(x,footer))),U.contrast(C.one(".pkm-card-caption"),footer)],
            valid,
          };
        });
        return { cards, overflow:document.documentElement.scrollWidth-innerWidth, scale:visualViewport?.scale };
      });
      assert.equal(actual.cards.length,90);
      assert.equal(actual.scale,1);
      assert(actual.overflow<=1);
      // Fixture's DOM order follows display tiers rather than catalog species IDs.
      for(const target of expected) {
        const r=actual.cards.find(card=>card.id===target.id)!;
        const {accessibleName,cardWidth,rewardWidth,minCostWidth,priceFont,contrast,valid,...fields}=r;
        assert.deepEqual(fields,target,target.id+"："+width+"x"+height);
        assert(valid,target.id+" 多区域遮挡或牌图变形："+JSON.stringify(r));
        assert(cardWidth>=75 && rewardWidth>=21 && minCostWidth>=15 && priceFont>=12);
        assert(Math.min(...contrast)>=4.5,target.id+" 关键信息对比不足:"+ JSON.stringify(contrast));
        const color=target.reward[0]! as keyof typeof BALL_NAME;
        assert(accessibleName.includes(target.name)&&accessibleName.includes(target.stage)
          && accessibleName.includes(target.points+"分") && accessibleName.includes("奖励永久折扣："+BALL_NAME[color]+" "+target.reward[1])
          && accessibleName.includes("捕捉费用："));
        for (const [costColor, amount] of target.price)
          assert(accessibleName.includes(BALL_NAME[costColor as keyof typeof BALL_NAME]+" "+amount));
        if(target.evolution) assert(accessibleName.includes("进化成"+target.evolution[0]+"需要"+BALL_NAME[target.evolution[1] as keyof typeof BALL_NAME]+"永久折扣 "+target.evolution[2]));
      }
      const t=actual.cards[0]!;
      assert((await page.getByRole("button",{name:t.accessibleName,exact:true}).count())>=1);
      const digest = {
        viewport:[width,height], deck:actual.cards.length, evolves:actual.cards.filter(c=>c.evolution).length,
        requiresMaster:actual.cards.filter(c=>c.price.some(([c])=>c==="master")).length,
        minCardWidth:+Math.min(...actual.cards.map(c=>c.cardWidth)).toFixed(2),
        minRewardWidth:Math.min(...actual.cards.map(c=>c.rewardWidth)), minFeeWidth:Math.min(...actual.cards.map(c=>c.minCostWidth)),
        minContrast:+Math.min(...actual.cards.flatMap(c=>c.contrast)).toFixed(2),
      };
      console.log(JSON.stringify(digest));
      record.push({summary:digest,cards:actual.cards});
    } finally { await context.close(); }
  }
  assert.deepEqual(errors,[]);
} finally {
  writeFileSync(join(out,"逐卡_540渲染.json"),JSON.stringify({cssSha256:digest(css),record,errors},null,2)+"\n");
  await browser.close();
}
