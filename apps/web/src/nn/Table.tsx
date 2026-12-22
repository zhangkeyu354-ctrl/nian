/** 忍者之夜牌桌：一屏看全。上方座位，中间剪纸灯箱舞台，下方情报和自己的牌。 */
import React, { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { toast, useTurnAlert } from "../feel/index.ts";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import type { useNNRoom } from "./nn-net.ts";
import { HouseCard, NinjaCard, Pic, Shuriken } from "./Art.tsx";
import { NN_EMOTES, type NNSnapshot } from "../../../../packages/shared/src/nn-protocol.ts";
import { CARDS, KIND_NAME, STAGES, WIN_SCORE, cardName, cardText, houseName, type House, type NNView } from "../../../../packages/night-ninja/src/index.ts";
import { LIGHT } from "./fx.ts";
import { STAGE_ART, STAGE_HINT, useDirector, type Direct, type Peek } from "./director.ts";
import { useFlick } from "./useCardDrag.ts";
import { cue } from "./sfx.ts";
import { Final, RoundResult } from "./Result.tsx";

export type Room = ReturnType<typeof useNNRoom>;
const plain = (n: string) => n.replace(/^🤖/, "");
/** 名字大约占几个汉字宽：太长就缩小字号、排成两行，不截断 */
const nameLen = (n: string) => [...n].reduce((a, c) => a + (c.charCodeAt(0) > 0xff ? 1 : 0.6), 0);
const cardLabel = (id: number) => `${cardName(id)}${CARDS[id].n ? " " + CARDS[id].n : ""}`;
const who = (v: NNView, i: number) => (i === v.me ? "你自己" : `${i + 1}号 ${plain(v.players[i].name)}`);

function Timer({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(Date.now());
  const total = useRef<{ key: number | null; sec: number }>({ key: null, sec: 1 });
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now - offset) / 1000));
  if (total.current.key !== deadline) total.current = { key: deadline, sec: Math.max(1, left) };
  const C = 2 * Math.PI * 16, f = Math.min(1, left / total.current.sec), hurry = left <= 8;
  return (
    <div className={"nn-timer" + (hurry ? " hurry" : "")} role="timer" aria-label={`剩余 ${left} 秒`}>
      <svg viewBox="0 0 38 38"><circle cx="19" cy="19" r="16" /><circle className="run" cx="19" cy="19" r="16" strokeDasharray={C} strokeDashoffset={C * (1 - f)} /></svg>
      <b>{left}</b>
    </div>
  );
}

/** 夜路：五个阶段，月亮走到哪一格就是哪个阶段 */
function NightPath({ v }: { v: NNView }) {
  const at = v.phase === "NIGHT" ? v.stage ?? -1 : v.phase === "DRAFT" ? -1 : 5;
  return (
    <ol className="nn-path" aria-label="夜晚阶段">
      {STAGES.map((k, i) => <li key={k} className={i === at ? "now" : i < at ? "done" : ""} style={{ "--c": LIGHT[k] } as React.CSSProperties} aria-current={i === at ? "step" : undefined}><i /><span>{KIND_NAME[k].replace("盲眼", "")}</span></li>)}
    </ol>
  );
}

function Seats({ v, s, room, sel, targets, acting, onTap }: { v: NNView; s: NNSnapshot; room: Room; sel: number[]; targets: number[] | null; acting: number | null; onTap: (i: number) => void }) {
  const wide = matchMedia("(min-width: 900px)").matches;
  return (
    <section className={"nn-seatgrid n" + v.players.length} aria-label="玩家">
      {v.players.map((p, i) => {
        const sp = s.players[i], mine = i === v.me, seen = mine ? undefined : v.seen[i], known = p.house ?? seen;
        const tight = !wide && (!p.alive || p.played.length > 2), len = nameLen(plain(p.name));
        const can = !!targets?.includes(i), picked = sel.includes(i);
        const taken = !!sp?.bot && !/^🤖|^人机/.test(sp.name), off = !!sp && !sp.bot && !sp.connected;
        return (
          <button key={i} type="button" data-seat={i} data-testid={`nn-seat-${i}`} disabled={!!targets && !can}
            className={["nn-seat", mine && "me", !p.alive && "dead", targets && (can ? "can" : "cannot"), picked && "picked", acting === i && "acting", known && "s-" + known.side].filter(Boolean).join(" ")}
            onClick={() => onTap(i)} aria-pressed={can ? picked : undefined}
            aria-label={`${i + 1}号 ${plain(p.name)}${mine ? "（我）" : ""}${p.alive ? "" : "，已阵亡"}${known ? "，" + houseName(known) : ""}，${p.tokenCount} 枚标记`}>
            <span className="nn-side"><span className="nn-no">{i + 1}</span><span className="nn-tok"><Shuriken hidden size={12} />{p.tokenCount}</span></span>
            <span className="nn-who">
              <b className={len > 5.6 ? "long" : len > 4.8 ? "mid" : undefined}>{plain(p.name)}</b>
              <small>
                {!p.alive && <i className="nn-fallen" aria-hidden="true">亡</i>}
                {known ? <em className={(p.house ? "open " : "seen ") + known.side}>{tight ? (known.side === "lotus" ? "莲" : known.side === "crane" ? "鹤" : "浪人") + (known.rank || "") : houseName(known)}</em> : taken ? "托管" : off ? "离线" : mine ? "我" : sp?.bot ? "人机" : ""}
              </small>
            </span>
            {p.played.length > 0 && <span className={"nn-used" + (p.played.length > 1 ? " stack" : "")}>{p.played.map((c) => <img key={c} src={`/assets/night-ninja/${CARDS[c].trick ?? CARDS[c].kind}.webp`} alt={cardLabel(c)} />)}</span>}
            {room.emotes.filter((e) => e.seat === i).slice(-1).map((e) => <span key={e.at} className="nn-emote">{e.emoji}</span>)}
          </button>
        );
      })}
    </section>
  );
}

