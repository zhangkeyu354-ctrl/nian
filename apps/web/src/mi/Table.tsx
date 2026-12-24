import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { arrange, canReroll, card, choices, crossesOf, freeLeft, has, isArthur, nextCol, openRows, picks, price, redTokens, rerollTokens, ROWS, SHEETS, total, units, waiting, ways, whyNot, worth, type Fruit, type Unit } from "../../../../packages/miams/src/engine.ts";
import type { MiAction, MiSnapshot } from "../../../../packages/miams/src/protocol.ts";
import { toast } from "../feel/index.ts";
import { Back, Jar, CardFace, Chip, Cube, Eater, faceName, Fruit3, furOf, Icon } from "./art.tsx";
import { Num } from "./num.tsx";
import { BONUS, Paper, type RowPick } from "./Paper.tsx";
import { CardLine, Sheet, useSeconds } from "./parts.tsx";
import { cue } from "./sfx.ts";

type Go = (a: MiAction) => Promise<boolean>;
type Look = { slot: number } | { own: number } | null;

/** 上半张海报：能力牌、趴在柜台后面的仓鼠、柜台上的骰子。 */
function Stall({ snap, me, look, setLook, tray, see }: { snap: MiSnapshot; me: number; look: Look; setLook: (l: Look) => void; tray: ReactNode; see: (i: number) => void }) {
  const s = snap.view!, first = Math.max(0, me), order = s.players.map((_, i) => (first + i) % s.n), todo = waiting(s), lead = Math.max(1, ...s.players.map(q => q.hearts)), p = s.players[first], shop = me >= 0 && s.actor === me && s.phase === "finish" && !s.bought && !p.pend.length;
  const tag = (slot: number) => { const c = price(s, first, slot); return c === null ? null : <em data-dear={shop && c > p.stars || undefined}>{c ? <><Icon k="star" size={13}/>{c}</> : "免费"}</em>; };
  return <section className="mi-stall" data-n={s.n}>
    <div className="mi-market" data-shop={shop || undefined}>
      <button type="button" className="mi-slot" data-slot={5} data-on={!!look && "slot" in look && look.slot === 5 || undefined} disabled={!s.deckLeft} aria-label={`牌堆，剩 ${s.deckLeft} 张，盲抽 ${price(s, first, 5) ?? 0} 颗星`} onClick={() => { cue("card"); setLook({ slot: 5 }); }}><Back n={s.deckLeft}/>{tag(5)}</button>
      {s.market.map((id, slot) => <button type="button" className="mi-slot" key={slot} data-slot={slot} data-id={id ?? undefined} data-on={!!look && "slot" in look && look.slot === slot || undefined} disabled={!id} aria-label={id ? `${card(id).name}，${card(id).text}价钱 ${price(s, first, slot)} 颗星` : "空位"} onClick={() => { cue("card"); setLook({ slot }); }}>{id ? <CardFace id={id}/> : <span className="mi-empty">没牌了</span>}{tag(slot)}</button>)}
    </div>
    <div className="mi-guests">{order.map((i, at) => { const q = s.players[i], who = snap.players[i], turn = s.actor === i && s.phase !== "over"; return <button type="button" className="mi-guest" key={i} data-seat={i} data-turn={turn || undefined} data-off={!who.online && !who.bot || undefined} onClick={() => { cue("tap"); see(i); }} aria-label={`${who.name}，${q.hearts} 颗心，${q.stars} 颗星。点开看记分纸`}>
      <Eater fur={furOf(i, isArthur(s, i))} seat={i} hearts={q.hearts} flip={at >= s.n / 2} pose={turn && s.phase === "roll" ? "look" : q.pend.length ? "sad" : q.hearts === lead && !turn ? "cheer" : "idle"}/>
      <span className="mi-plate"><b>{i === me ? "你" : who.name}</b><span data-goal="hearts"><Icon k="heart" size={13}/><Num v={q.hearts} k={i + ":hearts"}/></span><span data-goal="stars"><Icon k="star" size={13}/><Num v={q.stars} k={i + ":stars"}/></span></span>
      {todo.includes(i) && !turn && <span className="mi-todo"><Icon k="cross" size={12}/>{q.pend.length}</span>}{who.auto && <span className="mi-todo">代打</span>}</button>; })}</div>
    <div className="mi-counter"><div className="mi-tray" data-tray>{tray}</div></div>
  </section>;
}
/** 骰子落定后各歪一点，每次掷都不一样。 */
const lean = (id: number, rolls: number, k: number) => ((id * 7 + rolls * 13 + 5) * 37 % 19 / 9 - 1) * k;

