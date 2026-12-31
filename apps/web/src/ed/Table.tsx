import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { allPlays, canAct, canFace, canMake, catTakes, drawCount, gemReady, keepWhy, maxCraft, sweepRows, tipOn, type DiscUse, type DiscMove, combos, fieldWhy, firstOk, freeGive, giveWhy, INFO, naked, openRecipes, RECIPES, riverWhy, STAGES, LEVELS, targets, twice, type AnyRecipe, type Card as C, type Eid, type Move, type Recipe } from "../../../../packages/eternal-decks/src/engine.ts";
import type { EdAction, EdSnapshot } from "../../../../packages/eternal-decks/src/protocol.ts";
import { FIELDS } from "../../../../packages/eternal-decks/src/data.ts";
import { Card, cardName, Img, seatStyle, short, shortOf } from "./art.tsx";
import { Ask, askTitle } from "./Ask.tsx";
import { AwakeZone, Gems, Marks, MyTasks, River, Rows, StagePanel, type Desk } from "./Board.tsx";
import { Final } from "./Final.tsx";
import { Info } from "./Info.tsx";
import { Fuse, Icon, Seg, Sheet, useSeconds } from "./parts.tsx";
import { useFilm, useGlide } from "./replay.ts";
import { cue } from "./sfx.ts";
import { Show } from "./Show.tsx";
import { canGrow, Discs, PaperSheet, TaleFinal, discWord } from "./Tale.tsx";
import { say, type Name } from "./words.ts";

type Pick = { cards: number[]; to: string | null; flip: boolean; face: boolean; recipe: Recipe | null; target: Eid | null; extra: string[] };
const NONE: Pick = { cards: [], to: null, flip: false, face: false, recipe: null, target: null, extra: [] };
/** 目标和爱心：几颗星、几把钥匙 */
function Goal({ v }: { v: EdSnapshot["view"] & object }) {
  const st = v.cfg.stage, star = st === "A", n = star ? v.cfg.goal ?? 4 : 4; if (st === "P") return <span className="ed-goal" data-at="goal"><b>{v.awake.length} / 9</b></span>;
  return <span className="ed-goal" data-many={n > 4 || undefined} data-at="goal" role="img" aria-label={star ? `星星 ${v.stars.length} 颗，要 ${n} 颗` : `钥匙 ${v.keys.length} 把，要 4 把`}>{Array.from({ length: n }, (_, i) => star ? <Img key={i} s={i < v.stars.length ? "t/star-on" : "t/star"} className={i < v.stars.length ? "" : "ed-off"}/> : <Img key={i} s={v.keys[i] ? "t/key-" + v.keys[i].c : "t/key-x"} className={v.keys[i] ? "" : "ed-off"}/>)}{n > 4 && <b>{v.stars.length} / {n}</b>}</span>;
}
const Hearts = ({ n, hit }: { n: number; hit: boolean }) => <span className="ed-hearts" data-hit={hit || undefined} role="img" aria-label={`爱心 ${n} 颗`}>{[0, 1, 2].map(i => <Img key={i} s="t/heart" className={i < n ? "" : "ed-off"}/>)}</span>;

