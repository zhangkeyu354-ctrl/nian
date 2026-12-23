import React, { useState } from "react";
import type { XBSnapshot } from "../../../../packages/shared/src/xb-protocol.ts";
type Item = NonNullable<XBSnapshot["view"]>["history"][number];
/** 节目回放：每轮一盘磁带，正面是题目，翻面是真解释。 */
export function TruthRecap({ snap }: { snap: XBSnapshot }) {
  const name = (id: string) => snap.players.find((p) => p.id === id)?.name ?? "朋友";
  return (
    <div className="xb-tapes" data-testid="xb-truth-carousel">
      {[...snap.view!.history].reverse().map((h) => <Tape key={h.round} item={h} name={name} />)}
    </div>
  );
}
function Tape({ item: h, name }: { item: Item; name: (id: string) => string }) {
  const [back, setBack] = useState(false);
  const deltas = Object.entries(h.delta).filter(([, d]) => d);
  return (
    <article className="xb-tape-card" data-testid={`xb-truth-card-${h.round}`}>
      <button type="button" className={"xb-cassette " + (back ? "is-flipped" : "")} data-testid={`xb-replay-flip-${h.round}`} aria-pressed={back} onClick={() => setBack(!back)}>
        <span className="xb-cassette-label"><small>第 {h.round} 轮 · {back ? "真解释" : "点一下翻面"}</small>{back ? <span>{h.answer}</span> : <b>{h.question}</b>}</span>
        <span className="xb-reels" aria-hidden="true"><i /><i /></span>
      </button>
      <p>{name(h.guesser)}指认了{name(h.selected)}，{h.selected === h.truth ? "找对了" : `老实人其实是${name(h.truth)}`}{h.challenged ? `；${name(h.challenged)}被喊「你在放屁！」` : ""}。</p>
      <p className="xb-tape-score">{deltas.length ? deltas.map(([id, d]) => <span key={id} className={d < 0 ? "xb-negative" : ""}>{name(id)} {d > 0 ? "+" : "−"}{Math.abs(d)}</span>) : <span>没人加减分</span>}<a href={h.source} target="_blank" rel="noreferrer">查出处</a></p>
    </article>
  );
}