export function Table({ snap, me, go, busy }: { snap: MiSnapshot; me: number; go: Go; busy: boolean }) {
  const s = snap.view!, p = me >= 0 ? s.players[me] : null, mine = s.actor === me, pend = p?.pend.length ?? 0;
  const [sel, setSel] = useState<number[]>([]), [rows, setRows] = useState<number[]>([]), [spot, setSpot] = useState<RowPick | null>(null), [look, setLook] = useState<Look>(null), [red, setRed] = useState(false), [skip, setSkip] = useState(false), [see, setSee] = useState<number | null>(null), [bin, setBin] = useState(false);
  const secs = useSeconds(snap.wait?.seconds, `${snap.wait?.kind}:${snap.wait?.seat}`);
  const step = `${snap.match}:${s.round}:${s.actor}:${s.phase}:${s.rolls}:${s.bought}`;
  useEffect(() => { setSel([]); setRows([]); setSkip(false); }, [step]);
  useEffect(() => { setLook(null); setRed(false); }, [`${snap.match}:${s.round}:${s.actor}:${s.phase}:${s.bought}`]);
  useEffect(() => { setSpot(null); }, [pend, s.actor]);
  const list = useMemo(() => units(s), [s]), all = useMemo(() => s.phase === "roll" ? ways(list) : [], [list]);
  const can = useMemo(() => mine && !pend ? choices(s, has(s.players[me], 9) ? rows : [], all) : [], [s, rows, all, mine, pend]), way = useMemo(() => rows.length ? arrange(s, rows, all) : null, [s, rows, all]);
  const used = way ? picks(list, way.assign, rows) : null, faces: Record<number, Fruit[]> = {}, gain = p ? worth(p, rows) : [];
  if (used) rows.forEach((r, i) => { faces[r] = used[i].map(id => way!.assign[id] ?? list.find(u => u.id === id)!.face as Fruit); });
  const fruitsOf = (r: number): Fruit[] => { const w = arrange(s, [r], all); return w ? picks(list, w.assign, [r])![0].map(id => w.assign[id] ?? list.find(u => u.id === id)!.face as Fruit) : []; };
  const roll = mine && s.phase === "roll" && !pend, may = roll && canReroll(s), multi = !!p && has(p, 9), left = mine ? freeLeft(s) : 0, crosses = crossesOf(s);
  const act = async (a: MiAction) => { if (busy) return false; const ok = await go(a); if (ok) { setSpot(null); setLook(null); } return ok; };
  const tapRow = (r: number, col: number | null) => {
    if (pend && p) { cue("pick"); setSpot({ row: r, col: has(p, 11) && col !== null && col < 6 && !p.marks[r][col] ? col : nextCol(p, r) }); return; }
    cue("pick"); setSel([]); setLook(null); setSkip(false); setRows(x => x.includes(r) ? x.filter(y => y !== r) : multi && choices(s, x, all).includes(r) ? [...x, r] : [r]);
  };
  const tapDie = (id: number) => { if (!roll) return; if (!may) { toast("没有重掷次数了，也没有重掷标记"); return; } setRows([]); setLook(null); setSkip(false); setSel(x => { const on = x.includes(id); cue(on ? "drop" : "pick"); return on ? x.filter(y => y !== id) : [...x, id]; }); };

  const flat = used?.flat() ?? [], twin = (d: number) => list.some(u => u.id === "d" + d + "b");
  const turns = (u: string) => { const f = way?.assign[u], x = list.find(y => y.id === u); return f && x && x.face !== f && flat.includes(u) ? f : null; };
  const n = s.dice.length + list.filter(u => u.die === null).length, box = { "--c1": n, "--c2": Math.ceil(n / 2), "--c3": Math.ceil(n / 3) } as CSSProperties;
  const badge = (u: string) => { const f = turns(u); return f && <span className="mi-becomes"><Icon k={f} size={20}/></span>; };
  const name = (i: number) => i === me ? "你" : snap.players[i].name;
  const tray = <>{!s.dice.length && s.phase !== "over" && <div className="mi-hint"><Jar/><p>{mine ? "掷骰子，看看今天有什么水果" : `等${name(s.actor)}掷骰子`}</p></div>}<div className="mi-dice" data-many={n > 7 || undefined} style={box} data-done={s.phase === "finish" || undefined} data-picking={rows.length > 0 || undefined}>
    {s.dice.map(d => { const u = "d" + d.id, on = flat.includes(u) || flat.includes(u + "b"); return <button type="button" className="mi-die" key={d.id} data-unit={u} data-die={d.id} data-face={d.face} data-on={sel.includes(d.id) || undefined} data-used={on || undefined} disabled={!roll} aria-pressed={sel.includes(d.id)} aria-label={`${d.red ? "红骰" : "骰子"}：${faceName(d.face)}${may ? "，点一下选它重掷" : ""}`} style={{ "--tilt": lean(d.id, s.rolls, 7) + "deg", "--dy": lean(d.id + 3, s.rolls, 4) + "px" } as CSSProperties} onClick={() => tapDie(d.id)}><Cube face={d.face} red={d.red}/>{twin(d.id) && <span className="mi-twin">×2</span>}{badge(u)}</button>; })}
    {list.filter((u: Unit) => u.die === null).map(u => <span className="mi-die extra" key={u.id} data-unit={u.id} data-used={flat.includes(u.id) || undefined} title="额外的水果，不能重掷"><Fruit3 f={u.face}/>{badge(u.id)}</span>)}
  </div></>;

  return <section className="mi-play" data-mine={mine || undefined} data-phase={s.phase}>
    <Stall snap={snap} me={me} look={look} setLook={setLook} tray={tray} see={setSee}/>
    <div className="mi-side">
      <Paper p={s.players[Math.max(0, me)]} who={Math.max(0, me)} label="你的记分纸" can={can} on={rows} faces={faces} crossing={pend && p ? { any: has(p, 11), rows: openRows(p).filter(r => p.pend.some(x => x.row === null || x.row === r)), pick: spot } : undefined} tap={p ? tapRow : undefined}/>
      <div className="mi-hand" data-who={Math.max(0, me)}>{s.players[Math.max(0, me)].cards.length ? s.players[Math.max(0, me)].cards.map(c => <button type="button" key={c.id} data-own={c.id} data-fresh={c.fresh || undefined} data-ready={mine && !c.fresh && card(c.id).kind === "pink" && !whyNot(s, me, c.id) || undefined} data-on={!!look && "own" in look && look.own === c.id || undefined} onClick={() => { cue("card"); setLook({ own: c.id }); }}><Chip id={c.id}/></button>) : <p>还没有能力牌，串完水果可以买一张</p>}</div>
      {dock()}
    </div>
    {see !== null && <Sheet title={see === me ? "你的记分纸" : `${snap.players[see].name}的记分纸`} close={() => setSee(null)}><Paper p={s.players[see]} who={-1 - see} label={`${snap.players[see].name}的记分纸`}/><p className="mi-sum">爱心加星一共 <b>{total(s.players[see])}</b> 分，串了 {s.players[see].stat.skewers} 串</p>{s.players[see].cards.length ? s.players[see].cards.map(c => <CardLine key={c.id} id={c.id} note={c.fresh ? "刚买的，下回合生效" : undefined}/>) : <p className="mi-tip">还没有能力牌</p>}</Sheet>}
    {bin && <Sheet title="捡回哪张粉牌" close={() => setBin(false)}>{s.discard.map(id => <CardLine key={id} id={id}><button type="button" className="mi-btn" disabled={busy} onClick={() => { setBin(false); void act({ type: "USE", card: 36, pick: id }); }}>捡回这张</button></CardLine>)}</Sheet>}
  </section>;

  /** 操作台：一句话说清现在要做什么，下面是按钮。 */
  function dock() {
    const slow = snap.slow[0];
    const body = (title: ReactNode, sub: ReactNode, btns: ReactNode, extra?: ReactNode) => <div className="mi-dock" data-hot={mine && !busy || pend > 0 || undefined}><h2>{title}</h2><p>{sub}</p>{extra}<div className="mi-btns">{btns}</div></div>;
    const main = (text: ReactNode, on: () => void, off = false, id = "mi-main") => <button type="button" className="mi-btn main" data-testid={id} disabled={busy || off} onClick={on}>{text}</button>;
    const side = (text: ReactNode, on: () => void, off = false, id?: string) => <button type="button" className="mi-btn" data-testid={id} disabled={busy || off} onClick={on}>{text}</button>;
    if (pend && p) {
      const any = has(p, 11), b = spot && SHEETS[p.sheet][spot.row].cells[spot.col].bonus;
      return body(<>划叉，还要划 <em>{pend}</em> 个</>, spot ? <>划在{ROWS[spot.row].name}第 {spot.col + 1} 格{b ? <>，拿 {BONUS[b].name}</> : "，这格没有奖励"}</> : any ? "点记分纸上任意一个空格" : "点一行，从最前面的空格划起，格子上有奖励照样拿", main(spot ? "划这一格" : "先点要划的那一行", () => void act({ type: "CROSS", ...spot! }), !spot, "mi-cross"));
    }
    if (look && p) {
      if ("own" in look) {
        const own = p.cards.find(c => c.id === look.own); if (own) { const c = card(own.id), why = c.kind === "pink" ? whyNot(s, me, c.id) : null; return <div className="mi-dock look"><CardLine id={c.id} note={own.fresh ? "刚买的，下回合生效" : c.kind === "pink" && why ? why : undefined}/><div className="mi-btns">{side("收起", () => setLook(null))}{c.kind === "pink" && main("用掉这张牌", () => c.id === 36 ? setBin(true) : void act({ type: "USE", card: c.id }), !!why, "mi-use")}</div></div>; }
      } else {
        const id = look.slot === 5 ? null : s.market[look.slot], cost = price(s, me, look.slot); if (cost !== null) {
          const shop = mine && s.phase === "finish" && !s.bought, short = cost - p.stars;
          return <div className="mi-dock look">{id ? <CardLine id={id}/> : <div className="mi-line"><Back big/><div><p>从牌堆摸最上面一张，买之前看不到是什么。</p><small>还剩 {s.deckLeft} 张</small></div></div>}
            <div className="mi-btns">{side("收起", () => setLook(null))}{main(shop ? short > 0 ? `星不够，还差 ${short} 颗` : cost ? <>花 {cost} 颗星买下</> : "免费拿走" : mine ? "串完水果才能买" : "轮到你串完才能买", () => void act({ type: "BUY", slot: look.slot }), !shop || short > 0, "mi-buy")}</div></div>;
        }
      }
    }
    if (s.phase === "over") return body("打完了", "正在算分", null);
    if (!mine || !p) {
      const w = snap.wait, late = waiting(s).filter(i => i !== s.actor), doing = s.phase === "start" ? "准备掷骰子" : s.phase === "roll" ? `掷了 ${s.rolls} 次，正在想` : s.bought ? `等${late.map(name).join("、")}划叉` : "在挑能力牌", to = me < 0 ? 0 : (me - s.actor + s.n) % s.n;
      return body(w?.kind === "offline" ? <>{name(w.seat)}断线了，<em>{secs}</em> 秒后电脑代打</> : s.bought ? doing : `${name(s.actor)}${doing}`, w?.kind === "cross" ? `${name(w.seat)}再不划，${secs} 秒后电脑代划` : me < 0 ? "你在旁观" : s.last && (me - s.start + n) % n < (s.actor - s.start + n) % n ? "你的回合都打完了，等大家串完就算分" : to === 1 ? "下一个就是你" : `再过 ${to - 1} 个人轮到你`, slow !== undefined ? side(`${name(slow)}很久没动，请电脑代走这回合`, () => void go({ type: "TAKEOVER", seat: slow })) : null);
    }
    if (s.phase === "start") {
      const tokens = redTokens(p), sweet = has(p, 7);
      return body("轮到你了", red ? "多掷 1 颗红骰，它没有叉，还可能掷出棉花糖" : `掷 ${has(p, 17) ? 4 : 5} 颗骰子，还能重掷 ${left} 次`, <>{tokens > 0 && <button type="button" className="mi-btn toggle" role="switch" aria-checked={red} data-testid="mi-red" disabled={busy} onClick={() => { cue(red ? "drop" : "pick"); setRed(!red); }}><Icon k="red" size={20}/>{red ? "带上红骰" : "加红骰"}<small>有 {tokens} 枚</small></button>}{sweet && side(<>2<Icon k="star"/>换红骰</>, () => void act({ type: "BUY_RED" }), p.stars < 2)}{main(red ? "带红骰一起掷" : "掷骰子", () => void act({ type: "ROLL", ...(red ? { red: true } : {}) }), false, "mi-roll")}</>);
    }
    if (s.phase === "roll") {
      const times = left ? `免费还能重掷 ${left} 次` : rerollTokens(p) ? `免费次数用完了，还有 ${rerollTokens(p)} 枚重掷标记` : "不能再重掷了", star = has(p, 6) && crosses > 0 && side(<>1<Icon k="star"/>重掷叉</>, () => void act({ type: "STAR_REROLL" }), p.stars < 1), give = crosses && !s.solo ? `，对手各划 ${crosses} 个叉` : crosses ? `，亚瑟划 ${crosses} 个叉` : "";
      if (sel.length) return body(<>重掷选中的 <em>{sel.length}</em> 颗</>, left ? times : `要用 1 枚重掷标记，还有 ${rerollTokens(p)} 枚`, <>{side("不选了", () => { cue("drop"); setSel([]); })}{main(left ? "重掷" : <>用 <Icon k="reroll"/> 重掷</>, () => void act({ type: "REROLL", dice: sel }), false, "mi-reroll")}</>);
      if (rows.length) {
        const hearts = gain.reduce((a, g) => a + g.hearts, 0), got = gain.flatMap(g => g.bonus ? [BONUS[g.bonus].name] : []);
        return body(rows.map(r => ROWS[r].name).join("＋"), `得 ${hearts} 颗心${got.length ? "，再拿 " + got.join("、") : ""}${give}${multi && can.some(r => !rows.includes(r)) ? "。还能再加一串" : ""}`, <>{side("换一行", () => { cue("drop"); setRows([]); })}{main(<>串上去，+{hearts}<Icon k="heart"/></>, () => void act({ type: "SCORE", rows }), false, "mi-score")}</>);
      }
      if (can.length) {
        const v = can.map(r => worth(p, [r])[0]).sort((a, b) => b.hearts - a.hearts);
        return body("选一行串起来", may ? `或者点骰子重掷，${times}` : times, <>{star}{v.map((g, i) => <button type="button" className="mi-btn pick" key={g.row} data-pick-row={g.row} data-best={!i || undefined} disabled={busy} onClick={() => tapRow(g.row, null)}><span className="mi-mini" aria-hidden="true">{fruitsOf(g.row).map((f, k) => <Icon key={k} k={f} size={21}/>)}</span><span>{ROWS[g.row].name}<b><Icon k="heart" size={15}/>{g.hearts}</b></span></button>)}</>);
      }
      if (may && !skip) return body("还串不出来", `点骰子选要重掷的，${times}`, <>{star}{side("不掷了", () => setSkip(true), false, "mi-skip")}{main("全部重掷", () => void act({ type: "REROLL", dice: s.dice.map(d => d.id) }), false, "mi-all")}</>);
      const prize = ([["star", "1 颗星"], ["red", "红骰标记"], ["reroll", "重掷标记"]] as const).map(([k, t], i) => ({ k, t, i })).filter(x => !p.caught[x.i]);
      return body("没串成", prize.length ? "挑一个安慰奖，每样一局只能拿一次" : "安慰奖都拿过了，这回合没有爱心", <>{may && side("再掷掷看", () => setSkip(false))}{prize.length ? prize.map(x => <button type="button" className="mi-btn main" key={x.k} data-testid={"mi-catch-" + x.i} disabled={busy} onClick={() => void act({ type: "CATCH", slot: x.i })}><Icon k={x.k}/>{x.t}</button>) : main("知道了", () => void act({ type: "NOTHING" }), false, "mi-nothing")}</>);
    }
    const late = waiting(s).filter(i => i !== me);
    if (s.bought) return body(`等${late.map(name).join("、")}划叉`, snap.wait ? `${secs} 秒后电脑代划` : "划完就轮到下一位", slow !== undefined && slow !== me ? side(`请电脑代${name(slow)}走`, () => void go({ type: "TAKEOVER", seat: slow })) : null);
    const cheap = [0, 1, 2, 3, 4, 5].map(k => price(s, me, k)).filter((c): c is number => c !== null).sort((a, b) => a - b)[0];
    return body("可以买 1 张能力牌", cheap === undefined ? "牌都卖完了" : p.stars < cheap ? `最便宜的要 ${cheap} 颗星，你有 ${p.stars} 颗，这次买不了` : `点上面的牌看看，你有 ${p.stars} 颗星`, main(p.stars < (cheap ?? 99) ? "结束回合" : "不买，结束回合", () => void act({ type: "DONE" }), false, "mi-done"));
  }
}
