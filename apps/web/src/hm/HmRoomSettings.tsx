import React from "react";
import type { HmConfig, HmSide } from "../../../../packages/shared/src/hm/engine.ts";
import "./hm-expansions.css";

export const EXPANSIONS = [
  ["pulse", "律动", "加入 10 张可以镜像摆放的动物卡。"],
  ["trex", "霸王龙", "把霸王龙加入自然之灵牌组，和其他自然之灵一起抽选。"],
  ["sanctuaries", "保护区", "挑一块保护区，照着图样层层搭起。"],
  ["sprites", "精灵卡", "每张两枚精灵，可以与动物同住一格。"],
] as const;
const SIDES = { A: "河流", B: "岛屿", C: "中间有洞", D: "有干旱格" } as const;
type Flag = typeof EXPANSIONS[number][0];
export type ExpansionSettings = Pick<HmConfig, "side"> & Partial<Pick<HmConfig, Flag | "spirits">>;
/** 与普通房、旧房存档的默认玩法相同。 */
export const HM_DEFAULT_CONFIG: HmConfig = {
  side: "A", spirits: false, pulse: false, trex: false, sanctuaries: false, sprites: false,
};

export function BoardPicker({ config, locked, onSide }: {
  config: ExpansionSettings; locked: boolean; onSide: (side: HmSide) => void;
}) {
  return <fieldset className="hm-x-settings"><legend>个人版图</legend>
    <div className="hm-x-sides">{(Object.keys(SIDES) as HmSide[]).map(id =>
      <button type="button" key={id} className="hm-x-side" disabled={locked} aria-pressed={config.side === id}
        onClick={() => onSide(id)}><b>{id} 面</b><small>{SIDES[id]}</small></button>
    )}</div></fieldset>;
}
export function ModulePicker({ config, host, pending, onChange }: {
  config: ExpansionSettings; host: boolean; pending: boolean; onChange: (k: Flag, value: boolean) => void;
}) {
  return <fieldset className="hm-x-settings"><legend>扩展</legend>
    {!host && <p className="hm-x-muted">本局由房主设置</p>}
    <div className="hm-x-module-list">{EXPANSIONS.map(([key, name, text]) => (
      <button type="button" className="hm-x-module" key={key} role="switch" aria-checked={!!config[key]}
        aria-label={name} disabled={!host || pending} onClick={() => onChange(key, !config[key])}>
        <span><b>{name}</b><small>{text}</small></span><span className="hm-x-switch">{config[key] ? "开" : "关"}</span>
      </button>
    ))}</div></fieldset>;
}
export function SpiritPicker({ config, locked, onChange }: {
  config: ExpansionSettings; locked: boolean; onChange: (spirits: boolean) => void;
}) {
  const active = !!(config.spirits || config.trex);
  return <div className="hm-row hm-x-spirit"><span>自然之灵</span>
    {[false, true].map(value => <button type="button" key={String(value)}
      className={`hm-chip${active === value ? " on" : ""}`} aria-pressed={active === value}
      disabled={locked || (!!config.trex && !value)}
      title={config.trex && !value ? "先关闭霸王龙，才能关闭自然之灵" : undefined}
      onClick={() => onChange(value)}>{value ? "开启" : "关闭"}</button>)}
  </div>;
}
