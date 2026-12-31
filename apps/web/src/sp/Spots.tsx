import { hasRoomInvitation } from "../room-entry-intent.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import { useRoomErrorToast } from "../feel/index.ts";
import "../fonts/zcool-kuaile.css";
import "./spots.css";
import { useSPRoom } from "./sp-net.ts";
import { Table } from "./Table.tsx";
import { Tag } from "./parts.tsx";
import { RULES, Sheet } from "./Rules.tsx";

const storage = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
/** 仅测试用：?sptest_seed= 固定种子（生产服务器会拒绝）。建房后网址会变，所以在载入时就读出来 */
const TEST_SEED = typeof location !== "undefined" ? Number(new URLSearchParams(location.search).get("sptest_seed")) || 0 : 0;

/* ---------- 大厅 ---------- */
const Hero = () => (
  <div className="sp-hero"><img src="/assets/hall/sp-card.webp" alt="" /><b>狗运当骰</b><span>1 到 4 人，约 20 分钟</span></div>
);
function Lobby({ room }: { room: ReturnType<typeof useSPRoom> }) {
  const [name, setName] = useState(storage.get("sp:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("sp:name", n);
  };
  const rulesSheet = rules && (
    <Sheet title="狗运当骰规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat) {
    return (
      <div className="sp-lobby">
        <Hero />
        <p className="sp-sub">掷骰子填满狗狗身上的斑点，院子别超过 7 点！</p>
        <label className="sp-field">
          昵称
          <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="sp-name" />
        </label>
        {s ? (
          <button className="sp-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="sp-claim">
            加入房间 {s.code}
          </button>
        ) : (
          <>
            {!hasRoomInvitation() && <button className="sp-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="sp-create">
              创建房间
            </button>}
            <div className="sp-join">
              <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="sp-code" />
              <button className="sp-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="sp-join">
                加入
              </button>
            </div>
          </>
        )}
        <button className="sp-link" onClick={() => setRules(true)}>
          规则说明
        </button>
        <a className="sp-link" href="/">
          ← 返回游戏大厅
        </a>
        {room.error && <p className="sp-err">{room.error}</p>}
        {rulesSheet}
      </div>
    );
  }
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=sp&room=" + s.code;
  return (
    <div className="sp-lobby">
      <Hero />
      <div className="sp-code">
        房间号 <b data-testid="sp-room-code">{s.code}</b>
        <button
          className="sp-btn sm"
          onClick={() => {
            navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {});
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? "已复制 ✓" : "复制邀请链接"}
        </button>
      </div>
      <div className="sp-seats">
        {Array.from({ length: s.count }, (_, i) => {
          const p = s.players[i];
          return (
            <div key={i} className={`sp-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
              {p ? <Tag name={p.name} seat={i} /> : <span className="sp-tag none">{i + 1}</span>}
              <span className="sp-seat-name">{p ? p.name : "等待加入…"}</span>
              {p &&
                (p.bot ? (
                  <span className="sp-seat-state">
                    人机
                    {host && (
                      <button className="sp-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                  </span>
                ) : (
                  <span className="sp-seat-state">
                    {i === 0 ? "房主 · " : ""}
                    {p.ready ? "已准备" : "未准备"}
                    {p.connected ? "" : " · 离线"}
                    {host && i > 0 && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
                  </span>
                ))}
            </div>
          );
        })}
      </div>
      {host && !full && s.count > 1 && (
        <button className="sp-btn" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="sp-add-bot">
          加一个人机补位
        </button>
      )}
      {host ? (
        <>
          <div className="sp-row">
            <span>人数</span>
            {[1, 2, 3, 4].map((n) => (
              <button key={n} className={`sp-chip${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={`sp-count-${n}`}>
                {n === 1 ? "单人" : n + " 人"}
              </button>
            ))}
          </div>
          <div className="sp-row">
            <span>把戏</span>
            <button className={`sp-chip${s.tricks === "beginner" ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", tricks: "beginner" })}>
              新手推荐
            </button>
            <button className={`sp-chip${s.tricks === "random" ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", tricks: "random" })} data-testid="sp-tricks-random">
              随机组合
            </button>
          </div>
        </>
      ) : (
        <p className="sp-sub">
          {s.count === 1 ? "单人模式" : s.count + " 人局"} · {s.tricks === "beginner" ? "新手推荐把戏" : "随机把戏"}
        </p>
      )}
      <p className="sp-sub small">
        {s.count === 1 ? "单人：对手是假想玩家 Aila，先完成 6 只狗的一方获胜" : s.tricks === "beginner" ? "嚎叫 · 散步 · 奔跑 · 打滚 · 捡球 · 讨食" : "嚎叫、打滚 + 绿蓝黄紫各随机一块"}
      </p>
      <button className={`sp-btn ${me.ready ? "" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="sp-ready">
        {me.ready ? "取消准备" : "准备"}
      </button>
      {host && (
        <button className="sp-btn main" disabled={!allReady || room.pending} onClick={() => { const seed = TEST_SEED; room.act(seed ? { type: "START", seed } : { type: "START" }); }} data-testid="sp-start">
          {allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}
        </button>
      )}
      <button className="sp-link" onClick={() => setRules(true)}>
        规则说明
      </button>
      <button className="sp-link" onClick={() => room.act({ type: "LEAVE" })}>
        离开房间
      </button>
      {room.error && <p className="sp-err">{room.error}</p>}
      {rulesSheet}
    </div>
  );
}

export function Spots(credentials: { code?: string; token?: string } = {}) {
  const room = useSPRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useEffect(() => {
    document.title = "狗运当骰 · 再来一局";
  }, []);
  return tokenRoomView(room, "sp", !!credentials.code, "sp-ghost", s?.view && s.mySeat ? <Table room={room} /> : (
    <div className="sp-app lobby">
      {!room.online && <div className="sp-offline">正在连接服务器…</div>}
      <Lobby room={room} />
    </div>
  ), ".sp-room-tools");
}
