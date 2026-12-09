import { BOARD, FAMILIES, SHARE_VALUE, type Family } from "./board.ts";
export { BOARD, FAMILIES, FAMILY_NAMES, SHARE_VALUE } from "./board.ts";
export type { Family, Space } from "./board.ts";

export type Influence = { id: string; kind: "team" | "travel" | "boss" | "recruit" | "stop"; family?: Family };
export type Phase = "placement" | "turn" | "moved" | "discard" | "negotiation" | "end-roll" | "finished";
export interface Seat { id: string; name: string; investors: Family[]; hand: Influence[]; handCount?: number; cash: number; receipts: number[] }
export interface TeamOnTable { card: Influence; owner: string }
export interface Offer { id: string; owner: string; family: Family; cardId?: string; ask: number; accepted: boolean }
export interface Pending { actor: string; cardIds: string[]; kind: "travel" | "boss" | "recruit"; target?: string; teamCardId?: string; family?: Family; passes: string[] }
export interface State {
  phase: Phase; seats: Seat[]; publicInvestors: Family[]; deck: Influence[]; discard: Influence[];
  deckCount?: number; discardCount?: number;
  marker: number | null; closed: number[]; deal: number; turn: string; boss: string | null;
  lastBoss: string | null;
  traveled: Family[]; table: TeamOnTable[]; offers: Offer[]; pending: Pending | null;
  lastRoll: number | null; winner: string[]; log: string[]; seed: number;
}
export type Command =
  | { type: "PLACE"; space: number }
  | { type: "ROLL" }
  | { type: "DRAW" }
  | { type: "OPEN" }
  | { type: "TEAM"; cardId: string }
  | { type: "OFFER"; family: Family; ask: number; cardId?: string }
  | { type: "ACCEPT"; offerId: string }
  | { type: "WITHDRAW"; offerId: string }
  | { type: "TRAVEL"; cardId: string; family: Family; target?: string; teamCardId?: string }
  | { type: "BOSS"; cardId: string }
  | { type: "RECRUIT"; cardIds: string[]; family: Family; target?: string }
  | { type: "STOP"; cardId: string }
  | { type: "PASS" }
  | { type: "DISCARD"; cardIds: string[] }
  | { type: "CLOSE"; offerIds: string[] }
  | { type: "FAIL" }
  | { type: "END_ROLL" };

const fail = (message: string): never => { throw Error(message); };
function rng(state: State): number { state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0; return state.seed / 4294967296; }
function shuffle<T>(s: State, list: T[]) { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng(s) * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } }
function dice(s: State) { const n = Math.floor(rng(s) * 6) + 1; s.lastRoll = n; return n; }
function next(s: State, id: string) { const i = s.seats.findIndex(p => p.id === id); return s.seats[(i + 1) % s.seats.length].id; }
function player(s: State, id: string) { return s.seats.find(p => p.id === id) ?? fail("玩家不在对局中"); }
function take(s: State, id: string, cardId: string, kind: Influence["kind"]) {
  const p = player(s, id);
  const i = p.hand.findIndex(c => c.id === cardId && c.kind === kind);
  if (i < 0) fail("手牌不存在或类型错误");
  return p.hand.splice(i, 1)[0];
}
function recycle(s: State) { if (!s.deck.length && s.discard.length) { s.deck = s.discard.splice(0); shuffle(s, s.deck); } }
function draw(s: State, p: Seat, n: number) { for (let i = 0; i < n; i++) { recycle(s); const c = s.deck.pop(); if (c) p.hand.push(c); } }

function newDeck(): Influence[] {
  const d: Influence[] = [];
  for (const family of FAMILIES) {
    for (let i = 0; i < 4; i++) d.push({ id: `team-${family}-${i}`, kind: "team", family });
    for (let i = 0; i < 3; i++) d.push({ id: `travel-${family}-${i}`, kind: "travel", family });
  }
  for (let i = 0; i < 3; i++) d.push({ id: `travel-any-${i}`, kind: "travel" });
  for (let i = 0; i < 10; i++) d.push({ id: `boss-${i}`, kind: "boss" }, { id: `stop-${i}`, kind: "stop" });
  for (let i = 0; i < 33; i++) d.push({ id: `recruit-${i}`, kind: "recruit" });
  return d;
}

