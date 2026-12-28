import {chromium} from "playwright"
import {start} from "./packages/camel-up/index.ts"
import {randomUUID,randomInt} from "node:crypto"
import {writeFileSync,mkdirSync} from "node:fs"
import {assertUiShot} from "./scripts/screenshot-check.ts"
const base=process.env.SITE||"http://127.0.0.1:3815",out="docs/camel-up/visual1/"
mkdirSync(out,{recursive:true})
const b=await chromium.launch()
try{
const tokens=Array.from({length:8},()=>randomUUID()),names=Array.from({length:8},(_,i)=>"玩家"+(i+1))
async function create(full=false){
 const state=start(8,0,()=>0)
 state.track[1]=[]
 if(full)state.track[1]=[3,2,4,0,1]
 else {state.track[2]=[1];state.track[6]=[2,4];state.track[10]=[0];state.track[14]=[3];state.leg=3;state.dice=[2,4,3];state.rolled=[[0,3],[1,2]]}
 const code=String(randomInt(100000,1000000))
 writeFileSync("data/camel2014/"+code+".json",JSON.stringify({tokens,names,state}),{flag:"wx"})
 const p=await b.newPage({viewport:{width:390,height:844}})
 p.on("pageerror",e=>console.log(e.message))
 await p.addInitScript(([code,t])=>localStorage["camel-"+code]=t,[code,tokens[0]])
 await p.goto(base+"/?game=camel&room="+code,{waitUntil:"commit"})
 await p.locator(".ct-pyramid").waitFor({timeout:60000})
 return p
}
const p=await create()
for(const [width,height] of [[360,640],[390,844],[667,375],[1366,768]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(350)
 await assertUiShot(p,out+width+".png",".ct")
}
await p.locator(".ct-stack").first().click()
await p.waitForTimeout(750)
console.log(await p.locator(".ct-caption").innerText())
const f=await create(true)
await assertUiShot(f,out+"five.png",".ct")
await f.locator(".ct-pyramid").click()
await f.waitForTimeout(880)
await assertUiShot(f,out+"roll.png",".ct","allow")
await f.waitForTimeout(2100)
console.log(await f.locator(".ct header").innerText())
}finally{await b.close()}

