import { useLayoutEffect, useRef, type CSSProperties, type PointerEvent as PE } from "react";
import { A, Pic } from "./bits.tsx";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

/** 齿轮怎么咬：84 齿太阳轮、六个 21 齿行星轮、126 齿外圈。先算好每个行星轮错开多少，齿才对得上缝。 */
const SUN = 84, PLANET = 21, OUTER = 126, turn = 80;
const planets = Array.from({ length: 6 }, (_, i) => { const at = 90 + i * 60; return { at, phase: at + 180 + 360 / PLANET * (at / (360 / SUN) - .5) }; });
const outerPhase = (() => { const p = planets[0], x = (p.at - p.phase) / (360 / PLANET) - .5; return p.at - x * (360 / OUTER); })();
const u = (n: number) => `calc(var(--u) * ${n})`;
const disc = (r: number, z = 0): CSSProperties => ({ left: u(-r), top: u(-r), width: u(r * 2), height: u(r * 2), ...(z ? { transform: `translateZ(${u(z)})` } : {}) });
const spin = (deg: number, secs: number, back = false): CSSProperties => ({ "--from": deg + "deg", "--to": deg + (back ? -360 : 360) + "deg", animationDuration: secs + "s" }) as CSSProperties;
/** 开钟用的图先悄悄下好、解好码，到那一刻才不会一块一块冒出来 */
const kept: HTMLImageElement[] = [];
export function warmUp(art: string) {
  const names = ["sky-dawn", "case", "outer", "planet", "sun", "well", "hub", "hoop1", "hoop2", "hoop3", "orb-moon", "orb-earth", "orb-sun", "art-" + art, ...[0, 1, 2, 3, 4, 5].flatMap(i => ["tile" + i, "back" + i])];
  for (const n of names) { const src = `${A}${n}.webp`; if (kept.some(x => x.dataset.n === n)) continue; const x = new Image(); x.dataset.n = n; x.src = src; x.decode?.().catch(() => { /* 下不动也不影响玩，到时候再下 */ }); kept.push(x); }
}
const SPRING = "cubic-bezier(.3,1.35,.5,1)";

/** 打开的钟。open：六片时段像花瓣一样翻开，露出星空、齿轮和浑天仪，一直走着。
 *  jam：想打开，走到出错的那一格卡住，全部扣回去。start 是从哪一格开始开，stop 是卡在哪一格。 */
