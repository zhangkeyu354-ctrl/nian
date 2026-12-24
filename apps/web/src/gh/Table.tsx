import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { GhAction, GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import {
  canEnd, canGoal, canKey, canPass, canTakeAny, celeb, celebrity, checkinCells, COLOR_NAME, complete, count, dieQuote, entrance, FOOD, goalMet, guest, has, hireCost, ITEM_NAME, ITEMS, kozi, missing, objective, roomCells, roomCost, staff, tables, tile, total,
  upcoming, vacant, waiting, actCost, isRival, RIVAL, tollFree, danceSeats, guestCost, doable, type Kind, type Todo,
} from "../../../../packages/grand-hotel/src/engine.ts";
import type { Item } from "../../../../packages/grand-hotel/src/cards.ts";
import { DOVE } from "../../../../packages/grand-hotel/src/boards.ts";
import { assign } from "../../../../packages/grand-hotel/src/bot.ts";
import { soloHotel, SOLO_LEVEL } from "../../../../packages/grand-hotel/src/solo-cards.ts";
import { fxLine, fxText, staffText } from "../../../../packages/grand-hotel/src/text.ts";
import { rejectFeedback, haptic } from "../feel/index.ts";
import { CELEB_COLOR, CELEB_COLOR_NAME, Die, Icon, ItemToken, orderText, SEAT_COLOR } from "./art.tsx";
import { CafeTable, DancePicker, EmperorTiles, EmperorTrack, Goals, GuestCard, HallView, Hotel, minus, PlayerView, Rehearsal, seatStyle, Sheet, StaffCard, Watch } from "./parts.tsx";
import { useTableDrag } from "./drag.ts";
import { Num } from "./num.tsx";
import { Gear, Portrait, RivalGoals, RivalView, RivalWatch, Star, VipTable } from "./Solo.tsx";
import { Scene, TIME } from "./Scene.tsx";
import { TurnRow, TurnSheet, useLate, whenMine } from "./turns.tsx";
import { cue } from "./sfx.ts";

type Move = { table: number; item: Item };
type Sel =
  | { k: "die"; v: number; color: number | null; as: number; boost: boolean; from?: number }
  | { k: "key"; item: Item; as: number }
  | { k: "guest"; slot: number } | { k: "table"; i: number } | { k: "serve" }
  | null;
type Open = "goals" | "staff" | "halls" | "celebs" | "log" | "swap15" | "swap128" | "swapE" | "ball" | "turns" | { player: number } | null;
const ACTION = ["", "馅饼蛋糕", "红酒咖啡", "备房间", "皇帝克朗", "雇员工", "任选"];
export const actionText = (v: number, n: number, m1: boolean) => v === 1 ? `拿 ${n} 份甜点（蛋糕不多于馅饼${m1 ? "，香槟不多于蛋糕" : ""}）` : v === 2 ? `拿 ${n} 份饮品（咖啡不多于红酒${m1 ? "，香槟不多于咖啡" : ""}）` : v === 3 ? `最多准备 ${n} 间房，楼层越高越贵` : v === 4 ? `皇帝前进和克朗，合计 ${n}` : v === 5 ? `雇 1 名员工，便宜 ${n} 克朗` : "当成 1–5 号任意一种";
const PHASE: Partial<Record<Kind, string>> = { place: "放餐饮", any: "任选餐饮", one: "选餐饮", dishes: "拿甜点", drinks: "拿饮品", split: "皇帝克朗", room: "备房间", occ: "住进空房", hire: "雇员工", draw3: "三选一", guest: "接客人", dance: "送舞者", act: "骰子行动", fill: "点单上齐", bell: "用员工", money: "领克朗", dove: "奖励牌", pay: "挡惩罚", return: "退手牌", demolish: "拆房间", fire: "辞退", recall: "撤舞者", payItem: "交餐饮", bin: "扔骰子", gift: "端给贵客" };

export function Table({ snap, me, act, busy }: { snap: GhSnapshot; me: number; act: (a: GhAction) => Promise<boolean>; busy: boolean }) {
  const s = snap.view!, names = snap.players.map((p, i) => i === me ? "你" : p.name), root = useRef<HTMLDivElement>(null);
  const wait = waiting(s), mine = me >= 0 && wait.includes(me), who = me >= 0 ? me : Math.max(0, s.actor), p = s.players[who];
  const myTurn = mine && s.phase === "turn", todos = mine ? p.todo : [];
  const [sel, setSel] = useState<Sel>(null), [open, setOpen] = useState<Open>(null), [pick, setPick] = useState(0), [moves, setMoves] = useState<Move[]>([]), [hush, setHush] = useState(false), [section, setSection] = useState(0);
  const usable = todos.filter(t => doable(s, me, t)), order = [...usable.filter(t => t.kind !== "place"), ...usable.filter(t => t.kind === "place")];
  const todo: Todo | undefined = order.find(t => t.id === pick) ?? order.find(t => t.kind === "place") ?? order[0];
  const stamp = `${snap.match}:${s.round}:${s.phase}:${s.actor}:${todo?.id ?? 0}:${todo?.n ?? 0}`;
  useEffect(() => { setSel(null); setHush(false); setMoves(todo?.kind === "place" && me >= 0 ? assign(s, me, todo.items!) : []); }, [stamp]);
  // 桌上少了客人或厨房变了，正在选的东西要跟着作废
  useEffect(() => { if (sel?.k === "table" && !p.cafe[sel.i] || sel?.k === "guest" && s.queue[sel.slot] == null) setSel(null); }, [snap.version]);
  const placing = todo?.kind === "place", serving = sel?.k === "serve" && !todo, free = has(p, 24), cap = placing ? todo!.n : free ? 99 : 3;
  const source: Record<Item, number> = { ...(placing ? { S: 0, C: 0, W: 0, K: 0, H: 0, ...todo!.items } : p.kitchen) };
  const left = { ...source }; if (placing || serving) for (const m of moves) left[m.item]--;
  const plan = (i: number) => placing || serving ? moves.filter(m => m.table === i).map(m => m.item) : [];
  const need = (i: number, k: Item) => p.cafe[i] ? missing(p.cafe[i])[k] - plan(i).filter(x => x === k).length : 0;
  const reject = (why: string, el?: HTMLElement | null) => { cue("bad"); rejectFeedback(why, el ?? null); };
  const send = async (a: GhAction) => { if (busy) return false; cue("tap"); const ok = await act(a); if (ok) { setSel(null); if (typeof open === "string" && open !== "log" && open !== "goals" && open !== "turns" && !(open === "staff" && a.type === "USE")) setOpen(null); } return ok; };
  const doTodo = (x: object) => void send({ type: "DO", id: todo!.id, ...x } as GhAction);
  const put = (item: Item, table?: number) => {
    if (moves.length >= cap) return reject(`一次最多端 ${cap} 份`);
    if (left[item] < 1) return reject(`没有${ITEM_NAME[item]}了`);
    const at = table ?? p.cafe.findIndex((_, i) => need(i, item) > 0);
    if (at < 0) return reject(`没有客人还要${ITEM_NAME[item]}`); if (need(at, item) < 1) return reject(`${guest(p.cafe[at].id).name}不需要${ITEM_NAME[item]}了`);
    cue("plate"); haptic("tap"); setMoves(m => [...m, { table: at, item }]);
  };
  const takeBack = (table: number, item: Item) => { cue("tap"); setMoves(m => { const i = m.findIndex(x => x.table === table && x.item === item); return i < 0 ? m : m.toSpliced(i, 1); }); };
  const startServe = (item?: Item, table?: number) => {
    if (!myTurn || todo) return; const first = item ? table ?? p.cafe.findIndex(t => missing(t)[item] > 0) : -1;
    if (item && first < 0) return reject(p.cafe.length ? `没有客人还要${ITEM_NAME[item]}` : "咖啡厅还没有客人");
    if (item && p.kitchen[item] < 1) return reject(`厨房里没有${ITEM_NAME[item]}`); if (item && !missing(p.cafe[first])[item]) return reject(`${guest(p.cafe[first].id).name}不需要${ITEM_NAME[item]}`);
    setMoves(item ? [{ table: first, item }] : assign(s, me, p.kitchen, cap)); setSel({ k: "serve" }); cue("plate");
  };

  // ── 点骰子、客人、桌子、房间 ──
  const askedGuest = todo?.kind === "guest", binning = todo?.kind === "bin", acting = todo?.kind === "act";
  const openDie = (v: number) => {
    const n = count(s, v), near = me >= 0 ? kozi(s, me, v) : [];
    if (!n && !near.length) return reject("这个点数没有骰子");
    const whites = s.dice.some(d => d.v === v && d.c == null), colored = s.dice.find(d => d.v === v && d.c != null)?.c ?? null;
    cue("tap"); setSel({ k: "die", v, color: whites || !n ? null : colored, as: v === 6 ? 1 : v, boost: false, ...(n ? {} : { from: near[0] }) });
  };
  // 点客人只是看介绍，按了确定才算数：接客会补一张新牌，按错了撤不回来
  const tapGuest = (slot: number) => { if (s.queue[slot] == null) return; cue("tap"); setSel(sel?.k === "guest" && sel.slot === slot ? null : { k: "guest", slot }); };
  const tapTable = (i: number) => { if (todo?.kind === "fill") { if (!total(missing(p.cafe[i]))) return reject("这位客人已经上齐了"); } else if (todo || me < 0) return; cue("tap"); setSel(sel?.k === "table" && sel.i === i ? null : { k: "table", i }); };
  const leaving = sel?.k === "table" && myTurn && !todo && p.cafe[sel.i] && complete(s, me, p.cafe[sel.i]) ? sel.i : -1;
  const marks = useMemo(() => {
    const m = new Map<number, string>(); if (!mine) return m;
    if (todo?.kind === "room") for (const c of roomCells(s, me, todo.disc, todo.maxFloor)) { const cost = roomCost(s, me, c, todo.disc); m.set(c, cost ? cost + "克朗" : "免费"); }
    else if (todo?.kind === "occ") for (const c of vacant(p, todo.maxFloor)) m.set(c, "住进");
    else if (todo?.kind === "demolish") for (const c of todo.from!) m.set(c, "拆");
    else if (leaving >= 0) for (const c of checkinCells(p, p.cafe[leaving].id)) m.set(c, "入住");
    return m;
  }, [snap, todo, leaving, mine]);
  const tapCell = (cell: number) => { if (leaving >= 0) void send({ type: "CHECKIN", table: leaving, cell }); else if (todo) doTodo({ cell }); };
  const whyGuest = (slot: number) => !myTurn ? "轮到你时才能接客" : s.turn.die ? "拿骰子之前才能接客" : s.turn.guest >= (p.entrance === "kaufman" ? 2 : 1) ? "这回合已经接过客了" : p.cafe.length >= tables(p) ? "咖啡厅满座了，先送走一位" : guestCost(s, me, slot) > p.money ? `还差 ${guestCost(s, me, slot) - p.money} 克朗` : "";

  const drop = useRef<(from: string, to: string) => void>(() => {});
  drop.current = (from, to) => {
    const [a, x] = from.split(":"), [b, y] = to.split(":");
    if (a === "item") { if (b === "table") put(x as Item, Number(y)); }
    else if (a === "kitchen") { if (b === "table") { if (serving) put(x as Item, Number(y)); else startServe(x as Item, Number(y)); } }
    else if (a === "guest" && (b === "table" || b === "cafe")) { const slot = Number(x); if (askedGuest) doTodo({ slot }); else { const why = whyGuest(slot); if (why) reject(why); else void send({ type: "GUEST", slot }); } }
    else if (a === "table" && b === "cell") {
      const i = Number(x), t = p.cafe[i], cell = Number(y); if (!t || !myTurn || todo) return;
      if (!complete(s, me, t)) return reject("点单还没上齐，不能送走"); if (!checkinCells(p, t.id).includes(cell)) return reject(`${guest(t.id).name}要住${guest(t.id).color === "G" ? "" : COLOR_NAME[guest(t.id).color] + "色的"}空房`);
      void send({ type: "CHECKIN", table: i, cell });
    }
    else if (a === "die" && b === "panel") openDie(Number(x));
  };
  // 拿起上齐了的那桌，马上亮出能住的房间
  const lift = useRef<(from: string | null) => void>(() => {});
  lift.current = from => { const [a, x] = (from ?? "").split(":"); if (a === "table" && myTurn && !todo) setSel({ k: "table", i: Number(x) }); };
  useTableDrag(root, drop, lift);

  const others = s.phase === "auction" || s.phase === "draft" || s.phase === "rehearsal", turns = s.phase === "turn" ? upcoming(s) : [];
  // 同桌还有真人在等，自己停了半分钟没动，就提醒一次；切到别的页面时，标题也会写轮到你
  const late = useLate(mine && snap.players.some((x, i) => i !== me && !x.bot && x.online), `${snap.version}:${JSON.stringify(sel)}:${moves.length}`);
  useEffect(() => { if (late) { cue("turn"); haptic("turn"); } }, [late]);
  useEffect(() => { if (!mine) return; const old = document.title; document.title = "轮到你了 · 奥地利大饭店"; return () => { document.title = old; }; }, [mine]);
  const when = mine ? "" : whenMine(s, me), turnRow = <TurnRow s={s} names={names} me={me} open={() => { cue("card"); setOpen("turns"); }}/>;
  const waitingText = () => {
    if (s.phase === "over") return ""; const list = wait.filter(i => i !== me).map(i => names[i]);
    const what: Record<string, string> = { guest0: "选第一位客人", rooms0: "准备房间", emperor: "处理皇帝的奖惩", draft: "选员工牌", auction: "出价", rehearsal: "选排练室", turn: "行动" }; return `等${list.length > 1 ? ` ${list.length} 人` : list.join("")}${what[s.phase] ?? ""}`;
  };

  return <div className="gh-play" ref={root} data-phase={s.phase} data-mine={mine || undefined} data-late={late || undefined} data-sel={sel?.k} data-tight={mine && (sel?.k === "die" || !!todo && !["guest", "fill"].includes(todo.kind)) || undefined} data-night={s.round > 5 || undefined} style={seatStyle(who)}>
    <nav className="gh-seats" aria-label="玩家">{s.players.map((x, i) => {
      const next = turns.findIndex(t => t.p === i && !t.passed);
      return <button type="button" key={i} data-seat={i} data-on={wait.includes(i) || undefined} data-off={!snap.players[i].online || undefined} style={seatStyle(i)} onClick={() => { cue("card"); setOpen({ player: i }); }}
        aria-label={`${snap.players[i].name}，${x.vp} 分，${x.money} 克朗，皇帝 ${x.emperor} 格，点开看酒店`}>
        <strong>{names[i]}{x.passed && <small>已过</small>}{snap.players[i].auto ? <small>代打</small> : !snap.players[i].online && <small>离线</small>}</strong>
        <span><span data-res="vp"><Num v={x.vp} k={i + ":vp"}/>分</span>{isRival(s, i) ? s.solo!.hotel === "stars" && <span data-res="star"><Star size={14}/>{s.solo!.stars}</span> : <span data-res="money"><Icon k="coin" size={14}/><Num v={x.money} k={i + ":money"}/></span>}<span data-res="emperor"><Icon k="emperor" size={14}/><Num v={x.emperor} k={i + ":emperor"}/></span></span>
        <i aria-hidden="true">{[0, 1].map(k => x.dice[k] === undefined ? <u key={k} data-next={next === 0 && k === x.dice.length || undefined}/> : x.dice[k] ? <Die key={k} v={x.dice[k]} size={15}/> : <em key={k}>钥</em>)}</i>
      </button>;
    })}</nav>

    {others ? <Opening snap={snap} me={me} mine={mine} names={names} send={send} busy={busy} todo={todo}/> : <>
      <Scene round={s.round}><button type="button" className="gh-round" aria-label={`第 ${s.round} 轮，点开看先后和轮次说明`} onClick={() => { cue("card"); setOpen("turns"); }}>第 {s.round} 轮<small>{TIME[s.round]}</small></button><span className="gh-visit" data-now={[3, 5, 7].includes(s.round) || undefined}><Icon k="emperor" size={17}/>{[3, 5, 7].includes(s.round) ? "这轮结束皇帝来访" : `第 ${s.round < 3 ? 3 : s.round < 5 ? 5 : 7} 轮后皇帝来访`}</span></Scene>
      <section className="gh-queue" aria-label="排队的客人">{s.queue.map((id, slot) => id == null ? <div key={slot} className="gh-guest none" data-slot={slot}/> :
        <div key={slot + ":" + id} className="gh-queue-in" data-drag={"guest:" + slot}><GuestCard id={id} slot={slot} price={guestCost(s, who, slot, askedGuest)} geared={s.solo?.gears.includes(id)} picked={sel?.k === "guest" ? sel.slot === slot : askedGuest} onClick={() => tapGuest(slot)}/></div>)}</section>
      <section className="gh-counter" aria-label="骰子">
        {[1, 2, 3, 4, 5, 6].map(v => {
          const dice = s.dice.filter(d => d.v === v).sort((a, b) => (a.c ?? -1) - (b.c ?? -1)), n = dice.length;
          return <button type="button" key={v} data-col={v} data-drag={n ? "die:" + v : undefined} data-picked={sel?.k === "die" && sel.v === v || undefined} data-none={!n || undefined} data-hot={acting && n > 0 || undefined} onClick={() => openDie(v)} aria-label={`${v} 点，${n} 颗，${ACTION[v]}`}>
            <span className="gh-act">{v === 1 ? <><ItemToken k="S" size={17}/><ItemToken k="C" size={17}/></> : v === 2 ? <><ItemToken k="W" size={17}/><ItemToken k="K" size={17}/></> : v === 3 ? <Icon k="room" size={19}/> : v === 4 ? <><Icon k="emperor" size={18}/><Icon k="coin" size={18}/></> : v === 5 ? <Icon k="hire" size={19}/> : <Icon k="any" size={18}/>}</span>
            <span className="gh-stack">{n ? dice.slice(0, 6).map((d, i) => <span key={i} style={{ "--i": i } as React.CSSProperties}><Die v={v} c={d.c} size={24}/></span>) : <Die v={v} size={24}/>}</span>
            <b>{n || "空"}</b><small>{ACTION[v].slice(0, -2)}<wbr/>{ACTION[v].slice(-2)}</small>
            {s.solo?.tolls[v] ? <span className="gh-toll" key={"t" + s.solo.tolls[v]} aria-label={`${s.solo.tolls[v]} 个收费牌`}><Gear size={17}/>{s.solo.tolls[v]}</span> : null}{s.solo?.items[v] ? <span className="gh-gift" aria-label="这里放着给贵客的餐饮"><ItemToken k={s.solo.items[v]!} size={19}/></span> : null}
          </button>;
        })}
      </section>
      <nav className="gh-tabs" aria-label="桌面信息">
        <button type="button" onClick={() => setOpen("goals")} data-hot={myTurn && s.objectives.some((_, i) => canGoal(s, me, i)) || undefined}><Icon k="emperor" size={16}/>皇帝和目标</button>
        {s.opts.m1 && <button type="button" data-tab="halls" onClick={() => setOpen("halls")}><Icon k="dance" size={16}/>舞厅</button>}
        {s.opts.m2 && <button type="button" onClick={() => setOpen("celebs")}><span className="gh-dots">{s.lounge.map((c, i) => <i key={i} style={{ background: c ? CELEB_COLOR[i] : undefined }}/>)}</span>名人</button>}
        <button type="button" data-tab="staff" onClick={() => setOpen("staff")}><Icon k="card" size={16}/>员工 {p.staff.length}</button>
        <button type="button" onClick={() => setOpen("log")}>记录</button>
      </nav>
      <section className="gh-home" data-who={who} aria-label={me >= 0 ? "我的酒店" : names[who] + "的酒店"}>
        <div className="gh-hotel-wrap" data-cells>{<HotelDrop><Hotel s={s} who={who} marks={marks} onCell={tapCell}/></HotelDrop>}</div>
        <div className="gh-cafe" data-drop="cafe" data-four={tables(p) > 3 || undefined}>{Array.from({ length: tables(p) }, (_, i) => <div key={i} className="gh-table-in" data-drop={"table:" + i} data-drag={p.cafe[i] && complete(s, who, p.cafe[i]) ? "table:" + i : undefined}>
          <CafeTable s={s} who={who} t={p.cafe[i]} i={i} plan={plan(i)} picked={sel?.k === "table" && sel.i === i} hot={todo?.kind === "fill" && sel?.k !== "table" && !!p.cafe[i] && total(missing(p.cafe[i])) > 0} onClick={() => tapTable(i)} onTake={placing || serving ? k => takeBack(i, k) : undefined}/></div>)}</div>
      </section>
      <section className="gh-stock" data-who={who} aria-label="厨房和钱">
        <span data-res="money"><Icon k="coin"/><Num v={p.money} k={who + ":money"}/></span>
        {ITEMS.filter(k => k !== "H" || s.opts.m1).map(k => <button type="button" key={k} data-res={k} data-drag={p.kitchen[k] && k ? "kitchen:" + k : undefined} data-zero={!(serving ? left[k] : p.kitchen[k]) || undefined} onClick={() => serving ? put(k) : myTurn && !todo ? startServe(k) : reject(todo ? "先处理完手上的奖励" : "轮到你时才能端餐")} aria-label={`厨房里 ${p.kitchen[k]} 份${ITEM_NAME[k]}`}><ItemToken k={k} size={24}/>{serving ? <b>{left[k]}</b> : <Num v={p.kitchen[k]} k={who + ":" + k}/>}</button>)}
        <span data-res="emperor"><Icon k="emperor"/><Num v={p.emperor} k={who + ":emperor"}/></span>
        {me >= 0 && <button type="button" data-res="hand" onClick={() => setOpen("staff")} aria-label={`手牌 ${p.hand.length} 张`}><Icon k="hire" size={22}/><Num v={p.hand.length} k={who + ":hand"}/></button>}
      </section>
    </>}
    {!others && <section className="gh-panel" data-drop="panel" aria-live="polite"><div className="gh-panel-in" key={mine ? `${todo?.id ?? 0}:${todo ? "" : sel?.k ?? ""}:${s.turn.die}` : "watch" + s.actor}>{panel()}</div></section>}

    {sheets()}
  </div>;

  // ───────── 底部操作台 ─────────
  function head(title: ReactNode, sub?: ReactNode) { return <div className="gh-panel-head"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>; }
  function undo() { return snap.undo > 0 && <button type="button" className="gh-btn quiet" disabled={busy} onClick={() => void send({ type: "UNDO" })}>撤回一步</button>; }
  function panel(): ReactNode {
    if (!mine) {
      if (sel?.k === "guest") return guestPanel(sel.slot); if (sel?.k === "die") return diePanel(sel); if (sel?.k === "table" && p.cafe[sel.i]) return tablePanel(sel.i);
      const seen = s.phase === "turn" && s.actor >= 0 && s.actor !== me ? s.actor : wait.find(i => i !== me) ?? -1, note = s.log.at(-1);
      return <>{head(<>{waitingText()}{s.phase !== "turn" && snap.undo > 0 ? undo() : when && <em className="gh-when">{when}</em>}</>, snap.wait?.kind === "offline" ? <Countdown key={snap.version} seconds={snap.wait.seconds} text={n => `${names[(snap.wait as { seat: number }).seat]}断线了，${n} 秒后由电脑代打`}/> : undefined)}{turnRow}
        {me >= 0 && seen >= 0 ? <>{note && <p className="gh-lately" style={seatStyle(note.p)}><b>{names[note.p]}</b>{note.text}</p>}{isRival(s, seen) ? <RivalWatch s={s}/> : <Watch s={s} who={seen}/>}</> : <ul className="gh-recent">{s.log.slice(-3).reverse().map((l, i) => <li key={s.log.length - i} style={seatStyle(l.p)}><b>{names[l.p]}</b>{l.text}</li>)}</ul>}
        <div className="gh-row-btns">{me >= 0 && snap.slow.filter(i => i !== me).map(i => <button type="button" key={i} className="gh-btn" disabled={busy} onClick={() => void send({ type: "TAKEOVER", seat: i })}>{names[i]}很久没动，请电脑代走</button>)}{s.phase === "turn" && undo()}</div></>;
    }
    if (todo) return todoPanel(todo);
    if (sel?.k === "die") return diePanel(sel);
    if (sel?.k === "key") return keyPanel(sel);
    if (sel?.k === "guest") return guestPanel(sel.slot);
    if (sel?.k === "table" && p.cafe[sel.i]) return tablePanel(sel.i);
    if (sel?.k === "serve") return <>{head(free ? "从厨房端餐：不花钱" : "从厨房端餐：1 克朗，最多 3 份", "点厨房里的餐饮放上桌，点桌上的拿回来，也可以拖")}
      <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => { cue("tap"); setSel(null); setMoves([]); }}>不端了</button><button type="button" className="gh-btn main" disabled={busy || !moves.length || !free && p.money < 1} onClick={() => void send({ type: "SERVE", moves })}>{!moves.length ? "先放一份到桌上" : !free && p.money < 1 ? "还差 1 克朗" : `端上 ${moves.length} 份${free ? "" : "，付 1 克朗"}`}</button></div></>;
    return idle();
  }
  function idle() {
    const T = s.turn, list: ReactNode[] = [], add = (key: string, node: ReactNode, on: () => void, gold = false) => list.push(<button type="button" key={key} className="gh-do" data-gold={gold || undefined} disabled={busy} onClick={on}>{node}</button>);
    s.objectives.forEach((o, i) => { if (canGoal(s, me, i)) add("g" + i, <><Icon k="vp"/>{objective(o.id).text}，拿 {[15, 10, 5][o.marks.length]} 分</>, () => void send({ type: "GOAL", slot: i }), true); });
    p.own.forEach((o, i) => { if (!o.done && goalMet(s, me, o.id)) add("o" + i, <><Icon k="vp"/>我的目标完成，拿 {s.round <= 3 ? 15 : s.round <= 5 ? 10 : 5} 分</>, () => void send({ type: "OWN_GOAL", slot: i }), true); });
    p.cafe.forEach((t, i) => { if (complete(s, me, t)) add("t" + i, <><Icon k="occ"/>送走{guest(t.id).name}</>, () => { cue("tap"); setSel({ k: "table", i }); }, true); });
    if (assign(s, me, p.kitchen, cap).length) add("serve", <><Icon k="fill"/>端餐{free ? "" : " 1 克朗"}</>, () => startServe());
    for (const id of p.staff) if (staff(id).when === "round" && id !== 133 && !p.used.includes(id)) add("s" + id, <><Icon k="hire"/>{staff(id).name}</>, () => fireStaff(id));
    if (celeb(s, me, "einstein") && !p.einstein) add("ein", "爱因斯坦：换餐饮", () => setOpen("swapE"));
    if (p.entrance === "wray" && !T.wray) p.wray.forEach(id => { const back = { A: 1, B: 2, C: 3 }[tile(id).group]; add("w" + id, <><Icon k="emperor"/>退 {back} 格：{tile(id).goodText}</>, () => p.emperor < back ? reject(`皇帝轨道要至少 ${back} 格`) : void send({ type: "WRAY", tile: id })); });
    const stuck = !T.die && !canTakeAny(s, me);
    return <>{head(T.die ? "还能送客、端餐、用员工" : T.guest || !p.cafe.length && p.money < 0 ? "拿 1 颗骰子" : "轮到你了：可以先接客，再拿 1 颗骰子", late ? T.die ? "大家在等你，做完了就按「结束回合」" : "大家在等你，选 1 颗骰子拿走" : T.die ? "都做完了就结束回合" : stuck ? "钱不够付任何骰子：可以先过，或拿走 1 颗当作废" : `第 ${p.dice.length + 1} 颗骰子，点上面的骰子看能做什么`)}{turnRow}
      {list.length > 0 && <div className="gh-dos">{list}</div>}
      <div className="gh-row-btns">{undo()}
        {canKey(s, me) && <button type="button" className="gh-btn" onClick={() => { cue("tap"); setSel({ k: "key", item: "S", as: 4 }); }}>万能钥匙</button>}
        {!T.die && canPass(s, me) && <button type="button" className="gh-btn" disabled={busy} onClick={() => void send({ type: "PASS" })}>先过，等重掷</button>}
        {T.die && <button type="button" className="gh-btn main" data-testid="gh-end" disabled={busy || !canEnd(s, me)} onClick={() => void send({ type: "END" })}>结束回合</button>}
      </div></>;
  }
  function fireStaff(id: number) { if (id === 175) return setOpen("swap15"); if (id === 128) return setOpen("swap128"); void send({ type: "USE", staff: id }); }
  function diePanel(d: Extract<Sel, { k: "die" }>) {
    const forAct = acting, n = count(s, d.v) + (d.from ? 1 : 0), q = who >= 0 ? dieQuote(s, who, d.v, d.color, d.from) : { strength: n, cost: 0, dice: n }, power = forAct ? n : q.strength + (d.boost ? 1 : 0), cost = forAct ? actCost(s, d.v) : q.cost + (d.boost ? 1 : 0);
    const wild = d.v === 6, broke = !forAct && myTurn && !canTakeAny(s, me) && !d.boost, fee = s.solo?.tolls[d.v] ?? 0, why = !mine ? "轮到你时才能拿" : !forAct && s.turn.die ? "这回合已经拿过骰子了" : cost > p.money && !broke ? `还差 ${cost - p.money} 克朗` : "";
    const colors = s.dice.filter(x => x.v === d.v && x.c != null).map(x => x.c!), white = s.dice.some(x => x.v === d.v && x.c == null) || !!d.from, near = me >= 0 ? kozi(s, me, d.v) : [];
    return <>{head(<><Die v={d.v} c={d.color} size={22}/>{d.v} 点，强度 {power}</>, actionText(wild ? d.as : d.v, power, s.opts.m1))}
      {wild && <div className="gh-seg" role="group" aria-label="当成几号行动">{[1, 2, 3, 4, 5].map(a => <button type="button" key={a} aria-pressed={d.as === a} onClick={() => { cue("tap"); setSel({ ...d, as: a }); }}>{ACTION[a]}</button>)}</div>}
      <div className="gh-opts">
        {!forAct && <button type="button" aria-pressed={d.boost} onClick={() => { cue("tap"); setSel({ ...d, boost: !d.boost }); }}>加强 +1<small>多付 1 克朗</small></button>}
        {!forAct && colors.length > 0 && white && <button type="button" aria-pressed={d.color === null} onClick={() => setSel({ ...d, color: null })}>白骰子<small>不请名人</small></button>}
        {!forAct && colors.map(c => <button type="button" key={c} aria-pressed={d.color === c} onClick={() => { cue("tap"); setSel({ ...d, color: c }); }}><Die v={d.v} c={c} size={18}/>{s.lounge[c] ? celebrity(s.lounge[c]!.id).name : CELEB_COLOR_NAME[c] + "骰子"}<small>多付 {dieQuote(s, who, d.v, c, d.from).dice - 1}</small></button>)}
        {near.map(f => <button type="button" key={"f" + f} aria-pressed={d.from === f} onClick={() => { cue("tap"); if (d.from === f && !count(s, d.v)) return; setSel({ ...d, from: d.from === f ? undefined : f }); }}>挪 1 颗 {f} 点过来<small>科齐宫</small></button>)}
      </div>
      {d.color != null && s.lounge[d.color] && <p className="gh-tip">{celebrity(s.lounge[d.color]!.id).name}（{s.lounge[d.color]!.vp} 分）：{celebrity(s.lounge[d.color]!.id).text}。本轮在你的回合有效</p>}
      {fee > 0 && <p className="gh-tip">{tollFree(s, who) ? `身无分文，到处都要收费：扣 5 分，这回合免费。对手得 ${fee} 分` : `过桥费 1 克朗，对手得 ${fee} 分`}</p>}{s.solo?.items[d.v] && !forAct && <p className="gh-tip">这里的{ITEM_NAME[s.solo.items[d.v]!]}要端给对手的贵客，没人要就退掉</p>}
      <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => setSel(null)}>换一个</button><button type="button" className="gh-btn main" data-testid="gh-take" disabled={busy || !!why} onClick={() => void (forAct ? doTodo({ v: d.v, as: d.as, from: d.from }) : send({ type: "DIE", v: d.v, color: d.color, boost: d.boost, as: d.as, ...(d.from ? { from: d.from } : {}) }))}>{why || (forAct ? "用这个行动" + (cost ? `，付 ${cost} 克朗` : "") : broke ? "付不起，拿走当作废" : cost ? `拿骰子，付 ${cost} 克朗` : "拿这颗骰子")}</button></div></>;
  }
  function keyPanel(k: Extract<Sel, { k: "key" }>) {
    return <>{head("万能钥匙：代替 1 颗骰子", "下一轮你先手，得 1 份餐饮，再做一个强度 1 的行动。其他人会按顺位补 1–2 克朗")}
      <div className="gh-seg" role="group" aria-label="行动">{[1, 2, 3, 4, 5].map(a => <button type="button" key={a} aria-pressed={k.as === a} onClick={() => setSel({ ...k, as: a })}>{ACTION[a]}</button>)}</div>
      <div className="gh-seg" role="group" aria-label="餐饮">{FOOD.map(i => <button type="button" key={i} aria-pressed={k.item === i} onClick={() => setSel({ ...k, item: i })}><ItemToken k={i}/>{ITEM_NAME[i].slice(-2)}</button>)}</div>
      <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => setSel(null)}>不拿</button><button type="button" className="gh-btn main" disabled={busy} onClick={() => void send({ type: "KEY", item: k.item, as: k.as })}>拿走钥匙</button></div></>;
  }
  /** ask 是正在等玩家选客人的奖励；手上有别的待办时也能点客人看介绍，只是不能接。 */
  function guestPanel(slot: number, ask?: Todo, tabs?: ReactNode) {
    const g = guest(s.queue[slot]!), cost = guestCost(s, who, slot, !!ask), why = ask ? cost > p.money ? `还差 ${cost - p.money} 克朗` : "" : todo ? "先做完手上的事" : whyGuest(slot);
    return <>{tabs}{head(<><i className="gh-dot" data-color={g.color}/>{g.name}，{g.vp} 分</>, <>要{orderText(g.order)}。{g.color === "G" ? "能住任何颜色的房间" : `要住${COLOR_NAME[g.color]}色房间`}{g.roomOnly ? "，不能去舞厅" : ""}</>)}<p className="gh-reward">送走时：{fxLine(g.fx)}</p>
      <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => setSel(null)}>再看看</button><button type="button" className="gh-btn main" data-testid="gh-host" disabled={busy || !!why} onClick={() => void (ask ? doTodo({ slot }) : send({ type: "GUEST", slot }))}>{why || (ask?.setup ? "就选这位" : cost ? `接待，付 ${cost} 克朗` : "免费接待")}</button></div></>;
  }
  function tablePanel(i: number) {
    const t = p.cafe[i], g = guest(t.id), ok = leaving === i, rooms = checkinCells(p, t.id).length, ball = ok && s.opts.m1 && !g.roomOnly, seats = ball ? danceSeats(s, me).length : 0, miss = missing(t);
    return <>{head(<><i className="gh-dot" data-color={g.color}/>{g.name}，{g.vp} 分</>, ok ? rooms ? "点一间亮着的空房让客人入住，也可以把客人拖过去" : `没有${g.color === "G" ? "" : COLOR_NAME[g.color] + "色的"}空房，先去准备房间` : complete(s, who, t) ? "点单上齐了" : `还差${ITEMS.filter(k => miss[k]).map(k => ITEM_NAME[k] + (miss[k] > 1 ? "×" + miss[k] : "")).join("、")}`)}<p className="gh-reward">送走时：{fxLine(g.fx)}</p>
      <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => setSel(null)}>收起</button>
        {ball && <button type="button" className="gh-btn main" disabled={!seats} onClick={() => setOpen("ball")}>{seats ? "送去舞厅" : p.rest.some(Boolean) ? "香槟不够去舞厅" : "舞者都派完了"}</button>}
        {!complete(s, who, t) && myTurn && <button type="button" className="gh-btn main" disabled={!ITEMS.some(k => miss[k] && p.kitchen[k])} onClick={() => { setMoves(assign({ ...s, players: s.players.map((x, w) => w === me ? { ...x, cafe: x.cafe.map((c, n) => n === i ? c : { ...c, got: { S: 9, C: 9, W: 9, K: 9, H: 9 } }) } : x) }, me, p.kitchen, cap)); setSel({ k: "serve" }); }}>{ITEMS.some(k => miss[k] && p.kitchen[k]) ? "从厨房端餐" : "厨房里没有要的餐饮"}</button>}
      </div></>;
  }
  function todoPanel(t: Todo): ReactNode {
    const tabs = order.length > 1 && <div className="gh-todos" role="group" aria-label="先做哪一件">{order.map(x => <button type="button" key={x.id} aria-pressed={x.id === t.id} onClick={() => { cue("tap"); setPick(x.id); }}>{PHASE[x.kind]}{x.kind === "money" || x.kind === "any" ? " " + x.n : ""}</button>)}</div>;
    const skip = !t.must && <button type="button" className="gh-btn quiet" data-testid="gh-skip" disabled={busy} onClick={() => void send({ type: "SKIP", id: t.id })}>{t.n > 1 && t.kind === "room" || s.phase === "turn" && t.kind === "room" ? "不准备了" : "不用这个奖励"}</button>;
    const wrap = (title: ReactNode, sub: ReactNode, body: ReactNode, ...btn: ReactNode[]) => <>{tabs}{head(title, sub)}{body}<div className="gh-row-btns">{undo()}{skip}{btn}</div></>;
    const discount = (d?: number) => d === undefined || d === 0 ? "照价" : d >= 99 ? "免费" : `便宜 ${d} 克朗`;
    if (sel?.k === "guest" && s.queue[sel.slot] != null) return guestPanel(sel.slot, t.kind === "guest" ? t : undefined, tabs);
    switch (t.kind) {
      case "place": {
        const rest = ITEMS.filter(k => left[k] > 0), n = total(left as never);
        return wrap("把餐饮端给客人", "已经帮你分好。点餐饮放上桌，点桌上的拿回来，也可以拖", <div className="gh-tray">{rest.length ? rest.flatMap(k => Array.from({ length: left[k] }, (_, i) => <button type="button" key={k + i} data-drag={"item:" + k} onClick={() => put(k)} aria-label={"端上" + ITEM_NAME[k]}><ItemToken k={k} size={36}/></button>)) : <span className="gh-tip">都放上桌了</span>}</div>,
          <button type="button" key="ok" className="gh-btn main" data-testid="gh-place" disabled={busy} onClick={() => doTodo({ moves })}>{n ? `好了，剩下 ${n} 份进厨房` : "好了"}</button>);
      }
      case "any": return <Counts key={t.id} tabs={tabs} undo={undo()} title={`任选 ${t.n} 份餐饮`} sub={t.src} n={t.n} kinds={FOOD} busy={busy} start={s} who={me} ok={items => doTodo({ items })}/>;
      case "dishes": case "drinks": return <Layers key={t.id} tabs={tabs} undo={undo()} n={t.n} dish={t.kind === "dishes"} m1={s.opts.m1} busy={busy} ok={items => doTodo({ items })}/>;
      case "one": case "payItem": return wrap(t.kind === "one" ? "选 1 份餐饮" : "选 1 份餐饮交出去", t.src, <div className="gh-tray">{(t.kind === "one" ? [...t.opts!] as Item[] : FOOD.filter(k => p.kitchen[k])).map(k => <button type="button" key={k} disabled={busy} onClick={() => doTodo({ items: [k] })}><ItemToken k={k} size={36}/><small>{ITEM_NAME[k]}</small></button>)}</div>);
      case "split": return <Split key={t.id} tabs={tabs} undo={undo()} n={t.n} money={p.money} busy={busy} ok={money => doTodo({ money })}/>;
      case "room": return wrap(t.setup ? `开局准备房间，还要 ${t.n} 间` : `准备房间，还能 ${t.n} 间`, `${t.disc ? discount(t.disc) + "。" : ""}点亮着的格子，要挨着已有的房间${t.occ ? "，准备好直接住满" : ""}`, null);
      case "occ": return wrap(`选 ${t.n} 间空房变成住客房`, t.src, null);
      case "guest": return wrap(t.fill ? "选 1 位客人免费接待，点单直接上齐" : s.solo?.gears.length ? "选 1 位客人，带齿轮的要付 1 克朗" : "选 1 位客人，免费接待", (t.setup ? "这是开局的第一位客人" : `${t.src}，还能接 ${t.n} 位`) + "。点一下先看介绍", null);
      case "fill": {
        const at = sel?.k === "table" ? p.cafe[sel.i] : undefined, i = sel?.k === "table" ? sel.i : -1;
        if (!at) return wrap("选咖啡厅里 1 位客人，点单直接上齐", t.src, null);
        const g = guest(at.id), miss = missing(at);
        return <>{tabs}{head(<><i className="gh-dot" data-color={g.color}/>{g.name}，{g.vp} 分</>, `还差${ITEMS.filter(k => miss[k]).map(k => ITEM_NAME[k] + (miss[k] > 1 ? "×" + miss[k] : "")).join("、")}`)}<p className="gh-reward">送走时：{fxLine(g.fx)}</p>
          <div className="gh-row-btns"><button type="button" className="gh-btn quiet" onClick={() => setSel(null)}>再看看</button><button type="button" className="gh-btn main" data-testid="gh-ok" disabled={busy} onClick={() => doTodo({ table: i })}>给这位上齐</button></div></>;
      }
      case "demolish": return wrap("选 1 间房拆掉", t.src, null);
      case "hire": return wrap(`雇 1 名员工（${discount(t.disc)}）`, t.src === "雇员工" ? "从手牌里选" : t.src, null, <button type="button" key="see" className="gh-btn main" onClick={() => setHush(false)}>看手牌选人</button>);
      case "draw3": return wrap("从 3 名员工里雇 1 名", discount(t.disc), null, <button type="button" key="see" className="gh-btn main" onClick={() => setHush(false)}>看这 3 名员工</button>);
      case "return": return wrap(`退回 ${t.n} 张员工手牌`, t.src, null, <button type="button" key="see" className="gh-btn main" onClick={() => setHush(false)}>选手牌</button>);
      case "fire": return wrap("辞退 1 名终局员工", t.src, null, <button type="button" key="see" className="gh-btn main" onClick={() => setHush(false)}>选员工</button>);
      case "dance": case "recall": return wrap(t.kind === "dance" ? "送 1 名舞者去舞厅" : `撤走 ${t.n} 名舞者`, t.src + (t.disc && t.disc < 99 ? `：少付 ${t.disc} 瓶香槟` : t.disc ? "：不用香槟" : ""), null, <button type="button" key="see" className="gh-btn main" onClick={() => setHush(false)}>看舞厅</button>);
      case "act": return sel?.k === "die" ? <>{tabs}{diePanel(sel)}</> : wrap("免费用一次骰子行动", "点上面的骰子选行动，骰子不会拿走", null);
      case "bell": return wrap(`${staff(t.staff!).name}：整局只能用一次`, staffText(t.staff!), null, <button type="button" key="ok" className="gh-btn main" disabled={busy} onClick={() => doTodo({})}>现在用</button>);
      case "money": return wrap(`领 ${t.n} 克朗`, `上限 20 克朗，现在领会浪费 ${Math.max(0, p.money + t.n - 20)}。可以先做别的事`, null, <button type="button" key="ok" className="gh-btn main" disabled={busy} onClick={() => doTodo({})}>现在领</button>);
      case "dove": return wrap(t.opts === "col" ? "住满一列，拿 1 枚奖励牌" : "住满一层，拿 1 枚奖励牌", "用过的奖励牌不能再选", <div className="gh-dos">{p.doves.map(id => { const d = DOVE.find(x => x.id === id)!; return <button type="button" className="gh-do" key={id} disabled={busy} onClick={() => doTodo({ pick: id })}>{fxText(t.opts === "col" ? d.col : d.row)}</button>; })}</div>);
      case "pay": return wrap("会议经理：付 1 克朗挡掉惩罚？", tile(t.tile!).badText, null, <button type="button" key="no" className="gh-btn" disabled={busy} onClick={() => doTodo({ pay: false })}>接受惩罚</button>, <button type="button" key="ok" className="gh-btn main" disabled={busy || p.money < 1} onClick={() => doTodo({ pay: true })}>付 1 克朗</button>);
      case "gift": return wrap(<>把<ItemToken k={t.opts as Item} size={22}/>{ITEM_NAME[t.opts as Item]}端给对手的一位贵客</>, "高定酒店：点单上齐，对手就得分", <div className="gh-vips">{t.from!.map(i => <VipTable key={i} s={s} i={i} hot onClick={() => busy || doTodo({ table: i })}/>)}</div>);
      case "bin": return wrap("大家都过了：选 1 颗彩色骰子扔掉", "剩下的重掷", <div className="gh-dos">{s.dice.map((d, i) => <button type="button" className="gh-do" key={i} disabled={busy} onClick={() => doTodo({ v: d.c })}><Die v={d.v} c={d.c} size={22}/>扔掉{CELEB_COLOR_NAME[d.c ?? 0]}骰子</button>)}</div>);
    }
  }

  // ───────── 弹出的卡片 ─────────
  function sheets() {
    const close = () => { cue("tap"); setOpen(null); };
    if (open === null && todo && !hush) {
      const shut = () => setHush(true), title = PHASE[todo.kind]!;
      const foot = <div className="gh-row-btns">{undo()}{!todo.must && <button type="button" className="gh-btn quiet" disabled={busy} onClick={() => void send({ type: "SKIP", id: todo.id })}>这次不要</button>}</div>;
      if (todo.kind === "hire") return <Sheet title={`雇 1 名员工，你有 ${p.money} 克朗`} close={shut}><p className="gh-tip">{todo.src}：{todo.disc! >= 99 ? "免费" : todo.disc ? `便宜 ${todo.disc} 克朗` : "照价"}</p>{[...p.hand].sort((a, b) => hireCost(a, todo.disc) - hireCost(b, todo.disc)).map(id => { const short = hireCost(id, todo.disc) - p.money; return <StaffCard key={id} id={id} disc={todo.disc} off={short > 0 ? `还差 ${short} 克朗` : undefined} onClick={() => short > 0 ? reject(`还差 ${short} 克朗`) : doTodo({ card: id })}/>; })}{foot}</Sheet>;
      if (todo.kind === "draw3") return <Sheet title="从 3 名员工里雇 1 名" close={shut}>{todo.cards!.map(id => { const short = hireCost(id, todo.disc) - p.money; return <StaffCard key={id} id={id} disc={todo.disc} off={short > 0 ? `还差 ${short} 克朗` : undefined} onClick={() => short > 0 ? reject(`还差 ${short} 克朗`) : doTodo({ card: id })}/>; })}{foot}</Sheet>;
      if (todo.kind === "return") return <Sheet title={`退回 ${todo.n} 张手牌`} close={shut}>{p.hand.map(id => <StaffCard key={id} id={id} note="点一下退回" onClick={() => doTodo({ card: id })}/>)}</Sheet>;
      if (todo.kind === "fire") return <Sheet title="辞退 1 名终局员工" close={shut}>{todo.from!.map(id => <StaffCard key={id} id={id} note="点一下辞退" onClick={() => doTodo({ card: id })}/>)}</Sheet>;
      if (todo.kind === "dance") return <Sheet title={title} wide close={shut}><DancePicker s={s} who={me} disc={todo.disc ?? 0} names={names} section={section} setSection={setSection} go={(h, row, sec) => doTodo({ hall: h, row, section: sec })}/>{foot}</Sheet>;
      if (todo.kind === "recall") return <Sheet title={title} close={shut}><HallView s={s} i={todo.hall!} names={names} recall={[0, 1, 2].filter(r => s.halls[todo.hall!].rows[r].includes(me) || todo.hall === 2 && r === 2 && s.balcony.includes(me))} onSeat={row => doTodo({ row })}/></Sheet>;
    }
    if (open === null) return null;
    if (typeof open === "object" && isRival(s, open.player)) return <Sheet title={names[RIVAL]} close={close}><RivalView s={s} name={names[RIVAL]}/></Sheet>;
    if (typeof open === "object") return <Sheet title={open.player === me ? "我的酒店" : names[open.player] + "的酒店"} close={close}>{s.players[open.player].entrance && <p className="gh-note"><b>{entrance(s.players[open.player].entrance!).name}</b>{entrance(s.players[open.player].entrance!).text}</p>}<PlayerView snap={snap} who={open.player} me={me}/></Sheet>;
    switch (open) {
      case "goals": return <Sheet title="皇帝和目标" close={close}><h3>皇帝轨道</h3><EmperorTrack s={s} names={names}/><EmperorTiles s={s}/><h3>公共目标</h3><p className="gh-tip">自己的回合里达成就能拿，每个人每个目标一次，先到分高</p><Goals s={s} names={names} me={me}/>{s.solo && <><h3>{names[RIVAL]}的进度</h3><RivalGoals s={s}/></>}</Sheet>;
      case "turns": return <TurnSheet s={s} names={names} me={me} close={close}/>;
      case "halls": return <Sheet title="舞厅" wide close={close}>{me >= 0 && p.rehearsal >= 0 && <><h3>我的排练室</h3><Rehearsal board={p.rehearsal} rest={p.rest}/></>}<div className="gh-halls">{s.halls.map((_, i) => <HallView key={i} s={s} i={i} names={names}/>)}</div></Sheet>;
      case "celebs": return <Sheet title="休息室的名人" close={close}><p className="gh-tip">拿走同色骰子（多付“骰子数减 1”克朗）就能请来，本轮在自己的回合有效</p>{s.lounge.map((c, i) => <p className="gh-note" key={i} style={{ "--dot": CELEB_COLOR[i] } as React.CSSProperties}>{c ? <><b>{celebrity(c.id).name}<small>请来得 {c.vp} 分</small></b>{celebrity(c.id).text}</> : <><b>{CELEB_COLOR_NAME[i]}色位子</b>已经被请走，下一轮补新的</>}</p>)}{s.players.map((x, i) => x.celebs.length > 0 && <p className="gh-note" key={"p" + i} style={{ "--dot": SEAT_COLOR[i] } as React.CSSProperties}><b>{names[i]}请来的</b>{x.celebs.map(c => celebrity(c).name + "：" + celebrity(c).text).join("；")}</p>)}</Sheet>;
      case "staff": return <Sheet title="员工" close={close}><h3>已雇（{p.staff.length}）</h3>{p.staff.length ? p.staff.map(id => { const c = staff(id), can = myTurn && !todo && c.when === "round" && id !== 133 && !p.used.includes(id); return <StaffCard key={id} id={id} used={p.used.includes(id)} flipped={p.spent.includes(id)} note={can ? "点一下使用" : p.used.includes(id) ? "这轮用过了" : p.spent.includes(id) ? "已经用掉" : undefined} onClick={can ? () => fireStaff(id) : undefined}/>; }) : <p className="gh-tip">还没有雇员工。拿 5 点骰子可以雇</p>}{me >= 0 && <><h3>手牌（{p.hand.length}）</h3>{p.hand.map(id => <StaffCard key={id} id={id}/>)}</>}</Sheet>;
      case "log": return <Sheet title="记录" close={close}><ol className="gh-log">{[...s.log].reverse().map((l, i) => <li key={s.log.length - i} style={seatStyle(l.p)}><small>第 {l.r} 轮</small><b>{names[l.p]}</b>{l.text}</li>)}</ol></Sheet>;
      case "swap15": case "swapE": return <Sheet title={open === "swapE" ? "爱因斯坦：最多换 4 份" : "行李车领班：换 2 份"} close={close}><Swap have={p.kitchen} max={open === "swapE" ? 4 : 2} exact={open === "swap15"} busy={busy} ok={(spend, gain) => void send(open === "swapE" ? { type: "EINSTEIN", spend, gain } : { type: "USE", staff: 175, spend, gain })}/></Sheet>;
      case "swap128": return <Sheet title="大提琴手：交 1 份餐饮" close={close}><p className="gh-tip">交出后，可以少付 1 瓶香槟送 1 名舞者</p><div className="gh-tray">{FOOD.filter(k => p.kitchen[k]).map(k => <button type="button" key={k} disabled={busy} onClick={() => void send({ type: "USE", staff: 128, spend: [k] })}><ItemToken k={k} size={36}/><small>{ITEM_NAME[k]}</small></button>)}</div>{!FOOD.some(k => p.kitchen[k]) && <p className="gh-tip">厨房里没有能交的餐饮</p>}</Sheet>;
      case "ball": return leaving >= 0 ? <Sheet title={`送${guest(p.cafe[leaving].id).name}去舞厅`} wide close={close}><DancePicker s={s} who={me} disc={0} names={names} section={section} setSection={setSection} go={(h, row, sec) => void send({ type: "BALL", table: leaving, hall: h, row, section: sec })}/></Sheet> : null;
    }
  }
}
/** 给每个房间格子加上可以拖进来的标记。 */
function HotelDrop({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelectorAll<HTMLElement>("[data-cell]").forEach(n => { n.dataset.drop = "cell:" + n.dataset.cell; }); });
  return <div ref={ref} className="gh-hotel-in">{children}</div>;
}
export function Countdown({ seconds, text }: { seconds: number; text: (n: number) => string }) {
  const [end] = useState(() => Date.now() + seconds * 1000), [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return <>{text(Math.max(0, Math.ceil((end - now) / 1000)))}</>;
}
function Stepper({ k, n, dec, inc, canDec, canInc }: { k: Item; n: number; dec: () => void; inc: () => void; canDec: boolean; canInc: boolean }) {
  return <div className="gh-step"><button type="button" aria-label={"少一份" + ITEM_NAME[k]} disabled={!canDec} onClick={() => { cue("tap"); dec(); }}>−</button><span><ItemToken k={k} size={26}/><b>{n}</b></span><button type="button" aria-label={"多一份" + ITEM_NAME[k]} disabled={!canInc} onClick={() => { cue("plate"); inc(); }}>＋</button></div>;
}
const list = (n: Partial<Record<Item, number>>) => ITEMS.flatMap(k => Array<Item>(n[k] ?? 0).fill(k));
function Counts({ tabs, undo, title, sub, n, kinds, busy, ok, start, who }: { tabs: ReactNode; undo: ReactNode; title: string; sub: string; n: number; kinds: Item[]; busy: boolean; ok: (items: Item[]) => void; start: GhSnapshot["view"]; who: number }) {
  // 先按客人缺的配好，不合意再改
  const [c, setC] = useState<Record<Item, number>>(() => { const out = { S: 0, C: 0, W: 0, K: 0, H: 0 }, p = start!.players[who]; let rest = n; for (const t of p.cafe) { const m = missing(t); for (const k of kinds) { const add = Math.min(rest, Math.max(0, m[k] - Math.max(0, p.kitchen[k]))); out[k] += add; rest -= add; } } for (let i = 0; rest > 0; i++, rest--) out[kinds[i % kinds.length]]++; return out; });
  const sum = kinds.reduce((a, k) => a + c[k], 0);
  return <>{tabs}<div className="gh-panel-head"><h2>{title}</h2><p>{sub}</p></div><div className="gh-steps">{kinds.map(k => <Stepper key={k} k={k} n={c[k]} canDec={c[k] > 0} canInc={sum < n} dec={() => setC({ ...c, [k]: c[k] - 1 })} inc={() => setC({ ...c, [k]: c[k] + 1 })}/>)}</div>
    <div className="gh-row-btns">{undo}<button type="button" className="gh-btn main" data-testid="gh-ok" disabled={busy || sum !== n} onClick={() => ok(list(c))}>{sum === n ? "就拿这些" : `还能选 ${n - sum} 份`}</button></div></>;
}
/** 1、2 号行动：后一种不能比前一种多。 */
function Layers({ tabs, undo, n, dish, m1, busy, ok }: { tabs: ReactNode; undo: ReactNode; n: number; dish: boolean; m1: boolean; busy: boolean; ok: (items: Item[]) => void }) {
  const [a, b] = (dish ? ["S", "C"] : ["W", "K"]) as Item[], [y, setY] = useState(Math.floor(n / 2)), [h, setH] = useState(0), x = n - y - h;
  return <>{tabs}<div className="gh-panel-head"><h2>拿 {n} 份{dish ? "甜点" : "饮品"}</h2><p>{ITEM_NAME[b]}不能比{ITEM_NAME[a]}多{m1 ? `，香槟不能比${ITEM_NAME[b]}多` : ""}</p></div>
    <div className="gh-steps"><div className="gh-step still"><span><ItemToken k={a} size={26}/><b>{x}</b></span></div><Stepper k={b} n={y} canDec={y > 0 && y - 1 >= h} canInc={x - 1 >= y + 1} dec={() => setY(y - 1)} inc={() => setY(y + 1)}/>{m1 && <Stepper k="H" n={h} canDec={h > 0} canInc={h + 1 <= y && x - 1 >= y} dec={() => setH(h - 1)} inc={() => setH(h + 1)}/>}</div>
    <div className="gh-row-btns">{undo}<button type="button" className="gh-btn main" data-testid="gh-ok" disabled={busy} onClick={() => ok(list({ [a]: x, [b]: y, H: h }))}>就拿这些</button></div></>;
}
function Split({ tabs, undo, n, money, busy, ok }: { tabs: ReactNode; undo: ReactNode; n: number; money: number; busy: boolean; ok: (money: number) => void }) {
  const [m, setM] = useState(Math.floor(n / 2));
  return <>{tabs}<div className="gh-panel-head"><h2>皇帝前进 {n - m} 格，得 {m} 克朗</h2><p>点一格换成克朗，或换回皇帝{money + m > 20 ? "。克朗最多 20，多的会浪费" : ""}</p></div>
    <div className="gh-split" role="group" aria-label="分配">{Array.from({ length: n + 1 }, (_, k) => <button type="button" key={k} aria-pressed={m === k} onClick={() => { cue("coin"); setM(k); }}><span><Icon k="emperor" size={18}/>{n - k}</span><span><Icon k="coin" size={18}/>{k}</span></button>)}</div>
    <div className="gh-row-btns">{undo}<button type="button" className="gh-btn main" data-testid="gh-ok" disabled={busy} onClick={() => ok(m)}>就这样分</button></div></>;
}
function Swap({ have, max, exact, busy, ok }: { have: Record<Item, number>; max: number; exact: boolean; busy: boolean; ok: (spend: Item[], gain: Item[]) => void }) {
  const zero = { S: 0, C: 0, W: 0, K: 0, H: 0 }, [out, setOut] = useState(zero), [got, setGot] = useState(zero), a = total(out), b = total(got);
  return <><h3>交出 {a} 份</h3><div className="gh-steps">{FOOD.map(k => <Stepper key={k} k={k} n={out[k]} canDec={out[k] > 0} canInc={a < max && out[k] < have[k] && !got[k]} dec={() => setOut({ ...out, [k]: out[k] - 1 })} inc={() => setOut({ ...out, [k]: out[k] + 1 })}/>)}</div>
    <h3>换来 {b} 份</h3><div className="gh-steps">{FOOD.map(k => <Stepper key={k} k={k} n={got[k]} canDec={got[k] > 0} canInc={b < a && !out[k]} dec={() => setGot({ ...got, [k]: got[k] - 1 })} inc={() => setGot({ ...got, [k]: got[k] + 1 })}/>)}</div>
    <p className="gh-tip">不能换回同一种</p><div className="gh-row-btns"><button type="button" className="gh-btn main" disabled={busy || !a || a !== b || exact && a !== max} onClick={() => ok(list(out), list(got))}>{!a ? "先选要交出的" : exact && a !== max ? `要交出 ${max} 份` : a !== b ? `还要选 ${a - b} 份换来的` : `换 ${a} 份`}</button></div></>;
}

/** 单人开局：抽 10 张员工，留 6 张。 */
function Keep({ pack, s, name, busy, ok }: { pack: number[]; s: NonNullable<GhSnapshot["view"]>; name: string; busy: boolean; ok: (cards: number[]) => void }) {
  const [kept, setKept] = useState<number[]>([]), left = 6 - kept.length;
  const tap = (id: number) => { if (kept.includes(id)) { cue("tap"); setKept(kept.filter(x => x !== id)); } else if (left) { cue("card"); setKept([...kept, id]); } else { cue("bad"); rejectFeedback("已经选满 6 张，先放下一张"); } };
  return <div className="gh-open"><div className="gh-rival-head"><Portrait foe={name} size={58}/><p><b>{name}，{SOLO_LEVEL[s.solo!.level]}难度</b>对手先手，照指令卡行动。先从 10 名员工里留下 6 名</p></div>
    <div className="gh-scroll">{pack.map(id => <StaffCard key={id} id={id} picked={kept.includes(id)} note={kept.includes(id) ? "留下" : undefined} onClick={() => tap(id)}/>)}</div>
    <div className="gh-bid"><button type="button" className="gh-btn main" data-testid="gh-keep" disabled={busy || left > 0} onClick={() => ok(kept)}>{left ? `还要选 ${left} 张` : "留下这 6 张"}</button></div></div>;
}

/** 开局：选员工牌、竞价酒店、选排练室。 */
function Opening({ snap, me, mine, names, send, busy, todo }: { snap: GhSnapshot; me: number; mine: boolean; names: string[]; send: (a: GhAction) => Promise<boolean>; busy: boolean; todo?: Todo }) {
  const s = snap.view!, wait = waiting(s).filter(i => i !== me).map(i => names[i]).join("、"), p = s.players[me], [hotel, setHotel] = useState<string | null>(null), a = s.auction, min = a ? a.bid + 1 : 0, [bid, setBid] = useState(min);
  useEffect(() => { setBid(min); setHotel(null); }, [min, a?.hotel, s.entrances.length]);
  if (s.phase === "draft") {
    if (me < 0) return <div className="gh-open"><h2>大家在选员工牌</h2></div>;
    if (s.solo) return <Keep pack={s.packs[me] ?? []} busy={busy} s={s} name={names[RIVAL]} ok={cards => void send({ type: "KEEP", cards })}/>;
    const pack = s.packs[me] ?? [], done = s.picked[me] != null;
    return <div className="gh-open"><h2>{done ? `选好了，等${wait}` : `留 1 张，其余传给下一位（第 ${s.drafted[me].length + 1} 张，共 6 张）`}</h2><div className="gh-scroll">{pack.map(id => <StaffCard key={id} id={id} used={done && s.picked[me] !== id} note={s.picked[me] === id ? "你选了这张" : undefined} onClick={done || busy ? undefined : () => void send({ type: "DRAFT", card: id })}/>)}
      {s.drafted[me].length > 0 && <><h3>已留下</h3>{s.drafted[me].map(id => <StaffCard key={id} id={id}/>)}</>}</div></div>;
  }
  const hand = me >= 0 && p.hand.length > 0 && <><h3>你的员工手牌</h3>{p.hand.map(id => <StaffCard key={id} id={id}/>)}</>;
  if (s.phase === "rehearsal") return <div className="gh-open"><h2>{mine ? "选 1 块排练室" : `等${wait}选排练室`}</h2><p className="gh-tip">每块都有 1、2、3、4 名舞者的四格，清空一格就拿那格的奖励</p><div className="gh-scroll">{s.rehearsals.map(b => <div className="gh-option" key={b}><Rehearsal board={b} rest={[1, 2, 3, 4]}/><button type="button" className="gh-btn main" disabled={!mine || busy} onClick={() => void send({ type: "REHEARSAL", board: b })}>{mine ? "选这块" : "还没轮到你"}</button></div>)}{hand}</div></div>;
  if (todo?.kind === "hire") return <div className="gh-open"><h2>迈恩费尔斯：便宜 3 克朗雇 1 名员工</h2><div className="gh-scroll">{p.hand.map(id => { const short = hireCost(id, todo.disc) - p.money; return <StaffCard key={id} id={id} disc={todo.disc} off={short > 0 ? `还差 ${short} 克朗` : undefined} onClick={short > 0 || busy ? undefined : () => void send({ type: "DO", id: todo.id, card: id })}/>; })}</div><div className="gh-row-btns"><button type="button" className="gh-btn" disabled={busy} onClick={() => void send({ type: "SKIP", id: todo.id })}>不雇</button></div></div>;
  if (todo) return <div className="gh-open"><h2>{todo.src}</h2><div className="gh-row-btns"><button type="button" className="gh-btn main" disabled={busy} onClick={() => void send(todo.kind === "place" ? { type: "DO", id: todo.id, moves: [] } : { type: "SKIP", id: todo.id })}>继续</button></div></div>;
  if (s.solo) return <div className="gh-open"><h2>选一家酒店，不用出价</h2><p className="gh-tip">你有 {p.money} 克朗。对手开的是{soloHotel(s.solo.hotel!).name}：{soloHotel(s.solo.hotel!).text}</p>
    <div className="gh-scroll">{s.entrances.map(id => <button type="button" key={id} className="gh-entrance" data-picked={hotel === id || undefined} disabled={!mine} onClick={() => { cue("card"); setHotel(id); }}><strong>{entrance(id).name}</strong><span className="gh-start">{[...entrance(id).start].map((k, i) => <ItemToken key={i} k={k as Item} size={20}/>)}</span><span>{entrance(id).text}</span></button>)}{hand}</div>
    <div className="gh-bid"><button type="button" className="gh-btn main" disabled={busy || !hotel} onClick={() => void send({ type: "HOTEL", hotel: hotel! })}>{hotel ? `就开${entrance(hotel).name}` : "先选一家"}</button></div></div>;
  const chosen = a?.hotel ?? hotel;
  return <div className="gh-open"><h2>{a ? mine ? `${entrance(a.hotel).name}：要比 ${a.bid} 高，或退出` : `${names[a.high]}出价 ${a.bid}，等${wait}` : mine ? "选一家酒店开价，0 克朗也行" : `等${wait}选酒店开价`}</h2><p className="gh-tip">{me >= 0 ? `你有 ${p.money} 克朗。` : ""}出价最高的人付钱拿走，每人一家</p>
    <div className="gh-scroll">{s.entrances.map(id => { const e = entrance(id); return <button type="button" key={id} className="gh-entrance" data-picked={chosen === id || undefined} data-off={!!a && a.hotel !== id || undefined} disabled={!mine || !!a} onClick={() => { cue("card"); setHotel(id); }}><strong>{e.name}</strong><span className="gh-start">{[...e.start].map((k, i) => <ItemToken key={i} k={k as Item} size={20}/>)}</span><span>{e.text}</span></button>; })}{hand}</div>
    {mine && chosen && <div className="gh-bid"><button type="button" className="gh-btn" aria-label="少出 1" disabled={bid <= min} onClick={() => setBid(bid - 1)}>−</button><b>{bid} 克朗</b><button type="button" className="gh-btn" aria-label="多出 1" disabled={bid >= p.money} onClick={() => setBid(bid + 1)}>＋</button>{a && <button type="button" className="gh-btn" disabled={busy} onClick={() => void send({ type: "BID_PASS" })}>退出</button>}<button type="button" className="gh-btn main" disabled={busy || bid > p.money} onClick={() => void send(a ? { type: "BID", bid } : { type: "BID", hotel: chosen, bid })}>{bid > p.money ? "克朗不够" : `出 ${bid}`}</button></div>}</div>;
}
