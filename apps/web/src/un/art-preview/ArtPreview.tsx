import { useRef, useState } from 'react';
import { UN_COLORS, UN_FACES, UN_SOUNDS, UN_NOMERCY_FACES } from '../card-art.ts';
import { ArtCard } from './ArtCard.tsx';
import { ColorWheel, Fan, ResultDraft, UnoBurst } from './ArtComponents.tsx';
import './art-preview.css';
const soundNames = ['洗牌','发牌','出牌落桌','摸一张','摸多张','反转','跳过','选色','UNO 提示','被抓罚牌','大罚牌','胜利','轮到你'];
export function ArtPreview() {
  const [marks, setMarks] = useState(true), [burst, setBurst] = useState(0), [color, setColor] = useState('请选择颜色'), [playing,setPlaying]=useState(''), [clockwise,setClockwise]=useState(true);
  const sound = useRef<HTMLAudioElement | null>(null);
  async function play(name: string) {
    sound.current?.pause();
    const a = new Audio(`/assets/un/sfx/${name}.mp3`); a.volume = .45; sound.current = a;
    a.onended = () => setPlaying('');
    try { await a.play(); setPlaying(name); } catch { setPlaying('播放失败'); }
  }
  return <main className={`un-art ${marks ? '' : 'un-no-colorblind'}`}>
    <header className="un-art-head"><h1>UNO <span>美术预览</span></h1><label><input type="checkbox" checked={marks} onChange={e=>setMarks(e.target.checked)}/> 色盲辅助</label></header>
    <section className="un-table"><img className="un-ring" style={{transform:clockwise?'rotate(0deg)':'rotate(180deg) scaleX(-1)'}} src="/assets/un/direction-ring.svg" alt={`${clockwise?'顺':'逆'}时针方向示意`}/><div className="un-decks"><ArtCard face="back"/><ArtCard color="red" face="7"/></div><button className="un-primary" onClick={()=>{setBurst(n=>n+1);void play('uno');}}>UNO!</button><button className="un-direction-toggle" onClick={()=>setClockwise(v=>!v)} aria-label="切换方向">{clockwise?'顺时针':'逆时针'}</button><UnoBurst serial={burst}/></section>
    <section><h2>7 张手牌</h2><Fan count={7}/><h2>20 张手牌 <small>横向滑动查看</small></h2><Fan count={20}/></section>
    <section className="un-tools"><div><h2>选择颜色</h2><ColorWheel onChoose={c=>{setColor({red:'红色',yellow:'黄色',green:'绿色',blue:'蓝色'}[c]);void play('wild');}}/><p role="status">{color}</p></div><div className="un-cover"><h2>大厅封面</h2><img src="/assets/un/cover.webp" alt="UNO 红色包装构图重绘草稿"/></div></section>
    <section><h2>经典卡面 · 55 张</h2>{UN_COLORS.map(c=><div key={c} className="un-contact-sheet">{UN_FACES.map(f=><figure key={f}><ArtCard color={c} face={f}/><figcaption>{c} · {f}</figcaption></figure>)}</div>)}<div className="un-specials">{(['wild','wild-draw4','back'] as const).map(f=><figure key={f}><ArtCard face={f}/><figcaption>{f}</figcaption></figure>)}</div></section>
    <section><h2>音效 · CC0</h2><p className="un-note">点击播放，音量偏小。UNO 使用电子提示音。</p><div className="un-sounds">{UN_SOUNDS.map((s,i)=><button key={s} aria-pressed={playing===s} onClick={()=>void play(s)}>{playing===s ? '播放中 · ' : '▷ '}{soundNames[i]}</button>)}</div><p role="status">{playing==='播放失败'?'音效播放失败，请重试':''}</p></section>
    <section><h2>结算组件草稿</h2><ResultDraft winner={{name:'小林',avatar:'/assets/un/avatar-demo.svg',score:128,cards:[]}} others={[{name:'阿青',avatar:'/assets/un/avatar-demo.svg',score:32,cards:[{color:'blue',face:'2'},{color:'red',face:'draw2'}]},{name:'小夏',avatar:'/assets/un/avatar-demo.svg',score:50,cards:[{color:null,face:'wild'}]}]}/></section>
    <section><h2>无情版 · 第二轮定稿</h2><div className="un-drafts un-nm-sheet">{UN_NOMERCY_FACES.flatMap(f=>['no-mercy-colored-draw4','no-mercy-discard-color','no-mercy-skip-all'].includes(f) ? UN_COLORS.map(c=><figure key={`${f}-${c}`}><ArtCard color={c} face={f}/><figcaption>{c} · {f}</figcaption></figure>) : [<figure key={f}><ArtCard face={f}/><figcaption>{f}</figcaption></figure>])}</div><h2>Flip · 保留草稿</h2><div className="un-drafts">{['pink','cyan','orange','purple'].map(c=><figure key={c}><img src={`/assets/un/drafts/flip-${c}-7.svg`} alt={`Flip ${c}`}/><figcaption>Flip · {c}</figcaption></figure>)}</div></section>
  </main>;
}
