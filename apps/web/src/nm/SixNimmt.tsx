import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  BUFFALO, SPECIALS, VARIANTS, capacityOf, flipValue, sumHeads, targetRow, validateOptions,
  type EndRule, type NMEvent, type NMState, type NMView, type Play, type Special, type SpecialArgs, type Variant,
} from "../../../../packages/six-nimmt/src/index.ts";
import { NM_EMOTES, type NMClientCommand, type NMRoomSnapshot } from "../../../../packages/shared/src/nm-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { playFxSound } from "../game-sound.ts";
import { RollingNumber } from "../feel/RollingNumber.tsx";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createNMRoom, savedName, useNMRoom } from "./nm-net.ts";
import { Avatar, BullIcon, Card, CardBack, FlyMark, Pic, TableCard, nmArt } from "./art.tsx";
import { Barn } from "./Barn.tsx";
import { cue } from "./sfx.ts";
import { tossToSeat, useStage, type Disp } from "./stage.ts";
import { Tray } from "./Tray.tsx";
import "./nm.css";
import "./barn.css";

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
  if (!room) return <div className="nm-world nm-center"><Barn night={0} /><Spinner />{err || "正在创建房间…"}{err && <a className="nm-btn" href="/">回大厅</a>}</div>;
  return <NMRoomView code={room} token={credentials.token} />;
}

function Spinner() {
  return <span className="nm-spinner" aria-hidden="true"><BullIcon size={28} /></span>;
}

function NMRoomView({ code, token }: { code: string; token?: string }) {
  const net = useNMRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="nm-world nm-center">{net.error}<a className="nm-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="nm-world nm-center"><Barn night={0} /><Spinner />正在进入房间…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="nm" code={code} host={!token && host} buttonClass="nm-btn nm-host-btn" tokenKey={"nm-seat-" + code} actionTarget=".nm-top, .nm-lobby .nm-lobby-head">
      <div className="nm-world" data-testid="nm-root">
        {(snap.kicked || !snap.mySeat || snap.stage === "lobby" || !snap.view) && <Barn night={0} />}
        {!net.connected && <div className="nm-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? <KickedView party={!!token} /> : !snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="nm-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="nm-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function KickedView({ party }: { party: boolean }) {
  return (
    <div className="nm-panel nm-kicked" data-testid="nm-kicked">
      <div className="nm-sheet">
        <h2>你已被移出本局</h2>
        {party
          ? <p className="nm-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
          : <><p className="nm-kicked-note">你的座位已由人机接替继续完成本局。</p><a className="nm-btn nm-primary" href="/?game=nm">回到牛头王大厅</a></>}
      </div>
    </div>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"nm-logo" + (small ? " small" : "")}>
      <img className="nm-logo-img" src={nmArt("logo")} alt="牛头王" width={320} height={160} decoding="async" />
      <small>6 nimmt! · 谁放第 6 张谁收牛</small>
    </div>
  );
}

