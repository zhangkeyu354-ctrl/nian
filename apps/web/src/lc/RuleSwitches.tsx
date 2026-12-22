import type { LCRules } from "../../../../packages/la-cuenta/src/index.ts";

/** 两项本站自创玩法；普通房和派对房的选桌面板共用 */
export function RuleSwitches({ value, disabled, onChange }: { value: LCRules; disabled?: boolean; onChange: (r: Partial<LCRules>) => void }) {
  const row = (key: keyof LCRules, name: string, hint: string) => (
    <button type="button" key={key} role="switch" aria-checked={value[key]} disabled={disabled} className="lc-switch" data-testid={"lc-rule-" + key} onClick={() => onChange({ [key]: !value[key] })}>
      <span><b>{name}</b><small>{hint}</small></span><i aria-hidden="true" />
    </button>
  );
  return <div className="lc-switches">
    {row("short", "短局", "每人的钱减半，人多时推荐")}
    {row("blind", "盲账单", "不显示总价，喊买单时才揭晓")}
  </div>;
}
