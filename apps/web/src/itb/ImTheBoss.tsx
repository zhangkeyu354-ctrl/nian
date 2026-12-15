import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import {
  BOARD,
  FAMILIES,
  FAMILY_NAMES,
  SHARE_VALUE,
  findDeal,
  matchesDeal,
  type Command,
  type Family,
  type Influence,
  type State,
} from "../../../../packages/im-the-boss/src/index.ts";
import "./itb.css";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { bindTokenReclaim } from "../TokenRoomLifecycle.tsx";

interface ITBAfkVote { target: string; by: string; yes: string[]; need: number; expiresAt: number }
interface Snap {
  code: string;
  version: number;
  host: string;
  players: { id: string; name: string; ready: boolean; bot?: boolean; connected?: boolean }[];
  self: string | null;
  state: State | null;
  started: boolean;
  pendingDeadline?: number | null;
  negotiationDeadline?: number | null;
  vote?: ITBAfkVote | null;
  kicked?: boolean;
}
interface Ack {
  ok: boolean;
  error?: string;
  code?: string;
  token?: string;
  id?: string;
  pending?: boolean;
}

function stored(k: string) {
  try {
    return localStorage.getItem(k) ?? "";
  } catch {
    return "";
  }
}
function persist(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 浏览器隐私模式 */
  }
}
/** 大金额用巨额支票格式 $12,000,000；紧凑场景用 $1200万，彻底消灭“12 百万”翻译腔 */
function cashFull(n: number) {
  return `$${(n * 1_000_000).toLocaleString("en-US")}`;
}
function cashShort(n: number) {
  return n === 0 ? "$0" : `$${n * 100}万`;
}
function investorArt(f: Family) {
  return `/assets/im-the-boss/art/investor-${f}.webp`;
}
function cardArt(c: { kind: string; family?: Family }) {
  if (c.kind === "team" && c.family) return investorArt(c.family);
  if (c.kind === "boss") return "/assets/im-the-boss/art/card-boss.webp";
  if (c.kind === "recruit") return "/assets/im-the-boss/art/card-recruit.webp";
  if (c.kind === "travel") return "/assets/im-the-boss/art/card-travel.webp";
  if (c.kind === "stop") return "/assets/im-the-boss/art/card-stop.webp";
  return "/assets/im-the-boss/art/board-center.webp";
}
function cardTitle(c: { kind: string; family?: Family }) {
  if (c.kind === "team") return `${c.family} 家族成员`;
  if (c.kind === "travel") return c.family ? `出差 · ${c.family}` : "出差 · 通用";
  if (c.kind === "boss") return "我是大老板";
  if (c.kind === "recruit") return "雇佣";
  if (c.kind === "stop") return "停止 STOP";
  return "";
}
function cardHint(c: { kind: string; family?: Family }) {
  if (c.kind === "team") return `谈判中代替 ${c.family ? FAMILY_NAMES[c.family] : ""} 投资人`;
  if (c.kind === "travel") return c.family ? `使 ${FAMILY_NAMES[c.family]} 本次不可用` : "指定任意家族本次不可用";
  if (c.kind === "boss") return "立即接管本次交易成为老板";
  if (c.kind === "recruit") return "集齐 3 张可雇佣一名投资人";
  if (c.kind === "stop") return "抵消刚打出的老板/出差/雇佣牌";
  return "";
}
function describeSpace(space: (typeof BOARD)[number]) {
  return space.groups
    .map(g => (g.families.length === 1 ? `${g.families[0]} ${FAMILY_NAMES[g.families[0]]}` : `从 ${g.families.join("/")} 任选 ${g.count}`))
    .join(" + ");
}
/** 每位玩家固定一种颜色（按座位顺序），用于玩家栏和家族归属。 */
const SEAT_COLORS = ["#e0a43a", "#4fb3c8", "#c76bd6", "#7cc05a", "#e2685e", "#8f9cf0"];

