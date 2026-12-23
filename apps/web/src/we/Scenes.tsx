import { useEffect, useRef, useState, type CSSProperties } from "react";
import { WE_ROLE_NAMES, type WeOutcome, type WeRole } from "../../../../packages/werewords/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { RoleArt } from "./Art.tsx";
import { cue } from "./sfx.ts";

/** 整屏转场。只盖一小会儿，不挡操作；倒计时已经留出这段时间 */
export type SceneKind = "night" | "dawn" | "hunt" | "dusk";
const LONG: Record<SceneKind, number> = { night: 1500, dawn: 1700, hunt: 3900, dusk: 2900 };
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const TEETH = [0, 46, 84, 134, 176, 226, 262, 314, 352, 400];
/** 上下两排牙；高矮不一，合拢时上下错开 */
function Jaw({ low }: { low?: boolean }) {
  const row = TEETH.slice(1).map((x, i) => { const from = TEETH[i], tip = 150 + (((i + (low ? 1 : 0)) % 2) ? 34 : 62); return `M${from} 148 Q${from + (x - from) * 0.42} ${tip - 14} ${(from + x) / 2} ${tip} Q${x - (x - from) * 0.42} ${tip - 14} ${x} 148Z`; }).join("");
  return <svg className={"we-jaw" + (low ? " low" : "")} viewBox="0 0 400 214" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 0H400V134H0Z" fill="#171c38" /><path d="M0 132H400V150H0Z" fill="#d5523a" /><path d={row} fill="#f7e6c0" />
  </svg>;
}
/** 纸屑：几种平色小片从上往下落 */
export function Confetti({ tone = "win", n = 34 }: { tone?: "win" | "joke"; n?: number }) {
  const colors = tone === "joke" ? ["#7a3f63", "#e9aa3f", "#2f6f7e"] : ["#d5523a", "#e9aa3f", "#3c7a63", "#f7e6c0"];
  return <div className="we-confetti" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} style={{ "--x": (i * 37 + 11) % 100, "--d": ((i * 53) % 90) / 100, "--r": (i * 71) % 360, "--s": 0.7 + ((i * 29) % 60) / 100, background: colors[i % colors.length], borderRadius: i % 3 === 0 ? "50%" : 2 } as CSSProperties} />)}</div>;
}
export function Scene({ kind, title, word, sub }: { kind: SceneKind; title: string; word?: string | null; sub?: string }) {
  const [on, setOn] = useState(true), [bite, setBite] = useState(false);
  useEffect(() => {
    const timers = [setTimeout(() => setOn(false), calm() ? 1200 : LONG[kind])];
    if (kind === "hunt") { haptic("success"); timers.push(setTimeout(() => { setBite(true); cue("bite"); haptic("error"); }, calm() ? 0 : 1900), setTimeout(() => cue("howl"), 2300)); }
    return () => timers.forEach(clearTimeout);
  }, []);
  if (!on) return null;
  return <div className="we-scene" data-kind={kind} data-bite={bite || undefined} role="status">
    {kind === "hunt" && !bite && <Confetti />}
    {kind === "dawn" && <span className="sun" />}{kind === "night" && <span className="moon" />}
    <div className="say"><b className="big">{title}</b>{word && <strong>{Array.from(word).map((c, i) => <span key={i} style={{ "--i": i } as CSSProperties}>{c}</span>)}</strong>}{sub && <small>{sub}</small>}</div>
    {kind === "hunt" && <><Jaw /><Jaw low /><div className="eyes" aria-hidden="true"><i /><i /></div><b className="wake">狼人睁眼</b></>}
  </div>;
}

/** 三道爪痕划过被指认的人 */
export const Claws = () => <svg className="we-claws" viewBox="0 0 100 100" aria-hidden="true">{["M12 8 Q34 42 42 96 Q24 52 12 8Z", "M36 2 Q60 40 66 98 Q46 50 36 2Z", "M62 4 Q84 40 90 90 Q70 48 62 4Z"].map((d, i) => <path key={i} d={d} style={{ "--i": i } as CSSProperties} />)}</svg>;

const Howler = ({ x, y, k, flip }: { x: number; y: number; k: number; flip?: boolean }) => <g transform={`translate(${x} ${y}) scale(${flip ? -k : k} ${k})`}><path d="M-32 0C-34-24-24-38-12-52-6-62-4-70-2-78L-8-90 6-86 26-109 30-105 22-93 36-99 38-94 22-76C24-62 22-50 20-38L24 0Z" /><path d="M-30 0C-46-3-48-18-42-27-40-17-32-11-18-9Z" /></g>;
/** 狼人赢：三只狼站在山头对着月亮叫 */
export const Howl = () => <svg className="we-howl" viewBox="0 0 360 170" aria-hidden="true"><circle cx="180" cy="74" r="66" fill="#f7e6c0" /><g fill="#171c38"><path d="M0 170V146C60 128 110 124 180 126S310 132 360 148V170Z" /><g className="w1"><Howler x={176} y={130} k={0.92} /></g><g className="w2"><Howler x={96} y={136} k={0.62} /></g><g className="w3"><Howler x={262} y={137} k={0.66} flip /></g></g></svg>;

/** 赢家排成一排跳出来 */
export function Parade({ roles, name, tone }: { roles: { id: string; role: WeRole }[]; name: (id: string) => string; tone: string }) {
  return <ul className="we-parade" data-tone={tone} data-n={roles.length > 8 ? "many" : roles.length > 4 ? "some" : "few"}>{roles.map((r, i) => <li key={r.id} style={{ "--i": i } as CSSProperties}><RoleArt role={r.role} /><b>{name(r.id)}</b><small>{WE_ROLE_NAMES[r.role]}</small></li>)}</ul>;
}

/** 开票：一票一票落下来，最高的留在最上面 */
export function Tally({ outcome: o, name, onDone }: { outcome: WeOutcome; name: (id: string) => string; onDone: () => void }) {
  const [n, setN] = useState(0), done = useRef(onDone), gap = Math.max(110, Math.min(420, 3000 / Math.max(1, o.picks.length)));
  useEffect(() => {
    if (n >= o.picks.length) { const t = setTimeout(() => done.current(), 700); return () => clearTimeout(t); }
    const t = setTimeout(() => { setN(n + 1); cue("vote"); haptic("tap"); }, n ? gap : 600);
    return () => clearTimeout(t);
  }, [n]);
  const open = o.picks.slice(0, n), rows = o.counts.filter((c) => c.votes > 0), top = Math.max(1, ...rows.map((r) => open.filter((p) => p.target === r.id).length));
  return <ul className="we-tally" data-many={rows.length > 7 || undefined}>{rows.map((r) => { const votes = open.filter((p) => p.target === r.id); return <li key={r.id} data-top={(votes.length === top && n > 0) || undefined}><b>{name(r.id)}</b><span>{votes.map((v) => <i key={v.by} />)}</span><em>{votes.length || ""}</em></li>; })}</ul>;
}
