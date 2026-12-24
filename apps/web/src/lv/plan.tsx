import type { ReactNode } from "react";
import { ACTIONS, canReroll, CASINOS, choiceOpen, closed, FIFTY, GRAY, NEUTRAL, NICE, otherTiles, pairs, places, prizeText, PUNCH, SIGN, standing, stuck, tileAt, TILES, weigh, type Die, type Move, type OneDie, type State } from "../../../../packages/las-vegas/src/engine.ts";
import { Bill, Chip, Dice, Fist } from "./art.tsx";
import { cue } from "./sfx.ts";

/** 玩家还没提交的选择。换一步就清空。 */
export interface Draft { mode?: "manual" | "back" | "skip" | "pair"; face?: number; at?: number; ids?: number[]; n?: number; die?: number; one?: "add" | "take"; oneAt?: number }
/** 眼下这一步：操作台上写什么、哪几家能点、点了会怎样。 */
export interface Plan { title: ReactNode; sub: ReactNode; body?: ReactNode; targets?: number[]; aim?: number | null; tap?: (at: number) => void; /** 预演要放进去的骰子 */ ghost?: Die[]; move?: Move | null; label?: ReactNode; sides?: { text: ReactNode; id: string; on?: () => void; move?: Move; main?: boolean; off?: boolean }[] }
interface Ctx { s: State; me: number; u: Draft; set: (d: Draft) => void; name: (i: number) => string }

const kindOf = (d: Die) => `${d.o}${d.big ? "b" : d.kick ? "k" : ""}`, first = (l: Die[]) => l.filter((d, i) => l.findIndex(x => kindOf(x) === kindOf(d)) === i);
export const kindName = (d: Die) => d.o === NEUTRAL ? d.big ? "中立大骰" : "中立骰" : d.o === GRAY ? "灰骰" : d.big ? "大骰" : d.kick ? "踢人骰" : "普通骰";
const Opt = ({ on, off, tap, children, note, id }: { on?: boolean; off?: boolean; tap: () => void; children: ReactNode; note?: ReactNode; id?: string }) => <button type="button" className="lv-pick" aria-pressed={!!on} disabled={off} data-testid={id} onClick={() => { cue(on ? "drop" : "pick"); tap(); }}><span>{children}</span>{note !== undefined && <small>{note}</small>}</button>;
const Picks = ({ children }: { children: ReactNode }) => <div className="lv-picks">{children}</div>;
const place = (n: number) => n === 0 ? "第一" : n === 1 ? "第二" : `第${"三四五六七八九"[n - 2] ?? n + 1}`;

/** 放下去以后会怎样。 */
export function forecast(s: State, me: number, at: number, add: Die[]): string {
  const dice = [...s.casinos[at].dice, ...add], r = standing(s, at, dice), w = weigh(dice.filter(d => d.o === me)), rank = r.order.findIndex(x => x.o === me), own = add.some(d => d.o === me), got = r.notes.find(n => n.o === me);
  if (!own) return "这里只有中立骰，算中立那一方的";
  if (r.ties.includes(me)) return `你在这家有 ${w} 颗，会和${r.ties.length > 2 ? "别人" : "一家"}打平，打平就都没有`;
  return `你在这家有 ${w} 颗，排${place(rank)}，${got ? `现在开奖拿 ${got.v ? got.v + " 万" : "彩虹钞"}` : "暂时轮不到钞票"}`;
}

