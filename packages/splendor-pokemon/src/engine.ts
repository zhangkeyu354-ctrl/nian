import {initFan,fanColor,fanItem,fanLegal,hasMegaEvolution,fanQualified,applyFan,exposeFan} from "./fan-rules.ts";
import {fanEntry,allFanEntries,fanRevision} from "./fan-catalog.ts";
import { getPkmCard, PKM_KOREAN_CARDS } from "./catalog.ts";
import {
  PKM_BALLS, PKM_COLORS, PKM_STAGES, PKM_BALL_LIMIT, PKM_RESERVE_LIMIT, PKM_WIN_SCORE,
  type PkmAction, type PkmCard, type PkmColor, type PkmColorCounts, type PkmEvolution,
  type PkmGameState, type PkmGameView, type PkmLegalActions, type PkmOptions,
  type PkmPlayerState, type PkmRank, type PkmReserveSource, type PkmStage, type PkmTokens,
} from "./types.ts";

function colors(n = 0): PkmColorCounts {
  return { red: n, blue: n, black: n, pink: n, yellow: n };
}

function tokens(n = 0, master = 0): PkmTokens {
  return { ...colors(n), master };
}

function byStage<T>(f: (stage: PkmStage) => T): Record<PkmStage, T> {
  return { 1: f(1), 2: f(2), 3: f(3), rare: f("rare"), legendary: f("legendary") };
}

function seededRandom(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let z = Math.imul(x ^ (x >>> 15), x | 1);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 0x100000000;
  };
}

