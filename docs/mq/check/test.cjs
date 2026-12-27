const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();try{
const p=await b.newPage({viewport:{width:390,height:844}})
await p.goto(require('url').pathToFileURL(require('path').resolve('docs/mq/check/index.html')).href)
await p.screenshot({path:'docs/mq/check/画法.png',animations:'disabled'})
for(const width of [390,360]){
await p.setViewportSize({width,height:width===390?844:640})
for(const label of ['让过','我才是国王！']){
if(await p.evaluate(()=>document.body.scrollHeight>innerHeight||document.body.scrollWidth>innerWidth))throw Error('overflow')
await p.getByText(label,{exact:true}).click()
await p.getByText('重新试演').click()
console.log(width,label,'PASS')
}}
}finally{await b.close()}})()
