import { useEffect, useState, type CSSProperties } from "react";
import type { View } from "../../../../packages/modern-art/src/engine.ts";
import { openMs } from "../../../../packages/modern-art/src/pace.ts";
import { Num } from "./bits.tsx";
import { cue } from "./sfx.ts";

/** 一封暗标。没写好只有虚线框，写好了有火漆，n 给了就把里面的卡片抽出来 */
export function Mail({ on = true, n }: { on?: boolean; n?: number }) {
  return <i className="moa-mail" data-on={on || undefined} data-open={n !== undefined || undefined}>{on && <><i className="bk"/>{n !== undefined && <span className="ca">{n ? <><Num>{n}</Num><em>万</em></> : "不要"}</span>}<i className="ft"/><i className="fl"/><img src="/assets/moa/seal.webp" alt=""/></>}</i>;
}
/** 暗标揭晓：从卖家开始顺时针排好，一起拆开，亮出最高价；同价时说清楚为什么归谁 */
export function OpenShow({ v, name }: { v: View; name: (i: number) => string }) {
  const l = v.lot!, bids = l.bids as number[], seller = l.sellers.at(-1)!, win = l.result!.winner, top = Math.max(...bids), same = top ? bids.flatMap((b, i) => b === top ? [i] : []) : [], tie = same.length > 1, [at, set] = useState(0), end = openMs(bids);
  useEffect(() => {
    const go = (ms: number, f: () => void) => setTimeout(f, ms), T = [go(1000, () => { set(1); bids.forEach((_, i) => cue("open", i * 70, .85 + i * .08)); }), go(2000, () => { set(2); cue("rank", 0, top ? 1.12 : .8); })];
    if (tie) T.push(go(3150, () => { set(3); cue("dot"); })); return () => T.forEach(clearTimeout);
  }, [l.no]);
  const say = at < 1 ? "信封都交齐了" : at < 2 ? "一起拆开" : !top ? "没有人出价" : !tie ? `${name(win)}写得最高` : at < 3 ? `${same.map(name).join("、")}写得一样高` : win === seller ? `同价时卖家优先，归${name(win)}` : `同价时从卖家左手边数，${name(win)}在前`;
  return <div className="moa-open" data-n={bids.length} data-at={at} style={{ "--end": end - 220 + "ms" } as CSSProperties} role="status"><p className="hd" key={say}>{say}</p>
    <ul>{bids.map((_, k) => (seller + k) % bids.length).map((i, k) => <li key={i} style={{ "--i": k } as CSSProperties} data-top={at > 1 && same.includes(i) && (at < 3 || i === win) || undefined} data-low={at > 1 && top > 0 && (!same.includes(i) || at > 2 && i !== win) || undefined}><Mail n={at ? bids[i] : undefined}/><b>{name(i)}{i === seller && <u>卖家</u>}</b></li>)}</ul></div>;
}
