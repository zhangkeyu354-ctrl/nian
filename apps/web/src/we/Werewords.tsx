import { useScrollTop } from "../scroll-top.ts";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { HostKickList } from "../KickButton.tsx";
import { Btn, deny } from "./Btn.tsx";
import { cue } from "./sfx.ts";
import { haptic, toast, useRoomErrorToast } from "../feel/index.ts";
import { getNickname } from "../nickname.ts";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { buildDeck, wolfCount } from "../../../../packages/werewords/src/engine.ts";
import { WE_CUSTOM_MIN, WE_FAN, WE_DAY_CHOICES, WE_LEVELS, WE_MAX, WE_MIN, WE_ROLE_NAMES, WE_ROLE_TEXT, type WeRole, type WeSettings, type WeSnapshot } from "../../../../packages/werewords/src/protocol.ts";
import { Hills, House, RoleArt } from "./Art.tsx";
import { createRoom, seatKey, useWe, type Net } from "./net.ts";
import { Table } from "./Table.tsx";
import "../fonts/zcool-kuaile.css";
import "./we.css";

export function Werewords(credentials: { code?: string; token?: string } = {}) {
  const room = credentials.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createRoom().then((r) => { if (r.ok) location.replace(`/?game=we&room=${r.code}`); else setErr(r.error); });
  }, [room]);
  if (!room) return <div className="we-app we-center" data-sky="night">{err || "正在开房…"}{err && <a className="we-btn" href="/">回大厅</a>}</div>;
  return <Room code={room} token={credentials.token} />;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useWe(code, token), { snap } = net;
  const app = useRef<HTMLDivElement>(null);
  // 要排在量高度前面：没回到顶部就量，会把牌桌量高一截
  useScrollTop(snap && (snap.phase === "lobby" || snap.phase === "finished" ? snap.phase : "game"));
  // 派对房顶上有语音栏，手机弹出键盘时屏幕会变矮：按真正剩下的高度排，底下的按钮永远看得见
  useLayoutEffect(() => {
    const fit = () => {
      const el = app.current; if (!el) return;
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY), h = Math.max(280, (window.visualViewport?.height ?? innerHeight) - top);
      el.style.setProperty("--we-h", Math.round(h) + "px");
      el.dataset.size = h < 480 ? "tiny" : h <= 760 ? "short" : "tall";
      el.toggleAttribute("data-mini", h < 360);
    };
    fit();
    const t = setInterval(fit, 600);
    addEventListener("resize", fit); window.visualViewport?.addEventListener("resize", fit);
    return () => { clearInterval(t); removeEventListener("resize", fit); window.visualViewport?.removeEventListener("resize", fit); };
  });
  useRoomErrorToast(net.error);
  if (!snap) return <div className="we-app we-center" data-sky="night">{net.error || "正在进村…"}{net.error && <a className="we-btn" href="/">回大厅</a>}</div>;
  const host = snap.players.some((p) => p.id === snap.mySeat && p.host);
  const playing = snap.phase !== "lobby" && !!snap.mySeat;
  return <TokenRoomLifecycle socket={net.socket} game="we" code={code} host={!token && host} party={!!token} buttonClass="we-btn small" tokenKey={seatKey(code)} actionTarget=".we-room-tools">
    <div className={"we-app" + (playing ? " playing" : "")} ref={app} onClickCapture={(e) => { if ((e.target as Element).closest("button:not(:disabled,[aria-disabled=true]),a.we-btn,summary")) { haptic("tap"); cue("tap"); } }} data-sky={playing ? undefined : "night"} data-testid="we-root">
      {!net.connected && <div className="we-offline" role="status">网络断了，正在重连…</div>}
      {!snap.mySeat ? <Join net={net} snap={snap} /> : playing ? <Table key={snap.match} net={net} snap={snap} party={!!token} host={host} /> : <Lobby net={net} snap={snap} party={!!token} host={host} />}
    </div>
  </TokenRoomLifecycle>;
}

