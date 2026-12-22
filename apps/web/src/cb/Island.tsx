/** 卡波的夜海小岛：背景、灯塔光束、大浪、螃蟹。只管画面，不碰规则。图由 scripts/cabo-island 渲染。 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { reducedMotion } from "./fx.ts";

const DIR = "/assets/cb/island/";
const url = (n: string) => `url(${DIR}${n}.webp)`;
/** 两张底图：每单位多少像素、灯室中心离顶边多远（和 island.py 里的 top 对应） */
const PLATE = { tall: { w: 900, h: 1950, lamp: 96 }, wide: { w: 1920, h: 1200, lamp: 96 } };

export type Mood = "night" | "last" | "dawn";

const loaded = new Set<string>();
export function preloadIsland(names: string[]) {
  if (typeof Image === "undefined") return;
  for (const n of names) if (!loaded.has(n)) { loaded.add(n); const im = new Image(); im.src = DIR + n + ".webp"; }
}

/**
 * 整片海岛。target 是灯塔要照的元素（选择器），在 root 里找；shore 是沙滩要对齐的元素。
 * mood：night 夜里；last 有人喊了 Cabo，天边开始亮；dawn 亮牌，太阳出来。
 */
export function Island({ mood, target, shore, spin = 0 }: { mood: Mood; target?: string; shore?: string; spin?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(() => ({ w: innerWidth, h: innerHeight }));
  const wide = size.w / size.h > 0.9;
  const p = wide ? PLATE.wide : PLATE.tall;
  const k = Math.max(size.w / p.w, size.h / p.h);
  const lampY = p.lamp * k;
  const kind = wide ? "wide" : "tall";

  useEffect(() => {
    const party = box.current?.closest<HTMLElement>(".party-game");
    const on = () => { const w = party?.clientWidth ?? document.documentElement.clientWidth, h = party?.clientHeight ?? innerHeight; setSize((s) => (s.w === w && s.h === h ? s : { w, h })); };
    on();
    const ro = party ? new ResizeObserver(on) : null;
    if (party) ro!.observe(party);
    addEventListener("resize", on);
    return () => { ro?.disconnect(); removeEventListener("resize", on); };
  }, []);
  // 天亮的图先悄悄下好，喊 Cabo 时才不会闪
  useEffect(() => {
    preloadIsland([`sea-${kind}-n`, `beach-${kind}-n`, "pool-n", "leaf-n"]);
    const id = setTimeout(() => preloadIsland([`sea-${kind}-d`, `beach-${kind}-d`, "pool-d", "leaf-d", "wave-n"]), 1500);
    return () => clearTimeout(id);
  }, [kind]);

  // 光束和沙滩跟着牌桌的实际位置走（每次重画后量一次，没变就不写）
  const memo = useRef({ beam: "", shore: "" });
  useLayoutEffect(() => {
    const el = box.current;
    const world = el?.closest(".cb-world");
    if (!el || !world) return;
    const o = el.getBoundingClientRect();
    const sh = shore ? world.querySelector(shore)?.getBoundingClientRect() : null;
    const top = sh ? Math.round(sh.top - o.top) + "px" : "72%";
    if (memo.current.shore !== top) { memo.current.shore = top; el.style.setProperty("--shore", top); }
    const t = target ? world.querySelector(target)?.getBoundingClientRect() : null;
    const b = beam.current;
    if (!b) return;
    let css = "";
    if (t?.width) {
      const dx = t.left + t.width / 2 - o.left - size.w / 2, dy = t.top + t.height / 2 - o.top - lampY;
      const dist = Math.hypot(dx, dy), len = dist + t.height * 0.75, half = Math.min(t.width * 0.62, size.w * 0.42);
      css = `rotate(${((Math.atan2(-dx, dy) * 180) / Math.PI).toFixed(1)}deg) scale(${(half / 100).toFixed(3)}, ${(len / 100).toFixed(3)})`;
    }
    if (memo.current.beam !== css) { memo.current.beam = css; if (css) b.style.transform = css; b.style.opacity = css ? "1" : "0"; }
  });
  // 有人喊 Cabo：灯塔快速扫一整圈
  const sweep = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!spin || reducedMotion()) return;
    sweep.current?.animate(
      [{ transform: "rotate(-80deg)", opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.85 }, { transform: "rotate(440deg)", opacity: 0 }],
      { duration: 1700, easing: "cubic-bezier(.45,.05,.4,1)" },
    );
  }, [spin]);

  return (
    <div className="cb-island-hold" aria-hidden="true">
      <div className={"cb-island " + mood} ref={box} style={{ height: size.h, ["--lamp" as string]: lampY + "px" }}>
        <i className="sea n" style={{ backgroundImage: url(`sea-${kind}-n`) }} />
        <i className="sea d" style={{ backgroundImage: mood === "night" ? undefined : url(`sea-${kind}-d`) }} />
        <i className={"shore n " + kind} style={{ backgroundImage: url(`beach-${kind}-n`) }} />
        <i className={"shore d " + kind} style={{ backgroundImage: mood === "night" ? undefined : url(`beach-${kind}-d`) }} />
        <div className="cb-lamp"><i className="halo" /><div className="cb-beam" ref={beam}><i /><i /></div><div className="cb-sweep" ref={sweep}><i /><i /></div></div>
      </div>
    </div>
  );
}

