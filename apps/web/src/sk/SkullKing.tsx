import { hasRoomInvitation } from "../room-entry-intent.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import "../fonts/zcool-xiaowei.css";
import "./skull-king.css";
import { useSKRoom } from "./sk-net.ts";
import { useRoomErrorToast } from "../feel/index.ts";
import { SCHEDULES, countsFor, type ScheduleKey } from "../../../../packages/skull-king/src/index.ts";
import { Logo, RULES, Sheet, storage, type Room } from "./parts.tsx";
import { Table } from "./Table.tsx";

/* ---------------- 大厅 ---------------- */
function Toggle({ on, label, desc, onClick, disabled }: { on: boolean; label: string; desc: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={`sk-toggle${on ? " on" : ""}`} onClick={onClick} disabled={disabled}>
      <span className="sk-toggle-dot" />
      <span>
        <b>{label}</b>
        <small>{desc}</small>
      </span>
    </button>
  );
}

function Lobby({ room }: { room: Room }) {
  const [name, setName] = useState(storage.get("sk:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("sk:name", n);
  };
  const rulesSheet = rules && (
    <Sheet title="骷髅王 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat) {
    return (
      <div className="sk-lobby">
        <Logo />
        <p className="sk-sub">2–8 人 · 海盗吃墩 · 猜中几墩才得分</p>
        <label className="sk-field">
          昵称
          <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="sk-name" />
        </label>
        {s ? (
          <button className="sk-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="sk-claim">
            加入房间 {s.code}
          </button>
        ) : (
          <>
            {!hasRoomInvitation() && <button className="sk-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="sk-create">
              创建房间
            </button>}
            <div className="sk-join">
              <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="sk-code" />
              <button className="sk-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="sk-join">
                加入
              </button>
            </div>
          </>
        )}
        <button className="sk-link" onClick={() => setRules(true)}>
           规则说明
        </button>
        <a className="sk-link" href="/">
          ← 返回游戏大厅
        </a>
        {room.error && <p className="sk-err">{room.error}</p>}
        {rulesSheet}
      </div>
    );
  }
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=sk&room=" + s.code;
  const st = s.settings;
  const set = (patch: Omit<Extract<Parameters<Room["act"]>[0], { type: "SET_SETTINGS" }>, "type">) => room.act({ type: "SET_SETTINGS", ...patch });
  const counts = countsFor(s.count, st);
  return (
    <div className="sk-lobby">
      <Logo />
      <div className="sk-code">
        房间号 <b data-testid="sk-room-code">{s.code}</b>
        <button className="sk-btn sm" onClick={() => navigator.clipboard?.writeText(link).catch(() => {})}>
          复制邀请链接
        </button>
      </div>
      <div className="sk-seats">
        {Array.from({ length: s.count }, (_, i) => {
          const p = s.players[i];
          return (
            <div key={i} className={`sk-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
              <span className="sk-seat-no">{i + 1}</span>
              <span>{p ? p.name : "等待加入…"}</span>
              {p &&
                (p.bot ? (
                  <span className="sk-seat-state">
                     人机
                    {host && (
                      <button className="sk-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="sk-seat-state">
                    {i === 0 ? "船长 · " : ""}
                    {p.ready ? "已准备" : "未准备"}
                    {p.connected ? "" : " · 离线"}
                    {host && i > 0 && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
                  </span>
                ))}
            </div>
          );
        })}
      </div>
      {host && !full && (
        <button className="sk-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="sk-add-bot">
           添加人机
        </button>
      )}
      <div className="sk-settings">
        <div className="sk-row">
          <span>人数</span>
          {[2, 3, 4, 5, 6, 7, 8].map((n) => (
            <button key={n} className={`sk-chip${s.count === n ? " on" : ""}`} disabled={!host || n < s.players.length || room.pending} onClick={() => set({ count: n })} data-testid={`sk-count-${n}`}>
              {n}
            </button>
          ))}
        </div>
        <div className="sk-row">
          <span>计分</span>
          <button className={`sk-chip${st.scoring === "skull" ? " on" : ""}`} disabled={!host} onClick={() => set({ scoring: "skull" })}>
            骷髅王计分
          </button>
          <button className={`sk-chip${st.scoring === "rascal" ? " on" : ""}`} disabled={!host} onClick={() => set({ scoring: "rascal" })}>
            无赖计分
          </button>
        </div>
        <div className="sk-row">
          <span>轮数</span>
          {(Object.keys(SCHEDULES) as ScheduleKey[]).map((k) => (
            <button key={k} className={`sk-chip${st.schedule === k ? " on" : ""}`} disabled={!host} onClick={() => set({ schedule: k })}>
              {SCHEDULES[k].name}
            </button>
          ))}
        </div>
        <p className="sk-sub small">
          {SCHEDULES[st.schedule].desc} → 本局每轮张数：{counts.join("、")}
        </p>
        <div className="sk-toggles">
          {st.scoring === "rascal" && <Toggle on={st.cannon} label="炮弹规则" desc="下注后选霰弹或炮弹" disabled={!host} onClick={() => set({ cannon: !st.cannon })} />}
          <Toggle on={st.kraken} label="克拉肯" desc="整墩作废" disabled={!host} onClick={() => set({ kraken: !st.kraken })} />
          <Toggle on={st.whale} label="白鲸" desc="特殊牌失效，只比数字" disabled={!host} onClick={() => set({ whale: !st.whale })} />
          <Toggle on={st.loot} label="战利品" desc="结盟各 +20" disabled={!host} onClick={() => set({ loot: !st.loot })} />
          <Toggle on={st.abilities} label="海盗技能" desc="海盗赢墩发动技能" disabled={!host} onClick={() => set({ abilities: !st.abilities })} />
        </div>
        {s.count === 2 && <p className="sk-sub small">双人局会加入「灰胡子幽灵」一起出牌（官方双人规则）</p>}
        {!host && <p className="sk-sub small">只有船长（房主）能改设置</p>}
      </div>
      <button className={`sk-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="sk-ready">
        {me.ready ? "取消准备" : "准备"}
      </button>
      {host && (
        <button className="sk-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })} data-testid="sk-start">
          {allReady ? "开船" : full ? "等待所有人准备" : "等待玩家加入"}
        </button>
      )}
      <button className="sk-link" onClick={() => setRules(true)}>
         规则说明
      </button>
      <button className="sk-link" onClick={() => room.act({ type: "LEAVE" })}>
        离开房间
      </button>
      {room.error && <p className="sk-err">{room.error}</p>}
      {rulesSheet}
    </div>
  );
}

export function SkullKing(credentials: { code?: string; token?: string } = {}) {
  const room = useSKRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  useEffect(() => {
    document.title = "骷髅王 · 桌游";
  }, []);
  return tokenRoomView(room, "sk", !!credentials.code, v ? "sk-icon-btn" : "sk-btn", (
    <div className="sk-root">
      {!room.online && <div className="sk-offline">连接中…</div>}
      {room.snapshot?.kicked ? (
        <div className="sk-kicked" data-testid="sk-kicked">
          <b>你已被移出本局</b>
          <p>你太久没有操作，大家让人机接替了你的座位，这局会由人机替你打完。</p>
          {credentials.code ? (
            <p>这局结束后会自动回到房间，语音不受影响，等一下就好。</p>
          ) : (
            <a className="sk-btn main" href="/?game=sk">回到骷髅王大厅</a>
          )}
        </div>
      ) : v ? <Table room={room} v={v} /> : <Lobby room={room} />}
    </div>
  ), v ? ".skt-room" : undefined);
}