/** 台面上的牌：本阶段亮出的都在这里，正在结算的那张放大 */
function OnTable({ v, d, active, drag }: { v: NNView; d: Direct; active: number | null; drag?: object }) {
  const kind = v.stage !== null ? STAGES[v.stage] : null;
  const list = v.players.flatMap((p, seat) => p.played.map((card, k) => ({ seat, card, dug: kind === "trickster" && p.played.slice(0, k).some((c) => CARDS[c].trick === "gravedigger") }))).filter((x) => (x.card === active && x.seat === v.pending?.seat) || d.hidden.has(`${x.seat}:${x.card}`) || x.dug || CARDS[x.card].kind === kind).sort((a, b) => CARDS[a.card].n - CARDS[b.card].n);
  if (!list.length) return null;
  const waiting = new Set(v.queue.map((q) => q.card));
  // 一排最多放得下 6 张：掘墓人又掘出牌时，先收起已经结算完的（座位上仍有小图）
  while (list.length > 6) {
    const k = list.findIndex((x) => x.card !== active && !waiting.has(x.card) && !d.hidden.has(`${x.seat}:${x.card}`));
    if (k < 0) break;
    list.splice(k, 1);
  }
  return (
    <div className={"nn-ontable" + (list.length > 3 ? " many" : "")}>
      {list.map(({ seat, card }) => (
        <div key={`${seat}:${card}`} data-table-card={`${seat}:${card}`} className={["nn-tcard", card === active && seat === v.pending?.seat ? "active" : waiting.has(card) || active === null ? "wait" : "spent", d.hidden.has(`${seat}:${card}`) && "hide", !v.players[seat].alive && "lost"].filter(Boolean).join(" ")} {...(card === active && seat === v.pending?.seat ? drag : {})}>
          <NinjaCard id={card} size="sm" showText={false} />
          <span>{seat === v.me ? "你" : `${seat + 1}号`}</span>
        </div>
      ))}
    </div>
  );
}

/** 流派关系：只按自己知道的说 */
function relation(v: NNView, h: House, to: number) {
  if (to === v.me || v.myDoubt || h.side === "ronin" || v.myHouse.side === "ronin") return null;
  return h.side === v.myHouse.side ? "和你同派" : "是敌对流派";
}
function PeekView({ peek, v, onClose }: { peek: Peek; v: NNView; onClose: () => void }) {
  const h = peek.items.find((x) => x.house), c = peek.items.find((x) => x.card !== undefined), t = peek.items.find((x) => x.token);
  const to = peek.items[0].to, side = h?.house?.side;
  return (
    <button type="button" className="nn-peek" data-testid="nn-peek" style={{ "--glow": side ? LIGHT[side] : LIGHT.gold } as React.CSSProperties} onClick={onClose}>
      <span className="nn-peek-rays" />
      <span className="nn-peek-cards">
        {h && <span className="nn-flip"><span className="back"><HouseCard house={null} size="md" /></span><span className="front"><HouseCard house={h.house!} size="md" /></span></span>}
        {c && (c.card !== null ? <span className="nn-flip late"><span className="back"><NinjaCard id={null} size="md" /></span><span className="front"><NinjaCard id={c.card!} size="md" showText={false} /></span></span> : null)}
        {t && !h && <span className="nn-peek-star"><Shuriken value={t.token} size={118} /></span>}
      </span>
      <b>{h ? `${who(v, to)} 是 ${houseName(h.house!)}` : peek.why === "窃贼" ? `到手一枚 ${t?.token} 分的标记` : `${who(v, to)} 有一枚 ${t?.token} 分的标记`}</b>
      <span>{[h && relation(v, h.house!, to), c && (c.card !== null ? `手里还有【${cardLabel(c.card!)}】` : "手里没有没打出的牌了")].filter(Boolean).join("，")}</span>
      <small>点一下收起，情报里随时能再看</small>
    </button>
  );
}