/** 数字变化时滚动过去，而不是直接跳变。 */
function CountUp({ value, format }: { value: number; format: (v: number) => string }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    fromRef.current = value;
    if (from === value || matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(value); return; }
    const start = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 700);
      setShown(Math.round(from + (value - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return <>{format(shown)}</>;
}

/** 16 格绕成 5×5 外圈：上边 5 格、右边 3 格、下边 5 格（从右到左）、左边 3 格（从下到上），与实物棋盘顺时针一致。 */
function ringArea(id: number) {
  if (id < 5) return `1 / ${id + 1}`;
  if (id < 8) return `${id - 3} / 5`;
  if (id < 13) return `5 / ${5 - (id - 8)}`;
  return `${5 - (id - 12)} / 1`;
}
/** 从当前格顺时针推算前进 1–6 步（自动跳过已成交格）能到达的格子 */
function nextSixSpaces(marker: number, closed: number[]): { step: number; space: (typeof BOARD)[number] }[] {
  const out: { step: number; space: (typeof BOARD)[number] }[] = [];
  let cursor = marker;
  for (let step = 1; step <= 6; step++) {
    let guard = 0;
    do {
      cursor = (cursor + 1) % BOARD.length;
      guard++;
    } while (closed.includes(cursor) && guard <= BOARD.length);
    out.push({ step, space: BOARD[cursor] });
  }
  return out;
}

/** 派对房会传入 code/token；单独打开时从网址和本机存储读取。 */
export function ImTheBoss(credentials: { code?: string; token?: string } = {}) {
  const [afkTarget, setAfkTarget] = useState<string | null>(null);
  const query = new URLSearchParams(location.search);
  const code = (credentials.code ?? query.get("room") ?? "").toUpperCase();
  const inParty = !!credentials.code;
  if (credentials.code && credentials.token) persist(`itb-token-${code}`, credentials.token);
  const [name, setName] = useState(stored("itb-name"));
  const [snap, setSnap] = useState<Snap | null>(null);
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [handOpen, setHandOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [mapDetailId, setMapDetailId] = useState<number | null>(null);

  const [selectedOffers, setSelectedOffers] = useState<string[]>([]);
  const [offerKey, setOfferKey] = useState("");
  const [offerSent, setOfferSent] = useState(0);
  const [ask, setAsk] = useState(1);

  const [selectedCardId, setSelectedCardId] = useState("");
  const [actionFamily, setActionFamily] = useState<Family>("C");
  const [actionTarget, setActionTarget] = useState("");
  const [actionTeamId, setActionTeamId] = useState("");

  const [sound, setSound] = useState(stored("itb-sound") !== "off");
  const audioCtxRef = useRef<AudioContext | null>(null);
  const [tipsSeen, setTipsSeen] = useState<string[]>(() => (stored("itb-tips") ?? "").split(",").filter(Boolean));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [animMarker, setAnimMarker] = useState<number | null>(null);
  const [diceModal, setDiceModal] = useState<{ rolling: boolean; value: number; label: string } | null>(null);
  const [dealIntro, setDealIntro] = useState<{ bossName: string; deal: number; total: number; families: Family[] } | null>(null);
  const [eventBanner, setEventBanner] = useState<{ kind: "deal" | "boss" | "travel" | "stop" | "recruit" | "fail"; text: string } | null>(null);
  const [wide, setWide] = useState(() => typeof matchMedia === "function" && matchMedia("(min-width: 1024px)").matches);
  const [dockH, setDockH] = useState(0);
  const dockRef = useRef<HTMLElement | null>(null);
  const [headH, setHeadH] = useState(0);
  const headRef = useRef<HTMLDivElement | null>(null);
  const sock = useRef<Socket | null>(null);
  const [liveSock, setLiveSock] = useState<Socket | null>(null);
  const latest = useRef<Snap | null>(null);
  const prevMarkerRef = useRef<number | null>(null);
  const prevPhaseRef = useRef<string | null>(null);
  const prevLogLenRef = useRef<number>(0);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const dragRef = useRef<{ active: boolean; startX: number; scrollLeft: number }>({ active: false, startX: 0, scrollLeft: 0 });
  const token = code ? stored(`itb-token-${code}`) : "";

  useEffect(() => {
    const mq = matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  // 底部操作区高度变化时，给正文留出同样的底部空间，避免按钮被盖住
  // 顶栏 + 状态条一起吸顶；电脑右栏按它的实际高度往下让
  useEffect(() => {
    const el = headRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setHeadH(el.getBoundingClientRect().height));
    ro.observe(el);
    setHeadH(el.getBoundingClientRect().height);
    return () => ro.disconnect();
  });
  useEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setDockH(el.getBoundingClientRect().height));
    ro.observe(el);
    setDockH(el.getBoundingClientRect().height);
    return () => ro.disconnect();
  });

  useEffect(() => {
    document.title = "我是大老板 · 桌游合集";
    const s = io({ transports: ["websocket", "polling"] });
    sock.current = s;
    const update = (v: Snap) => {
      if (v.code !== code) return;
      if (latest.current && v.version < latest.current.version) return;
      latest.current = v;
      setSnap(v);
    };
    s.on("itb:snapshot", update);
    const onConnect = () => {
      const t = stored(`itb-token-${code}`);
      if (code && t) {
        s.emit("itb:join", { code, token: t }, (a: Ack) => {
          if (!a.ok) setMessage(a.error ?? "重连失败");
        });
      }
    };
    s.on("connect", onConnect);
    if (s.connected) onConnect();
    setLiveSock(s);
    // 同名换设备接回座位：房主同意后拿到新凭证；原设备会被告知座位已换到别处
    const unbind = bindTokenReclaim(s, "itb", () => code, fresh => {
      persist(`itb-token-${code}`, fresh);
      setMessage("");
      s.emit("itb:join", { code, token: fresh }, (a: Ack) => { if (!a.ok) setMessage(a.error ?? "重连失败"); });
    }, error => setMessage(error), () => {
      try { localStorage.removeItem(`itb-token-${code}`); } catch { /* 隐私模式 */ }
      setMessage("座位已在其他设备登录");
    });
    return () => {
      unbind();
      setLiveSock(null);
      s.off("itb:snapshot", update);
      s.disconnect();
      sock.current = null;
    };
  }, [code]);

  const call = (event: string, payload: object) =>
    new Promise<Ack>(resolve => {
      setBusy(true);
      sock.current?.timeout(9000).emit(event, payload, (error: unknown, result: Ack) => {
        setBusy(false);
        const r = error ? { ok: false, error: "连接超时，请稍后重试" } : result;
        if (!r.ok) setMessage(r.error ?? "操作失败");
        else setMessage("");
        resolve(r);
      });
    });

  /** 用 Web Audio 现场合成的短音效（抢老板、出差、停止牌、谈崩），不额外下载素材。 */
  const playTone = (kind: "boss" | "travel" | "stop" | "fail") => {
    if (!sound) return;
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = (audioCtxRef.current ??= new Ctx());
      const t0 = ctx.currentTime + 0.01;
      const note = (freq: number, at: number, dur: number, type: OscillatorType = "triangle", vol = 0.16, slideTo?: number) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.setValueAtTime(freq, t0 + at);
        if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + at + dur);
        g.gain.setValueAtTime(0.0001, t0 + at);
        g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        o.connect(g).connect(ctx.destination);
        o.start(t0 + at);
        o.stop(t0 + at + dur + 0.05);
      };
      if (kind === "boss") [523, 659, 784, 1047].forEach((f, i) => note(f, i * 0.09, 0.28));
      if (kind === "travel") note(300, 0, 0.7, "sawtooth", 0.06, 900);
      if (kind === "stop") { note(180, 0, 0.16, "square", 0.08); note(180, 0.2, 0.22, "square", 0.08); }
      if (kind === "fail") note(440, 0, 0.6, "triangle", 0.14, 140);
    } catch { /* 浏览器不支持就静默 */ }
  };
  const playSfx = (file: string) => {
    if (!sound) return;
    const audio = new Audio(`/assets/im-the-boss/audio/${file}`);
    audio.volume = 0.36;
    void audio.play().catch(() => {});
  };

  const create = async () => {
    if (!name.trim()) {
      setMessage("请先填写昵称");
      return;
    }
    persist("itb-name", name.trim());
    const a = await call("itb:create", { name: name.trim() });
    if (a.ok && a.code && a.token) {
      persist(`itb-token-${a.code}`, a.token);
      location.replace(`/?game=itb&room=${a.code}`);
    }
  };

  const join = async () => {
    if (!name.trim()) {
      setMessage("请先填写昵称");
      return;
    }
    persist("itb-name", name.trim());
    const a = await call("itb:join", { code, name: name.trim(), token });
    if (a.ok && a.pending) setMessage(`房里已经有「${name.trim()}」了，正在等房主确认是你本人；不是本人请换个名字`);
    if (a.ok && a.token) persist(`itb-token-${code}`, a.token);
  };

  const action = async (command: Command) => {
    if (!snap || !token) return;
    const a = await call("itb:command", {
      code,
      token,
      version: snap.version,
      requestId: crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`,
      command,
    });
    if (a.ok) {
      if (command.type === "OFFER") {
        setOfferSent(Date.now());
        setTimeout(() => setOfferSent(0), 1600);
      }
      if (command.type === "CLOSE" || command.type === "FAIL") setSelectedOffers([]);
      if (["TEAM", "BOSS", "TRAVEL", "RECRUIT", "STOP", "DISCARD"].includes(command.type)) {
        setSelectedCardId("");
        if (command.type !== "DISCARD") setHandOpen(false);
      }
      const file =
        command.type === "ROLL" || command.type === "END_ROLL"
          ? "die-throw-2.ogg"
          : command.type === "CLOSE"
            ? "chips-stack-2.ogg"
            : command.type === "BOSS"
              ? "chips-collide-2.ogg"
              : command.type === "OFFER"
                ? "chip-lay-1.ogg"
                : command.type === "DRAW"
                  ? "card-fan-1.ogg"
                  : "card-place-2.ogg";
      playSfx(file);
    }
  };

  const self = snap?.players.find(x => x.id === snap.self);
  const state = snap?.state;
  const me = state?.seats.find(x => x.id === snap?.self);
  const displayMarker = animMarker ?? state?.marker ?? null;
  const current = state && displayMarker !== null ? BOARD[displayMarker] : null;
  const boss = state?.seats.find(x => x.id === state.boss);
  const turn = state?.seats.find(x => x.id === state.turn);
  const isBoss = !!self && state?.boss === self.id;
  const isMyTurn = !!self && state?.turn === self.id;
  const placerId = state
    ? state.seats[(state.seats.findIndex(p => p.id === state.turn) + state.seats.length - 1) % state.seats.length].id
    : null;
  const isPlacer = !!self && placerId === self.id;
  const endRollerId = state
    ? (state.lastBoss ?? state.seats[(state.seats.findIndex(p => p.id === state.turn) + state.seats.length - 1) % state.seats.length].id)
    : null;
  const isEndRoller = !!self && endRollerId === self.id;
  /** 现在轮到我做决定（不含谈判中别人等老板的情况）。 */
  const myMove =
    !!state &&
    ((state.phase === "placement" && isPlacer) ||
      ((state.phase === "turn" || state.phase === "moved") && isMyTurn) ||
      (state.phase === "end-roll" && isEndRoller));
  useEffect(() => {
    if (myMove && "vibrate" in navigator) navigator.vibrate?.(60);
  }, [myMove]);
  const sharePrice = state ? SHARE_VALUE(Math.min(state.deal, 15)) : 2;
  const total = current ? current.dividends * sharePrice : 0;
  /** 掷骰动画（含落定后停留）播完前，即使已经开谈也先留在棋盘画面，让大家看清落在哪一格。 */
  const rollAnimating = animMarker !== null || diceModal !== null;
  const isNegotiationView =
    (state?.phase === "negotiation" && !rollAnimating) || state?.phase === "end-roll" || state?.phase === "finished";

  // 丝滑缓动滚动到指定格子卡片（用 rAF + easeInOutCubic，彻底告别 scrollIntoView 僵硬拉扯）
  const scrollToSpace = (spaceId: number, smooth = true, durationMs = 780) => {
    const container = carouselRef.current;
    const el = cardRefs.current[spaceId];
    if (!container || !el) return;
    const targetLeft = el.offsetLeft - (container.clientWidth - el.offsetWidth) / 2;
    if (!smooth) {
      container.scrollLeft = Math.max(0, targetLeft);
      return;
    }
    const startLeft = container.scrollLeft;
    const delta = Math.max(0, targetLeft) - startLeft;
    if (Math.abs(delta) < 2) return;
    const startTime = performance.now();
    container.classList.add("is-animating");
    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      container.scrollLeft = startLeft + delta * ease;
      if (t < 1) requestAnimationFrame(tick);
      else container.classList.remove("is-animating");
    };
    requestAnimationFrame(tick);
  };

  // 初次进入或切回资源页时自动定位到当前格
  useEffect(() => {
    if (!isNegotiationView && state?.marker !== null && state?.marker !== undefined && animMarker === null) {
      const t = setTimeout(() => scrollToSpace(state.marker!, false), 60);
      return () => clearTimeout(t);
    }
  }, [isNegotiationView, state?.phase]);

  // 1) 掷骰子弹窗动画 + 落稳后一条连续丝滑曲线滑向目标格
  useEffect(() => {
    if (!state) return;
    const prev = prevMarkerRef.current;
    const next = state.marker;
    prevMarkerRef.current = next;
    if (prev !== null && next !== null && prev !== next && (state.phase === "moved" || state.phase === "negotiation") && state.lastRoll) {
      const finalRoll = state.lastRoll;
      const rollerName = state.seats.find(p => p.id === state.turn)?.name ?? "";
      setAnimMarker(prev);
      scrollToSpace(prev, false);
      setDiceModal({ rolling: true, value: ((finalRoll + 2) % 6) + 1, label: `${rollerName} 正在掷骰子…` });

      let tickCount = 0;
      const iv = setInterval(() => {
        tickCount++;
        setDiceModal(d => (d ? { ...d, value: (tickCount % 6) + 1 } : null));
      }, 75);

      const t1 = setTimeout(() => {
        clearInterval(iv);
        setDiceModal({ rolling: false, value: finalRoll, label: `${rollerName} 掷出 ${finalRoll} 点！` });
      }, 620);

      const t2 = setTimeout(() => {
        setDiceModal(null);
        setAnimMarker(next);
        scrollToSpace(next, true, 820);
      }, 1180);

      // 落定后再停 0.9 秒，看清这一格的金额和需要的家族
      const t3 = setTimeout(() => {
        setAnimMarker(null);
      }, 2900);

      return () => {
        clearInterval(iv);
        clearTimeout(t1);
        clearTimeout(t2);
        clearTimeout(t3);
      };
    }
    setAnimMarker(null);
    // 掷骰后马上开谈时 phase 会变，但这不应打断动画，所以不依赖 phase
  }, [state?.marker, state?.lastRoll]);

  // 2) 进入谈判时弹出线下桌游仪式感：「我们来谈谈吧！」
  useEffect(() => {
    if (!state) return;
    const shownPhase = isNegotiationView ? state.phase : "board";
    const prevP = prevPhaseRef.current;
    prevPhaseRef.current = shownPhase;
    if (shownPhase === "negotiation" && prevP && prevP !== "negotiation" && state.marker !== null) {
      const sp = BOARD[state.marker];
      const bName = state.seats.find(p => p.id === state.boss)?.name ?? "老板";
      const fams = Array.from(new Set(sp.groups.flatMap(g => g.families)));
      setDealIntro({
        bossName: bName,
        deal: state.deal,
        total: sp.dividends * SHARE_VALUE(Math.min(state.deal, 15)),
        families: fams,
      });
      const t = setTimeout(() => setDealIntro(null), 1500);
      return () => clearTimeout(t);
    }
  }, [state?.phase, state?.marker, state?.boss, state?.deal, isNegotiationView]);

  // 关键影响力牌结算实时播报（出差、雇佣、老板易手、停止牌抵消）
  useEffect(() => {
    if (!state) return;
    if (state.log.length > prevLogLenRef.current) {
      const latestEntries = state.log.slice(prevLogLenRef.current);
      prevLogLenRef.current = state.log.length;
      const kindOf = (msg: string) =>
        msg.includes("成交：") ? "deal" : msg.includes("新的老板") ? "boss" : msg.includes("停止牌") ? "stop" : msg.includes("因公出差") ? "travel" : msg.includes("雇佣了") ? "recruit" : msg.includes("谈崩") || msg.includes("谈判失败") ? "fail" : null;
      const hit = [...latestEntries].reverse().find(msg => kindOf(msg));
      if (hit && prevLogLenRef.current - latestEntries.length > 0) {
        setEventBanner({ kind: kindOf(hit)!, text: hit });
        const k = kindOf(hit)!;
        if (k === "deal") playSfx("chips-stack-2.ogg");
        else if (k === "recruit") playSfx("card-place-2.ogg");
        else playTone(k);
        const t = setTimeout(() => setEventBanner(null), kindOf(hit) === "deal" ? 2600 : 2200);
        return () => clearTimeout(t);
      }
    } else {
      prevLogLenRef.current = state.log.length;
    }
  }, [state?.log.length]);

  // 停止牌 3 秒窗口、谈判闲置倒计时刷新
  useEffect(() => {
    if (!snap?.pendingDeadline && !snap?.negotiationDeadline) return;
    setNowMs(Date.now());
    const iv = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(iv);
  }, [snap?.pendingDeadline, snap?.negotiationDeadline]);

  // 自己需要弃牌时自动弹起手牌抽屉
  useEffect(() => {
    if ((me?.hand.length ?? 0) > 12) setHandOpen(true);
  }, [me?.hand.length]);

  const acceptedOffers = useMemo(() => state?.offers.filter(o => o.accepted) ?? [], [state?.offers]);

  // 老板采纳的报价自动组成「付出最少」的合法成交组合，不需要再手动选用
  useEffect(() => {
    if (!state || state.phase !== "negotiation" || !state.boss) { setSelectedOffers([]); return; }
    setSelectedOffers(findDeal(state, state.boss) ?? []);
  }, [state]);
  /** 还缺哪些家族：按格子分组，扣掉已采纳（且没出差）的家族。 */
  const missingText = useMemo(() => {
    if (!state || !current || state.phase !== "negotiation") return "";
    const ok = new Set(acceptedOffers.filter(o => o.cardId || !state.traveled.includes(o.family)).map(o => o.family));
    return current.groups
      .map(g => ({ g, have: g.families.filter(f => ok.has(f)).length }))
      .filter(x => x.have < x.g.count)
      .map(x => (x.g.families.length === 1 ? x.g.families[0] : `${x.g.families.join("/")} 再 ${x.g.count - x.have} 家`))
      .join("、");
  }, [state, current, acceptedOffers]);

  const myOfferAssets = useMemo(() => {
    if (!state || !me) return [];
    const list: { key: string; family: Family; cardId?: string; label: string }[] = [];
    for (const f of me.investors) {
      if (!state.traveled.includes(f)) {
        list.push({ key: `inv:${f}`, family: f, label: `${f} ${FAMILY_NAMES[f]}` });
      }
    }
    for (const t of state.table) {
      if (t.owner === me.id && t.card.family) {
        list.push({ key: `team:${t.card.id}`, family: t.card.family, cardId: t.card.id, label: `${t.card.family} 成员牌` });
      }
    }
    return list;
  }, [state, me]);

  useEffect(() => {
    if (myOfferAssets.length && !myOfferAssets.some(a => a.key === offerKey)) {
      setOfferKey(myOfferAssets[0].key);
    }
  }, [myOfferAssets, offerKey]);

  const stopCard = me?.hand.find(c => c.kind === "stop");
  const recruitCards = me?.hand.filter(c => c.kind === "recruit") ?? [];
  const selectedCard = me?.hand.find(c => c.id === selectedCardId) ?? null;

  /** 出差可选目标：别人的投资人优先，自己的投资人和场上成员牌排在后面；默认不选自己。 */
  const travelTargets = (f: Family) => {
    if (!state) return [];
    const list: { key: string; target?: string; teamId?: string; label: string; own: boolean }[] = [];
    for (const p of state.seats) {
      if (p.investors.includes(f) && !state.traveled.includes(f)) list.push({ key: `inv-${p.id}`, target: p.id, label: `${p.name} 的 ${f} 投资人`, own: p.id === me?.id });
    }
    for (const t of state.table) {
      if (t.card.family === f) list.push({ key: `tm-${t.card.id}`, teamId: t.card.id, label: `${state.seats.find(p => p.id === t.owner)?.name} 的 ${f} 成员牌`, own: t.owner === me?.id });
    }
    return list.sort((a, b) => Number(a.own) - Number(b.own));
  };
  const chooseTravelFamily = (f: Family) => {
    setActionFamily(f);
    const first = travelTargets(f).find(x => !x.own);
    setActionTarget(first?.target ?? "");
    setActionTeamId(first?.teamId ?? "");
  };
  const overLimit = (me?.hand.length ?? 0) > 12;

  // 新手提示：每种情形只提示一次，记在本机
  const tip = (() => {
    if (!state || !self || tipsSeen.includes("off")) return null;
    const myTurn = state.turn === self.id;
    const needed = current ? new Set(current.groups.flatMap(g => g.families)) : new Set<Family>();
    const list: [string, boolean, string][] = [
      ["stop", !!state.pending && state.pending.actor !== self.id && !!stopCard, "有人打出了影响力牌：3 秒内点「停止！」就能抵消它，不点就自动生效。"],
      ["turn", state.phase === "turn" && myTurn, "轮到你了：可以就在当前格开谈（你当老板），也可以掷骰子换一格。"],
      ["moved", state.phase === "moved" && myTurn, "掷完了：在这一格开谈当老板，或者不谈、改抽 3 张影响力牌。"],
      ["boss", state.phase === "negotiation" && isBoss && !state.pending, "你是老板：等别人报价，觉得划算就点「采纳」。凑齐需要的家族后拍板，分完钱剩下的都归你。"],
      ["offer", state.phase === "negotiation" && !isBoss && !state.pending && !!me?.investors.some(f => needed.has(f)), "你有这笔交易需要的家族：在底部选家族、定价钱，向老板报价。要价越低越容易被采纳。"],
      ["cards", state.phase === "negotiation" && !isBoss && !!me?.hand.some(c => c.kind === "boss"), "你手里有「老板」牌：谈判中打出就能抢下这笔交易，之前谈好的条件全部作废。"],
    ];
    const hit = list.find(([id, when]) => when && !tipsSeen.includes(id));
    return hit ? { id: hit[0], text: hit[2] } : null;
  })();
  const dismissTip = (id: string) => {
    const next = [...tipsSeen, id];
    setTipsSeen(next);
    persist("itb-tips", next.join(","));
  };

  const isCardPlayable = (c: Influence): boolean => {
    if (!state || !me) return false;
    if (state.pending) return c.kind === "stop" && state.pending.actor !== me.id;
    if (overLimit) return true;
    if (c.kind === "team") return state.phase === "negotiation";
    if (c.kind === "boss") return state.phase === "negotiation" && !isBoss;
    if (c.kind === "travel") return state.phase === "negotiation";
    if (c.kind === "recruit") {
      const okPhase = state.phase === "negotiation" || (["turn", "moved", "discard"].includes(state.phase) && isMyTurn);
      return okPhase && recruitCards.length >= 3;
    }
    return false;
  };

  useEffect(() => {
    if (!selectedCard) return;
    if (selectedCard.kind === "travel") {
      const f = selectedCard.family ?? FAMILIES.find(x => travelTargets(x).length) ?? FAMILIES[0];
      chooseTravelFamily(f);
    } else if (selectedCard.kind === "recruit" && state) {
      if (state.publicInvestors.length) {
        setActionFamily(state.publicInvestors[0]);
        setActionTarget("");
      } else {
        const other = state.seats.find(p => p.id !== self?.id && p.investors.length > 0);
        if (other) {
          setActionFamily(other.investors[0]);
          setActionTarget(other.id);
        }
      }
    }
  }, [selectedCardId]);

  useEffect(() => {
    (window as unknown as { render_game_to_text: () => string }).render_game_to_text = () =>
      JSON.stringify({
        room: code,
        view: isNegotiationView ? "negotiation" : "resource",
        handOpen,
        phase: state?.phase ?? "lobby",
        marker: state?.marker,
        deal: state?.deal,
        turn: state?.turn,
        boss: state?.boss,
        lastBoss: state?.lastBoss,
        self: snap?.self,
        players: state?.seats.map(p => ({
          id: p.id,
          name: p.name,
          investors: p.investors,
          handCount: p.id === snap?.self ? p.hand.length : p.handCount,
        })),
        offers: state?.offers,
        traveled: state?.traveled,
        hand: me?.hand.map(c => ({ id: c.id, kind: c.kind, family: c.family })),
      });
  }, [code, isNegotiationView, handOpen, state, snap?.self, me]);

  const copyInvite = () => {
    void navigator.clipboard?.writeText(location.href).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const showFamily = (f: Family, size: "sm" | "md" = "md") => (
    <span className={`itb-family itb-${f} itb-fam-${size}`} key={f}>
      {f}
    </span>
  );

  const familyOwnerName = (f: Family) => state?.seats.find(p => p.investors.includes(f))?.name ?? "公共";

  // 未建房入口
  if (!code) {
    return (
      <main className="itb-wrap itb-entry">
        <a href="/" className="itb-back">← 游戏大厅</a>
        <div className="itb-brand">
          <span className="itb-brand-small">SID SACKSON'S CLASSIC</span>
          <h1>我是大老板</h1>
          <p>一笔交易，六大家族，谁能拿走最多？</p>
        </div>
        <label className="itb-field">
          你的昵称
          <input value={name} maxLength={16} onChange={e => setName(e.target.value)} placeholder="输入昵称" />
        </label>
        <button className="itb-primary" disabled={busy} onClick={create}>创建私人房间</button>
        <p className="itb-muted">3–6 人标准规则 · 前方 6 步交易轮盘 · 随时底部拍牌</p>
        {message && <p role="alert" className="itb-error">{message}</p>}
      </main>
    );
  }

  // 被移出页
  if (snap?.kicked) {
    return (
      <main className="itb-wrap itb-entry itb-kicked-page">
        <div className="itb-kicked-card" data-testid="itb-kicked">
          <h2>你已被移出本局</h2>
          <p className="itb-muted">
            {credentials.code ? "这局结束后会自动回到派对房，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}
          </p>
          {!credentials.code && <a className="itb-primary" href="/?game=itb">回到我是大老板大厅</a>}
        </div>
      </main>
    );
  }

  // 加入房间页
  if (!snap || !self) {
    return (
      <main className="itb-wrap itb-entry">
        <a href="/" className="itb-back">← 游戏大厅</a>
        <div className="itb-brand">
          <span className="itb-brand-small">私人房间</span>
          <h1>{code}</h1>
          <p>输入昵称入座，准备好后房主开局。</p>
        </div>
        <label className="itb-field">
          你的昵称
          <input value={name} maxLength={16} onChange={e => setName(e.target.value)} placeholder="输入昵称" />
        </label>
        <button className="itb-primary" disabled={busy} onClick={join}>加入房间</button>
        {message && <p role="alert" className="itb-error">{message}</p>}
      </main>
    );
  }

  // 等候室
  if (!state) {
    return (
      <main className="itb-wrap itb-entry">
        <a href="/" className="itb-back">← 游戏大厅</a>
        <div className="itb-brand">
          <span className="itb-brand-small">私人房间</span>
          <h1>{code}</h1>
          <button className="itb-copy" onClick={copyInvite}>{copied ? "已复制链接 ✓" : "复制邀请链接"}</button>
        </div>
        <h2>入座玩家（{snap.players.length}/6）</h2>
        <div className="itb-players">
          {snap.players.map(p => (
            <div key={p.id} className="itb-player">
              <b>{p.name}</b>
              <span className={p.ready ? "ready" : ""}>
                {p.id === snap.host ? "房主 · " : ""}
                {p.ready ? "已准备" : "未准备"}
                {p.bot && self.id === snap.host && (
                  <button
                    className="itb-mini-btn"
                    style={{ marginLeft: 8 }}
                    disabled={busy}
                    onClick={() => call("itb:remove-bot", { code, token, botId: p.id })}
                  >
                    移除
                  </button>
                )}
              </span>
            </div>
          ))}
        </div>
        {self.id === snap.host ? (
          <div style={{ display: "grid", gap: 8 }}>
            {snap.players.length < 6 && (
              <button disabled={busy} onClick={() => call("itb:add-bot", { code, token })}>
                + 添加人机（单人试玩）
              </button>
            )}
            <button
              className="itb-primary"
              disabled={busy || snap.players.length < 3 || snap.players.some(p => !p.ready)}
              onClick={() => call("itb:start", { code, token })}
            >
              开始标准版对局
            </button>
          </div>
        ) : (
          <button className="itb-primary" disabled={busy} onClick={() => call("itb:ready", { code, token, ready: !self.ready })}>
            {self.ready ? "取消准备" : "准备好了"}
          </button>
        )}
        <p className="itb-muted">需 3–6 人全部准备。手上投资人字母最靠前（C→D→G→L→S→W）的玩家先手，其右侧玩家选起点。</p>
        {message && <p role="alert" className="itb-error">{message}</p>}
        {liveSock && <SeatReclaimDialog socket={liveSock} game="itb" code={code} />}
      </main>
    );
  }

  const pickedOffers = state.offers.filter(o => selectedOffers.includes(o.id));
  const payOthers = pickedOffers.filter(o => o.owner !== self.id).reduce((n, o) => n + o.ask, 0);
  const canCloseNow = isBoss && state.phase === "negotiation" && matchesDeal(state, selectedOffers) && payOthers <= total;
  const playableCount = me?.hand.filter(isCardPlayable).length ?? 0;
  const forwardStepMap = new Map<number, number>();
  if (state.marker !== null) {
    for (const item of nextSixSpaces(state.marker, state.closed)) {
      if (!forwardStepMap.has(item.space.id)) forwardStepMap.set(item.space.id, item.step);
    }
  }

  const handPanel = () => (
    <>
            <div className="itb-drawer-head">
              <div>
                <h3>我的手牌（{me?.hand.length ?? 0}/12）</h3>
                <small>仅自己可见 · 点击卡牌打出</small>
              </div>
              {!wide && <button className="itb-mini-btn" onClick={() => setHandOpen(false)}>收起 ▼</button>}
            </div>

            {overLimit && (
              <div className="itb-pending-banner">
                <b>手牌超过 12 张：请弃掉 {(me?.hand.length ?? 0) - 12} 张牌{recruitCards.length >= 3 ? "，或打出 3 张雇佣牌" : ""}。弃完前不能做别的操作。</b>
              </div>
            )}

            <div className="itb-cards">
              {me?.hand.map(c => {
                const playable = isCardPlayable(c);
                return (
                  <button
                    key={c.id}
                    className={`itb-card card-${c.kind} ${playable ? "playable" : "dim"}`}
                    onClick={() => setSelectedCardId(v => (v === c.id ? "" : c.id))}
                    aria-pressed={selectedCardId === c.id}
                  >
                    <img src={cardArt(c)} alt="" className="itb-card-art" />
                    <div className="itb-card-shade" />
                    <div className="itb-card-top">
                      <span>{cardTitle(c)}</span>
                      {playable && <i className="itb-playable-tag">可出</i>}
                    </div>
                    <div className="itb-card-foot">
                      {c.family && showFamily(c.family, "sm")}
                      <small>{cardHint(c)}</small>
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedCard && (
              <div className="itb-hand-action">
                <div className="itb-stage-head">
                  <h4>{cardTitle(selectedCard)}</h4>
                  <button className="itb-mini-btn" onClick={() => setSelectedCardId("")}>取消</button>
                </div>

                {state.phase === "negotiation" && selectedCard.kind === "team" && (
                  <button className="itb-primary" disabled={busy} onClick={() => action({ type: "TEAM", cardId: selectedCard.id })}>
                    打出成员牌到谈判桌
                  </button>
                )}

                {state.phase === "negotiation" && selectedCard.kind === "boss" && !isBoss && (
                  <button className="itb-primary" disabled={busy} onClick={() => action({ type: "BOSS", cardId: selectedCard.id })}>
                    宣布：我是大老板！
                  </button>
                )}

                {state.pending && selectedCard.kind === "stop" && selectedCard.kind === "stop" && state.pending.actor !== self.id && (
                  <button className="itb-stop-btn" disabled={busy} onClick={() => action({ type: "STOP", cardId: selectedCard.id })}>
                    ✋ 打出停止牌抵消
                  </button>
                )}

                {state.phase === "negotiation" && selectedCard.kind === "travel" && (
                  <div className="itb-subform">
                    {!selectedCard.family && (
                      <div className="itb-families">
                        {FAMILIES.map(f => (
                          <button key={f} className={actionFamily === f ? "active" : ""} disabled={!travelTargets(f).length} onClick={() => chooseTravelFamily(f)}>
                            {showFamily(f, "sm")}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="itb-target-picks">
                      {travelTargets(actionFamily).map(x => (
                        <button
                          key={x.key}
                          className={(x.target ? actionTarget === x.target : !actionTarget && actionTeamId === x.teamId) ? "active" : ""}
                          onClick={() => {
                            setActionTarget(x.target ?? "");
                            setActionTeamId(x.teamId ?? "");
                          }}
                        >
                          {x.own ? `⚠ 自己的 ${actionFamily}${x.teamId ? " 成员牌" : " 投资人"}` : x.label}
                        </button>
                      ))}
                      {!travelTargets(actionFamily).length && <p className="itb-muted">这个家族现在没有可派出差的目标</p>}
                    </div>
                    <button
                      className="itb-primary"
                      disabled={busy || (!actionTarget && !actionTeamId)}
                      onClick={() =>
                        action({
                          type: "TRAVEL",
                          cardId: selectedCard.id,
                          family: actionFamily,
                          target: actionTarget || undefined,
                          teamCardId: actionTarget ? undefined : actionTeamId,
                        })
                      }
                    >
                      派 {actionFamily} 家族出差
                    </button>
                  </div>
                )}

                {selectedCard.kind === "recruit" && !state.pending && recruitCards.length >= 3 && (state.phase === "negotiation" || (["turn", "moved", "discard"].includes(state.phase) && isMyTurn)) && (
                  <div className="itb-subform">
                    <div className="itb-target-picks">
                      {state.publicInvestors.length > 0
                        ? state.publicInvestors.map(f => (
                            <button
                              key={f}
                              className={actionFamily === f ? "active" : ""}
                              onClick={() => {
                                setActionFamily(f);
                                setActionTarget("");
                              }}
                            >
                              {showFamily(f, "sm")} 公共 · {FAMILY_NAMES[f]}
                            </button>
                          ))
                        : state.seats
                            .filter(p => p.id !== self.id)
                            .flatMap(p =>
                              p.investors.map(f => (
                                <button
                                  key={`${p.id}-${f}`}
                                  className={actionTarget === p.id && actionFamily === f ? "active" : ""}
                                  onClick={() => {
                                    setActionFamily(f);
                                    setActionTarget(p.id);
                                  }}
                                >
                                  {showFamily(f, "sm")} {p.name} · {FAMILY_NAMES[f]}
                                </button>
                              )),
                            )}
                    </div>
                    <button
                      className="itb-primary"
                      disabled={busy || (state.publicInvestors.length === 0 && !actionTarget)}
                      onClick={() =>
                        action({
                          type: "RECRUIT",
                          cardIds: recruitCards.slice(0, 3).map(c => c.id),
                          family: actionFamily,
                          target: state.publicInvestors.length ? undefined : actionTarget,
                        })
                      }
                    >
                      打出 3 张雇佣牌 · 挖走 {FAMILY_NAMES[actionFamily]}
                    </button>
                  </div>
                )}

                {overLimit && (
                  <button disabled={busy} onClick={() => action({ type: "DISCARD", cardIds: [selectedCard.id] })}>
                    弃掉这张牌
                  </button>
                )}
              </div>
            )}
    </>
  );

  /** 电脑宽屏右栏：所有玩家的投资人、手牌数、回合/老板标记。 */
  const doAfk = async (action: { type: "TAKEOVER"; target: string } | { type: "VOTE_KICK"; target: string } | { type: "VOTE_NO" }) => {
    const a = await call("itb:afk", { code, token, action });
    if (!a.ok) setMessage(a.error ?? "操作失败");
    else setAfkTarget(null);
  };
  const isHost = snap.host === self.id;
  const finished = state.phase === "finished";
  const vote = snap.vote ?? null;
  const afkPlayer = afkTarget && !finished ? snap.players.find(p => p.id === afkTarget && !p.bot) : null;
  const voteNeedFor = (targetId: string) => {
    const others = snap.players.filter(p => !p.bot && p.id !== targetId).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  };
  const nameOf = (id: string) => snap.players.find(p => p.id === id)?.name ?? "";

  const colorOf = (id?: string) => SEAT_COLORS[Math.max(0, state.seats.findIndex(p => p.id === id)) % SEAT_COLORS.length];
  const playersPanel = (
    <section className="itb-side-players">
      <h3>玩家</h3>
      {state.seats.map(p => {
        const rp = snap.players.find(x => x.id === p.id);
        const isTakenOver = !!rp?.bot && !/^🤖|^人机/.test(rp.name);
        const isOffline = !!rp && !rp.bot && rp.connected === false;
        const tappable = !finished && p.id !== self.id && !!rp && !rp.bot;
        return (
          <div
            key={p.id}
            className={`itb-side-player ${p.id === self.id ? "me" : ""} ${tappable ? "tappable" : ""} ${(state.phase === "negotiation" ? p.id === state.boss : p.id === state.turn) ? "acting" : ""}`}
            style={{ ["--pc" as string]: colorOf(p.id) }}
            onClick={tappable ? () => setAfkTarget(p.id) : undefined}
          >
            <b>
              {p.id === state.boss ? "👑 " : p.id === state.turn && state.phase !== "negotiation" ? "▶ " : ""}
              {p.name}
              {p.id === self.id ? "（你）" : ""}
              {isTakenOver && <span className="itb-tag-bot">托管</span>}
              {isOffline && <span className="itb-tag-off">离线</span>}
            </b>
            <span className="itb-side-fams">{p.investors.map(f => showFamily(f, "sm"))}</span>
            <small>🃏 {p.id === self.id ? p.hand.length : (p.handCount ?? "?")}</small>
          </div>
        );
      })}
      {state.publicInvestors.length > 0 && (
        <div className="itb-side-player">
          <b>公共（未分发）</b>
          <span className="itb-side-fams">{state.publicInvestors.map(f => showFamily(f, "sm"))}</span>
        </div>
      )}
    </section>
  );

  return (
    <main className={`itb-wrap itb-game ${wide ? "is-wide" : ""}`} style={{ ["--itb-dock-h" as string]: `${dockH}px`, ["--itb-head-h" as string]: `${headH}px` }}>
      {/* 顶栏和状态条一起吸顶，滚动时状态条不会被顶栏压住 */}
      <div className="itb-head-stick" ref={headRef}>
      {vote && (
        <div className="itb-afk-vote" role="status">
          {vote.target === self.id ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="itb-afk-btn-primary" onClick={() => void doAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{nameOf(vote.by)} 发起投票：让人机接替 {nameOf(vote.target)}（{vote.yes.length}/{vote.need}）</span>
              <div className="itb-afk-vote-acts">
                {vote.by === self.id ? (
                  <button type="button" onClick={() => void doAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(self.id) ? (
                  <button type="button" onClick={() => void doAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button type="button" className="itb-afk-btn-primary" onClick={() => void doAfk({ type: "VOTE_KICK", target: vote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {/* 极简顶栏 */}
      <header className="itb-top">
        <a href="/" aria-label="返回大厅">←</a>
        <div>
          <b>我是大老板</b>
          <small>
            {state.phase === "finished" ? `已成交 ${state.deal - 1} 笔` : `第 ${Math.min(state.deal, 15)}/15 笔 · 每份 ${cashShort(sharePrice)}`}
          </small>
        </div>
        <button className="itb-icon-btn" onClick={() => setMapOpen(true)}>🗺️ 全景</button>
        <button
          className="itb-icon-btn"
          onClick={() => {
            const nextSound = !sound;
            setSound(nextSound);
            persist("itb-sound", nextSound ? "on" : "off");
          }}
          aria-label={sound ? "关闭音效" : "开启音效"}
        >
          {sound ? "🔊" : "🔇"}
        </button>
      </header>

      {/* 状态微条 */}
      <section className={`itb-status ${myMove ? "my-move" : ""}`}>
        <span className="itb-phase-pill">
          {state.phase === "placement"
            ? `等 ${state.seats.find(p => p.id === placerId)?.name} 选起点`
            : state.phase === "discard"
              ? `${turn?.name} 需弃至 12 张`
              : state.phase === "turn"
                ? `${turn?.name} 的回合 · 决定谈判或掷骰`
                : state.phase === "moved"
                  ? `🎲 ${turn?.name} 掷出 ${state.lastRoll} 点 → 第 ${(state.marker ?? 0) + 1} 格`
                  : state.phase === "negotiation"
                    ? `👑 老板 ${boss?.name} · 谈判进行中`
                    : state.phase === "end-roll"
                      ? `等 ${state.seats.find(p => p.id === endRollerId)?.name} 掷终局骰`
                      : "对局结束"}
        </span>
        <strong className="itb-my-cash">
          {state.phase === "finished"
            ? `赢家：${state.winner.map(id => state.seats.find(x => x.id === id)?.name).join("、")}`
            : <>现金 <CountUp value={me?.cash ?? 0} format={cashFull} /></>}
        </strong>
      </section>
      </div>

      {/* 影响力牌结算实时播报 */}
      {eventBanner && state.phase !== "finished" && (
        <div className={`itb-burst itb-burst-${eventBanner.kind}`} role="status" key={eventBanner.text}>
          <span className="itb-burst-icon" aria-hidden="true">
            {{ deal: "💰", boss: "👑", travel: "✈️", stop: "✋", recruit: "🤝", fail: "💥" }[eventBanner.kind]}
          </span>
          <b>{eventBanner.text}</b>
          {eventBanner.kind === "deal" && (
            <span className="itb-coins" aria-hidden="true">{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ ["--i" as string]: i }} />)}</span>
          )}
        </div>
      )}

      {/* 🎲 掷骰子立体翻滚弹窗 */}
      {diceModal && (
        <div className="itb-fx-mask passive" role="status">
          <div className={`itb-dice-box ${diceModal.rolling ? "rolling" : "landed"}`}>
            <div className={`itb-die-face face-${diceModal.value}`}>
              {Array.from({ length: diceModal.value }).map((_, idx) => (
                <span key={idx} className="itb-pip" />
              ))}
            </div>
            <strong>{diceModal.label}</strong>
          </div>
        </div>
      )}

      {/* 💼 线下桌游仪式感弹窗：「我们来谈谈吧！」 */}
      {dealIntro && state.phase === "negotiation" && (
        <div className="itb-fx-mask passive" role="status">
          <div className="itb-intro-card">
            <span className="itb-intro-kicker">DEAL #{dealIntro.deal} · 谈判开启</span>
            <h2>「我们来谈谈吧！」</h2>
            <p>👑 老板 <b>{dealIntro.bossName}</b> 拍板开局</p>
            <strong className="itb-intro-money">{cashFull(dealIntro.total)}</strong>
            <div className="itb-intro-avatars">
              {dealIntro.families.map(f => (
                <img key={f} src={investorArt(f)} alt={f} />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 全局停止牌高优先响应条 */}
      {state.pending && (
        <section className="itb-pending-banner" role="alert">
          <div>
            <b>
              {state.seats.find(x => x.id === state.pending!.actor)?.name} 打出「
              {state.pending.kind === "boss"
                ? "我是大老板"
                : state.pending.kind === "travel"
                  ? `出差 · ${state.pending.family}`
                  : `雇佣 · ${state.pending.family}`}
              」
            </b>
            <small>
              {snap?.pendingDeadline
                ? `${Math.max(0, Math.ceil((snap.pendingDeadline - nowMs) / 1000))} 秒内没人打停止牌就生效`
                : "等待响应"}
              {" · "}已放行 {state.pending.passes.length}/{state.seats.length - 1}
            </small>
            {snap?.pendingDeadline && (
              <i className="itb-pending-timer" style={{ transform: `scaleX(${Math.max(0, Math.min(1, (snap.pendingDeadline - nowMs) / 3000))})` }} />
            )}
          </div>
          {state.pending.actor !== self.id && !state.pending.passes.includes(self.id) ? (
            <div className="itb-pending-btns">
              {stopCard && (
                <button className="itb-stop-btn" disabled={busy} onClick={() => action({ type: "STOP", cardId: stopCard.id })}>
                  ✋ 停止！
                </button>
              )}
              {stopCard && <button disabled={busy} onClick={() => action({ type: "PASS" })}>不阻止</button>}
            </div>
          ) : (
            <p className="itb-muted">{state.pending.actor === self.id ? "等其他人决定是否打停止牌…" : "你已放行，等待结果…"}</p>
          )}
        </section>
      )}

      <div className="itb-layout">
      <div className="itb-main">
      {state.phase !== "finished" && state.log.length > 0 && (
        <>
        {tip && (
          <div className="itb-tip" role="note">
            <span aria-hidden="true">💡</span>
            <p>{tip.text}</p>
            <button className="itb-mini-btn" onClick={() => dismissTip(tip.id)}>知道了</button>
            <button className="itb-tip-off" onClick={() => dismissTip("off")}>不再提示</button>
          </div>
        )}
        <ol className="itb-feed" aria-label="最新动态">
          {state.log.slice(-2).reverse().map((x, i) => (
            <li key={state.log.length - i} className={i === 0 ? "new" : ""}>{x}</li>
          ))}
        </ol>
        </>
      )}
      {/* ==================== 模式一：掷骰与资源舞台（完整 16 格连续轨道 + 6 家族肖像条） ==================== */}
      {!isNegotiationView && (
        <section className="itb-stage">
          <div className="itb-stage-head">
            <h2>
              {state.phase === "placement"
                ? "选择首笔交易起点"
                : state.phase === "moved"
                  ? `🎲 掷出 ${state.lastRoll} 点 · 落脚第 ${(displayMarker ?? 0) + 1} 格`
                  : "16 格生意轨道（可自由左右滑动）"}
            </h2>
            <button className="itb-mini-btn" onClick={() => state.marker !== null && scrollToSpace(state.marker, true)}>
              回到当前格 · 已成交 {state.closed.length}/15
            </button>
          </div>

          <div className="itb-carousel-wrap">
            <button
              type="button"
              className="itb-nav-arrow left"
              aria-label="向左看上一格"
              onClick={() => carouselRef.current?.scrollBy({ left: -280, behavior: "smooth" })}
            >
              ‹
            </button>
            <div
              className="itb-carousel"
              ref={carouselRef}
              onWheel={e => {
                if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && carouselRef.current) {
                  carouselRef.current.scrollLeft += e.deltaY;
                }
              }}
              onMouseDown={e => {
                if (!carouselRef.current) return;
                dragRef.current = { active: true, startX: e.pageX, scrollLeft: carouselRef.current.scrollLeft };
              }}
              onMouseMove={e => {
                if (!dragRef.current.active || !carouselRef.current) return;
                carouselRef.current.scrollLeft = dragRef.current.scrollLeft - (e.pageX - dragRef.current.startX);
              }}
              onMouseUp={() => { dragRef.current.active = false; }}
              onMouseLeave={() => { dragRef.current.active = false; }}
            >
            {BOARD.map(space => {
              const isCur = displayMarker === space.id;
              const isClosed = state.closed.includes(space.id);
              const forwardStep = forwardStepMap.get(space.id);
              return (
                <article
                  key={space.id}
                  ref={el => { cardRefs.current[space.id] = el; }}
                  className={`itb-deal-card ${isCur ? "current" : "preview"} ${isClosed ? "closed-card" : ""}`}
                >
                  <div className="itb-deal-card-top">
                    {isCur ? (
                      <span className="itb-step-tag now">📍 当前 · 第 {space.id + 1} 格</span>
                    ) : isClosed ? (
                      <span className="itb-step-tag done">✓ 已成交 · 第 {space.id + 1} 格</span>
                    ) : forwardStep ? (
                      <span className="itb-step-tag dice">🎲 +{forwardStep} 点 · 第 {space.id + 1} 格</span>
                    ) : (
                      <span className="itb-step-tag">第 {space.id + 1} 格</span>
                    )}
                    <em>{space.dividends} 份</em>
                  </div>
                  <h3>{cashFull(space.dividends * sharePrice)}</h3>
                  <p className="itb-card-req">{describeSpace(space)}</p>
                  <div className="itb-card-groups">
                    {space.groups.map((g, i) => (
                      <div key={i} className="itb-card-group-row">
                        <small>{g.families.length === 1 ? "必需" : `任选${g.count}`}</small>
                        <div>
                          {g.families.map(f => (
                            <span key={f} className="itb-card-fam-tag">
                              <img src={investorArt(f)} alt="" />
                              <b>{f}</b>
                              <i>{familyOwnerName(f)}</i>
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {state.phase === "placement" && isPlacer && (
                    <button className="itb-primary" disabled={busy} onClick={() => action({ type: "PLACE", space: space.id })}>
                      选这格为起点
                    </button>
                  )}
                </article>
              );
            })}
            </div>
            <button
              type="button"
              className="itb-nav-arrow right"
              aria-label="向右看下一格"
              onClick={() => carouselRef.current?.scrollBy({ left: 280, behavior: "smooth" })}
            >
              ›
            </button>
          </div>

          {/* 中部：6 大家族横排肖像条（一眼看清归属） */}
          <div className="itb-strip-head">
            <h3>六大家族归属</h3>
            <div className="itb-hand-counts">
              {state.seats.map((p, idx) => {
                const rp = snap.players.find(x => x.id === p.id);
                const isTakenOver = !!rp?.bot && !/^🤖|^人机/.test(rp.name);
                const isOffline = !!rp && !rp.bot && rp.connected === false;
                const tappable = !finished && p.id !== self.id && !!rp && !rp.bot;
                return (
                  <span
                    key={p.id}
                    data-testid={`itb-seat-${idx}`}
                    className={(p.id === state.turn ? "active" : "") + (tappable ? " tappable" : "")}
                    onClick={tappable ? () => setAfkTarget(p.id) : undefined}
                  >
                    {p.name} 🃏{p.id === self.id ? p.hand.length : (p.handCount ?? "?")}
                    {isTakenOver && <em className="itb-tag-bot">托管</em>}
                    {isOffline && <em className="itb-tag-off">离线</em>}
                  </span>
                );
              })}
            </div>
            {afkPlayer && (
              <div className="itb-afk-backdrop" onClick={() => setAfkTarget(null)}>
                <div className="itb-afk-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true">
                  <h3>{afkPlayer.name} 好像挂机了？</h3>
                  <p className="itb-afk-desc">{isHost ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
                  <div className="itb-afk-actions">
                    {isHost ? (
                      <button type="button" className="itb-afk-btn-danger" onClick={() => void doAfk({ type: "TAKEOVER", target: afkPlayer.id })}>让人机接替他</button>
                    ) : (
                      <button type="button" className="itb-afk-btn-danger" onClick={() => void doAfk({ type: "VOTE_KICK", target: afkPlayer.id })}>
                        发起投票让人机接替（需要 {voteNeedFor(afkPlayer.id)} 票）
                      </button>
                    )}
                    <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="itb-portrait-strip">
            {FAMILIES.map(f => {
              const owner = state.seats.find(p => p.investors.includes(f));
              const isMine = owner?.id === self.id;
              const isAway = state.traveled.includes(f);
              return (
                <div key={f} className={`itb-portrait-tile ${isMine ? "mine" : ""} ${isAway ? "away" : ""}`}>
                  <img src={investorArt(f)} alt={FAMILY_NAMES[f]} />
                  <span className={`itb-tile-letter itb-${f}`}>{f}</span>
                  {isAway && <span className="itb-away-stamp">✈ 出差</span>}
                  <div className="itb-tile-owner" style={owner ? { background: colorOf(owner.id), color: "#10181a" } : undefined}>{owner ? owner.name : "公共"}</div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* ==================== 模式二：谈判合同桌（槽位点亮 + 一键拍板成交） ==================== */}
      {isNegotiationView && (
        <section className="itb-stage">
          {current && state.phase !== "finished" && (
            <div className="itb-contract">
              <div className="itb-contract-top">
                <span>交易合同 #{state.deal} · 第 {current.id + 1} 格</span>
                {boss && <span className="itb-boss-badge">👑 老板：{boss.name}</span>}
                {snap?.negotiationDeadline && snap.negotiationDeadline - nowMs < 60_000 && (
                  <span className="itb-idle-warn" role="status">
                    {Math.max(0, Math.ceil((snap.negotiationDeadline - nowMs) / 1000))} 秒无操作将自动谈崩
                  </span>
                )}
              </div>
              <div className="itb-contract-amount">
                <h2>{cashFull(total)}</h2>
                <small>{current.investors} 家族 · {current.dividends} 份 × {cashShort(sharePrice)}</small>
              </div>

              {/* 所需家族头像槽位 */}
              <div className="itb-slots">
                {current.groups.map((g, idx) => (
                  <div key={idx} className="itb-slot-group">
                    <small>{g.families.length === 1 ? "必需" : `任选 ${g.count}`}</small>
                    <div className="itb-slot-row">
                      {g.families.map(f => {
                        const isTraveled = state.traveled.includes(f);
                        const acc = acceptedOffers.find(o => o.family === f);
                        return (
                          <div key={f} className={`itb-slot ${acc ? "lit" : ""} ${isTraveled ? "away" : ""}`}>
                            <img src={investorArt(f)} alt={f} />
                            <span className={`itb-slot-letter itb-${f}`}>{f}</span>
                            <div className="itb-slot-meta">
                              <b>{familyOwnerName(f)}</b>
                              <small>
                                {isTraveled
                                  ? "出差中"
                                  : acc
                                    ? acc.owner === state.boss
                                      ? "自带 ✓"
                                      : `${cashShort(acc.ask)} ✓`
                                    : "待谈"}
                              </small>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {state.phase === "end-roll" && (
            <div className="itb-endroll-card">
              <h3>交易 #{state.deal - 1} 已成交 · 终局判定</h3>
              <p>掷出 1–{state.deal - 10} 点则游戏立即结束，否则继续下一回合。</p>
              {isEndRoller ? (
                <button className="itb-primary" disabled={busy} onClick={() => action({ type: "END_ROLL" })}>
                  🎲 掷结束判定骰
                </button>
              ) : (
                <p className="itb-muted">等待刚成交的老板 {state.seats.find(p => p.id === endRollerId)?.name} 掷骰…</p>
              )}
            </div>
          )}

          {state.phase === "negotiation" && (
            <>
              {state.table.length > 0 && (
                <div className="itb-table-strip">
                  <span>桌上成员牌：</span>
                  {state.table.map(t => (
                    <span key={t.card.id} className="itb-table-chip">
                      {showFamily(t.card.family!, "sm")} {state.seats.find(p => p.id === t.owner)?.name}
                    </span>
                  ))}
                </div>
              )}

              {/* 报价与采纳合二为一（彻底消灭复选框） */}
              <div className="itb-offers">
                {state.offers.map(o => {
                  const ownerName = state.seats.find(x => x.id === o.owner)?.name ?? "";
                  const isUsed = selectedOffers.includes(o.id);
                  return (
                    <div className={`itb-offer ${o.accepted ? "accepted" : ""} ${isUsed ? "used" : ""}`} key={o.id}>
                      <img src={investorArt(o.family)} alt="" className="itb-offer-av" />
                      <div className="itb-offer-info">
                        <b>
                          {ownerName} · {FAMILY_NAMES[o.family]}
                        </b>
                        <small>{o.cardId ? "成员牌" : "投资人"}</small>
                      </div>
                      <strong className="itb-offer-ask">{o.owner === state.boss ? "自带" : cashShort(o.ask)}</strong>
                      {o.accepted ? (
                        <em className="itb-ok-tag">{isUsed ? "计入成交 ✓" : "已采纳"}</em>
                      ) : (
                        isBoss && (
                          <button className="itb-accept-btn" disabled={busy} onClick={() => action({ type: "ACCEPT", offerId: o.id })}>
                            采纳
                          </button>
                        )
                      )}
                      {o.owner === self.id && !o.accepted && (
                        <button className="itb-mini-btn" disabled={busy} onClick={() => action({ type: "WITHDRAW", offerId: o.id })}>
                          撤回
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

            </>
          )}

          {/* 终局结算 */}
          {state.phase === "finished" && (
            <div className="itb-finish-card">
              <h2>🏆 最终资产结算</h2>
              <div className="itb-results">
                {[...state.seats]
                  .sort((a, b) => b.cash - a.cash)
                  .map((p, idx) => (
                    <div key={p.id} className={state.winner.includes(p.id) ? "winner" : ""}>
                      <span>
                        <b>#{idx + 1} {p.name}</b>
                        <small>{p.investors.map(f => FAMILY_NAMES[f]).join("、")} · 进账 {p.receipts.length} 笔{p.receipts.length ? `，最大一笔 ${cashShort(Math.max(...p.receipts))}` : ""}</small>
                      </span>
                      <strong>{cashFull(p.cash)}</strong>
                    </div>
                  ))}
              </div>
              {(() => {
                const deals = state.log.filter(x => x.includes("成交："));
                const best = state.seats.flatMap(p => p.receipts.map(v => ({ v, name: p.name }))).sort((a, b) => b.v - a.v)[0];
                return (
                  <div className="itb-finish-stats">
                    <span><b>{deals.length}</b><small>笔成交</small></span>
                    {best && <span><b>{cashShort(best.v)}</b><small>最大单笔进账 · {best.name}</small></span>}
                    <span><b>{state.log.filter(x => x.includes("新的老板")).length}</b><small>次抢老板</small></span>
                    <span><b>{state.log.filter(x => x.includes("停止牌")).length}</b><small>张停止牌</small></span>
                  </div>
                );
              })()}
              {inParty ? (
                <p className="itb-muted">本局结束，回到派对房继续。</p>
              ) : self.id === snap.host ? (
                <button className="itb-primary" disabled={busy} onClick={() => call("itb:rematch", { code, token })}>
                  原班人马 · 再来一局
                </button>
              ) : (
                <p className="itb-muted">等待房主开启下一局，或点击左上角返回大厅。</p>
              )}
            </div>
          )}

          <details className="itb-history">
            <summary>交易动态（最近 {Math.min(state.log.length, 10)} 条）</summary>
            {state.log.slice(-10).reverse().map((x, i) => (
              <p key={i}>{x}</p>
            ))}
          </details>
        </section>
      )}

      {/* ==================== 底部固定拇指操作区 + 手牌抽屉拉手 ==================== */}
      <footer className="itb-dock" ref={dockRef}>
        {state.phase === "turn" && isMyTurn && (
          <div className="itb-dock-actions">
            <button className="itb-primary" disabled={busy || (me?.hand.length ?? 0) > 12} onClick={() => action({ type: "OPEN" })}>
              就在这谈（{cashShort(total)}）
            </button>
            <button className="itb-dice-btn" disabled={busy} onClick={() => action({ type: "ROLL" })}>
              🎲 掷骰子
            </button>
          </div>
        )}

        {state.phase === "moved" && isMyTurn && (
          <div className="itb-dock-actions">
            <button className="itb-primary" disabled={busy || (me?.hand.length ?? 0) > 12} onClick={() => action({ type: "OPEN" })}>
              进入谈判桌
            </button>
            <button disabled={busy} onClick={() => action({ type: "DRAW" })}>
              抽 3 张牌结束
            </button>
          </div>
        )}

              {/* 非老板：报价常驻底部操作区 */}
              {state.phase === "negotiation" && !isBoss && !state.pending && (
                <div className="itb-form itb-dock-offer">
                  {myOfferAssets.length === 0 ? (
                    <p className="itb-muted">你当前没有可用投资人，可点底部手牌打成员牌或影响力牌。</p>
                  ) : (
                    <>
                      <div className="itb-asset-picks">
                        {myOfferAssets.map(a => (
                          <button
                            key={a.key}
                            className={offerKey === a.key ? "active" : ""}
                            onClick={() => setOfferKey(a.key)}
                          >
                            <img src={investorArt(a.family)} alt="" />
                            <span>{a.label}</span>
                            {(() => {
                              const mine = state.offers.find(o => o.owner === self.id && o.family === a.family && (o.cardId ?? "") === (a.cardId ?? ""));
                              return mine ? <em className={`itb-offer-badge ${mine.accepted ? "ok" : ""}`}>{mine.accepted ? "已采纳" : `已报 ${cashShort(mine.ask)}`}</em> : null;
                            })()}
                          </button>
                        ))}
                      </div>
                      <div className="itb-ask-row">
                        <div className="itb-stepper">
                          <button type="button" onClick={() => setAsk(v => Math.max(0, v - 1))}>−</button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max={total}
                            value={ask}
                            onChange={e => setAsk(Math.max(0, Math.min(total, Number(e.target.value) || 0)))}
                          />
                          <button type="button" onClick={() => setAsk(v => Math.min(total, v + 1))}>+</button>
                        </div>
                        <button
                          className={`itb-primary itb-send-offer ${offerSent ? "sent" : ""}`}
                          disabled={busy}
                          onClick={() => {
                            const picked = myOfferAssets.find(a => a.key === offerKey) ?? myOfferAssets[0];
                            if (picked) void action({ type: "OFFER", family: picked.family, ask, cardId: picked.cardId });
                          }}
                        >
                          {(() => {
                            const picked = myOfferAssets.find(a => a.key === offerKey) ?? myOfferAssets[0];
                            const mine = picked && state.offers.find(o => o.owner === self.id && o.family === picked.family && (o.cardId ?? "") === (picked.cardId ?? ""));
                            if (!mine) return `要 ${cashShort(ask)}`;
                            if (mine.accepted) return "已被采纳 ✓";
                            return mine.ask === ask ? `已报 ${cashShort(ask)} ✓` : `改成 ${cashShort(ask)}`;
                          })()}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
        {state.phase === "negotiation" && isBoss && (
          <>
          <p className="itb-dock-hint">{canCloseNow ? `组合已齐：付出 ${cashShort(payOthers)}，你净得 ${cashShort(Math.max(0, total - payOthers))}` : missingText ? `还缺：${missingText}` : "采纳报价后自动组成最省钱的组合"}</p>
          <div className="itb-dock-actions">
            <button
              className="itb-primary"
              disabled={busy || !canCloseNow}
              onClick={() => action({ type: "CLOSE", offerIds: selectedOffers })}
            >
              💰 拍板成交
            </button>
            <button className="itb-fail-btn" disabled={busy} onClick={() => action({ type: "FAIL" })}>
              谈崩
            </button>
          </div>
          </>
        )}

        {/* 常驻手牌拉手条（电脑宽屏手牌在右栏，不需要） */}
        {state.phase !== "finished" && !wide && (
          <button className="itb-hand-bar" onClick={() => setHandOpen(true)}>
            <span className="itb-hand-bar-left">
              🃏 我的手牌 <b>{me?.hand.length ?? 0}</b>
              {playableCount > 0 && <em className="itb-playable-pill">{playableCount} 张可出</em>}
            </span>
            <span className="itb-hand-bar-right">点击展开拍牌 ▲</span>
          </button>
        )}
      </footer>
      </div>
      {wide && (
        <aside className="itb-side">
          <section className="itb-side-board" aria-label="16 格棋盘">
            <h3>棋盘 · 已成交 {state.closed.length}/15</h3>
            <div className="itb-ring">
              {BOARD.map(space => (
                <span
                  key={space.id}
                  className={`itb-ring-cell ${displayMarker === space.id ? "cur" : ""} ${state.closed.includes(space.id) ? "done" : ""}`}
                  title={`第 ${space.id + 1} 格 · ${describeSpace(space)}`}
                  style={{ gridArea: ringArea(space.id) }}
                >
                  <small>{space.id + 1}</small>
                  <b>{state.closed.includes(space.id) ? "✓" : cashShort(space.dividends * sharePrice)}</b>
                </span>
              ))}
              <div className="itb-ring-center">
                <b>第 {Math.min(state.deal, 15)} 笔</b>
                <small>每份 {cashShort(sharePrice)}</small>
              </div>
            </div>
          </section>
          {playersPanel}
          {state.phase !== "finished" && <section className="itb-side-hand">{handPanel()}</section>}
        </aside>
      )}
      </div>

      {/* ==================== 16 格全景地图浮层（随时查看已成交格与当前位置） ==================== */}
      {mapOpen && wide && (() => {
        const reach = state.marker !== null ? nextSixSpaces(state.marker, state.closed) : [];
        const stepOf = (id: number) => reach.find(r => r.space.id === id)?.step;
        const holder = (f: Family) => state.seats.find(p => p.investors.includes(f));
        const focus = BOARD[mapDetailId ?? state.marker ?? 0];
        return (
          <div className="itb-bigmap-mask" onClick={() => setMapOpen(false)}>
            <section className="itb-bigmap" onClick={e => e.stopPropagation()} aria-label="16 格全景棋盘">
              <header>
                <h3>全景棋盘 · 已成交 {state.closed.length}/15</h3>
                <small>虚线框是掷骰能到的格子；鼠标移到格子上看详情</small>
                <button className="itb-mini-btn" onClick={() => setMapOpen(false)}>关闭 ✕</button>
              </header>
              <div className="itb-bigring">
                {BOARD.map(space => {
                  const step = stepOf(space.id);
                  const done = state.closed.includes(space.id);
                  return (
                    <button
                      key={space.id}
                      className={`itb-big-cell ${state.marker === space.id ? "cur" : ""} ${done ? "done" : ""} ${step ? "reach" : ""} ${focus.id === space.id ? "focus" : ""}`}
                      style={{ gridArea: ringArea(space.id) }}
                      onMouseEnter={() => setMapDetailId(space.id)}
                      onFocus={() => setMapDetailId(space.id)}
                      onClick={() => setMapDetailId(space.id)}
                    >
                      <span className="itb-big-top">
                        <small>#{space.id + 1}</small>
                        {state.marker === space.id ? <em>📍 当前</em> : step ? <em>🎲 +{step}</em> : done ? <em>✓ 已成交</em> : null}
                      </span>
                      <b>{cashShort(space.dividends * sharePrice)}</b>
                      <span className="itb-big-fams">
                        {space.groups.flatMap(g => g.families).filter((f, i, a) => a.indexOf(f) === i).map(f => (
                          <i key={f} className={`itb-${f} ${holder(f)?.id === self.id ? "mine" : ""}`}>{f}</i>
                        ))}
                      </span>
                    </button>
                  );
                })}
                <div className="itb-bigring-center">
                  <h4>第 {focus.id + 1} 格 · {cashFull(focus.dividends * sharePrice)}</h4>
                  <p>{focus.dividends} 份 · {state.closed.includes(focus.id) ? "已成交" : state.marker === focus.id ? "标记在这里" : stepOf(focus.id) ? `掷出 ${stepOf(focus.id)} 点可到` : "暂时到不了"}</p>
                  {focus.groups.map((g, gi) => (
                    <div key={gi} className="itb-big-group">
                      <small>{g.families.length === 1 ? "必需" : `${g.families.length} 选 ${g.count}`}</small>
                      <div>
                        {g.families.map(f => {
                          const h = holder(f);
                          return (
                            <span key={f} className={`itb-big-owner ${h?.id === self.id ? "mine" : ""} ${state.traveled.includes(f) ? "away" : ""}`}>
                              <img src={`/assets/im-the-boss/art/investor-${f}.webp`} alt="" />
                              <b>{f} {FAMILY_NAMES[f]}</b>
                              <small>{state.traveled.includes(f) ? "出差中" : h ? (h.id === self.id ? "你" : h.name) : "公共"}</small>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>
        );
      })()}
      {mapOpen && !wide && (() => {
        const reach = state.marker !== null ? nextSixSpaces(state.marker, state.closed) : [];
        const reachIds = reach.map(r => r.space.id);
        const holder = (f: Family) => state.seats.find(p => p.investors.includes(f));
        const order = (id: number) => (state.marker === null ? id : (id - state.marker + 16) % 16);
        const rest = BOARD.filter(sp => sp.id !== state.marker && !reachIds.includes(sp.id) && !state.closed.includes(sp.id)).sort((x, y) => order(x.id) - order(y.id));
        const done = BOARD.filter(sp => state.closed.includes(sp.id));
        const jump = (id: number) => document.getElementById(`itb-pm-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        const owners = (space: (typeof BOARD)[number]) => (
          <div className="itb-pm-groups">
            {space.groups.map((g, gi) => (
              <div key={gi} className="itb-pm-group">
                <small>{g.families.length === 1 ? "必需" : `${g.families.length} 选 ${g.count}`}</small>
                <div>
                  {g.families.map(f => {
                    const h = holder(f);
                    const away = state.traveled.includes(f);
                    return (
                      <span key={f} className={`itb-pm-owner ${h?.id === self.id ? "mine" : ""} ${away ? "away" : ""}`}>
                        <i className={`itb-${f}`}>{f}</i>
                        {away ? "出差" : h ? (h.id === self.id ? "你" : h.name) : "公共"}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        );
        const card = (space: (typeof BOARD)[number], label: string, big: boolean) => (
          <article key={space.id} id={`itb-pm-${space.id}`} className={`itb-pm-card ${big ? "big" : ""}`}>
            <header>
              <em>{label}</em>
              <small>第 {space.id + 1} 格 · {space.dividends} 份</small>
            </header>
            <b className="itb-pm-cash">{cashFull(space.dividends * sharePrice)}</b>
            {owners(space)}
          </article>
        );
        return (
          <div className="itb-drawer-mask" onClick={() => setMapOpen(false)}>
            <section className="itb-drawer itb-pm" onClick={e => e.stopPropagation()}>
              <div className="itb-drawer-head">
                <div>
                  <h3>全景 · 已成交 {state.closed.length}/15</h3>
                  <small>点圆点跳到那一格</small>
                </div>
                <button className="itb-mini-btn" onClick={() => setMapOpen(false)}>关闭 ✕</button>
              </div>
              <div className="itb-pm-dots" role="list">
                {BOARD.map(sp => {
                  const step = reach.find(r => r.space.id === sp.id)?.step;
                  return (
                    <button
                      key={sp.id}
                      role="listitem"
                      aria-label={`第 ${sp.id + 1} 格`}
                      className={`${state.marker === sp.id ? "cur" : ""} ${state.closed.includes(sp.id) ? "done" : ""} ${step ? "reach" : ""}`}
                      onClick={() => jump(sp.id)}
                    >
                      {sp.id + 1}
                    </button>
                  );
                })}
              </div>
              {state.marker !== null && card(BOARD[state.marker], "📍 当前格", true)}
              {reach.length > 0 && <h4 className="itb-pm-title">掷骰能到</h4>}
              {reach.map(r => card(r.space, `🎲 +${r.step} 点`, false))}
              {rest.length > 0 && <h4 className="itb-pm-title">其他未成交</h4>}
              {rest.map(sp => (
                <details key={sp.id} id={`itb-pm-${sp.id}`} className="itb-pm-row">
                  <summary>
                    <span>#{sp.id + 1}</span>
                    <b>{cashShort(sp.dividends * sharePrice)}</b>
                    <small>{describeSpace(sp)}</small>
                  </summary>
                  {owners(sp)}
                </details>
              ))}
              {done.length > 0 && (
                <details className="itb-pm-row done">
                  <summary>已成交 {done.length} 格：{done.map(sp => `#${sp.id + 1}`).join("、")}</summary>
                </details>
              )}
            </section>
          </div>
        );
      })()}

      {/* ==================== 手机：底部弹出手牌抽屉；电脑：右侧常驻 ==================== */}
      {handOpen && !wide && (
        <div className="itb-drawer-mask" onClick={() => setHandOpen(false)}>
          <section className="itb-drawer" onClick={e => e.stopPropagation()}>
            {handPanel()}
          </section>
        </div>
      )}

      {message && (
        <div role="alert" className="itb-toast" onClick={() => setMessage("")}>
          {message} ×
        </div>
      )}
      {liveSock && <SeatReclaimDialog socket={liveSock} game="itb" code={code} />}
    </main>
  );
}
