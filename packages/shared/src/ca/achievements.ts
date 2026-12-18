import {ANIMALS,HABITATS,type Animal,type CaView,type Cell,type Habitat,type Score} from "./types.ts";
import {distance} from "./hex.ts";

export type AchievementEdition="base"|"landmarks";
export type AchievementId=`${AchievementEdition}-normal-${number}`;
export type AchievementVerdict="met"|"not-met"|"check-required";
type Metric="total"|"nature"|"most-wildlife"|"species"|"occupied-keystones"|"land-total"|"land-min"|"land-max"|"wildlife-total"|"wildlife-min"|"landmark-total"|"landmark-max"|"landmark-types"|"empty-cells";
type Goal =
 |{kind:"metric";metric:Metric;threshold:number;exact?:true}
 |{kind:"absent";animal:Animal}
 |{kind:"wildlife-points";threshold:number;count:number}
 |{kind:"majorities";count:number}
 |{kind:"landmark-adjacency"};
type Entry={id:AchievementId;edition:AchievementEdition;number:number;label:string;goal:Goal;boundary?:string};
export const CA_ACHIEVEMENT_SOURCES:Record<AchievementEdition,string>={
 base:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia-Rulebook.pdf#page=14",
 landmarks:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia_Landmarks_Rulebook.pdf#page=11",
};
const sum=(xs:readonly number[])=>xs.reduce((a,b)=>a+b,0);
const at=(metric:Metric,threshold:number):Goal=>({kind:"metric",metric,threshold});
const exactly=(metric:Metric,threshold:number):Goal=>({kind:"metric",metric,threshold,exact:true});
type Row=readonly [label:string,goal:Goal,boundary?:string];
const baseRows:readonly Row[]=[
 ...[80,85,90,95,100,105,110].map((n):Row=>["总分达到 "+n+" 分",at("total",n)]),
 ["用完自然标记",exactly("nature",0)],
 ...(["熊","马鹿","鲑鱼","鹰","狐狸"] as const).map((label,i):Row=>["地图上没有"+label,{kind:"absent",animal:ANIMALS[i]}]),
 ["有至少 11 只同种动物",at("most-wildlife",11)],
 ["三个地形取得多数第一",{kind:"majorities",count:3},"若必须把并列第一也算进去才达到三种，原版未明说，先不记。"],
 ["每种地形至少 5 分",at("land-min",5)],
 ["一种地形至少 12 分",at("land-max",12)],
 ["一种地形至少 15 分",at("land-max",15)],
 ["每种动物至少 10 分",at("wildlife-min",10)],
 ["两种动物各至少 20 分",{kind:"wildlife-points",threshold:20,count:2}],
 ["一种动物至少 30 分",{kind:"wildlife-points",threshold:30,count:1}],
 ["剩下至少 5 枚自然标记",at("nature",5)],
 ["剩下至少 10 枚自然标记",at("nature",10)],
 ["所有原生地都没安置动物",exactly("occupied-keystones",0)],
 ["地图上恰好有三种动物",exactly("species",3)],
];
const landmarkRows:readonly Row[]=[
 ...[115,120,125].map((n):Row=>["总分达到 "+n+" 分",at("total",n)]),
 ...[10,15,20,25].map((n):Row=>["地标合计至少 "+n+" 分",at("landmark-total",n)]),
 ...[7,10].map((n):Row=>["一座地标至少 "+n+" 分",at("landmark-max",n)]),
 ["建齐五种地标",at("landmark-types",5)],
 ["三座地标彼此相邻",{kind:"landmark-adjacency"},"三座地标两两相接可以确认；仅串成一条链时，先不记。"],
 ...[60,65,70].map((n):Row=>["动物合计至少 "+n+" 分",at("wildlife-total",n)]),
 ...[35,40].map((n):Row=>["地形合计至少 "+n+" 分",at("land-total",n)]),
 ["地图上恰好有三种动物",exactly("species",3)],
 ["每种地形至少 7 分",at("land-min",7)],
 ["每格栖息地都已占用",exactly("empty-cells",0)],
 ["剩下至少 7 枚自然标记",at("nature",7)],
];
const entries=(edition:AchievementEdition,rows:readonly Row[])=>rows.map(([label,goal,boundary],i):Entry=>({
 id:`${edition}-normal-${i+1}`,edition,number:i+1,label,goal,...(boundary?{boundary}:{}),
}));
export const CA_ACHIEVEMENTS:Readonly<Record<AchievementEdition,readonly Entry[]>>={
 base:entries("base",baseRows),landmarks:entries("landmarks",landmarkRows),
};
export function caAchievement(id:unknown):Entry|undefined{
 return typeof id==="string"?CA_ACHIEVEMENTS.base.find(e=>e.id===id)??CA_ACHIEVEMENTS.landmarks.find(e=>e.id===id):undefined;
}
export type AchievementCheck={id:AchievementId;verdict:AchievementVerdict;actual:number;needed:number};
export type AchievementRound={edition:AchievementEdition;eligibility:"eligible"|"base-not-winner";checks:AchievementCheck[]};
type BoardView=Pick<CaView,"phase"|"players"|"results"|"winners"|"mode"|"scenarioId"|"quick"|"expansionTiles"|"expansionWildlife"|"landmarks">;
const landPoints=(score:Score,h:Habitat)=>score.corridors[h]+score.majorities[h]+(score.corridorBonuses?.[h]??0);
const known=(actual:number,needed:number,exact=false):Omit<AchievementCheck,"id">=>({
 actual,needed,verdict:(exact?actual===needed:actual>=needed)?"met":"not-met",
});