export function Works({ art, mode, start, stop, rot, onDone, still, grow = 1 }: { /** 打开时可以比合着时大多少，牌收走以后地方就空出来了 */ grow?: number; art: string; /** 表盘转了几格，钟心的画跟着转 */ rot: number; mode: "open" | "jam"; start: number; stop: number; onDone: () => void; /** 刷新回来直接看开好的样子 */ still?: boolean }) {
  const root = useRef<HTMLDivElement>(null), done = useRef(onDone); done.current = onDone;
  const speed = useRef(1), grab = useRef<{ x: number; y: number; far: number } | null>(null), tilt = useRef<HTMLDivElement>(null);
  // 直接按打开后的大小画，合着的时候缩小着放；反过来放大会糊
  const size = mode === "open" ? grow : 1, big = { "--u": `calc(var(--D) / 2.16 * ${size})` } as CSSProperties;
  useLayoutEffect(() => {
    const el = root.current!, timers: number[] = [], all: Animation[] = [], $ = (q: string) => Array.from(el.querySelectorAll<HTMLElement>(q)), later = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)); };
    const run = (n: HTMLElement | undefined, f: Keyframe[], ms: number, delay = 0, easing = "cubic-bezier(.3,.7,.3,1)") => { if (!n) return; const a = n.animate(f, { duration: ms, delay, easing, fill: "both" }); all.push(a); return a; };
    const quick = calm() || still, gears = $(".tt-gear"), order = Array.from({ length: 6 }, (_, i) => (start + i) % 6), leaf = (i: number) => el.querySelector<HTMLElement>(`[data-leaf="${i}"]`)!, end = () => done.current();
    let raf = 0; const pace = (list: [number, number][]) => { const t0 = performance.now(), go = () => { const t = performance.now() - t0; let v = list.at(-1)![1]; for (let i = 1; i < list.length; i++) if (t < list[i][0]) { const [a, x] = list[i - 1], [b, y] = list[i], k = (t - a) / (b - a); v = x + (y - x) * k * k * (3 - 2 * k); break; } for (const g of gears) for (const a of g.getAnimations()) a.playbackRate = v; speed.current = v; if (t < list.at(-1)![0]) raf = requestAnimationFrame(go); }; go(); };
    if (mode === "open") {
      const ms = quick ? 1 : 0;
      // 一、指针倒着绕两圈上紧发条，表盘跟着抖
      if (!quick) {
        cue("wind"); const hand = (d: number) => `translateZ(calc(var(--u) * .08)) rotate(${start * 60 + d}deg)`; run($(".tt-key")[0], [{ transform: hand(0) }, { transform: hand(-40), offset: .14, easing: "cubic-bezier(.6,0,.7,.3)" }, { transform: hand(720) }], 1150, 0, "ease-in-out"); run($(".tt-key")[0], [{ opacity: 1 }, { opacity: 0 }], 200, 1150);
        run($(".tt-rig")[0], Array.from({ length: 12 }, (_, i) => ({ transform: `translate(${i % 2 ? 1 : -1}px,${i % 3 - 1}px) scale(${1 + i * .002})` })).concat([{ transform: "none" }]), 700, 480, "linear");
      }
      const T = quick ? 0 : 1180;
      // 二、钟心的画裂成六片，旋着退进圈里
      later(T, () => { if (!quick) cue("lock"); });
      $(".tt-blade").forEach((b, i) => { const a = (i * 60 + 30) * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a); run(b, [{ transform: "none" }, { transform: `translate(${dx * 5}%,${dy * 5}%)`, offset: .22 }, { transform: `translate(${dx * 58}%,${dy * 58}%) rotate(42deg)` }], ms || 900, T, "cubic-bezier(.5,.05,.2,1)"); });
      run($(".tt-iris-ring")[0], [{ transform: `translateZ(${2}px)` }, { transform: "translateZ(2px) rotate(30deg)" }], ms || 900, T, SPRING);
      // 三、六片时段一片接一片翻到外面
      order.forEach((i, k) => {
        const n = leaf(i), at = T + (quick ? 0 : 420 + k * 170); if (!quick) later(at + 60, () => cue(`note${k}` as "note0"));
        run(n, [{ transform: "none" }, { transform: "translateZ(calc(var(--u) * .16)) rotateX(-9deg)", offset: .18, easing: "cubic-bezier(.45,.05,.4,1)" }, { transform: "translateZ(calc(var(--u) * .10)) rotateX(-191deg)", offset: .8, easing: "ease-out" }, { transform: "translateZ(calc(var(--u) * .10)) rotateX(-176deg)", offset: .9 }, { transform: "translateZ(calc(var(--u) * .10)) rotateX(-180deg)" }], ms || 1050, at, "linear");
        const f = n.querySelector<HTMLElement>(".tt-shade")!; run(f, [{ opacity: 0 }, { opacity: .55, offset: .45 }, { opacity: 0 }], ms || 1050, at, "linear");
        const g = el.querySelector<HTMLElement>(`[data-cast="${i}"]`)!; run(g, [{ opacity: 0, transform: "scaleY(.2)" }, { opacity: 0, offset: .35, transform: "scaleY(.3)" }, { opacity: 1, transform: "none" }], ms || 1050, at, "linear");
      });
      // 四、浑天仪从盘底升上来
      const L = T + (quick ? 0 : 700); later(L, () => { if (!quick) cue("rise"); });
      run($(".tt-orrery")[0], [{ transform: "translateZ(0) scale(.12)", opacity: 0 }, { opacity: 1, offset: .15 }, { transform: "translateZ(calc(var(--u) * .34)) scale(1)", opacity: 1 }], ms || 1500, L, "cubic-bezier(.2,1.15,.4,1)");
      pace(quick ? [[0, 1]] : [[0, 0], [T, 0], [T + 1100, 5], [T + 2300, 6], [T + 4200, 1]]);
      // 五、整面钟仰起来慢慢晃；金色的星屑
      run($(".tt-sway")[0], [{ transform: `scale(${1 / size})` }, { transform: `translateY(-8px) rotateX(30deg) rotateY(-14deg) scale(${(1 + (grow - 1) * .55) / size})`, offset: .5 }, { transform: `translateY(-14px) rotateX(17deg) rotateY(5deg) scale(1.02)`, offset: .82 }, { transform: `translateY(-14px) rotateX(17deg) rotateY(0deg)` }], ms || 3000, T + (quick ? 0 : 500), "ease-in-out"); $(".tt-sway")[0].style.transform = `scale(${1 / size})`;
      if (!quick) $(".tt-star").forEach((s, i) => { const a = Math.random() * 6.28, d = 60 + Math.random() * 90, x = Math.cos(a) * d, y = Math.sin(a) * d; run(s, [{ transform: `translate(${x * .5}%,${y * .5}%) scale(0)`, opacity: 1 }, { transform: `translate(${x * 8}%,${y * 8 - 160}%) scale(1) rotate(${Math.random() * 300 - 150}deg)`, opacity: 1, offset: .45 }, { transform: `translate(${x * 10.5}%,${y * 10.5 + 420}%) scale(.8) rotate(${Math.random() * 500 - 250}deg)`, opacity: 0 }], 1500 + Math.random() * 900, T + 1500 + i % 6 * 50, "cubic-bezier(.2,.6,.5,1)"); });
      later(T + (quick ? 0 : 1650), () => { if (!quick) cue("open"); }); later(T + (quick ? 0 : 2300), end);
    } else {
      const n = stop < 0 ? 6 : order.indexOf(stop), lift = -34, fall = 520 + Math.min(n, 5) * 130 + 520; if (quick) { later(0, end); return () => timers.forEach(clearTimeout); }
      cue("grind"); pace([[0, 0], [400, 2.6], [fall - 420, 1.6], [fall - 360, 0]]);
      order.forEach((i, k) => {
        const l = leaf(i), at = 420 + k * 130, stuck = k === n, open = k < n; if (!open && !stuck) return; const hold = fall - at;
        run(l, stuck ? [{ transform: "none" }, ...[-6, -1, -8, -2, -7, 0].map(d => ({ transform: `rotateX(${d}deg)` }))] : [{ transform: "none" }, { transform: `translateZ(calc(var(--u) * .05)) rotateX(${lift}deg)`, offset: 300 / (hold + 260) }, { transform: `translateZ(calc(var(--u) * .05)) rotateX(${lift + 3}deg)`, offset: hold / (hold + 260), easing: "cubic-bezier(.7,0,.9,.6)" }, { transform: "none" }], stuck ? 420 : hold + 260, at, stuck ? "linear" : "ease-out"); if (open) later(at, () => cue("tick")); if (stuck) later(at, () => cue("jam"));
      });
      later(fall + 200, () => cue("slam")); run($(".tt-rig")[0], [{ transform: "none" }, { transform: "translateY(5px)" }, { transform: "translateY(-3px)" }, { transform: "none" }], 260, fall + 240); later(fall + 620, end);
    }
    return () => { cancelAnimationFrame(raf); timers.forEach(clearTimeout); all.forEach(a => a.cancel()); };
  }, []);
  // 打开以后可以用手指拨着看：钟跟着手歪，齿轮越拨越快，松手慢慢回来
  const rate = (v: number) => { speed.current = v; for (const g of root.current?.querySelectorAll(".tt-gear") ?? []) for (const a of g.getAnimations()) a.playbackRate = v; };
  const down = (e: PE<HTMLElement>) => { grab.current = { x: e.clientX, y: e.clientY, far: 0 }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: PE<HTMLElement>) => {
    const g = grab.current, t = tilt.current; if (!g || !t) return; const dx = e.clientX - g.x, dy = e.clientY - g.y, cap = (n: number) => Math.max(-24, Math.min(24, n)); t.dataset.held = ""; t.style.transform = `rotateX(${cap(-dy / 5)}deg) rotateY(${cap(dx / 5)}deg)`;
    g.far += Math.hypot(e.movementX, e.movementY); if (g.far > 34) { g.far = 0; cue("tick"); } rate(Math.min(7, speed.current + Math.hypot(e.movementX, e.movementY) * .06));
  };
  const up = () => { if (!grab.current) return; grab.current = null; if (tilt.current) { delete tilt.current.dataset.held; tilt.current.style.transform = ""; } const slow = () => { if (!root.current || grab.current) return; rate(Math.max(1, speed.current * .965)); if (speed.current > 1) requestAnimationFrame(slow); }; slow(); };
  return <div className="tt-works" data-mode={mode} ref={root} aria-hidden="true"><i className="tt-floor"/><div className="tt-tilt" ref={tilt} style={big}><div className="tt-sway"><div className="tt-rig">
    <Pic n="case" className="tt-abs" style={disc(1.08)}/>
    <i className="tt-abs tt-under" style={disc(.915)}/>
    <span className="tt-abs" style={disc(.97, .01)}><Pic n="outer" className="tt-gear" style={spin(-outerPhase, turn * 1.5, true)}/></span>
    {planets.map(p => { const a = p.at * Math.PI / 180, x = .75 * Math.cos(a), y = -.75 * Math.sin(a); return <span key={p.at} className="tt-abs tt-planet" style={{ left: u(x - .18), top: u(y - .18), width: u(.36), height: u(.36) }}><i/><Pic n="planet" className="tt-gear" style={spin(-p.phase, turn / 4, true)}/></span>; })}
    <span className="tt-abs" style={disc(.68, .012)}><Pic n="sun" className="tt-gear" style={spin(0, turn)}/></span>
    <Pic n="well" className="tt-abs" style={disc(.56, .015)}/>
    <div className="tt-abs tt-iris" style={{ ...disc(.545), transform: `translateZ(${u(.02)}) rotate(${rot * 60}deg)` }}>{Array.from({ length: 6 }, (_, i) => <span className="tt-blade" key={i} style={{ clipPath: wedge(i) }}><Pic n={"art-" + art}/></span>)}</div>
    <Pic n="hub" className="tt-abs tt-iris-ring" style={disc(.65)}/>
    {mode === "open" && <div className="tt-abs tt-orrery" style={disc(.54)}>
      <span className="tt-hoop h1"><Pic n="hoop1"/></span><span className="tt-hoop h2"><Pic n="hoop2"/></span><span className="tt-hoop h3"><Pic n="hoop3"/></span>
      <span className="tt-orbit o1"><Pic n="orb-moon"/></span><span className="tt-orbit o2"><Pic n="orb-earth"/></span><Pic n="orb-sun" className="tt-core"/></div>}
    {Array.from({ length: 6 }, (_, i) => <div key={i} className="tt-abs tt-arm" style={{ transform: `rotate(${i * 60}deg) translateZ(${u(.03)})` }}><i className="tt-cast" data-cast={i}/><div className="tt-leaf" data-leaf={i}><Pic n={"tile" + i} className="f"/><Pic n={"back" + i} className="b"/><i className="tt-shade"/></div></div>)}
    {mode === "open" && !still && <Pic n="hand" className="tt-hand main tt-key"/>}
    </div></div></div>
    {mode === "open" && Array.from({ length: 26 }, (_, i) => <svg key={i} className="tt-star" data-c={i % 3} viewBox="0 0 20 20"><path d="M10 0 12.600 7.400 20 10 12.600 12.600 10 20 7.400 12.600 0 10 7.400 7.400z"/></svg>)}
    {mode === "open" && <i className="tt-abs tt-grab" style={{ ...big, ...disc(1.2) }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}/>}
  </div>;
}
function wedge(i: number) { const p = (a: number, r: number) => `${50 + r * Math.sin(a * Math.PI / 180)}% ${50 - r * Math.cos(a * Math.PI / 180)}%`; return `polygon(50% 50%, ${[0, 15, 30, 45, 60].map(d => p(i * 60 + d, 53)).join(", ")})`; }
