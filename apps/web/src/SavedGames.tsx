import { useCallback, useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { SAVE_EVENTS, type SaveCard, type SaveList } from "../../../packages/shared/src/saves-protocol.ts";
import "./saved-games.css";

type Reply<T> = ({ ok: true } & T) | { ok: false; error: string };
const ask = <T,>(socket: Socket, event: string, payload: object) => new Promise<Reply<T>>(done =>
  socket.timeout(8000).emit(event, payload, (err: unknown, res: Reply<T>) => done(err ? { ok: false, error: "连接服务器超时，请检查网络" } : res)));

/** 今天、昨天、几天前，按日历算 */
export function savedWhen(at: number, now = Date.now()) {
  const day = (t: number) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400_000; }, n = day(now) - day(at);
  if (n <= 0) return "今天玩过";
  if (n === 1) return "昨天玩过";
  if (n < 30) return `${n} 天前玩过`;
  const d = new Date(at); return `${d.getFullYear() === new Date(now).getFullYear() ? "" : d.getFullYear() + " 年 "}${d.getMonth() + 1} 月 ${d.getDate()} 日玩过`;
}
const crew = (names: string[]) => names.length > 5 ? names.slice(0, 5).join("、") + ` 等 ${names.length} 人` : names.join("、");

/**
 * 关卡类游戏准备页上的「接着上次打」。放在还没开局、还没有进度的时候；没有存档时房主只看到一行存档码入口，别人什么都看不到。
 * people 传座位名单拼成的字符串，有人进出就重新查一遍。颜色由各游戏用 --sg-* 变量定，见 saved-games.css。
 */
export function SavedGames({ socket, game, code, people }: { socket: Socket; game: string; code: string; people: string }) {
  const [list, setList] = useState<SaveList | null>(null), [error, setError] = useState(""), [busy, setBusy] = useState(false), [typed, setTyped] = useState(""), [open, setOpen] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const refresh = useCallback(async () => {
    const res = await ask<SaveList>(socket, SAVE_EVENTS.list, { game, code });
    // 刚进门还没坐稳时会查不到，下次有人进出会再查，不用报错
    if (alive.current && res.ok) setList(res);
  }, [socket, game, code]);
  useEffect(() => {
    void refresh();
    // 重新连上后要等座位先认回来
    let timer: ReturnType<typeof setTimeout>; const again = () => { clearTimeout(timer); timer = setTimeout(refresh, 800); };
    again(); socket.on("connect", again); return () => { clearTimeout(timer); socket.off("connect", again); };
  }, [refresh, people, socket]);
  const load = async (what: { id: string } | { saveCode: string }) => {
    if (busy) return; setBusy(true); setError("");
    const res = await ask<object>(socket, SAVE_EVENTS.load, { game, code, ...what });
    if (!alive.current) return; setBusy(false); if (!res.ok) { setError(res.error); void refresh(); }
  };
  if (!list?.open || !list.host && !list.saves.length) return null;
  const row = (s: SaveCard) => (
    <li key={s.id} data-testid="saved-game">
      <div><b>{s.title}</b>{s.detail && <span>{s.detail}</span>}<small>{crew(s.names)} · {savedWhen(s.at)}</small></div>
      {list.host && <button type="button" disabled={busy} onClick={() => load({ id: s.id })} data-testid="saved-game-load">接着打</button>}
    </li>
  );
  return (
    <section className="saved-games" data-testid="saved-games">
      {!!list.saves.length && <><h2>接着上次打</h2><ul>{list.saves.map(row)}</ul></>}
      {!list.host && <p>等房主点「接着打」，或者一起从头开始。</p>}
      {list.host && (open ? (
        <form onSubmit={e => { e.preventDefault(); if (typed.length === 6) void load({ saveCode: typed }); }}>
          <input value={typed} maxLength={6} autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="6 位存档码" aria-label="存档码" onChange={e => setTyped(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} data-testid="saved-game-code" />
          <button type="submit" disabled={busy || typed.length !== 6} data-testid="saved-game-code-load">读取</button>
        </form>
      ) : <button type="button" className="saved-games-link" onClick={() => setOpen(true)} data-testid="saved-game-code-open">{list.saves.length ? "没有想要的？用存档码找" : "有存档码？点这里接着打"}</button>)}
      {error && <p className="saved-games-error" role="alert">{error}</p>}
    </section>
  );
}

/** 有进度以后显示：告诉大家已经自动存好，存档码只是备用 */
export function SaveNote({ code }: { code: string | null }) {
  const [done, setDone] = useState(false);
  if (!code) return null;
  const copy = async () => { try { await navigator.clipboard.writeText(code); setDone(true); setTimeout(() => setDone(false), 1600); } catch { /* 不让复制时，码就写在旁边 */ } };
  return (
    <p className="saved-games-note" data-testid="save-note">
      <span>打完一关自动存档。下次你们谁开房间，都能接着打。</span>
      <small>换了手机就用存档码 <b data-testid="save-code">{code}</b><button type="button" onClick={copy}>{done ? "已复制" : "复制"}</button></small>
    </p>
  );
}
