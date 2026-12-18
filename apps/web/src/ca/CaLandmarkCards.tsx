import type { Habitat } from "../../../../packages/shared/src/ca/types.ts";
import type { LandmarkCard, LandmarkView } from "../../../../packages/shared/src/ca/landmark-types.ts";
import { fauna, lands } from "./ca-art.tsx";

const icons: Record<Habitat,string> = {
  mountain: "M3 26 11 12l5 7L22 7l8 19ZM18 16l4-4 4 6-4-2-2 2z",
  forest: "M12 4 4 17h5l-6 8h7v5h4v-5h7l-6-8h5ZM24 10l-5 9h3l-4 5h4v6h3v-6h5l-4-5h3z",
  prairie: "M13 27C12 19 8 12 4 9c5 1 10 6 12 11 1-8 5-13 12-16-5 5-9 12-9 19 4-5 8-7 12-8-4 4-7 8-8 12z",
  wetland: "M8 21h2V12c4 0 4-8 0-8s-4 8-2 8zm9 0h2V9c4 0 4-8 0-8s-4 8-2 8zm6 0h2l4-10-4 4zm-17 5 5-3 5 3 5-3 5 3 4-2v3l-4 2-5-3-5 3-5-3-5 3z",
  river: "M4 6h14l4 6-4 6 4 3 8 2v5H17l-6-5v-5l4-6-2-2H4z",
};
export function LandmarkStamp({habitat}:{habitat:Habitat}){
  return <svg className="ca-landmark-stamp" data-land={habitat} viewBox="0 0 40 40" aria-hidden="true">
    <path className="ca-stamp-bed" d="M20 1 36 10v20l-16 9-16-9V10z"/>
    <path className="ca-stamp-inset" d="M20 4 33 11.5v17L20 36 7 28.5v-17z"/>
    <path className="ca-stamp-sign" d={icons[habitat]} transform="translate(6 6) scale(.83)" fillRule="evenodd"/>
  </svg>;
}
export function landmarkRuleText(card:LandmarkCard){
  const h=lands[card.habitat], r=card.rule;
  switch(r.kind){
    case "wildlife":return `带${h}的地块，每住一只${r.animals.map(a=>fauna[a]).join("或")}得 ${r.points} 分。`;
    case "diversity-largest":return `最大的${h}连片里，每种不同动物得 ${r.points} 分。`;
    case "keystone-pairs":return `带${h}的原生地，被动物或地标占用的每两块得 ${r.points} 分。`;
    case "corridors":return `每片${r.minimum===2?"至少相连两块的":""}${h}得 ${r.points} 分。`;
    case "join-corridors":return `最大两片${h}的块数相加，只算进地形分和多数比较。`;
    case "increase-corridor":return `最大${h}连片多算 ${r.bonus} 块，只算进地形分和多数比较。`;
    case "limited-corridors":return `${r.total} 减去${h}的连片数量，最低 0 分。`;
    case "flat":return `建成这座地标就得 ${r.points} 分。`;
  }
}
const label=(card:LandmarkCard)=>card.title??lands[card.habitat]+"地标";
type Props={supply:LandmarkView; eligible?:LandmarkCard[]; owned?:LandmarkCard[]; disabled?:boolean; onChoose?:(card:LandmarkCard)=>void; onSkip?:()=>void};
export function LandmarkCards({supply,eligible,owned=[],disabled=false,onChoose,onSkip}:Props){
  const picking=!!onChoose;
  const shown=picking?(eligible??[]):supply.offers;
  const habitats=[...new Set(shown.map(c=>c.habitat))];
  return <div className="ca-landmark-book" data-picking={picking||undefined}>
    {picking ? <div className="ca-landmark-note"><b>新地块接成至少五块同色地形。</b><p>放地标还是留给动物？这里只能放一样。</p>
      <button type="button" data-ca-landmark-skip="true" disabled={disabled} onClick={onSkip}>跳过地标，选动物落点</button>
    </div> : <>
      <p className="ca-landmark-note">新地块接成至少五块同地形时，可在新格建一座地标。每种地形最多建一座，可不建。</p>
      {!!owned.length&&<section className="ca-landmark-set ca-landmark-collected" aria-label="这座保护地已建的地标">
        <h3>这里已建成</h3>{owned.map(c=><div className="ca-landmark-card" key={c.id}><LandmarkStamp habitat={c.habitat}/><span><b>{label(c)}</b><small>{landmarkRuleText(c)}</small></span></div>)}
      </section>}
    </>}
    {habitats.map(h=><section className="ca-landmark-set" aria-label={lands[h]+"地标"} key={h}>
      <h3>{lands[h]}地标 <small>供应剩 {supply.tokens[h]} 枚</small></h3>
      {shown.filter(c=>c.habitat===h).map(c=>{
        const content=<><LandmarkStamp habitat={h}/><span><b>{label(c)}</b><small>{landmarkRuleText(c)}</small></span>{picking&&<i aria-hidden="true">选</i>}</>;
        return onChoose?<button key={c.id} type="button" className="ca-landmark-card" data-ca-landmark-pick={c.id} disabled={disabled} onClick={()=>onChoose(c)}>{content}</button>
          :<div key={c.id} className="ca-landmark-card">{content}</div>;
      })}
    </section>)}
    {!shown.length&&<p className="ca-landmark-note">{picking?"目前没有可领取的地标。":"可领取的地标卡已用完。"}</p>}
  </div>;
}
