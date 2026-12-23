// 把 art.ts 里的图案全部画在一张纸上看
import {ART,drawChar,ring,head} from '../../trial/stage/art.ts'; import {use,seed,text,INK} from '../../trial/stage/pen.ts';
const e=document.createElement('canvas');e.width=1800;e.height=1650;document.body.style.margin='0';document.body.append(e);const x=e.getContext('2d')!;x.fillStyle='#eaf7da';x.fillRect(0,0,1800,1650);use(x);seed(5);
['a','l','up','sad'].forEach((p,r)=>{for(let i=0;i<8;i++){x.save();x.translate(110+i*200,190+r*200);x.scale(.68,.68);ring(i);drawChar(i,p as any);x.restore()}});
Object.keys(ART).forEach((k,i)=>{x.save();x.translate(80+(i%14)*126,990+Math.floor(i/14)*210);x.scale(.52,.52);ART[k]();x.restore();text(k,80+(i%14)*126,1010+Math.floor(i/14)*210,16,INK)});
