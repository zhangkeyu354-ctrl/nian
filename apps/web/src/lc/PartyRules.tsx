import type { LCRules } from "../../../../packages/la-cuenta/src/index.ts";
import { RuleSwitches } from "./RuleSwitches.tsx";
import "./party.css";

/** 派对房选桌面板里的买单设置 */
export function LcPartyRules({ value, disabled, onChange }: { value: LCRules; disabled: boolean; onChange: (r: LCRules) => void }) {
  return <div className="lc-party" role="group" aria-label="买单玩法"><RuleSwitches value={value} disabled={disabled} onChange={(r) => onChange({ ...value, ...r })} /></div>;
}
