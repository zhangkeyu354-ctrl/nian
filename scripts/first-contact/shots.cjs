// 样张截图：node shots.cjs 输出目录 倍率 [材质,...]
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path');
const [out,dpr,ss]=process.argv.slice(2);fs.mkdirSync(out,{recursive:true});
const mime={'.html':'text/html','.css':'text/css','.png':'image/png','.woff2':'font/woff2'};
const sv=http.createServer((q,r)=>{fs.readFile(decodeURIComponent(q.url.split('?')[0]),(e,b)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':mime[path.extname(q.url.split('?')[0])]||'application/octet-stream'});r.end(b)})}).listen(5177,async()=>{
 const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium'});
 await Promise.all((ss||'enamel,stone,clay').split(',').flatMap(s=>[['phone',390,844,''],['alien',390,844,'&v=alien'],['desk',1440,900,'']].map(async([n,w,h,x])=>{
  const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:+dpr});p.on('pageerror',e=>console.log(e.message));
  await p.goto(`http://127.0.0.1:5177${__dirname}/sample.html?s=${s}${x}`);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:`${out}/${s}_${n}.png`});await p.close()})));
 await b.close();sv.close()});