function shuffle<T>(input: readonly T[], draw: () => number): T[] {
  const out = [...input];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(draw() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function createPkmGame(playerIds: readonly string[], options: PkmOptions = {}): PkmGameState {
  if (playerIds.length < 2 || playerIds.length > 4) throw new Error("需要 2 至 4 位玩家。");
  if (playerIds.some((id) => typeof id !== "string" || id.trim() === "") || new Set(playerIds).size !== playerIds.length) {
    throw new Error("玩家座位无效。");
  }
  const firstPlayerId = options.firstPlayerId ?? playerIds[0];
  if (!playerIds.includes(firstPlayerId)) throw new Error("先手须是本桌玩家。");
  if (options.variant !== undefined && options.variant !== "korean") throw new Error("尚未开放这个版本。");
  const seed = options.seed ?? globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error("洗牌种子无效。");
  const draw = seededRandom(seed);
  const decks = byStage((stage) => shuffle(PKM_KOREAN_CARDS.filter((card) => card.stage === stage).map((card) => card.id), draw));
  const market = byStage((stage) => decks[stage].splice(0, typeof stage === "number" ? 4 : 1));
  const count = playerIds.length === 2 ? 4 : playerIds.length === 3 ? 5 : 7;
  const result:PkmGameState = {
    variant: "korean",
    phase: "action",
    players: playerIds.map((id) => ({ id, balls: tokens(), captured: [], reserved: [], tucked: [] })),
    firstPlayerId,
    turnPlayerId: firstPlayerId,
    round: 1,
    turnNumber: 1,
    finalRound: false,
    supply: tokens(count, 5),
    market,
    decks,
    winners: [],
    ranking: [],
  };
  if(options.fan)initFan(result,options.fan,a=>shuffle(a,draw));
  return result;
}

export function pkmBallCount(balls: Readonly<PkmTokens>): number {
  return PKM_BALLS.reduce((sum, ball) => sum + balls[ball], 0);
}

function parseTokens(value: unknown): PkmTokens {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("球的数量无效。");
  const parsed = tokens();
  for (const [color, n] of Object.entries(value)) {
    if (!(PKM_BALLS as readonly string[]).includes(color) || typeof n !== "number" || !Number.isSafeInteger(n) || n < 0) {
      throw new Error("球的数量无效。");
    }
    parsed[color as keyof PkmTokens] = n;
  }
  return parsed;
}

function publicCardIds(state: PkmGameState): string[] {
  return PKM_STAGES.flatMap((stage) => state.market[stage].filter((id): id is string => id !== null));
}

function readableCard(state: PkmGameState, player: PkmPlayerState, id: string): PkmCard | undefined {
  return !fanItem(id) && (player.reserved.includes(id) || publicCardIds(state).includes(id)) ? getPkmCard(id) : undefined;
}

function elevateOrBuy(state: PkmGameState, player: PkmPlayerState, card: PkmCard): void {
  const reservedIndex = player.reserved.indexOf(card.id);
  if (reservedIndex >= 0) {
    player.reserved.splice(reservedIndex, 1);
  } else {
    const index = state.market[card.stage].indexOf(card.id);
    if (index < 0) throw new Error("这张牌已不在场上。");
    state.market[card.stage][index] = state.decks[card.stage].shift() ?? null;
  }
}

export function pkmBonuses(player: PkmPlayerState): PkmColorCounts {
  const out = colors();
  for (const id of player.captured) {
    const bonus = getPkmCard(id).bonus;
    const c=player.fan?fanColor(player,getPkmCard(id)):bonus.color;if(c)out[c] += bonus.amount;
  }
  return out;
}

export function pkmScore(player: PkmPlayerState): number {
  return player.captured.reduce((sum, id) => sum + getPkmCard(id).points, 0);
}

const fanHooks={card:getPkmCard,bonuses:pkmBonuses};
const normalReserve=(p:PkmPlayerState)=>p.fan?p.reserved.filter(id=>!fanItem(id)):p.reserved;

function afterDiscount(player: PkmPlayerState, card: PkmCard): PkmColorCounts {
  const bonus = pkmBonuses(player);
  const price = colors();
  for (const color of PKM_COLORS) price[color] = Math.max(0, card.cost[color] - bonus[color]);
  return price;
}

/** Cheapest exact payment, using available matching colors before wildballs. */
export function quotePkmCapture(player: PkmPlayerState, card: PkmCard): PkmTokens | null {
  const due = afterDiscount(player, card);
  const pay = tokens(0, Number(card.requiresMaster));
  for (const color of PKM_COLORS) {
    pay[color] = Math.min(player.balls[color], due[color]);
    pay.master += due[color] - pay[color];
  }
  return pay.master <= player.balls.master ? pay : null;
}

function validatePayment(player: PkmPlayerState, card: PkmCard, input: Partial<PkmTokens> | undefined): PkmTokens {
  if (input === undefined) {
    const pay = quotePkmCapture(player, card);
    if (!pay) throw new Error(card.requiresMaster ? "球不够，捕捉这张牌还必须付一个大师球。" : "球不够，不能捕捉这张牌。");
    return pay;
  }
  const pay = parseTokens(input);
  const due = afterDiscount(player, card);
  let wild = Number(card.requiresMaster);
  for (const color of PKM_COLORS) {
    if (pay[color] > due[color]) throw new Error("支付超出了捕捉需要的数量。");
    wild += due[color] - pay[color];
  }
  if (pay.master !== wild || PKM_BALLS.some((ball) => pay[ball] > player.balls[ball])) {
    throw new Error(card.requiresMaster ? "支付不符，捕捉这张牌还必须付一个大师球。" : "支付的球不符合捕捉费用。");
  }
  return pay;
}

function validTake(supply: PkmTokens, take: PkmTokens): boolean {
  if (take.master !== 0 || PKM_COLORS.some((color) => take[color] > supply[color])) return false;
  const available = PKM_COLORS.filter((color) => supply[color] > 0).length;
  return available > 0 && (
    (PKM_COLORS.every((color) => take[color] <= 1) && pkmBallCount(take) === Math.min(3, available))
    || (pkmBallCount(take) === 2 && PKM_COLORS.some((color) => take[color] === 2 && supply[color] >= 4))
  );
}

function legalTakes(supply: PkmTokens): Partial<PkmTokens>[] {
  const out: Partial<PkmTokens>[] = [];
  for (let mask = 1; mask < (1 << PKM_COLORS.length); mask++) {
    const take = tokens();
    for (const [i, color] of PKM_COLORS.entries()) if (mask & (1 << i)) take[color] = 1;
    if (validTake(supply, take)) {
      out.push(Object.fromEntries(PKM_COLORS.filter((color) => take[color] > 0).map((color) => [color, 1])));
    }
  }
  for (const color of PKM_COLORS) if (supply[color] >= 4) out.push({ [color]: 2 });
  return out;
}

function legalReserves(state: PkmGameState, player: PkmPlayerState): PkmReserveSource[] {
  const out: PkmReserveSource[] = [];
  if (player.reserved.length >= PKM_RESERVE_LIMIT) return out;
  for (const stage of [1, 2, 3] as const) {
    for (const id of state.market[stage]) if (id !== null) out.push({ kind: "market", cardId: id });
    if (state.decks[stage].length > 0) out.push({ kind: "deck", stage });
  }
  return out;
}

function legalEvolutions(state: PkmGameState, player: PkmPlayerState): PkmEvolution[] {
  const bonus = pkmBonuses(player);
  const candidates = [...publicCardIds(state), ...normalReserve(player)].map(getPkmCard);
  const out: PkmEvolution[] = [];
  for (const fromId of player.captured) {
    const from = getPkmCard(fromId);
    const evo = from.evolution;
    if (!evo || typeof from.stage !== "number" || bonus[evo.color] < evo.amount) continue;
    for (const card of candidates) {
      if (card.dex === evo.toDex && card.stage === from.stage + 1) out.push({ fromId, toId: card.id });
    }
  }
  return out;
}

function hasMainAction(state: PkmGameState, player: PkmPlayerState): boolean {
  if (PKM_COLORS.some((color) => state.supply[color] > 0)) return true;
  if (legalReserves(state, player).length > 0) return true;
  if(state.fan){const f=fanLegal(state,player,fanHooks);if(f.takeMega||f.buys.length||f.reserveIds.length||f.reserveTiers.length||f.dexCaptures.length)return true;}
  return [...publicCardIds(state), ...normalReserve(player)].some((id) => quotePkmCapture(player, getPkmCard(id)) !== null);
}

export function getPkmLegalActions(state: PkmGameState, actorId: string): PkmLegalActions | null {
  if (state.phase === "finished" || state.turnPlayerId !== actorId) return null;
  const player = state.players.find((p) => p.id === actorId);
  if (!player) return null;
  return {
    takes: state.phase === "action" ? legalTakes(state.supply) : [],
    reserves: state.phase === "action" ? legalReserves(state, player) : [],
    captures: state.phase === "action" ? [...publicCardIds(state), ...normalReserve(player)].flatMap((id) => {
      const payment = quotePkmCapture(player, getPkmCard(id));
      return payment ? [{ cardId: id, payment }] : [];
    }) : [],
    evolutions: state.phase === "evolution" ? legalEvolutions(state, player) : [],
    discardCount: state.phase === "discard" ? pkmBallCount(player.balls) - PKM_BALL_LIMIT : 0,
  };
}

function pkmRanking(players: readonly PkmPlayerState[],state?:PkmGameState): PkmRank[] {
  const eligible=new Set(state?.fan?.mode.mega!=="off"&&state?.fan ? players.filter(p=>fanQualified(state,p,pkmScore(p),fanHooks)).map(p=>p.id):[]);
  const compare = (a: PkmRank, b: PkmRank): number => (
    Number(eligible.has(b.id))-Number(eligible.has(a.id)) || b.score - a.score || b.evolutionCount - a.evolutionCount || b.capturedCount - a.capturedCount
  );
  const ranking = players.map((p) => ({
    id: p.id, score: pkmScore(p), evolutionCount: p.tucked.length, capturedCount: p.captured.length, rank: 0,
  })).sort(compare);
  for (const [i, entry] of ranking.entries()) {
    entry.rank = i > 0 && compare(ranking[i - 1], entry) === 0 ? ranking[i - 1].rank : i + 1;
  }
  return ranking;
}

function finishTurn(state: PkmGameState, player: PkmPlayerState): void {
  state.finalRound ||= state.fan?fanQualified(state,player,pkmScore(player),fanHooks):pkmScore(player)>=PKM_WIN_SCORE;
  if(state.fan){const f=state.fan;f.idle=f.gained?0:(f.idle??0)+1;f.gained=false;if((f.passStreak??0)>=state.players.length||f.idle>=8*state.players.length){
    f.stalemate=true;state.finalRound=true;state.phase="finished";state.turnPlayerId=null;state.ranking=pkmRanking(state.players,state);state.winners=state.ranking.filter(e=>e.rank===1).map(e=>e.id);return;}}
  const next = state.players[(state.players.indexOf(player) + 1) % state.players.length];
  if (next.id === state.firstPlayerId) {
    if (state.finalRound) {
      state.phase = "finished";
      state.turnPlayerId = null;
      state.ranking = pkmRanking(state.players,state);
      state.winners = state.ranking.filter((e) => e.rank === 1).map((e) => e.id);
      return;
    }
    state.round += 1;
  }
  state.turnNumber += 1;
  state.turnPlayerId = next.id;
  state.phase = "action";
}

function checkEvolution(state: PkmGameState, player: PkmPlayerState): void {
  if (legalEvolutions(state, player).length > 0 || hasMegaEvolution(state,player,fanHooks)) {
    state.phase = "evolution";
  } else {
    finishTurn(state, player);
  }
}

function afterMainAction(state: PkmGameState, player: PkmPlayerState): void {
  if(!state.fan)state.finalRound ||= pkmScore(player)>=PKM_WIN_SCORE;
  if (pkmBallCount(player.balls) > PKM_BALL_LIMIT) {
    state.phase = "discard";
  } else {
    checkEvolution(state, player);
  }
}

export function applyPkmAction(input: PkmGameState, actorId: string, action: PkmAction): PkmGameState {
  if (input.phase === "finished") throw new Error("本局已经结束。");
  if (input.turnPlayerId !== actorId) throw new Error("还没轮到你。");
  if (action === null || typeof action !== "object") throw new Error("没有这项操作。");
  const state = structuredClone(input);
  const player = state.players.find((p) => p.id === actorId)!;
  if(state.fan&&state.phase==="action")state.fan.passStreak=action.type==="pass"?(state.fan.passStreak??0)+1:0;
  switch (action.type) {
    case "takeMega":case "megaEvolve":case "shopReserve":case "shopBuy":case "dexCapture":{
      const phase=applyFan(state,player,action,fanHooks);if(action.type==="shopBuy"||action.type==="dexCapture"||action.type==="megaEvolve"||action.type==="shopReserve")state.fan!.gained=true;
      if(phase==="evolved")finishTurn(state,player);else afterMainAction(state,player);break;
    }
    case "take": {
      if (state.phase !== "action") throw new Error("请先完成回合末操作。");
      const take = parseTokens(action.balls);
      if (!validTake(state.supply, take)) throw new Error("这组球不能一起拿。双取同色时，供应区原先至少要有四颗该色球。");
      for (const color of PKM_COLORS) {
        state.supply[color] -= take[color];
        player.balls[color] += take[color];
      }
      afterMainAction(state, player);
      break;
    }
    case "reserve": {
      if (state.phase !== "action") throw new Error("请先完成回合末操作。");
      if (player.reserved.length >= PKM_RESERVE_LIMIT) throw new Error("最多只能预订三张牌。");
      const source = action.source;
      if (source?.kind === "market") {
        if (!publicCardIds(state).includes(source.cardId)) throw new Error("这张牌已不在场上。");
        const card = getPkmCard(source.cardId);
        if (typeof card.stage !== "number") throw new Error("不能预订稀有或传说宝可梦。");
        elevateOrBuy(state, player, card);
        player.reserved.push(card.id);
      } else if (source?.kind === "deck" && (source.stage === 1 || source.stage === 2 || source.stage === 3)) {
        const id = state.decks[source.stage].shift();
        if (id === undefined) throw new Error("这一叠已经没有牌了。");
        player.reserved.push(id);
      } else {
        throw new Error("请选择可预订的场上牌或一至三阶牌堆。");
      }
      if(state.fan)state.fan.gained=true;
      if (state.supply.master > 0) {
        state.supply.master -= 1;
        player.balls.master += 1;
      }
      afterMainAction(state, player);
      break;
    }
    case "capture": {
      if (state.phase !== "action") throw new Error("请先完成回合末操作。");
      const card = readableCard(state, player, action.cardId);
      if (!card) throw new Error("只能捕捉场上或自己预订的牌。");
      const pay = validatePayment(player, card, action.payment);
      for (const ball of PKM_BALLS) {
        player.balls[ball] -= pay[ball];
        state.supply[ball] += pay[ball];
      }
      elevateOrBuy(state, player, card);
      player.captured.push(card.id);if(state.fan)state.fan.gained=true;
      afterMainAction(state, player);
      break;
    }
    case "discard": {
      if (state.phase !== "discard") throw new Error("现在不用还球。");
      const giveBack = parseTokens(action.balls);
      if (PKM_BALLS.some((ball) => giveBack[ball] > player.balls[ball])
          || pkmBallCount(giveBack) !== pkmBallCount(player.balls) - PKM_BALL_LIMIT) {
        throw new Error("请退还多出的球，正好保留十颗。");
      }
      for (const ball of PKM_BALLS) {
        player.balls[ball] -= giveBack[ball];
        state.supply[ball] += giveBack[ball];
      }
      checkEvolution(state, player);
      break;
    }
    case "evolve": {
      if (state.phase !== "evolution") throw new Error("只能在结算手中球数后进化。");
      const eligible = legalEvolutions(state, player).some((e) => e.fromId === action.fromId && e.toId === action.toId);
      if (!eligible) throw new Error("进化条件未满足，或下一阶牌已不在可用位置。");
      elevateOrBuy(state, player, getPkmCard(action.toId));
      player.captured[player.captured.indexOf(action.fromId)] = action.toId;
      player.tucked.push(action.fromId);if(state.fan)state.fan.gained=true;
      finishTurn(state, player);
      break;
    }
    case "skipEvolution":
      if (state.phase !== "evolution") throw new Error("现在没有进化选择。");
      finishTurn(state, player);
      break;
    case "pass":
      if (state.phase !== "action" || hasMainAction(state, player)) throw new Error("你还有可执行的操作，不能跳过。");
      afterMainAction(state, player);
      break;
    default:
      throw new Error("没有这项操作。");
  }
  return state;
}

export function viewPkmGame(state: PkmGameState, viewerId: string | null): PkmGameView {
  const player = state.players.find((p) => p.id === viewerId);
  return {
    variant: state.variant,
    ...(state.fan?{fan:exposeFan(state,viewerId,fanHooks)}:{}),
    phase: state.phase,
    turnPlayerId: state.turnPlayerId,
    firstPlayerId: state.firstPlayerId,
    round: state.round,
    turnNumber: state.turnNumber,
    finalRound: state.finalRound,
    market: byStage((stage) => state.market[stage].map((id) => id === null ? null : getPkmCard(id))),
    deckCounts: byStage((stage) => state.decks[stage].length),
    supply: { ...state.supply },
    players: state.players.map((p) => ({
      id: p.id, balls: { ...p.balls }, captured:p.captured.map(id=>{const c=getPkmCard(id),link=p.fan?.links[id];return link?{...c,bonus:{color:link,amount:1}}:c;}), reservedCount: p.reserved.length,
      score: pkmScore(p), bonuses: pkmBonuses(p), evolutionCount: p.tucked.length,
    })),
    own: player ? {
      reserved: normalReserve(player).map(getPkmCard),
      pokedex: [...new Set([...player.captured, ...player.tucked].map((id) => getPkmCard(id).dex).filter(n=>n>0))].sort((a, b) => a - b),
    } : null,
    legal: player ? getPkmLegalActions(state, player.id) : null,
    winners: [...state.winners],
    ranking: state.ranking.map((e) => ({ ...e })),
  };
}

const pointGain = (e: PkmEvolution): number => getPkmCard(e.toId).points - getPkmCard(e.fromId).points;

/** Small, deterministic online fallback. It uses no cards other than those the seat can see. */
export function choosePkmAutoAction(state: PkmGameState, actorId: string): PkmAction | null {
  const legal = getPkmLegalActions(state, actorId);
  if (!legal) return null;
  const player = state.players.find((p) => p.id === actorId)!;
  const fan=state.fan?fanLegal(state,player,fanHooks):null;
  if(fan?.evolve.length&&state.phase==="evolution"){const e=fan.evolve.toSorted((a,b)=>getPkmCard(b.toId).points-getPkmCard(a.toId).points)[0];return{type:"megaEvolve",fromId:e.fromId,toId:e.toId};}
  if (state.phase === "evolution") {
    const [best] = legal.evolutions.sort((a, b) => pointGain(b) - pointGain(a));
    return best ? { type: "evolve", ...best } : { type: "skipEvolution" };
  }
  const candidates = [...publicCardIds(state), ...normalReserve(player)].map(getPkmCard);
  const discount = pkmBonuses(player);
  const need = (card: PkmCard, balls: Readonly<PkmTokens>): number => {
    const colored = PKM_COLORS.reduce((sum, color) => sum + Math.max(0, card.cost[color] - discount[color] - balls[color]), 0);
    return Math.max(0, colored + Number(card.requiresMaster) - balls.master);
  };
  const appetite = (card: PkmCard): number => {
    const currentScore = pkmScore(player);
    return card.points * (currentScore >= 14 ? 1.1 : 0.7) + card.bonus.amount * 1.1 + (card.evolution ? 0.1 : 0);
  };
  const closeness = (balls: Readonly<PkmTokens>): number => candidates.reduce((best, card) => (
    Math.max(best, appetite(card) - need(card, balls) * 0.95)
  ), 0);
  if (state.phase === "discard") {
    const keep = { ...player.balls };
    const discard = tokens();
    for (let round = 0; round < legal.discardCount; round++) {
      const have = PKM_BALLS.filter((ball) => keep[ball] > 0);
      const evaluation = (ball: keyof PkmTokens) => closeness({ ...keep, [ball]: keep[ball] - 1 });
      have.sort((a, b) => evaluation(b) - evaluation(a) || Number(a === "master") - Number(b === "master") || keep[b] - keep[a]);
      keep[have[0]] -= 1;
      discard[have[0]] += 1;
    }
    return { type: "discard", balls: discard };
  }
  if(fan?.takeMega&&state.fan!.megaPool.some(id=>player.captured.includes(fanEntry(id)!.parent!)))return {type:"takeMega"};
  if(fan?.buys.length){const pick=fan.buys.toSorted((a,b)=>getPkmCard(b.id).points-getPkmCard(a.id).points)[0];if(!legal.captures.length||state.turnNumber%3===0)return {type:"shopBuy",pick:pick.suggested,dexIds:pick.quote.burnDex};}
  if(fan?.dexCaptures.length&&!legal.captures.length){const target=fan.dexCaptures.toSorted((a,b)=>getPkmCard(b.id).points-getPkmCard(a.id).points)[0];return {type:"dexCapture",cardId:target.id,dexIds:target.quote.burnDex};}
  if (legal.captures.length > 0) {
    const score = (pick: (typeof legal.captures)[number]): number => (
      appetite(getPkmCard(pick.cardId)) - pkmBallCount(pick.payment) * 0.11 - pick.payment.master * 0.17
    );
    const [best] = legal.captures.sort((a, b) => score(b) - score(a));
    return { type: "capture", cardId: best.cardId };
  }
  const takeValue = (take: Partial<PkmTokens>): number => {
    const holding = { ...player.balls };
    for (const color of PKM_COLORS) holding[color] += take[color] ?? 0;
    return closeness(holding) + PKM_COLORS.reduce((sum, color) => sum + (take[color] ?? 0) / (1 + player.balls[color]), 0) * 0.13;
  };
  legal.takes.sort((a, b) => takeValue(b) - takeValue(a));
  const normalFaceUp = legal.reserves.find((source) => source.kind === "market" && need(getPkmCard(source.cardId), player.balls) === 1);
  if (state.supply.master > 0 && normalFaceUp) return { type: "reserve", source: normalFaceUp };
  if (legal.takes.length > 0) return { type: "take", balls: legal.takes[0] };
  if (legal.reserves.length > 0) return { type: "reserve", source: legal.reserves[0] };
  if(fan?.takeMega)return {type:"takeMega"}; if(fan?.reserveIds.length)return {type:"shopReserve",source:{cardId:fan.reserveIds[0]}}; if(fan?.reserveTiers.length)return {type:"shopReserve",source:{tier:fan.reserveTiers[0]}};
  return { type: "pass" };
}

/** Validate persisted server snapshots and assert conservation during replay/tests. */
export function assertPkmInvariants(state: PkmGameState): void {
  const insist = (valid: boolean): void => { if (!valid) throw new Error("对局存档不完整或不符合规则。"); };
  insist(state !== null && typeof state === "object" && state.variant === "korean" && Array.isArray(state.players));
  const seats = state.players.map((p) => p.id);
  insist(seats.length >= 2 && seats.length <= 4 && new Set(seats).size === seats.length);
  insist(seats.every((id) => typeof id === "string" && id.trim().length > 0) && seats.includes(state.firstPlayerId));
  insist(["action", "discard", "evolution", "finished"].includes(state.phase));
  insist(Number.isSafeInteger(state.round) && state.round >= 1 && Number.isSafeInteger(state.turnNumber));
  if (state.phase === "finished") {
    insist(state.turnPlayerId === null && state.finalRound && (state.turnNumber === state.round * seats.length || !!state.fan?.stalemate));
  } else {
    insist(state.turnPlayerId !== null && seats.includes(state.turnPlayerId) && state.ranking.length === 0 && state.winners.length === 0);
    const offset = (seats.indexOf(state.turnPlayerId!) - seats.indexOf(state.firstPlayerId) + seats.length) % seats.length;
    insist(state.turnNumber === (state.round - 1) * seats.length + offset + 1);
  }
  let all: string[] = [];
  for (const stage of PKM_STAGES) {
    const market = state.market[stage];
    const deck = state.decks[stage];
    insist(Array.isArray(market) && market.length === (typeof stage === "number" ? 4 : stage==="legendary"&&state.fan?.mode.mega==="plus"?2:1) && Array.isArray(deck));
    insist(deck.length === 0 || market.every((id) => id !== null));
    const ids = [...deck, ...market.filter((id): id is string => id !== null)];
    insist(ids.every((id) => getPkmCard(id).stage === stage));
    all = all.concat(ids);
  }
  const tokenTotal = { ...state.supply };
  const normalizedSupply = parseTokens(state.supply);
  const allowedPerColor = seats.length === 2 ? 4 : seats.length === 3 ? 5 : 7;
  insist(PKM_BALLS.every((ball) => normalizedSupply[ball] === state.supply[ball]));
  for (const p of state.players) {
    insist(Array.isArray(p.captured) && Array.isArray(p.reserved) && Array.isArray(p.tucked));
    insist(p.reserved.length <= PKM_RESERVE_LIMIT && p.reserved.every((id) => typeof getPkmCard(id).stage === "number"));
    insist(p.tucked.every((id) => getPkmCard(id).evolution !== null || !!state.fan&&allFanEntries().some(f=>f.kind==="mega"&&f.parent===id)));
    all = all.concat(p.captured, p.reserved, p.tucked);
    const plain = parseTokens(p.balls);
    insist(PKM_BALLS.every((ball) => plain[ball] === p.balls[ball]));
    const size = pkmBallCount(plain);
    if (state.phase === "discard" && state.turnPlayerId === p.id) insist(size > PKM_BALL_LIMIT && size <= PKM_BALL_LIMIT + 3);
    else insist(size <= PKM_BALL_LIMIT);
    for (const ball of PKM_BALLS) tokenTotal[ball] += plain[ball];
  }
  let expectedIds=PKM_KOREAN_CARDS.map(c=>c.id);
  if(state.fan){const f=state.fan;insist(f.revision===fanRevision()&&f.mode&&["off","classic","plus"].includes(f.mode.mega)&&typeof f.mode.shop==="boolean"&&(f.mode.shop||f.mode.mega!=="off"));
    const desired=allFanEntries().filter(e=>e.kind==="mega"?f.mode.mega!=="off"&&(f.mode.mega==="plus"||!e.plus):e.kind==="shop"?f.mode.shop:f.mode.mega==="plus");const replaced=new Set(desired.filter(e=>e.kind==="alternate").map(e=>e.replaces));
    expectedIds=expectedIds.filter(id=>!replaced.has(id)).concat(desired.map(e=>e.id));insist(Array.isArray(f.removed)&&Array.isArray(f.megaPool)&&f.megaPool.every(id=>fanEntry(id)?.kind==="mega"));
    insist(Number.isInteger(f.tokens)&&f.tokens>=0&&f.tokens+state.players.filter(p=>p.fan?.token).length===(f.mode.mega==="off"?0:4));
    all=all.concat(f.removed,f.megaPool);for(const t of [1,2,3] as const){insist(f.shop[t].length===(f.mode.shop?2:0)&&(!f.stacks[t].length||f.shop[t].every(id=>id!==null)));const row=[...f.stacks[t],...f.shop[t].filter((x):x is string=>x!==null)];insist(row.every(id=>fanEntry(id)?.tier===t));all=all.concat(row);}
    for(const p of state.players){insist(!!p.fan&&typeof p.fan.token==="boolean"&&!!p.fan.links);for(const [id,color] of Object.entries(p.fan!.links))insist(p.captured.includes(id)&&["tm","candy"].includes(fanEntry(id)?.effect??"")&&PKM_COLORS.includes(color));for(const id of p.captured)if(["tm","candy"].includes(fanEntry(id)?.effect??""))insist(!!p.fan!.links[id]);}
  }else insist(state.players.every(p=>p.fan===undefined));
  const unique=new Set(all);insist(all.length===expectedIds.length&&unique.size===all.length&&expectedIds.every(id=>unique.has(id)));
  for (const color of PKM_COLORS) insist(tokenTotal[color] === allowedPerColor);
  insist(tokenTotal.master === 5);
  if(state.phase==="evolution"){const p=state.players.find(x=>x.id===state.turnPlayerId)!;insist(legalEvolutions(state,p).length>0||hasMegaEvolution(state,p,fanHooks));}
  if (state.phase === "finished") {
    const expected = pkmRanking(state.players,state);
    insist(JSON.stringify(expected) === JSON.stringify(state.ranking));
    insist(JSON.stringify(expected.filter((e) => e.rank === 1).map((e) => e.id)) === JSON.stringify(state.winners));
  }
}
