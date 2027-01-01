// Build only after the engine has settled. Never send an ongoing player's goal or hand.
import { goalText, leader, teamOf, worth, type State } from "./engine.ts";
import { MAPS } from "./map.ts";
export type RichReceipt = {
  id:string; map:string; mode:string; round:number; team:boolean;
  rows:{seat:number;name:string;team:number;out:boolean;assets:number;rent:number;biz:number;games:number;maxRent:number;goal:string;done:boolean;awards:string[]}[];
};
export function richReceipt(s:State, names:string[], id:string):RichReceipt|null {
  if(!s.over)return null;
  return {id,map:MAPS[s.map].name,mode:s.mode.goal?"抢先达标":s.mode.knock?"破产出局":"比总资产",round:s.round,team:!!s.mode.team,
    rows:leader(s).map(seat=>{const p=s.players[seat];return {seat,name:names[seat]??"玩家",team:teamOf(s,seat),out:!!p.out,assets:worth(s,seat),
      rent:p.stat.rent??0,biz:p.stat.biz??0,games:p.stat.miniWin??0,maxRent:p.stat.maxRent??0,
      goal:goalText(s,seat),done:s.goals.includes(seat),awards:s.awards.filter(a=>a.p===seat).map(a=>a.name)};})};
}