function Flip({ house, delay }: { house: House; delay?: boolean }) {
  return <span className={"nn-flip" + (delay ? " late" : "")}><span className="back"><HouseCard house={null} size="md" /></span><span className="front"><HouseCard house={house} size="md" /></span></span>;
}

interface Ui { sel: number[]; setSel: (x: number[]) => void; cards: number[]; setCards: (x: number[]) => void }
function Prompt({ room, v, d, ui, live }: { room: Room; v: NNView; d: Direct; ui: Ui; live: boolean }) {
  const act = room.act, busy = room.pending || !live, pd = v.pending;
  const { sel, cards, setCards } = ui;
  const [give, setGive] = useState<number | null>(null);
  const [take, setTake] = useState<number | null>(null);
  const draft = v.phase === "DRAFT" && v.picked === null && !!v.offer;
  const decide = v.phase === "NIGHT" && v.deciding && v.playable.length > 0;
  const flick = useFlick((id) => { cue("fly"); void act(draft ? { type: "DRAFT_PICK", card: id } : { type: "DECIDE", cards: [...new Set([...cards, id])] }); }, !busy && (draft || decide));
  const ask = (title: React.ReactNode, sub?: React.ReactNode) => <div className="nn-say"><b>{title}</b>{sub && <span>{sub}</span>}</div>;
  if (!live) return null;

  if (v.phase === "DRAFT") {
    if (!v.offer) return null;
    const next = (v.me + 1) % v.players.length;
    if (v.picked !== null) return <div className="nn-prompt idle"><div className="nn-kept"><NinjaCard id={v.picked} size="md" showText={false} /></div>{ask("已留下这张", <><i className="nn-dots" />等其他人选牌</>)}</div>;
    return (
      <div className="nn-prompt" data-testid="nn-draft">
        {ask(v.draftStep === 1 ? "三张里留一张" : "再留一张", v.draftStep === 1 ? `另外两张传给 ${who(v, next)}` : "剩下那张弃掉")}
        <div className={"nn-offer c" + v.offer.length}>
          {v.offer.map((c, i) => (
            <div key={c} className={"nn-hold" + (cards.includes(c) ? " on" : cards.length ? " off" : "")} style={{ "--i": i } as React.CSSProperties} {...flick.bind(c)}>
              <NinjaCard id={c} size="md" selected={cards.includes(c)} onClick={() => { if (flick.dragged()) return; cue("tap"); setCards([c]); }} />
            </div>
          ))}
        </div>
        <div className="nn-acts"><button className="nn-primary" data-testid="nn-draft-go" disabled={busy || cards.length !== 1} onClick={() => { cue("fly"); void act({ type: "DRAFT_PICK", card: cards[0] }); }}>{cards.length ? `留下 ${cardLabel(cards[0])}` : "点一张牌，或往上一甩"}</button></div>
      </div>
    );
  }
  if (v.phase !== "NIGHT") return null;
  const kind = v.stage !== null && v.stage < 5 ? KIND_NAME[STAGES[v.stage]] : "牌";
  if (decide) {
    const one = v.playable.length === 1, chosen = one ? v.playable : cards;
    return (
      <div className="nn-prompt" data-testid="nn-decide">
        {ask(`要亮出${one ? cardName(v.playable[0]) : kind}吗？`, "大家同时亮牌，现在不亮，本轮就作废")}
        <div className={"nn-offer c" + v.playable.length}>
          {v.playable.map((c, i) => (
            <div key={c} className={"nn-hold" + (!one && cards.includes(c) ? " on" : "")} style={{ "--i": i } as React.CSSProperties} {...flick.bind(c)}>
              <NinjaCard id={c} size="md" selected={!one && cards.includes(c)} onClick={() => { if (flick.dragged() || one) return; cue("tap"); setCards(cards.includes(c) ? cards.filter((x) => x !== c) : [...cards, c]); }} />
            </div>
          ))}
        </div>
        <div className="nn-acts">
          <button className="nn-quiet" data-testid="nn-skip" disabled={busy} onClick={() => act({ type: "DECIDE", cards: [] })}>不亮，作废</button>
          <button className="nn-primary" data-testid="nn-play" disabled={busy || !chosen.length} onClick={() => { cue("fly"); void act({ type: "DECIDE", cards: chosen }); }}>{chosen.length ? `亮出 ${chosen.map(cardLabel).join("、")}` : "先选要亮的牌"}</button>
        </div>
      </div>
    );
  }
  if (!pd) return <div className="nn-prompt idle">{ask(<><i className="nn-dots" />手里有{kind}的人正在决定</>, "同时亮牌，再按数字从小到大结算")}</div>;
  if (!pd.mine) {
    const a = pd as unknown as { type: string; seat: number; card: number; attacker?: number };
    return <div className="nn-prompt idle">{a.type === "REACT" ? ask(<><i className="nn-dots" />{who(v, a.seat)} 被盯上了</>, `${a.attacker === v.me ? "你" : who(v, a.attacker!) + " "}出手，看他有没有反应牌`) : ask(<><i className="nn-dots" />{who(v, a.seat)} 正在行动</>, `【${cardLabel(a.card)}】${cardText(a.card)}`)}</div>;
  }
  const choose = (choice: string, extra: object = {}) => { cue("tap"); void act({ type: "CHOOSE", choice, ...extra }); };
  const two = (no: [string, string], yes: [string, string], opt: { danger?: boolean; off?: boolean; extra?: object } = {}) => (
    <div className="nn-acts">
      <button className="nn-quiet" disabled={busy} onClick={() => choose(no[1])}>{no[0]}</button>
      <button className="nn-primary" data-testid="nn-yes" disabled={busy || opt.off} onClick={() => choose(yes[1], opt.extra)}>{yes[0]}</button>
    </div>
  );
  switch (pd.type) {
    case "TARGET": {
      const c = CARDS[pd.card], need = c.trick === "shapeshifter" ? 2 : 1, kill = c.kind === "blind" || c.trick === "judge";
      const names = sel.map((t) => who(v, t)).join(" 和 ");
      const verb = kill ? `击杀 ${names}` : c.trick === "thief" ? `偷 ${names} 的标记` : c.trick === "merchant" ? `找 ${names} 交易` : `查看 ${names}`;
      return (
        <div className="nn-prompt" data-testid="nn-target">
          {ask(need === 2 ? `选两名玩家（${sel.length}/2）` : "点一个座位，或把牌拖过去", cardText(pd.card))}
          <div className="nn-acts">
            <button className="nn-quiet" disabled={busy} onClick={() => choose("forfeit")}>不发动</button>
            <button className="nn-primary" data-testid="nn-confirm-target" disabled={busy || sel.length !== need} onClick={() => act({ type: "TARGET", target: sel[0], ...(need === 2 ? { target2: sel[1] } : {}) })}>{sel.length === need ? verb : need === 2 && sel.length ? "再选一名" : "还没选人"}</button>
          </div>
        </div>
      );
    }
    case "SHAPESHIFT": {
      const A = v.seen[pd.a] ?? v.myHouse, B = v.seen[pd.b] ?? v.myHouse;
      return (
        <div className="nn-prompt">
          {ask("要秘密交换这两张流派牌吗？", "他们自己不会知道结果")}
          <div className="nn-pair"><figure><Flip house={A} /><figcaption>{who(v, pd.a)}</figcaption></figure><i className="nn-swap" aria-hidden="true" /><figure><Flip house={B} delay /><figcaption>{who(v, pd.b)}</figcaption></figure></div>
          {two(["不换", "keep"], ["秘密交换", "swap"])}
        </div>
      );
    }
    case "TROUBLE": {
      const h = v.seen[pd.target];
      return <div className="nn-prompt"><div className="nn-pair"><figure><Flip house={h} /></figure></div>{ask(`${who(v, pd.target)} 是 ${houseName(h)}`, [relation(v, h, pd.target), "要翻开给所有人看吗？"].filter(Boolean).join("，"))}{two(["替他保密", "keep"], ["当众翻开", "reveal"])}</div>;
    }
    case "SHINOBI": {
      const h = v.seen[pd.target];
      return <div className="nn-prompt"><div className="nn-pair"><figure><Flip house={h} /></figure></div>{ask(`${who(v, pd.target)} 是 ${houseName(h)}`, relation(v, h, pd.target))}{two(["放过他", "spare"], [`击杀 ${who(v, pd.target)}`, "kill"])}</div>;
    }
    case "MERCHANT_LOOK":
      return <div className="nn-prompt">{ask(`看 ${who(v, pd.target)} 的什么？`, "看完可以换 1 枚标记")}{two(["看流派牌", "house"], [pd.targetTokens ? "看 1 枚标记" : "他还没有标记", "token"], { off: !pd.targetTokens })}</div>;
    case "MERCHANT_SWAP":
      return (
        <div className="nn-prompt">
          {ask(`和 ${who(v, pd.target)} 换 1 枚标记？`, pd.seenValue ? `你看到他的第 ${(pd.seenIdx ?? 0) + 1} 枚是 ${pd.seenValue} 分` : "他的标记分值未知")}
          <div className="nn-trade">
            <div><small>你给出</small><p>{v.myTokens.map((t, i) => <button key={i} aria-label={`给出 ${t} 分`} className={give === i ? "on" : ""} onClick={() => { cue("tap"); setGive(i); }}><Shuriken value={t} size={36} /></button>)}</p></div>
            <div><small>拿他的</small><p>{Array.from({ length: pd.targetTokens ?? 0 }, (_, i) => { const known = pd.seenIdx === i && !!pd.seenValue; return <button key={i} aria-label={`拿第 ${i + 1} 枚`} className={take === i ? "on" : ""} onClick={() => { cue("tap"); setTake(i); }}><Shuriken hidden={!known} value={known ? pd.seenValue : undefined} size={36} /></button>; })}</p></div>
          </div>
          {two(["不换", "keep"], [give === null ? "选你给出的" : take === null ? "选你要拿的" : "交换", "swap"], { off: give === null || take === null, extra: { give: give!, take: take! } })}
        </div>
      );
    case "DIG":
      return <div className="nn-prompt">{ask("从弃牌堆拿走一张", "点哪张拿哪张")}<div className={"nn-offer c" + pd.options.length}>{pd.options.map((c, i) => <div key={c} className="nn-hold" style={{ "--i": i } as React.CSSProperties}><NinjaCard id={c} size="md" onClick={() => !busy && choose("pick", { index: i })} /></div>)}</div></div>;
    case "DIG_PLAY": {
      const later = STAGES.indexOf(CARDS[pd.got].kind) > (v.stage ?? 0);
      return <div className="nn-prompt"><div className="nn-offer c1"><div className="nn-hold"><NinjaCard id={pd.got} size="md" /></div></div>{ask(`拿到【${cardLabel(pd.got)}】`, later ? "可以现在打出，也可以留到它的阶段" : "它的阶段已经过了，留着就不能再用")}{two([later ? "留到它的阶段" : "留在手里", "keep"], ["立刻打出", "now"])}</div>;
    }
    case "REACT": {
      const monk = v.hand.find((c) => CARDS[c].kind === "monk"), martyr = v.hand.find((c) => CARDS[c].kind === "martyr");
      const none = monk === undefined && martyr === undefined;
      return (
        <div className="nn-prompt attacked" data-testid="nn-react">
          {ask("你遭到袭击！", `${who(v, pd.attacker)} 的【${cardName(pd.card)}】冲你来了${none ? "，你没有反应牌" : ""}`)}
          <div className="nn-acts stack">
            {monk !== undefined && <button className="nn-react" disabled={busy} onClick={() => choose("monk")}><Pic name="monk" /><b>亮出还施僧</b><span>反杀他，你活下来</span></button>}
            {martyr !== undefined && <button className="nn-react" disabled={busy} onClick={() => choose("martyr")}><Pic name="martyr" /><b>亮出殉道者</b><span>你倒下，得 1 枚标记</span></button>}
            <button className={none ? "nn-primary" : "nn-quiet"} disabled={busy} onClick={() => choose("none")}>{none ? "倒下" : "什么都不亮，倒下"}</button>
          </div>
        </div>
      );
    }
  }
  return null;
}

