// Private local target draft. No room broadcast or submission until the explicit footer action.
import {crest,icon} from './heraldry.mjs';
const seatNum=i=>String(i+1).padStart(2,'0');
export function heraldChooser({phase,eligible,players,form,z,esc,roleDrop}) {
 const hunt=phase==='hunt'||phase==='huntChoice', hand=phase==='handoff', paired=hunt||(hand&&z.amuletDue);
 const names=hand?['下任领袖','持符者']:hunt?['第一位指认','第二位指认']:['查验对象'];
 const items=hand?['crown','eye']:hunt?['sword','sword']:['eye'];
 const active=paired&&form.step==='b'?'b':'a', ix=active==='b'?1:0, picked=field=>eligible.some(i=>String(i)===form[field]);
 const roleList=z.huntRoles||[],valid=key=>picked(key)&&(!hunt||roleList.includes(form['role'+key.toUpperCase()]));
 const ready=valid('a')&&(!paired||(valid('b')&&form.a!==form.b));
 const candidate=eligible.filter(i=>active!=='b'||String(i)!==form.a);
 const name=i=>esc(players[i]?.name||'未入座');
 const pickedTitle=k=>picked(k)?seatNum(Number(form[k]))+' · '+name(Number(form[k])):'点选旗席';
 const tabs=paired?'<div class="qe-target-entries" aria-label="待登记的两席">'+['a','b'].map((k,n)=>'<button type="button" data-act="qStep:'+k+'" aria-pressed="'+(k===active)+'" '+(k==='b'&&!valid('a')?'disabled':'')+'><span class="qe-target-symbol">'+icon(items[n],18)+'</span><span><small>'+names[n]+'</small><b>'+pickedTitle(k)+'</b>'+(hunt&&form['role'+k.toUpperCase()]?'<em>'+esc(form['role'+k.toUpperCase()])+'</em>':'')+'</span></button>').join('')+'</div>':'';
 const rows=candidate.map(i=>'<label class="qe-herald" data-crest="'+i+'"><input type="radio" class="qe-target-radio" name="quest-target-'+active+'" data-field="'+active+'" value="'+i+'" aria-label="'+seatNum(i)+' 席 · '+name(i)+'" '+(String(i)===form[active]?'checked':'')+'><span class="qe-herald-face"><span class="qe-herald-shield">'+crest(i)+'</span><span class="qe-herald-copy"><small>'+seatNum(i)+' 席</small><b>'+name(i)+'</b></span><i>'+icon('tick',13)+'</i></span></label>').join('');
 const choose='<fieldset class="qe-herald-field"><legend>'+icon(items[ix],15)+names[ix]+'</legend><div class="qe-herald-grid">'+rows+'</div></fieldset>';
 const rd=hunt?'<div class="qe-guess-role">'+roleDrop('role'+active.toUpperCase(),'判断角色',roleList.map(r=>[r,r]))+'</div>':'';
 return {body:tabs+choose+rd,ready,advance:paired&&!ready&&active==='a',nextReady:valid('a'),confirm:hand?'确认交印':hunt?'封存指认':'确认查验',nextLabel:hand?'选持符者':'选第二位'};
}