function achievementChecks(edition:AchievementEdition,board:readonly Cell[],score:Score,allScores:readonly Score[]):AchievementCheck[]{
 const wildlife=ANIMALS.map(a=>score.wildlife[a]);
 const habitat=HABITATS.map(h=>landPoints(score,h));
 const landmarks=score.landmarks??[];
 const counts=Object.fromEntries(ANIMALS.map(a=>[a,board.filter(c=>c.animal===a).length])) as Record<Animal,number>;
 const values:Record<Metric,number>={
  total:score.total,nature:score.nature,"most-wildlife":Math.max(0,...Object.values(counts)),
  species:Object.values(counts).filter(n=>n>0).length,
  "occupied-keystones":board.filter(cell=>cell.tile.keystone&&cell.animal!==null).length,
  "land-total":sum(habitat),"land-min":Math.min(...habitat),"land-max":Math.max(...habitat),
  "wildlife-total":sum(wildlife),"wildlife-min":Math.min(...wildlife),
  "landmark-total":sum(landmarks.map(l=>l.points)),"landmark-max":Math.max(0,...landmarks.map(l=>l.points)),
  "landmark-types":new Set(board.flatMap(c=>c.landmark?[c.landmark.habitat]:[])).size,
  "empty-cells":board.filter(c=>c.animal===null&&!c.landmark).length,
 };
 return CA_ACHIEVEMENTS[edition].map(({id,goal})=>{
  switch(goal.kind){
   case "metric":return {id,...known(values[goal.metric],goal.threshold,goal.exact)};
   case "absent":return {id,...known(counts[goal.animal],0,true)};
   case "wildlife-points":return {id,...known(wildlife.filter(n=>n>=goal.threshold).length,goal.count)};
   case "majorities":{
    let clear=0,tied=0;
    for(const h of HABITATS){
     const own=score.corridors[h];
     const high=Math.max(0,...allScores.filter(other=>other.seatId!==score.seatId).map(other=>other.corridors[h]));
     if(own>0&&own>high)clear++;
     else if(own>0&&own===high)tied++;
    }
    return {id,...(clear<goal.count&&clear+tied>=goal.count
     ?{actual:clear,needed:goal.count,verdict:"check-required" as const}:known(clear,goal.count))};
   }
   case "landmark-adjacency":{
    const placed=board.filter(c=>c.landmark);
    let pairs=false,chain=false,triangle=false;
    for(const a of placed){
     const beside=placed.filter(b=>distance(a,b)===1);
     if(beside.length>0)pairs=true;
     if(beside.length>=2)chain=true;
     if(beside.some((b,i)=>beside.slice(i+1).some(c=>distance(b,c)===1)))triangle=true;
    }
    return {id,...(chain&&!triangle?{actual:2,needed:3,verdict:"check-required" as const}:known(triangle?3:pairs?2:Math.min(placed.length,1),3))};
   }
  }
 });
}

/** A personal, local keepsake computed exclusively from the completed public server board and score. */
export function caAchievementRound(view:BoardView,seatId:string,humanSeatIds:ReadonlySet<string>):AchievementRound|null{
 if(view.phase!=="ended"||!view.results||view.mode!=="standard"||view.quick||view.scenarioId||!humanSeatIds.has(seatId))return null;
 const p=view.players.find(x=>x.seatId===seatId),score=view.results.find(x=>x.seatId===seatId);
 if(!p?.board.length||!score)return null;
 if(view.landmarks)return {edition:"landmarks",eligibility:"eligible",checks:achievementChecks("landmarks",p.board,score,view.results)};
 // The original base chapter is for normal multiplayer, not solo/practice against only bots.
 if(view.expansionTiles||view.expansionWildlife||view.players.filter(x=>humanSeatIds.has(x.seatId)).length<2)return null;
 if(!view.winners.includes(seatId))return {edition:"base",eligibility:"base-not-winner",checks:[]};
 return {edition:"base",eligibility:"eligible",checks:achievementChecks("base",p.board,score,view.results)};
}
