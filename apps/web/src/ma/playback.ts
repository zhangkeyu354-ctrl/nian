import { useEffect, useRef, useState } from "react";
import type { Fx, LogEntry, Token } from "../../../../packages/magical-athlete/src/types.ts";
import { RACER_BY_ID, type MAView } from "../../../../packages/magical-athlete/src/index.ts";
import { sfxCount, sfxCheer, sfxFanfare, sfxFinish, sfxLand, sfxOops, sfxPower, sfxRoll, sfxStep } from "./sfx.ts";
import { SECOND_WIND_MAPS } from "../../../../packages/magical-athlete/src/second-wind-maps.ts";
import { raceFxBaseDuration, type RaceFxCue, type RaceFxKind } from "./RaceFx.tsx";

/** 屏幕上正在播放的东西 */
export type Show = (
  | { kind: "roll"; player: string; racer: string; value: number; reroll?: boolean; rolling: boolean }
  | { kind: "duel"; a: { racer: string; value: number }; b: { racer: string; value: number }; rolling: boolean }
  | { kind: "power"; racer: string; power: string; text: string; duration?:number }
  | { kind: "twist_card"; racer: string; card: number }
  | { kind: "monster_roll"; value: number; rolling: boolean }
  | { kind: "curse_wand"; player: string; value: number; skipped: Array<{ owner: string; racer: string; status?: "out" | "finished" }>; next?: { owner: string; racer: string }; rolling: boolean }
  | { kind: "finish"; racer: string; place: number; text: string }
  | { kind: "start"; race: number; track: string; text: string; finale?: boolean }
  | { kind: "note"; racer: string; text: string }
  | { kind: "count"; n: number }
  | { kind: "stalled" }
  | { kind: "stats"; race: number; rows: RacerStat[] }
  | { kind: "podium"; race: number; places: Array<{ racer: string; owner: string; place: number; points: number }> }
  | { kind: "champion"; winners: string[]; totals: Array<{ player: string; total: number }> }) & {duration?:number};

/** 一场比赛里每名选手的数据（从比赛记录的 fx 统计，只用于展示） */
export interface RacerStat {
  racer: string;
  owner: string;
  /** 往前走的总格数（主移动 + 技能 + 箭头 + 向前传送） */
  forward: number;
  /** 被往后打退 / 后退的总格数 */
  back: number;
  trips: number;
  powers: number;
}
export function raceStats(log: LogEntry[], race: number, owners: Map<string, string>): RacerStat[] {
  const m = new Map<string, RacerStat>();
  const get = (racer: string) => {
    let s = m.get(racer);
    if (!s) m.set(racer, (s = { racer, owner: owners.get(racer) ?? "", forward: 0, back: 0, trips: 0, powers: 0 }));
    return s;
  };
  for (const r of owners.keys()) get(r);
  let reversed = false;
  for (const e of log) {
    if (e.race !== race || !e.fx) continue;
    const fx = e.fx;
    if (fx.kind === "direction") { reversed = fx.reversed; continue; }
    if (fx.kind === "move" || fx.kind === "warp") {
      const d = (fx.to - fx.from) * (reversed ? -1 : 1);
      for (const r of fx.kind === "move" ? fx.racers : [fx.racer]) {
        if (d > 0) get(r).forward += d;
        else get(r).back += -d;
      }
    } else if (fx.kind === "trip") get(fx.racer).trips++;
    else if (fx.kind === "power") get(fx.racer).powers++;
  }
  return [...m.values()];
}

export function raceOwners(log: LogEntry[], race: number, current: Array<{ racer: string; owner: string }>, places: Array<{ racer: string; owner: string }>) {
  const owners = new Map(current.map(t => [t.racer, t.owner] as const));
  for (const e of log) if (e.race === race && e.fx?.kind === "start")
    for (const [racer, owner] of Object.entries(e.fx.owners ?? {})) owners.set(racer, owner);
  for (const p of places) owners.set(p.racer, p.owner);
  return owners;
}

/** 小人头顶飘出的字（「🎲 +5」「箭头 +3」「摔倒！」…） */
export interface Float {
  id: number;
  text: string;
  tone: "roll" | "power" | "good" | "bad" | "info";
}
/** 技能连线：谁的技能影响了谁 */
export interface Link {
  id: number;
  from: string;
  to: string;
}

