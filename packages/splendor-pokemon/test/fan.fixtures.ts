/** Synthetic QA values only. These are not creator, publisher, Korean or playable release data. */
import {createHash} from "node:crypto";
import { PKM_COLORS,type FanCatalog,type FanEffect,type FanEntry,type FanTier } from "../src/index.ts";
const p=[94,3,15,6,18,6,9,150,65,150,149,142,71,719,807];
const zero={red:0,blue:0,black:0,pink:0,yellow:0};
export function syntheticFan():FanCatalog{
 const rows:FanEntry[]=p.map((dex,i)=>{const s=String(i+1).padStart(2,"0");return{id:"fan-mg-"+s,artId:"mg-"+s,kind:"mega",dex,name:"测试形态"+s,masterCost:i===7?1:0,points:7,cost:{...zero,blue:i===7?1:0},bonus:{color:PKM_COLORS[i%5],amount:2},plus:i>=10,parent:dex===719?"fan-lg-dia":dex===807?"fan-lg-zer":"pkm-"+String(dex).padStart(3,"0")+"-1"};});
 const effects:FanEffect[]=["tm","dex","potion","candy","stone","spray"];
 for(let i=0;i<30;i++){const ef=effects[Math.floor(i/5)],tier=(Math.floor(i/10)+1) as FanTier,num=String(i+1).padStart(2,"0");
 rows.push({id:"fan-sh-"+num,kind:"shop",artId:"shop-"+ef,tier,effect:ef,dex:0,masterCost:0,name:"测试道具"+num,points:1,cost:{...zero},bonus:{color:PKM_COLORS[i%5],amount:ef==="potion"?2:ef==="dex"?0:1},...(ef==="spray"?{sacrifice:["red","red"]}:{})});}
 for(const [tag,dex,replaces] of [["dia",719,"pkm-146-1"],["zer",807,"pkm-144-1"]] as const) rows.push({id:"fan-lg-"+tag,kind:"alternate",artId:"lg-"+tag,dex,replaces,masterCost:1,name:"替入测试"+tag,points:2,cost:{...zero},bonus:{color:"yellow",amount:2}});
 return {mode:"test-fixture",basis:"独立自造的测试牌值，仅供自动测试。",entries:rows,revision:createHash("sha256").update(JSON.stringify(rows)).digest("hex")};
}

