import type {Animal,Habitat} from "./types.ts";
import type {ScenarioGoal} from "./scenario-catalog.ts";

export const SCENARIO_ANIMAL:Record<Animal,string>={bear:"灰熊",elk:"马鹿",salmon:"鲑鱼",hawk:"鵟鹰",fox:"赤狐"};
export const SCENARIO_HABITAT:Record<Habitat,string>={mountain:"山地",forest:"森林",prairie:"草原",wetland:"湿地",river:"河流"};
export function describeScenarioGoal(g:ScenarioGoal):string{
 const animals=(a:readonly Animal[])=>a.map(x=>SCENARIO_ANIMAL[x]).join("、");
 const lands=(a:readonly Habitat[])=>a.map(x=>SCENARIO_HABITAT[x]).join("、");
 const threshold=(names:string,count:number,all:number,n:number)=>count===all
   ?names+"每种至少 "+n+" 分"
   :all===1?names+"至少 "+n+" 分":"至少 "+count+" 种各得 "+n+" 分（"+names+"）";
 switch(g.kind){
  case "nature": return "结束时保留至少 "+g.points+" 枚自然标记";
  case "animals": return animals(g.animals)+(g.animals.length===1?"至少安置 ":"各安置至少 ")+g.count+" 只";
  case "wildlife": return threshold(animals(g.animals),g.count,g.animals.length,g.points);
  case "habitats": return threshold(lands(g.habitats),g.count,g.habitats.length,g.points);
  case "sum": return (g.category==="wildlife"?"动物":"栖息地")+"合计至少 "+g.points+" 分";
  case "fully": return SCENARIO_ANIMAL[g.animal]+" "+g.letter+" 卡达到单组满档至少 "+g.count+" 次";
  case "not-near": return SCENARIO_ANIMAL[g.a]+"不可挨着"+SCENARIO_ANIMAL[g.b];
  case "must-near": return "每只"+SCENARIO_ANIMAL[g.a]+"至少挨着一只"+SCENARIO_ANIMAL[g.b];
  case "not-on": return SCENARIO_ANIMAL[g.animal]+"不能放在带"+SCENARIO_HABITAT[g.habitat]+"的地块";
  case "habitats-apart": return SCENARIO_HABITAT[g.a]+"不能接触"+SCENARIO_HABITAT[g.b];
  case "landmarks": return "建成至少 "+g.count+" 座地标";
  case "landmark-points": return (g.habitats.length===5?"地标":lands(g.habitats)+"地标")+"至少 "+g.points+" 分";
  case "landmarks-each": return "至少 "+g.count+" 座地标各得 "+g.points+" 分";
 }
}