export interface ShownToken {
  racer: string;
  owner?: string;
  pos: number;
  tripped: boolean;
  out: boolean;
  place: number | null;
  secondWind?: Token["secondWind"];
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export { getSpeed, setSpeed, type Speed } from "./motion-clock.ts";
import { getSpeed, motionMs, reduced } from "./motion-clock.ts";
import {classifyTravel,type TravelCue} from "./travel.ts";

/**
 * 把服务器发来的新记录（带 fx 的条目）依次播放成动画：大骰子、技能弹出、逐格走路……
 * 播放期间棋盘显示「动画里的位置」，播放完再对齐服务器的真实状态。
 * 中途刷新页面不会重播历史，只播放之后新发生的事。
 */
export function usePlayback(view: MAView) {
  const seen = useRef<number | null>(null);
  /** 和 seen 一样，但放在 state 里：更新后会重新渲染（否则「还没播放」的判断会停在旧值，界面卡在「动画播放中」） */
  const [seenLen, setSeenLen] = useState<number | null>(null);
  const queue = useRef<LogEntry[]>([]);
  const running = useRef(false);
  const skip = useRef(false);
  /** 快进：把积压的动画一口气过完，只停在事件卡、领奖台和总冠军 */
  const rush = useRef(false);
  const [backlog, setBacklog] = useState(0);
  /** 正在演的是哪一场：别人已经开始下一场时，我这边先把这一场的颁奖看完 */
  const scene = useRef(view.race);
  if (!running.current) scene.current = view.race;
  else if (view.race && scene.current && view.race.index === scene.current.index && !!view.race.finale === !!scene.current.finale) scene.current = view.race;
  /** 比分跟着演出走，不提前剧透 */
  const sum = (v: MAView) => new Map(v.players.map((p) => [p.id, p.chips.reduce((n, c) => n + c.value, 0)] as const));
  const settled = useRef(sum(view));
  const [scores, setScores] = useState<Map<string, number> | null>(null);
  const wakers = useRef(new Set<() => void>());
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState<Show | null>(null);
  const [moving, setMoving] = useState<string[]>([]);
  const [travel,setTravel]=useState(new Map<string,TravelCue>());
  const [floats, setFloats] = useState<Map<string, Float>>(new Map());
  const [link, setLink] = useState<Link | null>(null);
  /** 被技能命中的特效（摔倒 / 被击退 / 淘汰飞出） */
  const [hit, setHit] = useState<{ id: number; racer: string; kind: "trip" | "knock" | "out"; duration:number } | null>(null);
  /** 棋盘震动：非 0 时震一下（约半秒后归零） */
  const [shake, setShake] = useState(0);
  /** 正在发动技能的选手：棋盘上放大发光 */
  const [spot, setSpot] = useState<string | null>(null);
  /** 正在走的选手要停的格子（棋盘上提前亮起来） */
  const [target, setTarget] = useState<number | null>(null);
  const [raceFx, setRaceFx] = useState<RaceFxCue[]>([]);
  /** 怪物按已播放到的日志位置显示，避免服务器一步结算后在抽卡弹窗前剧透。 */
  const [monsterShown, setMonsterShown] = useState<{ pos: number; finished?: boolean } | null>(view.race?.twist?.monster ?? null);
  /** 正在给本机玩家看的 Twist 事件卡：点「知道了」才消失、才继续播放（每人只关自己的） */
  const [twistShow, setTwistShow] = useState<{ card: number; racer: string } | null>(null);
  /** 已经抽到、但动画还没播到的卡：事件卡按钮里先不显示，免得剧透 */
  const [twistHidden, setTwistHidden] = useState<number[]>([]);
  const twistDone = useRef<(() => void) | null>(null);
  const fxId = useRef(0);
  const [shown, setShown] = useState<Map<string, ShownToken> | null>(null);
  /** 动画里的当前位置；不播放时等于上一段动画结束时（= 当时服务器）的位置 */
  const shownRef = useRef<Map<string, ShownToken> | null>(null);
  const latest = useRef(view);
  latest.current = view;

  const fromRace = (tokens: Token[]) =>
    new Map(
      tokens.map((t) => [t.racer, { racer: t.racer, owner: t.owner, pos: t.pos, tripped: t.tripped, out: t.out, place: t.place, secondWind: t.secondWind }]),
    );

  useEffect(() => {
    const log = view.log;
    if (seen.current === null) {
      seen.current = log.length; // 第一次打开：不重播历史
      setSeenLen(log.length);
      shownRef.current = view.race ? fromRace(view.race.tokens) : null;
      return;
    }
    if (log.length <= seen.current) return;
    const fresh = log.slice(seen.current);
    seen.current = log.length;
    setSeenLen(log.length);
    queue.current.push(...fresh);
    const flipped = fresh.flatMap((e) => (e.fx?.kind === "twist_card" ? [e.fx.card] : []));
    if (flipped.length) setTwistHidden((old) => [...old, ...flipped]);
    if (!running.current) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.log.length]);

  async function run() {
    running.current = true;
    setBusy(true);
    let tally = settled.current;
    setScores(tally);
    const award = (player: string, value: number) => { tally = new Map(tally).set(player, (tally.get(player) ?? 0) + value); setScores(tally); };
    // 先把棋盘「冻结」在动画开始前的位置：骰子转完、真正走的时候才动
    if (shownRef.current) setShown(shownRef.current);
    // 播放起点：上一次播放结束时的位置（或当前比赛开始时）
    let cur = shownRef.current ?? null;
    /** 最近发动技能的选手：之后别人被移动 / 传送 / 绊倒，就从它拉一条线过去 */
    let lastPower: string | null = null;
    let lastPowerKind:string|null=null;
    let currentTrack: string | undefined = latest.current.race?.track;
    let monsterCause = false;
    const emitRaceFx = (kind: RaceFxKind, racer?: string, pos?: number, color?: string, weight = 1) => {
      if (reduced() || skip.current || (getSpeed() === "fast" && ["power", "coins", "trip", "duel", "out"].includes(kind))) return;
      const duration = motionMs(raceFxBaseDuration(kind), weight);
      if (duration <= 0) return;
      const cue: RaceFxCue = { id: ++fxId.current, kind, racer, pos, color, duration };
      setRaceFx(old => {
        if (old.some(x => x.kind === kind && x.racer === racer && x.pos === pos)) return old;
        return [...old, cue].slice(-4);
      });
      setTimeout(() => setRaceFx(old => old.filter(x => x.id !== cue.id)), duration);
    };
    const float = (racer: string, text: string, tone: Float["tone"]) => {
      const f = { id: ++fxId.current, text, tone };
      setFloats((m) => new Map(m).set(racer, f));
      setTimeout(() => setFloats((m) => (m.get(racer)?.id === f.id ? (m.delete(racer), new Map(m)) : m)), motionMs(2600));
    };
    const linkTo = (racer: string) => {
      if (!lastPower || lastPower === racer) return;
      const l = { id: ++fxId.current, from: lastPower, to: racer };
      setLink(l);
      setTimeout(() => setLink((x) => (x?.id === l.id ? null : x)), motionMs(2800));
    };
    const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
    const hitFx = (racer: string, kind: "trip" | "knock" | "out", big = false, weight=1) => {
      const h = { id: ++fxId.current, racer, kind,duration:motionMs(kind==="knock"?620:kind==="out"?900:1000,weight) };
      setHit(h);
      if (big) {
        setShake(h.id);
        setTimeout(() => setShake((x) => (x === h.id ? 0 : x)), motionMs(480));
      }
      // Keep the invisible out pose until the token has been removed (1000ms).
      setTimeout(() => setHit((x) => (x?.id === h.id ? null : x)), motionMs(kind==="trip"?1100:kind==="out"?1200:700,weight));
    };
    while (queue.current.length) {
      const e = queue.current.shift()!;
      setBacklog(queue.current.reduce((n, x) => n + (x.fx ? 1 : 0), 0));
      const fx = e.fx;
      if (!fx) {
        if (/巨口怪物超越|大嘴狼人.*超越/.test(e.text)) monsterCause = true;
        else if (e.text && !e.text.includes("淘汰")) monsterCause = false;
        continue;
      }
      if (fx.kind !== "out" && fx.kind !== "power") monsterCause = false;
      // 点屏幕只跳过「当前这一段」动画；领奖台、总冠军不会被之前的点击连带跳过
      const headline = fx.kind === "podium" || fx.kind === "champion";
      if (headline) rush.current = false;
      skip.current = rush.current;
      /** 这一段有没有弹窗：有的话结束后留一点空档，免得弹窗一个接一个闪 */
      let popped = false;
      const showIt = (v: Show) => {
        popped = true;
        const duration=v.kind==="roll"?(v.rolling?750:1500):v.kind==="duel"?(v.rolling?750:1300):v.kind==="monster_roll"&&v.rolling?750:v.kind==="curse_wand"&&v.rolling?650:v.kind==="finish"?2500:v.kind==="podium"?4800:v.kind==="stats"?6500:v.kind==="champion"?9000:null;
        setShow(duration===null?v:{...v,duration:motionMs(duration,k)});
      };
      // 用户反馈（2026-10-22）：连锁触发太快、眼花缭乱 → 不再因为排队多而加速（只有特别长的连锁才稍快一点）
      const k = reduced() ? 0 : queue.current.length > 30 ? 0.8 : 1;
      const wait = (ms: number, reducedNoticeMs = 0) =>
        (k === 0 && reducedNoticeMs === 0) || skip.current
          ? Promise.resolve()
          : new Promise<void>((res) => {
              const done = () => {
                clearTimeout(id);
                wakers.current.delete(done);
                res();
              };
              const id = setTimeout(done, k === 0 ? reducedNoticeMs : motionMs(ms, k));
              wakers.current.add(done);
            });
      /** 快进（点屏幕跳过 / 积压太多）时不出声 */
      const play = (f: () => void) => {
        if (k > 0.6 && !skip.current) f();
      };
      const setPos = (racer: string, patch: Partial<ShownToken>) => {
        if (!cur) return;
        const t = cur.get(racer);
        if (!t) return;
        cur = new Map(cur);
        cur.set(racer, { ...t, ...patch });
        shownRef.current = cur;
        setShown(cur);
      };
      switch (fx.kind) {
        case "direction":
          break;
        case "control":
          setPos(fx.racer, { owner: fx.owner });
          setPos(fx.target, { owner: fx.targetOwner });
          float(fx.racer, "换手", "info");
          float(fx.target, "换手", "info");
          await wait(900);
          break;
        case "start": {
          currentTrack = fx.track;
          setRaceFx([]);
          setMonsterShown(null);
          const r = (scene.current = latest.current.race);
          cur = r
            ? new Map(
                r.tokens.map((t) => [t.racer, { racer: t.racer, owner: fx.owners?.[t.racer] ?? t.owner, pos: fx.positions?.[t.racer] ?? 0, tripped: false, out: false, place: null, secondWind: undefined }]),
              )
            : null;
          shownRef.current = cur;
          setShown(cur);
          showIt({ kind: "start", race: fx.race, track: fx.track, text: e.text, finale: fx.finale });
          if (fx.finale) emitRaceFx("finale");
          play(sfxFanfare);
          await wait(2600 + 240 * (r?.tokens.length ?? 0));
          skip.current = rush.current;
          // 3、2、1、开跑！
          for (const n of [3, 2, 1, 0]) {
            showIt({ kind: "count", n });
            play(() => sfxCount(n === 0));
            await wait(n === 0 ? 700 : 600);
          }
          break;
        }
        case "roll":
          lastPower = null;
          lastPowerKind=null;
          showIt({ ...fx, rolling: true });
          play(sfxRoll);
          await wait(750);
          showIt({ ...fx, rolling: false });
          play(() => sfxLand(fx.value));
          await wait(1500);
          break;
        case "duel":
          showIt({ ...fx, rolling: true });
          play(sfxRoll);
          await wait(750);
          showIt({ ...fx, rolling: false });
          play(() => sfxLand());
          emitRaceFx("duel", fx.a.racer);
          emitRaceFx("duel", fx.b.racer);
          await wait(1300);
          break;
        case "power":
          if (fx.power === "sw_bite_mark" && e.text.includes("巨口变身")) monsterCause = true;
          emitRaceFx("power", fx.racer, undefined, undefined, k);
          showIt({ kind: "power", racer: fx.racer, power: fx.power, text: e.text, duration:motionMs(2600,k) });
          play(sfxPower);
          lastPower = fx.racer;
          lastPowerKind=fx.power;
          float(fx.racer, `✨${RACER_BY_ID.get(fx.power)?.powerZh ?? "技能"}`, "power");
          setSpot(fx.racer);
          await wait(2600);
          if (fx.power === "sw_bite_mark") {
            setPos(fx.racer, { secondWind: latest.current.race?.tokens.find((t) => t.racer === fx.racer)?.secondWind });
          }
          setSpot(null);
          break;
        case "twist_card":
          emitRaceFx("reveal", fx.racer, 14, undefined, k);
          play(sfxPower);
          setShow(null);
          setTwistShow({ card: fx.card, racer: fx.racer });
          // 不计时：等本机玩家点「知道了」（跳过动画也要看到卡）
          await new Promise<void>((done) => { twistDone.current = done; });
          setTwistHidden((old) => { const i = old.indexOf(fx.card); return i < 0 ? old : [...old.slice(0, i), ...old.slice(i + 1)]; });
          break;
        case "monster_spawn":
          setMonsterShown({ pos: fx.pos });
          await wait(750);
          break;
        case "monster_roll":
          showIt({ ...fx, rolling: true });
          play(sfxRoll);
          await wait(750);
          showIt({ ...fx, rolling: false });
          play(() => sfxLand(fx.value));
          await wait(1400, 1200);
          break;
        case "curse_wand":
          if (!reduced()) {
            showIt({ ...fx, rolling: true });
            play(sfxRoll);
            await wait(650);
          }
          showIt({ ...fx, rolling: false });
          play(() => sfxLand(fx.value));
          await wait(3800, 1800);
          break;
        case "monster_move": {
          const dir = fx.to >= fx.from ? 1 : -1;
          for (let pos = fx.from + dir; dir > 0 ? pos <= fx.to : pos >= fx.to; pos += dir) {
            setMonsterShown({ pos });
            play(sfxStep);
            await wait(380);
          }
          if (fx.finished) setMonsterShown(null);
          break;
        }
        case "move": {
          if (!cur) cur = fromRace(latest.current.race?.tokens ?? []);
          const dir = fx.to >= fx.from ? 1 : -1;
          setMoving(fx.racers);
          setTravel(new Map(fx.racers.map(r=>[r,{id:++fxId.current,kind:classifyTravel(fx),to:fx.to,weight:k}])));
          {
            const d = signed(fx.to - fx.from);
            const why = fx.why ?? "";
            const label = why === "主移动" ? `🎲 ${d}` : why ? `${why} ${d}` : d;
            const tone: Float["tone"] = why === "主移动" ? "roll" : fx.to >= fx.from ? "good" : "bad";
            for (const r of fx.racers) {
              float(r, label, tone);
              linkTo(r);
            }
            // 被技能往后打退：先播「被击退」特效再往回走
            if (fx.to < fx.from && why !== "主移动") {
              for (const r of fx.racers) hitFx(r, "knock", true,k);
              play(sfxOops);
              await wait(700);
            }
          }
          setTarget(fx.to);
          for (let p = fx.from + dir; dir > 0 ? p <= fx.to : p >= fx.to; p += dir) {
            for (const r of fx.racers) setPos(r, { pos: p });
            play(sfxStep);
            await wait(480);
          }
          setMoving([]);
          setTravel(new Map());
          await wait(380);
          setTarget(null);
          break;
        }
        case "warp":
          if (!cur) cur = fromRace(latest.current.race?.tokens ?? []);
          setMoving([fx.racer]);
          setTravel(new Map([[fx.racer,{id:++fxId.current,kind:classifyTravel(fx,lastPower!==fx.racer&&["hypnotist","party_animal","sw_magical_athlete"].includes(lastPowerKind??"")),to:fx.to,weight:k}]]));
          {
            const pair = currentTrack === "whirly-world" && SECOND_WIND_MAPS["whirly-world"].warpPairs.find(([a, b]) =>
              (a === fx.from && b === fx.to) || (b === fx.from && a === fx.to));
            if (pair) emitRaceFx("portal", fx.racer, fx.from, SECOND_WIND_MAPS["whirly-world"].spaces[fx.from].color, k);
          }
          float(fx.racer, `传送 → 第 ${fx.to} 格`, "info");
          linkTo(fx.racer);
          setPos(fx.racer, { pos: fx.to });
          await wait(900);
          if (currentTrack === "whirly-world" && SECOND_WIND_MAPS["whirly-world"].warpPairs.some(([a, b]) =>
            (a === fx.from && b === fx.to) || (b === fx.from && a === fx.to)))
            emitRaceFx("teleport", fx.racer, fx.to, SECOND_WIND_MAPS["whirly-world"].spaces[fx.to].color, k);
          setMoving([]);
          setTravel(new Map());
          break;
        case "trip":
          emitRaceFx("trip", fx.racer, undefined, undefined, k);
          hitFx(fx.racer, "trip", true,k);
          setPos(fx.racer, { tripped: true });
          float(fx.racer, "摔倒！下回合不动", "bad");
          linkTo(fx.racer);
          play(sfxOops);
          await wait(1400);
          break;
        case "out":
          emitRaceFx(monsterCause ? "monster" : "out", fx.racer, undefined, undefined, k);
          float(fx.racer, "淘汰！", "bad");
          linkTo(fx.racer);
          // 先播飞出棋盘的动画，再把它从棋盘上拿掉
          hitFx(fx.racer, "out", true,k);
          play(sfxOops);
          await wait(1000);
          setPos(fx.racer, { out: true });
          play(sfxOops);
          await wait(1600);
          break;
        case "finish":
          if (fx.place <= 2) emitRaceFx(fx.place === 1 ? "gold" : "silver", fx.racer, undefined, undefined, k);
          setPos(fx.racer, { place: fx.place });
          showIt({ kind: "finish", racer: fx.racer, place: fx.place, text: e.text });
          play(sfxFinish);
          await wait(2500);
          break;
        case "chip": {
          award(fx.player, fx.value);
          const tok = [...(cur?.values() ?? [])].find((x) => x.owner === fx.player && !x.out);
          if (tok) float(tok.racer, `★ ${fx.value < 0 ? "" : "+"}${fx.value} 分`, fx.value < 0 ? "bad" : "good");
          if (tok && fx.value > 0) emitRaceFx("coins", tok.racer, undefined, undefined, k);
          await wait(300);
          break;
        }
        case "stalled":
          // 比赛提前结束的原因必须看得到，减少动态效果时也停一下
          showIt({ kind: "stalled" });
          play(sfxOops);
          await wait(3200, 2600);
          break;
        case "podium":
          for (const place of fx.places) if (place.place === 3) emitRaceFx("bronze", place.racer, undefined, undefined, k);
          // 领奖台：3、2、1 依次登台（CSS 里按名次延迟），号角 + 一小段欢呼
          showIt({ kind: "podium", race: fx.race, places: fx.places });
          for (const place of fx.places) if (place.points) award(place.owner, place.points);
          play(() => {
            sfxFanfare();
            setTimeout(() => sfxCheer(2.2), 900);
          });
          await wait(4800);
          {
            // 本场数据榜：跑最远、技能王、倒退王、摔跤王
            const r = scene.current;
            const owners = raceOwners(latest.current.log, fx.race, r && r.index === fx.race ? r.tokens : [], fx.places);
            const rows = raceStats(latest.current.log, fx.race, owners);
            if (rows.length) {
              // The podium tap advances to this page; it must not skip it too.
              skip.current = false;
              showIt({ kind: "stats", race: fx.race, rows });
              await wait(6500);
            }
          }
          break;
        case "champion":
          // 总冠军：大号角 + 长欢呼；画面停留到有人点一下（或 9 秒后）
          showIt({ kind: "champion", winners: fx.winners, totals: fx.totals });
          play(() => {
            sfxFanfare(true);
            setTimeout(() => sfxCheer(5), 700);
          });
          await wait(9000);
          break;
      }
      setShow(null);
      // 用户反馈（2026-10-23）：弹窗太快一个接一个会眼花 → 每个弹窗之后停 0.6 秒再出下一个
      if (popped && queue.current.length && !skip.current && !reduced()) await sleep(motionMs(600));
    }
    // 播放完：对齐服务器的真实状态
    rush.current = false;
    settled.current = sum(latest.current);
    setScores(null);
    setBacklog(0);
    const r = latest.current.race;
    shownRef.current = r ? fromRace(r.tokens) : null;
    setMonsterShown(r?.twist?.monster && !r.twist.monster.finished ? r.twist.monster : null);
    setShown(null);
    setTravel(new Map());
    running.current = false;
    scene.current = latest.current.race;
    setBusy(false);
  }

  // 服务器的新状态刚到、动画还没开始的那一瞬间，也继续显示旧位置（否则会先闪一下终点位置）
  const unplayed = seenLen !== null && view.log.length > seenLen;
  const frozen = shown ?? (running.current || unplayed ? shownRef.current : null);
  return {
    busy: busy || unplayed,
    race: scene.current,
    scores: scores ?? (unplayed ? settled.current : null),
    backlog,
    rush: () => {
      rush.current = skip.current = true;
      [...wakers.current].forEach((f) => f());
    },
    show,
    moving,
    travel,
    shown: frozen,
    monsterShown,
    floats,
    link,
    spot,
    hit,
    shake,
    target,
    raceFx,
    twistShow,
    twistHidden,
    dismissTwist: () => {
      setTwistShow(null);
      const done = twistDone.current;
      twistDone.current = null;
      done?.();
    },
    skip: () => {
      skip.current = true;
      [...wakers.current].forEach((f) => f());
    },
  };
}

export type { Fx };
