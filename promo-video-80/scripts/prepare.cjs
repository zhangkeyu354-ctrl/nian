module.exports=async function(t,k){
 const action='dd dm du jx md nd nn hd fl fv ps rk sk sp ss tc tw ww dc sc'.split(' ')
 const lobby='cn ma rr kb ta bf nm lt'.split(' ')
 if(!action.includes(k)&&!lobby.includes(k))return false
 const emit=async(i,event,a={})=>{const {code,token}=t.seats[i];return t.sockets[i].timeout(1500).emitWithAck(k+':'+event,{code,token,...a})}
 try{
 for(let i=0;i<t.seats.length;i++){
 let v=(await emit(i,'join')).snapshot
 if(k==='bf')await emit(i,'lobby',{action:{type:'PICK',race:['troll','halfling','dwarf','elf'][i],cls:'warrior'}})
 if(k==='cn'&&!i)for(let type of ['SET_MODE','SHUFFLE'])await emit(i,'lobby',{action:{type,mode:'random'}})
 if(k==='dc'&&!i)await emit(i,'action',{version:v.version,seq:v.nextSeq,action:{type:'SHUFFLE_TEAMS'}})
 if(k==='dc'||k==='sc'){
 v=(await emit(i,'join')).snapshot
 await emit(i,'action',{version:v.version,seq:v.nextSeq,action:{type:k==='dc'?'READY':'READY_LOBBY'}})
 }
 }
 let v=(await emit(0,'join')).snapshot
 const a={action:{type:'START'}}
 if(!lobby.includes(k)){
 if(!['jx','md','ww'].includes(k))a.version=v.version
 if(k!=='dm')a.seq=v.nextSeq??1
 }
 return (await emit(0,lobby.includes(k)?'lobby':'action',a)).ok
 }catch{return false}
}