/** 规则 ITB-08：老板持有的未出差投资人和已打出的成员牌自动同意参与本次交易（要求分得 0）。 */
function syncBossOffers(s: State) {
  if (!s.boss) return;
  const bossSeat = player(s, s.boss);
  for (const family of bossSeat.investors) {
    if (s.traveled.includes(family)) continue;
    const id = `${bossSeat.id}-${family}-investor`;
    const existing = s.offers.find(o => o.id === id);
    if (existing) { existing.ask = 0; existing.accepted = true; }
    else s.offers.push({ id, owner: bossSeat.id, family, ask: 0, accepted: true });
  }
  for (const entry of s.table) {
    if (entry.owner !== bossSeat.id || !entry.card.family) continue;
    const id = `${bossSeat.id}-${entry.card.family}-${entry.card.id}`;
    const existing = s.offers.find(o => o.id === id);
    if (existing) { existing.ask = 0; existing.accepted = true; }
    else s.offers.push({ id, owner: bossSeat.id, family: entry.card.family, cardId: entry.card.id, ask: 0, accepted: true });
  }
}

export function createGame(names: { id: string; name: string }[], seed: number): State {
  if (names.length < 3 || names.length > 6) fail("标准版仅支持 3–6 人");
  if (new Set(names.map(x => x.id)).size !== names.length) fail("玩家 ID 重复");
  const s: State = {
    phase: "placement",
    seats: names.map(x => ({ ...x, investors: [], hand: [], cash: 0, receipts: [] })),
    publicInvestors: [], deck: [], discard: [],
    marker: null, closed: [], deal: 1, turn: "", boss: null, lastBoss: null,
    traveled: [], table: [], offers: [], pending: null, lastRoll: null,
    winner: [], log: [], seed: seed >>> 0,
  };
  const families = [...FAMILIES]; shuffle(s, families); shuffle(s, s.seats);
  for (let i = 0; i < families.length; i++) {
    if (names.length === 3) s.seats[i % 3].investors.push(families[i]);
    else if (i < names.length) s.seats[i].investors.push(families[i]);
    else s.publicInvestors.push(families[i]);
  }
  s.deck = newDeck(); shuffle(s, s.deck);
  for (const p of s.seats) draw(s, p, 5);
  // 用户 2026-12-09 裁定：手上投资人字母最靠前的玩家先手（C→D→G→L→S→W）。
  const firstFamily = FAMILIES.find(f => s.seats.some(p => p.investors.includes(f)))!;
  s.turn = s.seats.find(p => p.investors.includes(firstFamily))!.id;
  s.log.push(`${player(s, s.turn).name} 持有 ${firstFamily} 投资人，按字母顺序先手；其右侧玩家放置标记`);
  return s;
}

function markerNext(s: State, start: number, steps: number) {
  let x = start;
  for (let i = 0; i < steps; i++) {
    do { x = (x + 1) % BOARD.length; } while (s.closed.includes(x));
  }
  return x;
}

function cleanup(s: State, usedTeamIds: string[]) {
  for (const entry of s.table) {
    if (usedTeamIds.includes(entry.card.id)) s.discard.push(entry.card);
    else player(s, entry.owner).hand.push(entry.card);
  }
  s.table = []; s.offers = []; s.traveled = []; s.pending = null; s.boss = null;
}

function finishDeal(s: State, success: boolean, payouts: Record<string, number> = {}, usedTeamIds: string[] = []) {
  const boss = s.boss!;
  s.lastBoss = boss;
  if (success) {
    const income = BOARD[s.marker!].dividends * SHARE_VALUE(s.deal);
    player(s, boss).cash += income;
    player(s, boss).receipts.push(income);
    for (const [id, value] of Object.entries(payouts)) {
      if (value <= 0) continue;
      player(s, boss).cash -= value;
      player(s, id).cash += value;
      player(s, id).receipts.push(value);
    }
    s.closed.push(s.marker!);
    const paid = Object.entries(payouts).filter(([, v]) => v > 0).map(([id, v]) => `${player(s, id).name} ${v * 100}万`);
    s.log.push(`交易 #${s.deal} 成交：${player(s, boss).name} 收入 ${income * 100}万${paid.length ? `，分给 ${paid.join("、")}` : ""}`);
    s.deal++;
  } else {
    s.log.push("交易谈判失败");
  }
  cleanup(s, usedTeamIds);
  s.turn = next(s, boss);
  if (success && s.closed.length < BOARD.length) s.marker = markerNext(s, s.marker!, 1);
  s.phase = success && s.deal >= 11 ? (s.deal === 16 ? "finished" : "end-roll") : "turn";
  if (s.phase === "finished") conclude(s);
}

