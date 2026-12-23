/** 立体赛道：把 playback 给的位置摆到舞台上，安排镜头和落脚、撞击等反馈。规则结果一律来自服务器。 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { racerName, TRACKS } from "../../../../packages/magical-athlete/src/index.ts";
import type { RaceState } from "../../../../packages/magical-athlete/src/types.ts";
import { racerArtId } from "../../../../packages/magical-athlete/src/second-wind-preview.ts";
import { Arena as Stage } from "./arena.ts";
import { BOARD3, paintBoard, propUrl, SCENE } from "./board3.ts";
import { BOARD_W, type Shot } from "./camera3.ts";
import { motionMs } from "./motion-clock.ts";
import type { usePlayback } from "./playback.ts";

type Tok = RaceState["tokens"][number];
type Playback = ReturnType<typeof usePlayback>;
export const tokenUrl = (id: string) => `/assets/magical-athlete/tokens/${id}.webp`;
const PAPER = ["#f04e23", "#ffbd2e", "#5b9bd5", "#4ca145", "#d881b4", "#fff8e8"];

/** 和 table.css 里「赛道在左、操作在右」用同一个条件，竖着拿就一直是竖着看 */
const wideScreen = () => (typeof matchMedia === "undefined" ? null : matchMedia("(min-aspect-ratio: 11/10)"));

/** 同一格里第 k 个人站哪（单位：格）；d 往远处为正，q 往右为正 */
function crowd(k: number, n: number, start: boolean): { q: number; d: number; s: number } {
  if (start) return { q: k % 2 ? 0.17 : -0.17, d: 0.72 - Math.floor(k / 2) * 0.42 - (k % 2) * 0.16, s: n > 4 ? 0.74 : 0.84 };
  if (n <= 1) return { q: 0, d: -0.06, s: 1 };
  if (n === 2) return { q: k ? 0.16 : -0.16, d: k ? -0.12 : 0.08, s: 0.82 };
  if (n <= 4) return { q: k % 2 ? 0.17 : -0.17, d: k < 2 ? 0.14 : -0.17, s: 0.66 };
  return { q: ((k % 3) - 1) * 0.19, d: 0.18 - Math.floor(k / 3) * 0.19, s: 0.54 };
}

