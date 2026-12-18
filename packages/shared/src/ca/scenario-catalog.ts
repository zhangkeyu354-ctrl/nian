import {ANIMALS,HABITATS,LETTERS,type Animal,type CaConfig,type Habitat,type Letter} from "./types.ts";
import {LANDMARK_LETTERS,type LandmarkLetter} from "./landmark-types.ts";

export type CaScenarioId = `base-${number}` | `landmarks-${number}`;
export type ScenarioGoal =
  | {kind:"nature";points:number}
  | {kind:"animals";animals:readonly Animal[];count:number}
  | {kind:"wildlife";animals:readonly Animal[];count:number;points:number}
  | {kind:"habitats";habitats:readonly Habitat[];count:number;points:number}
  | {kind:"sum";category:"wildlife"|"habitats";points:number}
  | {kind:"fully";animal:Animal;letter:Letter;count:number}
  | {kind:"not-near";a:Animal;b:Animal}
  | {kind:"must-near";a:Animal;b:Animal}
  | {kind:"not-on";animal:Animal;habitat:Habitat}
  | {kind:"habitats-apart";a:Habitat;b:Habitat}
  | {kind:"landmarks";count:number}
  | {kind:"landmark-points";habitats:readonly Habitat[];points:number}
  | {kind:"landmarks-each";count:number;points:number};

export type CaScenario = {
  id:CaScenarioId; edition:"base"|"landmarks"; number:number; minimum:number;
  cards:Readonly<Record<Animal,Letter>>; goals:readonly ScenarioGoal[];
  landmarkCards?:Readonly<Record<Habitat,readonly [LandmarkLetter,LandmarkLetter]>>;
  /** Printed entry retained even when exact behavior has not been verified. */
  checkRequired?:string;
};

export const CA_SCENARIO_SOURCES = {
  base:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia-Rulebook.pdf#page=13",
  landmarks:"https://www.alderac.com/wp-content/uploads/2025/02/Cascadia_Landmarks_Rulebook.pdf#page=10",
} as const;

function animalCards(printed:string):Record<Animal,Letter>{
  if(printed.length!==5||[...printed].some(l=>!LETTERS.some(v=>v===l)))throw Error("剧本动物印刷表无效");
  return Object.fromEntries(ANIMALS.map((a,i)=>[a,printed[i]])) as Record<Animal,Letter>;
}
function landmarkCards(printed:readonly string[]):NonNullable<CaScenario["landmarkCards"]>{
  if(printed.length!==5||printed.some(p=>p.length!==2||p[0]===p[1]||[...p].some(l=>!LANDMARK_LETTERS.some(v=>v===l))))throw Error("剧本地标印刷表无效");
  return Object.fromEntries(HABITATS.map((h,i)=>[h,[...printed[i]]])) as unknown as NonNullable<CaScenario["landmarkCards"]>;
}
const nature=(points:number):ScenarioGoal=>({kind:"nature",points});
const animals=(count:number,animals:readonly Animal[]=ANIMALS):ScenarioGoal=>({kind:"animals",animals,count});
const w=(points:number,count:number,animals:readonly Animal[]=ANIMALS):ScenarioGoal=>({kind:"wildlife",points,count,animals});
const h=(points:number,count:number,habitats:readonly Habitat[]=HABITATS):ScenarioGoal=>({kind:"habitats",points,count,habitats});
const total=(category:"wildlife"|"habitats",points:number):ScenarioGoal=>({kind:"sum",category,points});
const fully=(animal:Animal,letter:Letter,count:number):ScenarioGoal=>({kind:"fully",animal,letter,count});
const notNear=(a:Animal,b:Animal):ScenarioGoal=>({kind:"not-near",a,b});
const mustNear=(a:Animal,b:Animal):ScenarioGoal=>({kind:"must-near",a,b});
const notOn=(animal:Animal,habitat:Habitat):ScenarioGoal=>({kind:"not-on",animal,habitat});
const apart=(a:Habitat,b:Habitat):ScenarioGoal=>({kind:"habitats-apart",a,b});
const landmarks=(count:number):ScenarioGoal=>({kind:"landmarks",count});
const landmarkPoints=(points:number,habitats:readonly Habitat[]=HABITATS):ScenarioGoal=>({kind:"landmark-points",points,habitats});
const eachMark=(count:number,points:number):ScenarioGoal=>({kind:"landmarks-each",count,points});
const STARTER_QUESTION="CHECK_REQUIRED：禁止地形相接的剧本若随机起始板已含冲突，官方换板或豁免口径尚未核实。";

function base(number:number,minimum:number,printed:string,goals:ScenarioGoal[]=[],checkRequired?:string):CaScenario{
  return {id:`base-${number}`,edition:"base",number,minimum,cards:animalCards(printed),goals,...(checkRequired?{checkRequired}:{})};
}
function land(number:number,minimum:number,printed:string,goals:ScenarioGoal[]=[],pairs?:readonly string[],checkRequired?:string):CaScenario{
  return {id:`landmarks-${number}`,edition:"landmarks",number,minimum,cards:animalCards(printed),goals,
    ...(pairs?{landmarkCards:landmarkCards(pairs)}:{}),...(checkRequired?{checkRequired}:{})};
}

