/** 版本和模块的选择：普通房、文字房、语音房共用。 */
import React, { useLayoutEffect, useRef } from "react";
import { AZ_EDITIONS, azSettings, type AzConfig, type AzEdition, type AzSettings } from "../../../../packages/shared/src/az/index.ts";
import { baseConflict, type BaseConfig } from "../../../../packages/shared/src/az/base.ts";
import type { PavConfig } from "../../../../packages/shared/src/az/pavilion.ts";
import type { SinConfig } from "../../../../packages/shared/src/az/sintra.ts";
import { TABLETS, type DuelConfig } from "../../../../packages/shared/src/az/duel.ts";
import type { GardenConfig } from "../../../../packages/shared/src/az/garden.ts";
import { Tile, baseTile, duelTile, garTile, pavTile, sinTile, type Sprite } from "./Tile.tsx";
import "./az-settings.css";

export const AZ_DEFAULT: AzSettings = azSettings();
export const FACE: Record<AzEdition, Sprite[]> = { base: [baseTile(1), baseTile(0), baseTile(4)], pavilion: [pavTile(0), pavTile(2), pavTile(4)], duel: [duelTile(0), duelTile(1), duelTile(2)], sintra: [sinTile(0), sinTile(2), sinTile(3)], garden: [garTile(8), garTile(3 * 6 + 3), garTile(5 * 6 + 5)] };
type Opt<T> = [value: T, name: string, text: string];
const WALLS: Opt<BaseConfig["wall"]>[] = [["color", "彩色墙面", "每种颜色有固定位置，第一次玩选这个"], ["gray", "自由墙面", "颜色自己排，每行每列不能重复"], ["crystal", "水晶镶嵌一", "五格指定颜色，贴上得分翻倍"], ["crystal2", "水晶镶嵌二", "五格指定颜色，终局奖励更高"]];
const FACTORY: Opt<BaseConfig["factory"]>[] = [["none", "普通工厂", "全是普通圆盘"], ["choc", "特殊工厂", "每轮换几块带本领的圆盘"], ["gift18", "赠品工厂 2018", "一块留砖、一块分砖"], ["rainbow", "彩虹工厂", "一次每种颜色各拿一块"], ["big", "大工厂", "放 6 块，等别的工厂拿空才能动"]];
const PAV: Opt<PavConfig["board"]>[] = [["color", "彩色面", "每颗星指定颜色，第一次玩选这个"], ["free", "自由面", "外圈星的颜色自己定"], ["glazeO", "琉璃亭 橙板", "加了喷泉和集齐奖励"], ["glazeP", "琉璃亭 紫板", "百搭顺序和奖励都不同"]];
const TAB: Opt<DuelConfig["tablets"]>[] = [["first", "入门三块", "横行、竖列、对角线"], ["random3", "随机三块", "每局抽三块"], ["random4", "随机四块", "四块全用，正反面随机"], ["custom", "自己选", "每块选哪一面，至少三块"]];

