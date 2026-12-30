import {request} from "node:https";
import {mkdir, readFile, writeFile, mkdtemp, rename} from "node:fs/promises";
import {join, resolve} from "node:path";
import {createHash} from "node:crypto";
import {brotliDecompressSync, gunzipSync} from "node:zlib";
const [originText, output] = process.argv.slice(2);
if (!originText || !output) throw Error("usage: node warm-immutable.mjs HTTPS_ORIGIN NEW_DIRECTORY");
const origin = new URL(originText);
if (origin.protocol !== "https:" || origin.origin !== originText || origin.username || origin.password) throw Error("exact HTTPS origin required");
const root = resolve(output);
const immutablePath = /^\/assets\/[A-Za-z0-9_-]+-[A-Za-z0-9_-]{8}\.(js|css)$/;
const maxBytes = 3*1024*1024;
const hash = b => createHash("sha256").update(b).digest("hex");
function get(path, encoding="identity", max=maxBytes) {
  return new Promise((ok,fail) => {
    const req=request(new URL(path,origin), {headers:{"Accept-Encoding":encoding,"User-Agent":"zailai-pilot-immutable-warm/1"}},res=>{
      if(res.statusCode!==200 || res.headers["set-cookie"]) {res.resume();return fail(Error("unsafe/non-200 response for "+path+" "+res.statusCode));}
      let len=0;const data=[];
      res.on("data",b=>{len+=b.length;if(len>max){res.destroy(Error("size limit exceeded"));return;}data.push(b);});
      res.on("end",()=>ok({headers:res.headers,body:Buffer.concat(data)}));res.on("error",fail);
    });
    req.setTimeout(15000,()=>req.destroy(Error("timeout: "+path)));
    req.on("error",fail);req.end();
  });
}
const health=async()=>{const r=await get("/api/health?lite=1","identity",8192);const h=JSON.parse(r.body.toString()); if(!h.ok||!/^([0-9a-f]{7,40})$/.test(h.version)) throw Error("health version not valid");return h.version;};
const start=await health();
const landing=await get("/","identity",512*1024);
if(!/^text\/html\b/.test(landing.headers["content-type"]||"")) throw Error("not HTML");
const html=landing.body.toString("utf8");
const entry=[...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)["']/gi)].map(m=>m[1]);
const files=[...new Set(entry.filter(p=>immutablePath.test(p)))];
if(!files.length||files.length>16||!files.some(f=>/\/main-.*\.js$/.test(f))||!files.some(f=>/\/main-.*\.css$/.test(f))) throw Error("unexpected entry manifest");
await mkdir(root,{recursive:true});
const staging=await mkdtemp(join(root,"release-"+start+"-"));
await mkdir(join(staging,"assets"));
let total=0;
const records=[];
for(const path of files) {
  const out={};
  for (const enc of ["identity","gzip","br"]) {
    const r=await get(path,enc);
    if (!/\bpublic\b/.test(r.headers["cache-control"]||"")||!/\bimmutable\b/.test(r.headers["cache-control"]||"")||/\b(?:private|no-store)\b/.test(r.headers["cache-control"]||"")) throw Error("not public immutable "+path);
    const type=r.headers["content-type"]||"";
    if(!(path.endsWith(".js")?/^(?:text|application)\/javascript\b/:/^text\/css\b/).test(type)) throw Error("unexpected content type "+path);
    if((r.headers["content-encoding"]||"identity")!==enc) throw Error("encoding mismatch "+path+" "+enc);
    total+=r.body.length;if(total>12*1024*1024)throw Error("release size limit");
    const raw=enc==="br"?brotliDecompressSync(r.body,{maxOutputLength:maxBytes}):enc==="gzip"?gunzipSync(r.body,{maxOutputLength:maxBytes}):r.body;
    if(enc==="identity") out.sha=hash(raw);else if(hash(raw)!==out.sha)throw Error("variant content hash mismatch "+path);
    const suffix=enc==="identity"?"":enc==="gzip"?".gz":".br";
    await writeFile(join(staging,path.slice(1)+suffix),r.body,{flag:"wx"});
    out[enc]=r.body.length;
  }
  records.push({path,sha256:out.sha,raw:out.identity,gzip:out.gzip,br:out.br});
}
const end=await health();if(start!==end)throw Error("source release changed; discard staging candidate");
const manifest={source:origin.origin,version:start,files:records,bytes:total};
await writeFile(join(staging,"manifest.json"),JSON.stringify(manifest,null,2)+"\n",{flag:"wx"});
console.log(JSON.stringify({staging,...manifest},null,2));
