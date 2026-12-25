import { useEffect, useRef, useState } from "react";
import { A, Pic } from "./bits.tsx";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

const W = 640, H = 800, COLS = 5, EACH = 20, FRAMES = 40, SPIN = 1050, OPEN = 1750, WHEEL = 240;
type Shots = { shut: HTMLImageElement; wheel: HTMLImageElement; open: HTMLImageElement[] };
const load = (n: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => void (i.decode ? i.decode().then(() => ok(i), () => ok(i)) : ok(i)); i.onerror = () => no(new Error(n)); i.src = A + n + ".webp"; });
let shots: Promise<Shots> | undefined;
/** 开门那段画面有一兆多，开局以后趁空先下好 */
export const loadVault = () => shots ??= Promise.all(["shut", "wheel", "vault1", "vault2"].map(load)).then(([shut, wheel, ...open]) => ({ shut, wheel, open }), e => { shots = undefined; throw e; });
const ease = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 画第 ms 毫秒的样子：先转转盘，再开门，镜头一直慢慢往里推 */
function paint(g: CanvasRenderingContext2D, s: Shots, ms: number) {
  const z = 1 + .15 * ease((ms - 700) / 2900), f = ease((ms - SPIN - 60) / OPEN) * (FRAMES - 1), i = Math.floor(f), frame = (k: number) => g.drawImage(s.open[Math.floor(k / EACH)], k % EACH % COLS * W, Math.floor(k % EACH / COLS) * H, W, H, -W / 2, -H / 2, W, H);
  g.setTransform(z, 0, 0, z, W / 2, H / 2); g.globalAlpha = 1;
  if (ms < SPIN) { const spin = SPIN - 130; g.drawImage(s.shut, -W / 2, -H / 2, W, H); g.save(); g.rotate(ease(ms / spin) * Math.PI * 2.4); g.drawImage(s.wheel, -WHEEL / 2, -WHEEL / 2, WHEEL, WHEEL); g.restore(); if (ms > spin) { g.globalAlpha = (ms - spin) / 130; frame(0); } }
  else { frame(i); if (f > i) { g.globalAlpha = f - i; frame(Math.min(FRAMES - 1, i + 1)); } }
}

/** 一场结束：得手是转盘转、金库门打开；失手是警铃响、红灯扫过来。点一下就跳过 */
export function Finale({ kind, big, sub, done }: { kind: "win" | "lose" | "quiet"; big: string; sub: string; done: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), [out, setOut] = useState(false), [say, setSay] = useState(kind !== "win"), end = useRef(done); end.current = done;
  useEffect(() => {
    let id = 0, off = false; const timers: ReturnType<typeof setTimeout>[] = [], at = (ms: number, f: () => void) => { timers.push(setTimeout(() => { if (!off) f(); }, ms)); };
    const leave = (ms: number) => { at(ms, () => setOut(true)); at(ms + 380, () => end.current()); };
    if (kind !== "win") { cue(kind === "lose" ? "alarm" : "slam"); leave(calm() ? 1600 : kind === "lose" ? 3000 : 2100); }
    else void loadVault().then(all => {
      if (off) return; const g = canvas.current?.getContext("2d"); if (!g) return; const t0 = performance.now();
      if (calm()) { paint(g, all, 9999); setSay(true); cue("open"); leave(2200); return; }
      paint(g, all, 0); cue("wheel"); at(SPIN, () => cue("open")); at(SPIN + 1050, () => { setSay(true); cue("gold"); });
      const go = () => { if (off) return; const ms = performance.now() - t0; paint(g, all, ms); if (ms < 3700) id = requestAnimationFrame(go); }; id = requestAnimationFrame(go); leave(4100);
    }, () => { setSay(true); leave(1800); });
    return () => { off = true; cancelAnimationFrame(id); timers.forEach(clearTimeout); };
  }, []);
  return <button type="button" className="tg-finale" data-kind={kind} data-out={out || undefined} aria-label={`${big}，${sub}，点一下跳过`} onClick={() => done()}>
    {kind === "win" ? <canvas ref={canvas} width={W} height={H}/> : <><span className="tg-beam" aria-hidden="true"/><Pic n="bell" className="tg-bell"/></>}
    <span className="tg-finale-text" data-on={say || undefined}><b>{big}</b><small>{sub}</small></span></button>;
}
