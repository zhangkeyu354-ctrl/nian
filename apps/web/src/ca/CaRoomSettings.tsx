import { useId } from "react";
import { CA_EXPANSION_MAX, CA_LIMITS } from "../../../../packages/shared/src/ca-protocol.ts";
import { ANIMALS, BASE_LETTERS, LETTERS, type CaConfig } from "../../../../packages/shared/src/ca/types.ts";
import { QUICK_MIN_PLAYERS, QUICK_SCENARIO_NOTICE } from "../../../../packages/shared/src/ca/quick.ts";
import { CA_MODE_LABELS } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { caScenario, configureCaScenario, scenarioTitle, type CaScenario } from "../../../../packages/shared/src/ca/scenario-catalog.ts";
import { ScenarioSelection, ScenarioTargets } from "./CaScenarioUi.tsx";
import { fauna } from "./ca-art.tsx";
import "./ca-room-settings.css";

export const CA_DEFAULT_CONFIG: CaConfig = { mode: "standard" };
export const caMinimumFor = (v: CaConfig) => v.quick ? QUICK_MIN_PLAYERS : CA_LIMITS.min;
export const caSeatsFor = (v: CaConfig) => v.landmarks || v.expansionTiles ? CA_EXPANSION_MAX : CA_LIMITS.max;
export const caModeLabel = (v: CaConfig) => (v.scenarioId && caScenario(v.scenarioId) ? scenarioTitle(caScenario(v.scenarioId)!) : CA_MODE_LABELS[v.mode])
  + (v.landmarks ? " · 地标扩展" : v.expansionTiles ? " · 扩展地块" : "")
  + (v.mode === "standard" && v.expansionWildlife ? " · 扩展动物卡" : "")
  + (v.quick ? " · 快速局" : "");

const stocks = [
  { id: "base", label: "基础地块", detail: "不加地标", max: CA_LIMITS.max },
  { id: "expansionTiles", label: "只加扩展地块", detail: "原有玩法不变", max: CA_EXPANSION_MAX },
  { id: "landmarks", label: "地标玩法", detail: "先选原生地，再争取地标", max: CA_EXPANSION_MAX },
] as const;

