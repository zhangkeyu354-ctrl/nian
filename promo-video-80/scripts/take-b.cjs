const {chromium}=require('playwright'),{io}=require('socket.io-client'),f=require('fs')
const D='promo-video-80/',read=x=>f.readFileSync(x,'utf8'),save=(x,v)=>f.writeFileSync(D+x,v),base='http://127.0.0.1:3388'
const hall=read('apps/web/src/GameHall.tsx').split('export const GAMES')[1].split('];')[0]
const games=f.existsSync(D+'games.json')?JSON.parse(read(D+'games.json')):[...hall.matchAll(/\{\s*id:\s*"([\w-]+)"[^}]*?title:\s*"([^"]+)"/g)].map(([,id,title])=>({id,title,keyframe:null,video:null,highlight:null,final:null}))
function register(g,msg){
 save('games.json',JSON.stringify(JSON.parse(read(D+'games.json')).map(x=>x.id===g.id?g:x),null,2))
 f.appendFileSync(D+'交接.md','\n- '+new Date().toLocaleString('zh-CN')+' '+g.id+' '+g.title+' '+msg)
}
const names=['小橙','阿茶','大宇','七七','阿乐','可可','一禾','海盐','糯米','麦子']
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function setup(id){
 const sockets=[],seats=[],tokens=[],ack=async(s,e,a)=>{let v=await s.timeout(16000).emitWithAck(e,a);if(!v.ok)throw Error(v.error);return v}
 let party
 for(let i=0,n=1;i<n;i++){
  let s=io(base,{transports:['websocket'],reconnection:false});sockets.push(s);await require("node:events").once(s,"connect",{signal:AbortSignal.timeout(20000)});s.on('party:enter',v=>seats[i]=v)
  if(!i){party=await ack(s,'party:create',{name:names[i]});let g=party.snapshot.games.find(g=>g.game===id);n=Math.max(g.min,Math.min(4,g.max))}
  else tokens[i]=await ack(s,'party:join',{code:party.code,name:names[i]})
 }
 const {code,token}=party
 await ack(sockets[0],'party:start',{code,token,game:id,addBots:false})
 await wait(120)
 for(let i=1;i<sockets.length;i++)sockets[i].emit('party:briefed',{code,token:tokens[i].token,gameCode:seats[i]?.code},()=>{});return {sockets,seats,code,token,tokens}
}
module.exports={setup,games,register,base,wait,chromium,D,save}