function Join({ net, snap }: { net: Net; snap: NMRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="nm-panel nm-join nm-enter">
      <Logo />
      <div className="nm-sheet">
        <p className="nm-join-meta">房间 <b className="nm-code-big">{snap.code}</b> · 已有 {snap.players.length} 人 · {VARIANTS[snap.variant].name}</p>
        <label className="nm-field">
          <span>你的昵称</span>
          <input data-testid="nm-name" value={name} maxLength={12} placeholder="比如：小牛" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="nm-btn nm-primary" data-testid="nm-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim(name.trim())) ?? ""); setBusy(false); }}>
          {busy ? "加入中…" : name.trim() ? "加入房间" : "先填昵称"}
        </button>
        <button className="nm-btn nm-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="nm-note">游戏已经开始。输入原来的昵称就能接回座位。</p>}
        {(net.error || msg) && <p className="nm-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal variant={snap.variant} onClose={() => setRules(false)} />}
    </div>
  );
}

const VARIANT_ORDER: Variant[] = ["classic", "expert", "pass", "varlen", "oddeven", "mountain", "cow", "flip", "luggage", "coop"];
const VARIANT_ICON: Record<Variant, string> = { classic: "face-1", pass: "sp-shift", varlen: "face-3", oddeven: "oddeven", mountain: "mountain", cow: "cow", flip: "flip", expert: "expert", luggage: "luggage", coop: "buffalo" };
const endText = (e: EndRule) => (e.kind === "score" ? `有人到 ${e.target} 分结束` : e.kind === "rounds" ? `打 ${e.rounds} 轮结束` : "锦标赛：固定 3 轮");

function Lobby({ net, snap, party }: { net: Net; snap: NMRoomSnapshot; party: boolean }) {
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
  if (!need && n < vmeta.min) need = `还差 ${vmeta.min - n} 人才能开始`;
  const act = async (a: Parameters<Net["lobby"]>[0]) => {
    feel("tap");
    setMsg((await net.lobby(a)) ?? "");
  };
  const endKind = snap.end.kind === "score" ? (snap.end.target === 66 ? "66" : "score") : snap.end.kind;
  const humans = snap.players.filter((p) => !p.bot);
  return (
    <div className="nm-panel nm-lobby nm-enter" data-testid="nm-lobby">
      <div className="nm-lobby-head">
        <Logo small />
      </div>

      {!party && <section className="nm-card-sec nm-invite">
        <div>
          <small>房间号</small>
          <b className="nm-code-big">{snap.code}</b>
        </div>
        <button className="nm-btn" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); toast("邀请链接已复制，发给朋友就能加入", "success", 2200); }, () => toast("复制失败，请手动复制地址栏", "warn")); }}>
          {copied ? "已复制链接" : "复制邀请链接"}
        </button>
      </section>}

      <section className="nm-card-sec">
        <h4>玩法 {!host && <small>（房主来选）</small>}</h4>
        <div className="nm-variants">
          {VARIANT_ORDER.map((v) => (
            <button key={v} className={"nm-vtile" + (snap.variant === v ? " on" : "")} disabled={!host} aria-pressed={snap.variant === v} data-testid={"nm-variant-" + v} onClick={() => act({ type: "SET_VARIANT", variant: v })}>
              {VARIANT_ICON[v].startsWith("face") ? <span className="nm-vicon" aria-hidden="true" style={{ backgroundImage: `url(${nmArt(VARIANT_ICON[v])})` }} /> : <Pic name={VARIANT_ICON[v]} size={44} />}
              <span>{v === "coop" ? "击败水牛" : VARIANTS[v].name}</span>
            </button>
          ))}
        </div>
        <p className="nm-blurb" data-testid="nm-variant-blurb"><b>{vmeta.name}</b>　{vmeta.blurb}<small>{vmeta.min}–{vmeta.max} 人</small></p>
      </section>

      <section className="nm-card-sec">
        {!coop ? (
          <div className="nm-row">
            <h4>结束条件 <small>{endText(snap.end)}</small></h4>
            <div className="nm-seg">
              <button className={"nm-btn" + (endKind === "66" ? " on" : "")} disabled={!host} onClick={() => act({ type: "SET_END", end: { kind: "score", target: 66 } })}>66 分</button>
              <button className={"nm-btn" + (endKind === "score" ? " on" : "")} disabled={!host} data-testid="nm-end-score" onClick={() => { const c = Number(custom); const t = c >= 10 && c <= 200 && c !== 66 ? c : 100; setCustom(String(t)); void act({ type: "SET_END", end: { kind: "score", target: t } }); }}>自定分数</button>
              <button className={"nm-btn" + (endKind === "rounds" ? " on" : "")} disabled={!host} data-testid="nm-end-rounds" onClick={() => { setCustom("3"); void act({ type: "SET_END", end: { kind: "rounds", rounds: 3 } }); }}>固定轮数</button>
              <button className={"nm-btn" + (endKind === "tournament" ? " on" : "")} disabled={!host} data-testid="nm-end-tournament" onClick={() => act({ type: "SET_END", end: { kind: "tournament" } })}>锦标赛</button>
            </div>
            {host && (endKind === "score" || endKind === "rounds") && (
              <label className="nm-field inline">
                <span>{endKind === "score" ? "到多少分结束（10–200）" : "打几轮（1–20）"}</span>
                <input type="number" inputMode="numeric" data-testid="nm-end-value" value={custom} min={1} max={200} onChange={(e) => setCustom(e.target.value)}
                  onBlur={() => act({ type: "SET_END", end: endKind === "score" ? { kind: "score", target: Number(custom) } : { kind: "rounds", rounds: Number(custom) } })} />
              </label>
            )}
            {snap.end.kind === "tournament" && <p className="nm-note">锦标赛：固定 3 轮，至少 4 人，总牛头最少的人赢。</p>}
          </div>
        ) : (
          <p className="nm-note">合作模式打一手 10 张牌。全队收的牛头比水牛少就赢；1–2 人时全队牛头翻倍。</p>
        )}
        <div className="nm-row">
          <h4>每次出牌限时 <small>超时自动替你出</small></h4>
          <div className="nm-seg">
            {([30, 60, 0] as const).map((s) => (
              <button key={s} className={"nm-btn" + (snap.seconds === s ? " on" : "")} disabled={!host} aria-pressed={snap.seconds === s} data-testid={"nm-seconds-" + s} onClick={() => act({ type: "SET_SECONDS", seconds: s })}>
                {s ? `${s} 秒` : "不限时"}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="nm-card-sec">
        <h4>玩家 <small>{n} / {vmeta.max} 人</small></h4>
        <ul className="nm-players">
          {snap.players.map((p, i) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <Avatar name={p.name} seat={i} size={34} />
              <span className="nm-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {host && p.bot && <button className="nm-btn nm-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除人机</button>}
            </li>
          ))}
        </ul>
        {host && (
          <button className="nm-btn nm-dashed" data-testid="nm-add-bot" disabled={n >= vmeta.max} onClick={() => act({ type: "ADD_BOT" })}>
            {n >= vmeta.max ? `${vmeta.name}最多 ${vmeta.max} 人` : "＋ 加一个人机"}
          </button>
        )}
        {host && humans.length > 1 && (
          <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />
        )}
      </section>

      <section className="nm-card-sec nm-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>所有人同时暗出一张牌，翻开后从小到大接到桌上 4 排里。</li>
          <li>接在排尾最接近、又比它小的那排；放成<b>第 6 张</b>的人收走前 5 张。</li>
          <li>牌比所有排尾都小，就挑一排收走。牛头越少越好。</li>
        </ol>
        <button className="nm-btn nm-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>

      {!party && <a className="nm-btn nm-ghost" href="/">回大厅</a>}
      {msg && <p className="nm-error">{msg}</p>}
      <div className="nm-dock">
        {host ? (
          <button className="nm-btn nm-primary" data-testid="nm-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>
            {need || `开始游戏 · ${n} 人 · ${vmeta.name}`}
          </button>
        ) : (
          <button className="nm-btn nm-primary" disabled>{need || "等房主开始…"}</button>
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
  expert: ["只用 1 到「人数×10+4」的牌（3 人用 1–34），全部亮在桌上。", "轮流各挑一张，直到每人 10 张；剩下的 4 张起 4 排。第一轮随机一人先挑，顺时针轮流，下一轮换下一位先挑。", "官方规则只写了「轮流拿」，先后顺序是本站规则。"],
  luggage: ["发牌时，行李箱洗在最上面 20 张里：发到的人把它亮在面前，再补一张牌。", "拿着行李箱的人每次收排，都要把它传给下一位（左手边）。", "每轮结束时，拿着行李箱的人多算 10 个牛头；下一轮重新发。", "官方规则没写清是每轮还是整场结束时算，本站按每轮算。"],
  coop: ["所有人是一队，对手是水牛：每轮水牛也翻一张牌参与摆放。", "翻牌后、放牌前，可以用翻开的特殊牌改变放牌（用掉补一张）。", "牌太小时队员自己挑一排收；水牛的小牌自动收最便宜的一排。", "打完 10 张，全队牛头（1–2 人时翻倍）比水牛少就赢。"],
};

function RulesModal({ variant, onClose }: { variant: Variant; onClose: () => void }) {
  return (
    <div className="nm-modal" role="dialog" aria-label="规则" onClick={onClose}>
      <div className="nm-panel nm-sheet-modal" onClick={(e) => e.stopPropagation()}>
        <h3>怎么玩 · {VARIANTS[variant].name}</h3>
        <div className="nm-rule-cards">
          {[1, 2, 3, 5, 7].map((h) => <Card key={h} n={{ 1: 1, 2: 5, 3: 10, 5: 11, 7: 55 }[h]!} size="sm" />)}
        </div>
        <ul className="nm-rules">
          <li>104 张牌，每人 10 张，桌上 4 排各放 1 张。</li>
          <li>每轮所有人同时选一张牌暗出，一起翻开，从小到大依次放。</li>
          <li>一张牌放到排尾比它小、且差距最小的那排后面。</li>
          <li>如果这张是那排的<b>第 6 张</b>，放牌的人收走前 5 张，自己这张成为新排头。</li>
          <li>如果比所有排尾都小，放牌的人挑一排全部收走，这张牌成为新排头。</li>
          <li>牌上的牛头是罚分：55 是 7 个，11 的倍数 5 个，10 的倍数 3 个，5 结尾 2 个，其余 1 个。</li>
          <li>10 张出完算一轮。结束时总牛头最少的人赢。</li>
          {VARIANT_RULES[variant].map((t) => <li key={t} className="nm-var-rule">{t}</li>)}
        </ul>
        {variant === "coop" && (
          <ul className="nm-sp-rules">
            {(Object.keys(SPECIALS) as Special[]).map((s) => <li key={s}><Pic name={"sp-" + s.toLowerCase()} size={36} /><span><b>{SPECIALS[s].name}</b>{SPECIALS[s].text}</span></li>)}
          </ul>
        )}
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

function Timer({ deadline, total, now, urgent, small = false }: { deadline: number | null; total: number; now: () => number; urgent: boolean; small?: boolean }) {
  const t = useNow(now);
  const left = deadline ? Math.max(0, Math.ceil((deadline - t) / 1000)) : null;
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (urgent && left !== null && left <= 5 && left > 0 && lastTick.current !== left) {
      lastTick.current = left;
      feel("tick");
    }
  }, [left, urgent]);
  if (left === null || !total) return <span className={"nm-timer off" + (small ? " small" : "")} aria-label="不限时">不限</span>;
  const r = Math.min(1, left / total);
  const color = r > 0.5 ? "var(--nm-ok)" : r > 0.2 ? "var(--nm-warn)" : "var(--nm-bad)";
  return (
    <span className={"nm-timer" + (left <= 5 && urgent ? " hot" : "") + (small ? " small" : "")} data-testid="nm-timer" style={{ ["--p" as string]: `${r * 360}deg`, ["--c" as string]: color }} aria-label={`剩 ${left} 秒`}>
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
    case "TIMEOUT": return "超时了，替没操作的人自动出";
    case "ROUND": return `第 ${e.round} 轮结束：` + e.scores.map((s, i) => `${nameOf(v, i)} ${s}`).join("、") + (e.luggage !== undefined ? `（${nameOf(v, e.luggage)} 拿着行李箱 +10）` : "");
    case "DRAFT": return `${nameOf(v, e.who)} 挑了 ${e.card}`;
    case "LUGGAGE": return `行李箱传给 ${nameOf(v, e.to)}`;
    case "END": return "游戏结束";
  }
}

type SpecialPick = { special: Special; who?: number; card?: number; from?: number; order: number[] };

function Game({ net, snap, party }: { net: Net; snap: NMRoomSnapshot; party: boolean }) {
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
  const [caption, setCaption] = useState("");
  const seen = useRef(v.eventNo);

  const gameRef = useRef<HTMLDivElement>(null);
  const { disp, from, skip } = useStage(v, snap.match, (evs) => {
    setSel(null);
    const e = evs.find((x) => x.t === "SPECIAL");
    setCaption(e ? describe(e, v)! : "从小到大，一张张放进牛栏");
  });
  // 桌上的牌多大：量一量牌桌到底部还剩多少高度，竖屏牛栏占六成、手牌占四成，宽屏牛栏独占左边
  useLayoutEffect(() => {
    const g = gameRef.current;
    if (!g) return;
    const fit = () => {
      const rows = g.querySelector<HTMLElement>(".nm-rows"), tray = g.querySelector<HTMLElement>(".nm-tray");
      if (!rows || !tray) return;
      const box = g.getBoundingClientRect(), side = getComputedStyle(g).display === "grid";
      // 场景跟着走：桌子后沿对齐第一条牛栏的上边
      const wide = !!g.querySelector(".nm-scene.k-w"), edge = wide ? 0.225 : 0.215, top = rows.getBoundingClientRect().top - box.top + 8;
      const full = wide ? innerWidth / 1.6 : innerWidth * 2, tall = Math.max(0, (edge * box.height - top) / (1 - edge));
      g.style.setProperty("--up", (full >= box.height + tall ? Math.min(Math.max(0, full * edge - top), full - box.height) : tall).toFixed(1) + "px");
      const end = side ? box.bottom - 10 : tray.getBoundingClientRect().bottom, room = end - rows.getBoundingClientRect().top;
      const each = (room * (side ? 1 : coop ? 0.52 : 0.62) - 12) / 4 - parseFloat(getComputedStyle(rows).getPropertyValue("--pad") || "26");
      g.style.setProperty("--wmax", Math.max(24, Math.min(132, each / 1.36)).toFixed(1) + "px");
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(g);
    for (const el of g.querySelectorAll(".nm-seats, .nm-status, .nm-coop, .nm-dock, .nm-top")) ro.observe(el);
    return () => ro.disconnect();
  }, [coop, v.phase === "DRAFT", !!snap.vote]);
  // 新一轮发牌：洗牌声
  const lastRound = useRef(v.round);
  useEffect(() => { if (v.round !== lastRound.current) { lastRound.current = v.round; playFxSound("card_shuffle", soundOn()); } }, [v.round]);
  const staging = !!disp;
  // 天色：一轮 10 张，从下午打到点灯
  const shownTrick = from?.trick ?? v.trick, dusk = v.phase === "FINISHED" || v.phase === "ROUND_END" ? 1 : v.phase === "DRAFT" ? 0 : Math.min(1, Math.max(0, (shownTrick - 1) / 9));

  // 记录 + 终局音效
  useEffect(() => {
    if (v.eventNo === seen.current) return;
    seen.current = v.eventNo;
    const lines = v.events.map((e) => describe(e, v)).filter((x): x is string => !!x);
    if (lines.length) setLog((l) => [...lines.reverse(), ...l].slice(0, 120));
    for (const e of v.events) {
      if (e.t === "END") setTimeout(() => feel(v.winners.includes(me) || v.coop?.result?.win ? "win" : "lose"), 900);
      if (e.t === "TIMEOUT") toast(v.phase === "DRAFT" ? "超时了，替他挑了一张" : "超时了，替没操作的人自动出", "warn", 2200);
      if (e.t === "LUGGAGE") setTimeout(() => toast(e.to === me ? "行李箱传到你手上了" : `行李箱传给 ${nameOf(v, e.to)}`, e.to === me ? "warn" : "info", 2200), 900);
      if (e.t === "DRAFT") playFxSound("card_place", soundOn());
    }
  }, [v.eventNo]);

  const myPending = v.phase === "CHOOSE_ROW" && v.pending?.who === me;
  const mustPick = v.phase === "SELECT" && v.myPick === null;
  const mustPass = v.phase === "PASS" && v.myPass === null;
  const mustDraft = v.phase === "DRAFT" && v.draft?.turn === me;
  const [dsel, setDsel] = useState<number | null>(null);
  useEffect(() => { if (dsel !== null && !v.draft?.pool.includes(dsel)) setDsel(null); }, [snap.version]);
  const mustContinue = v.phase === "ROUND_END" && !v.players[me].ready;
  useTurnAlert((mustPick || mustPass || mustDraft || myPending) && !staging, { sound: false });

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
    // 合作模式两个人同时点「放下」：后到的那下已经没必要了，不报错
    if (err && body.type === "NEXT" && /画面已更新/.test(err)) return err;
    if (err) { toast(err, "error", 2600); feel("lose"); }
    return err;
  };
  const special = async (a: SpecialArgs) => {
    const err = await send({ type: "SPECIAL", ...a } as Body);
    if (!err) setSp(null);
  };
  const pick = async (c = sel, at?: DOMRect) => {
    if (c === null || c === undefined) return;
    if (c === v.myPick && flip === v.myPickFlip) return;
    const el = document.querySelector(`[data-testid="nm-hand-${c}"] .nm-card`), r = at ?? el?.getBoundingClientRect();
    const err = await send({ type: "PICK", card: c, flip: (c === sel && flip) || undefined });
    if (!err) { setSel(null); tossToSeat(el, document.querySelector(`[data-seat="${me}"] .nm-ava`), r); }
  };
  const pass = async (c = sel, at?: DOMRect) => {
    if (c === null || c === undefined || v.myPass !== null) return;
    const el = document.querySelector(`[data-testid="nm-hand-${c}"] .nm-card`), r = at ?? el?.getBoundingClientRect();
    const err = await send({ type: "PASS", card: c });
    if (!err) { setSel(null); tossToSeat(el, document.querySelector(`[data-seat="${(me + 1) % n}"] .nm-ava`), r); }
  };

  const canFlip = (c: number) => { try { flipValue(c); return true; } catch { return false; } };
  const myFlipLeft = variant === "flip" && v.players[me].flip;

  // ---- 点排 / 点牌 ----
  const onRow = (i: number) => {
    if (staging) { skip(); return; }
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
      feel("select");
      const order = [...sp.order, p.who];
      if (order.length === v.queue.length) void special({ special: "SORT", order });
      else setSp({ ...sp, order });
      return;
    }
    if (p.who === BUFFALO) { toast("这张特殊牌不能用在水牛的牌上", "warn"); return; }
    if (sp.special === "FIRST" || sp.special === "LAST") return void special({ special: sp.special, who: p.who });
    if (sp.special === "INSERT") { feel("select"); setSp({ ...sp, who: p.who }); }
  };
  const onHand = (c: number) => {
    if (sp?.special === "REPLACE") return void special({ special: "REPLACE", card: c });
    if (!(v.phase === "SELECT" || v.phase === "PASS")) return;
    // 再点一次选中的牌就打出去；暗传不能反悔，再点是放下
    if (sel === c && v.phase === "SELECT" && !(c === v.myPick && flip === v.myPickFlip)) return void pick(c);
    cue("pick");
    setSel(sel === c ? null : c);
  };
  /** 选中的牌现在会落到哪排（只看桌面，别人的牌翻开后可能会变） */
  const hint = useMemo(() => {
    if (v.phase !== "SELECT" || sel === null || !v.rows.length) return null;
    const row = targetRow({ rows: v.rows, marks: v.marks, coop: v.coop } as unknown as NMState, flip ? flipValue(sel) : sel, sel);
    if (row === null) return { row, full: false, text: `${sel} 比排尾都小，现在出要挑一排收走` };
    const r = v.rows[row]!, full = r.cards.length >= capacityOf(variant, r, v.marks.cow?.row === row);
    return { row, full, text: full ? `${sel} 现在会撑满第 ${row + 1} 排，收 ${sumHeads(r.cards)} 牛头` : `${sel} 现在会接到第 ${row + 1} 排` };
  }, [sel, flip, snap.version]);

  const spPrompt = !sp ? "" :
    sp.special === "TAKE7" || sp.special === "STOP" ? `「${SPECIALS[sp.special].name}」：点一排` :
    sp.special === "REPLACE" ? "「替换」：点一张手牌换掉出的牌" :
    sp.special === "INSERT" ? (sp.who === undefined ? "「插入」：先点一张待放的队员牌" : "「插入」：再点要插进的那排") :
    sp.special === "SHIFT" ? (sp.card === undefined ? "「移动」：先点桌上一张牌" : `「移动」：把 ${sp.card} 移到哪一排？`) :
    sp.special === "SORT" ? `「排序」：依次点牌定放牌顺序 ${sp.order.length}/${v.queue.length}` :
    `「${SPECIALS[sp.special].name}」：点一张待放的队员牌`;

  // ---- 状态行 ----
  const waitingFor = (f: (p: NMView["players"][number]) => boolean) => v.players.filter(f).map((p) => p.name).join("、");
  const nextName = v.players[(me + 1) % n].name;
  let status = "";
  let tone: "turn" | "wait" | "info" | "risk" = "info";
  if (staging) {
    const next = disp.queue[0], six = disp.sixth && disp.cells.find((p) => p.card === disp.sixth!.card);
    status = six ? `${nameOf(v, six.who)} 的 ${playText(six)} 撑满了这排，全部收走` : next && disp.open >= disp.cells.length ? `${nameOf(v, next.who)} 放 ${playText(next)}` : caption || "翻牌中…";
  }
  else if (sp) { status = spPrompt; tone = "turn"; }
  else if (v.phase === "DRAFT") { const left = 10 - v.hand.length; status = mustDraft ? `轮到你挑牌（还要挑 ${left} 张）` : `等 ${nameOf(v, v.draft!.turn)} 挑牌（你还要挑 ${left} 张）`; tone = mustDraft ? "turn" : "wait"; }
  else if (v.phase === "PASS") { status = mustPass ? `选一张牌暗传给 ${nextName}` : `等 ${waitingFor((p) => !p.passed)} 传牌`; tone = mustPass ? "turn" : "wait"; }
  else if (hint) { status = hint.text; tone = hint.full || hint.row === null ? "risk" : "turn"; }
  else if (v.phase === "SELECT") { status = mustPick ? "轮到你：选一张牌暗出" : `已出 ${v.myPick}${v.myPickFlip ? "（反转）" : ""}，等 ${waitingFor((p) => !p.picked)}（还可以换）`; tone = mustPick ? "turn" : "wait"; }
  else if (v.phase === "CHOOSE_ROW") { status = myPending ? `你的 ${v.pending!.card} 放不进任何一排：点一排收走` : `等 ${nameOf(v, v.pending!.who)} 挑一排收走`; tone = myPending ? "turn" : "wait"; }
  else if (v.phase === "PLACE") status = v.queue.length ? `下一张：${nameOf(v, v.queue[0].who)} 的 ${playText(v.queue[0])}${v.preview !== null ? ` → 第 ${v.preview + 1} 排` : " → 太小要收一排"}。可先用特殊牌` : "";
  else if (v.phase === "ROUND_END") status = `第 ${v.round} 轮结束`;
  else if (v.phase === "FINISHED") status = "游戏结束，马上结算";

  const [showRound, setShowRound] = useState(v.phase === "ROUND_END");
  useEffect(() => {
    if (v.phase !== "ROUND_END" || staging) { if (v.phase !== "ROUND_END") setShowRound(false); return; }
    const t = setTimeout(() => setShowRound(true), 900);
    return () => clearTimeout(t);
  }, [v.phase, staging]);
  const [showFinal, setShowFinal] = useState(v.phase === "FINISHED");
  useEffect(() => {
    if (v.phase !== "FINISHED" || staging) { if (v.phase !== "FINISHED") setShowFinal(false); return; }
    const t = setTimeout(() => setShowFinal(true), 1400);
    return () => clearTimeout(t);
  }, [v.phase, staging]);
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [afkBusy, setAfkBusy] = useState(false);
  if (v.phase === "FINISHED" && showFinal) return <Final net={net} snap={snap} log={log} party={party} />;

  // 挑牌区的列数按这局总共多少张定，挑走几张也不会忽大忽小
  const draftCols = n > 3 ? 10 : innerHeight < 540 ? 9 : 7;
  const rows = disp?.rows ?? v.rows;
  const marks = disp?.marks ?? v.marks;
  const queue = disp ? disp.queue : v.queue;
  const pending = disp ? null : v.pending;
  const cells = disp ? disp.cells : v.phase === "PLACE" || v.phase === "CHOOSE_ROW" ? [...(pending ? [pending] : []), ...queue] : [];
  const timerTotal = v.phase === "ROUND_END" ? 20 : v.options.seconds;
  const urgent = (mustPick || mustPass || myPending) && !staging;
  const handActive = !staging && (v.phase === "SELECT" || v.phase === "PASS" || sp?.special === "REPLACE");
  const rowsClickable = !staging && (myPending || (!!sp && (sp.special === "TAKE7" || sp.special === "STOP" || (sp.special === "INSERT" && sp.who !== undefined) || (sp.special === "SHIFT" && sp.card !== undefined))));
  const endInfo = v.options.end.kind === "score" ? `第 ${v.round} 轮 · ${v.options.end.target}分止` : v.options.end.kind === "rounds" ? `第 ${v.round} / ${v.options.end.rounds} 轮` : `锦标赛 ${v.round} / 3`;
  const isHost = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const afkVote = snap.vote;
  const voteNeedFor = (targetSeat: number) => {
    let humans = 0;
    for (let i = 0; i < snap.seats.length; i++) {
      if (i === targetSeat) continue;
      const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
      if (rp && !rp.bot) humans++;
    }
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: { type: "TAKEOVER"; seat: number } | { type: "VOTE_KICK"; seat: number } | { type: "VOTE_NO" }) => {
    if (afkBusy) return;
    setAfkBusy(true);
    const err = await net.lobby(action);
    setAfkBusy(false);
    if (err) toast(err, "warn");
    else setAfkTarget(null);
  };

  return (
    <div ref={gameRef} className={"nm-game" + (urgent ? " my-turn" : "") + (coop ? " coop" : "") + (staging ? " staging" : "") + (n > 5 ? " many" : "")} data-testid="nm-game" data-phase={v.phase}>
      <Barn night={dusk * dusk * (3 - 2 * dusk)} />
      <div className="nm-dim" aria-hidden="true" />
      <div className="nm-fx" aria-hidden="true"><canvas className="nm-bits" /></div>
      <header className="nm-top">
        <div className="nm-title" data-testid="nm-round">
          <b>{VARIANTS[variant].name.replace(/^合作：/, "")}</b>
          <small>{coop ? "合作模式" : endInfo}</small>
        </div>
        <Timer deadline={staging ? null : v.deadline} total={staging ? 0 : timerTotal} now={net.now} urgent={urgent} />
        <button className="nm-btn nm-tool" aria-label="发表情" onClick={() => { feel("tap"); setEmoteOpen(!emoteOpen); setMenu(false); }}><span aria-hidden="true">☺</span>表情</button>
        <button className="nm-btn nm-tool" aria-label="菜单" data-testid="nm-menu" onClick={() => { feel("tap"); setMenu(!menu); setEmoteOpen(false); }}><span aria-hidden="true">≡</span>菜单</button>
        {emoteOpen && (
          <div className="nm-pop nm-emotes" role="menu">
            {NM_EMOTES.map((e) => <button key={e} className="nm-btn nm-emo" aria-label={"发送 " + e} onClick={() => { feel("tap"); net.emote(e); setEmoteOpen(false); }}>{e}</button>)}
          </div>
        )}
        {menu && (
          <div className="nm-pop nm-menu" role="menu">
            <button className="nm-btn" onClick={() => { setSoundOn(!sound); setSound(!sound); feel("tap"); }}>音效：{sound ? "开" : "关"}</button>
            <button className="nm-btn" onClick={() => { setRules(true); setMenu(false); }}>规则</button>
            <button className="nm-btn" data-testid="nm-log-open" onClick={() => { setLogOpen(true); setMenu(false); }}>出牌记录</button>
            {!party && <a className="nm-btn nm-danger" href="/">退出到大厅</a>}
          </div>
        )}
      </header>
      {afkVote && (
        <div className="nm-afk-vote" data-testid="nm-afk-vote" role="status">
          {afkVote.target === me ? (
            <>
              <span className="nm-afk-vote-msg">大家觉得你可能挂机了…</span>
              <button className="nm-btn nm-mini nm-primary" data-testid="nm-afk-here" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span className="nm-afk-vote-msg">
                {v.players[afkVote.by]?.name} 发起投票：让人机接替 {v.players[afkVote.target]?.name}（{afkVote.yes.length}/{afkVote.need}）
              </span>
              <div className="nm-afk-vote-acts">
                {afkVote.by === me ? (
                  <button className="nm-btn nm-mini" data-testid="nm-afk-cancel" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : afkVote.yes.includes(me) ? (
                  <button className="nm-btn nm-mini" data-testid="nm-afk-no" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="nm-btn nm-mini nm-primary" data-testid="nm-afk-yes" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkVote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <div className="nm-trick" aria-label={`第 ${v.trick} 张，共 10 张`}>
        {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < shownTrick - 1 ? "done" : i === shownTrick - 1 ? "now" : ""} />)}
      </div>

      <Players v={v} snap={snap} heads={disp?.heads} onPickAfk={setAfkTarget} />

      <div className={"nm-status " + tone} data-testid="nm-status" role="status">
        <span key={status} className="nm-status-txt">{status}</span>
        {sp && <button className="nm-btn nm-mini" onClick={() => { feel("tap"); setSp(null); }}>取消</button>}
        {staging && <button className="nm-btn nm-mini nm-skip" onClick={() => { feel("tap"); skip(); }}>跳过</button>}
      </div>

      {v.phase === "DRAFT" && v.draft ? (
        <div className="nm-draft" data-testid="nm-draft" aria-label="桌上可以挑的牌" style={{ ["--dc" as string]: draftCols, ["--dr" as string]: Math.ceil((v.options.variant === "expert" ? n * 10 + 4 : 40) / draftCols) }}>
          {v.draft.pool.map((c) => (
            <button key={c} className={"nm-draftcard" + (dsel === c ? " sel" : "")} data-testid={"nm-draft-" + c}
              disabled={!mustDraft || busy} aria-pressed={dsel === c}
              onClick={() => { feel("select"); setDsel(dsel === c ? null : c); }}>
              <Card n={c} size="sm" />
            </button>
          ))}
        </div>
      ) : <Rows v={v} rows={rows} marks={marks} disp={disp} hint={hint} choosing={!staging && myPending}
        clickable={rowsClickable}
        cardClickable={!staging && sp?.special === "SHIFT" && sp.card === undefined}
        onRow={onRow} onRowCard={onRowCard} chosenCard={sp?.card} onSkip={staging ? skip : undefined} />}

      {coop && <CoopPanel v={v} disp={disp} busy={busy || staging} sp={sp} setSp={setSp} send={send} />}

      <Tray v={v} tucked={sp?.special !== "REPLACE"} cells={cells} left={new Set((disp ? queue : cells).map((p) => p.card))} open={disp ? disp.open : cells.length}
        active={handActive} busy={busy} sel={sel} onTap={onHand} onThrow={(c, r) => void (v.phase === "PASS" ? pass(c, r) : v.phase === "SELECT" ? pick(c, r) : undefined)}
        me={me} names={(w) => nameOf(v, w)} sp={sp?.special === "SORT" ? sp.order : null} onQueue={onQueue}
        pickable={!!sp && !staging && !["TAKE7", "STOP", "SHIFT", "REPLACE"].includes(sp.special)}
        nextWho={!disp && !pending && v.phase === "PLACE" ? queue[0]?.who ?? null : null} pendingCard={pending?.card ?? null} label={disp ? "翻牌" : "待放的牌"} />

      <div className="nm-dock">
        {v.phase === "DRAFT" && (
          <button className="nm-btn nm-primary" data-testid="nm-draft-go" disabled={!mustDraft || dsel === null || busy}
            onClick={() => { const c = dsel; setDsel(null); if (c !== null) void send({ type: "DRAFT", card: c }); }}>
            {busy ? "提交中…" : !mustDraft ? `等 ${nameOf(v, v.draft!.turn)} 挑` : dsel === null ? "点桌上一张牌" : `挑 ${dsel}`}
          </button>
        )}
        {v.phase === "SELECT" && (
          <>
            {myFlipLeft && sel !== null && canFlip(sel) && (
              <button className={"nm-btn nm-flipbtn" + (flip ? " on" : "")} data-testid="nm-flip" aria-pressed={flip} onClick={() => { feel("select"); setFlip(!flip); }}>
                <Pic name="flip" size={26} />{flip ? `当 ${flipValue(sel)} 出` : `反转成 ${flipValue(sel)}`}
              </button>
            )}
            <button className="nm-btn nm-primary" data-testid="nm-play" disabled={staging || sel === null || busy || (sel === v.myPick && flip === v.myPickFlip)} onClick={() => void pick()}>
              {busy ? "提交中…" : staging ? "放牌中…" : sel === null ? (v.myPick === null ? "点牌选中，往上拖直接出" : `已出 ${v.myPick}，等别人`) : sel === v.myPick && flip === v.myPickFlip ? `已出 ${sel}` : v.myPick !== null ? `换成 ${sel}${flip ? "（反转）" : ""}` : `出 ${sel}${flip ? `（当 ${flipValue(sel)}）` : ""}`}
            </button>
          </>
        )}
        {v.phase === "PASS" && (
          <button className="nm-btn nm-primary" data-testid="nm-pass" disabled={sel === null || busy || v.myPass !== null} onClick={() => void pass()}>
            {v.myPass !== null ? `已传 ${v.myPass}，等别人` : sel === null ? `点一张牌传给 ${nextName}` : `把 ${sel} 传给 ${nextName}`}
          </button>
        )}
        {v.phase === "CHOOSE_ROW" && (
          <button className="nm-btn nm-primary" disabled>{staging ? "放牌中…" : myPending ? "点上面任意一排收走" : `等 ${nameOf(v, v.pending!.who)} 选排`}</button>
        )}
        {v.phase === "PLACE" && coop && (
          <button className="nm-btn nm-primary" data-testid="nm-next" disabled={busy || staging || !!sp || !v.queue.length} onClick={() => void send({ type: "NEXT" })}>
            {staging ? "放牌中…" : sp ? "先完成特殊牌" : v.queue.length ? `放下 ${nameOf(v, v.queue[0].who)} 的 ${v.queue[0].card}` : "放完了"}
          </button>
        )}
        {(v.phase === "ROUND_END") && <button className="nm-btn nm-primary" disabled>{staging ? "放牌中…" : "本轮结算…"}</button>}
        {(v.phase === "FINISHED") && <button className="nm-btn nm-primary" disabled>马上结算…</button>}
      </div>

      {v.phase === "ROUND_END" && showRound && <RoundEnd v={v} busy={busy} mustContinue={mustContinue} onContinue={() => void send({ type: "CONTINUE" })} net={net} />}
      {afkTarget !== null && v.players[afkTarget] && (
        <div className="nm-modal nm-afk-modal" role="dialog" aria-label="挂机处理" data-testid="nm-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="nm-modal-card nm-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{v.players[afkTarget].name} 好像挂机了？</h3>
            <p className="nm-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="nm-afk-acts">
              {isHost ? (
                <button className="nm-btn nm-primary" data-testid="nm-afk-takeover" disabled={afkBusy} onClick={() => sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="nm-btn nm-primary" data-testid="nm-afk-vote-btn" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="nm-btn" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {rules && <RulesModal variant={variant} onClose={() => setRules(false)} />}
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function Players({ v, snap, heads, onPickAfk }: { v: NMView; snap: NMRoomSnapshot; heads?: number[]; onPickAfk: (seat: number) => void }) {
  const choosing = v.phase === "SELECT" || v.phase === "PASS";
  return (
    <ul className="nm-seats" data-testid="nm-seats" style={{ ["--cols" as string]: Math.min(v.players.length, 5) }}>
      {v.players.map((p, i) => {
        const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
        const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
        const isOffline = !rp?.bot && rp && !rp.connected;
        const tappable = i !== v.me && !rp?.bot && v.phase !== "FINISHED";
        const done = (v.phase === "SELECT" && p.picked) || (v.phase === "PASS" && p.passed);
        const drafting = v.phase === "DRAFT" && v.draft?.turn === i;
        const h = heads?.[i] ?? p.heads;
        const total = v.phase === "ROUND_END" || v.phase === "FINISHED" ? p.total : p.total + h;
        return (
          <li key={i} data-seat={i} data-testid={`nm-seat-${i}`}
            className={(i === v.me ? "me " : "") + (tappable ? "tappable " : "") + (choosing ? (done ? "done" : "thinking") : "") + (drafting ? "thinking" : "")}
            onClick={tappable ? () => onPickAfk(i) : undefined}>
            <Avatar name={p.name} seat={i} size={28}>
              {choosing && done && <CardBack className="nm-ava-card" />}
            </Avatar>
            <span className="nm-seat-info">
              <span className="nm-name">
                {i === v.me ? "我" : p.name}
                {isTakenOver && <em className="nm-tag-bot">托管</em>}
                {!isTakenOver && isOffline && <em className="nm-tag-off">离线</em>}
              </span>
              {!v.coop ? (
                <span className="nm-score" title={`这一轮 ${h} 牛头，累计 ${total}`}>
                  <BullIcon size={12} /><RollingNumber value={h} /><small>/{total}</small>
                </span>
              ) : (
                <span className="nm-score">{p.handCount} 张</span>
              )}
            </span>
            {v.luggage === i && <i className="nm-luggage" data-testid="nm-luggage" title="行李箱在他面前：每轮结束时 +10 牛头"><Pic name="luggage" size={22} /></i>}
            {v.options.variant === "flip" && <i className={"nm-flipflag" + (p.flip ? "" : " used")} title={p.flip ? "反转还没用" : "反转已用"}><Pic name="flip" size={16} /></i>}
          </li>
        );
      })}
    </ul>
  );
}

function Rows({ v, rows, marks, disp, hint, choosing, clickable, cardClickable, onRow, onRowCard, chosenCard, onSkip }: {
  v: NMView; rows: NMView["rows"]; marks: NMView["marks"]; disp: Disp | null; hint: { row: number | null; full: boolean } | null; choosing: boolean; clickable: boolean; cardClickable: boolean;
  onRow: (i: number) => void; onRowCard: (i: number, c: number) => boolean; chosenCard?: number; onSkip?: () => void;
}) {
  return (
    <div className="nm-rows" data-testid="nm-rows" onClick={onSkip}>
      {rows.map((r, i) => {
        const cow = marks.cow?.row === i;
        // 演出途中桌面和奶牛位置是旧的，容量按眼前的桌面算（与引擎 capacity 同一规则）
        const cap = capacityOf(v.options.variant, r, cow);
        const heads = sumHeads(r.cards);
        const isPreview = !onSkip && v.preview === i;
        const stopped = !!r.stop;
        const free = Math.max(0, cap - r.cards.length);
        const triggerAt = cap + (cow ? 1 : 0) + 1;
        // 空位太多（可变排长最多能接 11 张）时，空格合成一格「还空 N」，免得把牌挤得太小
        const fold = r.cards.length + (cow ? 1 : 0) + free + 1 > 7 && free > 1;
        const slots = r.cards.length + (cow ? 1 : 0) + (fold ? 1 : free) + 1;
        return (
          <div key={i} role={clickable ? "button" : undefined} tabIndex={clickable ? 0 : undefined}
            className={"nm-rowline" + (clickable && !stopped ? " clickable" : "") + (isPreview ? " preview" : "") + (disp?.rush === i ? " rush" : "") + (disp?.sixth?.row === i ? " burst" : "") + (hint?.row === i ? (hint.full ? " aimed bad" : " aimed") : "") + (stopped ? " stopped" : "") + (v.coop?.empty === i ? " empty" : "") + (marks.mountain?.row === i ? " down" : "")}
            data-testid={"nm-row-" + i} onClick={(e) => { if (clickable) { e.stopPropagation(); onRow(i); } }} onKeyDown={(e) => { if (clickable && (e.key === "Enter" || e.key === " ")) onRow(i); }}
            aria-label={`第 ${i + 1} 排，${r.cards.length} 张，${heads} 牛头${clickable ? "，点击选择" : ""}`}>
            <span className="nm-rowhead">
              <b>{i + 1}</b>
              <small className={heads >= 5 ? "hot" : ""}><BullIcon size={10} />{heads}</small>
            </span>
            <span className="nm-rowcards" style={{ ["--n" as string]: Math.max(6, slots + (fold ? 0.5 : 0)) }}>
              {r.cards.map((c) => (
                <TableCard key={c} n={c} hidden={disp?.hidden === c} className={(chosenCard === c ? "chosen " : "") + (cardClickable ? "pickable" : "")}
                  onClick={(e) => { if (cardClickable && onRowCard(i, c)) e.stopPropagation(); }} />
              ))}
              {cow && <FlyMark kind="cow" className="nm-rc nm-cow" title="跳跃奶牛占一格"><Pic name="cow" size={36} /></FlyMark>}
              {fold ? <span className="nm-slot more" title={`这排还能接 ${free} 张`}><small>还空</small><b>{free}</b></span>
                : Array.from({ length: free }, (_, k) => <span key={"e" + k} className={"nm-slot" + (k === 0 && hint?.row === i ? " here" : "")} />)}
              <span className={"nm-slot trigger" + (free === 0 && !stopped ? " hot" : "")} title={`放到第 ${triggerAt} 格的人收走这排`}><b>{triggerAt}</b>
                {disp?.sixth?.row === i && <span className="nm-sixth" style={disp.hidden === disp.sixth.card ? { visibility: "hidden" } : undefined}><Card n={disp.sixth.card} size="sm" /></span>}
              </span>
            </span>
            {choosing && !stopped && <span className="nm-cost">收 {heads}</span>}
            <span className="nm-marks">
              {marks.oddeven?.row === i && <FlyMark kind="oddeven" className="mk pic" title={marks.oddeven.even ? "这排只接双数" : "这排只接单数"}><Pic name="oddeven" size={28} /><b>{marks.oddeven.even ? "双" : "单"}</b></FlyMark>}
              {marks.mountain?.row === i && <FlyMark kind="mountain" className="mk pic" title="这排从大到小接"><Pic name="mountain" size={28} /><b>降序</b></FlyMark>}
              {r.take7 && <i className="mk pic" title="7 nimmt!：这排放第 7 张才收"><Pic name="sp-take7" size={28} /><b>第7张</b></i>}
              {stopped && <i className="mk pic" title="停！：这排被封锁"><Pic name="sp-stop" size={28} /><b>封锁</b></i>}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** 特殊牌按钮上的一句话（完整说明在按住提示、规则页和选中后的状态栏） */
const SP_SHORT: Record<Special, string> = {
  TAKE7: "这排第 7 张才收", STOP: "封锁一排", REPLACE: "换掉自己出的牌", INSERT: "队员的牌插进排中",
  SHIFT: "桌上一张牌换排", FIRST: "队员的牌最先放", LAST: "队员的牌最后放", SORT: "自定放牌顺序",
};

function CoopPanel({ v, disp, busy, sp, setSp, send }: { v: NMView; disp: Disp | null; busy: boolean; sp: SpecialPick | null; setSp: (s: SpecialPick | null) => void; send: (b: Body) => Promise<string | null | undefined> }) {
  const c = v.coop!;
  const canUse = (v.phase === "PLACE" || v.phase === "CHOOSE_ROW") && !busy;
  const myQueued = v.queue.some((p) => p.who === v.me) || v.pending?.who === v.me;
  const why = (s: Special): string => {
    if (!canUse) return "翻牌后才能用";
    if (s === "REPLACE" && !myQueued) return "你的牌已放下";
    if (s === "SHIFT" && !v.queue.length && !v.pending) return "没有待放的牌";
    return "";
  };
  const team = disp?.teamHeads ?? c.teamHeads;
  const pile = disp?.pileCount ?? c.pileCount;
  return (
    <section className="nm-coop" data-testid="nm-coop" aria-label="合作模式">
      <div className="nm-versus">
        <span className="nm-side team" data-team>
          <small>全队</small>
          <b><BullIcon size={14} /><RollingNumber value={team} />{v.players.length <= 2 && <em>×2</em>}</b>
        </span>
        <span className="nm-vs">对阵</span>
        <span className="nm-side buffalo" data-buffalo>
          <Pic name="buffalo" size={34} />
          <span><small>水牛收了</small><b><RollingNumber value={pile} /> 张</b></span>
          <small className="nm-deck">牌库 {c.deckCount}</small>
        </span>
      </div>
      <div className="nm-specials">
        {c.faceUp.map((s, k) => {
          const w = why(s);
          return (
            <button key={s + k} className={"nm-special" + (sp?.special === s ? " on" : "")} data-testid={"nm-sp-" + s} disabled={!!w}
              onClick={() => { feel("select"); setSp(sp?.special === s ? null : { special: s, order: [] }); }} title={SPECIALS[s].text}>
              <Pic name={"sp-" + s.toLowerCase()} size={40} className="nm-sp-ico" />
              <span className="nm-sp-txt"><b>{SPECIALS[s].name}</b><small>{w || SP_SHORT[s]}</small></span>
            </button>
          );
        })}
        {!c.faceUp.length && <p className="nm-note nm-sp-none">{c.stackCount ? "暂时没有翻开的特殊牌" : "特殊牌都用完了"}</p>}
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
  const rows = v.players.map((p, i) => ({ ...p, i, last: p.rounds[p.rounds.length - 1] ?? 0 })).sort((a, b) => a.total - b.total);
  const max = Math.max(1, ...rows.map((r) => r.total));
  const target = v.options.end.kind === "score" ? v.options.end.target : 0;
  return (
    <div className="nm-modal" role="dialog" aria-label="本轮结算" data-testid="nm-round-end">
      <div className="nm-panel nm-sheet-modal nm-round-card">
        <h3>第 {v.round} 轮结算</h3>
        <ol className="nm-rank">
          {rows.map((p, k) => (
            <li key={p.i} className={p.i === v.me ? "me" : ""} style={{ ["--k" as string]: k }}>
              <span className="nm-rank-no">{k + 1}</span>
              <Avatar name={p.name} seat={p.i} size={30} />
              <span className="nm-rank-name">{p.name}</span>
              <span className={"nm-delta" + (p.last ? "" : " zero")}>+{p.last}{v.luggage === p.i && <Pic name="luggage" size={16} />}</span>
              <span className="nm-rank-bar"><i style={{ width: `${(p.total / Math.max(max, target)) * 100}%` }} /></span>
              <b className="nm-rank-total"><RollingNumber value={p.total} /></b>
              <span className="nm-ready">{p.ready ? "✓" : ""}</span>
            </li>
          ))}
        </ol>
        <p className="nm-note center">
          {v.options.end.kind === "score" ? `有人到 ${v.options.end.target} 分就结束` : v.options.end.kind === "rounds" ? `共 ${v.options.end.rounds} 轮，还剩 ${v.options.end.rounds - v.round} 轮` : `锦标赛共 3 轮，还剩 ${3 - v.round} 轮`}
          <span className="nm-auto"><Timer deadline={v.deadline} total={20} now={net.now} urgent={false} small /> 秒后自动开始</span>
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
      <div className="nm-panel nm-sheet-modal nm-log" onClick={(e) => e.stopPropagation()} data-testid="nm-log">
        <h3>出牌记录</h3>
        {log.length ? <ol>{log.map((l, i) => <li key={i}>{l}</li>)}</ol> : <p className="nm-note">还没有记录</p>}
        <button className="nm-btn nm-primary" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

const reducedMotion = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

function Confetti() {
  return (
    <div className="nm-confetti" aria-hidden="true">
      {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ ["--x" as string]: `${(i * 37) % 100}%`, ["--d" as string]: `${(i % 7) * 0.18}s`, ["--h" as string]: (i * 47) % 360, ["--r" as string]: `${(i % 5) * 70}deg` }} />)}
    </div>
  );
}

function Final({ net, snap, log, party }: { net: Net; snap: NMRoomSnapshot; log: string[]; party: boolean }) {
  const v = snap.view!;
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const [logOpen, setLogOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const c = v.coop;
  const won = c ? !!c.result?.win : v.winners.includes(v.me);
  const rows = useMemo(() => v.players.map((p, i) => ({ ...p, i })).sort((a, b) => a.total - b.total), [v]);
  const podium = rows.slice(0, 3);
  return (
    <>
    <Barn night={1} />
    {!reducedMotion() && <div className="nm-encore" aria-hidden="true"><div className="nm-bull" /></div>}
    <div className={"nm-panel nm-final nm-enter" + (won ? " won" : " lost")} data-testid="nm-final">
      {won && <Confetti />}
      <img className="nm-result-art" src={nmArt(won ? "win" : "lose")} alt="" aria-hidden="true" width={320} height={200} />
      <p className="nm-result">{won ? (c ? "全队赢了！" : "你赢了！") : c ? "水牛赢了，下次再战" : "差一点！下一局再来"}</p>
      {c?.result ? (
        <div className="nm-coop-final">
          <div className="team"><small>全队牛头</small><b>{c.result.team}</b><small>{c.result.doubled ? "1–2 人翻倍后" : " "}</small></div>
          <div className="buffalo"><Pic name="buffalo" size={44} /><small>水牛牛头</small><b>{c.result.buffalo}</b></div>
          <p>{c.result.win ? "全队牛头比水牛少，赢了！" : "全队牛头没有比水牛少。"}</p>
        </div>
      ) : (
        <>
          <div className="nm-podium">
            {[podium[1], podium[0], podium[2]].map((p, k) => p && (
              <div key={p.i} className={"nm-pod p" + (k === 1 ? 1 : k === 0 ? 2 : 3) + (v.winners.includes(p.i) ? " win" : "")}>
                <Avatar name={p.name} seat={p.i} size={k === 1 ? 52 : 42} />
                <span className="nm-name">{p.i === v.me ? "我" : p.name}</span>
                <span className="nm-pod-score"><BullIcon size={13} />{p.total}</span>
                <span className="nm-pod-base">{rows.indexOf(p) + 1}</span>
              </div>
            ))}
          </div>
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
      <div className={"nm-final-links" + (party ? " one" : "")}>
        <button className="nm-btn nm-ghost" onClick={() => setLogOpen(true)}>查看出牌记录</button>
        {!party && <a className="nm-btn nm-ghost" href="/">回大厅</a>}
      </div>
      <div className="nm-dock">
        {me?.host ? (
          <>{!party && <button className="nm-btn nm-primary" data-testid="nm-reopen" disabled={restarting || !net.connected} onClick={async () => { setRestarting(true); try { const err = await net.lobby({ type: "REOPEN", match: snap.match }); if (err) toast(err, "warn"); } finally { setRestarting(false); } }}>回房间改设置</button>}<button className={"nm-btn" + (party ? " nm-primary" : "")} data-testid="nm-again" disabled={restarting || !net.connected} onClick={async () => { setRestarting(true); feel("submit"); try { const err = await net.lobby({ type: "START" }); if (err) toast(err, "warn"); } finally { setRestarting(false); } }}>{party ? "再来一局" : "沿用设置再来"}</button></>
        ) : (
          <button className="nm-btn nm-primary" disabled>等房主开下一局…</button>
        )}
      </div>
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
    </>
  );
}