function Radio<T extends string>({ title, list, value, locked, pick, why }: { title: string; list: Opt<T>[]; value: T; locked: boolean; pick: (v: T) => void; why?: (v: T) => string | null }) {
  return <fieldset className="az-set"><legend>{title}</legend><div className="az-opts">{list.map(([v, name, text]) => { const bad = value === v ? null : why?.(v) ?? null; return (
    <button type="button" key={v} className="az-opt" aria-pressed={value === v} disabled={locked || !!bad} onClick={() => pick(v)}><b>{name}</b><small>{bad ?? text}</small></button>); })}</div></fieldset>;
}
function Switch({ name, text, on, locked, flip, bad }: { name: string; text: string; on: boolean; locked: boolean; flip: () => void; bad?: string | null }) {
  return <button type="button" className="az-switch" role="switch" aria-checked={on} disabled={locked || (!on && !!bad)} onClick={flip}><span><b>{name}</b><small>{!on && bad ? bad : text}</small></span><i aria-hidden="true" /></button>;
}
export function AzSettingsPicker({ value, locked, seated = 0, onChange }: { value: AzSettings; locked: boolean; seated?: number; onChange: (s: AzSettings) => void }) {
  const set = (patch: object) => onChange({ edition: value.edition, config: { ...value.config, ...patch } as AzConfig });
  const ed = AZ_EDITIONS.find(e => e.id === value.edition)!, row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const box = row.current, on = box?.querySelector<HTMLElement>("[aria-checked=true]"); if (box && on) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; }, [value.edition]);
  return <div className="az-picker">
    <div className="az-eds" ref={row} role="radiogroup" aria-label="选版本">{AZ_EDITIONS.map(e => (
      <button type="button" key={e.id} role="radio" aria-checked={e.id === value.edition} className="az-ed" disabled={locked || seated > e.max} onClick={() => e.id !== value.edition && onChange(azSettings({ edition: e.id }))}>
        <span className="az-ed-t" aria-hidden="true">{FACE[e.id].map((t, i) => <Tile key={i} t={t} />)}</span><b>{e.name}</b><small>{e.min === e.max ? "只限 2 人" : `${e.min}–${e.max} 人`}</small>
      </button>))}</div>
    <p className="az-ed-line">{ed.line}</p>
    <Modules value={value} locked={locked} set={set} />
  </div>;
}
function Modules({ value, locked, set }: { value: AzSettings; locked: boolean; set: (p: object) => void }) {
  if (value.edition === "base") {
    const c = value.config as BaseConfig, test = (p: Partial<BaseConfig>) => baseConflict({ ...c, ...p });
    return <><Radio title="墙面" list={WALLS} value={c.wall} locked={locked} pick={wall => set({ wall })} why={wall => test({ wall })} />
      <Radio title="工厂" list={FACTORY} value={c.factory} locked={locked} pick={factory => set({ factory })} why={factory => test({ factory })} />
      <div className="az-set"><Switch name="百搭砖" text="加入能当任何颜色用的砖" on={c.joker} locked={locked} flip={() => set({ joker: !c.joker })} bad={test({ joker: true })} />
        <Switch name="翻倍色标" text="每人每轮可让一块砖的得分翻倍，每种颜色全场只能用一次" on={c.double} locked={locked} flip={() => set({ double: !c.double })} bad={test({ double: true })} /></div></>;
  }
  if (value.edition === "pavilion") {
    const c = value.config as PavConfig, glaze = c.board.startsWith("glaze");
    return <><Radio title="玩家板" list={PAV} value={c.board} locked={locked} pick={board => set({ board, ...(board.startsWith("glaze") ? { wild: "std" } : {}) })} />
      <div className="az-set"><Switch name="另一套百搭顺序" text="每轮的百搭颜色换一个次序" on={c.wild === "mini"} locked={locked} flip={() => set({ wild: c.wild === "mini" ? "std" : "mini" })} bad={glaze ? "琉璃亭的板有自己的顺序" : null} />
        <Switch name="目标奖励" text="16 个目标，先完成的人多拿 1 块补给砖" on={c.goals} locked={locked} flip={() => set({ goals: !c.goals })} /></div></>;
  }
  if (value.edition === "duel") {
    const c = value.config as DuelConfig, n = c.custom.filter(Boolean).length;
    return <><Radio title="终局计分板" list={TAB} value={c.tablets} locked={locked} pick={tablets => set({ tablets })} />
      {c.tablets === "custom" && <div className="az-set az-tabs">{TABLETS.map((sides, i) => <div key={i} role="radiogroup" aria-label={`第 ${i + 1} 块`}>{[...sides.map(s => s.name), "不用"].map((name, k) => { const v = (k + 1) % 3, on = c.custom[i] === v; return <button type="button" key={name} aria-pressed={on} disabled={locked || (v === 0 && !on && n <= 3)} onClick={() => set({ custom: c.custom.map((x, j) => (j === i ? v : x)) })}>{name}</button>; })}</div>)}</div>}</>;
  }
  if (value.edition === "sintra") {
    const c = value.config as SinConfig;
    return <Radio title="宫殿窗" list={[["A", "A 面", "相邻两扇窗拼成一处装饰，填得多分高"], ["B", "B 面", "看最多的那种颜色和填满的窗"]] as Opt<SinConfig["side"]>[]} value={c.side} locked={locked} pick={side => set({ side })} />;
  }
  const c = value.config as GardenConfig;
  return <><Radio title="计分转盘" list={[["std", "标准面", "图案和颜色交替计分"], ["alt", "变体面", "高价值图案先计分"]] as Opt<GardenConfig["wheel"]>[]} value={c.wheel} locked={locked} pick={wheel => set({ wheel })} />
    <div className="az-set"><Switch name="奖励牌" text="完成牌上的目标，换分数或百搭砖" on={c.cards} locked={locked} flip={() => set({ cards: !c.cards })} /></div></>;
}
/** 一行话说清本局设置 */
export function settingsLine(s: AzSettings): string {
  const pick = <T,>(list: Opt<T>[], v: T) => list.find(x => x[0] === v)![1], out: string[] = [AZ_EDITIONS.find(e => e.id === s.edition)!.name];
  if (s.edition === "base") { const c = s.config as BaseConfig; out.push(pick(WALLS, c.wall)); if (c.factory !== "none") out.push(pick(FACTORY, c.factory)); if (c.joker) out.push("百搭砖"); if (c.double) out.push("翻倍色标"); }
  if (s.edition === "pavilion") { const c = s.config as PavConfig; out.push(pick(PAV, c.board)); if (c.wild === "mini") out.push("另一套百搭顺序"); if (c.goals) out.push("目标奖励"); }
  if (s.edition === "duel") out.push(pick(TAB, (s.config as DuelConfig).tablets));
  if (s.edition === "sintra") out.push((s.config as SinConfig).side + " 面");
  if (s.edition === "garden") { const c = s.config as GardenConfig; out.push(c.wheel === "alt" ? "变体面" : "标准面"); if (c.cards) out.push("奖励牌"); }
  return out.join(" · ");
}
