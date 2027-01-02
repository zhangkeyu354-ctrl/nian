// Run against a local server only: SC_CHROME=/usr/bin/chromium ENTRY_TEST_URL=... npx tsx scripts/verify-sc-clues.mts
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";
import type { SCAck, SCSnapshot, SCAction } from "../packages/shared/src/sc-protocol.ts";
const url = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3210";
assert(["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname), "Use an isolated local test server");
const browser = await chromium.launch({ executablePath: process.env.SC_CHROME || undefined });
const peers = Array.from({length: 3}, () => io(url, {transports:["websocket"], reconnection:false}));
async function ask(i: number, event: string, data: object) {
  const reply = await peers[i].timeout(8000).emitWithAck("sc:" + event, data) as SCAck;
  assert(reply.ok, event + ": " + reply.error);
  return reply;
}
try {
  const code = (await ask(0, "create", {})).code!;
  const auth: {code:string; token:string}[] = [];
  for (let i = 0; i < 3; i++) auth.push({code, token:(await ask(i,"claim",{code, name:"验收" + i})).token!});
  const state = async (i:number) => (await ask(i,"join",auth[i])).snapshot as SCSnapshot;
  async function act(i:number, action: SCAction) {
    const snap = await state(i);
    return ask(i,"action",{...auth[i], version:snap.version, seq:snap.nextSeq, action});
  }
  for (let i=0; i<3; i++) await act(i,{type:"READY_LOBBY"});
  await act(0,{type:"START"});
  const pages = await Promise.all([0,1].map(async i => {
    const ctx = await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await ctx.addInitScript(([key,token])=>localStorage.setItem(key,token),["sc:"+code,auth[i].token]);
    const page=await ctx.newPage();
    await page.goto(url+"/?game=sc&room="+code);
    await page.locator(".sc-board .leaf-0 button").waitFor();
    return page;
  }));
  const [writer, reader] = pages;
  const words = ["甲乙丙丁戊己庚辛","壹贰叁肆伍陆柒捌","甲乙丙丁ABCD","壹贰叁肆伍陆柒玖"];
  // Editable clues must still open the IME/input; other seats may not see them yet.
  await writer.locator(".leaf-0 button").tap();
  const input = writer.locator(".leaf-0 input");
  await input.fill(words[0]);
  await input.press("Enter");
  await writer.locator(".leaf-0 button.written").waitFor();
  assert.equal((await state(0)).view?.own?.clues[0],words[0]);
  for (let leaf=1; leaf<4; leaf++) await act(0,{type:"CLUE",leaf,text:words[leaf]});
  await act(0,{type:"READY",done:true});
  await writer.getByRole("button",{name:"第 4 片叶子，查看完整提示词："+words[3]}).tap();
  await writer.locator(".sc-pair-guide strong",{hasText:words[3]}).waitFor();
  assert(!JSON.stringify((await state(1)).view).includes(words[3]), "other seat received private draft");
  assert(!(await reader.locator(".sc-board").innerHTML()).includes(words[3]), "other seat saw private draft, including accessible names");
  for(let i=1;i<3;i++){
    for(let leaf=0;leaf<4;leaf++) await act(i,{type:"CLUE",leaf,text:"另席"+i+leaf});
    await act(i,{type:"READY",done:true});
  }
  await reader.getByRole("button",{name:"第 1 片叶子，查看完整提示词："+words[0]}).waitFor();
  assert.equal((await state(1)).view?.answer,null);
  assert.equal(await reader.locator(".sc-grid .sc-word-card").count(),0,"empty board showed solution");
  for (const [width,height] of [[320,650],[390,844],[844,390],[1280,800]]) {
    await reader.setViewportSize({width,height});
    for (let leaf=0;leaf<4;leaf++) {
      const button=reader.locator(".leaf-"+leaf+" button");
      // Verify the actual glyph line boxes are inside the white strip, including after rotation.
      const fits = await button.evaluate(el=>{
        const range=document.createRange();range.selectNodeContents(el);
        const rect=el.parentElement!.getBoundingClientRect();
        return [...range.getClientRects()].every(r=>r.width>0 && r.height>0 && r.left>=rect.left-1 && r.top>=rect.top-1 && r.right<=rect.right+1 && r.bottom<=rect.bottom+1);
      });
      assert(fits,`${width}x${height} leaf ${leaf+1} clipped`);
      if(width===1280) {await button.focus();await button.press("Enter");} else await button.tap();
      await reader.locator(".sc-pair-guide strong",{hasText:words[leaf]}).waitFor();
      assert.equal(await button.getAttribute("aria-expanded"),"true");
      assert.equal(await reader.locator(".sc-pair-guide small").textContent(),"待放卡 + 待放卡");
    }
  }
  // Looking at clues is local. It must never place a card, use a turn, or reveal an answer.
  const snap=(await state(1)).view!;
  assert.equal(snap.phase,"SOLVE"); assert(snap.placements.every(p=>p===null));
  assert.equal(snap.answer,null); assert.equal(snap.own,null);
  for (let attempt=0; attempt<2; attempt++) {
    const board=(await state(1)).view!;
    if(board.phase === "REVEAL") break;
    const unused=board.candidates.filter(c => !board.placements.some(p=>p?.token===c.token));
    for(let slot=0;slot<4;slot++) if(!board.placements[slot]) await act(1,{type:"MOVE",slot,token:unused.shift()!.token});
    await act(1,{type:"SUBMIT"});
  }
  await reader.locator(".sc-reveal").waitFor();
  await reader.locator(".leaf-2 button").click();
  await reader.locator(".sc-pair-guide strong",{hasText:words[2]}).waitFor();
  await reader.getByRole("button",{name:"第 1 片叶子，查看完整提示词：另席10"}).waitFor({timeout:10000});
  assert.equal(await reader.locator(".sc-pair-guide strong").count(),0, "old round's clue stayed open");
  console.log("PASS: 4 strips × 4 sizes, keyboard and touch, own readback, private drafts, existing clue editing, solving, reveal and next-round reset");
} finally { peers.forEach(p=>p.disconnect()); await browser.close(); }