export function Game({ room, s, v: latest, rules }: { room: Room; s: NNSnapshot; v: NNView; rules: React.ReactNode }) {
  const root = useRef<HTMLElement>(null), layer = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), aim = useRef<SVGSVGElement>(null), top = useRef<HTMLElement>(null);
  const d = useDirector(latest, { root, layer, canvas });
  const v = d.view, pd = v.pending;
  const live = !d.busy && !d.opening && !d.peek;
  const [sel, setSel] = useState<number[]>([]);
  const [cards, setCards] = useState<number[]>([]);
  const [zoom, setZoom] = useState<{ card?: number; house?: House } | null>(null);
  const [sheet, setSheet] = useState<null | "notes" | "log" | "rules" | "more">(null);
  const [emo, setEmo] = useState(false);
  const [afk, setAfk] = useState<number | null>(null);
  const [sound, setSound] = useState(soundOn);
  const [seenLast, setSeenLast] = useState(latest.phase === "FINISHED");
  const pkey = `${v.round}:${v.phase}:${v.stage}:${pd?.type}:${pd?.seat}:${(pd as { card?: number } | null)?.card}:${v.draftStep}`;
  useEffect(() => { setSel([]); setCards([]); }, [pkey]);
  useEffect(() => { if (v.phase !== "FINISHED") setSeenLast(false); }, [v.phase]);

  const need = pd?.mine && pd.type === "TARGET" && CARDS[pd.card].trick === "shapeshifter" ? 2 : 1;
  const targets = live && pd?.mine && pd.type === "TARGET" ? pd.targets ?? [] : null;
  const myAction = live && (!!pd?.mine || (v.deciding && v.playable.length > 0) || (v.phase === "DRAFT" && v.picked === null));
  const { turnFlash } = useTurnAlert(myAction, { bannerRef: top });
  const active = pd && pd.type !== "REACT" && (pd as { card: number }).card >= 0 ? (pd as { card: number }).card : null;
  const over = v.phase === "ROUND_END" || v.phase === "FINISHED";

  const tap = (i: number) => {
    if (targets) {
      if (!targets.includes(i)) return;
      cue("tap");
      setSel((c) => (c.includes(i) ? c.filter((x) => x !== i) : need === 1 ? [i] : [...c, i].slice(-2)));
    } else if (i !== v.me && s.players[i] && !s.players[i].bot && !over) setAfk(i);
  };

  /* 指向线：选中谁就连到谁；拖牌时跟着手指走 */
  const line = (points: { x: number; y: number; hit: boolean }[]) => {
    const svg = aim.current, r = root.current?.getBoundingClientRect(), a = root.current?.querySelector(".nn-tcard.active")?.getBoundingClientRect();
    if (!svg || !r) return;
    svg.innerHTML = !a ? "" : points.map((p) => {
      const x0 = a.left + a.width / 2 - r.left, y0 = a.top - r.top + 6, x = p.x - r.left, y = p.y - r.top;
      return `<path d="M${x0} ${y0} Q${x0} ${(y0 + y) / 2 - 20} ${x} ${y}"/><circle cx="${x}" cy="${y}" r="${p.hit ? 11 : 6}"/>`;
    }).join("");
  };
  const lineTo = (list: number[]) => line(list.map((i) => { const b = root.current!.querySelector(`[data-seat="${i}"]`)!.getBoundingClientRect(); return { x: b.left + b.width * 0.62, y: b.bottom + 3, hit: true }; }));
  useLayoutEffect(() => { lineTo(targets ? sel : []); }, [sel, !!targets, pkey]);
  const seatAt = (x: number, y: number) => targets?.find((i) => { const b = root.current?.querySelector(`[data-seat="${i}"]`)?.getBoundingClientRect(); return b && x >= b.left - 4 && x <= b.right + 4 && y >= b.top - 4 && y <= b.bottom + 4; });
  const dragging = useRef(false);
  const drag = targets && !room.pending ? {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); cue("lift"); },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!dragging.current) return;
      const hit = seatAt(e.clientX, e.clientY);
      root.current?.querySelectorAll(".nn-seat.hover").forEach((n) => n.classList.remove("hover"));
      if (hit !== undefined) root.current?.querySelector(`[data-seat="${hit}"]`)?.classList.add("hover");
      line([{ x: e.clientX, y: e.clientY, hit: hit !== undefined }]);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      if (!dragging.current) return;
      dragging.current = false;
      root.current?.querySelectorAll(".nn-seat.hover").forEach((n) => n.classList.remove("hover"));
      const hit = seatAt(e.clientX, e.clientY);
      if (hit === undefined) return lineTo(sel);
      cue("tap");
      if (need === 1) { setSel([hit]); void room.act({ type: "TARGET", target: hit }); }
      else setSel((c) => (c.includes(hit) ? c : [...c, hit].slice(-2)));
    },
    onPointerCancel: () => { dragging.current = false; lineTo(sel); },
  } : undefined;

  const stage = v.stage !== null && v.stage < 5 ? STAGES[v.stage] : null;
  const scene = stage ? STAGE_ART[stage] : null;
  const amb = LIGHT[over ? (v.result?.winner === "lotus" || v.result?.winner === "crane" ? v.result.winner : "ronin") : stage ?? "dusk"];
  const intel = v.notes.filter((n) => n.round === v.round && !/^第 \d+ 轮：/.test(n.text)).reverse();
  const isHost = s.hostId === s.mySeat, vote = s.vote ?? null;
  const afkP = afk !== null && !over ? s.players[afk] : null;
  const others = (seat: number) => s.players.filter((p, i) => !p.bot && i !== seat).length;
  const doAfk = (a: Parameters<Room["act"]>[0]) => { void room.act(a); setAfk(null); };
  const inHand = v.hand.filter((c) => !(live && v.playable.includes(c)));
  const sum = v.myTokens.reduce((a, b) => a + b, 0);
  const dug = pd?.mine && pd.type === "DIG_PLAY";

  return (
    <main ref={root} onDragStart={(e) => e.preventDefault()} onScroll={(e) => { if (e.target === e.currentTarget) e.currentTarget.scrollTop = 0; }} className={"nn-app nn-table" + (over ? " over" : "") + (pd?.mine && pd.type === "REACT" && live ? " danger" : "") + (!v.players[v.me].alive && !over ? " fallen" : "")} style={{ "--amb": amb } as React.CSSProperties}>
      <header ref={top} className={"nn-bar" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="nn-back" href="/" aria-label="返回大厅">‹</a>
        <b className="nn-round">第{v.round}轮</b>
        <NightPath v={v} />
        {v.phase !== "FINISHED" && <Timer deadline={s.deadline} offset={room.offset.current} />}
        <button type="button" className="nn-menu" onClick={() => setSheet("more")}>菜单</button>
      </header>
      {vote && (
        <div className="nn-afk-vote" role="status">
          {vote.target === v.me ? <><span>大家觉得你可能挂机了…</span><button type="button" className="nn-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_NO" })}>我还在！</button></> : (
            <><span>{s.players[vote.by]?.name ?? ""} 发起投票：让人机接替 {s.players[vote.target]?.name ?? ""}（{vote.yes.length}/{vote.need}）</span>
              <div className="nn-afk-vote-acts">
                {vote.by === v.me ? <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>撤回</button> : vote.yes.includes(v.me) ? <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>改为不同意</button> : <button type="button" className="nn-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>}
              </div></>
          )}
        </div>
      )}

      {over ? (
        <section className="nn-over" data-testid="nn-action">
          {v.phase === "FINISHED" && seenLast ? <Final room={room} v={v} /> : <RoundResult key={v.round} room={room} v={v} onFinal={() => setSeenLast(true)} />}
        </section>
      ) : (
        <>
          <Seats v={v} s={s} room={room} sel={sel} targets={targets} acting={pd?.seat ?? null} onTap={tap} />
          <section className={"nn-arena" + (myAction ? " mine" : "") + (v.phase === "DRAFT" ? " draft" : "")} data-arena data-testid="nn-action">
            <div className="nn-backdrop" aria-hidden="true">{scene ? <img src={`/assets/night-ninja/${scene}.webp`} alt="" /> : <img src="/assets/night-ninja/house-back.webp" alt="" />}</div>
            <div className="nn-motes" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} />)}</div>
            <div className="nn-stagehead">
              <b>{stage ? KIND_NAME[stage] : v.phase === "DRAFT" ? "黄昏轮抽" : "入夜"}</b>
              <span>{stage ? STAGE_HINT[stage] : v.phase === "DRAFT" ? `第 ${v.draftStep} 次，共 2 次` : ""}</span>
            </div>
            {v.phase === "NIGHT" && !(live && pd?.mine && !["TARGET", "MERCHANT_LOOK"].includes(pd.type)) && <OnTable v={v} d={d} active={active} drag={drag} />}
            {!d.opening && <Prompt room={room} v={v} d={d} ui={{ sel, setSel, cards, setCards }} live={live} key={dug ? "dug" : pkey} />}
            {d.opening && <div className="nn-opening" style={{ "--glow": LIGHT[d.opening.side] } as React.CSSProperties}><span className="nn-peek-rays" /><Flip house={d.opening} /><b>你是 {houseName(d.opening)}</b><small>{d.opening.side === "ronin" ? "谁都不帮，活着就能得分" : `和${d.opening.side === "lotus" ? "莲花" : "仙鹤"}派一起赢，数字越小越重要`}</small></div>}
          </section>
          <button type="button" className="nn-intel" aria-label="我的情报，点开看全部" onClick={() => setSheet("notes")}>
            <b>我的情报</b>
            {intel.length ? <ul>{intel.map((n, i) => <li key={intel.length - i} className={i === 0 ? "new" : ""}>{n.text.replace(/🤖/g, "")}</li>)}</ul> : <span>本轮还没有。只有你自己看得到这里</span>}
          </button>
        </>
      )}
      {room.error && <p className="nn-error" role="alert">{room.error}</p>}

      {!over && (
        <footer className="nn-tray" data-tray aria-label="我的牌">
          <button type="button" className="nn-tray-house" onClick={() => setZoom({ house: v.myHouse })} aria-label={`我的流派：${houseName(v.myHouse)}，点开放大`}>
            <HouseCard house={d.opening ? null : v.myHouse} size="sm" stale={v.myDoubt} />
          </button>
          <div className="nn-tray-hand">
            {inHand.map((c) => { const k = STAGES.indexOf(CARDS[c].kind), gone = v.phase === "NIGHT" && k >= 0 && v.stage !== null && k < v.stage; return <NinjaCard key={c} id={c} size="sm" showText={false} dim={gone} onClick={() => setZoom({ card: c })} />; })}
            {!inHand.length && <span className="nn-empty">{v.phase === "DRAFT" ? "留下的牌会放在这里" : "没有别的牌了"}</span>}
          </div>
          <div className="nn-tray-side">
            <span className="nn-score" title="我的荣誉标记"><Shuriken hidden size={20} /><b>{sum}</b><small>/{WIN_SCORE}分</small></span>
            <button type="button" className="nn-emo" aria-expanded={emo} onClick={() => setEmo(!emo)}>表情</button>
          </div>
          {emo && <div className="nn-emopop">{NN_EMOTES.map((e) => <button key={e} type="button" aria-label={"发表情 " + e} onClick={() => { room.emote(e); setEmo(false); }}>{e}</button>)}</div>}
        </footer>
      )}

      <svg ref={aim} className={"nn-aim" + (pd?.mine && pd.type === "TARGET" && (CARDS[pd.card].kind === "blind" || CARDS[pd.card].trick === "judge") ? " kill" : "")} aria-hidden="true" />
      <canvas ref={canvas} className="nn-canvas" aria-hidden="true" />
      <div ref={layer} className="nn-layer" aria-live="polite" />
      {d.peek && <PeekView key={d.peek.id} peek={d.peek} v={v} onClose={d.closePeek} />}
      {zoom && <button type="button" className="nn-modal" onClick={() => setZoom(null)} aria-label="关闭大图"><span>{zoom.card !== undefined ? <NinjaCard id={zoom.card} size="lg" /> : <HouseCard house={zoom.house ?? null} size="lg" stale={v.myDoubt} />}<small>点任意处关闭</small></span></button>}
      {afkP && !afkP.bot && (
        <div className="nn-afk-backdrop" onClick={() => setAfk(null)}>
          <div className="nn-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{afkP.name} 好像挂机了？</h3>
            <p className="nn-afk-desc">{isHost ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
            <div className="nn-afk-actions">
              {isHost ? <button type="button" className="nn-afk-btn-danger" onClick={() => doAfk({ type: "TAKEOVER", seat: afkP.seat })}>让人机接替他</button> : <button type="button" className="nn-afk-btn-danger" onClick={() => doAfk({ type: "VOTE_KICK", seat: afkP.seat })}>发起投票让人机接替（需要 {Math.max(1, Math.floor(others(afkP.seat) / 2) + 1)} 票）</button>}
              <button type="button" onClick={() => setAfk(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {/* 菜单常驻在页面里，「暂离 / 解散房间」会放进来 */}
      <div className={"nn-sheet-mask" + (sheet ? "" : " shut")} onClick={() => setSheet(null)} aria-hidden={!sheet}>
        <section className="nn-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="菜单">
          <div className="nn-tabs">
            {([["notes", "我的情报"], ["log", "公开记录"], ["rules", "规则"], ["more", "设置"]] as const).map(([k, t]) => <button key={k} type="button" className={sheet === k ? "on" : ""} onClick={() => setSheet(k)}>{t}</button>)}
          </div>
          {sheet === "notes" && <ul className="nn-log">{[...latest.notes].reverse().map((n, i) => <li key={i} className="note"><small>第{n.round}轮</small>{n.text.replace(/🤖/g, "")}</li>)}</ul>}
          {sheet === "log" && <ul className="nn-log">{[...v.log].reverse().map((l, i) => <li key={i} className={l.kind ?? ""}><small>第{l.round}轮</small>{l.text.replace(/🤖/g, "")}</li>)}</ul>}
          {sheet === "rules" && <div className="nn-log">{rules}</div>}
          <div className="nn-more" hidden={sheet !== "more"}>
            <p><span>房间号</span><b>{s.code}</b></p>
            <p><span>标记袋还剩</span><b>{v.bagCount} 枚</b></p>
            <button type="button" className="nn-quiet" onClick={() => { const on = !sound; setSoundOn(on); setSound(on); if (on) cue("coin"); toast(on ? "声音已打开" : "声音已关闭"); }}>{sound ? "关闭声音" : "打开声音"}</button>
            <div className="nn-room-actions" />
          </div>
          <button type="button" className="nn-quiet nn-sheet-close" onClick={() => setSheet(null)}>回到牌桌</button>
        </section>
      </div>
    </main>
  );
}