export function Table({ snap, me: mine, go, busy: net, host, party, back, menu, openLog, stop }: { snap: EdSnapshot; me: number; go: (a: EdAction) => Promise<boolean>; busy: boolean; host: boolean; party: boolean; back: () => void; menu: () => void; openLog: () => void; stop: () => void }) {
  const root = useRef<HTMLDivElement>(null), { v, e } = useFilm(snap, mine), solo = !!v.cfg.solo, playing = !!e; useGlide(root, v, e);
  // 演到一半的场面里，问题可能已经答完、步骤还没换，两样都在才算在问
  const asked = v.step === "ask" ? v.ask : null, me = solo && mine >= 0 ? asked ? asked.seat : v.seat : mine, my = v.seats[me], name: Name = i => i === undefined ? "" : i === me && !solo ? "你" : short(snap.players[i]?.name ?? "");
  const [mode, setMode] = useState<"card" | "gem" | "mark" | "disc">("card"), [p, setP] = useState<Pick>(NONE), [disc, setDisc] = useState(0), [info, setInfo] = useState<string | null>(null), [note, setNote] = useState(""), [draw, setDraw] = useState(false), [how, setHow] = useState<DiscUse>("draw"), [paper, setPaper] = useState(false);
  const live = !playing && v.step !== "over" && mine >= 0, turn = live && v.seat === me && (v.step === "turn" || v.step === "second"), asking = live && !!asked && asked.seat === me, busy = net || playing, tale = v.tale, after = live && v.seat === me && v.step === "after";
  const left = useSeconds(snap.wait?.total ? snap.wait.seconds : undefined, `${snap.match}:${v.turn}:${v.step}:${snap.wait?.kind}`);
  const reset = () => { setP(NONE); setMode(m => m === "mark" ? m : "card"); setNote(""); }, hand = my?.hand ?? [];
  // 换人、演完一步就把手上的选择放下
  useEffect(() => { setP(NONE); setMode("card"); setNote(""); }, [v.turn, v.step, me]);
  useEffect(() => { if (left > 0 && left <= 5 && (turn || asking) && snap.wait?.total) cue("tick"); }, [left]);
  const card = (mode === "card" || mode === "disc") && p.cards.length === 1 ? hand.find(c => c.id === p.cards[0]) : undefined, second = v.step === "second", must = turn && twice(v, me) === "must", able = mode === "card" && card?.k === "a" && !p.face && p.to === null && !second && !must, ab = able ? card!.a : undefined, sealed = my?.perk === "sealed";
  const send = async (m: Move) => { const ok = await go(m); if (ok) reset(); return ok; };
  const good = useMemo(() => must && !second && turn ? firstOk(v, me) : null, [v, me, must, second, turn]);
  /** 这张牌放到第 r 行行不行：先试原样，再试对调，再试盖着 */
  const fit = (c: C, r: number, flip: boolean, face: boolean): { why: string | null; flip: boolean; face: boolean } => {
    const ok = (f: boolean, d: boolean) => fieldWhy(v, me, c, r, { flip: f, face: d }) ?? (good && !good.some(m => m.card === c.id && m.to === r && !!m.flip === f && !!m.face === d) ? "这样放，第二张就接不上了" : null), face0 = c.k === "a" || face;
    const tries: [boolean, boolean][] = [[flip, face0], ...(c.k === "n" && c.c!.length > 1 ? [[!flip, false]] as [boolean, boolean][] : []), ...(canFace(v, me, c) ? [[false, true]] as [boolean, boolean][] : [])]; for (const [f, d] of tries) if (!ok(f, d)) return { why: null, flip: f, face: d }; return { why: ok(...tries[0]), flip, face };
  };
  const open = turn && !second ? openRecipes(v) : [], can = turn && !second && hand.length > 0 ? open.filter(r => combos(hand.filter(c => c.k !== "s" && c.k !== "w"), maxCraft(v, me)).some(l => canMake(v, me, r, l))) : [], gems = turn && !second && targets(v).length ? gemReady(v, me) : [], cat = mode === "gem" && catTakes(v);
  const gemCards = hand.filter(c => p.cards.includes(c.id)), gemFits = mode === "gem" ? open.filter(r => gemCards.length && canMake(v, me, r, gemCards)) : [];
  const given = mode === "gem" ? gems.find(k => p.extra.includes("g:" + k)) : undefined;
  const recipe = given ? null : mode === "gem" ? p.recipe && gemFits.includes(p.recipe) ? p.recipe : gemFits.length === 1 ? gemFits[0] : null : p.recipe, aims = mode === "gem" ? recipe ? targets(v, recipe) : targets(v) : ab === "B3" || ab === "KJ" ? targets(v) : [], target = p.target && aims.includes(p.target) ? p.target : aims.length === 1 ? aims[0] : null;
  const riverOk = (c: C) => riverWhy(v, c) ?? (good && !good.some(m => m.card === c.id && m.to === "river") ? "这样放，第二张就接不上了" : null);
  const need3 = Math.min(2, v.river.filter(c => c.id !== v.keyRare).length);
  /** 用圆片放牌：伽马能盖着放，别人是不管诅咒放 */
  const lay = (c: C, r: number): { why: string | null; flip: boolean } => { if (how === "down") return { why: fieldWhy(v, me, c, r, { face: true, force: true, cur: [] }), flip: false }; if (c.k === "a") return { why: "能力牌不能这样放", flip: false }; const a = fieldWhy(v, me, c, r, { cur: [], flip: p.flip }); return a && c.k === "n" && c.c!.length > 1 && !fieldWhy(v, me, c, r, { cur: [], flip: !p.flip }) ? { why: null, flip: !p.flip } : { why: a, flip: p.flip }; };
  const picked = hand.filter(c => p.cards.includes(c.id)), many = how === "give" && !!tale && tipOn(tale, me, "any");
  const discTo = (id: string): string | null => {
    if (how === "river") return id[0] === "c" && v.river.some(c => "c" + c.id === id) ? null : "点河里的一张牌";
    if (how === "sweep") return id[0] === "f" && sweepRows(v).includes(+id[1]) ? null : "点最右边的那张牌";
    if (how === "lend" || how === "give" || how === "store") { if (how !== "lend" && !picked.length) return "先点一张手牌"; if (id[0] !== "d" || +id[1] === me) return "点上面另一个魔像"; return how === "store" ? keepWhy(tale!, +id[1], picked[0]) : null; }
    if (how === "free" || how === "down") return !card ? "先点一张手牌" : id[0] === "f" ? lay(card, +id[1]).why : "点场上的一行"; return "";
  };
  /** 选了牌以后，某个地方现在能不能点 */
  const ok = (id: string): boolean => {
    if (mode === "mark") return true; if (mode === "disc") return discTo(id) === null; if (!turn || !p.cards.length && mode !== "gem") return false;
    if (id[0] === "e") return aims.includes(id.slice(2) as Eid); if (id[0] === "j") return mode === "gem" ? can.includes(id.slice(2) as Recipe) : ab === "B3" && !sealed && v.recipes.includes(id.slice(2) as AnyRecipe) && !v.used.includes(id.slice(2) as AnyRecipe) && id !== "j:r159";
    if (!card) return false; if (id[0] === "c") return ab === "C3" && !sealed && Number(id.slice(1)) !== v.keyRare;
    if (id[0] === "f") { if (id.length > 2) { const x = v.rows[+id[1]].cells[+id[3]]; return ab === "C2" && !sealed && !!x && !x.camp; } return !fit(card, +id[1], p.flip, p.face).why; }
    if (id === "v") return !riverOk(card); if (id[0] === "d") return !second && !must && +id[1] !== me && !giveWhy(v, me, card); return false;
  };
  const autoGem = (r: Recipe) => { const l = combos(hand.filter(c => c.k !== "s" && c.k !== "w"), maxCraft(v, me)).filter(l => canMake(v, me, r, l)).sort((a, b) => cost(a) - cost(b))[0]; if (l) setP(x => ({ ...x, cards: l.map(c => c.id), recipe: r })); };
  const refuse = (t: string) => { cue("bad"); setNote(t); };
  const tap = (id: string) => {
    if (mode === "mark") { if (!/^(f\d-\d|v|x|j:.+|e:..|d\d)$/.test(id)) return; const at = my?.marks[disc] === id ? null : id; cue(at ? "pick" : "off"); void go({ type: "MARK", i: disc, at }); setMode("card"); return; }
    if (id === "v!") { cue("tap"); setInfo("v"); return; }
    if (mode === "disc") { const why = discTo(id); if (why) { refuse(why); return; } if (why === "") return; setNote(""); cue("pick"); if (id[0] === "c") setP(x => ({ ...x, extra: [id] })); else setP(x => ({ ...x, to: id[0] === "f" ? id[1] : id, ...(card && id[0] === "f" && how !== "sweep" ? { flip: lay(card, +id[1]).flip, face: how === "down" } : {}) })); return; }
    if (turn && (p.cards.length || mode === "gem")) {
      setNote("");
      if (id[0] === "e") { if (ok(id)) { cue("pick"); setP(x => ({ ...x, target: id.slice(2) as Eid })); return; } if (mode === "gem" || ab === "B3" || ab === "KJ") { refuse(`${INFO[id.slice(2) as Eid].name}不能收宝石`); return; } }
      else if (id[0] === "j") { const r = id.slice(2) as Recipe; if (ok(id)) { cue("pick"); if (mode === "gem") autoGem(r); else setP(x => ({ ...x, recipe: x.recipe === r ? null : r })); return; } if (mode === "gem") { refuse(v.used.includes(r) ? "这颗宝石做过了" : "手里的牌不够做这颗"); return; } }
      else if (card) {
        if (id[0] === "c") { cue("pick"); setP(x => ({ ...x, extra: x.extra.includes(id) ? x.extra.filter(y => y !== id) : [...x.extra, id].slice(-need3) })); return; }
        if (id[0] === "f") {
          if (id.length > 2 && ok(id)) { cue("pick"); setP(x => ({ ...x, extra: [id] })); return; } if (ab === "C2" && !sealed && !canFace(v, me, card)) { refuse("点场上的一张牌来交换"); return; }
          const r = +id[1], f = fit(card, r, p.flip, p.face); if (f.why) { refuse(f.why); return; } cue("pick"); setP(x => ({ ...x, to: "" + r, flip: f.flip, face: f.face, extra: [] })); return;
        }
        if (id === "v") { const w = riverOk(card); if (w) refuse(w); else { cue("pick"); setP(x => ({ ...x, to: "v", face: false, extra: [] })); } return; }
        if (id[0] === "d" && +id[1] !== me) { const w = second ? "第二张只能放进场地或河里" : must ? "节日里要出两张牌，不能送牌" : giveWhy(v, me, card); if (w) refuse(w); else { cue("pick"); setP(x => ({ ...x, to: id, face: false, extra: [] })); } return; }
      }
    }
    cue("tap"); setInfo(id.replace(/^(f\d)-(\d)$/, (all, r: string, i: string) => { const x = v.rows[+r[1]].cells[+i]; return x?.card ? "c" + x.card.id : r; }));
  };
  const pickCard = (c: C) => {
    if (mode === "disc") { if (!["give", "free", "down", "store"].includes(how)) return; const on = p.cards.includes(c.id); cue(on ? "off" : "pick"); setNote(""); setP(x => ({ ...NONE, to: many ? x.to : null, cards: on ? x.cards.filter(y => y !== c.id) : many ? [...x.cards, c.id] : [c.id] })); return; }
    if (!turn) { cue("tap"); setInfo("c" + c.id); return; } setNote("");
    if (mode === "gem") { if (c.k === "s" || c.k === "w") { refuse("骷髅牌不能做宝石"); return; } cue(p.cards.includes(c.id) ? "off" : "pick"); setP(x => ({ ...x, recipe: null, cards: x.cards.includes(c.id) ? x.cards.filter(y => y !== c.id) : [...x.cards, c.id].slice(-maxCraft(v, me)), extra: [] })); return; }
    const off = p.cards[0] === c.id; cue(off ? "off" : "pick"); setMode("card"); setP(off ? NONE : { ...NONE, cards: [c.id] });
  };
  const rowOf = p.to && /^\d$/.test(p.to) ? +p.to : -1, ghostAt = rowOf >= 0 && card ? (() => { const cells = v.rows[rowOf].cells, o = card.k === "w" ? cells.findIndex(c => c.card?.k === "s") : card.k === "s" ? -1 : cells.findIndex(naked); return `f${rowOf}-${o >= 0 ? o : cells.length}`; })() : p.to === "v" ? "v" : "", bothWays = mode === "card" && card && rowOf >= 0 && card.k === "n" && card.c!.length > 1 && !p.face && !fieldWhy(v, me, card, rowOf, { flip: !p.flip });
  // 美杜莎能捡的稀有牌
  const rares = ab === "C1" ? v.discard.filter(c => c.k === "r" || v.cfg.level === "pro" && c.k === "n" && c.c === "P").filter((c, i, l) => l.findIndex(x => x.k === c.k && x.n === c.n) === i) : [], rareOn = rares.find(c => p.extra.includes("r" + c.id)) ?? (rares.length === 1 ? rares[0] : undefined);
  const desk: Desk = { v, e, tap, ok, aim: mode === "disc" ? how !== "draw" && how !== "four" : mode !== "mark" && turn && (mode === "gem" ? true : !!card), ghost: card && ghostAt ? { card, at: ghostAt, flip: p.flip, face: p.face } : null, picked: [...p.extra, ...(target && (mode === "gem" ? !!recipe || !!given : ab === "KJ" || !!p.recipe) ? ["e:" + target] : []), ...(recipe ? ["j:" + recipe] : []), ...(p.to === "v" ? ["v"] : [])] };
  const puz = new Set(e?.t === "puzzle" && e.s ? e.s.split(",") : []);
  /** 圆片抽牌能怎么抽：都从自己牌库、各一张、都从随机牌堆 */
  const ways = useMemo(() => { const n = tale && my ? drawCount(v, me) : 0, l: NonNullable<DiscMove["from"]>[] = []; if (!n) return l; const own = me === 2 ? 0 : my.deck.length, rand = tipOn(tale!, me, "rand") ? v.random.length : 0; for (let k = n; k >= 0; k--) if (k <= own && n - k <= rand) l.push([...Array(k).fill("own"), ...Array(n - k).fill("rand")]); return l; }, [v, me]);
  /** 确认键：写清按下去会发生什么 */
  const act: { t: string; m: Move | null; why?: string } | null = (() => {
    if (mode === "disc") {
      const m = { type: "DISC", use: how } as const, to = p.to?.[0] === "d" ? +p.to[1] : -1, ids = p.cards, what = discWord(v, me, how);
      switch (how) {
        case "draw": { const from = ways[+(p.extra[0] ?? 0)] ?? ways[0]; return { t: `抽 ${from?.length ?? 0} 张`, m: from ? { ...m, from } : null, why: ways.length > 1 ? "选从哪里抽" : what }; }
        case "four": return { t: "这一章都补到 4 张", m, why: "两枚圆片都会用掉" }; case "river": { const c = v.river.find(c => p.extra.includes("c" + c.id)); return { t: c ? `拿走${cardName(c)}` : "点河里的一张牌", m: c ? { ...m, cards: [c.id] } : null, why: what }; }
        case "sweep": { const l = sweepRows(v), row = l.length === 1 ? l[0] : l.includes(+(p.to ?? -1)) ? +p.to! : null; return { t: row === null ? "选弃哪一张" : `弃掉${["上面", "中间", "下面"][row]}一行最右边那张`, m: row === null ? null : { ...m, row }, why: l.length > 1 ? "有几行一样长，点其中一行" : what }; }
        case "lend": return { t: to < 0 ? "点另一个魔像" : `给${name(to)}一枚圆片`, m: to < 0 ? null : { ...m, to }, why: what };
        case "give": case "store": return { t: !ids.length ? "先点手牌" : to < 0 ? "点另一个魔像" : how === "give" ? `送 ${ids.length} 张给${name(to)}` : `收藏到${name(to)}那里`, m: !ids.length || to < 0 ? null : { ...m, cards: ids, to }, why: what };
        default: return { t: !card ? "先点手牌" : rowOf < 0 ? "点场上的一行" : `${how === "down" ? "盖着" : ""}放到${FIELDS[v.rows[rowOf].fields[0]].name}`, m: !card || rowOf < 0 ? null : { ...m, cards: ids, row: rowOf, ...(p.flip ? { flip: true } : {}) }, why: what };
      }
    }
    if (after) return { t: "结束回合", m: { type: "STOP" }, why: "还能用圆片，或者结束回合" };
    if (!turn) return null;
    if (given) return { t: target ? `送给${INFO[target].name}` : "选送给哪一族", m: target ? { type: "GEM", from: given, target } : null, why: given === "cat" ? "爱猫的宝石一趟只有一颗，用掉就没了" : "不用出牌，直接送" };
    if (mode === "gem") { if (cat && recipe) return { t: "做成宝石，送给爱猫", m: { type: "JEWEL", cards: p.cards, recipe, target: "A1" }, why: "九个族都有宝石了，最后一颗给猫" }; if (!gemCards.length) return { t: "先点要用的牌", m: null, why: "点一种宝石会自动挑牌，也能自己点手牌" }; if (!recipe) return { t: gemFits.length ? "选做哪一种" : "这几张做不成", m: null, why: gemFits.length ? "这几张牌能做好几种宝石，点一种" : `${gemCards.map(cardName).join("、")}，换几张试试` }; if (!target) return { t: "选送给哪一族", m: null, why: `做「${RECIPES[recipe].name}」。点一个醒着的族，解除它的诅咒` }; return { t: `做成宝石，送给${INFO[target].name}`, m: { type: "JEWEL", cards: p.cards, recipe, target } , why: `解除：${INFO[target].curse}` }; }
    if (!card) return second ? { t: "不放第二张", m: must && allPlays(v, me).length ? null : { type: "STOP" }, why: "还能再放一张，也可以到此为止" } : null;
    if (p.to === "k") return { t: `收藏${cardName(card)}`, m: { type: "STORE", card: card.id }, why: `值 ${2 + (card.k === "r" ? v.cfg.stage === "C" ? 3 : v.cfg.stage === "D" ? 2 : 0 : 0)} 分${v.cfg.stage === "E" ? "，还能得一颗宝石" : v.cfg.stage === "A" || v.cfg.stage === "B" ? "，还能多学一样本事" : ""}` };
    if (p.to?.[0] === "d") return { t: `送给${name(+p.to[1])}${freeGive(v, me, card) ? "" : "，花 1 颗爱心"}`, m: { type: "GIVE", card: card.id, to: +p.to[1] } }; if (p.to === "v") return { t: v.river.length === 4 ? v.bonus.length || v.dragon || v.cfg.stage === "F" ? "放进河里，河会冲走" : "放进河里，会输" : "放进河里", m: { type: "PLAY", card: card.id, to: "river" } }; if (rowOf >= 0) return { t: `${p.face ? "盖着" : ""}放到${FIELDS[v.rows[rowOf].fields[0]].name}`, m: { type: "PLAY", card: card.id, to: rowOf, ...(p.flip ? { flip: true } : {}), ...(p.face ? { face: true } : {}) } };
    if (card.k !== "a" || second || must) return { t: "选放到哪里", m: null, why: "点亮着的一行、河，或者点队友送牌" };
    const use = { type: "ABILITY", card: card.id } as const, t = "使用：" + shortOf(card.a), other = "，也可以点河放进去"; if (sealed) return { t: "打出去，没有效果", m: use };
    switch (ab) {
      case "C2": { const x = p.extra[0]; return x ? { t: "换到手里", m: { ...use, row: +x[1], i: +x[3] }, why: "能力牌留在场上当稀有牌" } : { t: "点场上一张牌", m: null, why: "能力牌换到场上，那张牌回到手里" + other }; }
      case "C3": return p.extra.length < need3 ? { t: `从河里点 ${need3} 张`, m: null, why: "拿到手里" + (need3 ? "" : other) } : { t: need3 ? `拿这 ${need3} 张` : "打出去，河是空的", m: { ...use, cards: p.extra.map(x => +x.slice(1)) } };
      case "C1": return !rares.length ? { t: "打出去，没有牌可捡", m: use, why: "弃牌堆里没有稀有牌" + other } : { t: rareOn ? "捡回河边当奖励" : "选一张", m: rareOn ? { ...use, cards: [rareOn.id] } : null, why: "从弃牌堆捡" };
      case "B3": case "KJ": { const r = ab === "KJ" ? v.used.includes("trio") ? null : "trio" as Recipe : p.recipe, none = !targets(v).length || ab === "KJ" && !r; return none ? { t: "打出去，没有族能收", m: use, why: "现在做不了宝石" + other } : !r ? { t: "点一种宝石", m: null, why: "不用出牌，直接做成" } : !target ? { t: "选送给哪一族", m: null, why: "点一个醒着的族，解除它的诅咒" } : { t: `送给${INFO[target].name}`, m: { ...use, ...(ab === "B3" ? { recipe: r } : {}), target }, why: `解除：${INFO[target].curse}` }; }
      default: return { t, m: use, why: (card.a ? "" : "") + "这张也能放进河里、送给队友" };
    }
  })();
  const keeps = !!tale && turn && !second && mode === "card" && !!card && !keepWhy(tale, me, card), w = snap.wait, over = !playing && v.step === "over";
  const stuck = !!tale && turn && !second && !canAct(v, me), hint = note || (e ? say(e, name) : "") || (act?.why ?? (act?.m && card ? "想好了就按下面的键，按了才算数" : "")) || (mode === "mark" ? "点桌上任何地方放圆片，告诉队友你想在哪里出牌" : v.step === "first" ? "看看手牌，商量谁先开始。不能说牌上的数字和颜色" : turn ? second ? "再点一张手牌" : !canAct(v, me) ? tale ? my.discs ? "没牌可走了。用圆片，或者在记录纸上强化魔像" : tale.golems.some((_, i) => canGrow(tale, i)) ? "没牌可走了。在记录纸上学点本事试试" : "没牌可走了，这一局到这里为止" : "没有能做的事了，可以用圆片抽牌" : must ? "节日里要连出两张。点一张手牌" : "轮到你。点一张手牌" : asked ? `${name(asked.seat)}在选：${askTitle(asked, v)}` : w?.kind === "offline" ? `${name(w.seat)}掉线了，等一会儿就由电脑代打` : `等${name(v.seat)}出牌`);
  if (over && tale) return <TaleFinal snap={snap} go={go} busy={net} party={party} openLog={openLog} menu={menu}/>;
  if (over) return <Final snap={snap} host={host} party={party} go={go} busy={net} name={i => i === mine && !solo ? "你" : short(snap.players[i ?? 0]?.name ?? "")} openLog={openLog} menu={menu}/>;
  const maxDisc = v.cfg.stage === "E" && v.cfg.level === "plus" ? 1 : 2 - (v.cfg.stage === "F" && my && v.discsOn[my.col] === "seat" ? 1 : 0), mates = v.seats.map((_, i) => i).filter(i => i !== me), soloDisc = v.cfg.stage === "F" ? 1 : 0;
  return <div className="ed-table" ref={root} data-turn={turn || after || undefined} data-aim={desk.aim || undefined} data-mark={mode === "mark" || undefined} data-stage={v.cfg.stage} data-busy={busy || undefined} data-n={v.seats.length} data-testid="ed-table">
    <header className="ed-bar"><button type="button" className="ed-round" hidden={party} aria-label="回大厅" onClick={back}><Icon k="back"/></button><h1>{STAGES[v.cfg.stage].name}<small>{tale ? `故事第 ${tale.at + 1} 章` : STAGES[v.cfg.stage].levels.length > 1 ? LEVELS[v.cfg.level].name : ""}</small></h1><Goal v={v}/>{v.cfg.stage !== "P" && <Hearts n={v.hearts} hit={e?.t === "heart" || e?.t === "give"}/>}<button type="button" className="ed-round" aria-label="记录" onClick={openLog}><Icon k="log"/></button><button type="button" className="ed-round" aria-label="菜单" onClick={menu}><Icon k="menu"/></button></header>
    <section className="ed-mates" style={{ "--n": mates.length } as CSSProperties}>{mates.map(i => { const q = v.seats[i], x = snap.players[i], id = "d" + i, on = asked ? asked.seat === i : v.seat === i && v.step !== "first"; return <button type="button" key={i} className="ed-mate" data-testid={id} data-at={id} data-seat={i} data-on={on || undefined} data-off={x && !x.online || undefined} data-ok={desk.aim && ok(id) || undefined} data-pick={p.to === id || undefined} style={seatStyle(q.col)} onClick={() => tap(id)} aria-label={`${name(i)}，手牌 ${q.hand.length} 张，牌库 ${q.deck.length} 张`}><Img s={"t/disc-" + q.col} className="ed-badge"/><span className="ed-name"><b>{name(i)}</b><small>{x?.auto ? "电脑代打" : x && !x.online ? "掉线了" : tale ? `牌库 ${q.deck.length} 圆片 ${q.discs}` : `牌库 ${q.deck.length}`}</small></span><span className="ed-fan">{q.hand.map(c => <span key={c.id} data-c={c.id}><Card c={c}/></span>)}</span>{x?.emote && <em className="ed-bubble" key={x.emote.at}>{x.emote.k}</em>}<Marks v={v} id={id}/></button>; })}</section>
    <div className="ed-board"><AwakeZone d={desk}/><Rows d={desk} puz={puz}/><River d={desk}/></div>
    <div className="ed-aims"><StagePanel v={v} e={e} open={() => { cue("tap"); setInfo("g"); }}/><Gems d={desk}/></div>
    <section className="ed-mine" style={seatStyle(my?.col)}>
      {!asking && <p className="ed-hint" data-warn={!!note || undefined} role="status"><span>{hint}</span></p>}{w && w.total > 0 && w.kind !== "offline" && !playing && <Fuse left={left} total={w.total}/>}
      {asking && !playing ? <Ask key={v.seq} a={asked!} v={v} name={i => i === me ? solo ? name(i) : "自己" : name(i)} busy={busy} send={send}/> : my ? <>
        <div className="ed-handrow"><button type="button" className="ed-me" data-at={"d" + me} data-testid="ed-me" onClick={() => tap("d" + me)} aria-label={`我的牌库 ${my.deck.length} 张`}><Img s={"t/disc-" + my.col} className="ed-badge"/><b>{solo ? name(me) : "牌库"}</b><small>{my.deck.length} 张</small><Marks v={v} id={"d" + me}/>{snap.players[me]?.emote && !solo && <em className="ed-bubble" key={snap.players[me].emote!.at}>{snap.players[me].emote!.k}</em>}</button>
          <div className="ed-hand" data-testid="ed-hand" style={{ "--n": Math.max(1, hand.length) } as CSSProperties}>{hand.map((c, i) => <button type="button" key={c.id} data-c={c.id} data-testid="ed-card" data-card={cardName(c)} data-on={p.cards.includes(c.id) || undefined} data-shown={v.shown.includes(c.id) || undefined} style={{ "--i": i } as CSSProperties} onClick={() => pickCard(c)}><Card c={c} big/></button>)}{!hand.length && <p>手里没有牌了</p>}</div></div>
        <MyTasks v={v} me={me}/>
        {rares.length > 1 && <div className="ed-rares">{rares.map(c => <button type="button" key={c.id} data-on={rareOn === c || undefined} onClick={() => { cue("pick"); setP(x => ({ ...x, extra: ["r" + c.id] })); }}><Card c={c}/></button>)}</div>}
        {mode === "disc" && how === "draw" && ways.length > 1 && <Seg label="从哪里抽" list={ways.map((w, i) => [i, w.length > 1 && w[0] !== w[1] ? "各一张" : w[0] === "own" ? "自己的牌库" : "随机牌堆"] as [number, string])} on={+(p.extra[0] ?? 0)} set={i => { cue("tap"); setP(x => ({ ...x, extra: ["" + i] })); }}/>}
        {mode === "gem" && gems.length > 0 && <div className="ed-gifts">{gems.map(k => <button type="button" key={k} className="ed-alt" data-testid={"ed-gift-" + k} aria-pressed={given === k} onClick={() => { cue("pick"); setP(x => ({ ...NONE, extra: x.extra.includes("g:" + k) ? [] : ["g:" + k] })); }}><Img s={k === "cat" ? "e/cat-s" : `e/F${me + 1}-s`}/>{k === "cat" ? "爱猫的宝石" : `${name(me)}的宝石`}</button>)}</div>}
        <div className="ed-act">{v.step === "first" ? <button type="button" className="ed-go" data-testid="ed-first" disabled={busy || mine < 0} onClick={() => { cue("press"); void go({ type: "FIRST" }); }}>我先开始</button> : mode === "mark" ? <>{Array.from({ length: maxDisc }, (_, i) => <button type="button" key={i} className="ed-alt" aria-pressed={disc === i} onClick={() => { cue("tap"); setDisc(i); }}>圆片 {i + 1}{my.marks[i] ? "，已放" : ""}</button>)}<button type="button" className="ed-alt" disabled={!my.marks[disc]} onClick={() => { cue("off"); void go({ type: "MARK", i: disc, at: null }); setMode("card"); }}>收回来</button><button type="button" className="ed-alt" onClick={() => setMode("card")}>不放了</button></> : <>
          {tale ? mode === "disc" ? <button type="button" className="ed-alt" data-testid="ed-disc-off" onClick={() => { cue("off"); reset(); setMode("card"); }}>不用了</button> : <button type="button" className="ed-alt" data-testid="ed-discs" data-grow={canGrow(tale, me) || undefined} disabled={!(turn || after) || second || busy} onClick={() => { cue("tap"); setDraw(true); }}><Img s={"t/disc-" + my.col}/>圆片 {my.discs}</button> : solo ? <button type="button" className="ed-alt" data-testid="ed-draw" disabled={!live || busy || !v.markOn || !v.seats.some(q => q.discs > soloDisc && q.deck.length)} onClick={() => { cue("tap"); setDraw(true); }}><Img s={"t/disc-" + my.col}/>抽牌</button> : <button type="button" className="ed-alt" data-testid="ed-mark" disabled={!v.markOn || mine < 0} onClick={() => { cue("tap"); reset(); setDisc(my.marks[0] && !my.marks[1] && maxDisc > 1 ? 1 : 0); setMode("mark"); }}><Img s={"t/disc-" + my.col}/>圆片</button>}
          {keeps && <button type="button" className="ed-alt" data-testid="ed-keep" aria-pressed={p.to === "k"} onClick={() => { cue("pick"); setP(x => ({ ...x, to: x.to === "k" ? null : "k", face: false, extra: [] })); }}>收藏</button>}{v.cfg.stage !== "P" && !second && !after && mode !== "disc" && !keeps && <button type="button" className="ed-alt" data-testid="ed-gem" aria-pressed={mode === "gem"} disabled={!turn || busy || !can.length && !gems.length && mode !== "gem"} onClick={() => { cue("tap"); setP(NONE); setNote(""); setMode(mode === "gem" ? "card" : "gem"); }}><Img s="t/gem"/>{mode === "gem" ? "不做了" : "做宝石"}</button>}
          {bothWays && <button type="button" className="ed-alt" data-testid="ed-flip" onClick={() => { cue("flip"); setP(x => ({ ...x, flip: !x.flip })); }}><Icon k="swap"/>对调</button>}
          {stuck && !card && mode === "card" ? <button type="button" className="ed-go" data-testid="ed-stuck" disabled={busy} onClick={() => { cue("tap"); stop(); }}>走不动了，结束这一局</button> : <button type="button" className="ed-go" data-testid="ed-go" disabled={!act?.m || busy} onClick={() => { cue("press"); if (act?.m) void send(act.m).then(ok => { if (!ok) setNote("刚才没成功，再试一次"); }); }}>{act?.t ?? (turn ? "先点一张手牌" : v.step === "over" ? "这一局结束了" : playing || v.seat === me ? "稍等" : `等${name(asked ? asked.seat : v.seat)}`)}</button>}</>}</div></> : <p className="ed-watch">你在旁观</p>}
    </section>
    <Show v={v} e={e} name={name}/><div className="ed-fx" aria-hidden="true"/>
    {info && <Info at={info} v={v} snap={snap} me={me} name={name} close={() => setInfo(null)} go={go}/>}
    {paper && tale && <PaperSheet t={tale} go={go} busy={net} at={me} close={() => setPaper(false)}/>}{draw && tale && <Discs v={v} me={me} name={name(me)} busy={busy} go={go} close={() => setDraw(false)} paper={() => { setDraw(false); setPaper(true); }} choose={u => { setDraw(false); setP(NONE); setNote(""); setHow(u); setMode("disc"); }}/>}
    {draw && !tale && <Sheet title="用一枚圆片抽牌" close={() => setDraw(false)}><div className="ed-stack"><p>每个{v.cfg.stage === "F" ? "席位能用 1 次，一次抽 2 张" : "魔像有 2 枚圆片，一枚抽 1 张"}。用掉就没有了，随时都能用。</p>{v.seats.map((q, i) => <button type="button" key={i} className="ed-alt" data-testid={"ed-draw-" + i} disabled={busy || q.discs <= soloDisc || !q.deck.length} onClick={() => { cue("press"); setDraw(false); void go({ type: "DRAW", seat: i }); }}><Img s={"t/disc-" + q.col}/>{name(i)}抽牌，还剩 {q.discs - soloDisc} 次{!q.deck.length && "，牌库空了"}</button>)}</div></Sheet>}
  </div>;
}
/** 自动挑牌做宝石时先用不值钱的：数字牌，再稀有牌，最后能力牌 */
const cost = (l: C[]) => l.reduce((a, c) => a + (c.k === "n" ? c.c!.length > 1 ? 1.5 : 1 : c.k === "r" ? 4 : 5), 0);