export function CaRoomSettings({ value, change, expansionReady, expansionWildlifeReady,
  expansionNotice, expansionWildlifeNotice, seated = 0, disabled = false }: {
    value: CaConfig; change: (v: CaConfig) => void; seated?: number; disabled?: boolean;
    expansionReady: boolean; expansionWildlifeReady: boolean;
    expansionNotice?: string; expansionWildlifeNotice?: string;
}) {
  const scenario = caScenario(value.scenarioId);
  const letters = value.expansionWildlife ? LETTERS : BASE_LETTERS;
  const lockTiles = seated > CA_LIMITS.max;
  const group = useId();
  const stock = value.landmarks ? "landmarks" : value.expansionTiles ? "expansionTiles" : "base";
  function chooseMode(mode: CaConfig["mode"]) {
    if (mode === value.mode) return;
    if (mode !== "standard") {
      const next = { ...value, mode };
      delete next.cards; delete next.expansionWildlife;
      change(next);
    } else change({ ...value, mode });
  }
  function wildlife(enabled: boolean) {
    const cards = { ...value.cards };
    if (!enabled) for (const animal of ANIMALS) {
      if (!BASE_LETTERS.some(letter => letter === cards[animal])) delete cards[animal];
    }
    change({ ...value, expansionWildlife: enabled, cards });
  }
  const outOfScope=(s:CaScenario)=>s.edition==="base"?lockTiles:!expansionReady||!expansionWildlifeReady;
  function chooseScenario(id:string) {
    if(value.quick)return;
    if(!id){change(lockTiles?{...CA_DEFAULT_CONFIG,expansionTiles:true}:{...CA_DEFAULT_CONFIG});return;}
    const next=caScenario(id);
    if(next&&!next.checkRequired&&!outOfScope(next))change(configureCaScenario(next));
  }
  return <fieldset className="ca-room-settings" disabled={disabled} aria-label="卡斯卡迪亚玩法设置">
    <ScenarioSelection selected={scenario?.id} choose={chooseScenario} outOfScope={outOfScope} quickActive={!!value.quick}/>
    {scenario ? <>
      <ScenarioTargets scenario={scenario} record/>
      <small data-ca-variant-notice>{QUICK_SCENARIO_NOTICE}。要开快速局，请先切回普通对局。</small>
      <div className="ca-rs-cap"><b>本桌 {caSeatsFor(value)} 席</b><span>动物计分卡已由剧本指定{value.landmarks?" · 同一地标卡可由不同玩家选取":""}</span></div>
    </> : <>
    <div className="ca-rs-modes" role="group" aria-label="怎么计分">
      <button type="button" data-ca-mode="standard" aria-label="标准玩法" aria-describedby={group+"-standard"} aria-pressed={value.mode === "standard"} onClick={() => chooseMode("standard")}>
        <b>标准玩法</b><small id={group+"-standard"}>每种动物用自己的计分卡</small>
      </button>
      <button type="button" data-ca-mode="family" aria-label="家庭玩法" aria-describedby={group+"-family"} aria-pressed={value.mode === "family"} onClick={() => chooseMode("family")}>
        <b>家庭玩法</b><small id={group+"-family"}>用同一套简化计分</small>
      </button>
      <button type="button" data-ca-mode="intermediate" aria-label="中级玩法" aria-describedby={group+"-intermediate"} aria-pressed={value.mode === "intermediate"} onClick={() => chooseMode("intermediate")}>
        <b>中级玩法</b><small id={group+"-intermediate"}>两只成群才得分</small>
      </button>
    </div>
    {value.mode !== "standard" && <label className="ca-rs-choice">
      <input type="checkbox" checked={value.familyMajority !== false} onChange={e => change({ ...value, familyMajority: e.target.checked })} />
      <span><b>栖息地多数奖励</b><small>保留连片最多的额外加分。</small></span>
    </label>}
    <label className="ca-rs-choice">
      <input data-ca-option="quick" type="checkbox" checked={!!value.quick} onChange={e=>change({...value,quick:e.target.checked})}/>
      <span><b>快速局</b><small>至少两席。15 次公共市场行动，另有五组个人供应可在空档补放。{QUICK_SCENARIO_NOTICE}。</small></span>
    </label>
    <div className="ca-rs-stock" role="radiogroup" aria-label="用哪些地块">
      {stocks.map(({id,label,detail,max}) => <label key={id} className="ca-rs-preset">
        <input data-ca-option={id} name={group+"-stock"} type="radio" checked={id===stock}
          disabled={id==="base"?lockTiles:!expansionReady}
          onChange={()=>change({...value,landmarks:id==="landmarks",expansionTiles:id!=="base"})} />
        <span><b>{label}</b><small>{detail}</small></span><span className="ca-rs-stock-size">1–{max} 人</span>
      </label>)}
    </div>
    <div className="ca-rs-cap" aria-live="polite"><b>本桌 {caSeatsFor(value)} 席</b><span>{lockTiles ? "已入座超过 4 人，需保留扩展地块" : value.landmarks ? "已包含扩展地块" : "不含地标计分"}</span></div>
    {!expansionReady && <small>{expansionNotice || "扩展地块与地标暂不可用。"}</small>}
    {value.mode === "standard" && <>
      <label className="ca-rs-choice">
        <input data-ca-option="expansionWildlife" type="checkbox" checked={!!value.expansionWildlife} disabled={!expansionWildlifeReady} onChange={e => wildlife(e.target.checked)} />
        <span><b>扩展动物计分卡 E–G</b><small>可单独加入标准玩法。下方按动物选 E–G，人数不变。</small></span>
      </label>
      {!expansionWildlifeReady && <small>{expansionWildlifeNotice || "扩展动物计分卡暂不可用。"}</small>}
      <details className="ca-rs-cards" open={value.expansionWildlife || undefined}>
        <summary>每种动物的计分卡 <small>{ANIMALS.map(a => value.cards?.[a] ?? "A").join(" · ")}</small></summary>
        <div className="ca-rs-grid">
          {ANIMALS.map(a => <label key={a}>{fauna[a]}<select data-ca-card={a} value={value.cards?.[a] ?? "A"} onChange={e => {
            const selected = letters.find(letter => letter === e.target.value);
            if (selected) change({ ...value, cards: { ...value.cards, [a]: selected } });
          }}>{letters.map(letter => <option key={letter} value={letter}>{letter} 卡</option>)}</select></label>)}
        </div>
      </details>
    </>}
    </>}
  </fieldset>;
}
