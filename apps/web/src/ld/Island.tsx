import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { open, width, type Kind, type View } from "../../../../packages/landmarks/src/engine.ts";
import { center, HEXES, NEAR } from "../../../../packages/landmarks/src/hex.ts";
import type { LdPlayer } from "../../../../packages/landmarks/src/protocol.ts";
import type { Act } from "./stage.ts";
import { Face, isItem, Item, land, NAMES } from "./parts.tsx";

/** 前后方向的压缩，和 scripts/ld-stage/ldkit.py 的相机一致 */
const SQUASH = .788;
const SPOTS = HEXES.map((_, i) => { const c = center(i); return { x: c.x, y: c.y * SQUASH }; });
const ORDER = SPOTS.map((_, i) => i).sort((a, b) => SPOTS[a].y - SPOTS[b].y);
/** 每格的树丛长得不一样，但每次打开都一样 */
const clump = (i: number) => (i * 5 + Math.floor(i / 3)) % 8;
const corners = (k: number) => [0, 60, 120, 180, 240, 300].map(a => `${(Math.cos(a * Math.PI / 180) * k).toFixed(3)},${(Math.sin(a * Math.PI / 180) * k * SQUASH).toFixed(3)}`).join(" ");
/** 词写在木牌上：短的大，长的折两行 */
export function Word({ w, item }: { w: string; item?: boolean }) {
  const n = width(w), two = n > 4 && !/^[\x20-\x7e]+$/.test(w), c = Array.from(w), half = Math.ceil(c.length / 2), k = two ? .37 : n <= 2 ? .52 : n <= 3 ? .42 : n <= 4 ? .38 : .27;
  return <span className="ld-word" data-item={item || undefined} data-two={two || undefined} style={{ "--k": k } as CSSProperties}>{two ? <>{c.slice(0, half).join("")}<br/>{c.slice(half).join("")}</> : w}</span>;
}
/** 翻开时迸出来的东西：拨开树丛是叶子，宝藏是金币，水源是水珠，陷阱是土块，诅咒是紫烟。 */
const BITS: Partial<Record<Kind | "leaf", string[]>> = { leaf: ["#3d7f31", "#6fa53d", "#2f6b2c", "#8fb24a"], treasure: ["#f2b632", "#ffd96a", "#d08a1c"], green: ["#f2b632", "#ffd96a", "#3f8a3a"], blue: ["#f2b632", "#ffd96a", "#2f6fae"], water: ["#8fe0ee", "#4fb8d0", "#d8f6fa"], trap: ["#5b3a22", "#7c5232", "#3f2716"], curse: ["#6b3a86", "#8a58a4", "#4c2663"], amulet: ["#e0b04a", "#57a884", "#f3d58a"], exit: ["#8fe0ee", "#fff6de", "#4fb8d0"] };
const Bits = ({ of }: { of: Kind | "leaf" }) => { const colors = BITS[of]; return colors ? <span className="ld-bits" data-of={of} aria-hidden="true">{Array.from({ length: of === "leaf" ? 14 : 16 }, (_, i) => <i key={i} style={{ "--a": `${i * 25.7 + (i % 3) * 7}deg`, "--d": `${1.1 + (i * 7 % 5) * .22}`, "--t": `${(i * 5 % 7) * 18}ms`, "--c": colors[i % colors.length] } as CSSProperties}/>)}</span> : null; };
/** 关着的宝箱，次序同 extra.webp */
const SHUT: Kind[] = ["treasure", "green", "blue"];
/** 隔多远，单位是六边形的边长 */
const far = (i: number, j: number) => Math.hypot(SPOTS[i].x - SPOTS[j].x, (SPOTS[i].y - SPOTS[j].y) / SQUASH);

