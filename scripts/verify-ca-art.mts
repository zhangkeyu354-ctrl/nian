/** Validate real release media, not a gallery thumbnail or a screenshot. Run locally after installing assets. */
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import index from "../apps/web/src/ca/ca-illustration-index.json" with {type:"json"};
const lands=["forest","mountain","prairie","river","wetland"],fauna=["bear","elk","fox","hawk","salmon"];
assert.deepEqual([...index.terrain].sort(),lands,"五种栖息地的成品图未全部安装");
assert.deepEqual([...index.wildlife].sort(),fauna,"五种动物圆牌成品图未全部安装");
assert.equal(index.park,true,"风景成品横幅未安装");
type Item={path:string;w:number;h:number;bytes:number;sha256:string};
const items:Item[]=[];
function verify(path:string,minW:number,minH:number,square=false,max=650_000){
 const buf=readFileSync(resolve("apps/web/public/assets",path));assert.equal(buf.toString("ascii",0,4),"RIFF",path);assert.equal(buf.toString("ascii",8,12),"WEBP",path);
 let w=0,h=0;
 for(let i=12;i+8<=buf.length;){const chunk=buf.toString("ascii",i,i+4),len=buf.readUInt32LE(i+4),p=i+8;assert(p+len<=buf.length,path+" 截断");
 if(chunk==="VP8X"){w=buf.readUIntLE(p+4,3)+1;h=buf.readUIntLE(p+7,3)+1;break}
 if(chunk==="VP8 "){w=buf.readUInt16LE(p+6)&16383;h=buf.readUInt16LE(p+8)&16383;break}
 if(chunk==="VP8L"){const v=buf.readUInt32LE(p+1);w=(v&16383)+1;h=((v>>>14)&16383)+1;break}
 i=p+len+(len&1);}
 assert(w>=minW&&h>=minH,`${path} 不是足够清晰的独立图片（${w}×${h}）`);if(square)assert.equal(w,h,path+" 必须为方幅");assert(buf.length<=max,path+" 超出预算");
 items.push({path,w,h,bytes:buf.length,sha256:createHash("sha256").update(buf).digest("hex")});
}
for(const x of lands)verify("ca/terrain/"+x+".webp",512,512,true);
for(const x of fauna)verify("ca/wildlife/"+x+".webp",384,384,true);
verify("ca/park.webp",1200,500);verify("hall/ca-card.webp",720,540,false,60_000);verify("hall/ca-wide.webp",1120,630,false,80_000);
for(const [p,w,h] of [["hall/ca-card.webp",720,540],["hall/ca-wide.webp",1120,630]] as const){const a=items.find(x=>x.path===p)!;assert.equal(a.w,w);assert.equal(a.h,h)}
assert.equal(new Set(items.map(x=>x.sha256)).size,13,"不同物种/地貌不能复制同一张图");
console.log(JSON.stringify({result:"13 个正式图文件通过格式、尺寸、体积和去重检查；美术质量另外目视评估",totalBytes:items.reduce((t,i)=>t+i.bytes,0),items},null,2));
