import { expect, it } from "vitest";
import { formatPlayTime, readMatchHistory, summarizeMatches } from "../src/personal-play-history.ts";
const t=Date.now();
function storage(entries: Record<string,string>) {
  const keys=Object.keys(entries);
  return {length:keys.length,key:(i:number)=>keys[i]??null,getItem:(k:string)=>entries[k]??null} as Storage;
}
const packet=(id:string,epoch:string,game:string,ms:number,status:string,at=t)=>JSON.stringify({id,epoch,game,ms,status,at,startedAt:t-120000});
it("跨更新合并局号，累计时间与各游戏局数去重；旧数据不伪造逐局",()=>{
  const records=readMatchHistory(storage({
    "hall:plays":JSON.stringify({total:100}),
    "hall:history:v1:a:e1":packet("a","e1","un",120000,"active",t-4000),
    "hall:history:v1:a:e2":packet("a","e2","un",60000,"finished"),
    "hall:history:v1:b:e2":packet("b","e2","cs",45000,"interrupted"),
    "hall:history:v1:broken":"bad",
  }),t);
  expect(records).toHaveLength(2);
  expect(records.find(r=>r.id==="a")).toMatchObject({ms:180000,status:"finished"});
  const s=summarizeMatches(records);
  expect(s).toMatchObject({ms:225000,completed:1,games:[{game:"un",ms:180000,played:1,completed:1},{game:"crime-scene",ms:45000,played:1,completed:0}]});
});
it("失去实时记录的局不谎称完成，时间按分钟可读",()=>{
  expect(readMatchHistory(storage({"hall:history:v1:a:e1":packet("a","e1","un",10000,"active",t-40000)}),t)[0].status).toBe("interrupted");
  expect(formatPlayTime(3660000)).toBe("1 小时 1 分钟");
  expect(formatPlayTime(10000)).toBe("10 秒");
});
