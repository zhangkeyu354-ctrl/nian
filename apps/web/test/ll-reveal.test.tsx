import {test} from "vitest";
import assert from "node:assert/strict";
import {renderToStaticMarkup} from "react-dom/server";
import {apply,setup} from "../../../packages/love-letter/src/engine.ts";
import {premiumApply,premiumPublicView,premiumSetup,premiumCards} from "../../../packages/love-letter/src/premium.ts";
import {RevealReceipt} from "../src/ll/RevealReceipt.tsx";

const meta=(id:number)=>{const c=premiumCards[id as keyof typeof premiumCards];return {name:c.name,value:c.value,art:c.faces};};
const who=(i:number)=>["松枝","梨雨","棠叶","青杏","北星"][i];
const rng=(n:number)=>n-1;
test("public result explains printed 7 plus two Counts actually beating Princess 8",()=>{
 const g=premiumSetup(5,0,rng);g.deck=[];
 g.seats[0].hand=[4,8];g.seats[0].discard=[15,15];g.seats[1].hand=[9];g.seats[2].hand=[2];g.seats[3].hand=[1];g.seats[4].hand=[3];
 premiumApply(g,0,{type:"PLAY",card:4});const r=premiumPublicView(g).result!;
 assert.deepEqual(r.roundWinners,[0]);
 const html=renderToStaticMarkup(<RevealReceipt rows={r.revealed} winners={r.roundWinners} comparison={r.comparison} who={who} meta={meta}/>);
 assert.match(html,/伯爵夫人 · 7/);assert.match(html,/印值 7 ＋ 伯爵 2 ＝ 实算 9/);
 assert.match(html,/公主 · 8/);assert.match(html,/印值 8 · 实算 8/);
 assert.doesNotMatch(html,/弃牌总点/);
});
test("only tied leaders show discard totals; jointly highest discard sums explain a shared win",()=>{
 const g=premiumSetup(5,0,rng);g.deck=[];
 g.seats[0].hand=[4,7];g.seats[1].hand=[16];g.seats[2].hand=[2];g.seats[3].hand=[3];g.seats[4].hand=[1];
 g.seats[1].discard=[8];premiumApply(g,0,{type:"PLAY",card:4});const r=premiumPublicView(g).result!;
 assert.deepEqual(r.roundWinners,[1]);assert.deepEqual(r.comparison?.tiedSeats,[0,1]);
 const html=renderToStaticMarkup(<RevealReceipt rows={r.revealed} winners={r.roundWinners} comparison={r.comparison} who={who} meta={meta}/>);
 assert.match(html,/改比弃牌总点/);assert.match(html,/弃牌总点 4/);assert.match(html,/弃牌总点 7/);
 const jointly=renderToStaticMarkup(<RevealReceipt rows={r.revealed} winners={r.roundWinners} comparison={{...r.comparison!,shared:true}} who={who} meta={meta}/>);
 assert.match(jointly,/胜者各得一枚好感/);
});
test("Princess precedence is explicitly different from printed values; standard round stays compact",()=>{
 const g=premiumSetup(5,0,rng);g.deck=[];
 g.seats[0].hand=[4,18];g.seats[1].hand=[9];g.seats[2].hand=[2];g.seats[3].hand=[1];g.seats[4].hand=[3];
 premiumApply(g,0,{type:"PLAY",card:4});const r=premiumPublicView(g).result!;
 assert.deepEqual(r.roundWinners,[1]);assert.equal(r.comparison?.princessAndBishop,true);
 const html=renderToStaticMarkup(<RevealReceipt rows={r.revealed} winners={r.roundWinners} comparison={r.comparison} who={who} meta={meta}/>);
 assert.match(html,/公主在场：主教不参与本次轮末比牌/);assert.match(html,/主教 · 9/);
 const base=setup(2,0,rng);base.deck=[];base.seats[0].hand=[4,7];base.seats[1].hand=[2];apply(base,0,{type:"PLAY",card:4});
 const baseHtml=renderToStaticMarkup(<RevealReceipt rows={base.result!.revealed} winners={base.result!.roundWinners} who={who} meta={meta}/>);
 assert.doesNotMatch(baseHtml,/实算|弃牌总点|不参与本次轮末/);
});
