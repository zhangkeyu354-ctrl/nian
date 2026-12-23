import { buildSyncPayload, GameCore, rehydrateState, serializeSessionSnapshot, draftSeatProgress, type Response, type SetupOptions } from "../engine/index.mjs";
import { botStep, play, type Step } from "./bot.ts";

/** 一局农场主：开局、走一步、代走、存盘、按座位给出画面。规则全部由 Open Agricola 判定。 */
export class AgTable {
  private last: Response;
  private tried = new Set<string>();
  private turn = "";
  private constructor(readonly core: GameCore) { this.last = core.getState(); }
  static start(seed: number, options: SetupOptions) { return new AgTable(new GameCore({ stateOrSeed: seed, initialStateOptions: options })); }
  static load(saved: unknown) { return new AgTable(new GameCore({ stateOrSeed: rehydrateState(saved) })); }
  save() { return this.core.withCtx(() => serializeSessionSnapshot(this.core.state, this.core)); }
  get over() { return this.core.state.gameOver; }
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
    return r;
  }
  auto(seat: number) {
    const s = this.core.state, key = s.round + "/" + s.currentPlayerIndex; if (key !== this.turn) { this.turn = key; this.tried.clear(); }
    const done = botStep(this.core, seat, this.tried) ?? (this.tried.clear(), botStep(this.core, seat, this.tried)); if (done) this.last = done.response;
    return done?.step ?? null;
  }
  view(seat: number) { const p = this.core.state.players[seat]; return buildSyncPayload(this.core, this.last, p ? [p.id] : []); }
}
