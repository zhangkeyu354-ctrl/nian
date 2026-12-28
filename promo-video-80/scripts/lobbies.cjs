const {setup,games,wait,D,save}=require('./take.cjs')
const f=require('fs')
;(async()=>{
for(let k of process.argv.slice(2)){
 let t
 try{
 t=await setup(k);let s=t.sockets[0],{code,token}=t.seats[0]
 for(let i=0;i<t.sockets.length;i++){let a=t.seats[i];await t.sockets[i].timeout(500).emitWithAck(k+':join',{code:a.code,token:a.token}).catch(()=>{})}
 let ok=await require('./prepare.cjs')(t,k)
 console.log(k,ok)
 }catch(e){console.log(k,e.message)}finally{t?.sockets.forEach(s=>s.disconnect())}
}
process.exit()})()