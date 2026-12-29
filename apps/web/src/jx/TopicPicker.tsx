/** JinxO 选题目：候场里房主选，其他人看得到选了哪种 */
import type { JXTopicMode } from "../../../../packages/jinxo/src/index.ts";
import "./topics.css";

const MODES: { id: JXTopicMode; name: string; note: string }[] = [
  { id: "standard", name: "标准", note: "答案好想，容易撞到一起" },
  { id: "mixed", name: "混合", note: "标准题和进阶题各一半" },
  { id: "advanced", name: "进阶", note: "题目偏门，难撞，看大家的脑洞" },
];

type Props = {
  value?: JXTopicMode; ballot?: boolean; locked?: boolean; disabled?: boolean;
  onChange?: (m: JXTopicMode) => void; onBallotChange?: (enabled: boolean) => void;
};
export function TopicPicker({ value = "standard", ballot = false, locked, disabled, onChange, onBallotChange }: Props) {
  const now = MODES.find((m) => m.id === value) ?? MODES[0];
  return (
    <div className="jx-settings"><div className="jx-mode">
      <div className="jx-mode-head"><b>题目{locked ? "：" + now.name : ""}</b><small aria-live="polite">{now.note}</small></div>
      {!locked && (
        <div className="jx-mode-row" role="radiogroup" aria-label="题目">
          {MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={m.id === now.id} className="jx-mode-pick" disabled={disabled} onClick={() => m.id !== now.id && onChange?.(m.id)}>{m.name}</button>)}
        </div>
      )}
    </div>
    <div className="jx-mode">
      <div className="jx-mode-head"><b>选题方式{locked ? "：" + (ballot ? "全员投票" : "轮流选题") : ""}</b></div>
      {!locked && <div className="jx-mode-row jx-mode-pair" role="radiogroup" aria-label="选题方式">
        {[false, true].map((on) => <button key={String(on)} type="button" role="radio" aria-checked={ballot === on} className="jx-mode-pick" disabled={disabled} onClick={() => ballot !== on && onBallotChange?.(on)}>{on ? "全员投票" : "轮流选题"}</button>)}
      </div>}
      <p className="jx-mode-note" aria-live="polite">{ballot ? "每次出 10 个话题，每人投 1 票；票最多的话题入选。" : "每次出 3 个话题，这次你挑，下个话题换下一位挑。"}</p>
    </div></div>
  );
}
