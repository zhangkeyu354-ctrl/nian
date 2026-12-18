import { CA_EXPANSION_MAX, CA_LIMITS } from "../../../../packages/shared/src/ca-protocol.ts";
import { ANIMALS, BASE_LETTERS, LETTERS, type CaConfig } from "../../../../packages/shared/src/ca/types.ts";
import { fauna } from "./ca-art.tsx";
import "./ca-room-settings.css";

export const CA_DEFAULT_CONFIG: CaConfig = { mode: "standard" };
export const caSeatsFor = (v: CaConfig) => v.landmarks || v.expansionTiles ? CA_EXPANSION_MAX : CA_LIMITS.max;
export const caModeLabel = (v: CaConfig) => (v.mode === "family" ? "家庭玩法" : "标准玩法")
  + (v.landmarks ? " · 地标扩展" : v.expansionTiles ? " · 扩展地块" : "")
  + (v.mode === "standard" && v.expansionWildlife ? " · 扩展动物卡" : "");

export function CaRoomSettings({ value, change, expansionReady, expansionWildlifeReady,
  expansionNotice, expansionWildlifeNotice, seated = 0, disabled = false }: {
    value: CaConfig; change: (v: CaConfig) => void; seated?: number; disabled?: boolean;
    expansionReady: boolean; expansionWildlifeReady: boolean;
    expansionNotice?: string; expansionWildlifeNotice?: string;
}) {
  const letters = value.expansionWildlife ? LETTERS : BASE_LETTERS;
  const lockTiles = seated > CA_LIMITS.max;
  function chooseMode(mode: CaConfig["mode"]) {
    if (mode === value.mode) return;
    if (mode === "family") {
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
  return <fieldset className="ca-room-settings" disabled={disabled} aria-label="卡斯卡迪亚玩法设置">
    <div className="ca-rs-modes" role="group" aria-label="计分玩法">
      <button type="button" data-ca-mode="standard" aria-pressed={value.mode === "standard"} onClick={() => chooseMode("standard")}>标准玩法</button>
      <button type="button" data-ca-mode="family" aria-pressed={value.mode === "family"} onClick={() => chooseMode("family")}>家庭玩法</button>
    </div>
    {value.mode === "family" && <label className="ca-rs-choice">
      <input type="checkbox" checked={value.familyMajority !== false} onChange={e => change({ ...value, familyMajority: e.target.checked })} />
      <span><b>栖息地多数奖励</b><small>保留连片最多的额外加分。</small></span>
    </label>}
    <div className="ca-rs-cap" aria-live="polite"><b>本桌 {caSeatsFor(value)} 席</b><span>{lockTiles ? "已有 5 人以上入座，须保留扩展地块" : "基础 1–4 人，扩展地块 1–6 人"}</span></div>
    <label className="ca-rs-choice">
      <input data-ca-option="landmarks" type="checkbox" checked={!!value.landmarks} disabled={!expansionReady || lockTiles && !!value.landmarks && !value.expansionTiles}
        onChange={e => change({ ...value, landmarks: e.target.checked })} />
      <span><b>地标扩展</b><small>先反序选一块原生地；局中争取各类地标计分。包含扩展地块。</small></span>
    </label>
    <label className="ca-rs-choice">
      <input data-ca-option="expansionTiles" type="checkbox" checked={!!(value.expansionTiles || value.landmarks)} disabled={!expansionReady || !!value.landmarks || lockTiles}
        onChange={e => change({ ...value, expansionTiles: e.target.checked })} />
      <span><b>扩展地块</b><small>可单独开启，不加入地标；5–6 人同桌必选。</small></span>
    </label>
    {!expansionReady && <small>{expansionNotice || "扩展地块与地标暂不可用。"}</small>}
    {value.mode === "standard" && <>
      <label className="ca-rs-choice">
        <input data-ca-option="expansionWildlife" type="checkbox" checked={!!value.expansionWildlife} disabled={!expansionWildlifeReady} onChange={e => wildlife(e.target.checked)} />
        <span><b>扩展动物计分卡 E–G</b><small>解锁下方每种动物的其他卡面，不改变人数。</small></span>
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
  </fieldset>;
}
