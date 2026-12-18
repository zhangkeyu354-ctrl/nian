import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import{existsSync,readFileSync,realpathSync,mkdirSync,writeFileSync}from "node:fs";
import{isAbsolute,join,relative,sep}from "node:path";
export function stagePkmFanArt(root:string,web:string,repo:string){
 const src=realpathSync(root),rel=relative(repo,src);assert(rel.startsWith(".."+sep)||isAbsolute(rel),"扩展图须在仓库之外");
 const listing=existsSync(join(src,"fan-art.json"))?"fan-art.json":"manifest.json";
 const manifest=JSON.parse(readFileSync(join(src,listing),"utf8"));assert(Array.isArray(manifest)&&manifest.length===23,"应有 23 张已核插画");
 const expected=new Set([...Array.from({length:15},(_,i)=>"mg-"+String(i+1).padStart(2,"0")),"lg-dia","lg-zer",...["tm","dex","potion","candy","stone","spray"].map(t=>"shop-"+t)]);
 const dir=join(web,"__pkm-private","fan");mkdirSync(dir,{recursive:true,mode:0o700});
 for(const r of manifest){assert(expected.delete(r.id)&&r.file===r.id+".webp"&&r.dimensions?.join()==="600,720","素材编号或比例有误");
 const loc=realpathSync(join(src,"final",r.file));assert(loc.startsWith(src+sep));const bytes=readFileSync(loc);assert(bytes.length<256000&&bytes.toString("ascii",0,4)==="RIFF"&&bytes.toString("ascii",8,12)==="WEBP");
 assert.equal(createHash("sha256").update(bytes).digest("hex"),r.sha256,"扩展牌图校验失败");writeFileSync(join(dir,r.file),bytes,{flag:"wx",mode:0o600});}
 assert.equal(expected.size,0,"素材不齐");}