export function Island({ v, act, players, pick, ghost, tap, placing, clear, intro, aim, aiming, fog }: {
  v: View; act: Act | null; players: LdPlayer[];
  /** 我现在选的格 */ pick: number | null; /** 选中后预览的词 */ ghost: string | null;
  tap: (cell: number) => void; /** 可以选位置 */ placing: boolean; /** 打完了，整座岛都揭开 */ clear: boolean;
  /** 刚开局，树丛正在长出来 */ intro: boolean; /** 向导自己标的目标，只有他看得到 */ aim: number | null; /** 打完了，但我一直没看过地图：最后一格演完之前不许露底 */ fog: boolean; /** 向导现在可以标目标 */ aiming: boolean;
}) {
  const map = v.map && (!fog || clear), box = useRef<HTMLDivElement>(null), [u, setU] = useState(34), [look, setLook] = useState<number | null>(null);
  useLayoutEffect(() => { const n = box.current; if (!n) return; const fit = () => { if (n.clientWidth && n.clientHeight) setU(Math.min(n.clientWidth / 11.3, n.clientHeight / 10.35, 78)); }; fit(); const ro = new ResizeObserver(fit); ro.observe(n); return () => ro.disconnect(); }, []);
  const at = act?.step.cell, beat = act?.beat, step = useMemo(() => new Map(v.steps.map(s => [s.cell, s])), [v.steps]);
  const seen = look === null ? undefined : { word: v.words[look], kind: v.cells[look], s: step.get(look) };
  const last = v.steps.at(-1)?.cell ?? 18, wide = (i: number) => ({ "--w": far(i, clear ? last : 18).toFixed(2) }) as CSSProperties, starts = v.cells.flatMap((k, i) => k === "start" ? [i] : []);
  const place = (i: number): CSSProperties => ({ left: SPOTS[i].x * u, top: SPOTS[i].y * u });
  return <div className="ld-sea" ref={box} data-placing={placing || undefined} data-shake={beat === "show" && act && ["trap", "curse"].includes(act.step.kind) || undefined} data-intro={intro || undefined} data-clear={clear || undefined} data-fresh={fog || undefined}>
    <div className="ld-island" style={{ "--u": u + "px" } as CSSProperties}>
      <span className="ld-land"/>
      {ORDER.map(i => {
        const word = v.words[i], live = i === at, covered = !word || live && beat === "drop", k = v.cells[i], can = !word && open(v, i), t = step.get(i)?.team, versus = v.mode === "versus";
        const known = v.map && !fog && isItem(k), hidden = covered, sway = at !== undefined && !live && NEAR[at].includes(i) && (beat === "drop" || beat === "part");
        return <span key={i} className="ld-cell" style={{ ...place(i), ...wide(i), "--n": starts.indexOf(i) } as CSSProperties} data-can={placing && can || undefined} data-dim={placing && !can && !word || undefined} data-pick={placing && pick === i || undefined}>
          {(hidden || live) && <i className="ld-clump" data-gone={live && beat !== "drop" || clear || undefined} data-sway={sway || undefined} data-item={known ? ["trap", "curse"].includes(k) ? "bad" : "glade" : undefined} style={land(known ? ["trap", "curse"].includes(k) ? 9 : 8 : clump(i))}/>}
          {!word && isItem(k) && (known || clear) && <Item id={k} className="big"/>}
          {word && !(live && beat === "drop") && <i className="ld-tile" style={land(k === "start" ? 11 : versus ? 12 + (t ?? 0) : 10)}/>}
        </span>;
      })}
      <svg className="ld-lines" viewBox="-6 -5.200 12 10.400" style={{ width: 12 * u, height: 10.4 * u }} aria-hidden="true">{placing && ORDER.map(i => open(v, i) && <polygon key={i} points={corners(.93)} transform={`translate(${SPOTS[i].x} ${SPOTS[i].y})`} data-pick={pick === i || undefined}/>)}
        {aiming && ORDER.map(i => open(v, i) && i !== aim && <polygon key={i} className="faint" points={corners(.93)} transform={`translate(${SPOTS[i].x} ${SPOTS[i].y})`}/>)}
        {aim !== null && !v.words[aim] && <><polygon className="aim" points={corners(.93)} transform={`translate(${SPOTS[aim].x} ${SPOTS[aim].y})`}/>{NEAR[aim].map(i => v.words[i] && <polygon key={"n" + i} className="near" points={corners(.97)} transform={`translate(${SPOTS[i].x} ${SPOTS[i].y})`}/>)}</>}</svg>
      {/* 词和翻到的东西永远在树丛上面，不会被前排的树挡住 */}
      {ORDER.map(i => {
        const word = v.words[i], k = v.cells[i], live = i === at, item = isItem(k) && !(live && (beat === "drop" || beat === "part"));
        if (!word) return null;
        return <span key={i} className="ld-top" style={{ ...place(i), "--n": starts.indexOf(i) } as CSSProperties} data-start={k === "start" || undefined} data-chest={live && SHUT.includes(k!) || undefined} data-live={live ? beat : undefined}>{live && beat === "drop" && <i className="ld-tile" style={land(v.mode === "versus" ? 12 + act!.step.team : 10)}/>}{live && beat === "show" && SHUT.includes(k!) && <i className="ld-shut" style={{ "--x": SHUT.indexOf(k!) } as CSSProperties}/>}{item && isItem(k) && <Item id={k} className="found"/>}<Word w={word} item={item}/>{live && beat === "part" && <Bits of="leaf"/>}{live && beat === "show" && <Bits of={act!.step.kind}/>}</span>;
      })}
      {placing && pick !== null && ghost && <span className="ld-top ghost" style={place(pick)}><i className="ld-tile" style={land(v.mode === "versus" ? 12 + v.turn : 10)}/><Word w={ghost}/></span>}
      {v.phase === "place" && !act && [...new Set(Object.values(v.marks))].map(c => <span key={c} className="ld-pins" style={place(c)}>{Object.entries(v.marks).filter(([, x]) => x === c).map(([s]) => <Face key={s} seat={+s} name={players[+s]?.name ?? "?"} small/>)}</span>)}
      {HEXES.map((_, i) => { const word = v.words[i], can = (placing || aiming) && !word && open(v, i); return <button key={i} type="button" className="ld-hit" data-cell={i} data-open={can || undefined} style={place(i)} disabled={!word && !can && !map} onClick={() => { if (can) { setLook(null); tap(i); } else setLook(look === i ? null : i); }} aria-label={word ? `${word}，${NAMES[v.cells[i] ?? "empty"]}` : can ? `空格，挨着${near(v, i)}` : map && v.cells[i] ? `没探过，${NAMES[v.cells[i]]}` : "没探过"}/>; })}
      {look !== null && seen && <button type="button" className="ld-look" style={{ ...place(look), "--shift": SPOTS[look].x > 2.5 ? "-78%" : SPOTS[look].x < -2.5 ? "-22%" : "-50%" } as CSSProperties} data-low={SPOTS[look].y < -2.4 || undefined} onClick={() => setLook(null)}><b>{seen.word ?? NAMES[seen.kind ?? "empty"]}</b><span>{seen.s ? `${players[seen.s.nav]?.name}给的词，翻到${NAMES[seen.s.kind]}` : seen.word ? "一开始就在岛上" : "只有你看得到"}</span></button>}
    </div>
    {[0, 1].map(n => <svg key={n} className="ld-gull" style={{ "--n": n } as CSSProperties} viewBox="0 0 44 18" aria-hidden="true"><path d="M2 12C8 3 15 3 22 11 29 3 36 3 42 12 35 8 28 9 22 15 16 9 9 8 2 12Z" fill="#fbfaf2" stroke="#2f5560" strokeWidth=".9" strokeLinejoin="round"/></svg>)}
  </div>;
}
const near = (v: View, i: number) => SPOTS.flatMap((p, j) => v.words[j] && Math.hypot(p.x - SPOTS[i].x, (p.y - SPOTS[i].y) / SQUASH) < 1.8 ? [v.words[j]] : []).join("、");
