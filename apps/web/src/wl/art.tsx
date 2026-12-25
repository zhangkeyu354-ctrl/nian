import type { CSSProperties } from "react";
import { CARDS, face, ICONS, sp, type Act, type Icon, type Sp, type TreeId } from "../../../../packages/woodland/src/data.ts";

export const pic = (name: string) => `/assets/wl/${name}.webp`;
/** 八种树各有一种颜色和一种叶子，颜色分不清也能看叶形。 */
export const COLOR: Record<TreeId, [string, string]> = { linden: ["#c3bd3f", "#5f5a12"], oak: ["#a87545", "#4d2f17"], fir: ["#4f9ba1", "#123f45"], birch: ["#e6dcc0", "#6d6246"], beech: ["#78b357", "#28521f"], maple: ["#e8923f", "#70360c"], douglas: ["#476f5b", "#14301f"], chestnut: ["#d8787a", "#6a2329"] };
const LEAF: Record<TreeId, string> = {
  linden: "M12 21C5 16 2 10 6 6C9 3.500 12 5 12 7C12 5 15 3.500 18 6C22 10 19 16 12 21Z", oak: "M12 22C11 19 7 19 8 16C4 16 4 12 7.500 11.500C5 9 7 6 9.500 7C9 2 15 2 14.500 7C17 6 19 9 16.500 11.500C20 12 20 16 16 16C17 19 13 19 12 22Z",
  fir: "M12 2L16.500 9H14L18.500 15H14.800L20 20H13.200V22.500H10.800V20H4L9.200 15H5.500L10 9H7.500Z", birch: "M12 21C6 18.500 4.500 12.500 12 3C19.500 12.500 18 18.500 12 21Z", beech: "M12 22C6.500 18 5.500 8 12 2C18.500 8 17.500 18 12 22Z",
  maple: "M12 22L11 17.500L5 19L6.500 15.500L2 12.500L6.500 11.500L6 7.500L9.500 9.500L12 2L14.500 9.500L18 7.500L17.500 11.500L22 12.500L17.500 15.500L19 19L13 17.500Z", douglas: "M12 2C15.500 5 17.500 9 17 13.500C16.700 17 14.500 20 12 22C9.500 20 7.300 17 7 13.500C6.500 9 8.500 5 12 2ZM8.200 9.500L12 12L15.800 9.500V11L12 13.500L8.200 11ZM7.800 14L12 16.500L16.200 14L15.900 15.500L12 18L8.100 15.500Z",
  chestnut: "M12 22L11 16C8 18 5 17.500 3 16C5.500 14.500 7.500 14 9.500 14.300C6.500 12.500 4.500 10 4 6.500C7.500 7.500 9.800 9.500 11 12.200C9.800 8.500 10 5 12 2C14 5 14.200 8.500 13 12.200C14.200 9.500 16.500 7.500 20 6.500C19.500 10 17.500 12.500 14.500 14.300C16.500 14 18.500 14.500 21 16C19 17.500 16 18 13 16Z",
};
export const Leaf = ({ id }: { id: TreeId }) => <span className="wl-leaf" style={{ "--c": COLOR[id][0], "--d": COLOR[id][1] } as CSSProperties} role="img" aria-label={sp(id as Sp).name + "色"}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={LEAF[id]} fillRule="evenodd"/></svg></span>;
const GLYPH: Record<Icon, string> = {
  tree: "M12 2C17 2 20 6 19 10C22 12 20 17 16 16.500H13.500V22H10.500V16.500H8C4 17 2 12 5 10C4 6 7 2 12 2Z", paw: "M12 11C15 11 18.500 15 18 18C17.600 20.500 14.500 20 12 20C9.500 20 6.400 20.500 6 18C5.500 15 9 11 12 11ZM5 8.500A2 2.700 0 1 0 5 14A2 2.700 0 1 0 5 8.500ZM9.200 3.500A2 2.800 0 1 0 9.200 9.200A2 2.800 0 1 0 9.200 3.500ZM14.800 3.500A2 2.800 0 1 0 14.800 9.200A2 2.800 0 1 0 14.800 3.500ZM19 8.500A2 2.700 0 1 0 19 14A2 2.700 0 1 0 19 8.500Z",
  bird: "M2 9L6 7C7 4 12 3.500 13.500 7C14.500 10 18 11 22 17L16.500 16C14 19.500 9 19 7 16C5.500 13.500 6 11 5.500 9.800ZM10 19H11.500V22H10ZM13 18.500H14.500V21.500H13Z", bat: "M12 9L10.500 6L9.800 9.500C7.500 8 4 7 1 9C3.500 11 3.500 13.500 4 16C6 14 7.500 14.500 8.500 16.500C10 15.500 11 17 12 19.500C13 17 14 15.500 15.500 16.500C16.500 14.500 18 14 20 16C20.500 13.500 20.500 11 23 9C20 7 16.500 8 14.200 9.500L13.500 6Z",
  insect: "M12 8C15 8 16.500 11 16.500 14.500C16.500 18.500 14.500 21 12 21C9.500 21 7.500 18.500 7.500 14.500C7.500 11 9 8 12 8ZM12 3.500A2.700 2.500 0 1 0 12 8A2.700 2.500 0 1 0 12 3.500ZM3 9L8 11.500V13L2.500 11ZM2 15H7.500V16.500H2ZM4 21L8 17.500L8.800 19L5 22ZM21 9L16 11.500V13L21.500 11ZM22 15H16.500V16.500H22ZM20 21L16 17.500L15.200 19L19 22Z", butterfly: "M11.300 8C9 3.500 3 3 2 6C1.500 9.500 5 12 9 12C5.500 12.500 4 15.500 5.500 18.500C7.500 21 10.500 18 11.300 14V19H12.700V14C13.500 18 16.500 21 18.500 18.500C20 15.500 18.500 12.500 15 12C19 12 22.500 9.500 22 6C21 3 15 3.500 12.700 8Z",
  hoof: "M10.800 3C6.500 5 4.500 11 5 20H10.800ZM13.200 3C17.500 5 19.500 11 19 20H13.200Z", deer: "M12 22C9.500 21 8 16 7.500 12.500L4 11.500L7 10L5.500 7L2.500 6V4L5 4.500V1.500H6.800V5.500L9.500 8.500H14.500L17.200 5.500V1.500H19V4.500L21.500 4V6L18.500 7L17 10L20 11.500L16.500 12.500C16 16 14.500 21 12 22Z", plant: "M11 22V13C5 13.500 3 9.500 3 5C8 5 11 7 12 10.500C13 6.500 16 3.500 21 3.500C21 9 18.500 12.500 13 12.500V22Z", fungus: "M12 3C17.500 3 21.500 7.500 21 12.500H15C14.500 16 15 19 16 21H8C9 19 9.500 16 9 12.500H3C2.500 7.500 6.500 3 12 3Z", amphibian: "M7.500 4A2.500 2.500 0 0 1 10 6.500H14A2.500 2.500 0 1 1 18 8C19 11 18 13 17 14L21 18V21H16L14.500 18.500H9.500L8 21H3V18L7 14C6 13 5 11 6 8A2.500 2.500 0 0 1 7.500 4Z",
};
export const Glyph = ({ id }: { id: Icon }) => <svg className="wl-glyph" viewBox="0 0 24 24" aria-hidden="true"><path d={GLYPH[id]} fillRule="evenodd"/></svg>;
export const Tag = ({ id }: { id: Icon }) => <span className="wl-tag"><Glyph id={id}/>{ICONS[id]}</span>;

