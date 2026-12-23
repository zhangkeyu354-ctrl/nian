import type { Play } from "./engine.ts";
/** 胡闹咖啡厅的演出时长。网页按它演，服务器按它让人机等、按它推迟派对房总结算；改时长只改这里。 */

/** 店员走一格 */
export const STEP_MS=300;
/** 端出一杯；最后一杯端完再报数 */
export const CUP_MS=520;
/** 新小票飞到各家 */
export const SLIP_MS=620;
/** 客人气走 */
export const ANGRY_MS=1150;
/** 打烊结账演完、看一眼，派对房再弹总结算 */
export const FINAL_MS=8000;

/** 出餐分几段：端杯 → 送新单 → 气走。返回每段从第几毫秒开始 */
export function serveBeats(p:Extract<Play,{kind:"serve"}>){
 const cups=p.drinks.length?p.drinks.length*CUP_MS+380:0;
 const slips=p.dispatch.length||p.refill||p.rescue?SLIP_MS:0;
 return {slipAt:cups,angryAt:cups+slips,end:cups+slips+(p.angry.length?ANGRY_MS:0)};
}
/** 这件事演多久。mine：自己做的，已经看过一遍的就不再等 */
export function showMs(p:Play|undefined,mine=false):number{
 switch(p?.kind){
 case "place":return 380;
 case "route":return p.cells.length*STEP_MS+240;
 case "pour":return mine?0:520;
 case "serve":return serveBeats(p).end;
 case "upgrade":return 900;
 case "cake":case "trade":return 800;
 default:return 0;
 }
}
