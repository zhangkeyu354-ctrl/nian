import type { Goods, PlayerState } from "../../../../packages/agricola/engine/index.mjs";
import type { AgView } from "../../../../packages/agricola/src/protocol.ts";
import { prices } from "./parts.tsx";
import { metaOf, say, type CardMeta } from "./words.ts";

/* 给玩家看的提醒：为什么去不了、差几个。能不能走永远由引擎说了算，这里只负责解释。 */

const people = (p: PlayerState) => p.workers.filter(w => w.isActive || w.isNewborn).length;
const missing = (want: Goods, have: Goods): Goods => Object.fromEntries(Object.entries(want).flatMap(([k, n]) => { const d = (n ?? 0) - (have[k as "wood"] ?? 0); return d > 0 ? [[k, d]] : []; }));
const none = (g: Goods) => !Object.keys(g).length, sum = (g: Goods) => Object.values(g).reduce<number>((a, b) => a + (b ?? 0), 0);
const words = (g: Goods) => Object.entries(g).map(([k, n]) => `${n} ${say("resources." + k)}`).join("、");
const STUFF = { wood: "wood", clay: "clay", stone: "stone" } as const;

/** 收获前食物差几个；cover：手上的谷物蔬菜，加上田里这次能收的，够不够顶。 */
export function shortFood(p: PlayerState | undefined) {
  const need = (p?.harvestRequirements as { food?: number } | undefined)?.food ?? 0; if (!p) return { lack: 0, cover: false };
  const lack = Math.max(0, need - p.resources.food), crops = p.fields.filter(f => f.stacks.some(s => s.remaining > 0 && (s.kind === "grain" || s.kind === "vegetable"))).length;
  return { lack, cover: lack > 0 && p.resources.grain + p.resources.vegetable + crops >= lack };
}

/** 买这张牌还差什么；买得起、不要钱、能拿旧炉子换，都返回空。只按牌面价算。 */
export function lacks(c: CardMeta | undefined, me: PlayerState): Goods | null {
  if (!c) return null; const back = (c.cost as { cards?: { list: string[] } } | undefined)?.cards?.list ?? [], all = prices(c);
  if (!all.length || back.some(id => me.improvements.includes(id))) return null;
  const gaps = all.map(g => missing(g, me.resources)).sort((a, b) => sum(a) - sum(b)); return none(gaps[0]) ? null : gaps[0];
}

/** 引擎说这一格去不了，猜出最可能的原因；说不准就返回空，不乱讲。 */
export function whyNot(id: string, v: AgView, me: PlayerState): string | null {
  const s = v.spaces.find(x => x.id === id), r = me.resources, base = id.replace(/-(3|4|56|6)$/, ""); if (!s) return null;
  if (s.takenBy.length) return null;
  const roof = STUFF[me.houseType], room = missing({ [roof]: 5, reed: 2 }, r), full = people(me) >= 5, cold = (v.season as { currentSeason?: string } | null)?.currentSeason === "winter", planted = (f: PlayerState["fields"][number]) => f.stacks.some(x => x.remaining > 0);
  switch (base) {
    case "forest": case "clay-pit": case "reed-bank": case "fishing": case "copse": case "grove": case "hollow": case "traveling-players": case "sheep-market": case "pig-market": case "cattle-market": case "western-quarry": case "eastern-quarry":
      return none(s.resources) ? "这里的货被拿光了，下一轮才补" : null;
    case "farm-expansion": { const barn = missing({ wood: 2 }, r); if (none(room) || none(barn) && me.stableTiles.length < 4) return null; return `盖房还差 ${words(room)}` + (me.stableTiles.length >= 4 ? "，畜栏已经建满 4 个" : `；建畜栏还差 ${words(barn)}`); }
    case "house-building": return none(room) ? null : `盖房还差 ${words(room)}`;
    case "house-redevelopment": case "farm-redevelopment": {
      if (me.houseType === "stone") return "已经是石屋了，不能再翻修"; const gap = missing({ [me.houseType === "wood" ? "clay" : "stone"]: me.roomTiles.length, reed: 1 }, r); return none(gap) ? null : `翻修 ${me.roomTiles.length} 间房，还差 ${words(gap)}`;
    }
    case "wish-children": case "modest-wish-children": return full ? "家里已经有 5 口人，满了" : me.rooms <= people(me) ? `${me.rooms} 间房住着 ${people(me)} 口人，先盖一间新房` : null;
    case "urgent-wish-children": return full ? "家里已经有 5 口人，满了" : null;
    case "fencing": return me.fenceSegments.length >= 15 ? "15 段围栏已经用完" : !me.pastures.length && r.wood < 4 ? `圈一格最少要 4 木材，手上有 ${r.wood}` : r.wood ? null : "没有木材，围栏每段要 1 木材";
    case "grain-utilization": { if (!r.grain && !r.vegetable) return "手上没有谷物和蔬菜，没东西可种"; const bake = r.grain ? "，也没有炉子能烤面包" : ""; if (!me.fields.length) return "还没有田，先去农田犁一块" + bake; return me.fields.every(planted) ? "田都种满了" + bake : null; }
    case "lessons": { if (!me.occupationHand.length) return "手上没有职业牌了"; const n = me.occupationPlayed.length, fee = id === "lessons" ? n ? 1 : 0 : id === "lessons-4" && n < 2 ? 1 : id === "lessons-4" || id === "lessons-3" ? 2 : 0; return r.food < fee ? `打这张职业要 ${fee} 食物，手上有 ${r.food}` : null; }
    case "major-improvement": return !v.majors.some(c => !lacks(metaOf(c), me)) ? `材料不够${v.bare ? "" : "，也没有能打的小改良"}。点下面的「主要改良」看每张差什么` : null;
    case "farmland": return cold ? null : "没有能犁的空地了";
    case "cultivation": return cold ? null : "没有能犁的空地，也没有能种的田";
    case "side-job": return r.wood || r.grain ? null : "没有木材，建畜栏要 1 木材";
  }
  return null;
}
