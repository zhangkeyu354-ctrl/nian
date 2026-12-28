const fs=require('fs'),D='promo-video-80/'
module.exports=(id,n,moment,status='精彩瞬间',crop)=>{
 const data=JSON.parse(fs.readFileSync(D+'games.json','utf8')),g=data.find(x=>x.id===id)
 if(typeof n==='number'){
 let key='keyframes/'+id+'-v2.jpg'
 fs.copyFileSync(D+'.tmp/motion-'+id+'/'+n+'.jpg',D+key)
 g.frame=n;g.highlight=JSON.parse(fs.readFileSync(D+'.tmp/motion-'+id+'.json'))[n]/1000
 g.keyframe=key
 }else g.keyframe=n
 Object.assign(g,{moment,status,crop})
 fs.writeFileSync(D+'games.json',JSON.stringify(data,null,2))
 fs.appendFileSync(D+'交接.md','\n- '+new Date().toLocaleString('zh-CN')+' '+id+' '+g.title+' '+status+' · '+moment+' '+(g.keyframe||''))
}