function Front({ children, foot }: { children: ReactNode; foot?: ReactNode }) {
  return <div className="we-front"><Hills /><div className="we-moon" aria-hidden="true" />
    <header className="we-title"><h1>狼人真言</h1><p>村长只会说是和不是，狼人知道答案</p></header>
    {children}{foot && <div className="we-foot">{foot}</div>}
  </div>;
}
function Join({ net, snap }: { net: Net; snap: WeSnapshot }) {
  const [name, setName] = useState(getNickname()), [msg, setMsg] = useState(""), [busy, setBusy] = useState(false), [rules, setRules] = useState(false);
  const open = snap.phase === "lobby";
  return <Front>
    <form className="we-paper" onSubmit={async (e) => { e.preventDefault(); if (!name.trim() || busy) return; setBusy(true); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
      <p className="we-muted">房间 <b className="we-code">{snap.code}</b>，已有 {snap.players.length} 人</p>
      <label className="we-field"><span>你的昵称</span><input data-testid="we-name" value={name} autoComplete="nickname" placeholder="比如：小张" onChange={(e) => setName(e.target.value)} /></label>
      <Btn type="submit" className="we-btn main" data-testid="we-claim" wait={busy} off={!open ? "这一局已经开始，等下一局" : !name.trim() && "先填昵称"}>{busy ? "正在入座…" : open ? name.trim() ? "进村" : "先填昵称" : "这一局已经开始，等下一局"}</Btn>
      <button type="button" className="we-btn" onClick={() => setRules(true)}>怎么玩</button>
      {(msg || net.error) && <p className="we-error" role="alert">{msg || net.error}</p>}
    </form>
    {rules && <Rules onClose={() => setRules(false)} />}
  </Front>;
}

const EXTRA: (keyof WeSettings & WeRole)[] = ["seer", "fortune", "apprentice", "beholder", "mason", "thing", "doppel", "minion"];
function Lobby({ net, snap, party, host }: { net: Net; snap: WeSnapshot; party: boolean; host: boolean }) {
  const [msg, setMsg] = useState(""), [rules, setRules] = useState(false), [words, setWords] = useState(false);
  // 点了立刻变，不等服务器；服务器的新设置到了就以它为准
  const [draft, setDraft] = useState<WeSettings | null>(null), [copied, setCopied] = useState(false), given = JSON.stringify(snap.settings);
  useEffect(() => setDraft((d) => d && JSON.stringify(d) === given ? null : d), [given]);
  const n = snap.players.length, size = n < WE_MIN ? 3 : n, two = size === 2, st = draft ?? snap.settings, isHost = host || snap.customWords !== null;
  const act = async (a: Parameters<Net["act"]>[0]) => { const e = await net.act(a); setMsg(e ?? ""); if (e) deny(e); return e; };
  const set = (patch: Partial<WeSettings>) => { const next = { ...st, ...patch }; setDraft(next); void act({ type: "SETTINGS", settings: next }).then(() => setTimeout(() => setDraft((d) => d === next ? null : d), 500)); };
  const flip = (r: keyof WeSettings) => { cue(st[r] ? "off" : "on"); set({ [r]: !st[r] }); }, guest = !isHost && "只有房主能改";
  const { deck, problem } = buildDeck(size, st);
  const off = snap.players.find((p) => !p.online);
  const block = n < WE_MIN ? `还差 ${WE_MIN - n} 人` : off ? `${off.name}掉线了` : problem ?? (st.custom && snap.customCount < WE_CUSTOM_MIN ? `自己写的词还不够 ${WE_CUSTOM_MIN} 个` : "");
  const count = (r: WeRole) => deck.filter((x) => x === r).length;
  return <Front foot={isHost
    ? <Btn className="we-btn main" data-testid="we-start" off={block} onTap={() => act({ type: "START" })}>{block || `天黑，开始（${n} 人）`}</Btn>
    : <p>等房主开局</p>}>
    <div className="we-paper" data-testid="we-lobby">
      {!party && <div className="we-invite"><span>房间号 <b className="we-code">{snap.code}</b></span>
        <button className="we-btn small" onClick={() => void navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); haptic("success"); toast("邀请链接已复制，发给朋友就能加入", "success", 2200); }, () => toast("复制失败，请手动复制地址栏", "warn"))} data-done={copied || undefined}>{copied ? "已复制" : "复制邀请链接"}</button></div>}
      <h2>村里 {n} 人 <small>{WE_MIN} 到 {WE_MAX} 人开局</small></h2>
      <ul className="we-neighbours">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined}><House i={i} mayor={false} /><b>{p.name}</b><small>{!p.online ? "离线" : p.host ? "房主" : p.id === snap.mySeat ? "我" : ""}</small></li>)}</ul>
      {isHost && !party && n > 1 && <HostKickList players={snap.players} me={snap.mySeat} onKick={(id) => void act({ type: "KICK", target: id })} />}
      <h2>这局的身份 <small>{deck.length} 张{two ? "，双人局固定" : isHost ? "，点一下加入或去掉" : "，由房主设置"}</small></h2>
      <p className="we-deck" key={deck.join()}>{wolfCount(size)} 只狼人{count("villager") > 0 && `、${count("villager")} 名村民`}{[...EXTRA, ...WE_FAN].filter((r) => count(r)).map((r) => `、${WE_ROLE_NAMES[r]}${r === "mason" ? " ×2" : ""}`).join("")}</p>
      {two && <p className="we-muted">{st.duo === "de" ? "村长一定是好人。猜的人可能是村民，也可能是狼人：狼人要装作猜不出来，还不能被村长看穿。" : "两人各拿一张，剩下一张扣在桌上，谁也不看。"}再来一个人就换回普通玩法，能加更多身份。</p>}
      {two && <Choice label="双人规则" value={st.duo === "de" ? 1 : 0} off={guest} options={[[0, "互相找狼"], [1, "一人出题一人猜"]]} onPick={(v) => set({ duo: v ? "de" : "en" })} />}
      {two && st.duo === "de" ? null : two ? <Choice label="谁知道词" value={st.seer ? 0 : 1} off={guest} options={[[0, "先知"], [1, "算命师"]]} onPick={(v) => set({ seer: !v, fortune: !!v })} /> : <div className="we-roles">{EXTRA.map((r) => <Btn key={r} data-role={r} aria-pressed={st[r]} off={guest} onTap={() => flip(r)}><RoleArt role={r} /><span><b>{WE_ROLE_NAMES[r]}{r === "mason" && "（两名）"}</b><small>{WE_ROLE_TEXT[r]}</small></span></Btn>)}</div>}
      {!two && <details className="we-fan" open={WE_FAN.some((r) => st[r])}><summary>民间身份 <small>网友自己加的，不是官方规则</small></summary><div className="we-roles">{WE_FAN.map((r) => <Btn key={r} data-role={r} aria-pressed={st[r]} off={guest} onTap={() => flip(r)}><RoleArt role={r} /><span><b>{WE_ROLE_NAMES[r]}</b><small>{WE_ROLE_TEXT[r]}</small></span></Btn>)}</div></details>}
      {problem && <p className="we-error">{problem}</p>}
      <Choice label="词的难度" value={st.custom ? -1 : st.level} off={guest} options={[...WE_LEVELS.map((x, i) => [i, x] as const), [-1, "自己写"] as const]} onPick={(v) => { if (v === -1) { set({ custom: true }); setWords(true); } else set({ custom: false, level: v as 0 }); }} />
      {st.custom && <p className="we-muted">自己写的词：{snap.customCount} 个{isHost && <button className="we-btn small" data-testid="we-custom" onClick={() => setWords(true)}>编辑</button>}</p>}
      <Choice label="节奏" value={st.speed ? 1 : 0} off={guest} options={[[0, "普通"], [1, "极速"]]} onPick={(v) => set({ speed: !!v })} />
      {st.speed && <p className="we-muted">时间减半。狼人夜里挑词里的一个字，天亮后公开字数和这个字。只用 3 个字以上的词。</p>}
      <Choice label="白天时间" value={st.day} off={guest} options={WE_DAY_CHOICES.map((x) => [x, x / (st.speed ? 120 : 60) + " 分"] as const)} onPick={(day) => set({ day })} />
      {!two && <Choice label="谁当村长" value={st.mayor === "draw" ? 0 : 1} off={guest} options={[[0, "抽牌决定"], [1, "轮流当"]]} onPick={(v) => set({ mayor: v ? "rotate" : "draw" })} />}
      <div className="we-row"><button className="we-btn small" onClick={() => setRules(true)}>怎么玩</button><SoundButton />{!party && <a className="we-btn small" href="/">回大厅</a>}<span className="we-room-tools" /></div>
      {msg && <p className="we-error" role="alert">{msg}</p>}
    </div>
    {rules && <Rules onClose={() => setRules(false)} />}
    {words && snap.customWords && <Words initial={snap.customWords} onClose={() => setWords(false)} onSave={(w) => net.act({ type: "CUSTOM", words: w })} />}
  </Front>;
}
function Choice({ label, value, options, off, onPick }: { label: string; value: number; options: (readonly [number, string])[]; off: string | false; onPick: (v: number) => void }) {
  return <div className="we-choice" role="group" aria-label={label}><span>{label}</span><div>{options.map(([v, text]) => <Btn key={v} aria-pressed={v === value} off={v !== value && off} onTap={() => { if (v !== value) { cue("pick"); onPick(v); } }}>{text}</Btn>)}</div></div>;
}
function Words({ initial, onSave, onClose }: { initial: string[]; onSave: (w: string) => Promise<string | null>; onClose: () => void }) {
  const [text, setText] = useState(initial.join("\n")), [msg, setMsg] = useState("");
  return <Sheet title="自己写词" onClose={onClose}>
    <p>一行一个，或用逗号隔开。至少 {WE_CUSTOM_MIN} 个，每个最多 12 个字。写词的人看得到全部，自己最好别太认真猜。</p>
    <textarea data-testid="we-words" value={text} rows={9} onChange={(e) => setText(e.target.value)} placeholder={"火锅\n早八\n我们班主任"} />
    {msg && <p className="we-error" role="alert">{msg}</p>}
    <Btn className="we-btn main" onTap={async () => { const e = await onSave(text); if (e) { setMsg(e); deny(e); } else { cue("on"); toast("词已保存", "success", 1600); onClose(); } }}>保存</Btn>
  </Sheet>;
}
export function SoundButton() {
  const [on, setOn] = useState(soundOn());
  return <button className="we-btn small" aria-pressed={on} onClick={() => { setSoundOn(!on); setOn(!on); }}>{on ? "声音开" : "声音关"}</button>;
}
export function Sheet({ title, children, onClose, open = true }: { open?: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (open && !d.open) d.showModal(); else if (!open && d.open) d.close(); }, [open]);
  useEffect(() => { const d = ref.current; return () => { if (d?.open) d.close(); }; }, []);
  return <dialog ref={ref} className="we-sheet" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div><header><h2>{title}</h2><button type="button" className="we-btn small" onClick={onClose}>关闭</button></header>{children}</div>
  </dialog>;
}
export function Rules({ onClose }: { onClose: () => void }) {
  return <Sheet title="怎么玩" onClose={onClose}>
    <h3>一局三步</h3>
    <ol>
      <li><b>天黑。</b>村长从四个词里选一个。狼人和先知也会看到这个词。</li>
      <li><b>天亮。</b>大家抢着问村长只能用「是 / 不是」回答的问题，不用轮流。打字或直接开口问都行。开口问的，村长答完会在记录里留一行，谁都可以点它补上问了什么。村长不能说话，只能给标记。</li>
      <li><b>见分晓。</b>猜中了，狼人马上指认先知；没猜中，全村投票抓狼。</li>
    </ol>
    <h3>怎么算赢</h3>
    <ul>
      <li>猜中词：狼人指中先知（或算命师），狼人赢；没指中，村民赢。每只狼人指一次，有一只指中就算。</li>
      <li>没猜中：讨论 60 秒并投票。得票最多的人里有狼人或爪牙，村民赢；否则狼人赢。并列最高的都翻牌。刚好每人一票，狼人赢。</li>
    </ul>
    <h3>村长</h3>
    <ul>
      <li>村长也有一张暗身份，可能是狼人。狼人和爪牙当村长可以故意答错，好人不行。</li>
      <li>「是」和「不是」一共 36 枚，用完白天立刻结束。「可能」用完了还能继续。</li>
      <li>「很接近」和「差远了」各能用一次。要说出完整的词才算猜中，「是一种青蛙吗」不算猜中「青蛙」。</li>
      <li>时间刚到就有人猜中：投票开始 20 秒内、还没人投票时，村长可以补判。</li>
    </ul>
    <h3>极速局</h3>
    <p>白天时间减半。狼人夜里从词里挑一个字，天亮后大家都能看到词有几个字，以及这个字在哪里。</p>
    <h3>两个人玩：互相找狼</h3>
    <ul>
      <li>只用狼人、先知（或算命师）、村民三张牌，每人一张，剩一张扣在桌上。两人轮流当村长。</li>
      <li>猜中词：狼人要指出先知在对方手里还是在桌上，指中就赢，指错对方赢。狼人牌在桌上时，两人都赢。</li>
      <li>没猜中：两人同时指狼人在哪里。指对的人赢；狼人没被指到，就是狼人赢。商量时不能自称先知、算命师或村民。</li>
    </ul>
    <h3>两个人玩：一人出题一人猜</h3>
    <ul>
      <li>村长一定是好人。猜的人抽一张：村民或狼人，狼人知道词。</li>
      <li>村民猜中，两人都赢；狼人自己说出词，狼人输。</li>
      <li>没猜中：村长盘问几句，再判断对方是不是狼人。看对了好人赢，看错了狼人赢。</li>
    </ul>
    <h3>身份</h3>
    <ul className="we-rule-roles">{(Object.keys(WE_ROLE_NAMES) as WeRole[]).filter((r) => !(WE_FAN as readonly string[]).includes(r)).map((r) => <li key={r}><RoleArt role={r} /><span><b>{WE_ROLE_NAMES[r]}</b>{WE_ROLE_TEXT[r]}</span></li>)}</ul>
    <h3>民间身份</h3>
    <p>网友自己加的，不是官方规则。狼人找先知时，找到长老或低语者不算。</p>
    <ul className="we-rule-roles">{WE_FAN.map((r) => <li key={r}><RoleArt role={r} /><span><b>{WE_ROLE_NAMES[r]}</b>{WE_ROLE_TEXT[r]}</span></li>)}</ul>
  </Sheet>;
}
