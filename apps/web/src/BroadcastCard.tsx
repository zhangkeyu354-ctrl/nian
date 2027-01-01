import { useRef, useState } from "react";
import "./broadcast-card.css";

type Mode = "maintenance" | "message";
const maintenance = (minutes: number) => `接下来约 ${minutes} 分钟进行服务器维护和更新，可能会断线。请大家先结束手上这局，${minutes} 分钟后再继续玩，谢谢！`;
export function BroadcastCard({ adminKey }: { adminKey: string }) {
  const [mode, setMode] = useState<Mode>("maintenance");
  const [minutes, setMinutes] = useState(15);
  const [maintenanceDraft, setMaintenanceDraft] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [draft, setDraft] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const text = mode === "maintenance" ? (maintenanceDraft ?? maintenance(minutes)) : draft;
  const changeMode = (next: Mode) => { setMode(next); setMsg(""); };
  async function send(clear: boolean) {
    if (locked.current || (!clear && !text.trim())) return;
    locked.current = true; setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/admin/broadcast", {
        method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + adminKey },
        body: JSON.stringify(clear ? { clear: true } : { kind: mode, ...(mode === "message" && title.trim() ? { title: title.trim() } : {}), text: text.trim(), minutes }),
      });
      const d = await res.json();
      if (!res.ok || !d.ok) throw Error(d.error || "发送失败");
      setMsg(clear ? "广播已撤回。" : `已发出。接下来 ${minutes} 分钟内进入网站的玩家也能看到。`);
    } catch (err) { setMsg(err instanceof TypeError ? "没有连上网站，请稍后重试。" : err instanceof Error ? err.message : "发送失败"); }
    finally { locked.current = false; setBusy(false); }
  }
  return (
    <section className="status-card cast-panel" data-testid="broadcast-card">
      <h2>全站播报 <small>仅站长可发送</small></h2>
      <fieldset disabled={busy}><legend>播报类型</legend>
        <div className="cast-options" aria-label="播报类型">
          <button type="button" aria-pressed={mode === "maintenance"} onClick={() => changeMode("maintenance")}>维护提醒</button>
          <button type="button" aria-pressed={mode === "message"} onClick={() => changeMode("message")}>自定义消息</button>
        </div>
        {mode === "message" && <><label htmlFor="cast-title">标题（选填）</label><input id="cast-title" type="text" maxLength={32} value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：今日上新" /></>}
        <label htmlFor="cast-text">{mode === "message" ? "想对玩家说什么？" : "维护提醒内容"}</label>
        <textarea id="cast-text" value={text} maxLength={200} rows={3} placeholder="例如：新游戏《掼蛋》已上线，在大厅可以开桌啦！" onChange={e => mode === "message" ? setDraft(e.target.value) : setMaintenanceDraft(e.target.value)} />
        <div className="cast-help"><small>{mode === "message" ? "按原文发送，不显示重连倒计时。" : "玩家会看到维护倒计时。"}</small><small>{text.length}/200</small></div>
        <p className="cast-label">显示多久</p>
        <div className="cast-options" aria-label="显示时长">
          {[5, 10, 15, 30].map(m => <button type="button" key={m} aria-pressed={minutes === m} onClick={() => setMinutes(m)}>{m} 分钟</button>)}
        </div>
        {text.trim() && <div className="cast-preview"><small>玩家看到的内容</small><span>📢 {mode === "message" && title.trim() && <strong>{title.trim()}：</strong>}{text.trim()}{mode === "maintenance" && <b>{minutes}:00</b>}</span></div>}
        <small>发送会替换上一条广播；在大厅和房间内都能收到。</small>
        <div className="cast-actions"><button className="cast-primary" type="button" data-testid="broadcast-send" disabled={!text.trim()} onClick={() => void send(false)}>{busy ? "处理中…" : "发给所有在线玩家"}</button><button type="button" onClick={() => void send(true)}>撤回当前广播</button></div>
      </fieldset>
      <p role="status" className="cast-result">{msg}</p>
    </section>
  );
}