/** 牌桌：一汪潮池，两种天色叠着淡入淡出 */
export const Pool = ({ mood }: { mood: Mood }) => (
  <span className={"cb-pool " + mood} aria-hidden="true">
    <i style={{ backgroundImage: url("pool-n") }} /><i className="d" style={{ backgroundImage: mood === "night" ? undefined : url("pool-d") }} />
  </span>
);

export const Leaves = ({ mood }: { mood: Mood }) => {
  const img = { backgroundImage: url(mood === "dawn" ? "leaf-d" : "leaf-n") };
  return <span className="cb-leaves" aria-hidden="true"><i style={img} /><i style={img} /></span>;
};

/** 趴在潮池边的螃蟹：眼睛盯着正在行动的人；轮到你举钳子；喊 Cabo 时缩下去；亮牌时欢呼 */
export function Crab({ look, act }: { look: number; act: "idle" | "wave" | "hide" | "cheer" }) {
  const a = (look * Math.PI) / 180;
  const eye = { transform: `translate(${(Math.cos(a) * 2.3).toFixed(1)}px, ${(Math.sin(a) * 2.3).toFixed(1)}px)` };
  const claw = <><path d="M0 0c-7-3-11-10-8-17 2-5 8-7 13-5l-5 7 9-2c2 8-2 15-9 17Z" fill="#f07a3f" /><path d="M0 0c-7-3-11-10-8-17 1 7 4 11 9 13Z" fill="#cf5427" /></>;
  return (
    <svg className={"cb-crab " + act} viewBox="0 0 90 62" aria-hidden="true">
      <g className="body">
        <g stroke="#cf5427" strokeWidth="4.5" strokeLinecap="round" fill="none"><path d="M24 44 12 48 8 57M29 49l-9 5-2 7M66 44l12 4 4 9M61 49l9 5 2 7" /></g>
        <g className="claw l"><g transform="translate(20 38) rotate(-14)">{claw}</g></g>
        <g className="claw r"><g transform="translate(70 38) scale(-1 1) rotate(-14)">{claw}</g></g>
        <path d="M34 26V14M56 26V14" stroke="#cf5427" strokeWidth="4" />
        <ellipse cx="45" cy="40" rx="26" ry="17" fill="#f07a3f" /><path d="M20 44c4 9 14 13 25 13s21-4 25-13c-6 6-15 8-25 8s-19-2-25-8Z" fill="#d95f2c" />
        <path d="M33 30c3-3 8-4 12-4" stroke="#ffb07c" strokeWidth="3" strokeLinecap="round" fill="none" />
        <path className="mouth" d="M38 42c3 6 11 6 14 0Z" fill="#8c2317" />
        <g><circle cx="34" cy="12" r="8" fill="#fffaf0" /><circle cx="56" cy="12" r="8" fill="#fffaf0" /><g style={eye} className="eye"><circle cx="34" cy="12" r="4.2" fill="#0b2440" /><circle cx="56" cy="12" r="4.2" fill="#0b2440" /></g></g>
      </g>
    </svg>
  );
}

/** 喊 Cabo：大浪从下往上扑过全桌，「卡波」两个字浮出来，再退潮 */
export function CallWave({ who }: { who: string }) {
  return (
    <div className="cb-wave" role="status">
      <i className="w back" style={{ backgroundImage: url("wave-n") }} />
      <i className="w" style={{ backgroundImage: url("wave-n") }} />
      <div className="cb-wave-word"><small>{who}喊了</small><img src={DIR + "logo.webp"} alt="Cabo" /><b>最后一圈，其他人各再走一回合</b></div>
    </div>
  );
}