/**
 * Eye-checked against the publisher's rendered pages (base p13, Landmarks p10).
 * The sequence is bear/elk/salmon/hawk/fox and mountain/forest/prairie/wetland/river.
 * E on Landmarks rows 6 (elk) and 13 (bear) is visible on the actual PDF despite online OCR.
 */
export const CA_SCENARIOS:readonly CaScenario[]=[
  base(1,80,"AAAAA"),base(2,80,"BBBBB"),base(3,80,"CCCCC"),base(4,85,"DDDDD"),
  base(5,85,"CDBBB",[fully("fox","B",3)]),
  base(6,85,"DBCCB",[animals(4)]),
  base(7,90,"BCCDC",[w(20,1,["hawk"])]),
  base(8,90,"CBBAD",[nature(5),notNear("bear","elk")]),
  base(9,90,"CADCB",[w(10,5),h(5,5)]),
  base(10,95,"CBDBB",[total("wildlife",60),h(7,3)]),
  base(11,95,"BAACA",[w(30,1,["bear"]),apart("forest","river")],STARTER_QUESTION),
  base(12,95,"ABAAC",[fully("salmon","A",1),notOn("elk","forest"),h(12,1)]),
  base(13,100,"DCCBC",[fully("elk","C",1),animals(5,["hawk"]),mustNear("hawk","elk")]),
  base(14,100,"ACBAD",[apart("mountain","prairie"),apart("wetland","river"),total("habitats",35)],STARTER_QUESTION),
  base(15,100,"ADADA",[nature(5),h(7,3),w(20,2)]),

  land(1,85,"GDDAE"),land(2,85,"CGFDB"),land(3,85,"ECGFA"),
  land(4,90,"AFCGF",[animals(3)]),
  land(5,90,"DAEEG",[fully("salmon","E",1)]),
  land(6,90,"FEGBE",[notNear("fox","elk")]),
  land(7,95,"GEEGD",[h(10,1,["wetland"]),w(20,2)]),
  land(8,95,"FGAEG",[fully("fox","G",3),h(7,2)]),
  land(9,95,"EFGGG",[mustNear("hawk","fox"),apart("river","mountain"),animals(4,["bear"])],undefined,STARTER_QUESTION),
  land(10,100,"GGFFF",[total("wildlife",60),h(10,1,["prairie"]),notOn("fox","forest")]),
  land(11,85,"CBAEG",[landmarkPoints(5)],["AF","BG","CH","DI","EJ"]),
  land(12,85,"BCFGA",[landmarkPoints(4,["forest"])],["CI","DH","DF","LJ","FG"]),
  land(13,90,"EGBBD",[landmarks(3),h(12,1,["river"])],["HG","CL","BE","CK","BI"]),
  land(14,95,"AFGDB",[landmarkPoints(8),w(10,5)],["EL","FI","AK","FG","DH"]),
  land(15,95,"GDECF",[landmarkPoints(7,["river","wetland"]),fully("elk","D",1)],["DJ","AK","GL","AE","AL"],
    "CHECK_REQUIRED：河流与湿地地标合目标的 7 分，是否要求同时建成两种地标尚未核实。"),
  land(16,100,"EGCAE",[landmarks(4),total("habitats",35)],["BK","EJ","IJ","BH","CK"]),
  land(17,100,"FAGFC",[eachMark(2,4),apart("prairie","wetland")],["IG","HE","DK","FG","BJ"],STARTER_QUESTION),
  land(18,105,"FEDGF",[eachMark(2,5),nature(5),notNear("hawk","salmon")],["CE","LD","FG","CH","DK"]),
  land(19,110,"DFEFG",[landmarks(5),w(10,5),h(10,1)],["AL","FG","BJ","DI","EF"]),
  land(20,115,"GEFEE",[landmarkPoints(15),w(15,3),apart("river","forest")],["DF","BA","CL","EK","HG"],STARTER_QUESTION),
];
const byId=new Map(CA_SCENARIOS.map(s=>[s.id,s]));
export function caScenario(id:unknown):CaScenario|undefined{
  return typeof id==="string"?byId.get(id as CaScenarioId):undefined;
}

export function configureCaScenario(scenario:CaScenario):CaConfig {
  if(scenario.checkRequired)throw Error(scenario.checkRequired);
  return {mode:"standard",scenarioId:scenario.id,cards:{...scenario.cards},
    ...(scenario.edition==="landmarks"?{expansionTiles:true,expansionWildlife:true}:{}),
    ...(scenario.landmarkCards?{landmarks:true}:{})};
}

export const scenarioTitle=(s:CaScenario)=>`${s.edition==="base"?"本体":"地标"}剧本 ${s.number}`;
