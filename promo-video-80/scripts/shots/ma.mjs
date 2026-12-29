export default {
 probe:true,delay:2700,frames:138,
 init(ctx){
 const {f}=ctx
 const last=f.commands.pop()
 ctx.seat=f.players.findIndex(p=>p.playerId===last.player)
 console.log('roll',last,ctx.seat)
 },
 async frame({p},i){
 if(i===4){
 const el=p.getByTestId('ma-roll')
 const box=await el.boundingBox({timeout:2000})
 await p.mouse.click(box.x+box.width/2,box.y+box.height/2)
 await new Promise(r=>setTimeout(r,150))
 }
 }
}
