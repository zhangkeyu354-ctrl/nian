import { useState } from 'react';
import { UN_COLORS, type UNColor, type UNFace } from '../card-art.ts';
import { ArtCard } from './ArtCard.tsx';
const names = { red: '红色', yellow: '黄色', green: '绿色', blue: '蓝色' };
export function ColorWheel({ onChoose }: { onChoose: (color: UNColor) => void }) {
  return <div className="un-wheel" role="group" aria-label="选择颜色">{UN_COLORS.map((c, i) =>
    <button key={c} aria-label={names[c]} className={`un-sector un-${c}`} onClick={() => onChoose(c)}>
      <svg viewBox="0 0 100 100" aria-hidden="true"><path d={['M95 95H5A90 90 0 0 1 95 5Z','M5 95V5A90 90 0 0 1 95 95Z','M95 5V95A90 90 0 0 1 5 5Z','M5 5H95A90 90 0 0 1 5 95Z'][i]} /></svg><span>{['●','◆','▲','■'][i]}</span>
    </button>)}</div>;
}
export function UnoBurst({ serial }: { serial: number }) {
  return serial ? <img key={serial} className="un-burst" src="/assets/un/uno-burst.svg" alt="UNO!" /> : null;
}
export type ArtResultPlayer = { name: string; avatar: string; score: number; cards: { color: UNColor | null; face: UNFace }[] };
/** Presentational only; caller supplies all scores, winners and remaining cards. */
export function ResultDraft({ winner, others }: { winner: ArtResultPlayer; others: ArtResultPlayer[] }) {
  return <section className="un-result" aria-label="结算画面草稿"><div className="un-winner">
    <svg className="un-crown" viewBox="0 0 80 55" aria-label="皇冠"><path d="M10 14L26 28 40 4 54 28 70 14 62 47H18Z" fill="#FFDE00"/><path d="M19 51H61" stroke="#bf861b" strokeWidth="5" /></svg>
    <img src={winner.avatar} alt="" /><h2>{winner.name} 获胜</h2><b>{winner.score} 分</b></div>
    <ol>{others.map(p => <li key={p.name}><div className="un-result-name"><img src={p.avatar} alt="" /><b>{p.name}</b><span>{p.score} 分</span></div><div className="un-remaining">{p.cards.map((c,i)=><ArtCard key={i} {...c}/>)}</div></li>)}</ol>
  </section>;
}
export function Fan({ count }: { count: number }) {
  const [selected, setSelected] = useState<number | null>(null);
  const faces: UNFace[] = ['0','skip','2','reverse','draw2','wild','wild-draw4','7','8','9','1','3','4','5','6'];
  return <div className="un-fan-scroll"><div className="un-fan" style={{ width: 100 + (count - 1) * 28 }} role="group" aria-label={`${count} 张扇形手牌`}>
    {Array.from({ length: count }, (_, i) => <button key={i} className={selected === i ? 'selected' : ''} style={{ left: i * 28, transform: `translateY(${Math.abs(i-(count-1)/2)*1.2}px)` }} aria-pressed={selected === i} aria-label={`选择第 ${i+1} 张牌`} onClick={() => setSelected(selected === i ? null : i)}><ArtCard color={UN_COLORS[i%4]} face={faces[i%faces.length]}/></button>)}
  </div></div>;
}