export function Arena({ race, pb, colorOf, me, picks, picked, onPawn, spectators, focus, children }: {
  race: RaceState;
  pb: Playback;
  colorOf: (id: string) => string;
  me: string | null;
  /** 轮到我选人时，可以直接点的选手 */
  picks?: string[] | null;
  picked?: string | null;
  onPawn: (racer: string) => void;
  /** 场边看热闹的（没上场的选手） */
  spectators: string[];
  /** 正在决定的选手 */
  focus: string | null;
  children?: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), board = useRef<HTMLCanvasElement>(null), boardEl = useRef<HTMLDivElement>(null), turf = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [tall, setTall] = useState(() => !wideScreen()?.matches);
  const b = BOARD3.get(race.track)!, scene = SCENE[race.track], long = b.long;
  const key = `${race.index}:${race.track}:${race.finale ? 1 : 0}`;

  useLayoutEffect(() => {
    const s = (stage.current = new Stage(root.current!, canvas.current!));
    const read = () => { const e = root.current; if (e) setSize((o) => (o.w === e.clientWidth && o.h === e.clientHeight ? o : { w: e.clientWidth, h: e.clientHeight })); };
    read();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(read);
    ro?.observe(root.current!);
    // 操作区长高（要选人、选项多）时会盖住赛道下沿：告诉镜头让出多少
    const view = root.current!.parentElement, dock = view?.parentElement?.querySelector<HTMLElement>(".mg-dock");
    const over = () => { if (!view || !dock) return; const a = view.getBoundingClientRect(), d = dock.getBoundingClientRect(), px = d.left < a.right - 1 ? Math.max(0, Math.round(a.bottom - d.top)) : 0; s.setCover(px); view.style.setProperty("--cover", px + "px"); };
    const dockRo = typeof ResizeObserver === "undefined" || !dock ? null : new ResizeObserver(over);
    if (dock) dockRo?.observe(dock);
    const mq = wideScreen(), turn = () => { setTall(!mq?.matches); over(); };
    mq?.addEventListener?.("change", turn);
    return () => { ro?.disconnect(); dockRo?.disconnect(); mq?.removeEventListener?.("change", turn); s.destroy(); stage.current = null; };
  }, []);
  useEffect(() => { if (size.w && board.current) void paintBoard(board.current, race.track, tall); }, [race.track, tall, !!size.w]);

  const tokens: Tok[] = pb.shown ? race.tokens.map((t) => ({ ...t, ...(pb.shown!.get(t.racer) ?? {}) })) : race.tokens;
  const groups = new Map<number, string[]>();
  for (const t of tokens) if (!t.out && t.place === null) groups.set(t.pos, [...(groups.get(t.pos) ?? []), t.racer]);
  /** 冲线后的位置会超出最后一格，镜头和落点都按最后一格算 */
  const cell = (pos: number) => b.cells[Math.max(0, Math.min(b.cells.length - 1, pos))];
  const spotOf = (pos: number, k: number, n: number) => {
    const c = cell(pos), o = crowd(k, n, pos === 0);
    return tall ? { x: c.x + o.d, y: c.y + o.q, s: o.s } : { x: c.x + (pos === 0 ? o.d : o.q), y: c.y - (pos === 0 ? o.q : o.d), s: o.s };
  };
  const place = (t: Tok) => {
    if (t.place !== null) { const k = t.place - 1; return { x: b.podium.x + (tall ? 0.16 - k * 0.12 : (k - 0.5) * 0.3), y: b.podium.y + (tall ? (k - 0.5) * 0.44 : 0.1), s: 0.84 }; }
    const g = groups.get(t.pos) ?? [t.racer];
    return spotOf(t.pos, Math.max(0, g.indexOf(t.racer)), g.length);
  };
  const monster = pb.monsterShown && !pb.monsterShown.finished ? pb.monsterShown : null;

  /* ---------- 摆位置（跳步、击退、传送由 playback 的节奏决定） ---------- */
  const before = useRef<{ key: string; pos: Map<string, number>; w: number; h: number; tall: boolean }>({ key: "", pos: new Map(), w: 0, h: 0, tall: true });
  useLayoutEffect(() => {
    const s = stage.current, r = root.current;
    if (!s || !r || !size.w) return;
    s.resize(size.w, size.h, tall, tall ? { top: size.h * 0.2, bottom: 16 } : { top: Math.min(120, size.h * 0.2), bottom: 18 });
    const old = before.current, fresh = old.key !== key || old.w !== size.w || old.h !== size.h || old.tall !== tall;
    const node = (k: string) => r.querySelector<HTMLElement>(`[data-piece="${k}"]`);
    const seen = new Set<string>();
    for (const t of tokens) {
      const el = node(t.racer); if (!el) continue;
      const p = place(t), was = old.pos.get(t.racer), moved = was !== undefined && was !== t.pos, cue = pb.travel?.get(t.racer);
      seen.add(t.racer);
      const kind = moved && cue ? cue.kind : "drag", ms = fresh ? 0 : moved && !cue ? 0 : motionMs(kind === "warp" ? 880 : moved ? 410 : 320, cue?.weight ?? 1);
      s.put(t.racer, el, p.x, p.y, p.s, { kind, ms, hop: moved && kind !== "drag" && kind !== "warp" ? 0.32 : t.place !== null && ms ? 0.5 : 0 });
      if (moved && ms && kind !== "warp") setTimeout(() => { const at = stage.current?.at(t.racer); if (at) stage.current?.dust(at, cue?.to === t.pos ? 6 : 4); }, ms * 0.84);
    }
    r.querySelectorAll<HTMLElement>("[data-prop]").forEach((el) => { const k = "prop:" + el.dataset.piece; seen.add(k); s.put(k, el, +el.dataset.x!, +el.dataset.y!, 1, { back: true }); });
    if (monster) { const el = node("monster"), c = cell(monster.pos); if (el) { seen.add("monster"); s.put("monster", el, c.x + (tall ? 0.12 : 0), c.y, 1.1, { kind: "forward", ms: fresh ? 0 : motionMs(330), hop: 0.2 }); } }
    const stack = new Map<number, number>();
    pb.floats.forEach((_, id) => { const el = node("float:" + id), t = tokens.find((x) => x.racer === id); if (!el || !t) return; const p = place(t), up = stack.get(t.pos) ?? 0; stack.set(t.pos, up + 1); seen.add("float:" + id); s.put("float:" + id, el, p.x, p.y, p.s, { label: true, lift: (t.owner === me ? 1.4 : 1.12) + up * 0.36, ms: fresh ? 0 : motionMs(300) }); });
    for (const k of [...s.pieces.keys()]) if (!seen.has(k)) s.drop(k);
    before.current = { key, pos: new Map(tokens.map((t) => [t.racer, t.pos])), w: size.w, h: size.h, tall };
  });

  /* ---------- 镜头 ---------- */
  const show = pb.show?.kind;
  const alive = tokens.filter((t) => !t.out && t.place === null);
  const actor = pb.moving[0] ?? pb.spot ?? (pb.show && "racer" in pb.show ? pb.show.racer : null) ?? (pb.busy ? null : focus);
  const at = tokens.find((t) => t.racer === actor && !t.out);
  const xs = alive.map((t) => cell(t.pos).x), minX = Math.min(...xs, long), maxX = Math.max(...xs, 0);
  let shot: Shot;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  if (tall) {
    const whole: Shot = { lo: -0.25, hi: long + 0.1, mid: 1.5, wide: 3.35 };
    if (show === "start") shot = whole;
    else if (show === "count") shot = { lo: -0.2, hi: 3.7, mid: 1.05, wide: 2.75 };
    else if (show === "finish" || (at && at.place !== null)) shot = { lo: -0.25, hi: 3.2, mid: 1.5, wide: 3 };
    else if (at && (pb.busy || pb.moving.length)) { const x = cell(at.pos).x, y = cell(at.pos).y, lo = clamp(x - 1.7, -0.25, long - 4.1); shot = { lo, hi: lo + 4.7, mid: 1.5 + (y - 1.5) * 0.4, wide: 2.75 }; }
    else if (xs.length) { const lo = clamp(minX - 1.1, -0.25, long - 5.2); shot = { lo, hi: Math.max(lo + 5.4, Math.min(long + 0.1, maxX + 1.6)), mid: 1.5, wide: 3.35 }; }
    else shot = whole;
  } else {
    const whole: Shot = { lo: -0.12, hi: 3.1, mid: long / 2, wide: long + 0.35 };
    if (at && (pb.moving.length || pb.spot) && show !== "start") { const wide = Math.min(long, 6.4); shot = { lo: clamp(BOARD_W - cell(at.pos).y - 1.3, -0.12, 0.6), hi: 3.1, mid: clamp(cell(at.pos).x, wide / 2 - 0.2, long - wide / 2 + 0.2), wide }; }
    else shot = whole;
  }
  // 两段演出之间没有主角时，镜头停在原处，不来回拉远拉近
  const held = useRef<{ key: string; shot: Shot } | null>(null);
  if (pb.busy && !at && !["start", "count", "finish"].includes(show ?? "") && held.current?.key === key + tall) shot = held.current.shot;
  held.current = { key: key + tall, shot };
  const shotKey = JSON.stringify([shot, tall, size.w, size.h]);
  const opened = useRef("");
  useLayoutEffect(() => {
    const s = stage.current; if (!s || !size.w) return;
    const cut = opened.current !== key + tall; opened.current = key + tall;
    s.look(shot, cut ? 0 : motionMs(show === "count" ? 1100 : pb.moving.length ? 620 : 760));
  }, [shotKey, key]);
  useLayoutEffect(() => {
    const s = stage.current; if (!s || !size.w) return;
    const a = long / 1000, step = 1.2;
    s.setPlanes([{ el: turf.current!, x: tall ? -step * 2 : -step * 6, y: tall ? -step * 6 : -step * 4, a: 0.02 }, { el: boardEl.current!, x: 0, y: 0, a }]);
  }, [size.w, size.h, tall, race.track]);

  /* ---------- 反馈 ---------- */
  const fired = useRef(new Set<number>());
  const colorOfRacer = (id: string) => colorOf(tokens.find((t) => t.racer === id)?.owner ?? "");
  useEffect(() => {
    const s = stage.current; if (!s) return;
    for (const c of pb.raceFx) {
      if (fired.current.has(c.id)) continue; fired.current.add(c.id);
      const p = c.racer ? s.at(c.racer) : { x: size.w / 2, y: size.h / 2, s: 90, d: 1 }; if (!p) continue;
      const mid = { x: p.x, y: p.y - p.s * 0.45 };
      if (c.kind === "power") { s.ring(p, p.s * 0.8, colorOfRacer(c.racer!)); s.ring(p, p.s * 0.5, "#ffbd2e"); }
      else if (c.kind === "portal" || c.kind === "teleport") { s.ring(p, p.s * 0.7, c.color ?? "#d881b4"); s.ring(p, p.s * 0.45, "#fff8e8"); }
      else if (c.kind === "coins") s.confetti(mid, ["#ffbd2e", "#fff3c4"], 14, 200);
      else if (c.kind === "gold") { s.confetti(mid, PAPER, 60, 380); s.confetti({ x: size.w * 0.12, y: size.h }, PAPER, 30, 520, 160); s.confetti({ x: size.w * 0.88, y: size.h }, PAPER, 30, 520, 160); }
      else if (c.kind === "silver") s.confetti(mid, PAPER, 40, 320);
      else if (c.kind === "duel") s.pow(mid, p.s * 0.6, "#ffbd2e");
      else if (c.kind === "reveal" || c.kind === "finale") s.confetti(mid, PAPER, 26, 300);
    }
  }, [pb.raceFx]);
  const lastHit = useRef(0);
  useEffect(() => {
    const h = pb.hit, s = stage.current; if (!h || !s || lastHit.current === h.id) return; lastHit.current = h.id;
    const p = s.at(h.racer); if (!p) return;
    // 摔倒要看得见人倒下去：小爆花放在头侧，脚下起灰
    if (h.kind === "trip") { s.pow({ x: p.x + p.s * 0.42, y: p.y - p.s * 0.62 }, p.s * 0.3, "#f04e23", 9); setTimeout(() => { const q = stage.current?.at(h.racer); if (q) stage.current?.dust({ ...q, x: q.x + q.s * 0.3 }, 8); }, motionMs(260)); }
    else s.pow({ x: p.x, y: p.y - p.s * 0.5 }, p.s * (h.kind === "out" ? 0.8 : 0.5), h.kind === "knock" ? "#f7a823" : "#f04e23"); s.shake(h.kind === "out" ? 420 : 280);
  }, [pb.hit]);
  const lastLink = useRef(0);
  useEffect(() => {
    const l = pb.link, s = stage.current; if (!l || !s || lastLink.current === l.id) return; lastLink.current = l.id;
    const p = s.at(l.from), q = s.at(l.to); if (p && q) s.bolt({ x: p.x, y: p.y - p.s * 0.6 }, { x: q.x, y: q.y - q.s * 0.7 }, colorOfRacer(l.from));
  }, [pb.link]);

  const drag = useRef<{ id: number; y: number; x: number; on: boolean } | null>(null);
  const crowdline = useMemo(() => spectators.slice(0, tall ? 9 : 14), [spectators.join(), tall]);
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div ref={root} className={"mg-arena" + (tall ? " tall" : " wide") + (show === "finish" ? " cheering" : "") + (picks ? " picking" : "")} data-testid="ma-arena" style={{ background: scene.turf[0] }}
      role="group" aria-label={`${TRACKS[race.track].zh}，第 ${race.index + 1} 场${race.twist?.reversed ? "，镜像方向，向第 0 格前进" : ""}`}
      onPointerDown={(e) => { drag.current = { id: e.pointerId, y: e.clientY, x: e.clientX, on: false }; }}
      onPointerMove={(e) => { const d = drag.current; if (!d || d.id !== e.pointerId || !tall) return; const dy = e.clientY - d.y; if (!d.on && Math.abs(dy) < 14) return; d.on = true; stage.current?.drag(dy); }}
      onPointerUp={() => { if (drag.current?.on) stage.current?.release(); setTimeout(() => (drag.current = null)); }}
      onPointerCancel={() => { if (drag.current?.on) stage.current?.release(); drag.current = null; }}>
      <div ref={turf} className="mg-turf" aria-hidden="true" style={{ "--t1": scene.turf[0], "--t2": scene.turf[1] } as React.CSSProperties} />
      <div ref={boardEl} className="mg-board" aria-hidden="true" style={{ height: (1000 * BOARD_W) / long }}>
        <canvas ref={board} />
        {pb.target !== null && b.cells[pb.target] && <i className="mg-aim" style={{ left: pct(b.cells[pb.target].x - b.cells[pb.target].w / 2, long), top: pct(b.cells[pb.target].y - b.cells[pb.target].h / 2, BOARD_W), width: pct(b.cells[pb.target].w, long), height: pct(b.cells[pb.target].h, BOARD_W) }} />}
        {race.twist?.chips?.map((c) => b.cells[c] && <i key={c} className="mg-coin" style={{ left: pct(b.cells[c].x, long), top: pct(b.cells[c].y, BOARD_W) }}>1</i>)}
      </div>
      {tall && <div data-prop data-piece="sign" data-x={long + 0.95} data-y={1.5} className="mg-prop" aria-hidden="true"><img src={propUrl(race.track, "sign")} alt="" style={{ height: scene.sign * 100 }} /></div>}
      {tall && scene.props.map((p, i) => <div key={race.track + i} data-prop data-piece={p.k + i} data-x={p.x * long} data-y={p.y * BOARD_W} className="mg-prop" aria-hidden="true"><img src={propUrl(race.track, p.k)} alt="" style={{ height: p.h * 100 }} /></div>)}
      {!tall && scene.props.filter((p) => p.k === "a" || p.k === "b").map((p, i) => <div key={race.track + "w" + p.k} data-prop data-piece={"w" + p.k} data-x={i ? long * 0.1 : long * 0.93} data-y={-0.75} className="mg-prop" aria-hidden="true"><img src={propUrl(race.track, p.k)} alt="" style={{ height: p.h * 150 }} /></div>)}
      {crowdline.map((id, i) => { const n = crowdline.length, at = tall ? { x: long + 0.42 + (i % 2) * 0.12, y: 1.5 + (i - (n - 1) / 2) * 0.52 } : { x: long * 0.24 + (i + 0.5) * ((long * 0.72) / n), y: -0.32 - (i % 2) * 0.1 }; return <div key={"s" + id} data-prop data-piece={"s" + i} data-x={at.x} data-y={at.y} className="mg-prop fan" style={{ "--i": i } as React.CSSProperties} aria-hidden="true"><img src={tokenUrl(id)} alt="" style={{ height: tall ? 66 : 84 }} /></div>; })}
      {monster && <div data-piece="monster" className="mg-tok monster" role="img" aria-label={`巨口怪物，第 ${monster.pos} 格`}><span className="mg-body"><img src={tokenUrl("sw_bite_mark_were")} alt="" /></span></div>}
      {tokens.map((t) => {
        const can = picks?.includes(t.racer), mine = t.owner === me, hit = pb.hit?.racer === t.racer ? pb.hit : null;
        return (
          <div key={t.racer} data-piece={t.racer} data-ma-racer={t.racer} hidden={t.out && !hit} className={["mg-tok", mine && "mine", t.tripped && "tripped", pb.moving.includes(t.racer) && "walking", pb.spot === t.racer && "spot", !pb.busy && focus === t.racer && "turn", hit && "hit-" + hit.kind, can && "can", picks && !can && "cannot", picked === t.racer && "picked"].filter(Boolean).join(" ")}
            style={{ "--pc": colorOf(t.owner), "--ms": hit ? `${hit.duration}ms` : undefined } as React.CSSProperties}>
            <span className="mg-ring" />
            <button type="button" className="mg-body" aria-label={`${racerName(t.racer)}${t.place ? `，第 ${t.place} 名` : `，第 ${t.pos} 格`}${t.tripped ? "，摔倒" : ""}`} onClick={() => { if (!drag.current?.on) onPawn(t.racer); }}><img src={tokenUrl(racerArtId(t))} alt="" draggable={false} /></button>
            {race.hogs?.some((h) => h.rider === t.racer) && <span className="mg-hog">野猪</span>}
            {t.tripped && <span className="mg-stars" aria-hidden="true"><i /><i /><i /></span>}
            {mine && <span className="mg-me">我</span>}
          </div>
        );
      })}
      <canvas ref={canvas} className="mg-fx" aria-hidden="true" />
      {[...pb.floats].map(([id, f]) => <div key={"float" + id} data-piece={"float:" + id} className="mg-label" aria-hidden="true"><span key={f.id} className={"mg-float " + f.tone}>{f.text.replace(/^[🎲✨★]\s*/u, "")}</span></div>)}
      {children}
    </div>
  );
}