export function makePlan({ s, me, u, set, name }: Ctx): Plan {
  const p = s.players[me], b = s.board, a = s.ask, no: Move = { type: "NO" }, open = [0, 1, 2, 3, 4, 5].filter(at => !closed(s, at)), own = (at: number) => s.casinos[at].dice.filter(d => d.o === me && !d.black), hasOwn = open.filter(at => own(at).length), up = (d: Draft) => set({ ...u, ...d });
  const aimAt = (at: number) => { cue("pick"); up({ at }); };
  const kinds = (l: Die[], on: number | undefined, tap: (id: number) => void) => <Picks>{first(l).map(d => <Opt key={d.id} on={on === d.id} tap={() => tap(d.id)} note={kindName(d)}><Dice d={d} blank={!d.f}/></Opt>)}</Picks>;
  const many = (l: Die[], ids: number[]) => <Picks>{l.map(d => <Opt key={d.id} on={ids.includes(d.id)} tap={() => up({ ids: ids.includes(d.id) ? ids.filter(x => x !== d.id) : [...ids, d.id] })}><Dice d={d} blank={!d.f}/></Opt>)}</Picks>;

  /** 多放一颗或者收回一颗。 */
  const single = (): { one: OneDie | null; plan: Partial<Plan> } => {
    const mode = u.one ?? (p.dice.length ? "add" : "take"), add = mode === "add", hand = first(p.dice), die = add ? u.die ?? hand[0]?.id : u.die, at = u.oneAt, there = at === undefined ? [] : first(own(at)), takeId = there.find(d => d.id === die)?.id ?? there[0]?.id;
    const one: OneDie | null = at === undefined ? null : add ? die === undefined ? null : { add: { die, at } } : takeId === undefined ? null : { take: { die: takeId, at } };
    const body = <Picks><Opt on={add} off={!p.dice.length} tap={() => up({ one: "add", die: undefined, oneAt: undefined })} note="从手里">多放一颗</Opt><Opt on={!add} off={!hasOwn.length} tap={() => up({ one: "take", die: undefined, oneAt: undefined })} note="从赌场">收回一颗</Opt>{(add ? hand : there).length > 1 && (add ? hand : there).map(d => <Opt key={d.id} on={(add ? die : takeId) === d.id} tap={() => up({ die: d.id })} note={kindName(d)}><Dice d={d} blank={add}/></Opt>)}</Picks>;
    return { one, plan: { body, targets: add ? open : hasOwn, aim: at ?? null, tap: x => { cue("pick"); up({ oneAt: x }); }, ghost: add && die !== undefined ? p.dice.filter(d => d.id === die) : undefined } };
  };
  /** 从一家收回骰子。max 是最多收几颗。 */
  const take = (make: (at: number, ids: number[]) => Move, max = 99): Plan => {
    const l = u.at === undefined ? [] : own(u.at), ids = u.ids ?? l.slice(0, max).map(d => d.id), from = s.casinos.flatMap((_, at) => own(at).length ? [at] : []);
    return { title: "收回自己的骰子", sub: u.at === undefined ? "点一家有你骰子的赌场" : `从${CASINOS[u.at]}收回 ${ids.length} 颗${max === 1 ? "，只能收一颗" : ""}`, body: l.length ? max === 1 ? kinds(l, ids[0], id => up({ ids: [id] })) : many(l, ids) : undefined, targets: from, aim: u.at ?? null, tap: at => { cue("pick"); up({ at, ids: undefined }); }, move: u.at !== undefined && ids.length ? make(u.at, ids) : null, label: "收回来" };
  };

  if (a) switch (a.k) {
    case "punch": return { title: `藏几个拳印给${name((me + 1) % s.n)}猜`, sub: "没猜中，你就拿下面写的奖", body: <Picks>{[1, 2, 3].map(n => <Opt key={n} id={"lv-n-" + n} on={u.n === n} tap={() => up({ n })} note={"得 " + prizeText(PUNCH[n])}><Fist n={n}/></Opt>)}</Picks>, move: u.n ? { type: "PUNCH", n: u.n } : null, label: u.n ? `藏 ${u.n} 个` : "先挑藏几个" };
    case "guess": return { title: `猜猜${name(a.by)}藏了几个`, sub: "猜中了，对方就拿不到奖", body: <Picks>{[1, 2, 3].map(n => <Opt key={n} id={"lv-n-" + n} on={u.n === n} tap={() => up({ n })} note={`没中给 ${prizeText(PUNCH[n])}`}><Fist n={n}/></Opt>)}</Picks>, move: u.n ? { type: "GUESS", n: u.n } : null, label: u.n ? `猜 ${u.n} 个` : "先挑一个数" };
    case "fifty": {
      const ways = (f: (n: number) => boolean) => { let c = 0; for (let i = 1; i < 7; i++) for (let j = 1; j < 7; j++) if (f(i + j)) c++; return Math.round(c / 36 * 100); }, hi = ways(n => n > a.sum), lo = ways(n => n < a.sum), now = FIFTY[a.pos];
      return { title: <>刚掷出 <em>{a.sum}</em>，下一次呢</>, sub: a.pos ? `现在收手能拿 ${prizeText(now)}，猜错就全没` : "猜对奖金往上走一格，猜错或一样就没了", body: <ol className="lv-ladder">{FIFTY.slice(1).map((x, i) => <li key={i} data-on={a.pos === i + 1 || undefined} data-done={a.pos > i + 1 || undefined}>{prizeText(x)}</li>)}</ol>, sides: [{ text: a.pos ? <>收手拿 {prizeText(now)}</> : "不猜了", id: "stop", move: { type: "FIFTY", go: "stop" } }, { text: <>更小<small>{lo}%</small></>, id: "low", main: true, off: !lo, move: { type: "FIFTY", go: "low" } }, { text: <>更大<small>{hi}%</small></>, id: "high", main: true, off: !hi, move: { type: "FIFTY", go: "high" } }] };
    }
    case "sign": { const prize = SIGN[b.sign.pos], win = prize.cash || prize.chips; return { title: "把禁止牌挂到哪家", sub: `挂上后那家不能放也不能拿骰子${win ? `。挪牌得 ${prizeText(prize)}` : "，这次挪牌没有奖"}`, targets: [0, 1, 2, 3, 4, 5].filter(at => at !== a.at && at !== b.sign.at), aim: u.at ?? null, tap: aimAt, move: u.at === undefined ? null : { type: "SIGN", at: u.at }, label: u.at === undefined ? "点一家赌场" : `挂到${CASINOS[u.at]}`, sides: [{ text: "不挪", id: "no", move: no }] }; }
    case "block": { const g = b.groups.flatMap((n, i) => n && b.groups.indexOf(n) === i ? [{ n, i }] : []), pick = u.n ?? g[0]?.i, n = b.groups[pick]; return { title: "放一组灰骰去搅局", sub: u.at === undefined ? "挑一组，再点一家赌场。灰骰像另一个玩家" : `往${CASINOS[u.at]}放 ${n} 颗灰骰`, body: <Picks>{g.map(x => <Opt key={x.i} on={pick === x.i} tap={() => up({ n: x.i })} note={`${x.n} 颗，剩 ${b.groups.filter(y => y === x.n).length} 组`}>{Array.from({ length: x.n }, (_, k) => <Dice key={k} d={{ o: GRAY }} blank/>)}</Opt>)}</Picks>, targets: open, aim: u.at ?? null, tap: aimAt, ghost: Array.from({ length: n }, (_, k) => ({ id: -1 - k, o: GRAY })), move: u.at === undefined ? null : { type: "BLOCK", group: pick, at: u.at }, label: u.at === undefined ? "点一家赌场" : `放到${CASINOS[u.at]}` }; }
    case "gray": {
      const from = open.filter(at => s.casinos[at].dice.some(d => d.o === GRAY)), slot = u.n, rows = [["1 筹码", 0], ["3 万", 1], ["放或收一颗", 2]] as const, side = { text: "不搬", id: "no", move: no };
      if (slot === 2) { const x = single(); if (!x.one || u.at === undefined) return x.one && u.ids ? { title: "再点一家，搬走它的灰骰", sub: "点有灰骰的赌场", targets: from, aim: null, tap: aimAt, move: null, label: "点有灰骰的赌场", sides: [side] } : { title: "先放一颗或收回一颗", sub: "挑好后点一家赌场，不会触发那家的玩法", ...x.plan, move: null, sides: [side, { text: "下一步", id: "next", main: true, off: !x.one, on: () => up({ ids: [] }) }] }; return { title: `搬走${CASINOS[u.at]}的灰骰`, sub: "add" in x.one ? `同时多放一颗到${CASINOS[x.one.add.at]}` : `同时从${CASINOS[x.one.take.at]}收回一颗`, targets: from, aim: u.at, tap: aimAt, move: { type: "GRAY", from: u.at, slot: 2, one: x.one }, label: "就这么办", sides: [side] }; }
      return { title: "搬走一颗灰骰拿奖", sub: slot === undefined ? "先挑奖，再点一家有灰骰的赌场" : u.at === undefined ? "点一家有灰骰的赌场" : `搬走${CASINOS[u.at]}的灰骰，得 ${rows[slot][0]}`, body: <Picks>{rows.map(([t, i]) => <Opt key={i} on={slot === i} off={!b.slots[i] || i === 2 && !p.dice.length && !hasOwn.length} tap={() => set({ n: i })} note={`还剩 ${b.slots[i]} 格`}>{t}</Opt>)}</Picks>, targets: slot === undefined ? [] : from, aim: u.at ?? null, tap: aimAt, move: slot === undefined || u.at === undefined ? null : { type: "GRAY", from: u.at, slot }, label: slot === undefined ? "先挑奖" : u.at === undefined ? "点一家赌场" : "搬走", sides: [side] };
    }
    case "double": { const ids = u.ids ?? []; return { title: "要不要挪几颗去加注", sub: `加注区单独开奖：第一名 6 万，第二名 3 万。挪走就不算${CASINOS[a.at]}的了`, body: many(own(a.at), ids), move: ids.length ? { type: "DOUBLE", dice: ids } : null, label: ids.length ? `挪 ${ids.length} 颗去加注` : "点要挪的骰子", sides: [{ text: "不加注", id: "no", move: no }] }; }
    case "nice": {
      const all = [...p.dice, ...s.casinos[a.at].dice].filter(d => a.dice.includes(d.id)), l = all.filter((d, i) => all.findIndex(x => x.f === d.f && kindOf(x) === kindOf(d)) === i).sort((x, y) => x.f! - y.f!), d = l.find(x => x.id === u.die), old = d && b.nice[d.f! - 1];
      return { title: "挑一颗骰子去占座", sub: d ? `${d.f} 点座位开奖时得 ${prizeText(NICE[d.f! - 1])}${old ? `，会挤走${old.o === me ? "你自己" : name(old.o)}的骰子` : ""}` : "占住就领那个座位的奖，后来的人能挤走你", body: <Picks>{l.map(x => <Opt key={x.id} on={u.die === x.id} tap={() => up({ die: x.id })} note={prizeText(NICE[x.f! - 1])}><Dice d={x}/></Opt>)}</Picks>, move: d ? { type: "NICE", die: d.id } : null, label: d ? `占 ${d.f} 点座位` : "点一颗骰子", sides: [{ text: "不占", id: "no", move: no }] };
    }
    case "choice": {
      const text = (f: number) => f < 3 ? `${f} 筹码` : f === 3 ? "3 万" : f === 4 ? "触发别家" : f === 5 ? "放或收一颗" : "占 6 万金座", i = u.n as 0 | 1 | undefined, f = i === undefined ? 0 : a.dice[i];
      const body = <Picks>{a.dice.map((x, k) => <Opt key={k} on={i === k} off={!choiceOpen(s, x)} tap={() => set({ n: k })} note={text(x)}><Dice d={{ o: me, black: true }} f={x}/></Opt>)}</Picks>, back = { text: "换一颗", id: "back", on: () => set({}) };
      if (!a.dice.some(x => choiceOpen(s, x))) return { title: "这两个点数都用不了", sub: "这次没有奖", body, move: no, label: "知道了" };
      if (i === undefined) return { title: "挑一颗黑骰领奖", sub: "每个点数奖不一样", body, move: null, label: "点一颗黑骰" };
      if (f < 4) return { title: `领 ${text(f)}`, sub: "另一颗黑骰就不用了", body, move: { type: "CHOICE", pick: i }, label: `领 ${text(f)}` };
      if (f === 4) { const t = otherTiles(s, a.at), x = t.find(y => y.at === u.at); return { title: "触发哪家的玩法", sub: x ? `${TILES[x.id].name}：${TILES[x.id].text}` : "点一家亮着的赌场", body, targets: t.map(y => y.at), aim: u.at ?? null, tap: aimAt, move: x ? { type: "CHOICE", pick: i, at: x.at } : null, label: x ? `触发「${TILES[x.id].name}」` : "点一家赌场", sides: [back] }; }
      if (f === 5) { const x = single(); return { title: "多放一颗，或者收回一颗", sub: "挑好后点一家赌场，不会触发那家的玩法", ...x.plan, move: x.one ? { type: "CHOICE", pick: i, one: x.one } : null, label: x.one ? "add" in x.one ? `放到${CASINOS[x.one.add.at]}` : `从${CASINOS[x.one.take.at]}收回` : "点一家赌场", sides: [back] }; }
      const mine = p.dice.filter(d => d.o === me), die = u.die ?? first(mine)[0]?.id; return { title: "拿一颗骰子占住 6 万金座", sub: b.gold ? `会把${b.gold.o === me ? "你自己" : name(b.gold.o)}挤走` : "后来的人也能把你挤走", body: kinds(mine, die, id => up({ die: id })), move: die === undefined ? null : { type: "CHOICE", pick: i, die }, label: "占金座", sides: [back] };
    }
    case "prime": { const use = [0, 1].map(i => u.ids ? u.ids.includes(i) : !closed(s, a.dice[i] - 1)) as [boolean, boolean], n = use.filter(Boolean).length; return { title: "黄金时段：黑骰当自己的用", sub: a.dice.map((f, i) => use[i] ? `${CASINOS[f - 1]}多 1 颗` : `${CASINOS[f - 1]}不放`).join("，"), body: <Picks>{a.dice.map((f, i) => <Opt key={i} on={use[i]} off={closed(s, f - 1)} tap={() => up({ ids: [0, 1].filter(k => k === i ? !use[k] : use[k]) })} note={CASINOS[f - 1]}><Dice d={{ o: me, black: true }} f={f}/></Opt>)}</Picks>, move: { type: "PRIME", use }, label: n ? `放 ${n} 颗` : "都不放" }; }
    case "split": { const vals = [6, 2, 2, 0, 0, 0], one = u.ids ?? [], x = one.map(i => vals[i]), sum = (l: number[]) => l.reduce((q, v) => q + v, 0); return { title: `替${name(a.by)}把奖牌分成两堆`, sub: one.length && one.length < 6 ? `一堆 ${one.length} 块共 ${sum(x)} 万，另一堆 ${6 - one.length} 块共 ${10 - sum(x)} 万` : "对方只看得到每堆几块。点奖牌挪到另一堆", body: <div className="lv-medals">{vals.map((v, i) => <button type="button" key={i} aria-pressed={one.includes(i)} onClick={() => { cue("chip"); up({ ids: one.includes(i) ? one.filter(k => k !== i) : [...one, i] }); }}>{v ? <><b>{v}</b>万</> : "空"}</button>)}</div>, move: one.length && one.length < 6 ? { type: "SPLIT", a: x } : null, label: one.length && one.length < 6 ? "就这么分" : "每堆至少一块" }; }
    case "box": return { title: "黑盒：挑一堆拿走", sub: "两堆一共 10 万，有的是空牌", body: <Picks>{a.sizes.map((n, i) => <Opt key={i} id={"lv-box-" + i} on={u.n === i} tap={() => up({ n: i })} note={`${n} 块`}><span className="lv-pile">{Array.from({ length: n }, (_, k) => <i key={k}>?</i>)}</span></Opt>)}</Picks>, move: u.n === undefined ? null : { type: "BOX", pick: u.n as 0 | 1 }, label: u.n === undefined ? "先挑一堆" : "打开这堆" };
    case "kick": { const l = first(s.casinos[a.at].dice.filter(d => !d.kick)), d = l.find(x => x.id === u.die); return { title: `从${CASINOS[a.at]}踢走一颗`, sub: d ? d.o >= 0 ? `踢回${d.o === me ? "你自己" : name(d.o)}手里，以后还能再掷` : "中立骰踢走后这轮就不用了" : "踢走的骰子回到主人手里", body: <Picks>{l.map(x => <Opt key={x.id} on={u.die === x.id} tap={() => up({ die: x.id })} note={x.o < 0 ? kindName(x) : (x.o === me ? "你" : name(x.o)) + (x.big ? "的大骰" : "")}><Dice d={x}/></Opt>)}</Picks>, move: d ? { type: "KICK", die: d.id } : null, label: d ? "踢走" : "点一颗骰子", sides: [{ text: "不踢", id: "no", move: no }] }; }
    case "after": {
      const c = p.card!, keep = { text: "先不用", id: "no", move: no };
      if (c === 1) return { ...take((at, dice) => ({ type: "BACK", at, dice })), title: "要用「收回骰子」吗", sides: [keep] };
      if (c === 9) { const ids = u.ids ?? []; return { title: "要用「加码」吗", sub: `点要一起放进${CASINOS[s.placed!.at]}的骰子`, body: many(p.dice, ids), move: ids.length ? { type: "MORE", dice: ids } : null, label: ids.length ? `再放 ${ids.length} 颗` : "点骰子", sides: [keep] }; }
      if (c === 10) return { title: "要用「提前开奖」吗", sub: u.at === undefined ? "点一家，你下次行动完可以让它先开奖" : `你下次行动完，可以让${CASINOS[u.at]}先开奖`, targets: s.casinos.map((_, i) => i), aim: u.at ?? null, tap: aimAt, move: u.at === undefined ? null : { type: "EARLY", at: u.at }, label: u.at === undefined ? "点一家赌场" : `选${CASINOS[u.at]}`, sides: [keep] };
      return { title: "要用「两家都去」吗", sub: ACTIONS[2].text, move: { type: "TWO" }, label: "用掉这张牌", sides: [keep] };
    }
    case "early": return { title: `让${CASINOS[a.at]}现在就开奖吗`, sub: s.casinos[a.at].dice.length ? standing(s, a.at).notes.map(n => `${n.v || "彩虹"}${n.v ? " 万" : "钞"}归${n.o === null ? "没人" : n.o === me ? "你" : n.o < 0 ? "中立" : name(n.o)}`).join("，") : "这家还没有骰子", move: { type: "YES" }, label: "现在开奖", sides: [{ text: "不开了", id: "no", move: no }] };
    case "third": return { title: "要用「添一张钞票」吗", sub: ACTIONS[6].text, move: { type: "YES" }, label: "翻三张钞票", sides: [{ text: "不用", id: "no", move: no }] };
    case "put": return { title: <>把 {a.value} 万添到哪家</>, sub: u.at === undefined ? "点一家赌场，马上就要开奖了" : `添到${CASINOS[u.at]}`, body: <Picks><Bill v={a.value}/></Picks>, targets: s.casinos.map((_, i) => i), aim: u.at ?? null, tap: aimAt, move: u.at === undefined ? null : { type: "YES", at: u.at }, label: u.at === undefined ? "点一家赌场" : `添到${CASINOS[u.at]}` };
    case "tie": return { title: "哪家的平手算你赢", sub: "点一家你打平的赌场", targets: a.at, aim: u.at ?? null, tap: aimAt, move: u.at === undefined ? null : { type: "YES", at: u.at }, label: u.at === undefined ? "点一家赌场" : `${CASINOS[u.at]}算我赢`, sides: [{ text: "不用", id: "no", move: no }] };
    case "swap": return { title: <>要把刚赢的 {a.value} 万换掉吗</>, sub: "换成牌堆最上面那张，可能更大也可能更小。只有你知道换到什么", body: <Picks><Bill v={a.value}/></Picks>, move: { type: "YES" }, label: "换一张", sides: [{ text: `留着 ${a.value} 万`, id: "no", move: no }] };
    case "take": { const l = [...new Set(s.casinos[a.at].notes)]; return { title: `你在${CASINOS[a.at]}能挑一张`, sub: p.bonus && l.includes(p.bonus) && !p.hit ? `有你的目标钞票 ${p.bonus} 万` : "挑一张钞票拿走", body: <Picks>{l.map(v => <Opt key={v} on={u.n === v} tap={() => up({ n: v })} note={v === p.bonus && !p.hit ? "目标" : undefined}><Bill v={v}/></Opt>)}</Picks>, move: u.n ? { type: "YES", value: u.n } : null, label: u.n ? `拿 ${u.n} 万` : "点一张钞票" }; }
  }
  const cancel = { text: "返回", id: "back", on: () => { cue("drop"); set({}); } };
  if (s.phase === "turn") {
    if (u.mode === "manual" && b.power === me) { const l = p.dice.filter(d => d.o === me), die = u.die ?? first(l)[0]?.id; return { title: "包场牌：直接放一颗", sub: u.at === undefined ? "不掷骰，点一家赌场" : forecast(s, me, u.at, l.filter(d => d.id === die)), body: kinds(l, die, id => up({ die: id })), targets: open, aim: u.at ?? null, tap: aimAt, ghost: l.filter(d => d.id === die), move: u.at === undefined || die === undefined ? null : { type: "MANUAL", die, at: u.at }, label: u.at === undefined ? "点一家赌场" : `放到${CASINOS[u.at]}`, sides: [cancel] }; }
    if (u.mode === "back" && p.card === 1) return { ...take((at, dice) => ({ type: "BACK", at, dice })), sides: [cancel] };
    if (u.mode === "skip" && p.card === 3) { const t = take((_, ids) => ({ type: "SKIP", die: ids[0] }), 1); return { ...t, title: "歇一手，这回合不掷", sub: u.at === undefined ? "可以点一家赌场收回一颗，也可以什么都不收" : t.sub, move: t.move ?? { type: "SKIP" }, label: t.move ? "歇一手，收回一颗" : "歇一手，不收", sides: [cancel] }; }
    const sides: Plan["sides"] = []; if (b.power === me && p.dice.some(d => d.o === me)) sides.push({ text: "用包场牌", id: "power", on: () => set({ mode: "manual" }) });
    if (p.card === 1 && s.casinos.some((_, at) => own(at).length)) sides.push({ text: "收回骰子", id: "card", on: () => set({ mode: "back" }) }); if (p.card === 3) sides.push({ text: "歇一手", id: "card", on: () => set({ mode: "skip" }) });
    return { title: "轮到你了", sub: p.dice.length ? `掷出手里的 ${p.dice.length} 颗，再挑一个点数全放下` : "手里没有骰子了", move: { type: "ROLL" }, label: "掷骰子", sides };
  }
  // 掷完了，挑一个点数
  const all = places(s), two = pairs(s), hand = p.dice, pair = u.mode === "pair";
  if (stuck(s) && !two.length && !canReroll(s)) return { title: "掷出的都放不了", sub: "这回合免费跳过，骰子留着下次掷", move: { type: "PASS" }, label: "跳过这回合" };
  const face = u.face, dice = face === undefined ? [] : hand.filter(d => d.f === face), to = face === undefined ? [] : pair ? open.filter(at => at !== s.second) : all.filter(x => x.face === face).map(x => x.at), at = u.at !== undefined && to.includes(u.at) ? u.at : to.length === 1 ? to[0] : undefined, t = at === undefined ? null : tileAt(s, at), sides: Plan["sides"] = [];
  if (face !== undefined) sides.push({ ...cancel, text: "换一个" });
  if (face !== undefined && two.includes(face) && !pair) sides.push({ text: "随便放一家", id: "pair", on: () => set({ mode: "pair", face }) });
  if (face === undefined && canReroll(s)) sides.push({ text: p.again ? "重掷" : "用牌重掷", id: "reroll", move: { type: "REROLL" } });
  if (face === undefined && s.opts.edition === "royale" && s.second === null && !stuck(s)) sides.push({ text: <><Chip/>1 跳过</>, id: "pass", off: !p.chips, move: { type: "PASS" } });
  if (stuck(s) && face === undefined) sides.push({ text: "跳过", id: "pass", move: { type: "PASS" } });
  return { title: face === undefined ? s.second !== null ? "再放一家" : "挑一个点数" : at === undefined ? "放到哪家" : `放 ${dice.length} 颗到${CASINOS[at]}`, sub: face === undefined ? s.second !== null ? `${name(s.two!)}用了「两家都去」，还要再放一家` : "一个点数的骰子要全部放下" : at === undefined ? pair ? "这对骰子可以放任意一家" : "点亮着的赌场" : <>{forecast(s, me, at, dice)}{t && <b className="lv-then">{TILES[t.id].name}</b>}</>, targets: face === undefined ? [...new Set(all.map(x => x.at))] : to, aim: at ?? null,
    tap: x => { if (face === undefined) { const f = all.filter(y => y.at === x); if (f.length === 1) { cue("pick"); set({ face: f[0].face, at: x }); } return; } aimAt(x); }, ghost: dice, move: at === undefined || face === undefined ? null : pair ? { type: "PAIR", face, at } : { type: "PLACE", face, at }, label: face === undefined ? "点上面的骰子" : at === undefined ? "点一家赌场" : `放到${CASINOS[at]}`, sides };
}
