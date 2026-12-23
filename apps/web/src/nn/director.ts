/**
 * 演出调度：服务器发来新局面时，先按公开记录里的事件一段一段演完，再把画面切到新局面。
 * 倒计时始终跟服务器走；演出落后太多会自动加快，切到后台或开了减少动态就直接显示结果。
 */
import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { CARDS, KIND_NAME, STAGES, cardName, type House, type NNEvent, type NNView, type NoteInfo } from "../../../../packages/night-ninja/src/index.ts";
import { LIGHT, Stagehand, calm } from "./fx.ts";
import { cue, thump } from "./sfx.ts";

export const STAGE_ART: Record<string, string> = { spy: "spy", mystic: "mystic", trickster: "troublemaker", blind: "blind", shinobi: "shinobi" };
export const STAGE_HINT: Record<string, string> = {
  spy: "偷看一名玩家的流派牌",
  mystic: "偷看流派牌，再瞥见他一张手牌",
  trickster: "换牌、盗墓、揭穿、交易、偷窃、审判",
  blind: "不看身份，直接击杀",
  shinobi: "先看身份，再决定要不要下杀手",
};
const RINGS: Record<string, string[]> = {
  spy: ["#1d1405", "#6d4a08", "#b67d12", "#ecb535"], mystic: ["#1f0d04", "#7a3209", "#c25a12", "#f59332"], trickster: ["#1e0504", "#74130d", "#b8261b", "#ee5443"],
  blind: ["#120819", "#43205f", "#7a3fa8", "#bd84ea"], shinobi: ["#050820", "#141d75", "#2c3ac4", "#6d7dff"], dusk: ["#0c0914", "#241c47", "#43378a", "#8274dd"],
};
export interface Peek { id: number; why: string; items: NoteInfo[] }
export interface Direct { view: NNView; busy: boolean; hidden: ReadonlySet<string>; peek: Peek | null; closePeek: () => void; opening: House | null }
const NONE: ReadonlySet<string> = new Set();
const nameAt = (v: NNView, i: number) => (i === v.me ? "你" : `${i + 1}号 ${v.players[i].name.replace(/^🤖/, "")}`);

