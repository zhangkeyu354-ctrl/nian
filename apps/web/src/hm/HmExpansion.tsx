import React from "react";
import {
  SANCTUARIES, card, isSprite, type HmConfig, type HmPlayer, type HmSide,
} from "../../../../packages/shared/src/hm/engine.ts";
import { Stack, Defs, TOP } from "./tokens.tsx";

export const EXPANSIONS = [
  ["pulse", "律动", "加入 10 张可以镜像摆放的动物卡。"],
  ["trex", "霸王龙", "把霸王龙加入自然之灵牌组，和其他自然之灵一起抽选。"],
  ["sanctuaries", "保护区", "挑一块保护区，照着图样层层搭起。"],
  ["sprites", "精灵卡", "两枚紫色方块，可以与动物同住一格。"],
] as const;
const SIDES = { A: "河流", B: "岛屿", C: "中间有洞", D: "有干旱格" } as const;
const COLOR = ["", "蓝", "灰", "棕", "绿", "黄", "红"];
type Flag = typeof EXPANSIONS[number][0];
export type ExpansionSettings = Pick<HmConfig, "side"> & Partial<Pick<HmConfig, Flag | "spirits">>;
export function hasExpansion(c: ExpansionSettings) {
  return c.side === "C" || c.side === "D" || EXPANSIONS.some(([key]) => c[key]);
}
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
export function ExpansionRules({ config }: { config?: ExpansionSettings }) {
  if (!config || !hasExpansion(config)) return null;
  return <section className="hm-x-rules"><h3>本局扩展</h3>
    {config.side === "C" && <p><b>C 面 · 中间有洞</b>　中心不能落子。建筑相邻格的顶层有至少四种颜色，得 8 分；否则不得分。其余风景按 A 面算。</p>}
    {config.side === "D" && <p><b>D 面 · 有干旱格</b>　干旱格旁有水就变为普通格。普通格的树按高度得 2、4、9 分，干旱格上的树不计分。至少两格相连的田野，只要有一格在普通格上，整片得 6 分。其余风景按 A 面算。</p>}
    {config.pulse && <p><b>律动</b>　新动物卡也洗进牌堆。图案既能旋转，也能左右镜像；方块仍放在卡上标出的那叠木片上。基础卡照常摆放。</p>}
    {config.sanctuaries && <p><b>保护区</b>　每回合除拿卡外，还可从公开的三块中取一块保护区。建设中的保护区与未完成卡合计最多四个。按卡面从下往上叠好四枚标记，卡会翻面并腾出名额。之后，色带相符的动物卡可把最后一枚方块直接放在这里，不限只数。自然之灵和精灵不能住进保护区。结算时，每个相邻格的顶层若与完成面的任一颜色相同，得 3 分。</p>}
    {config.sprites && <p><b>精灵卡</b>　拿精灵卡就不能再拿动物卡。照印出的图案放两枚紫色方块，放完才腾出卡位。精灵可以与动物或自然之灵同住，先放谁都可以；同格不能有两个精灵。独居每枚 2 分，同住每枚 5 分。</p>}
    {config.trex && <p><b>霸王龙自然之灵</b>　和其他自然之灵一起抽选。白方块入住后，从它出发沿相邻的橙方块数，每只连上的动物得 2 分。分叉照算，绕回同一只不再算。单人模式这张卡额外的太阳数为 0。</p>}
  </section>;
}
export function detailText(id: number) {
  if (isSprite(id)) return "在紫色方块标出的那格安放精灵。每张卡有两枚，放完才腾出卡位。单独一枚得 2 分，与动物或自然之灵同格得 5 分。";
  if (id === 42) return "在田野格放下白方块。从霸王龙开始，沿相邻的橙方块数动物，每只 2 分；同一只不重复计算。";
  const c = card(id);
  if (id >= 100) return "照图案摆好标记，可以旋转或镜像。点自己的卡，再点亮起的格子放动物。";
  if (c.spirit) return "把白方块放到图案指定的格子，这张自然之灵才会在终局得分。";
  return "按图案在版图上摆好标记（可以旋转，树和山的高度要一样），橙色方块所在的格子放动物。分数取卡上最上面一个露出来的数字。";
}
type Sanctuary = NonNullable<HmPlayer["sanctuaries"]>[number];
export function sanctuaryInfo(id: number) { return SANCTUARIES.find(t => t.id === id)!; }
export function safeColor(n: number) { return COLOR[n] ?? ""; }

/** 两面共用实体卡的比例。建设面下方始终有可读的叠放顺序，完成面用两枚真实木片表示颜色。 */
export function SanctuaryCard({ id, owned, onClick, mini = false }: { id: number; owned?: Sanctuary; onClick?: () => void; mini?: boolean }) {
  const info = sanctuaryInfo(id), complete = !!owned?.complete;
  const seq = (complete ? info.colors : info.stack).map(safeColor).join(complete ? "、" : " → ");
  return <button type="button" className={`hm-card hm-x-sanctuary${mini ? " mini" : ""}${complete ? " complete" : ""}`}
    disabled={!onClick} onClick={onClick} data-sanctuary={id} data-face={complete ? "completed" : "construction"}
    aria-label={`${info.zh}，${complete ? "已完成，接纳" : "建设面，从下往上："}${seq}`}>
    <span className="hm-x-arch" aria-hidden="true"/>
    <span className="hm-x-cardtype">{info.zh}</span>
    <span className="hm-x-face-label">{complete ? "已建成" : owned ? "建设中" : "保护区"}</span>
    <svg viewBox="-45 -36 90 63" className="hm-x-stack-preview" aria-hidden="true"><Defs />
      {complete ? info.colors.map((c,i) => <Stack key={i} stack={[c]} x={i ? 17 : -17} y={0} size={17} />) :
        <Stack stack={info.stack} x={0} y={1} size={23} />}
    </svg>
    <span className="hm-x-layers" aria-hidden="true">{(complete ? info.colors : info.stack).map((c,i) =>
      <i key={i} style={{ background: TOP[c][1] }}>{safeColor(c)}</i>)}</span>
    {!mini && <span className="hm-x-caption">{complete ? `已接纳 ${owned?.cubes.length ?? 0} 只动物` : "从左至右 · 自下而上"}</span>}
  </button>;
}
export function PurpleCube({ x, y }: { x: number; y: number }) {
  return <g transform={`translate(${x} ${y})`} className="hm-x-crystal" pointerEvents="none">
    <path d="M0 -11 8 -7 8 2 0 7 -8 2 -8 -7Z" fill="#a46ae3" fillOpacity=".86" stroke="#512471" strokeWidth="1"/>
    <path d="M0 -11 8 -7 0 -2 -8 -7Z" fill="#f0cfff"/><path d="M0 -2 8 -7 8 2 0 7Z" fill="#7e42ba"/>
    <path d="M-6 -5 -3 -3 -3 0" fill="none" stroke="#fff" strokeWidth="1.3"/>
  </g>;
}
