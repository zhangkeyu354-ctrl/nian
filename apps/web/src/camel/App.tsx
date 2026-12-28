import React, { useState, useEffect, useRef } from "react";
import { io } from "socket.io-client";
import {
  colors,
  type view,
  type Action,
} from "../../../../packages/camel-up/index.ts";
import "./style.css";
type Table = {
  code: string;
  me: number;
  names: string[];
  token: string;
  state?: ReturnType<typeof view>;
};
const inks = ["#fff9ec", "#7bcaff", "#7ada94", "#ffdf52", "#ff9853"];
export default function Camel({
  party,
}: {
  party?: { code: string; token: string };
}) {
  const [room, setRoom] = useState<Table>(),
    [note, msg] = useState(""),
    [name, nick] = useState(""),
    [code, setCode] = useState(
      new URLSearchParams(location.search).get("room") || "",
    ),
    [first, choose] = useState(0),
    [tile, place] = useState(0),
    [online, connect] = useState(false);
  const ref = useRef<ReturnType<typeof io> | null>(null);
  function send(m: object) {
    msg("");
    ref.current?.emit("camel:command", m);
  }
  useEffect(() => {
    const sock = (ref.current = io({ forceNew: true }));
    sock
      .on("connect", () => {
        connect(true);
        if (party) {
          send({ kind: "enter", ...party });
          return;
        }
        const id = new URLSearchParams(location.search).get("room");
        if (id && localStorage["camel-" + id])
          send({ kind: "enter", code: id, token: localStorage["camel-" + id] });
      })
      .on("disconnect", () => connect(false))
      .on("camel:notice", msg)
      .on("camel:table", (r: Table) => {
        if (!party) {
          localStorage["camel-" + r.code] = r.token;
          history.replaceState(null, "", "/?game=camel&room=" + r.code);
        }
        setRoom(r);
        msg("");
        place(0);
      });
    return () => {
      sock.disconnect();
    };
  }, [party?.code, party?.token]);
  const s = room?.state,
    me = room?.me ?? 0;
  const move = (action: Action) => (
    <button
      key={action}
      disabled={!online || !s?.legal.includes(action)}
      onClick={() => send({ kind: "play", version: s?.version, action })}
    >
      {action === "roll"
        ? "掷金字塔骰 · +1"
        : action.startsWith("tile")
          ? action.endsWith("-1")
            ? "海市蜃楼 −1"
            : "绿洲 +1"
          : action.startsWith("ticket")
            ? (s?.tickets[+action.split(":")[1]][0] ?? "售罄")
            : "封牌"}
    </button>
  );
  return (
    <main className="cu14">
      <article>
        <header>
          {!party && <a href="/">‹ 大厅</a>}
          <strong>骆驼大赛 · 2014</strong>
          {room && <span>房间 {room.code}</span>}
        </header>
        {(!online || note) && <p role="alert">{online ? note : "连接中…"}</p>}
        {!room && party ? (
          <p>正在入座…</p>
        ) : !room ? (
          <section>
            <h1>🐪 沙漠赛场</h1>
            <p>2–8 人 · 预测名次，赚取最多游戏币</p>
            <input
              placeholder="你的昵称"
              maxLength={12}
              value={name}
              onChange={(e) => nick(e.target.value)}
            />
            <button
              disabled={!online || !name.trim()}
              onClick={() => send({ kind: "enter", code: "", name })}
            >
              创建私人房间
            </button>
            <hr />
            <input
              placeholder="六位房间号"
              inputMode="numeric"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <button
              disabled={!online || !name.trim() || !/^\d{6}$/.test(code)}
              onClick={() => send({ kind: "enter", code, name })}
            >
              加入房间
            </button>
          </section>
        ) : !s ? (
          <section>
            <h2>等待开赛 · {room.names.length}/8</h2>
            <input
              readOnly
              onClick={(e) => e.currentTarget.select()}
              value={location.href}
              aria-label="邀请链接"
            />
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href);
                  msg("邀请链接已复制");
                } catch {
                  msg("请长按链接复制");
                }
              }}
            >
              复制邀请链接
            </button>
            {room.names.map((n, i) => (
              <p key={i}>
                {i + 1}号 {n}
                {i === me ? "（你）" : ""}
              </p>
            ))}
            {me === 0 ? (
              <>
                <label>
                  最年轻的玩家先手{" "}
                  <select
                    value={first}
                    onChange={(e) => choose(+e.target.value)}
                  >
                    {room.names.map((n, i) => (
                      <option key={i} value={i}>
                        {i + 1}号 {n}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={!online || room.names.length < 2}
                  onClick={() =>
                    send({ kind: "start", first, count: room.names.length })
                  }
                >
                  开始比赛
                </button>
              </>
            ) : (
              "等待房主开赛"
            )}
          </section>
        ) : (
          <>
            <h2>
              {s.done
                ? "获胜 · " +
                  room.names
                    .filter(
                      (_, i) =>
                        s.players[i].money ===
                        Math.max(...s.players.map((p) => p.money)),
                    )
                    .join("、")
                : "第 " +
                  s.leg +
                  " 段 · " +
                  (s.turn === me
                    ? "轮到你"
                    : "等待 " + (s.turn + 1) + "号 " + room.names[s.turn])}
            </h2>
            <div className="custrip">
              {s.players.map((p, i) => (
                <div key={i}>
                  {i + 1}号 {room.names[i]}
                  {me === i ? "（你）" : ""} <b>◉ {p.money}</b>
                  <br />骰 ×{p.rolls}{" "}
                  {p.bets.map(([c, v]) => colors[c] + v).join(" ")}
                </div>
              ))}
            </div>
            <div className="cutrack">
              {s.track.map((row, n) => {
                if (!n || (n > 16 && !row.length)) return null;
                const j = s.players.findIndex((p) => p.tile?.space === n);
                return (
                  <button
                    key={n}
                    aria-pressed={tile === n}
                    disabled={!s.legal.includes(`tile:${n}:1`)}
                    onClick={() => place(n === tile ? 0 : n)}
                  >
                    <small>{n > 16 ? "🏁 " + n : n}</small>
                    {j >= 0 && (
                      <b>
                        {j + 1}号{s.players[j].tile!.step > 0 ? "+1" : "−1"}
                      </b>
                    )}
                    {row
                      .slice()
                      .reverse()
                      .map((c) => (
                        <b style={{ background: inks[c] }} key={c}>
                          🐪{colors[c]}
                        </b>
                      ))}
                  </button>
                );
              })}
            </div>
            {!s.done && (
              <>
                <div className="curow">
                  {move("roll")}
                  <span key={s.rolled.length}>
                    已掷{" "}
                    {s.rolled.map(([c, v]) => colors[c] + v).join(" ") || "—"}
                  </span>
                </div>
                {tile ? (
                  <div>
                    {tile}格 {move(`tile:${tile}:1`)}
                    {move(`tile:${tile}:-1`)}
                  </div>
                ) : (
                  <p>点亮起的空格放地形。叠在上面的骆驼领先。</p>
                )}
                <div className="cubets">
                  <b>赛段</b>
                  {colors.map((c, i) => (
                    <b key={c} style={{ background: inks[i] }}>
                      {c}
                    </b>
                  ))}
                  <span>取票</span>
                  {colors.map((_, i) => move(`ticket:${i}`))}
                  <span>冠军</span>
                  {colors.map((_, i) => move(`win:${i}`))}
                  <span>末名</span>
                  {colors.map((_, i) => move(`last:${i}`))}
                </div>
                <p>
                  封牌 · 冠军{" "}
                  {s.win.map((c) => (c === null ? "▣" : colors[c])).join("") ||
                    "—"}{" "}
                  / 末名{" "}
                  {s.last.map((c) => (c === null ? "▣" : colors[c])).join("") ||
                    "—"}
                </p>
              </>
            )}
            {s.log
              .slice()
              .reverse()
              .map((l, i) => (
                <div key={i}>{l}</div>
              ))}
          </>
        )}
        <details>
          <summary>怎么玩</summary>
          每回合选四种行动之一。掷骰带走上方所有骆驼，得一张 1
          分票。地形被踩时主人得 1
          分，绿洲前进一格叠顶，海市蜃楼退一格垫底。五骰用完结算赛段，票对应第一名得票面分，第二名得
          1，其他扣 1。越过第 16
          格立刻结算赛段，再按封牌顺序分别结算冠军和末名，猜中依次得
          8、5、3、2、1、之后均为 1，猜错扣
          1。每色全局只能封一次。游戏币最多者共同获胜。
        </details>
      </article>
    </main>
  );
}
