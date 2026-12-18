import {caAchievement,type AchievementId,type AchievementRound} from "../../../../packages/shared/src/ca/achievements.ts";

const STORE_NAME="rings",KEY="normal-game";
const MATCH_KEY=/^[a-f0-9]{24}:[1-9][0-9]{0,14}$/;
const DB_NAME="ca-achievement-journal";
export type Mark={id:AchievementId;matchKey:string};
export type ClaimResult={status:"claimed"|"already-earned"|"used-match"|"not-eligible";marks:Mark[]};

export function normaliseCaMarks(value:unknown):Mark[]{
 if(!Array.isArray(value))return [];
 const ids=new Set<AchievementId>(),matches=new Set<string>(),marks:Mark[]=[];
 for(const row of value){
  if(!row||typeof row!=="object"||typeof row.matchKey!=="string"||!MATCH_KEY.test(row.matchKey))continue;
  const entry=caAchievement(row.id);
  if(!entry||ids.has(entry.id)||matches.has(row.matchKey))continue;
  marks.push({id:entry.id,matchKey:row.matchKey});ids.add(entry.id);matches.add(row.matchKey);
 }
 return marks;
}

export function addCaMark(marks:Mark[],round:AchievementRound,matchKey:string,id:AchievementId):ClaimResult{
 const entry=caAchievement(id);
 if(!MATCH_KEY.test(matchKey)||!entry||entry.edition!==round.edition||round.eligibility!=="eligible"||
   !round.checks.some(c=>c.id===id&&c.verdict==="met"))return {status:"not-eligible",marks};
 if(marks.some(m=>m.matchKey===matchKey))return {status:"used-match",marks};
 if(marks.some(m=>m.id===id))return {status:"already-earned",marks};
 return {status:"claimed",marks:[...marks,{id,matchKey}]};
}

function openCaArchive():Promise<IDBDatabase>{
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,1);
  let failed=false;
  request.onupgradeneeded=()=>{
   if(!request.result.objectStoreNames.contains(STORE_NAME))request.result.createObjectStore(STORE_NAME);
  };
  request.onblocked=()=>{failed=true;reject(new Error("本机档案暂时被其他页面占用"));};
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   const db=request.result;
   if(failed){db.close();return;}
   db.onversionchange=()=>db.close();
   resolve(db);
  };
 });
}

export async function readCaAchievementMarks():Promise<Mark[]>{
 const db=await openCaArchive();
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE_NAME,"readonly"),request=tx.objectStore(STORE_NAME).get(KEY);
  let marks:Mark[]=[];
  request.onsuccess=()=>{marks=normaliseCaMarks(request.result);};
  tx.oncomplete=()=>resolve(marks);
  tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}

export async function claimCaAchievement(round:AchievementRound,matchKey:string,id:AchievementId):Promise<ClaimResult>{
 const db=await openCaArchive();
 // One read/write transaction serialises competitors, including the same room open in two tabs.
 try{return await new Promise((resolve,reject)=>{
  const tx=db.transaction(STORE_NAME,"readwrite"),store=tx.objectStore(STORE_NAME),request=store.get(KEY);
  let result:ClaimResult;
  request.onsuccess=()=>{
   result=addCaMark(normaliseCaMarks(request.result),round,matchKey,id);
   if(result.status==="claimed")store.put(result.marks,KEY);
  };
  tx.oncomplete=()=>resolve(result);
  tx.onabort=()=>reject(tx.error);
 });}finally{db.close();}
}
