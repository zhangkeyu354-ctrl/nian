/** 两种不同的票：匿名选一道话题，以及逐条判定「这个答案算不算」。 */
import { useEffect } from "react";
import { Emblem } from "./Art.tsx";
import { cue, buzz } from "./sfx.ts";
import type { Room, View } from "./parts.tsx";
import "./ballots.css";

export function TopicBallot({ room, v }: { room: Room; v: View }) {
  const card = v.card;
  useEffect(() => { cue("page"); }, [card?.id]);
  if (!card) return null;
  const mine = v.topicVote, count = v.players.length;
  const cast = (index: number) => {
    if (room.pending || index === mine) return;
    cue("pick"); buzz(12); void room.act({ type: "TOPIC_VOTE", index, cardId: card.id });
  };
  return <div className="jx-poll-zone">
    <section className="jx-poll jx-topic-ballot" aria-label="全员投票选题">
      <header className="jx-poll-head">
        <div><small>第 {v.topicIndex + 1} 个话题 · 全员选题</small><h2>这次想写哪一道？</h2></div>
        <span className="jx-poll-count" role="status">已投 {v.topicVoted}/{count}</span>
      </header>
      <div className="jx-poll-scroll">
        <div className="jx-poll-options" role="group" aria-label="十个候选话题">
          {card.topics.map((topic, i) => <button type="button" key={i} aria-pressed={mine === i} disabled={room.pending} onClick={() => cast(i)}>
            <span className="jx-opt-no" aria-hidden="true">{mine === i ? "✓" : String(i + 1).padStart(2, "0")}</span>
            <span>{topic}</span>
          </button>)}
        </div>
      </div>
      <footer className="jx-poll-foot"><strong role="status">{mine == null ? "点一道投票" : "已投票，还能改选"}</strong><span>限时 40 秒，投齐即开题。票最多的入选；并列或无人投票时抽签。</span></footer>
    </section>
  </div>;
}

export function ClaimVotes({ room, v, me }: { room: Room; v: View; me: number }) {
  const call = v.call!;
  const eligible = v.players.length - 1, majority = Math.floor(eligible / 2) + 1;
  const claims = call.claims.filter(k => !k.auto);
  const undecided = claims.filter(k => k.seat !== me && !(me in k.votes)).length;
  return <div className="jx-poll-zone">
    <section className="jx-poll jx-claim-votes" aria-label="认领表决">
      <header className="jx-poll-head">
        <div><small>{v.players[call.seat].name}喊出的答案</small><h2>「{call.text}」</h2></div>
        <span className="jx-poll-count" role="status">{undecided ? "待投 " + undecided + " 项" : "无需再投"}</span>
      </header>
      <p className="jx-claim-rule">同一个东西，才算一样。每项由认领人以外的 {eligible} 人表决，至少 <b>{majority} 票赞成</b>才算。</p>
      <div className="jx-poll-scroll"><ul className="jx-claim-list">
        {claims.map(k => {
          const own = me === k.seat, answer = v.boards[k.seat][k.cell]?.text ?? "", n = Object.keys(k.votes).length;
          const vote = (ok: boolean) => { if (!room.pending && k.votes[me] !== ok) { cue("vote"); buzz(10); void room.act({ type: "VOTE", target: k.seat, ok }); } };
          return <li key={k.seat} data-claim-seat={k.seat}>
            <div className="jx-claim-info"><Emblem i={k.seat} /><div><small>{own ? "你" : v.players[k.seat].name}认领</small><strong>「{answer}」</strong></div><span>已投 {n}/{eligible}</span></div>
            {own ? <div className="jx-own-claim">自己的认领不投票</div> : <div className="jx-ballot jx-claim-actions" role="group" aria-label={"判定「" + answer + "」"}>
              <button type="button" aria-label="算一样" aria-pressed={k.votes[me] === true} disabled={room.pending} onClick={() => vote(true)}>算一样</button>
              <button type="button" aria-label="不算" aria-pressed={k.votes[me] === false} disabled={room.pending} onClick={() => vote(false)}>不算</button>
            </div>}
          </li>;
        })}
      </ul></div>
      <footer className="jx-poll-foot"><span>20 秒内可改票。投齐提前结算；平票或赞成不足，都不算配对。</span></footer>
    </section>
  </div>;
}
