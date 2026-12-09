import { useEffect, useRef, useState } from "react";
import { CS_NIGHT_MESSAGE_LIMIT, type CSNightAction, type CSNightAssist, type CSNightRole } from "../../../../packages/shared/src/cs-protocol.ts";
import EvidenceCard from "./EvidenceCard.tsx";
import { DrawerGrip } from "./CrimeAssist.tsx";

type Cards = { seat: number; clues: string[]; means: string[] };
const roles = { killer: "凶手", accomplice: "帮凶" } as const;

export default function CrimeNightAssist({ role, assist, cards, others, remaining, paused, send, submit }: {
  role: CSNightRole; assist: CSNightAssist; cards: Cards; others: (Cards & { name: string })[];
  remaining: number; paused: boolean; send: (action: CSNightAction) => Promise<void>;
  submit: (clue: string, means: string) => Promise<void>;
}) {
  const [chatOpen, setChatOpen] = useState(false);
  const [hasUnread, setHasUnread] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [chatError, setChatError] = useState("");
  const [pendingPick, setPendingPick] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirm, setConfirm] = useState<{ clue: string; means: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const chatTrigger = useRef<HTMLButtonElement>(null);
  const lastMessageId = assist.messages.at(-1)?.id;
  const lastIncomingId = assist.messages.findLast((line) => line.role !== role)?.id;
  const seenIncoming = useRef(lastIncomingId);
  useEffect(() => {
    if (chatOpen) {
      setHasUnread(false);
      log.current?.scrollTo(0, log.current.scrollHeight);
    } else if (seenIncoming.current !== lastIncomingId) {
      setHasUnread(true);
    }
    seenIncoming.current = lastIncomingId;
  }, [chatOpen, lastIncomingId, lastMessageId]);

  useEffect(() => {
    if (confirm && !dialog.current?.open) dialog.current?.showModal();
    if (!confirm) dialog.current?.close();
  }, [confirm]);

  const pick = async (action: CSNightAction) => {
    setPendingPick(true);
    setError("");
    try { await send(action); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "选牌失败，请重试"); }
    finally { setPendingPick(false); }
  };

  const sendMessage = async () => {
    if (sending || unavailable || !text.trim()) return;
    setSending(true);
    setChatError("");
    try { await send({ type: "message", text }); setText(""); }
    catch (cause) { setChatError(cause instanceof Error ? cause.message : "发送失败，请重试"); }
    finally { setSending(false); }
  };

  const confirmSelection = async () => {
    if (!confirm) return;
    setPendingPick(true);
    try { await submit(confirm.clue, confirm.means); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "提交失败，请重试"); }
    finally { setPendingPick(false); setConfirm(null); }
  };

  const { clue, means } = assist.selected;
  const unavailable = paused || remaining <= 0;
  return <section className="cs-night-team" aria-label="凶手阵营协作">
    <section className="cs-team-work" aria-label="选牌和参考证物">
      <div className="cs-team-identity"><div><strong>你的身份：{roles[role]}</strong><p>{role === "killer" ? "选择一张线索与一张手段" : "点击卡牌，向凶手推荐答案"}</p></div></div>
      <div className="cs-team-legend"><span>凶手选择</span><span>帮凶推荐</span></div>
      <h2>凶手的证物</h2>
      {(["means", "clue"] as const).map((kind) => <div key={kind} className={`cs-team-hand cs-team-${kind}`}>
        <h3>{kind === "means" ? "手段" : "线索"}</h3>
        <div className="cs-card-row">{(kind === "means" ? cards.means : cards.clues).map((card) => <EvidenceCard key={card} name={card} kind={kind}
          selected={assist.selected[kind] === card} recommended={assist.recommended[kind] === card}
          teamPressed={(role === "killer" ? assist.selected : assist.recommended)[kind] === card}
          teamPending={unavailable || pendingPick} onClick={() => void pick({ type: "pick", kind, card })} />)}</div>
      </div>)}
      <section className="cs-night-reference">
        <h2>其他玩家的公开证物</h2>
        {others.map((player) => <article className="cs-player" key={player.seat}>
          <h3>{player.name}</h3>
          <div className="cs-card-row" aria-label="手段">{player.means.map((card) => <EvidenceCard key={card} name={card} kind="means" />)}</div>
          <div className="cs-card-row" aria-label="线索">{player.clues.map((card) => <EvidenceCard key={card} name={card} kind="clue" />)}</div>
        </article>)}
      </section>
    </section>

    <div className="cs-team-actions">
      {role === "killer" && <p className="cs-night-unsubmitted" role="status">{clue && means && `${means}＋${clue} · 尚未提交`}</p>}
      {error && <p className="cs-team-error" role="alert">{error}</p>}
      <button type="button" ref={chatTrigger} className="cs-team-chat-toggle" aria-expanded={chatOpen} aria-controls="cs-team-chat" onClick={() => setChatOpen(!chatOpen)}>
        {chatOpen ? "收起私聊" : "凶手阵营私聊"}{!chatOpen && hasUnread && <i aria-label="有未读私聊" />}
      </button>
      {role === "killer" && <button type="button" className="cs-primary" disabled={unavailable || pendingPick || !clue || !means} onClick={() => setConfirm(clue && means ? { clue, means } : null)}>确认提交</button>}
    </div>

    {chatOpen && <section className="cs-team-chat" id="cs-team-chat" aria-label="凶手阵营私聊" onKeyDown={(event) => {
      if (event.key === "Escape") { setChatOpen(false); chatTrigger.current?.focus(); }
    }}>
      <DrawerGrip label="下滑收起私聊" onClose={() => { setChatOpen(false); chatTrigger.current?.focus({ preventScroll: true }); }} />
      <header><strong>凶手阵营私聊</strong><small>仅双方可见</small></header>
      <div className="cs-team-chat-log" ref={log} role="log">
        {!assist.messages.length && <p>还没有私聊消息</p>}
        {assist.messages.map((line) => <div className={`cs-team-bubble ${line.role}`} key={line.id}><small>{roles[line.role]}</small><p>{line.text}</p></div>)}
      </div>
      {chatError && <p className="cs-team-error" role="alert">{chatError}</p>}
      <form onSubmit={(event) => { event.preventDefault(); void sendMessage(); }}>
        <input value={text} onChange={(event) => setText(event.target.value)} maxLength={CS_NIGHT_MESSAGE_LIMIT} placeholder="输入私聊消息" aria-label="输入私聊消息" disabled={unavailable} />
        <button type="submit" disabled={unavailable || sending || !text.trim()}>发送</button>
      </form>
    </section>}

    <dialog ref={dialog} className="cs-dialog cs-forensic-guide" aria-labelledby="cs-team-confirm" onCancel={(event) => { event.preventDefault(); setConfirm(null); }}>
      {confirm && <section><h2 id="cs-team-confirm">确认作案证物</h2>
        <p>手段 · {confirm.means}</p><p>线索 · {confirm.clue}</p>
        <p>提交后将锁定答案并关闭私聊。</p>
        <div className="cs-team-confirm-actions"><button type="button" onClick={() => setConfirm(null)}>返回选牌</button><button type="button" className="cs-primary" disabled={unavailable || pendingPick || clue !== confirm.clue || means !== confirm.means} onClick={() => void confirmSelection()}>提交答案</button></div>
      </section>}
    </dialog>
  </section>;
}
