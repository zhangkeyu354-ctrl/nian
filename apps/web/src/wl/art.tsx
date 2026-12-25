import type { CSSProperties, PointerEvent as Ptr, ReactNode } from "react";
import { CARDS, face, ICONS, PACKS, SPECIES, sp, type Act, type Den, type Icon, type Sp, type TreeId } from "../../../../packages/woodland/src/data.ts";

export const pic = (name: string) => `/assets/wl/${name}.webp`;
/** 牌面上的小场景 */
export const scene = (name: string) => `/assets/wl/card/${name}.webp`;
/** 每种树有一种颜色和一种叶子，颜色分不清也能看叶形。竹子只是印记，不算树种。 */
export const COLOR: Record<TreeId, [string, string]> = { linden: ["#a5bb35", "#48550c"], oak: ["#a06a3c", "#472a13"], fir: ["#4d8ab4", "#143a56"], birch: ["#e9dfc4", "#6b6044"], beech: ["#58a85c", "#1c4f24"], maple: ["#ea8d38", "#743609"], douglas: ["#3f6853", "#122e1e"], chestnut: ["#d86f78", "#6b1f29"], larch: ["#f0c33c", "#6e4c06"], stonepine: ["#7d62a6", "#33214f"], palm: ["#2ba98c", "#074639"], bamboo: ["#8f9a86", "#343c2e"] };
export const TREE_NAME = (id: TreeId) => id === "bamboo" ? "竹子" : sp(id as Sp).name;
const LEAF: Record<TreeId, string> = {
  linden: "M12 21C5 16 2 10 6 6C9 3.500 12 5 12 7C12 5 15 3.500 18 6C22 10 19 16 12 21Z", oak: "M12 22C11 19 7 19 8 16C4 16 4 12 7.500 11.500C5 9 7 6 9.500 7C9 2 15 2 14.500 7C17 6 19 9 16.500 11.500C20 12 20 16 16 16C17 19 13 19 12 22Z",
  fir: "M12 2L16.500 9H14L18.500 15H14.800L20 20H13.200V22.500H10.800V20H4L9.200 15H5.500L10 9H7.500Z", birch: "M12 21C6 18.500 4.500 12.500 12 3C19.500 12.500 18 18.500 12 21Z", beech: "M12 22C6.500 18 5.500 8 12 2C18.500 8 17.500 18 12 22Z",
  maple: "M12 22L11 17.500L5 19L6.500 15.500L2 12.500L6.500 11.500L6 7.500L9.500 9.500L12 2L14.500 9.500L18 7.500L17.500 11.500L22 12.500L17.500 15.500L19 19L13 17.500Z", douglas: "M12 2C15.500 5 17.500 9 17 13.500C16.700 17 14.500 20 12 22C9.500 20 7.300 17 7 13.500C6.500 9 8.500 5 12 2ZM8.200 9.500L12 12L15.800 9.500V11L12 13.500L8.200 11ZM7.800 14L12 16.500L16.200 14L15.900 15.500L12 18L8.100 15.500Z",
  larch: "M12 21L11 14L5 19L9 12.500L2 13L9 10.500L4 5L10.500 9L12 2L13.500 9L20 5L15 10.500L22 13L15 12.500L19 19L13 14Z", stonepine: "M12 2C17 5 19 10 18 15C17 19 14.500 22 12 22C9.500 22 7 19 6 15C5 10 7 5 12 2ZM8 8.500L12 11L16 8.500V10.300L12 13L8 10.300ZM7.400 13L12 16L16.600 13V14.800L12 18L7.400 14.800Z", palm: "M12.800 22H11.200L11.600 12C8 11.500 5 13.500 3 17C2.500 12 5.500 9 9.500 9.500C7.500 7.500 5 7 2.500 8C4.500 4 9 4 11.500 7.500C11.500 5 12.500 3 15 2C15.500 4.500 14.800 6.500 13.200 8C16 5.500 20 6 21.500 10C19 9 16.500 9.300 14.800 10.500C18.500 11 21 14 20 18.500C18.500 15 16 12.800 12.600 12Z", bamboo: "M11 22V13H13V22ZM12 12C9 9 9.500 5 12 2C14.500 5 15 9 12 12ZM10.500 13.500C6.500 13.500 4 11 3 7.500C7 7.500 9.800 9.500 10.500 13.500ZM13.500 13.500C14.200 9.500 17 7.500 21 7.500C20 11 17.500 13.500 13.500 13.500Z",
  chestnut: "M12 22L11 16C8 18 5 17.500 3 16C5.500 14.500 7.500 14 9.500 14.300C6.500 12.500 4.500 10 4 6.500C7.500 7.500 9.800 9.500 11 12.200C9.800 8.500 10 5 12 2C14 5 14.200 8.500 13 12.200C14.200 9.500 16.500 7.500 20 6.500C19.500 10 17.500 12.500 14.500 14.300C16.500 14 18.500 14.500 21 16C19 17.500 16 18 13 16Z",
};
export const Leaf = ({ id }: { id: TreeId }) => <span className="wl-leaf" style={{ "--c": COLOR[id][0], "--d": COLOR[id][1], ...(id === "birch" ? { "--l": COLOR.birch[1] } : {}) } as CSSProperties} role="img" aria-label={TREE_NAME(id) + "色"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={LEAF[id]} fillRule="evenodd"/></svg></span>;
const GLYPH: Record<Icon, string> = {
  tree: "M12 2C17 2 20 6 19 10C22 12 20 17 16 16.500H13.500V22H10.500V16.500H8C4 17 2 12 5 10C4 6 7 2 12 2Z", paw: "M12 11C15 11 18.500 15 18 18C17.600 20.500 14.500 20 12 20C9.500 20 6.400 20.500 6 18C5.500 15 9 11 12 11ZM5 8.500A2 2.700 0 1 0 5 14A2 2.700 0 1 0 5 8.500ZM9.200 3.500A2 2.800 0 1 0 9.200 9.200A2 2.800 0 1 0 9.200 3.500ZM14.800 3.500A2 2.800 0 1 0 14.800 9.200A2 2.800 0 1 0 14.800 3.500ZM19 8.500A2 2.700 0 1 0 19 14A2 2.700 0 1 0 19 8.500Z",
  bird: "M2 9L6 7C7 4 12 3.500 13.500 7C14.500 10 18 11 22 17L16.500 16C14 19.500 9 19 7 16C5.500 13.500 6 11 5.500 9.800ZM10 19H11.500V22H10ZM13 18.500H14.500V21.500H13Z", bat: "M12 9L10.500 6L9.800 9.500C7.500 8 4 7 1 9C3.500 11 3.500 13.500 4 16C6 14 7.500 14.500 8.500 16.500C10 15.500 11 17 12 19.500C13 17 14 15.500 15.500 16.500C16.500 14.500 18 14 20 16C20.500 13.500 20.500 11 23 9C20 7 16.500 8 14.200 9.500L13.500 6Z",
  insect: "M12 8C15 8 16.500 11 16.500 14.500C16.500 18.500 14.500 21 12 21C9.500 21 7.500 18.500 7.500 14.500C7.500 11 9 8 12 8ZM12 3.500A2.700 2.500 0 1 0 12 8A2.700 2.500 0 1 0 12 3.500ZM3 9L8 11.500V13L2.500 11ZM2 15H7.500V16.500H2ZM4 21L8 17.500L8.800 19L5 22ZM21 9L16 11.500V13L21.500 11ZM22 15H16.500V16.500H22ZM20 21L16 17.500L15.200 19L19 22Z", butterfly: "M11.300 8C9 3.500 3 3 2 6C1.500 9.500 5 12 9 12C5.500 12.500 4 15.500 5.500 18.500C7.500 21 10.500 18 11.300 14V19H12.700V14C13.500 18 16.500 21 18.500 18.500C20 15.500 18.500 12.500 15 12C19 12 22.500 9.500 22 6C21 3 15 3.500 12.700 8Z",
  hoof: "M10.800 3C6.500 5 4.500 11 5 20H10.800ZM13.200 3C17.500 5 19.500 11 19 20H13.200Z", deer: "M12 22C9.500 21 8 16 7.500 12.500L4 11.500L7 10L5.500 7L2.500 6V4L5 4.500V1.500H6.800V5.500L9.500 8.500H14.500L17.200 5.500V1.500H19V4.500L21.500 4V6L18.500 7L17 10L20 11.500L16.500 12.500C16 16 14.500 21 12 22Z", plant: "M11 22V13C5 13.500 3 9.500 3 5C8 5 11 7 12 10.500C13 6.500 16 3.500 21 3.500C21 9 18.500 12.500 13 12.500V22Z", shrub: "M12 3C15 3 17 5 17 7.500C20 7.500 22 10 21.500 12.500C21 15.500 18 17 15.500 16L13.200 18V22H10.800V18L8.500 16C6 17 3 15.500 2.500 12.500C2 10 4 7.500 7 7.500C7 5 9 3 12 3Z", alpine: "M1.500 20L8.500 6.500L12 12.500L14.500 9L22.500 20ZM8.500 10L6.500 14L8.300 13L9.800 14.300L10.800 13.500Z", edge: "M3 21C4.500 16 4.500 11 2.500 6C6.500 9 7.500 14 7 18.500C8 13 9.500 7.500 12.500 3C12.500 9 11.500 14 10.700 18.500C12.500 14.500 16 10.500 21 9C18 12.500 15.500 16.500 15 21Z", fungus: "M12 3C17.500 3 21.500 7.500 21 12.500H15C14.500 16 15 19 16 21H8C9 19 9.500 16 9 12.500H3C2.500 7.500 6.500 3 12 3Z", amphibian: "M7.500 4A2.500 2.500 0 0 1 10 6.500H14A2.500 2.500 0 1 1 18 8C19 11 18 13 17 14L21 18V21H16L14.500 18.500H9.500L8 21H3V18L7 14C6 13 5 11 6 8A2.500 2.500 0 0 1 7.500 4Z",
};
export const Glyph = ({ id }: { id: Icon }) => <svg className="wl-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPH[id]} fillRule="evenodd"/></svg>;
export const Tag = ({ id }: { id: Icon }) => <span className="wl-tag"><Glyph id={id}/>{ICONS[id]}</span>;

/** 山洞的样子；特殊山洞里各住着一位 */
const LODGER: Record<Den, Sp> = { collector: "raccoon", bat: "longeared", lonely: "bear", supply: "dormouse", smuggler: "fox" };
export const Cave = ({ den }: { den?: Den | null }) => <span className="wl-cave"><img src={pic("cave")} alt=""/>{den && <img src={pic(LODGER[den])} alt=""/>}</span>;
/** 一张牌。大小由外面的 --w 定，里面全按比例。色带是付牌要对的颜色，上面是费用和叶子。 */
export function CardView({ id, half, back }: { id: number; /** 只点亮一半 */ half?: number; back?: boolean }) {
  const c = CARDS[id];
  if (back || !c) return <span className="wl-card" data-kind="back"><img src={scene("back")} alt="" draggable={false}/></span>;
  if (c.kind === "winter") return <span className="wl-card" data-kind="winter" data-c={id}><img src={scene("winter")} alt="" draggable={false}/><b>冬天</b></span>;
  return <span className="wl-card" data-kind={c.kind === "shrub" ? "tree" : c.kind} data-c={id}>{c.faces.map((f, i) => { const s = sp(f.sp); return <span key={i} className="wl-half" data-dim={half !== undefined && half !== i || undefined} data-slot={f.slot ?? "tree"} data-sym={f.sym} style={{ "--c": COLOR[f.sym][0], "--d": COLOR[f.sym][1] } as CSSProperties}>
    <img src={scene(f.sp)} alt="" draggable={false}/><span className="wl-band"><em>{s.cost}</em><Leaf id={f.sym}/></span><b data-long={s.name.length > 3 || undefined}>{s.name}</b></span>; })}</span>;
}
/** 拿在手里看的大牌：跟着手指微微倾斜，光从一边扫过 */
export function Tilt({ children, className }: { children: ReactNode; className: string }) {
  const move = (e: Ptr<HTMLElement>) => { const n = e.currentTarget, r = n.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; n.style.setProperty("--ry", `${(x * 22).toFixed(1)}deg`); n.style.setProperty("--rx", `${(-y * 18).toFixed(1)}deg`); n.style.setProperty("--gx", `${Math.round(x * 100 + 50)}%`); n.style.setProperty("--gy", `${Math.round(y * 100 + 50)}%`); n.dataset.on = ""; };
  const rest = (e: Ptr<HTMLElement>) => { const n = e.currentTarget; for (const k of ["--rx", "--ry"]) n.style.setProperty(k, "0deg"); delete n.dataset.on; };
  return <span className={className + " wl-tilt"} onPointerMove={move} onPointerLeave={rest} onPointerUp={rest} onPointerCancel={rest}>{children}</span>;
}
const ACT: Partial<Record<Act["k"], string>> = { again: "这回合完再走一回合", gnat: "手里的蝙蝠随便放几只，不用付牌", bear: "空地的牌全搬进山洞", raccoon: "手牌藏几张进山洞，就再摸几张", mole: "想放几张牌都行，照常付", pick: "从空地拿 1 张", stash: "空地挑 2 张放进山洞", bees: "空地上带花草、灌木、树的牌全搬进山洞", bats: "空地上带蝙蝠的牌全拿到手里", sow: "空地的牌全部移出这一局", vole: "手牌随便挑几张种成树苗", later: "那一回合开头先摸 1 张", panda: "把移出的牌洗一洗，取 10 张放回牌堆顶", troll: "别家每人随机交出 1 张手牌，放进空地", mistletoe: "它住的树翻成树苗，再免费放一只鸟" };
export const actText = (a: Act): string => a.k === "draw" ? `摸 ${a.n} 张` : a.k === "drawPer" ? { hare: "林里几只兔子就摸几张", deer: "林里几头鹿就摸几张", shrub: "林里几丛灌木就摸几张" }[a.per] : a.k === "free" ? `免费放一张${a.only ? SPECIES[a.only as Sp].name : ICONS[a.icon] + "牌"}` : a.k === "again" && a.need ? `林里有${ICONS[a.need]}，就再走一回合` : ACT[a.k]!;
/** 一半牌的全部说明 */
export function Facts({ card, half }: { card: number; half: number }) {
  const f = face(card, half), s = sp(f.sp);
  return <span className="wl-facts"><span className="wl-facts-head"><b>{s.name}</b>{s.icons.map(i => <Tag key={i} id={i}/>)}{s.pack === "rare" && <span className="wl-tag" data-rare="">{PACKS.rare.name}</span>}</span><span><u>得分</u>{s.points}</span>{s.act && <span><u>放下时</u>{actText(s.act)}</span>}{s.keep && <span><u>一直有</u>{s.keep}</span>}{s.note && <span><u>住法</u>{s.note}</span>}{s.bonus && <span className="wl-bonus"><u>奖励</u>付的牌全带<Leaf id={f.sym}/>：{s.bonus.map(b => actText(b)).join("，")}</span>}</span>;
}
export const SPOT = { top: "树顶", left: "左边", right: "右边", bottom: "树根" } as const;
export const short = (name: string) => name.replace(/^电脑·/, "");