function conclude(s: State) {
  const high = Math.max(...s.seats.map(x => x.cash));
  s.winner = s.seats.filter(x => x.cash === high).map(x => x.id);
  s.phase = "finished";
  s.log.push("游戏结束，公开最终现金");
}

export function matchesDeal(s: State, offerIds: string[]): boolean {
  if (s.marker === null) return false;
  const board = BOARD[s.marker];
  const selected = s.offers.filter(o => offerIds.includes(o.id));
  if (new Set(offerIds).size !== offerIds.length || selected.length !== offerIds.length) return false;
  if (selected.length !== board.investors || selected.some(o => !o.accepted || (!o.cardId && s.traveled.includes(o.family)))) return false;
  const fams = selected.map(o => o.family);
  if (new Set(fams).size !== fams.length) return false;
  return board.groups.every(g => fams.filter(f => g.families.includes(f)).length === g.count);
}

export function findDeal(s: State, bossId: string): string[] | null {
  if (s.marker === null) return null;
  const space = BOARD[s.marker];
  const total = space.dividends * SHARE_VALUE(s.deal);
  const accepted = s.offers.filter(o => o.accepted && (o.cardId || !s.traveled.includes(o.family)));
  let bestPick: string[] | null = null;
  let bestPay = Infinity;
  const usedFam = new Set<Family>();
  const curPick: string[] = [];

  const search = (gIdx: number, needLeft: number, famStart: number, paySoFar: number) => {
    if (paySoFar > total || paySoFar >= bestPay) return;
    if (gIdx === space.groups.length) {
      if (matchesDeal(s, curPick)) {
        bestPay = paySoFar;
        bestPick = [...curPick];
      }
      return;
    }
    if (needLeft === 0) {
      search(gIdx + 1, space.groups[gIdx + 1]?.count ?? 0, 0, paySoFar);
      return;
    }
    const fams = space.groups[gIdx].families;
    for (let i = famStart; i < fams.length; i++) {
      const f = fams[i];
      if (usedFam.has(f)) continue;
      const cand = accepted.filter(o => o.family === f).sort((a, b) => a.ask - b.ask)[0];
      if (!cand) continue;
      usedFam.add(f);
      curPick.push(cand.id);
      const cost = cand.owner === bossId ? 0 : cand.ask;
      search(gIdx, needLeft - 1, i + 1, paySoFar + cost);
      curPick.pop();
      usedFam.delete(f);
    }
  };
  search(0, space.groups[0]?.count ?? 0, 0, 0);
  return bestPick;
}