/** 一张牌。大小由外面的 --w 定，里面全按比例。 */
export function CardView({ id, half, back }: { id: number; /** 只点亮一半 */ half?: number; back?: boolean }) {
  const c = CARDS[id];
  if (back || !c) return <span className="wl-card" data-kind="back"><i/></span>;
  if (c.kind === "winter") return <span className="wl-card" data-kind="winter" data-c={id}><b>冬</b></span>;
  return <span className="wl-card" data-kind={c.kind} data-c={id}>{c.faces.map((f, i) => { const s = sp(f.sp); return <span key={i} className="wl-half" data-dim={half !== undefined && half !== i || undefined} data-slot={f.slot ?? "tree"} style={{ "--c": COLOR[f.sym][0], "--d": COLOR[f.sym][1] } as CSSProperties}>
    <img src={pic(f.sp)} alt="" draggable={false}/><em>{s.cost}</em><Leaf id={f.sym}/><b>{s.name}</b></span>; })}</span>;
}
export const actText = (a: Act, from?: Sp): string => a.k === "draw" ? `摸 ${a.n} 张` : a.k === "drawPer" ? a.per === "hare" ? "林里几只野兔就摸几张" : "林里几头鹿就摸几张" : a.k === "again" ? "这回合完再走一回合" : a.k === "free" ? `免费放一张${ICONS[a.icon]}牌` : a.k === "gnat" ? "手里的蝙蝠随便放几只，不用付牌" : a.k === "bear" ? "空地的牌全搬进山洞" : a.k === "raccoon" ? "手牌藏几张进山洞，就再摸几张" : "想放几张牌都行，照常付";
/** 一半牌的全部说明 */
export function Facts({ card, half }: { card: number; half: number }) {
  const f = face(card, half), s = sp(f.sp);
  return <span className="wl-facts"><span className="wl-facts-head"><b>{s.name}</b>{s.icons.map(i => <Tag key={i} id={i}/>)}</span><span><u>得分</u>{s.points}</span>{s.act && <span><u>放下时</u>{actText(s.act)}</span>}{s.keep && <span><u>一直有</u>{s.keep}</span>}{s.note && <span><u>住法</u>{s.note}</span>}{s.bonus && <span className="wl-bonus"><u>奖励</u>付的牌全带<Leaf id={f.sym}/>：{s.bonus.map(b => actText(b)).join("，")}</span>}</span>;
}
export const SPOT = { top: "树顶", left: "左边", right: "右边", bottom: "树根" } as const;
export const short = (name: string) => name.replace(/^电脑·/, "");
