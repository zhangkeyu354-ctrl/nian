import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  BUFFALO, SPECIALS, VARIANTS, bullheads, flipValue, sumHeads, validateOptions,
  type EndRule, type NMEvent, type NMView, type Play, type Special, type SpecialArgs, type Variant,
} from "../../../../packages/six-nimmt/src/index.ts";
import { NM_EMOTES, type NMClientCommand, type NMRoomSnapshot } from "../../../../packages/shared/src/nm-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createNMRoom, savedName, useNMRoom } from "./nm-net.ts";
import { BullIcon, Card, Pic, nmArt } from "./art.tsx";
import "./nm.css";

type Net = ReturnType<typeof useNMRoom>;
type Body = NMClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

export function SixNimmt(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createNMRoom().then((r) => {
      if (r.ok) location.replace(`/?game=nm&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="nm-world nm-center">{err || "正在创建房间…"}{err && <a href="/">回大厅</a>}</div>;
  return <NMRoomView code={room} token={credentials.token} />;
}

function NMRoomView({ code, token }: { code: string; token?: string }) {
  const net = useNMRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="nm-world nm-center">{net.error}<a href="/">回大厅</a></div>;
  if (!snap) return <div className="nm-world nm-center">正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="nm" code={code} host={!token && host} buttonClass="nm-btn" tokenKey={"nm-seat-" + code} actionTarget=".nm-top, .nm-lobby .nm-logo">
      <div className="nm-world" data-testid="nm-root">
        {!net.connected && <div className="nm-reconnect" role="status">重连中…</div>}
        {!snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} /> : <Game net={net} snap={snap} />}
        <div className="nm-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="nm-emote-pop">{e.name} {e.emoji}</div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function Logo() {
  return (
    <div className="nm-logo">
      <img className="nm-logo-img" src={nmArt("logo")} alt="牛头王" width={320} height={160} decoding="async" />
      <small>6 nimmt!</small>
    </div>
  );
}

function Join({ net, snap }: { net: Net; snap: NMRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  return (
    <div className="nm-panel nm-join">
      <Logo />
      <p>房间 {snap.code} · 已有 {snap.players.length} 人 · {VARIANTS[snap.variant].name}</p>
      <input data-testid="nm-name" value={name} maxLength={12} placeholder="你的昵称" onChange={(e) => setName(e.target.value)} />
      <button className="nm-btn nm-primary" data-testid="nm-claim" disabled={!name.trim()} onClick={async () => setMsg((await net.claim(name.trim())) ?? "")}>
        {name.trim() ? "加入房间" : "先填昵称"}
      </button>
      <button className="nm-btn" onClick={() => setRules(true)}>怎么玩</button>
      {snap.stage === "game" && <p className="nm-note">游戏已经开始。输入原昵称接回座位。</p>}
      {(net.error || msg) && <p className="nm-error">{net.error || msg}</p>}
      {rules && <RulesModal variant={snap.variant} onClose={() => setRules(false)} />}
    </div>
  );
}

const VARIANT_ORDER: Variant[] = ["classic", "pass", "varlen", "oddeven", "mountain", "cow", "flip", "coop"];
const endText = (e: EndRule) => (e.kind === "score" ? `有人到 ${e.target} 分结束` : e.kind === "rounds" ? `打 ${e.rounds} 轮结束` : "锦标赛：固定 3 轮");

function Lobby({ net, snap }: { net: Net; snap: NMRoomSnapshot }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [rules, setRules] = useState(false);
  const [custom, setCustom] = useState(String(snap.end.kind === "score" ? snap.end.target : snap.end.kind === "rounds" ? snap.end.rounds : 66));
  const coop = snap.variant === "coop";
  const vmeta = VARIANTS[snap.variant];
  let need = "";
  try { validateOptions(n, snap.variant, snap.end); } catch (e) { need = e instanceof Error ? e.message : "人数不对"; }
  if (!need && n < vmeta.min) need = `还差 ${vmeta.min - n} 人`;
  const act = async (a: Parameters<Net["lobby"]>[0]) => {
    feel("tap");
    setMsg((await net.lobby(a)) ?? "");
  };
  const endKind = snap.end.kind === "score" ? (snap.end.target === 66 ? "66" : "score") : snap.end.kind;
  return (
    <div className="nm-panel nm-lobby" data-testid="nm-lobby">
      <Logo />
      <ul className="nm-rules-mini">
        <li>每轮所有人同时暗出一张牌，翻开后从小到大接到桌上 4 排里。</li>
        <li>接在末尾数字最接近又比它小的那排；放成这排第 6 张的人，收走前 5 张。</li>
        <li>牌比所有排尾都小，就挑一排收走。牛头越少越好。</li>
      </ul>
      <button className="nm-btn" onClick={() => setRules(true)}>完整规则</button>

      <div className="nm-row">
        <span>玩法</span>
        <div className="nm-seg nm-variants">
          {VARIANT_ORDER.map((v) => (
            <button key={v} className={"nm-btn" + (snap.variant === v ? " on" : "")} disabled={!host} aria-pressed={snap.variant === v} data-testid={"nm-variant-" + v} onClick={() => act({ type: "SET_VARIANT", variant: v })}>
              {VARIANTS[v].name}
            </button>
          ))}
        </div>
        <p className="nm-note" data-testid="nm-variant-blurb">{vmeta.blurb}（{vmeta.min}–{vmeta.max} 人）</p>
      </div>

      {!coop && (
        <div className="nm-row">
          <span>结束条件 · {endText(snap.end)}</span>
          <div className="nm-seg">
            <button className={"nm-btn" + (endKind === "66" ? " on" : "")} disabled={!host} onClick={() => act({ type: "SET_END", end: { kind: "score", target: 66 } })}>66 分</button>
            <button className={"nm-btn" + (endKind === "score" ? " on" : "")} disabled={!host} onClick={() => { const t = Number(custom) >= 10 && Number(custom) <= 200 ? Number(custom) : 100; setCustom(String(t)); void act({ type: "SET_END", end: { kind: "score", target: t } }); }}>自定分数</button>
            <button className={"nm-btn" + (endKind === "rounds" ? " on" : "")} disabled={!host} data-testid="nm-end-rounds" onClick={() => { setCustom("3"); void act({ type: "SET_END", end: { kind: "rounds", rounds: 3 } }); }}>固定轮数</button>
            <button className={"nm-btn" + (endKind === "tournament" ? " on" : "")} disabled={!host} data-testid="nm-end-tournament" onClick={() => act({ type: "SET_END", end: { kind: "tournament" } })}>锦标赛</button>
          </div>
          {host && (endKind === "score" || endKind === "rounds") && (
            <label className="nm-custom">
              {endKind === "score" ? "到多少分结束（10–200）" : "打几轮（1–20）"}
              <input type="number" inputMode="numeric" data-testid="nm-end-value" value={custom} min={1} max={200} onChange={(e) => setCustom(e.target.value)}
                onBlur={() => act({ type: "SET_END", end: endKind === "score" ? { kind: "score", target: Number(custom) } : { kind: "rounds", rounds: Number(custom) } })} />
            </label>
          )}
          {snap.end.kind === "tournament" && <p className="nm-note">锦标赛：固定 3 轮，至少 4 人，总牛头最少的人赢。</p>}
        </div>
      )}
      {coop && <p className="nm-note">合作模式打一手 10 张牌。全队收的牛头比水牛少就赢；1–2 人时全队牛头翻倍。</p>}

      <div className="nm-row">
        <span>每次出牌限时</span>
        <div className="nm-seg">
          {([30, 60, 0] as const).map((s) => (
            <button key={s} className={"nm-btn" + (snap.seconds === s ? " on" : "")} disabled={!host} aria-pressed={snap.seconds === s} onClick={() => act({ type: "SET_SECONDS", seconds: s })}>
              {s ? `${s} 秒` : "不限"}
            </button>
          ))}
        </div>
      </div>

      <div className="nm-row">
        <span>玩家 {n} 人</span>
        <ul className="nm-players">
          {snap.players.map((p) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <BullIcon size={18} />
              <span className="nm-name">{p.name}</span>
              {p.host && <em>房主</em>}
              {p.playerId === snap.mySeat && <em>我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em>离线</em>}
              {host && p.bot && <button className="nm-btn nm-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
        </ul>
        {host && (
          <button className="nm-btn" data-testid="nm-add-bot" disabled={n >= vmeta.max} onClick={() => act({ type: "ADD_BOT" })}>
            {n >= vmeta.max ? `${vmeta.name}最多 ${vmeta.max} 人` : "＋ 加一个人机"}
          </button>
        )}
      </div>
      {host && (
        <HostKickList players={snap.players.filter((p) => !p.bot).map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />
      )}
      <button className="nm-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setCopied(true), () => {}); }}>
        {copied ? "已复制邀请链接" : `复制邀请链接 · 房间 ${snap.code}`}
      </button>
      <a className="nm-btn" href="/">回大厅</a>
      {msg && <p className="nm-error">{msg}</p>}
      <div className="nm-dock">
        {host ? (
          <button className="nm-btn nm-primary" data-testid="nm-start" disabled={!!need} onClick={() => act({ type: "START" })}>
            {need || `开始（${n} 人 · ${vmeta.name}）`}
          </button>
        ) : (
          <button className="nm-btn nm-primary" disabled>{need || "等待房主开始…"}</button>
        )}
      </div>
      {rules && <RulesModal variant={snap.variant} onClose={() => setRules(false)} />}
    </div>
  );
}

const VARIANT_RULES: Record<Variant, string[]> = {
  classic: [],
  pass: ["每轮出牌前，先选一张手牌暗传给下家（下一位玩家）。大家都传完再出牌。手里只剩 1 张时不传。"],
  varlen: ["每排第一张不止 1 个牛头的牌决定这排能放几张：它后面还能接 1/2/4/6 张（2/3/5/7 个牛头）。还没有这种牌时按 5 张算。"],
  oddeven: ["奇偶牌放在一排旁边：这排只能接同奇偶的牌。开局放在最小起始牌那排，奇偶跟这张牌一样。", "有人收走任意一排后，奇偶牌移到另外三排里排尾最小的那排，奇偶改成那张牌的。"],
  mountain: ["登山牌所在那排改成从大到小接：牌要比排尾小。和普通排一样近时，优先放登山排。", "有人收走任意一排后，登山牌往下（或往上）移一排，到头就掉头。"],
  cow: ["奶牛占这排一个位置，所以这排放第 5 张就要收。", "有人往奶牛排放牌后，奶牛跳到另外三排里排尾最小的那排；如果那排因此满 6 格，放牌的人收走（保留最后一张）。"],
  flip: ["每人一局有一次机会：出牌时把两位数的数字倒过来用（比如 37 当 73）。这张牌仍按原牌算牛头。", "个位数的牌能不能反转规则书没写清，暂时不允许。"],
  coop: ["所有人是一队，对手是水牛：每轮水牛也翻一张牌参与摆放。", "翻牌后、放牌前，可以用翻开的特殊牌改变放牌（用掉补一张）。", "牌太小时队员自己挑一排收；水牛的小牌自动收最便宜的一排。", "打完 10 张，全队牛头（1–2 人时翻倍）比水牛少就赢。"],
};

function RulesModal({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  return (
    <div className="nm-modal" role="dialog" aria-label="规则" onClick={onClose}>
      <div className="nm-panel nm-rules-card" onClick={(e) => e.stopPropagation()}>
        <h3>怎么玩 · {VARIANTS[variant].name}</h3>
        <ul className="nm-rules-mini">
          <li>104 张牌，每人 10 张，桌上 4 排各放 1 张。</li>
          <li>每轮所有人同时选一张牌暗出，一起翻开，从小到大依次放。</li>
          <li>一张牌放到排尾比它小、且差距最小的那排后面。</li>
          <li>如果这张是那排的<b>第 6 张</b>，放牌的人收走前 5 张，自己这张成为新排头。</li>
          <li>如果比所有排尾都小，放牌的人挑一排全部收走，这张牌成为新排头。</li>
          <li>牌上的牛头是罚分：55 是 7 个，11 的倍数 5 个，10 的倍数 3 个，5 结尾 2 个，其余 1 个。</li>
          <li>10 张出完算一轮。结束时总牛头最少的人赢。</li>
          {VARIANT_RULES[variant].map((t) => <li key={t} className="nm-var-rule">{t}</li>)}
          {variant === "coop" && Object.values(SPECIALS).map((s) => <li key={s.name} className="nm-var-rule"><b>{s.name}</b>：{s.text}</li>)}
        </ul>
        <button className="nm-btn nm-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

function useNow(now: () => number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), 250);
    return () => clearInterval(t);
  }, []);
  return now();
}

function Timer({ deadline, total, now, urgent }: { deadline: number | null; total: number; now: () => number; urgent: boolean }) {
  const t = useNow(now);
  const left = deadline ? Math.max(0, Math.ceil((deadline - t) / 1000)) : null;
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (urgent && left !== null && left <= 5 && left > 0 && lastTick.current !== left) {
      lastTick.current = left;
      feel("tick");
    }
  }, [left, urgent]);
  if (left === null || !total) return <span className="nm-timer" aria-label="不限时">∞</span>;
  const r = Math.min(1, left / total);
  const color = r > 0.5 ? "var(--nm-ok)" : r > 0.2 ? "var(--nm-warn)" : "var(--nm-bad)";
  return (
    <span className={"nm-timer" + (left <= 10 ? " hot" : "")} data-testid="nm-timer" style={{ ["--p" as string]: `${r * 360}deg`, ["--c" as string]: color }} aria-label={`剩 ${left} 秒`}>
      {left}
    </span>
  );
}

const nameOf = (v: NMView, who: number) => (who === BUFFALO ? "水牛" : v.players[who]?.name ?? "?");
const playText = (p: Play) => (p.flipped ? `${p.card}→${p.key}` : String(p.card));

function describe(e: NMEvent, v: NMView): string | null {
  switch (e.t) {
    case "REVEAL": return "翻牌：" + e.plays.map((p) => `${nameOf(v, p.who)} ${playText(p)}`).join("、");
    case "PLACE": return null;
    case "TAKE": {
      const why = e.why === "full" ? "放成第 6 张" : e.why === "low" ? "牌太小" : e.why === "cow" ? "奶牛跳来满 6 格" : "特殊牌";
      return `${v.coop ? (e.who === BUFFALO ? "水牛" : "全队") : nameOf(v, e.who)} 收走第 ${e.row + 1} 排 ${e.cards.length} 张（${sumHeads(e.cards)} 牛头 · ${why}）`;
    }
    case "MARK": return `${e.kind === "oddeven" ? "奇偶牌" : e.kind === "mountain" ? "登山牌" : "奶牛"}移到第 ${e.row + 1} 排`;
    case "SPECIAL": return `${nameOf(v, e.by)} ${e.special === "UNSTOP" ? "撤掉" : "用了"}「${e.special === "UNSTOP" ? "停！" : SPECIALS[e.special].name}」${e.row !== undefined ? `（第 ${e.row + 1} 排）` : ""}`;
    case "PASSED": return "大家传完牌了";
    case "TIMEOUT": return "⏱ 超时，替没操作的人自动出";
    case "ROUND": return `第 ${e.round} 轮结束：` + e.scores.map((s, i) => `${nameOf(v, i)} ${s}`).join("、");
    case "END": return "游戏结束";
  }
}

type SpecialPick = { special: Special; who?: number; card?: number; from?: number; order: number[] };

function Game({ net, snap }: { net: Net; snap: NMRoomSnapshot }) {
  const v = snap.view!;
  const me = v.me;
  const coop = !!v.coop;
  const n = v.players.length;
  const variant = v.options.variant;
  const [sel, setSel] = useState<number | null>(null);
  const [flip, setFlip] = useState(false);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [sp, setSp] = useState<SpecialPick | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [fresh, setFresh] = useState<Map<string, number>>(new Map());
  const [taken, setTaken] = useState<Set<number>>(new Set());
  const seen = useRef(-1);

  const myPending = v.phase === "CHOOSE_ROW" && v.pending?.who === me;
  const mustPick = v.phase === "SELECT" && v.myPick === null;
  const mustPass = v.phase === "PASS" && v.myPass === null;
  const mustContinue = v.phase === "ROUND_END" && !v.players[me].ready;
  useTurnAlert(mustPick || mustPass || myPending, { sound: false });

  // 新事件：记录、短提示、放牌动画
  useEffect(() => {
    if (v.eventNo === seen.current) return;
    const first = seen.current < 0;
    seen.current = v.eventNo;
    if (first) return;
    const lines = v.events.map((e) => describe(e, v)).filter((x): x is string => !!x);
    if (lines.length) setLog((l) => [...lines.reverse(), ...l].slice(0, 80));
    const placed = new Map<string, number>();
    let k = 0;
    const tookRows = new Set<number>();
    for (const e of v.events) {
      if (e.t === "PLACE") placed.set(e.row + ":" + e.card, k++);
      if (e.t === "TAKE") {
        tookRows.add(e.row);
        const mine = e.who === me || (coop && e.who !== BUFFALO);
        feel(mine ? "lose" : "stamp", { vibration: e.who === me });
        toast(describe(e, v)!, mine ? "warn" : "info", 2600);
      }
      if (e.t === "REVEAL") feel("page");
      if (e.t === "END") feel(v.winners.includes(me) || v.coop?.result?.win ? "win" : "lose");
    }
    setFresh(placed);
    setTaken(tookRows);
    const t = setTimeout(() => { setFresh(new Map()); setTaken(new Set()); }, 1800 + k * 220);
    return () => clearTimeout(t);
  }, [v.eventNo]);

  useEffect(() => {
    if (sel !== null && !v.hand.includes(sel)) setSel(null);
    if (v.phase !== "PLACE" && v.phase !== "CHOOSE_ROW") setSp(null);
  }, [snap.version]);
  useEffect(() => { setFlip(false); }, [sel]);

  const send = async (body: Body) => {
    if (busy) return;
    setBusy(true);
    feel("submit");
    const err = await net.send({ ...body, version: snap.version } as NMClientCommand);
    setBusy(false);
    if (err) { toast(err, "error", 2600); feel("lose"); }
    return err;
  };

  const special = async (a: SpecialArgs) => {
    const err = await send({ type: "SPECIAL", ...a } as Body);
    if (!err) setSp(null);
  };

  const canFlip = (c: number) => { try { flipValue(c); return true; } catch { return false; } };
  const myFlipLeft = variant === "flip" && v.players[me].flip;

  // ---- 点排 ----
  const onRow = (i: number) => {
    if (sp) {
      if (sp.special === "TAKE7" || sp.special === "STOP") return void special({ special: sp.special, row: i });
      if (sp.special === "INSERT" && sp.who !== undefined) return void special({ special: "INSERT", who: sp.who, row: i });
      if (sp.special === "SHIFT" && sp.card !== undefined && sp.from !== undefined) return void special({ special: "SHIFT", from: sp.from, card: sp.card, to: i });
      return;
    }
    if (myPending) void send({ type: "ROW", row: i });
  };
  const onRowCard = (i: number, c: number) => {
    if (sp?.special === "SHIFT" && sp.card === undefined) { feel("select"); setSp({ ...sp, from: i, card: c }); return true; }
    return false;
  };
  const onQueue = (p: Play) => {
    if (!sp) return;
    if (sp.special === "SORT") {
      if (sp.order.includes(p.who)) return;
      const order = [...sp.order, p.who];
      if (order.length === v.queue.length) void special({ special: "SORT", order });
      else setSp({ ...sp, order });
      return;
    }
    if (p.who === BUFFALO) { toast("这张特殊牌不能用在水牛的牌上", "warn"); return; }
    if (sp.special === "FIRST" || sp.special === "LAST") return void special({ special: sp.special, who: p.who });
    if (sp.special === "INSERT") setSp({ ...sp, who: p.who });
  };
  const onHand = (c: number) => {
    if (sp?.special === "REPLACE") return void special({ special: "REPLACE", card: c });
    if (!(v.phase === "SELECT" || v.phase === "PASS")) return;
    feel("select");
    setSel(sel === c ? null : c);
  };

  const spPrompt = !sp ? "" :
    sp.special === "TAKE7" || sp.special === "STOP" ? `「${SPECIALS[sp.special].name}」：点一排` :
    sp.special === "REPLACE" ? "「替换」：点一张手牌换掉你出的牌" :
    sp.special === "INSERT" ? (sp.who === undefined ? "「插入」：先点一张待放的队员牌" : "「插入」：再点要插进的那排") :
    sp.special === "SHIFT" ? (sp.card === undefined ? "「移动」：先点桌上一张牌" : `「移动」：把 ${sp.card} 移到哪一排？`) :
    sp.special === "SORT" ? `「排序」：按放牌顺序依次点待放的牌（${sp.order.length}/${v.queue.length}）` :
    `「${SPECIALS[sp.special].name}」：点一张待放的队员牌`;

  // ---- 状态行 ----
  const waitingFor = (f: (p: NMView["players"][number]) => boolean) => v.players.filter(f).map((p) => p.name).join("、");
  const nextName = v.players[(me + 1) % n].name;
  let status = "";
  if (sp) status = spPrompt;
  else if (v.phase === "PASS") status = mustPass ? `选一张牌传给 ${nextName}` : `等 ${waitingFor((p) => !p.passed)} 传牌`;
  else if (v.phase === "SELECT") status = mustPick ? "选一张牌出" : `已出 ${v.myPick}${v.myPickFlip ? "（反转）" : ""}，等 ${waitingFor((p) => !p.picked)}（还可以换）`;
  else if (v.phase === "CHOOSE_ROW") status = myPending ? `你的 ${v.pending!.card} 放不进任何一排：点一排收走` : `等 ${nameOf(v, v.pending!.who)} 挑一排收走`;
  else if (v.phase === "PLACE") status = v.queue.length ? `下一张：${nameOf(v, v.queue[0].who)} 的 ${playText(v.queue[0])}${v.preview !== null ? ` → 第 ${v.preview + 1} 排` : " → 太小要收一排"}。可先用特殊牌` : "";
  else if (v.phase === "ROUND_END") status = `第 ${v.round} 轮结束`;
  else if (v.phase === "FINISHED") status = "游戏结束";

  const [showRound, setShowRound] = useState(v.phase === "ROUND_END");
  useEffect(() => {
    if (v.phase !== "ROUND_END") { setShowRound(false); return; }
    const t = setTimeout(() => setShowRound(true), 1600);
    return () => clearTimeout(t);
  }, [v.phase]);
  const [showFinal, setShowFinal] = useState(v.phase === "FINISHED");
  useEffect(() => {
    if (v.phase !== "FINISHED") { setShowFinal(false); return; }
    const t = setTimeout(() => setShowFinal(true), 2200);
    return () => clearTimeout(t);
  }, [v.phase]);
  if (v.phase === "FINISHED" && showFinal) return <Final net={net} snap={snap} log={log} />;

  const hand = v.hand;
  const timerTotal = v.phase === "ROUND_END" ? 20 : v.options.seconds;
  const urgent = mustPick || mustPass || myPending;
  const queueShown = v.phase === "PLACE" || v.phase === "CHOOSE_ROW";
  const handActive = (v.phase === "SELECT" || v.phase === "PASS") || sp?.special === "REPLACE";

  return (
    <div className={"nm-game" + (urgent ? " my-turn" : "") + (coop ? " coop" : "")} data-testid="nm-game" data-phase={v.phase}>
      <header className="nm-top">
        <span className="nm-code">房间 {snap.code}</span>
        <span className="nm-round" data-testid="nm-round">{VARIANTS[variant].name} · {v.round > 1 || v.options.end.kind !== "score" || coop ? `第${v.round}轮 ` : ""}{v.trick}/10</span>
        <Timer deadline={v.deadline} total={timerTotal} now={net.now} urgent={urgent} />
        <button className="nm-btn nm-icon" aria-label="表情" onClick={() => setEmoteOpen(!emoteOpen)}>🙂</button>
        <button className="nm-btn nm-icon" aria-label="菜单" data-testid="nm-menu" onClick={() => setMenu(!menu)}>☰</button>
        {emoteOpen && (
          <div className="nm-menu nm-emotes">
            {NM_EMOTES.map((e) => <button key={e} className="nm-btn nm-icon" onClick={() => { net.emote(e); setEmoteOpen(false); }}>{e}</button>)}
          </div>
        )}
        {menu && (
          <div className="nm-menu" role="menu">
            <button className="nm-btn" onClick={() => { setSoundOn(!sound); setSound(!sound); }}>音效：{sound ? "开" : "关"}</button>
            <button className="nm-btn" onClick={() => { setRules(true); setMenu(false); }}>规则</button>
            <button className="nm-btn" data-testid="nm-log-open" onClick={() => { setLogOpen(true); setMenu(false); }}>记录</button>
            <a className="nm-btn" href="/">退出到大厅</a>
          </div>
        )}
      </header>

      <Players v={v} />

      <div className={"nm-status" + (urgent ? " turn" : "")} data-testid="nm-status" role="status">
        {status}
        {sp && <button className="nm-btn nm-mini" onClick={() => setSp(null)}>取消</button>}
      </div>

      <Rows v={v} fresh={fresh} taken={taken}
        clickable={myPending || (!!sp && (sp.special === "TAKE7" || sp.special === "STOP" || (sp.special === "INSERT" && sp.who !== undefined) || (sp.special === "SHIFT" && sp.card !== undefined)))}
        cardClickable={sp?.special === "SHIFT" && sp.card === undefined}
        onRow={onRow} onRowCard={onRowCard} chosenCard={sp?.card} />

      {queueShown && v.queue.length + (v.pending ? 1 : 0) > 0 && (
        <div className="nm-queue" data-testid="nm-queue" aria-label="待放的牌">
          <span className="nm-queue-label">待放</span>
          {v.pending && (
            <span className="nm-qitem pending"><small>{nameOf(v, v.pending.who)}</small><Card n={v.pending.card} size="sm" flipped={v.pending.flipped ? v.pending.key : undefined} /></span>
          )}
          {v.queue.map((p, i) => (
            <button key={p.who + ":" + p.card} className={"nm-qitem" + (i === 0 && !v.pending ? " next" : "") + (sp?.order.includes(p.who) ? " ordered" : "") + (sp && sp.special !== "TAKE7" && sp.special !== "STOP" && sp.special !== "SHIFT" && sp.special !== "REPLACE" ? " pickable" : "")}
              disabled={!sp} onClick={() => onQueue(p)} data-testid={"nm-q-" + p.who}>
              <small>{p.who === BUFFALO && <Pic name="buffalo" size={14} />}{nameOf(v, p.who)}{sp?.special === "SORT" && sp.order.includes(p.who) ? ` #${sp.order.indexOf(p.who) + 1}` : ""}</small>
              <Card n={p.card} size="sm" flipped={p.flipped ? p.key : undefined} />
            </button>
          ))}
        </div>
      )}

      {coop && <CoopPanel v={v} busy={busy} sp={sp} setSp={setSp} send={send} />}

      <div className={"nm-hand" + (handActive ? "" : " idle")} data-testid="nm-hand">
        {hand.map((c) => (
          <button key={c} className={"nm-handcard" + (sel === c ? " sel" : "") + (v.myPick === c ? " picked" : "") + (v.myPass === c ? " passed" : "")}
            data-testid={"nm-hand-" + c} disabled={!handActive || busy} onClick={() => onHand(c)} aria-pressed={sel === c}>
            <Card n={c} size="md" />
          </button>
        ))}
        {!hand.length && <p className="nm-note">手牌出完了</p>}
      </div>

      <div className="nm-dock">
        {v.phase === "SELECT" && (
          <>
            {myFlipLeft && sel !== null && canFlip(sel) && (
              <button className={"nm-btn" + (flip ? " on" : "")} data-testid="nm-flip" aria-pressed={flip} onClick={() => setFlip(!flip)}>
                {flip ? `反转：当 ${flipValue(sel)}` : `反转成 ${flipValue(sel)}？`}
              </button>
            )}
            <button className="nm-btn nm-primary" data-testid="nm-play" disabled={sel === null || busy || (sel === v.myPick && flip === v.myPickFlip)}
              onClick={() => sel !== null && void send({ type: "PICK", card: sel, flip: flip || undefined })}>
              {busy ? "提交中…" : sel === null ? (v.myPick === null ? "点一张手牌" : `已出 ${v.myPick}，等别人`) : sel === v.myPick && flip === v.myPickFlip ? `已出 ${sel}` : v.myPick !== null ? `换成 ${sel}${flip ? "（反转）" : ""}` : `出 ${sel}${flip ? `（当 ${flipValue(sel)}）` : ""}`}
            </button>
          </>
        )}
        {v.phase === "PASS" && (
          <button className="nm-btn nm-primary" data-testid="nm-pass" disabled={sel === null || busy || v.myPass !== null}
            onClick={() => sel !== null && void send({ type: "PASS", card: sel })}>
            {v.myPass !== null ? `已传 ${v.myPass}，等别人` : sel === null ? `点一张牌传给 ${nextName}` : `把 ${sel} 传给 ${nextName}`}
          </button>
        )}
        {v.phase === "CHOOSE_ROW" && (
          <button className="nm-btn nm-primary" disabled>{myPending ? "点上面一排收走" : `等 ${nameOf(v, v.pending!.who)} 选排`}</button>
        )}
        {v.phase === "PLACE" && coop && (
          <button className="nm-btn nm-primary" data-testid="nm-next" disabled={busy || !!sp || !v.queue.length} onClick={() => void send({ type: "NEXT" })}>
            {sp ? "先完成特殊牌" : v.queue.length ? `放下 ${nameOf(v, v.queue[0].who)} 的 ${v.queue[0].card}` : "放完了"}
          </button>
        )}
        {(v.phase === "FINISHED") && <button className="nm-btn nm-primary" disabled>马上结算…</button>}
      </div>

      {v.phase === "ROUND_END" && showRound && <RoundEnd v={v} busy={busy} mustContinue={mustContinue} onContinue={() => void send({ type: "CONTINUE" })} net={net} />}
      {rules && <RulesModal variant={variant} onClose={() => setRules(false)} />}
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function Players({ v }: { v: NMView }) {
  return (
    <ul className="nm-seats" data-testid="nm-seats">
      {v.players.map((p, i) => (
        <li key={i} className={(i === v.me ? "me " : "") + (p.picked || p.passed ? "done" : "")}>
          <span className="nm-name">{(v.phase === "SELECT" && p.picked) || (v.phase === "PASS" && p.passed) ? <img className="nm-mini-back" src={nmArt("back")} alt="" aria-hidden="true" /> : null}{p.name}</span>
          <span className="nm-flags">
            {(v.phase === "SELECT" && p.picked) || (v.phase === "PASS" && p.passed) ? <i className="ok">✓</i> : v.phase === "SELECT" || v.phase === "PASS" ? <i className="wait">…</i> : null}
            {v.options.variant === "flip" && <i className={"flip" + (p.flip ? "" : " used")} title={p.flip ? "反转还没用" : "反转已用"}><Pic name="flip" size={18} /></i>}
          </span>
          {!v.coop && <span className="nm-score"><BullIcon size={12} />{p.heads}<small>/{v.phase === "ROUND_END" || v.phase === "FINISHED" ? p.total : p.total + p.heads}</small></span>}
          {v.coop && <span className="nm-score">{p.handCount} 张</span>}
        </li>
      ))}
    </ul>
  );
}

