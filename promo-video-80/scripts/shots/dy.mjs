// Replay the same legal bite as A, sampled more densely through the flight.
export default {sample:true,basename:'dy-story',source:'stage',frames:270,delay:1800,
 clock:i=>i<50?i*8.5:i<211?425+(i-50)*5.2:1262.2+(i-211)*8,
 async init(c){
 const {f,read,seat,code,spec:{m}}=c
 const dyEngine=await import('../../../packages/collect/src/engine.ts')
 const {kindOf,CROC,BASE_OPTS}=await import('../../../packages/collect/src/data.ts')
 const {choose}=await import('../../../packages/collect/src/bot.ts')
 let seed=7231
 const rnd=n=>{seed=seed*16807%2147483647;return Math.floor(seed/2147483647*n)}
 Object.assign(f,read('data/dy-rooms/'+code+'.json'))
 delete f.party;delete f.partyManaged;delete f.partyHostId;f.updatedAt=Date.now()
 find:for(let j=0;j<80;j++){
  const s=dyEngine.setup(4,BASE_OPTS,rnd)
  for(let i=0;i<350&&s.step!=='over';i++){
   if(s.step==='round'){dyEngine.nextRound(s,rnd);continue}
   if(s.step==='power'&&kindOf(s.played)===CROC&&s.rows.every(r=>r.length>=3)&&Math.max(...s.rows.map(r=>r.length))>=6){
    if(s.active===seat&&s.rows[(seat+1)%4][1]===m.card){f.state=s;break find}
    break
   }
   dyEngine.apply(s,s.active,choose(dyEngine.viewFor(s),s.active,rnd))
  }
 }
 c.assert.equal(f.state.step,'power');c.track=[];c.shot={move:m,seat}
 },
 async frame(c,i){
 const {p,sockets,seat,code,token,wait,emit,f,spec:{m}}=c
 if(i===4)await p.getByTestId('dy-card-'+m.card).evaluate(e=>e.click())
 if(i===50){
 await emit(sockets[seat],'dy:act',{code,token,action:m,command:m,seq:(f.seq?.[f.players[seat].id]||0)+1,version:f.version})
 await wait(140)
 }
 c.track.push(await p.evaluate(id=>{
 const box=e=>{if(!e)return null;let b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(x=>Math.round(x*100)/100)}
 const get=s=>box(document.querySelector(s))
 return {monkey:get('[data-testid="dy-card-'+id+'"]'),flight:get('.dy-fly'),deck:get('.dy-deck'),banner:get('.dy-banner span'),cards:[...document.querySelectorAll('.dy-card,.dy-deck,.dy-fly')].map(box)}
 },m.card))
 }
}
