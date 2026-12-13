import { useId, useState } from 'react';
import { flipArt, FLIP_LIGHT_COLORS, FLIP_DARK_COLORS, FLIP_LIGHT_FACES, FLIP_DARK_FACES, type FlipSide, type FlipColor, type FlipFace } from '../card-art.ts';

const art = import.meta.glob<string>('/public/assets/un/cards/flip/*.svg', { query: '?raw', import: 'default', eager: true });
export function FlipArtCard({side, color = null, face}: {side: FlipSide; color?: FlipColor | null; face: FlipFace}) {
  const prefix = useId().replace(/[^a-zA-Z0-9]/g, '');
  const raw = art[`/public${flipArt(side,color,face)}`]
    .replace(/id="([^"]+)"/g, `id="${prefix}-$1"`)
    .replace(/href="#([^"]+)"/g, `href="#${prefix}-$1"`)
    .replace(/url\(#([^\)]+)\)/g, `url(#${prefix}-$1)`);
  return <span className="un-card un-flip-card" data-card={`${side}-${color ? `${color}-` : ''}${face}`} role="img" aria-label={`Flip ${side} ${color ?? ''} ${face}`} dangerouslySetInnerHTML={{__html:raw}}/>;
}

export function FlipGallery() {
  const [exposed,setExposed] = useState(22);
  return <section className="un-flip-gallery"><h2>UNO Flip · 108 张</h2>
    <label className="un-flip-exposure">手牌露出宽度 <select value={exposed} onChange={e=>setExposed(Number(e.target.value))}>{[22,28,34].map(n=><option key={n} value={n}>{n}px</option>)}</select></label>
    {(['light','dark'] as const).map(side=>{
      const colors = side === 'light' ? FLIP_LIGHT_COLORS : FLIP_DARK_COLORS;
      const faces = side === 'light' ? FLIP_LIGHT_FACES : FLIP_DARK_FACES;
      return <div key={side} className={`un-flip-side un-flip-${side}`}><h3>{side==='light'?'亮面 · 白边':'暗面 · 黑边'}</h3>
        {[7,20].map(count=><div key={count}><p className="un-note">{count} 张手牌 · 左侧露出 {exposed}px</p><div className="un-flip-hand-scroll"><div className="un-flip-hand" style={{width:(count-1)*exposed+100}}>{Array.from({length:count},(_,i)=><div key={i} style={{left:i*exposed,transform:`translateY(${Math.abs(i-(count-1)/2)*.7}px)`}}><FlipArtCard side={side} color={colors[i%4]} face={faces[i%faces.length]}/></div>)}</div></div></div>)}
        <div className="un-flip-sheet">{colors.map(color=><div className="un-contact-sheet" key={color}>{faces.map(face=><figure key={face}><FlipArtCard side={side} color={color} face={face}/><figcaption>{color} · {face}</figcaption></figure>)}</div>)}<div className="un-specials">{(['wild',side==='light'?'wild-draw2':'wild-draw-color'] as const).map(face=><figure key={face}><FlipArtCard side={side} face={face}/><figcaption>{face}</figcaption></figure>)}</div></div>
      </div>;
    })}
  </section>;
}
