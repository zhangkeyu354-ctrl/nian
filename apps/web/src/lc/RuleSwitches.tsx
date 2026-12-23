import type { LCRules } from "../../../../packages/la-cuenta/src/index.ts";

/** 买单时机二选一，加两项本站自创玩法；普通房和派对房的选桌面板共用 */
export function RuleSwitches({ value, disabled, onChange }: { value: LCRules; disabled?: boolean; onChange: (r: Partial<LCRules>) => void }) {
  const when = (own: boolean, name: string, hint: string) => (
    <button type="button" role="radio" aria-checked={!!value.ownTurn === own} disabled={disabled} className="lc-when" data-testid={own ? "lc-when-own" : "lc-when-any"} onClick={() => onChange({ ownTurn: own })}>
      <b>{name}</b><small>{hint}</small>
    </button>
  );
  const row = (key: "short" | "blind", name: string, hint: string) => (
    <button type="button" key={key} role="switch" aria-checked={value[key]} disabled={disabled} className="lc-switch" data-testid={"lc-rule-" + key} onClick={() => onChange({ [key]: !value[key] })}>
      <span><b>{name}</b><small>{hint}</small></span><i aria-hidden="true" />
    </button>
  );
  return <div className="lc-switches">
    <div className="lc-whens" role="radiogroup" aria-label="什么时候能买单"><span>什么时候能买单</span>
      {when(false, "随时抢", "牌数够了，谁都能抢着买")}
      {when(true, "自己回合", "轮到你，才能主动买")}
    </div>
    {row("short", "短局", "每人的钱减半，人多时推荐")}
    {row("blind", "盲账单", "不显示总价，喊买单时才揭晓")}
  </div>;
}
