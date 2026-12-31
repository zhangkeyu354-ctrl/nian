import { INFO, recipeName, type AnyRecipe, type Ev } from "../../../../packages/eternal-decks/src/engine.ts";
import type { View } from "../../../../packages/eternal-decks/src/view.ts";
import { Card, Img } from "./art.tsx";
import { DICE, say, type Name } from "./words.ts";
/** 大事件盖在桌面中间演：醒来、钥匙、星星、龙、守门人。别的事在桌面上自己动，提示行说一句 */
export function Show({ v, e, name }: { v: View; e: Ev | null; name: Name }) {
  if (!e) return null; const box = (k: string, pic: React.ReactNode, h: string, p?: string) => <div className="ed-show" key={e.n} data-k={k} role="status"><div className="ed-show-in">{pic}<h2>{h}</h2>{p && <p>{p}</p>}</div></div>;
  switch (e.t) {
    case "wake": return box("wake", <span className="ed-rise"><Img s="snake" className="ed-snake"/><Img s={"e/" + e.e}/></span>, `${INFO[e.e!].name}醒了`, `${INFO[e.e!].curse}。它的 ${e.v} 张牌进了${name(e.seat)}的牌库`);
    case "dragon": return box("dragon", <span className="ed-rise"><Img s="snake" className="ed-snake"/><Img s="e/dragon"/></span>, "龙醒了", "下面一行的牌洗进了牌库，换四个更凶的族来");
    case "cat": return box("wake", <span className="ed-rise"><Img s="snake" className="ed-snake"/><Img s="e/cat"/></span>, "爱猫找到了", "它叼着最后一把钥匙。往后三章里，能替你送一颗宝石");
    case "keep": return e.card ? box("card", <span className="ed-rise"><Card c={e.card} big/></span>, `${name(e.seat2)}收藏了一张`) : null; case "catgem": return box("star", <span className="ed-rise"><Img s="e/cat"/></span>, "最后一颗给了猫");
    case "star": return box("star", <span className="ed-rise"><Img s="t/star-on"/></span>, v.cfg.stage === "A" ? `第 ${e.v} 颗星星` : "拿到星星", say(e, name));
    case "key": return box("key", <span className="ed-rise"><Img s={"t/key-" + (v.keys.at(-1)?.c ?? "Y")}/></span>, `第 ${e.v} 把钥匙`, say(e, name));
    case "attack": return box("boss", <span className="ed-rise"><Img s="e/keeper"/></span>, "守门人反击", DICE[e.v!]);
    case "hurt": return box("hurt", <span className="ed-rise"><Img s="e/keeper"/><em>−{e.v}</em></span>, `体力还剩 ${v.hp}`, e.s === "short" ? "这把钥匙要由对应颜色的人来打" : undefined);
    case "ability": case "gkcard": return box("card", <span className="ed-rise">{e.card && <Card c={e.card} big/>}</span>, e.t === "gkcard" ? "守门人翻开能力牌" : `${name(e.seat)}用了能力牌`);
    case "give": case "prize": case "take": return e.card && e.card.k !== "h" ? box("card", <span className="ed-rise"><Card c={e.card} big/></span>, say(e, name)) : null;
    case "craft": return box("card", <span className="ed-rise" data-fan>{e.cards?.map(c => <Card key={c.id} c={c} big/>)}</span>, `「${recipeName(e.s as AnyRecipe)}」宝石`, say(e, name));
    case "puzzle": return box("line", null, `第 ${e.v! + 1} 层谜题解开了`);
    case "task": return box("line", null, say(e, name));
    case "discs": case "tasks": case "reveal": case "shuffle": case "drain": case "steal": case "golemgem": case "field": return box("line", null, say(e, name));
    default: return null;
  }
}
