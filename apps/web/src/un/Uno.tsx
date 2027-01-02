import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { MAX_PLAYERS, MERCY_LIMIT, MIN_PLAYERS, cardPoints, type UNRules } from "../../../../packages/uno/src/index.ts";
import type { UNRoomSnapshot } from "../../../../packages/shared/src/un-protocol.ts";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { getNickname } from "../nickname.ts";
import { CardFace, FlipSideCtx } from "./cards.tsx";
import { RulesModal } from "./Rules.tsx";
import { Backdrop } from "./Scene.tsx";
import { Table } from "./Table.tsx";
import { createUNRoom, useUNRoom } from "./un-net.ts";
import "./uno.css";

type Net = ReturnType<typeof useUNRoom>;

export function Uno(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createUNRoom().then((r) => {
      if (r.ok) location.replace(`/?game=un&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="un-world un-center">{err || "正在创建房间…"}{err && <a className="un-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  const net = useUNRoom(code, { token });
  // 派对房顶上有语音栏：牌桌按实际剩余高度排，手牌不会被挤出屏幕
  const worldRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = worldRef.current;
      if (!el) return;
      // 派对房里滚动的是外层画框，不是窗口；要量画框，不然候场往下滑过再开局，牌桌会钻到语音栏底下
      const frame = el.closest<HTMLElement>(".party-game-frame"), top = frame ? frame.getBoundingClientRect().top : el.getBoundingClientRect().top + window.scrollY;
      el.style.setProperty("--un-top", Math.max(0, top) + "px");
    };
    fit();
    const t = setInterval(fit, 1000);
    window.addEventListener("resize", fit);
    return () => { clearInterval(t); window.removeEventListener("resize", fit); };
  }, []);
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="un-world un-center">{net.error}<a className="un-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="un-world un-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="un" code={code} host={!token && host} buttonClass="un-btn un-host-btn" tokenKey={"un-seat-" + code} actionTarget=".un-top-tools, .un-lobby-head, .un-final-tools">
      <div className="un-world" data-testid="un-root" ref={worldRef}>
        {!net.connected && <div className="un-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? (
          <div className="un-kicked" data-testid="un-kicked">
            <b>你已被移出本局</b>
            <p>你太久没有操作，大家让人机接替了你的座位，这局会由人机替你打完。</p>
            {token ? (
              <p>这局结束后会自动回到房间，语音不受影响，等一下就好。</p>
            ) : (
              <a className="un-btn un-primary" href="/?game=un">回到 UNO 大厅</a>
            )}
          </div>
        ) : !snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="un-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="un-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

/* ---------- 进房 ---------- */

function Join({ net, snap }: { net: Net; snap: UNRoomSnapshot }) {
  const [name, setName] = useState(getNickname());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  return (
    <div className="un-panel un-join">
      <Backdrop />
      <Logo />
      <div className="un-sheet">
        <p className="un-meta">房间 <b className="un-code">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="un-field"><span>你的昵称</span>
          <input data-testid="un-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="un-btn un-primary" data-testid="un-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="un-btn un-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="un-note">这一场已经开始，等这场结束就能加入。</p>}
        {(net.error || msg) && <p className="un-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal rules={snap.rules} onClose={() => setRules(false)} />}
    </div>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"un-logo" + (small ? " small" : "")}>
      <div className="un-logo-fan" aria-hidden="true">
        <CardFace card={{ id: -1, k: "n", c: "r", v: 7 }} size="sm" />
        <CardFace card={{ id: -2, k: "w4", c: null, v: 0 }} size="sm" />
        <CardFace card={{ id: -3, k: "rev", c: "b", v: 0 }} size="sm" />
      </div>
      <h1>UNO</h1>
      <p>同色同数字就能出，剩一张记得喊 UNO</p>
    </div>
  );
}

/* ---------- 房间 ---------- */

const CLASSIC_TOGGLES: { key: keyof UNRules; name: string; hint: string; from: string }[] = [
  { key: "stack", name: "叠加罚牌", hint: "+2 可以接 +2、+4 可以接 +4，接不住的人摸全部", from: "最常见房规" },
  { key: "stackMix", name: "+2 上接 +4", hint: "被 +2 时可以用万能+4 顶回去（需开叠加）", from: "常见房规" },
  { key: "challenge", name: "+4 质疑", hint: "觉得对方手里明明有当前颜色还出 +4，可以质疑", from: "官方规则" },
  { key: "sevenZero", name: "7 换手 0 传手", hint: "出 7 和任选一人换手牌；出 0 所有人按方向传手牌", from: "官方附带玩法" },
  { key: "jumpIn", name: "抢出", hint: "手里有和桌面完全一样的牌（同色同数字），不轮到你也能抢着出", from: "官方附带玩法" },
  { key: "drawUntil", name: "摸到能出为止", hint: "不能出时一直摸，直到摸到能出的牌", from: "常见房规" },
];

const FLIP_TOGGLES: typeof CLASSIC_TOGGLES = [
  { key: "stack", name: "叠加罚牌", hint: "+1 接 +1、+5 接 +5、万能+2 接万能+2，接不住的人摸全部", from: "常见房规" },
  { key: "challenge", name: "质疑", hint: "万能+2、万能抽色只能在手里没有当前颜色时出，被罚的人可以质疑", from: "官方规则" },
  { key: "jumpIn", name: "抢出", hint: "手里有和桌面完全一样的牌，不轮到你也能抢着出", from: "附带玩法" },
  { key: "drawUntil", name: "摸到能出为止", hint: "不能出时一直摸，直到摸到能出的牌", from: "常见房规" },
];

function Lobby({ net, snap, party }: { net: Net; snap: UNRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const act = async (a: Parameters<Net["lobby"]>[0]) => setMsg((await net.lobby(a)) ?? "");
  const r = snap.rules;
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开始` : "";
  const humans = snap.players.filter((p) => !p.bot);
  const set = (rules: Partial<UNRules>) => void act({ type: "SET_RULES", rules });
  return (
    <div className="un-panel un-lobby" data-testid="un-lobby">
      <Backdrop />
      <div className="un-lobby-head"><Logo small /></div>
      {!party && <section className="un-sec un-invite">
        <div><small>房间号</small><b className="un-code">{snap.code}</b></div>
        <button className="un-btn" onClick={() => void navigator.clipboard?.writeText(location.href).then(() => toast("邀请链接已复制，发给朋友就能加入", "success", 2200), () => toast("复制失败，请手动复制地址栏", "warn"))}>复制邀请链接</button>
      </section>}
      <section className="un-sec">
        <h4>玩家 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="un-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <span className="un-pname">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {p.wins > 0 && <span className="un-wins">赢 {p.wins} 场</span>}
              {host && p.bot && <button className="un-btn un-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && <button className="un-btn un-dashed" data-testid="un-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>{n >= MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "＋ 加一个人机"}</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
      </section>
      <section className="un-sec">
        <h4>版本 {!host && <small>房主设置</small>}</h4>
        <div className="un-modes">
          {([["classic", "经典版", "108 张 · 官方规则，玩法可开关"], ["mercy", "无情版", "168 张 · +6 +10 随便叠，25 张出局"], ["flip", "Flip 翻转版", "112 张双面牌 · 打出翻转，全场翻到更狠的暗面"]] as const).map(([m, t, d]) => (
            <button key={m} className={"un-mode m-" + m + (r.mode === m ? " on" : "")} disabled={!host} aria-pressed={r.mode === m} onClick={() => set({ mode: m })}>
              <b>{t}</b><small>{d}</small>
            </button>
          ))}
        </div>
        {r.mode === "classic" && <ul className="un-toggles">
          {CLASSIC_TOGGLES.map((t) => {
            const on = !!r[t.key];
            const off = t.key === "stackMix" && !r.stack;
            return (
              <li key={t.key} className={off ? "na" : ""}>
                <button className={"un-switch" + (on && !off ? " on" : "")} disabled={!host || off} aria-pressed={on} onClick={() => set({ [t.key]: !on })}><i /></button>
                <div><b>{t.name} <small>{t.from}</small></b><p>{t.hint}</p></div>
              </li>
            );
          })}
        </ul>}
        {r.mode === "flip" && <ul className="un-toggles">
          {FLIP_TOGGLES.map((t) => {
            const on = !!r[t.key];
            return (
              <li key={t.key}>
                <button className={"un-switch" + (on ? " on" : "")} disabled={!host} aria-pressed={on} onClick={() => set({ [t.key]: !on })}><i /></button>
                <div><b>{t.name} <small>{t.from}</small></b><p>{t.hint}</p></div>
              </li>
            );
          })}
        </ul>}
        {r.mode === "mercy" && <ul className="un-toggles">
          <li><button className={"un-switch" + (r.jumpIn ? " on" : "")} disabled={!host} aria-pressed={r.jumpIn} onClick={() => set({ jumpIn: !r.jumpIn })}><i /></button>
            <div><b>抢出 <small>附带玩法</small></b><p>手里有和桌面完全一样的牌，不轮到你也能抢着出</p></div></li>
          <li className="fixed"><div><b>固定规则</b><p>罚牌可以接相同或更大的；不能出一直摸到能出；7 换手、0 传手；手牌 {MERCY_LIMIT} 张出局。</p></div></li>
        </ul>}
        <h4 className="un-subhead">什么时候结束</h4>
        <div className="un-ends">
          {([[false, "第一个人出完", "有人出完手牌，这一局马上结束"], [true, "全部打完才结束", "先出完的人记名次，其余人接着打到只剩一人"]] as const).map(([on, t, d]) => (
            <button key={t} className={"un-mode" + (!!r.playOut === on ? " on" : "")} data-testid={on ? "un-playout" : "un-firstout"} disabled={!host} aria-pressed={!!r.playOut === on} onClick={() => set({ playOut: on })}><b>{t}</b><small>{d}</small></button>
          ))}
        </div>
        {r.playOut && n === 2 && <p className="un-note">两个人玩时，一个人出完就只剩一人，和原来没有区别。</p>}
        <div className="un-target">
          <span>胜负</span>
          {([[0, "打一局"], [500, "累计 500 分"], [1000, "累计 1000 分"]] as const).map(([v, t]) => (
            <button key={v} className={"un-chip" + (r.target === v ? " on" : "")} disabled={!host} onClick={() => set({ target: v })}>{t}</button>
          ))}
        </div>
      </section>
      <button className="un-btn un-ghost" onClick={() => setRulesOpen(true)}>完整规则</button>
      {!party && <a className="un-btn un-ghost" href="/">回大厅</a>}
      <div className="un-foot">
        {host
          ? <button className="un-btn un-primary" data-testid="un-start" disabled={!!need} onClick={() => void act({ type: "START" })}>{need || `开始游戏 · ${n} 人`}</button>
          : <p className="un-wait">等房主开始…</p>}
        {msg && <p className="un-error">{msg}</p>}
      </div>
      {rulesOpen && <RulesModal rules={r} onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

/* ---------- 对局：牌桌打完再翻到结算 ---------- */

function Game({ net, snap, party }: { net: Net; snap: UNRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const over = v.phase === "ROUND_END" || v.phase === "FINISHED";
  const [sheet, setSheet] = useState(over);
  useEffect(() => { if (!over) setSheet(false); }, [over]);
  if (over && sheet) return <FlipSideCtx.Provider value={v.rules.mode === "flip" ? v.side : null}><RoundSheet net={net} snap={snap} party={party} /></FlipSideCtx.Provider>;
  return <Table net={net} snap={snap} onEnd={() => setSheet(true)} />;
}

/* ---------- 结算 ---------- */

function RoundSheet({ net, snap, party }: { net: Net; snap: UNRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = snap.seats.indexOf(snap.mySeat ?? "");
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const r = v.results[v.results.length - 1]!;
  const done = v.phase === "FINISHED";
  // 整场打完按总名次；单局结束按这一局的名次
  const order = done && v.ranking ? v.ranking : r.order ?? v.players.map((_, i) => i).sort((a, b) => (a === r.winner ? -1 : b === r.winner ? 1 : 0));
  const champ = done ? order[0]! : r.winner;
  const left = (i: number) => r.hands[i]!.reduce((t, c) => t + cardPoints(c, v.rules.mode), 0);
  const [readyBusy, setReadyBusy] = useState(false);
  const podium = order.slice(0, Math.min(3, order.length));
  const myRank = order.indexOf(me) + 1;
  return (
    <div className="un-panel un-final" data-testid={done ? "un-final" : "un-round-end"}>
      <Backdrop color={v.color} />
      {champ === me && <div className="un-confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, k) => <i key={k} style={{ left: (k * 37) % 100 + "%", background: ["#ed1c24", "#ffde00", "#00a651", "#0072bc"][k % 4], animationDuration: 2.2 + (k % 5) * 0.35 + "s", animationDelay: (k % 9) * 0.12 + "s" }} />)}</div>}
      <section className="un-final-hero">
        <h2>{champ === me ? "你赢了！" : `${v.players[champ]!.name} 赢了`}</h2>
        <p>{done ? (v.rules.target ? `先到 ${v.rules.target} 分` : v.rules.playOut ? "全部打完" : "第一个出完手牌") : v.rules.playOut ? `第 ${r.round} 局 · 全部打完` : `第 ${r.round} 局 · 赢家拿走 ${r.scores[r.winner]} 分`}{champ !== me && myRank > 0 && (v.rules.playOut || done) ? ` · 你是第 ${myRank} 名` : ""}</p>
      </section>
      <div className={"un-podium p" + podium.length}>
        {podium.map((i, k) => (
          <div key={i} className={"un-step s" + (k + 1)}>
            <span className={"un-avatar a" + (i % 8)} aria-hidden="true">{[...v.players[i]!.name.replace(/^人机/, "") || v.players[i]!.name][0]}</span>
            <b>{v.players[i]!.name}</b>
            <i>{k + 1}</i>
          </div>
        ))}
      </div>
      <ol className="un-rank">
        {order.map((i, k) => (
          <li key={i} className={(i === me ? "me " : "") + (i === champ ? "win " : "") + (r.outs.includes(i) || !r.hands[i]!.length ? "slim" : "")}>
            <span className="un-rk">{k + 1}</span>
            <b>{v.players[i]!.name}</b>
            <span className="un-left">
              {r.outs.includes(i) ? <em>手牌太多，出局</em> : r.hands[i]!.length ? <>{r.hands[i]!.slice(0, 10).map((c) => <CardFace key={c.id} card={c} size="sm" />)}{r.hands[i]!.length > 10 && <i>+{r.hands[i]!.length - 10}</i>}</> : <em>出完了</em>}
            </span>
            <span className="un-pts">{v.rules.target ? <>{v.players[i]!.total} 分{r.scores[i]! > 0 && <small>本局 +{r.scores[i]}</small>}</> : r.hands[i]!.length ? `剩 ${left(i)} 分` : ""}</span>
          </li>
        ))}
      </ol>
      <div className="un-final-tools" />
      <div className="un-foot">
      {!done
        ? <button className="un-btn un-primary" data-testid="un-next" disabled={v.players[me]?.ready || readyBusy} onClick={async () => { setReadyBusy(true); await net.send({ type: "READY", version: snap.version }); setReadyBusy(false); }}>
            {v.players[me]?.ready ? `等其他人…（${v.players.filter((p) => p.ready).length}/${v.players.length}）` : "下一局"}
          </button>
        : host
          ? <>{!party && <button className="un-btn un-primary" data-testid="un-reopen" disabled={readyBusy || !net.connected} onClick={async () => { setReadyBusy(true); try { const err = await net.lobby({ type: "REOPEN", match: snap.match }); if (err) toast(err, "warn"); } finally { setReadyBusy(false); } }}>回房间改设置</button>}<button className={"un-btn" + (party ? " un-primary" : "")} data-testid="un-again" disabled={readyBusy || !net.connected} onClick={async () => { setReadyBusy(true); try { const err = await net.lobby({ type: "START" }); if (err) toast(err, "warn"); } finally { setReadyBusy(false); } }}>{party ? "再来一场" : "沿用设置再来"}</button></>
          : <p className="un-wait">等房主再开一场…</p>}
      </div>
      {done && !party && <a className="un-btn un-ghost" href="/">回大厅</a>}
    </div>
  );
}