function Rows({ v, fresh, taken, clickable, cardClickable, onRow, onRowCard, chosenCard }: {
  v: NMView; fresh: Map<string, number>; taken: Set<number>; clickable: boolean; cardClickable: boolean;
  onRow: (i: number) => void; onRowCard: (i: number, c: number) => boolean; chosenCard?: number;
}) {
  const m = v.marks;
  return (
    <div className="nm-rows" data-testid="nm-rows">
      {v.rows.map((r, i) => {
        const cap = v.capacities[i];
        const cow = m.cow?.row === i;
        const heads = sumHeads(r.cards);
        const isPreview = v.preview === i;
        const stopped = !!r.stop;
        return (
          <div key={i} role={clickable ? "button" : undefined} tabIndex={clickable ? 0 : undefined}
            className={"nm-rowline" + (clickable && !stopped ? " clickable" : "") + (isPreview ? " preview" : "") + (taken.has(i) ? " taken" : "") + (stopped ? " stopped" : "") + (v.coop?.empty === i ? " empty" : "")}
            data-testid={"nm-row-" + i} onClick={() => clickable && onRow(i)} onKeyDown={(e) => { if (clickable && (e.key === "Enter" || e.key === " ")) onRow(i); }}
            aria-label={`第 ${i + 1} 排，${r.cards.length} 张，${heads} 牛头${clickable ? "，点击选择" : ""}`}>
            <span className="nm-rowhead">
              <b>{i + 1}</b>
              <small><BullIcon size={10} />{heads}</small>
            </span>
            <span className={"nm-rowcards" + (cap > 5 ? " tight" : "")}>
              {r.cards.map((c) => {
                const k = fresh.get(i + ":" + c);
                return (
                  <span key={c} className={"nm-rc" + (k !== undefined ? " just" : "") + (chosenCard === c ? " chosen" : "")} style={k !== undefined ? { animationDelay: `${k * 220}ms` } : undefined}
                    onClick={(e) => { if (cardClickable && onRowCard(i, c)) e.stopPropagation(); }}>
                    <Card n={c} size="sm" className={cardClickable ? "pickable" : ""} />
                  </span>
                );
              })}
              {cow && <span className="nm-rc nm-cow" title="跳跃奶牛占一格"><Pic name="cow" size={34} /></span>}
              {Array.from({ length: Math.max(0, cap - r.cards.length) }, (_, k) => <span key={"e" + k} className="nm-slot" />)}
              <span className="nm-slot trigger" title="放到这一格的人收走这排"><BullIcon size={14} /></span>
            </span>
            <span className="nm-marks">
              {m.oddeven?.row === i && <i className="mk oddeven" title={m.oddeven.even ? "这排只接双数" : "这排只接单数"}><Pic name="oddeven" size={26} /><b>{m.oddeven.even ? "双" : "单"}</b></i>}
              {m.mountain?.row === i && <i className="mk mountain" title="这排从大到小接"><Pic name="mountain" size={26} /><b>降</b></i>}
              {r.take7 && <i className="mk take7">7</i>}
              {stopped && <i className="mk stop">停</i>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function CoopPanel({ v, busy, sp, setSp, send }: { v: NMView; busy: boolean; sp: SpecialPick | null; setSp: (s: SpecialPick | null) => void; send: (b: Body) => Promise<string | null | undefined> }) {
  const c = v.coop!;
  const canUse = (v.phase === "PLACE" || v.phase === "CHOOSE_ROW") && !busy;
  const myQueued = v.queue.some((p) => p.who === v.me) || v.pending?.who === v.me;
  const why = (s: Special): string => {
    if (!canUse) return "翻牌后才能用";
    if (s === "REPLACE" && !myQueued) return "你的牌已放下";
    if (s === "SHIFT" && !v.queue.length && !v.pending) return "没有待放的牌";
    return "";
  };
  return (
    <section className="nm-coop" data-testid="nm-coop" aria-label="合作模式">
      <div className="nm-coop-score">
        <span>全队 <BullIcon size={12} />{c.teamHeads}{v.players.length <= 2 ? "×2" : ""}</span>
        <span className="nm-buffalo-chip"><Pic name="buffalo" size={28} />水牛牌库 {c.deckCount} · 水牛收了 {c.pileCount} 张</span>
        <span>特殊牌库 {c.stackCount}</span>
      </div>
      <div className="nm-specials">
        {c.faceUp.map((s, k) => {
          const w = why(s);
          return (
            <button key={s + k} className={"nm-special" + (sp?.special === s ? " on" : "")} data-testid={"nm-sp-" + s} disabled={!!w}
              onClick={() => { feel("select"); setSp(sp?.special === s ? null : { special: s, order: [] }); }} title={SPECIALS[s].text}>
              <Pic name={"sp-" + s.toLowerCase()} size={40} className="nm-sp-ico" />
              <span className="nm-sp-txt"><b>{SPECIALS[s].name}</b>
              <small>{w || SPECIALS[s].text}</small></span>
            </button>
          );
        })}
        {!c.faceUp.length && <p className="nm-note">没有翻开的特殊牌</p>}
      </div>
      {v.rows.some((r) => r.stop) && (
        <div className="nm-unstop">
          {v.rows.map((r, i) => r.stop ? <button key={i} className="nm-btn nm-mini" disabled={busy} onClick={() => void send({ type: "UNSTOP", row: i })}>撤掉第 {i + 1} 排的「停！」</button> : null)}
        </div>
      )}
    </section>
  );
}

function RoundEnd({ v, busy, mustContinue, onContinue, net }: { v: NMView; busy: boolean; mustContinue: boolean; onContinue: () => void; net: Net }) {
  const rows = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => a.total - b.total);
  return (
    <div className="nm-modal" role="dialog" aria-label="本轮结算" data-testid="nm-round-end">
      <div className="nm-panel nm-round-card">
        <h3>第 {v.round} 轮结算</h3>
        <table className="nm-table">
          <thead><tr><th>玩家</th><th>本轮</th><th>总分</th><th /></tr></thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.i} className={p.i === v.me ? "me" : ""}>
                <td className="nm-name">{p.name}</td>
                <td><span className="nm-inl"><BullIcon size={11} />{p.rounds[p.rounds.length - 1] ?? 0}</span></td>
                <td><b>{p.total}</b></td>
                <td>{p.ready ? "✓" : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="nm-note">
          {v.options.end.kind === "score" ? `有人到 ${v.options.end.target} 分就结束` : v.options.end.kind === "rounds" ? `共 ${v.options.end.rounds} 轮` : "锦标赛共 3 轮"}
          · <Timer deadline={v.deadline} total={20} now={net.now} urgent={false} /> 秒后自动开始下一轮
        </p>
        <button className="nm-btn nm-primary" data-testid="nm-continue" disabled={!mustContinue || busy} onClick={onContinue}>
          {mustContinue ? "开始下一轮" : `等 ${v.players.filter((p) => !p.ready).map((p) => p.name).join("、")}`}
        </button>
      </div>
    </div>
  );
}

function LogModal({ log, onClose }: { log: string[]; onClose: () => void }) {
  return (
    <div className="nm-modal" role="dialog" aria-label="记录" onClick={onClose}>
      <div className="nm-panel nm-log" onClick={(e) => e.stopPropagation()} data-testid="nm-log">
        <h3>记录</h3>
        {log.length ? <ol>{log.map((l, i) => <li key={i}>{l}</li>)}</ol> : <p className="nm-note">还没有记录</p>}
        <button className="nm-btn nm-primary" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

function Final({ net, snap, log }: { net: Net; snap: NMRoomSnapshot; log: string[] }) {
  const v = snap.view!;
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const [logOpen, setLogOpen] = useState(false);
  const c = v.coop;
  const won = c ? !!c.result?.win : v.winners.includes(v.me);
  const rows = useMemo(() => v.players.map((p, i) => ({ ...p, i })).sort((a, b) => a.total - b.total), [v]);
  return (
    <div className={"nm-panel nm-final" + (won ? " won" : " lost")} data-testid="nm-final">
      <img className="nm-result-art" src={nmArt(won ? "win" : "lose")} alt="" aria-hidden="true" width={320} height={200} />
      <p className="nm-result">{won ? "你赢了！" : c ? "水牛赢了，下次再战" : "差一点！下一局再来"}</p>
      {c?.result ? (
        <div className="nm-coop-final">
          <div><span>全队</span><b>{c.result.team}</b><small>{c.result.doubled ? "（1–2 人翻倍）" : ""}</small></div>
          <div><span>水牛</span><b>{c.result.buffalo}</b></div>
          <p>{c.result.win ? "全队牛头比水牛少，赢了！" : "全队牛头没有比水牛少。"}</p>
        </div>
      ) : (
        <>
          <h2>{v.winners.map((i) => v.players[i].name).join("、")} 获胜！</h2>
          <table className="nm-table">
            <thead><tr><th>名次</th><th>玩家</th>{v.players[0].rounds.map((_, r) => <th key={r}>第{r + 1}轮</th>)}<th>总分</th></tr></thead>
            <tbody>
              {rows.map((p, k) => (
                <tr key={p.i} className={(v.winners.includes(p.i) ? "win " : "") + (p.i === v.me ? "me" : "")}>
                  <td>{k + 1}</td>
                  <td className="nm-name">{p.name}</td>
                  {p.rounds.map((s, r) => <td key={r}>{s}</td>)}
                  <td><b>{p.total}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <button className="nm-btn" onClick={() => setLogOpen(true)}>查看记录</button>
      <a className="nm-btn" href="/">回大厅</a>
      <div className="nm-dock">
        {me?.host ? (
          <button className="nm-btn nm-primary" data-testid="nm-again" onClick={() => void net.lobby({ type: "START" })}>再来一局</button>
        ) : (
          <button className="nm-btn nm-primary" disabled>等房主开下一局…</button>
        )}
      </div>
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}
