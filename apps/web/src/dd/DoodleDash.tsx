import { hasRoomInvitation } from "../room-entry-intent.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import "./doodle-dash.css";
import "./studio.css";
import { useDDRoom } from "./dd-net.ts";
import { useSeenSync } from "../seen.ts";
import { Logo } from "./art.tsx";
import { RULES, SEAT_COLORS, Sheet, initial } from "./kit.tsx";
import { Game } from "./Table.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { roundsFor, type WordPack } from "../../../../packages/doodle-dash/src/index.ts";

type Room = ReturnType<typeof useDDRoom>;
const WORD_PACK_OPTIONS: { id: WordPack; title: string; detail: string }[] = [
  { id: "classic", title: "经典词库", detail: "原来的日常词语" },
  { id: "idiom", title: "成语挑战", detail: "看图猜成语" },
  { id: "sayings", title: "歇后语·俗语", detail: "老话新画" },
  { id: "slang", title: "网络热词", detail: "把梗画出来" },
  { id: "mixed", title: "全部混合", detail: "所有类别随机" },
];

const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

/* ---------------- 大厅 ---------------- */
function Hero() {
  return (
    <div className="dd-hero">
      <Logo />
    </div>
  );
}
function Lobby({ room }: { room: Room }) {
  const [name, setName] = useState(storage.get("dd:name") ?? storage.get("tc:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("dd:name", n);
  };
  const sheet = rules && (
    <Sheet title="秒懂 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat)
    return (
      <div className="dd-lobby">
        <Hero />
        <p className="dd-tagline">3–7 人 · 约 20 分钟 · 抢着画，谁先画完谁先被猜</p>
        <div className="dd-card">
          <label className="dd-field">
            <span>昵称</span>
            <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="dd-name" />
          </label>
          {s ? (
            <button className="dd-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="dd-claim">
              加入房间 {s.code}
            </button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="dd-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="dd-create">
                创建房间
              </button>}
              <div className="dd-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="dd-code" />
                <button className="dd-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="dd-join">
                  加入
                </button>
              </div>
            </>
          )}
          {room.error && <p className="dd-err">{room.error}</p>}
        </div>
        <div className="dd-links">
          <button className="dd-link" onClick={() => setRules(true)}>
            规则说明
          </button>
          <a className="dd-link" href="/">
            返回游戏大厅
          </a>
        </div>
        {sheet}
      </div>
    );
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=dd&room=" + s.code;
  return (
    <div className="dd-lobby">
      <Hero />
      <div className="dd-card">
        <div className="dd-code">
          <span>房间号</span>
          <b data-testid="dd-room-code">{s.code}</b>
          <button
            className="dd-btn sm"
            onClick={() => {
              navigator.clipboard?.writeText(link).then(() => { setCopied(true); toast("已复制邀请链接", "success"); }, () => {});
              setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? "已复制" : "复制邀请链接"}
          </button>
        </div>
        <div className="dd-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <div key={i} className={`dd-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
                <span className="dd-ava" style={{ background: p ? SEAT_COLORS[i] : undefined }}>
                  {p ? initial(p.name) : i + 1}
                </span>
                <span className="dd-seat-name">{p ? p.name : "等待加入…"}</span>
                {p && (
                  <span className="dd-seat-state">
                    {p.bot ? "人机" : (i === 0 ? "房主 · " : "") + (p.ready ? "已准备" : "未准备") + (p.connected ? "" : " · 离线")}
                    {host && p.bot && (
                      <button className="dd-btn xs" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                    {host && i > 0 && !p.bot && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {host && !full && (
          <button className="dd-btn ghost" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="dd-add-bot">
            添加人机补位
          </button>
        )}
        {host ? (
          <>
            <div className="dd-row">
              <span>人数</span>
              <div className="dd-chips">
                {[3, 4, 5, 6, 7].map((n) => (
                  <button key={n} className={`dd-pill${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={`dd-count-${n}`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="dd-row">
              <span>模式</span>
              <div className="dd-chips">
                <button className={`dd-pill dd-wide${!s.family ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", family: false })}>
                  标准
                </button>
                <button className={`dd-pill dd-wide${s.family ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", family: true })} data-testid="dd-family">
                  家庭（不出标星词）
                </button>
              </div>
            </div>
            <div className="dd-word-packs">
              <span className="dd-pack-label">题目词库</span>
              <div className="dd-pack-grid" role="group" aria-label="题目词库">
                {WORD_PACK_OPTIONS.map(option => {
                  const selected = (s.wordPack ?? "classic") === option.id;
                  return <button key={option.id} className={`dd-pill dd-wide dd-pack-option${selected ? " on" : ""}`}
                    aria-pressed={selected} disabled={room.pending} data-testid={`dd-pack-${option.id}`}
                    onClick={() => room.act({ type: "SET_SETTINGS", wordPack: option.id })}>
                      <b>{option.title}</b><small>{option.detail}</small>
                    </button>;
                })}
              </div>
              {s.family && (s.wordPack ?? "classic") !== "classic" && <p className="dd-note">家庭模式只屏蔽标星词，主题词可能仍有挑战。</p>}
            </div>
          </>
        ) : (
          <p className="dd-note">
            {s.count} 人局 · {s.family ? "家庭模式" : "标准模式"} · {WORD_PACK_OPTIONS.find(o => o.id === (s.wordPack ?? "classic"))?.title ?? "经典词库"}
          </p>
        )}
        <p className="dd-note">
          共 {roundsFor(s.count)} 轮，每人当 {roundsFor(s.count) / s.count} 次猜词者
        </p>
        {room.settingNotice && <p className="dd-setting-notice" role="status">{room.settingNotice}</p>}
        <button className={`dd-btn ${me.ready ? "ghost" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="dd-ready">
          {me.ready ? "取消准备" : "准备"}
        </button>
        {host && (
          <button className="dd-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })} data-testid="dd-start">
            {allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}
          </button>
        )}
        {room.error && <p className="dd-err">{room.error}</p>}
      </div>
      <div className="dd-links">
        <button className="dd-link" onClick={() => setRules(true)}>
          规则说明
        </button>
        <button className="dd-link" onClick={() => room.act({ type: "LEAVE" })}>
          离开房间
        </button>
        <span className="dd-room-tools" />
      </div>
      {sheet}
    </div>
  );
}

export function DoodleDash(credentials: { code?: string; token?: string } = {}) {
  const room = useDDRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  useSeenSync("dd", { code: room.snapshot?.code, seated: room.snapshot?.mySeat != null, inGame: !!v && v.phase !== "FINISHED" }, [v?.cardKey], (ids) => room.act({ type: "SEEN", ids }));
  useEffect(() => {
    document.title = "秒懂 · 心领神绘 | 再来一局";
  }, []);
  return tokenRoomView(room, "dd", !!credentials.code, "dd-btn", <div className={"dd-root" + (v ? " playing" : "")}>{v ? <Game room={room} v={v} /> : <Lobby room={room} />}</div>, ".dd-room-tools");
}
