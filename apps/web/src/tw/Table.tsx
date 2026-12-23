/** 双胞胎的牌桌：顶栏、各人名牌、配对。揭晓在 Reveal.tsx，结算在 Score.tsx。 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { RollingNumber, useTurnAlert } from "../feel/index.ts";
import { Fx } from "../dd/fx.ts";
import type { TWSnapshot } from "../../../../packages/shared/src/tw-protocol.ts";
import { PAIRS, ROUNDS, appleOf } from "../../../../packages/twins/src/index.ts";
import { Face, Pic, YARN, Yarn, Zoom, applyOps, art, calm, css, pack, slotList, tieOps, useBox, useTileGesture, useYarnColors, yarnPath, type Op, type Room, type View } from "./parts.tsx";
import { useReveal, Reveal } from "./Reveal.tsx";
import { Final, RoundEnd } from "./Score.tsx";
import { RulesText } from "./Twins.tsx";
import { buzz, cue } from "./sfx.ts";

/** 倒计时：一圈慢慢收短的毛线 */
export function Countdown({ deadline, offset, total, grace = 0, urgent }: { deadline: number | null; offset: number; total: number; grace?: number; urgent?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  const left = deadline ? Math.max(0, Math.ceil((deadline - grace - now - offset) / 1000)) : 0;
  useEffect(() => { if (urgent && deadline && left > 0 && left <= 10) { cue("tick"); if (left <= 3) buzz(8); } }, [left]);
  if (!deadline) return null;
  return (
    <span className={"tw-timer" + (left <= 10 ? " low" : "")} role="timer" aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle className="arc" cx="18" cy="18" r="15" pathLength={100} strokeDasharray={`${Math.min(100, (left / total) * 100)} 100`} /></svg>
      <b>{left}</b>
    </span>
  );
}

const TITLE: Record<View["phase"], string> = { PAIRING: "系成五对", REVEAL: "揭晓", ROUND_END: "本轮结算", FINISHED: "颁奖" };

export function Table({ room, s, v }: { room: Room; s: TWSnapshot; v: View }) {
  const me = s.mySeat!, host = s.hostId === s.players[me]?.id;
  const key = v.round + ":" + v.phase, boot = useRef({ key, shown: v.revealIndex });
  const live = !calm() && key !== boot.current.key; // 刷新回来的那一步不重演
  const rev = useReveal(v, !calm() && (live || v.revealIndex !== boot.current.shown), me);
  const [menu, setMenu] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null), fx = useRef<Fx | null>(null), topRef = useRef<HTMLElement>(null);
  useEffect(() => { fx.current = canvas.current && new Fx(canvas.current); return () => fx.current?.stop(); }, []);
  const { turnFlash } = useTurnAlert(v.phase === "PAIRING" && !v.submitted[me] && !s.waitingImages, { bannerRef: topRef });
  const before = useRef(v.submitted);
  useEffect(() => {
    const old = before.current; before.current = v.submitted;
    if (v.phase === "PAIRING" && v.submitted.some((x, i) => x && !old[i] && i !== me)) cue("done");
  }, [v.submitted.join()]);
  const final = v.phase === "FINISHED", lamp = v.phase === "REVEAL" || final;
  const totals = v.phase === "REVEAL" ? v.totals.map((x, i) => x - rev.hold[i]) : v.totals;
  const names = v.players.map((p, i) => (i === me ? "我" : p.name));
  return (
    <main className={"tw-app tw-game phase-" + v.phase.toLowerCase()}>
      <div className={"tw-wool" + (lamp ? " lamp" : "")} aria-hidden="true" />
      <header ref={topRef} className={"tw-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="tw-back" href="/">‹ 大厅</a>
        <div className="tw-round"><b>{final ? "最终结算" : `第 ${v.round} 轮`}</b><span>{final ? `共 ${ROUNDS} 轮` : TITLE[v.phase]}</span></div>
        {v.phase === "PAIRING" && <Countdown deadline={s.deadline} offset={room.offset.current} total={90} grace={1500} urgent={!v.submitted[me]} />}
        <button type="button" className="tw-chip-btn" onClick={() => setMenu(true)}>菜单</button>
      </header>
      {!final && (
        <ol className={"tw-people" + (names.length > 4 ? " two" : "")} style={css({ "--n": names.length > 4 ? Math.ceil(names.length / 2) : names.length })} aria-label="分数">
          {v.players.map((p, i) => {
            const done = v.phase === "PAIRING" ? v.submitted[i] : v.phase === "ROUND_END" && v.nextReady.includes(i);
            return (
              <li key={i} data-seat={i} className={(i === me ? "me " : "") + (done ? "done " : "") + (rev.gain[i] ? "gain" : "")}>
                <span className="tw-pface"><Face i={i} name={p.name} />{done && <i className="tw-check" aria-label={v.phase === "PAIRING" ? "已提交" : "看完了"} />}</span>
                <span className="tw-pname">{names[i]}</span>
                <b><RollingNumber value={totals[i]} /></b>
                {!!rev.gain[i] && <em key={v.revealIndex} className="tw-plus">+{rev.gain[i]}</em>}
              </li>
            );
          })}
        </ol>
      )}
      {v.phase === "PAIRING" && <Pairing key={v.round} room={room} v={v} me={me} names={names} waiting={!!s.waitingImages} live={live || v.round === 1} fx={fx} />}
      {v.phase === "REVEAL" && <Reveal room={room} v={v} me={me} host={host} names={names} rev={rev} fx={fx} />}
      {v.phase === "ROUND_END" && <RoundEnd key={v.round} room={room} v={v} me={me} s={s} names={names} />}
      {final && <Final room={room} v={v} me={me} host={host} names={names} live={live} fx={fx} />}
      <canvas ref={canvas} className="tw-fx" aria-hidden="true" />
      <div className="tw-sheet" hidden={!menu} role="dialog" aria-label="菜单" onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
        <div className="tw-sheet-body">
          <div className="tw-row"><h2>菜单</h2><button type="button" className="tw-secondary small" onClick={() => setMenu(false)}>关闭菜单</button></div>
          <div className="tw-sheet-acts"><SoundButton /><span className="tw-acts" /></div>
          <h3>怎么玩</h3>
          <RulesText />
        </div>
      </div>
    </main>
  );
}
function SoundButton() {
  const [on, set] = useState(soundOn());
  return <button type="button" className="tw-chip-btn" aria-pressed={on} onClick={() => { setSoundOn(!on); set(!on); }}>{on ? "关掉音效" : "打开音效"}</button>;
}

/* ---------- 配对 ---------- */
function Pairing({ room, v, me, names, waiting, live, fx }: { room: Room; v: View; me: number; names: string[]; waiting: boolean; live: boolean; fx: React.RefObject<Fx | null> }) {
  const done = v.submitted[me];
  const [ops, setOps] = useState<Op[]>([]), [sending, setSending] = useState(false);
  const draft = applyOps(v.myDraft, ops), color = useYarnColors(draft), apple = appleOf(draft);
  const [pick, setPick] = useState<number | null>(null), [keep, setKeep] = useState<number | null>(null), [zoom, setZoom] = useState<number | null>(null);
  const [aim, setAim] = useState<number | null>(null), [fresh, setFresh] = useState("");
  const [ref, box] = useBox<HTMLDivElement>();
  const grid = useRef<HTMLDivElement>(null), rope = useRef<SVGGElement>(null), appleRef = useRef<HTMLButtonElement>(null);
  const latest = useRef(draft); latest.current = draft;

  // 图片都到齐再告诉服务器开始计时
  const [settled, setSettled] = useState<string[]>([]), told = useRef(false);
  const mark = useCallback((id: string) => setSettled((x) => (x.includes(id) ? x : [...x, id])), []);
  const loaded = settled.length >= v.slots.length;
  useEffect(() => { if (loaded && !told.current) { told.current = true; void room.act({ type: "IMAGES_READY" }); } }, [loaded]);

  // 操作先在本机生效，再一个一个发出去
  const queue = useRef<Promise<unknown>>(Promise.resolve()), serial = useRef(0);
  const send = (list: ReturnType<typeof tieOps>) => {
    const mine = list.map((o) => ({ ...o, n: ++serial.current }) as Op);
    setOps((x) => [...x, ...mine]);
    for (const o of mine) queue.current = queue.current.then(async () => {
      const { n, ...action } = o;
      await room.act(action);
      setOps((x) => x.filter((y) => y.n !== n));
    });
  };
  const tie = (a: number, b: number) => {
    const list = tieOps(latest.current, a, b), last = list[list.length - 1];
    setPick(null);
    if (!list.length) return;
    if (keep === a || keep === b) setKeep(null);
    send(list);
    if (last.type !== "PAIR") return cue("untie");
    const n = applyOps(latest.current, list.map((o) => ({ ...o, n: 0 }) as Op)).length;
    cue("tie", n - 1); buzz([8, 30, 14]); setFresh([Math.min(a, b), Math.max(a, b)].join());
    const at = (i: number) => fx.current?.at(grid.current?.querySelector(`[data-slot="${i}"]`) ?? null);
    for (const p of [at(a), at(b)]) if (p) fx.current?.burst("dust", p.x, p.y, { count: 8, colors: [YARN[color.next], "#f6ecd6"], speed: 110, size: 4, life: 360, width: p.w * 0.7, height: p.h * 0.7 });
    if (n === PAIRS) setTimeout(() => cue("apple"), 260);
  };
  const untie = (slot: number) => { send([{ type: "UNPAIR", slot }]); setPick(null); cue("untie"); buzz(8); };
  const tap = (i: number) => {
    if (done || sending) return setZoom(i);
    if (pick !== null && pick !== i) return tie(pick, i);
    if (pick === i) { cue("page"); return setPick(null); }
    if (color.of(i) !== undefined) return untie(i);
    if (keep === i) setKeep(null);
    cue("pick"); buzz(6); setPick(i);
  };

  // 毛线：拉的时候跟着手指走，电脑上选中一张后跟着鼠标走
  const centre = (i: number) => { const g = grid.current!.getBoundingClientRect(), r = grid.current!.querySelector(`[data-slot="${i}"]`)!.getBoundingClientRect(); return [r.left - g.left + r.width / 2, r.top - g.top + r.height / 2]; };
  const pull = (i: number | null, x = 0, y = 0, over: number | null = null) => {
    const el = rope.current;
    if (!el || !grid.current) return;
    el.style.display = i === null ? "none" : "";
    if (i === null) return;
    const g = grid.current.getBoundingClientRect(), [ax, ay] = centre(i), [bx, by] = over !== null && over !== i ? centre(over) : [x - g.left, y - g.top], d = yarnPath(ax, ay, bx, by);
    el.style.setProperty("--pc", YARN[color.of(i) ?? color.next]);
    el.querySelectorAll("path").forEach((p) => p.setAttribute("d", d));
  };
  const free = !done && !sending;
  const bind = useTileGesture({
    onTap: tap,
    onHold: (i) => { buzz(12); cue("page"); setZoom(i); },
    canPull: () => free,
    onPull: (i, x, y, over) => { if (pick !== i) { setPick(i); cue("pick"); } const t = over === i ? null : over; if (t !== aim) { setAim(t); if (t !== null) buzz(5); } pull(i, x, y, t); },
    onDrop: (i, over) => { pull(null); setAim(null); if (over !== null && over !== i) tie(i, over); else { setPick(null); cue("page"); } },
  });
  useEffect(() => { if (pick === null) pull(null); }, [pick]);
  useEffect(() => { if (done) { setPick(null); setAim(null); pull(null); } }, [done]);

  // 烂苹果：从篮子里拖到想留的那张上，只是给自己做个记号
  const mark1 = (i: number) => { if (color.of(i) !== undefined) send([{ type: "UNPAIR", slot: i }]); setKeep(i); setPick(null); cue("apple"); buzz(12); };
  const appleGesture = useTileGesture({
    onTap: () => { if (pick !== null) mark1(pick); else if (keep !== null) { setKeep(null); cue("page"); } },
    onHold: () => {}, canPull: () => free && apple === null,
    onPull: (_, x, y, over) => { const b = appleRef.current, r = b?.getBoundingClientRect(); if (b && r) { b.style.setProperty("--ax", x - r.left - r.width / 2 + "px"); b.style.setProperty("--ay", y - r.top - r.height / 2 + "px"); b.classList.add("drag"); } if (over !== aim) setAim(over); },
    onDrop: (_, over) => { const b = appleRef.current; b?.classList.remove("drag"); b?.style.removeProperty("--ax"); b?.style.removeProperty("--ay"); setAim(null); if (over !== null) mark1(over); },
  })(0);
  const rotten = apple ?? keep;

  // 排版：11 张图加一只篮子，正好 12 格
  const gap = box.w > 700 ? 14 : 9, fit = pack(12, box.w, box.h, gap, 1, 230);
  const [, redraw] = useState(0);
  useLayoutEffect(() => redraw((x) => x + 1), [box.w, box.h]);
  const place = (i: number) => { const c = i % fit.cols, r = Math.floor(i / fit.cols); return [c * (fit.w + gap) + fit.w / 2, r * (fit.w + gap) + fit.w / 2]; };
  const [dealing, setDealing] = useState(live); // 发完就摘掉，不然拆开一对时这张会重新发一遍
  useEffect(() => {
    if (!live || calm() || !box.w) return setDealing(false);
    cue("turn");
    const ts = slotList.map((i) => setTimeout(() => cue("deal"), 700 + i * 65));
    ts.push(setTimeout(() => setDealing(false), 1900));
    return () => ts.forEach(clearTimeout);
  }, [box.w > 0]);

  const submit = async () => {
    setSending(true); setPick(null); cue("commit"); buzz([12, 40, 20]);
    await queue.current;
    await room.act({ type: "SUBMIT" });
    setSending(false);
  };
  const rest = names.filter((_, i) => !v.submitted[i]), left = PAIRS - draft.length;
  const hint = !loaded ? `图片还在路上（${settled.length}/${v.slots.length}）` : waiting ? "等大家的图片都到齐，再开始计时"
    : done ? `已经锁定，还差 ${rest.length > 3 ? `${rest.slice(0, 2).join("、")} 等 ${rest.length} 人` : rest.join("、")}`
    : pick !== null ? (draft.length === PAIRS ? "点另一张，和它换搭档" : "再点一张，把它们系在一起")
    : !left ? "剩下那张就是烂苹果，满意就提交" : draft.length ? "点系好的图能拆开，长按看大图" : "点两张，或者从一张拉到另一张";
  return (
    <section className="tw-stage tw-pairing">
      <div className="tw-main">
        <p className={"tw-hint" + (pick !== null ? " live" : "")} role="status">{hint}</p>
        <div ref={ref} className="tw-fit">
          <div ref={grid} className={"tw-grid" + (done ? " locked" : "") + (dealing ? " deal" : "")} style={css({ "--cell": fit.w + "px", "--gap": gap + "px", "--cols": fit.cols })}
            onPointerMove={(e) => { if (e.pointerType === "mouse" && !e.buttons && pick !== null) { const o = (e.target as Element).closest<HTMLElement>("[data-slot]")?.dataset.slot; pull(pick, e.clientX, e.clientY, o === undefined || Number(o) === pick ? null : Number(o)); } }}>
            <svg className="tw-ropes" aria-hidden="true">
              {draft.map((p) => { const c = color.of(p[0])!, k = [Math.min(...p), Math.max(...p)].join(); return <Yarn key={k} d={yarnPath(...(place(p[0]) as [number, number]), ...(place(p[1]) as [number, number]), 0.08)} color={YARN[c]} className="tied" />; })}
            </svg>
            {v.slots.map((id, i) => {
              const c = color.of(i);
              return (
                <button key={id} type="button" data-slot={i} aria-pressed={pick === i} aria-label={`第 ${i + 1} 张${c !== undefined ? "，已经系好" : rotten === i ? "，烂苹果" : ""}`}
                  className={"tw-tile" + (c !== undefined ? " tied" : "") + (pick === i ? " picked" : "") + (aim === i ? " aim" : "") + (rotten === i ? " rotten" : "")}
                  style={css({ "--pc": YARN[c ?? color.next], "--d": i, "--tilt": ((i * 37) % 5) * 0.5 - 1 + "deg" })} {...bind(i)}>
                  <Pic id={id} eager onSettled={mark} />
                  <b className="tw-num">{i + 1}</b>
                  {c !== undefined && <img key={c} className="tw-ball" src={art("ball" + c)} alt="" />}
                  {rotten === i && <img className="tw-rot" src={art("apple")} alt="" />}
                </button>
              );
            })}
            <button ref={appleRef} type="button" className={"tw-basket" + (rotten === null ? "" : " out")} disabled={done} aria-label="烂苹果篮子" {...appleGesture}>
              <img src={art("basket")} alt="" /><img className="tw-basket-apple" src={art("apple")} alt="" />
              <span>{apple !== null ? "烂苹果有了" : keep !== null ? "点我收回苹果" : "想留哪张？拖苹果"}</span>
            </button>
            <svg className="tw-ropes top" aria-hidden="true">
              <g ref={rope} className="tw-yarn" style={{ display: "none" }}><path className="sh" /><path className="ln" /><path className="tw" /></g>
              {fresh && draft.some((p) => [Math.min(...p), Math.max(...p)].join() === fresh) && (() => { const [a, b] = fresh.split(",").map(Number); return <Yarn key={fresh} d={yarnPath(...(place(a) as [number, number]), ...(place(b) as [number, number]), 0.08)} color={YARN[color.of(a)!]} className="fresh" />; })()}
            </svg>
          </div>
        </div>
      </div>
      <div className="tw-dock">
        <div className="tw-chips">
          {YARN.map((y, c) => {
            const p = color.pairAt(c);
            return (
              <button key={c} type="button" className={"tw-chip" + (p ? " on" : "")} style={css({ "--pc": y })} disabled={!p || !free} aria-label={p ? `拆开第 ${p[0] + 1} 张和第 ${p[1] + 1} 张` : "还没用的毛线"} onClick={() => p && untie(p[0])}>
                {p ? p.map((x) => <Pic key={x} id={v.slots[x]} />) : <img src={art("ball" + c)} alt="" />}
              </button>
            );
          })}
        </div>
        <button className={"tw-primary" + (done ? " done" : !left && !sending ? " ready" : "")} disabled={done || !!left || sending} onClick={submit}>
          {sending ? "提交中…" : done ? "已经锁定" : left ? `还要系 ${left} 对` : "就这么配，提交"}
        </button>
      </div>
      {dealing && !calm() && <div className="tw-sash" aria-hidden="true"><b>第 {v.round} 轮</b><span>{v.round === ROUNDS ? "最后一轮，系成五对" : "11 张图，系成五对"}</span></div>}
      {zoom !== null && <Zoom ids={v.slots} at={zoom} onAt={setZoom} onClose={() => setZoom(null)} />}
    </section>
  );
}
