import { buildSyncPayload, GameCore, rehydrateState, serializeSessionSnapshot, draftSeatProgress, type Response, type SetupOptions } from "../engine/index.mjs";
import { mateOf, teamScore } from "./team.ts";
import type { AgView, LogLine, Space } from "./protocol.ts";
import { botStep, play, ponder, type Step } from "./bot.ts";

/** 一局农场主：开局、走一步、代走、存盘、按座位给出画面。规则全部由 Open Agricola 判定。 */
export class AgTable {
  private last: Response;
  private tried = new Set<string>();
  private turn = "";
  private constructor(readonly core: GameCore) { this.last = core.getState(); }
  static start(seed: number, options: SetupOptions, family = false) {
    return new AgTable(new GameCore({ stateOrSeed: seed, initialStateOptions: { ...options, withoutHands: family, enableIrrigation: family && options.enableIrrigation === true } }));
  }
  static load(saved: unknown) { return new AgTable(new GameCore({ stateOrSeed: rehydrateState(saved) })); }
  save() { return this.core.withCtx(() => serializeSessionSnapshot(this.core.state, this.core)); }
  get over() { return this.core.state.gameOver; }
  /** 终局每人（组队时每队）的总分和剩下的建材，按牌局里的顺序。 */
  totals() {
    const s = this.core.getState().scores, ps = this.core.state.players, of = ps.map(p => s?.find(x => x.playerId === p.id)), spare = ps.map(({ resources: r }) => r.wood + r.clay + r.reed + r.stone);
    return this.core.state.enableTeamPlay ? { totals: of.map((x, i) => teamScore(x, of[mateOf(i)]).total), spare: spare.map((n, i) => n + spare[mateOf(i)]) } : { totals: of.map(x => x?.total ?? 0), spare };
  }
  /** 现在在等哪些座位。 */
  waiting(): number[] {
    const s = this.core.state, i = this.last.interaction;
    if (s.gameOver) return [];
    if (s.phase === "draft" && s.draft) return s.players.flatMap((p, n) => draftSeatProgress(s.draft!, p.id).kind === "selecting" ? [n] : []);
    if (s.phase === "parent-selection") return s.players.flatMap((p, n) => (s.parentSelection?.submissions as Record<string, unknown> | undefined)?.[p.id] ? [] : [n]);
    return [i.stateId === "wait" ? i.playerIndex ?? s.currentPlayerIndex : s.currentPlayerIndex];
  }
  act(seat: number, step: Step) {
    if (!this.waiting().includes(seat)) throw Error("还没轮到你");
    const r = play(this.core, seat, step); this.last = r.ok ? r : this.core.getState();
    if (!r.ok) throw Error(r.error ?? "这一步走不了");
    if (step.t !== "undo") this.breeze(step.t !== "anytime");
    return this.last;
  }
  /** 只剩「跳过」可选的提问，替玩家点掉；新来的牲口都有地方住，也不用再问一遍。想换地方，随时能用「挪牲口」。 */
  private breeze(settle = true) {
    for (let n = 0; n < 12; n++) {
      const i = this.last.interaction, q = i.request, one = q?.options?.length === 1 ? q.options[0] : null;
      if (settle && i.stateId === "wait" && q?.kind === "animal-reorg" && this.housed(q.zones ?? [], i.playerIndex ?? this.core.state.currentPlayerIndex)) { const r = play(this.core, i.playerIndex ?? this.core.state.currentPlayerIndex, { t: "choice", value: "confirm", payload: { zones: q.zones ?? [] } }); if (!r.ok) return; this.last = r; continue; }
      if (i.stateId !== "wait" || q?.kind !== "choice" || q.water || q.team || !one || one.disabled || !/^(__skip__|skip)$/.test(one.value)) return;
      const r = play(this.core, i.playerIndex ?? this.core.state.currentPlayerIndex, { t: "choice", value: one.value }); if (!r.ok) return; this.last = r;
    }
  }
  private housed(zones: { animalCount?: number; animalCounts?: Partial<Record<string, number>> }[], seat: number) { const r = this.core.state.players[seat].resources, all = r.sheep + r.boar + r.cattle + (r.horse ?? 0); return all === zones.reduce((n, z) => n + (z.animalCounts ? Object.values(z.animalCounts).reduce<number>((a, b) => a + (b ?? 0), 0) : z.animalCount ?? 0), 0); }
  /** 电脑先想一会儿；一次最多占 ms 毫秒，返回想好了没有。 */
  ponder(seat: number, ms: number) { return ponder(this.core, seat, ms); }
  /** quick：不想，凭经验走一步。 */
  auto(seat: number, quick = false) {
    const s = this.core.state, key = s.round + "/" + s.currentPlayerIndex; if (key !== this.turn) { this.turn = key; this.tried.clear(); }
    const done = botStep(this.core, seat, this.tried, quick) ?? (this.tried.clear(), botStep(this.core, seat, this.tried, true)); if (done) { this.last = done.response; if (done.step.t !== "undo") this.breeze(); }
    return done?.step ?? null;
  }
  /** 围栏还没定下来时先报价。 */
  quote(seat: number, key: string, edges: string[], partner = false) { return this.core.quoteFenceSelection(seat, key, { edges, ...(partner ? { partner } : {}) }); }
  /** 只含这个座位能看的东西。整段流水和事件档案太大，只带最近的。 */
  view(seat: number): AgView {
    const real = this.core.state, me = real.players[seat], r = buildSyncPayload(this.core, this.last, me ? [me.id] : []), s = r.state as typeof r.state & Record<string, unknown>;
    const log = s.log as Omit<LogLine, "n">[], waiting = this.waiting(), mine = waiting.includes(seat), season = (s.throughTheSeasons as { currentSeason?: string } | null)?.currentSeason, order = (real.roundActionOrder as string[] | undefined) ?? [], can = r.interaction.allowedCommands;
    return {
      round: s.round, phase: s.phase, actor: s.currentPlayerIndex, waiting, over: s.gameOver,
      players: s.players.map(p => { const { stats, playedCardChronology, ...rest } = p; void stats; void playedCardChronology; return rest as typeof p; }),
      // 还没翻开的回合牌不发给网页；round 是它哪一轮翻开的
      spaces: s.actionSpaces.flatMap(x => { const at = order.indexOf(x.id) + 1; const own = (x as { exclusiveUse?: unknown }).exclusiveUse, now = /^season-(\w+)-/.exec(x.id)?.[1]; if (at > s.round && !own || now && now !== season) return []; const { baseDescriptionPreview, players, nameKey, descriptionKey, ...rest } = x as typeof x & Record<string, unknown>; void baseDescriptionPreview; void players; void nameKey; void descriptionKey; return { ...rest, opened: at, resources: Object.fromEntries(Object.entries(x.resources).filter(([, n]) => n)) } as unknown as Space; }),
      upcoming: 14 - s.round, majors: (s.availableMajorImprovements as string[]) ?? [],
      // 流水是新的在前；n 是从开局数起的第几条，网页靠它认出哪些是新的
      log: log.slice(0, LOG_KEEP * 2).flatMap((l, i) => { const { sourceEvent, ...rest } = l as LogLine; void sourceEvent; return DULL.has(rest.key) ? [] : [{ ...rest, n: log.length - i } as LogLine]; }).slice(0, LOG_KEEP),
      interaction: r.interaction, scores: r.scores ?? null,
      open: mine && r.interaction.stateId === "idle" ? Object.entries(r.actionAvailability ?? {}).flatMap(([id, ok]) => ok ? [id] : []) : [],
      playable: mine && r.interaction.stateId === "idle" ? Object.entries(r.cardAvailability ?? {}).flatMap(([id, ok]) => ok ? [id.slice(id.indexOf(":") + 1)] : []) : [],
      capacities: r.pastureCapacities ?? {},
      draft: real.phase === "draft" && real.draft && me ? draftSeatProgress(real.draft, me.id) : null,
      parents: real.phase === "parent-selection" && me && mine ? real.parentSelection?.candidates[me.id] ?? null : null,
      season: s.throughTheSeasons ?? null, moor: s.farmersOfTheMoor ?? null, team: real.enableTeamPlay === true, bare: real.withoutHands === true, water: real.water ?? null,
      undo: mine && can.includes("undoStep"), undoAll: mine && can.includes("undoAction"),
    };
  }
}
/** 六个人一整轮加一次收获也装得下，网页才能把经过讲全。 */
const LOG_KEEP = 130, DULL = new Set(["log.actionAccumulated", "log.resourceAccumulated", "log.workStarted", "log.cardTriggered", "log.cardEffectTrigger"]);