/** 全部规则指令在服务端执行；随机数只由服务端状态种子推进。 */
export function applyGame(before: State, actor: string, cmd: Command): State {
  const s: State = structuredClone(before);
  const me = player(s, actor);
  if (s.phase === "finished") fail("游戏已结束");
  if (s.pending && !["STOP", "PASS"].includes(cmd.type)) fail("等待其他玩家响应影响力牌");
  // 规则 ITB-06：任何玩家手牌都不能超过 12 张；超过时只能先弃牌或打出三张雇佣牌。
  if (me.hand.length > 12 && !["DISCARD", "RECRUIT", "STOP", "PASS"].includes(cmd.type)) fail("手牌超过 12 张，请先弃牌");

  switch (cmd.type) {
    case "PLACE": {
      const placer = s.seats[(s.seats.findIndex(p => p.id === s.turn) + s.seats.length - 1) % s.seats.length].id;
      if (s.phase !== "placement" || actor !== placer) fail("由先手右侧玩家放置标记");
      if (!Number.isInteger(cmd.space) || cmd.space < 0 || cmd.space >= 16) fail("棋盘位置无效");
      s.marker = cmd.space;
      s.phase = "turn";
      s.log.push(`${me.name} 将标记放在第 ${cmd.space + 1} 格`);
      break;
    }
    case "ROLL": {
      if (s.phase !== "turn" || actor !== s.turn) fail("当前不能掷移动骰");
      const n = dice(s);
      s.marker = markerNext(s, s.marker!, n);
      s.phase = "moved";
      s.log.push(`${me.name} 掷出 ${n}，移动到第 ${s.marker! + 1} 格`);
      break;
    }
    case "DRAW": {
      if (s.phase !== "moved" || actor !== s.turn) fail("只能移动后抽牌");
      draw(s, me, 3);
      s.phase = me.hand.length > 12 ? "discard" : "turn";
      if (s.phase === "turn") s.turn = next(s, actor);
      s.log.push(`${me.name} 抽了 3 张影响力牌`);
      break;
    }
    case "OPEN": {
      // 规则书 B01 p.2 Order of Play (ITB-05)：回合开始可直接在当前格发起交易(turn)，或掷骰移动后再发起交易(moved)
      if (!["turn", "moved"].includes(s.phase) || actor !== s.turn) fail("当前不能发起交易");
      if (me.hand.length > 12) fail("请先弃牌至 12 张");
      s.phase = "negotiation";
      s.boss = actor;
      syncBossOffers(s);
      s.log.push(`${me.name} 发起交易 #${s.deal}（第 ${s.marker! + 1} 格）`);
      break;
    }
    case "TEAM": {
      if (s.phase !== "negotiation") fail("只能在谈判中打出成员牌");
      const card = take(s, actor, cmd.cardId, "team");
      s.table.push({ card, owner: actor });
      if (actor === s.boss) syncBossOffers(s);
      s.log.push(`${me.name} 打出了 ${card.family} 家族成员`);
      break;
    }
    case "OFFER": {
      if (s.phase !== "negotiation") fail("当前不能报价");
      if (!Number.isInteger(cmd.ask) || cmd.ask < 0) fail("报价须为非负整数百万元");
      if (cmd.cardId) {
        if (!s.table.some(x => x.owner === actor && x.card.id === cmd.cardId && x.card.family === cmd.family)) fail("该成员牌未在场上");
      } else if (!me.investors.includes(cmd.family)) {
        fail("你没有该家族投资人");
      }
      if (!cmd.cardId && s.traveled.includes(cmd.family)) fail("该家族投资人出差中");
      const id = `${actor}-${cmd.family}-${cmd.cardId ?? "investor"}`;
      const existing = s.offers.find(o => o.id === id);
      if (existing && existing.accepted && actor !== s.boss) fail("已接受的报价不能更改");
      s.offers = s.offers.filter(o => o.id !== id);
      s.offers.push({ id, owner: actor, family: cmd.family, cardId: cmd.cardId, ask: actor === s.boss ? 0 : cmd.ask, accepted: actor === s.boss });
      if (actor !== s.boss) s.log.push(`${me.name} 出 ${cmd.family} 家族，要价 ${cmd.ask * 100}万`);
      break;
    }
    case "ACCEPT": {
      if (s.phase !== "negotiation" || actor !== s.boss) fail("只有老板可以接受报价");
      const o = s.offers.find(o => o.id === cmd.offerId);
      if (!o) throw Error("报价不存在");
      o.accepted = true;
      const ownerName = player(s, o.owner).name;
      s.log.push(`老板接受了 ${ownerName} 的 ${o.family}（${o.ask * 100}万）`);
      break;
    }
    case "WITHDRAW": {
      if (s.phase !== "negotiation") fail("当前不能撤回报价");
      const o = s.offers.find(o => o.id === cmd.offerId && o.owner === actor);
      if (!o) throw Error("报价不存在");
      if (o.accepted) fail("已接受的交易承诺不能撤回");
      s.offers = s.offers.filter(x => x.id !== o.id);
      break;
    }
    case "TRAVEL": {
      if (s.phase !== "negotiation") fail("只能在谈判中打出出差牌");
      const c = me.hand.find(x => x.id === cmd.cardId && x.kind === "travel");
      if (!c || (c.family && c.family !== cmd.family)) fail("出差牌与家族不匹配");
      if (cmd.target) {
        if (!player(s, cmd.target).investors.includes(cmd.family)) fail("目标没有该投资人");
        if (s.traveled.includes(cmd.family)) fail("该投资人已在出差中");
      } else if (!cmd.teamCardId || !s.table.some(x => x.card.id === cmd.teamCardId && x.card.family === cmd.family)) {
        fail("请选择场上的该家族成员");
      }
      s.pending = { actor, cardIds: [cmd.cardId], kind: "travel", target: cmd.target, teamCardId: cmd.teamCardId, family: cmd.family, passes: [] };
      s.log.push(`${me.name} 要让 ${cmd.family} 出差`);
      break;
    }
    case "BOSS": {
      if (s.phase !== "negotiation") fail("只能在谈判中打出老板牌");
      if (actor === s.boss) fail("你已经是当前交易老板");
      if (!me.hand.some(x => x.id === cmd.cardId && x.kind === "boss")) fail("没有老板牌");
      s.pending = { actor, cardIds: [cmd.cardId], kind: "boss", passes: [] };
      s.log.push(`${me.name} 宣布：我是大老板！`);
      break;
    }
    case "RECRUIT": {
      if (!["negotiation", "turn", "moved", "discard"].includes(s.phase) || (s.phase !== "negotiation" && actor !== s.turn)) fail("当前不能雇佣");
      if (cmd.cardIds.length !== 3 || new Set(cmd.cardIds).size !== 3 || cmd.cardIds.some(id => !me.hand.some(x => x.id === id && x.kind === "recruit"))) fail("需要三张不同的雇佣牌");
      if (s.publicInvestors.length) {
        if (!s.publicInvestors.includes(cmd.family)) fail("必须先雇佣公共投资人");
      } else if (!cmd.target || cmd.target === actor || !player(s, cmd.target).investors.includes(cmd.family)) {
        fail("雇佣目标无效");
      }
      s.pending = { actor, cardIds: cmd.cardIds, kind: "recruit", target: s.publicInvestors.length ? undefined : cmd.target, family: cmd.family, passes: [] };
      s.log.push(`${me.name} 要雇佣 ${cmd.family} 投资人`);
      break;
    }
    case "STOP": {
      const pending = s.pending;
      if (pending === null) throw Error("当前没有可阻止的行动");
      if (actor === pending.actor) fail("不能阻止自己的行动");
      if (pending.passes.includes(actor)) fail("你已选择放行，不能再打出停止牌");
      const card = take(s, actor, cmd.cardId, "stop");
      s.discard.push(card);
      for (const id of pending.cardIds) s.discard.push(take(s, pending.actor, id, pending.kind));
      s.log.push(`${me.name} 打出停止牌，抵消了行动`);
      s.pending = null;
      if (s.phase === "discard" && player(s, s.turn).hand.length <= 12) { s.phase = "turn"; s.turn = next(s, s.turn); }
      break;
    }
    case "PASS": {
      const p = s.pending;
      if (p === null) throw Error("当前无需响应");
      if (actor === p.actor || p.passes.includes(actor)) fail("当前无需响应");
      p.passes.push(actor);
      if (p.passes.length === s.seats.length - 1) {
        for (const id of p.cardIds) s.discard.push(take(s, p.actor, id, p.kind));
        if (p.kind === "boss") {
          const oldBoss = s.boss;
          s.boss = p.actor;
          // 删除原老板自动生成的 0 元报价，防止新老板 0 元白拿原老板投资人
          s.offers = s.offers
            .filter(o => o.owner !== oldBoss && o.owner !== p.actor)
            .map(o => ({ ...o, accepted: false }));
          syncBossOffers(s);
          s.log.push(`${player(s, p.actor).name} 成为了新的老板，之前谈好的条件全部作废`);
        }
        if (p.kind === "travel") {
          if (p.target) {
            if (!s.traveled.includes(p.family!)) s.traveled.push(p.family!);
            s.offers = s.offers.filter(o => o.family !== p.family || !!o.cardId);
          } else {
            const i = s.table.findIndex(x => x.card.id === p.teamCardId);
            if (i >= 0) {
              const removed = s.table.splice(i, 1)[0];
              s.discard.push(removed.card);
              s.offers = s.offers.filter(o => o.cardId !== removed.card.id);
            }
          }
          s.log.push(`${p.family} 家族因公出差`);
        }
        if (p.kind === "recruit") {
          if (s.publicInvestors.includes(p.family!)) {
            s.publicInvestors = s.publicInvestors.filter(f => f !== p.family);
          } else {
            const victim = player(s, p.target!);
            victim.investors = victim.investors.filter(f => f !== p.family);
            s.offers = s.offers.filter(o => !(o.owner === victim.id && o.family === p.family && !o.cardId));
          }
          player(s, p.actor).investors.push(p.family!);
          if (s.phase === "negotiation" && s.boss === p.actor) syncBossOffers(s);
          s.log.push(`${player(s, p.actor).name} 雇佣了 ${p.family} 家族投资人`);
        }
        s.pending = null;
        if (s.phase === "discard" && player(s, s.turn).hand.length <= 12) { s.phase = "turn"; s.turn = next(s, s.turn); }
      }
      break;
    }
    case "DISCARD": {
      if (me.hand.length <= 12) fail("手牌没有超过 12 张，不需要弃牌");
      if (new Set(cmd.cardIds).size !== cmd.cardIds.length) fail("重复弃牌");
      if (!cmd.cardIds.length || me.hand.length - cmd.cardIds.length < 12) fail("只需弃到 12 张");
      for (const id of cmd.cardIds) {
        const i = me.hand.findIndex(c => c.id === id);
        if (i < 0) fail("手牌不存在");
        s.discard.push(me.hand.splice(i, 1)[0]);
      }
      if (s.phase === "discard" && actor === s.turn && me.hand.length <= 12) { s.phase = "turn"; s.turn = next(s, actor); }
      s.log.push(`${me.name} 弃了 ${cmd.cardIds.length} 张牌`);
      break;
    }
    case "CLOSE": {
      if (s.phase !== "negotiation" || actor !== s.boss) fail("只有老板能宣布成交");
      if (!matchesDeal(s, cmd.offerIds)) fail("所需投资人组合或同意条件不满足");
      const chosen = s.offers.filter(o => cmd.offerIds.includes(o.id));
      const payouts: Record<string, number> = {};
      const total = BOARD[s.marker!].dividends * SHARE_VALUE(s.deal);
      for (const o of chosen) if (o.owner !== actor) payouts[o.owner] = (payouts[o.owner] ?? 0) + o.ask;
      if (Object.values(payouts).reduce((a, b) => a + b, 0) > total) fail("承诺金额超过本次交易总额");
      finishDeal(s, true, payouts, chosen.flatMap(o => o.cardId ? [o.cardId] : []));
      break;
    }
    case "FAIL": {
      if (s.phase !== "negotiation" || actor !== s.boss) fail("只有老板能结束谈判");
      finishDeal(s, false);
      break;
    }
    case "END_ROLL": {
      const roller = s.lastBoss ?? s.seats[(s.seats.findIndex(p => p.id === s.turn) + s.seats.length - 1) % s.seats.length].id;
      if (s.phase !== "end-roll" || actor !== roller) fail("由刚成交的老板掷结束骰");
      const n = dice(s);
      s.log.push(`结束判定掷出 ${n}（1–${s.deal - 10} 结束）`);
      if (n <= s.deal - 10) conclude(s);
      else s.phase = "turn";
      break;
    }
    default:
      fail("未知指令");
  }
  return s;
}

export function viewFor(s: State, id: string): State {
  const copy = structuredClone(s);
  const isEnd = s.phase === "finished";
  copy.seats = copy.seats.map(p => ({
    ...p,
    handCount: p.hand.length,
    hand: p.id === id || isEnd ? p.hand : [],
    cash: p.id === id || isEnd ? p.cash : -1,
    // 规则 ITB-18：别人不能数你的钱；逐笔收入也能推算总额，所以一并隐藏，终局公开。
    receipts: p.id === id || isEnd ? p.receipts : [],
  }));
  copy.deckCount = s.deck.length;
  copy.discardCount = s.discard.length;
  copy.deck = [];
  copy.discard = [];
  copy.seed = 0;
  return copy;
}