/** 演完一个公开事件后画面应有的样子 */
function apply(v: NNView, e: NNEvent): NNView {
  const edit = (i: number, p: Partial<NNView["players"][number]>) => ({ ...v, players: v.players.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  switch (e.t) {
    case "play": {
      const w = edit(e.seat, { played: [...v.players[e.seat].played, e.card] });
      return e.seat === v.me ? { ...w, hand: w.hand.filter((c) => c !== e.card) } : w;
    }
    case "kill": return edit(e.seat, { alive: false });
    case "reveal": return { ...edit(e.seat, { house: e.house }), ...(e.seat === v.me ? { myHouse: e.house, myDoubt: false } : {}) };
    case "steal": return { ...v, players: v.players.map((q, k) => ({ ...q, tokenCount: q.tokenCount + (k === e.seat ? 1 : k === e.to ? -1 : 0) })) };
    default: return v;
  }
}

export function useDirector(latest: NNView, refs: { root: RefObject<HTMLElement | null>; layer: RefObject<HTMLElement | null>; canvas: RefObject<HTMLCanvasElement | null> }): Direct {
  const [view, setView] = useState(latest);
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState<ReadonlySet<string>>(NONE);
  const [peek, setPeek] = useState<Peek | null>(null);
  const [opening, setOpening] = useState<House | null>(null);
  const cur = useRef(latest), goal = useRef(latest), running = useRef(false), alive = useRef(true);
  const hand = useRef<Stagehand | null>(null);
  const release = useRef<(() => void) | null>(null);
  goal.current = latest;

  const show = (v: NNView) => { cur.current = v; if (alive.current) flushSync(() => setView(v)); };
  const hide = (s: ReadonlySet<string>) => { if (alive.current) flushSync(() => setHidden(s)); };
  const closePeek = () => { release.current?.(); };

  /** 私密情报翻给自己看：点一下收起，不点几秒后自动收起 */
  const reveal = async (items: NoteInfo[]) => {
    if (!alive.current || !items.length) return;
    cue("flip", 0.35);
    setPeek({ id: Date.now(), why: items[0].why, items });
    await new Promise<void>((r) => { const t = setTimeout(r, 6000); release.current = () => { clearTimeout(t); r(); }; });
    release.current = null;
    if (alive.current) setPeek(null);
  };

  const enterStage = async (h: Stagehand, stage: number) => {
    const k = STAGES[stage];
    if (!k) return;
    cue("stage");
    const done = await h.scene(`/assets/night-ninja/${STAGE_ART[k]}.webp`, RINGS[k], KIND_NAME[k], STAGE_HINT[k]);
    show({ ...cur.current, phase: "NIGHT", stage, offer: null, draftStep: null, pending: null, playable: [], queue: [] });
    done?.();
  };
  const deal = async (h: Stagehand, v: NNView) => {
    const c = h.center(), from = { ...c, w: 40, h: 56 };
    await Promise.all(v.players.map((_, i) => { cue("fly", i * 0.05); const s = h.seat(i); return h.flyBack(from, { ...s, w: 30, h: 42 }, { dur: 380, delay: i * 50, fade: true, w0: 40 }); }));
    if (!alive.current) return;
    cue("flip", 0.4);
    setOpening(v.myHouse);
    await h.wait(1750);
    if (alive.current) setOpening(null);
  };
  /** 轮抽：剩下的牌传给下一位 */
  const pass = async (h: Stagehand, v: NNView, toDiscard: boolean) => {
    const n = v.players.length, c = h.center();
    cue("fly"); cue("fly", 0.12);
    await Promise.all(v.players.flatMap((_, i) => { const a = h.seat(i), b = toDiscard ? c : h.seat((i + 1) % n); return [0, ...(toDiscard ? [] : [1])].map((k) => h.flyBack(a, { x: b.x + k * 7, y: b.y, w: 28, h: 39 }, { dur: 560, delay: k * 70 + i * 22, w0: 28, arc: 26, spin: 200, fade: true })); }));
  };

  const perform = async (h: Stagehand, goalView: NNView) => {
    const start = cur.current;
    const first = goalView.logTotal - goalView.log.length;
    const evs = goalView.log.filter((_, i) => first + i >= start.logTotal).map((l) => l.ev).filter((e): e is NNEvent => !!e);
    const nFirst = goalView.noteTotal - goalView.notes.length;
    let infos = goalView.notes.filter((_, i) => nFirst + i >= start.noteTotal).map((n) => n.info).filter((x): x is NoteInfo => !!x);
    if (evs.length > 18 || goalView.logTotal - start.logTotal > 40) return; // 落后太多（刚回到页面）：直接看结果
    h.rate = evs.length > 9 ? 0.55 : 1;
    const me = goalView.me;
    if (start.phase === "DRAFT" && goalView.phase === "DRAFT" && start.round === goalView.round && start.draftStep === 1 && goalView.draftStep === 2) await pass(h, start, false);
    for (let i = 0; i < evs.length && alive.current; i++) {
      const e = evs[i], v = cur.current;
      switch (e.t) {
        case "round":
          show({ ...goalView, picked: null });
          await deal(h, goalView);
          break;
        case "nightfall":
          await pass(h, v, true);
          cue("night");
          show({ ...v, phase: "NIGHT", stage: null, offer: null, picked: null, draftStep: null, hand: goalView.hand.length >= 2 || !goalView.players[me].played.length ? goalView.hand : [...goalView.hand, ...goalView.players[me].played] });
          break;
        case "play": {
          const st = STAGES.indexOf(CARDS[e.card].kind);
          if (!e.dug && st >= 0 && st !== cur.current.stage) await enterStage(h, st);
          const batch = [e];
          while (!e.dug && st >= 0 && evs[i + 1]?.t === "play" && CARDS[(evs[i + 1] as typeof e).card].kind === CARDS[e.card].kind) batch.push(evs[++i] as typeof e);
          const from = batch.map((b) => (b.seat === me ? { ...h.tray(), w: 56, h: 76 } : h.seat(b.seat)));
          flushSync(() => { setHidden(new Set(batch.map((b) => `${b.seat}:${b.card}`))); cur.current = batch.reduce(apply, cur.current); setView(cur.current); });
          await Promise.all(batch.map((b, k) => { cue("fly", k * 0.16); cue("land", k * 0.16 + 0.42); const to = h.card(b.card, b.seat); return h.flyCard(b.card, from[k], to, { delay: k * 160, dur: 520 }).then(() => { h.shreds({ x: to.x, y: to.y + to.h / 2 }, ["#1a1420", "#3a3046"], 7, 110); }); }));
          hide(NONE);
          const c = CARDS[e.card].kind;
          if (c === "monk") { const s = h.seat(e.seat); cue("mirror"); h.ring(s, 90, "#ffffff", 800, 7); h.ring(s, 60, "#b9b2ff", 620, 5); h.banner("还施僧", "刀锋倒转", "blue", 1200); await h.wait(950); }
          else if (c === "martyr") { const s = h.seat(e.seat); cue("mirror"); h.shreds(s, ["#f3dc9b", "#ffffff", "#c9a24a"], 34, 210, "petal"); h.banner("殉道者", "以命换一枚荣誉标记", "gold", 1300); await h.star(h.center(), e.seat === me ? h.tray() : s, { dur: 900 }); }
          else if (c === "mastermind") { cue("clash"); h.shreds(h.center(), ["#d9b867", "#fff2c9", "#6d6a8e"], 40, 300); h.banner("首脑", `${nameAt(v, e.seat)} 活到了最后`, "gold", 1700); await h.wait(1500); }
          else await h.wait(260);
          break;
        }
        case "look": {
          const src = h.card(e.card, e.seat), color = LIGHT[CARDS[e.card].kind] ?? LIGHT.gold;
          cue("beam");
          for (const t of e.to) {
            if (t === me && e.seat !== me) { h.beam(src, h.tray(), color); h.tag(t, e.what === "house" ? "被看了流派" : "被看了标记", "red"); }
            else h.beam(src, h.seat(t), color);
            if (e.seat !== me && t !== me) h.tag(t, e.what === "house" ? "被看了流派" : "被看了标记", "dim");
          }
          await h.wait(e.seat === me ? 520 : 1000);
          if (e.seat === me) {
            const mine = infos.filter((x) => e.to.includes(x.to) && (x.house || x.token || x.card !== undefined));
            infos = infos.filter((x) => !mine.includes(x));
            const p = goalView.pending;
            // 上忍、捣蛋鬼、百变者紧接着就要做决定，牌直接翻在决定画面里
            if (!(p?.mine && (p.type === "SHAPESHIFT" || p.type === "TROUBLE" || p.type === "SHINOBI"))) {
              show({ ...cur.current, pending: null, seen: goalView.seen });
              await reveal(mine);
            }
          }
          break;
        }
        case "aim": {
          const s = e.to === me ? h.tray() : h.seat(e.to);
          cue("aim"); h.aimAt(h.card(e.card, e.seat), s);
          await h.wait(900);
          break;
        }
        case "spare": h.tag(e.to, "被放过", "gold"); await h.wait(800); break;
        case "reveal": cue("flip", 0.2); await h.revealHouse(e.seat, e.house); show(apply(cur.current, e)); h.ring(h.seat(e.seat), 60, LIGHT[e.house.side], 500, 4); break;
        case "kill": {
          const s = h.seat(e.seat), hitMe = e.seat === me, self = e.how === "monk";
          cue("draw");
          if (!self) await h.cutIn(e.card, nameAt(v, e.by), nameAt(v, e.seat));
          cue("slash");
          h.blade(s, Math.max(s.w, 130) * 1.15, -0.42, self ? "#a79dff" : "#ff3b45");
          await h.wait(110);
          h.shake(hitMe ? 10 : 6);
          thump(hitMe ? [40, 40, 90] : 30);
          h.splitSeat(e.seat);
          show(apply(cur.current, e));
          h.shreds(s, ["#0b080e", "#2a1218", "#c2222c", "#ff5560"], 34, 300);
          cue("fall", 0.15);
          if (hitMe) { h.blade({ x: h.root.clientWidth / 2, y: h.root.clientHeight / 2 }, h.root.clientHeight * 0.7, -0.9, "#ff3b45", 620); h.banner("你倒下了", "还能继续说话、出主意；本派赢了你照样得分", "red", 2100); await h.wait(2000); }
          else await h.wait(980);
          break;
        }
        case "steal": cue("star"); await h.star(e.to === me ? h.tray() : h.seat(e.to), e.seat === me ? h.tray() : h.seat(e.seat), { dur: 820 }); cue("coin"); show(apply(cur.current, e)); { const got = infos.find((x) => x.to === me && x.token && x.why === "窃贼"); if (e.seat === me && got) { infos = infos.filter((x) => x !== got); await reveal([got]); } } break;
        case "trade": { cue("star"); const a = e.seat === me ? h.tray() : h.seat(e.seat), b = e.to === me ? h.tray() : h.seat(e.to); await Promise.all([h.star(a, b), h.star(b, a, { delay: 90 })]); cue("coin"); break; }
        case "dig": cue("lift"); await h.flyBack({ ...h.center(), w: 50, h: 70 }, { ...(e.seat === me ? h.tray() : h.seat(e.seat)), w: 34, h: 48 }, { dur: 560, fade: true, w0: 60 }); break;
        case "fizzle": h.tag(e.seat, cardName(e.card) + "失效", "dim"); await h.wait(650); break;
        case "result": await h.wait(350); break;
      }
    }
    if (alive.current && goalView.phase === "NIGHT" && goalView.stage !== null && goalView.stage < 5 && cur.current.stage !== goalView.stage) await enterStage(h, goalView.stage);
  };

  const run = async () => {
    if (running.current) return;
    running.current = true;
    await Promise.resolve(); // 离开 React 的 effect 阶段，后面的 flushSync 才会立刻生效
    try {
      while (alive.current && cur.current !== goal.current) {
        const g = goal.current, h = hand.current;
        const quiet = g.logTotal === cur.current.logTotal && g.stage === cur.current.stage && g.draftStep === cur.current.draftStep;
        if (h && !quiet && !document.hidden && !calm()) { setBusy(true); try { await perform(h, g); } catch (e) { console.warn("忍者之夜演出出错，直接显示结果", e); hide(NONE); } }
        if (alive.current) show(g);
      }
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    if (refs.root.current && refs.layer.current && refs.canvas.current) hand.current = new Stagehand(refs.root.current, refs.layer.current, refs.canvas.current);
    const v = goal.current, h = hand.current;
    // 刚开局：发牌并翻开自己的流派牌
    if (h && v.phase === "DRAFT" && v.draftStep === 1 && v.picked === null && v.round === 1 && !calm() && !document.hidden) {
      running.current = true; setBusy(true);
      void deal(h, v).catch(() => {}).then(() => { running.current = false; if (alive.current) { setOpening(null); setBusy(false); void run(); } });
    }
    return () => { alive.current = false; release.current?.(); hand.current?.destroy(); hand.current = null; };
  }, []);
  useEffect(() => { if (latest !== cur.current) void run(); }, [latest]);
  return { view, busy: busy && view !== latest, hidden, peek, closePeek, opening };
}
