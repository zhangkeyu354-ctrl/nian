import { useEffect, useRef, useState } from "react";
import { ACTIONS, CASINOS, FIFTY, prizeText, stuck } from "../../../../packages/las-vegas/src/engine.ts";
import type { LvAction, LvSnapshot } from "../../../../packages/las-vegas/src/protocol.ts";

type Review = { title: string; detail: string; label: string };
export function reviewFor(snap: LvSnapshot, me: number, a: LvAction): Review | null {
  if (a.type === "RESTART") return { title: "回到准备页？", detail: "所有人都会离开本局排名页。回到准备页后，房主可以重新设置下一局。", label: "回到准备页" };
  if ("target" in a) {
    const name = snap.players.find(p => p.id === a.target)?.name;
    if (!name) return null;
    return a.type === "TRANSFER_HOST"
      ? { title: "转交房主？", detail: `由${name}接管房间。你会留在桌上，由新房主改设置和开局。`, label: "转交房主" }
      : { title: "移走这个座位？", detail: `${name}将离开这桌，空出一个座位。`, label: "确认移走" };
  }
  const s = snap.view;
  if (!s || me < 0) return null;
  const p = s.players[me];
  const card = (label: string, extra = ""): Review => {
    const c = ACTIONS[p.card!];
    return { title: `打出「${c.name}」？`, detail: `${extra}${c.text}打出后这张牌就用掉了。`, label };
  };
  switch (a.type) {
    case "TAKEOVER": return { title: "请电脑代走？", detail: `电脑将替${snap.players[a.seat].name}做出选择，直到本人操作或当前回合结束。`, label: "请电脑代走" };
    case "PASS": return stuck(s) ? null : { title: "花 1 个筹码跳过？", detail: `这回合不放骰子，留到下次再掷。筹码从 ${p.chips} 个减到 ${p.chips - 1} 个。`, label: "花 1 筹码跳过" };
    case "REROLL": return p.again
      ? { title: "重新掷骰？", detail: "这次的点数会全部作废，不能再选回来。", label: "全部重掷" }
      : card("用牌重掷", "这次的点数会全部作废。");
    case "BACK": return card(`收回 ${a.dice.length} 颗`, `从${CASINOS[a.at]}收回 ${a.dice.length} 颗。`);
    case "PAIR": return card(`放到${CASINOS[a.at]}`, `两颗 ${a.face} 点骰子都会放到${CASINOS[a.at]}。`);
    case "SKIP": return card(a.die === undefined ? "用牌歇一手" : "歇一手并收回", a.die === undefined ? "这次不收回骰子。" : "这次会收回选中的一颗。");
    case "MORE": return card(`加码 ${a.dice.length} 颗`, `往${CASINOS[s.placed!.at]}再放 ${a.dice.length} 颗。`);
    case "TWO": return card("打出行动牌");
    case "EARLY": return card(`选定${CASINOS[a.at]}`);
    case "YES":
      if (s.ask?.k === "third") return card("用牌翻三张");
      if (s.ask?.k === "swap") return card(`换掉 ${s.ask.value} 万`, "换到的金额也可能更小。");
      return null;
    case "FIFTY": {
      if (s.ask?.k !== "fifty") return null;
      const { pos, sum } = s.ask;
      const prize = pos ? prizeText(FIFTY[pos]) : "";
      if (a.go === "stop") return { title: "现在收手？", detail: pos ? `拿走 ${prize}，结束这次猜大小。` : "放弃这次猜大小，不拿奖励。", label: "确认收手" };
      const label = a.go === "high" ? "猜更大" : "猜更小";
      return { title: `下一次${label}？`, detail: `上一次是 ${sum} 点。${pos ? `现在收手能拿 ${prize}。` : ""}猜错或点数相同，这次猜大小的奖励就没了。`, label };
    }
    default: return null;
  }
}

export function Confirm({ review, cancel, submit }: { review: Review; cancel: () => void; submit: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const sent = useRef(false);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className="lv-confirm" ref={ref} aria-labelledby="lv-review-title" aria-describedby="lv-review-detail"
    onCancel={cancel} onClick={e => { if (e.target === e.currentTarget) cancel(); }}>
    <div><h2 id="lv-review-title">{review.title}</h2><p id="lv-review-detail">{review.detail}</p>
      <footer><button type="button" className="lv-btn" data-testid="lv-cancel" onClick={cancel}>返回</button>
        <button type="button" className="lv-btn main" data-testid="lv-confirm" onClick={() => {
          if (sent.current) return;
          sent.current = true;
          submit();
        }}>{review.label}</button></footer>
    </div>
  </dialog>;
}

/** 只保存待选择的动作，桌面版本变化时不能用旧选择提交。 */
export function useReview(snap: LvSnapshot, me: number, busy: boolean, go: (a: LvAction) => Promise<boolean>) {
  const [pending, setPending] = useState<{ action: LvAction; review: Review; key: string } | null>(null);
  const key = `${snap.code}:${snap.match}:${snap.version}:${me}`;
  const cancel = () => setPending(null);
  const act = (action: LvAction) => {
    if (busy) return;
    const review = reviewFor(snap, me, action);
    if (review) setPending({ action, review, key });
    else void go(action);
  };
  const dialog = pending?.key === key && !busy && <Confirm review={pending.review} cancel={cancel}
    submit={() => { cancel(); void go(pending.action); }}/>;
  return { act, dialog };
}
