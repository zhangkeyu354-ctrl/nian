export const editionIds=["modern","classic","big","premium"] as const;
export type Edition=(typeof editionIds)[number];
export type BaseEdition=Exclude<Edition,"premium">;
export const editions:Record<Edition,{label:string;min:number;max:number;hint:string}>={
 modern:{label:"现代标准",min:2,max:6,hint:"21 张角色牌，含间谍和大臣。"},
 classic:{label:"官方经典",min:2,max:4,hint:"现代规则书第14页：移除间谍、大臣和一张侍卫，仍用现代计分。"},
 big:{label:"多人版",min:5,max:8,hint:"佩加索斯版：按人数调整牌量，默认八轮后比较好感。"},
 premium:{label:"豪华版",min:2,max:8,hint:"独立规则：2–4 人为豪华版内的经典牌组，5–8 人加入同点数的新角色。"},
};
export function isEdition(value:unknown):value is Edition{return typeof value==="string"&&Object.hasOwn(editions,value);}
export const editionName=(x:Edition)=>editions[x].label;
export function eligible(edition:Edition,n:number){const {min,max}=editions[edition];return Number.isInteger(n)&&n>=min&&n<=max;}
export const validSizes=(edition:Edition)=>editions[edition].min+"–"+editions[edition].max+" 人";
