import { useEffect, useMemo, useRef, useState } from "react";
import { canTip, sharers, startMoney, type LCView } from "../../../../packages/la-cuenta/src/index.ts";
import type { LCRoomSnapshot } from "../../../../packages/shared/src/lc-protocol.ts";
import * as fx from "./fx.ts";
import { Bust, SHOPS, shopOf, type Mood } from "./Faces.tsx";
import { artName, euro, signed } from "./cards.tsx";
import { billLines } from "./model.ts";
import { lcSound } from "./sfx.ts";
import type { Send } from "./Table.tsx";
import { useRoll } from "./Table.tsx";

/** 和服务器的 printMs 同一个算法：小票打印多久 */
const printMs = (n: number) => Math.min(2200, 500 + n * 90);

/**
 * 结账这场戏：小票打印 → 加小费 → 分账 → 盖章付钱 → 整理手牌。
 * 阶段由服务器推进，这里只管把每一步演清楚；点一下小票可以跳过打印。
 */
export function BillScene({ v, me, faces, name, deadline, now, busy, send, instant, onSort, onResult }: {
  v: LCView; me: number; faces: number[]; name: (i: number) => string; deadline: LCRoomSnapshot["deadline"]; now: number; busy: boolean; send: Send; instant: boolean; onSort: () => void; onResult: () => void;
}) {
  const b = v.bill!, payer = name(b.payer);
  const lines = useMemo(() => billLines(v.table.placed, v.table.bottles), []);
  const [printed, setPrinted] = useState(instant);
  const [paid, setPaid] = useState(instant && !!b.mode);
  const [done, setDone] = useState(false);
  const [target, setTarget] = useState(false);
  // 亮出分账牌后又开一次小费，之前点过「不加了」不算数
  useEffect(() => { if (b.plan) setDone(false); }, [b.plan?.mode]);
  // 这一顿吃过的东西摆在桌上：同一样只摆一份，太多就留最后上的几样
  const spread = useMemo(() => [...new Set(v.table.placed.filter((p) => p.card.k === "dish" || p.card.k === "wine" || p.card.k === "coffee" || p.card.k === "cake" || p.card.k === "burnt").map((p) => artName(p.card)))].slice(-7), []);
  const purse = startMoney(v.players.length, v.rules.short);
  const paper = useRef<HTMLDivElement>(null), root = useRef<HTMLElement>(null);
  const box = (q: string) => { const r = root.current?.querySelector(q)?.getBoundingClientRect(); return r?.width ? r : null; };
  const torn = !!b.mode && b.mode !== "all" && printed;
  const step = printMs(v.table.placed.length) / Math.max(1, lines.length + 2);
  useEffect(() => {
    if (instant) return;
    lcSound("bell");
    const a = setTimeout(() => lcSound("print"), 260), c = setTimeout(() => setPrinted(true), printMs(v.table.placed.length));
    return () => { clearTimeout(a); clearTimeout(c); };
  }, []);
  useEffect(() => { const el = paper.current; if (el) el.scrollTop = el.scrollHeight; const r = root.current?.querySelector(".r .lc-paper-roll"); if (r) r.scrollTop = r.scrollHeight; }, [printed, b.tips.length, torn]);
  // 牌桌上没烧完的火别飘到小票上；离开时也收干净
  useEffect(() => { fx.clearFx(); return fx.clearFx; }, []);
  const [tipper, setTipper] = useState<number | null>(null);
  useEffect(() => { if (tipper === null) return; const t = setTimeout(() => setTipper(null), 700); return () => clearTimeout(t); }, [tipper, b.tips.length]);
  const tips = useRef(b.tips.length);
  useEffect(() => { if (b.tips.length > tips.current) {
      const to = box(".l .lc-sum b"), by = b.tips.at(-1)!.by, w = window.innerWidth;
      const from = (by === me && box('[data-testid="lc-tip"]')) || box(`[data-crowd="${by}"]`) || { left: w * (0.15 + 0.7 * (by / Math.max(1, v.players.length - 1))) - 20, top: window.innerHeight - 40, width: 40, height: 30 };
      lcSound("coin");
      setTipper(by);
      if (to) fx.coins(from, to, 5, (last) => { if (last) lcSound("coin"); });
    } tips.current = b.tips.length; }, [b.tips.length]);
  // 打印完、方案定了才盖章
  useEffect(() => {
    if (!b.mode || !printed || paid) return;
    if (b.mode !== "all") { lcSound("tear"); const r = box(".lc-receipt"); if (r) fx.shreds(r); }
    const t = setTimeout(() => { setPaid(true); lcSound("stamp"); }, b.mode === "all" ? 350 : 900);
    return () => clearTimeout(t);
  }, [b.mode, printed]);
  // 章落下的那一刻扬灰，付钱的人把硬币一枚枚送到小票上
  useEffect(() => {
    if (!paid || instant) return;
    const a = setTimeout(() => { const r = box(".lc-stamp"); if (r) fx.puff(r, 16); lcSound("slip"); }, 130);
    const d = setTimeout(() => lcSound(b.total > 0 ? "register" : "cheers"), 1050), e = setTimeout(() => { if (b.total > 0 && v.phase !== "FINISHED") lcSound("cheers"); }, 1700);
    if (b.total <= 0) { const r = box(".lc-receipt"); if (r) fx.confetti(r, 40, 0.9); }
    const c = setTimeout(() => {
      const to = box(".l .lc-sum b"), from = [...(root.current?.querySelectorAll(".lc-shares li") ?? [])];
      if (to && b.total > 0) from.forEach((el) => fx.coins(el.getBoundingClientRect(), to, from.length > 3 ? 2 : from.length > 1 ? 4 : 7, (last) => { if (last && el === from.at(-1)) lcSound("coin"); }));
    }, 480);
    return () => [a, c, d, e].forEach(clearTimeout);
  }, [paid]);
  const mine = b.payer === me, over = v.phase === "FINISHED", broke = v.players.map((p, i) => (p.money <= 0 ? i : -1)).filter((i) => i >= 0);
  const [bust, setBust] = useState(instant && over);
  useEffect(() => { if (!paid || !over) return; const t = setTimeout(() => { setBust(true); lcSound("bust"); }, instant ? 0 : 1300); return () => clearTimeout(t); }, [paid, over]);
  useEffect(() => {
    if (!bust) return;
    const t = setTimeout(onResult, 4200), c = setTimeout(() => { const r = box(".lc-bust svg"); if (r) fx.spill(r); }, 420);
    return () => { clearTimeout(t); clearTimeout(c); };
  }, [bust]);

  useEffect(() => { if (printed && !instant && b.total > 0) lcSound("tick"); }, [printed]);
  // 大账单砸下来，整个画面跟着一震
  useEffect(() => {
    if (!printed || instant || b.total < 150 || fx.quiet()) return;
    const m = b.total >= 300 ? 9 : 5;
    root.current?.animate([0, m, -m * 0.7, m * 0.4, -m * 0.2, 0].map((y, i) => ({ transform: `translate(${i % 2 ? 2 : -2}px,${y}px)` })).concat({ transform: "none" }), { duration: 420, easing: "ease-out" });
    lcSound("slam");
    const r = box(".l .lc-sum b"); if (r) fx.sparkle(r, b.total >= 300 ? 26 : 14);
  }, [printed]);
  const payerMood: Mood = !printed ? (b.forced ? "worry" : "happy") : v.players[b.payer].money <= 0 && paid ? "broke" : b.total <= 0 ? "happy" : b.total >= 150 ? "shock" : b.forced ? "worry" : "calm";
  const half = v.hand.some((c) => c.k === "half"), split = v.hand.some((c) => c.k === "split"), pals = sharers(v, b.payer);
  // 看热闹的人：没自己的事就乐，被拉来付钱就傻眼
  const crowdMood = (i: number): Mood => {
    const share = b.pays.find((p) => p.seat === i);
    if (share && b.mode) return share.left <= 0 ? "broke" : share.amount >= 100 ? "shock" : share.amount ? "worry" : "happy";
    if (b.plan && !b.mode) return b.plan.target === i || (b.plan.mode === "split" && pals.includes(i)) ? "shock" : "happy";
    return v.phase === "SPLIT" && pals.includes(i) ? "worry" : printed ? "happy" : "calm";
  };
  // 付完钱有一位客人搭句话；挑靠中间坐的，气泡不会伸出屏幕
  const others = v.players.map((_, i) => i).filter((i) => i !== b.payer), middle = (others.length - 1) / 2;
  const talkers = others.filter((i) => !v.players[i].wc && i !== me).sort((x, y) => Math.abs(others.indexOf(x) - middle) - Math.abs(others.indexOf(y) - middle)).slice(0, 3);
  const talker = talkers.length ? talkers[v.round % talkers.length] : null;
  const share = b.pays.find((p) => p.seat === talker);
  const line = tipper !== null ? "加小费！" : !paid || v.phase === "FINISHED" ? "" : b.total <= 0 ? "白吃一顿！" : share?.amount ? "怎么还有我？" : b.total >= 300 ? "这么贵！" : ["谢谢请客！", "吃得真饱", "下顿还找你"][v.round % 3];
  const speaker = tipper ?? talker;
  const total = useRoll(printed ? b.total : 0, 0, 320);
  const tipCards = v.hand.filter((c) => c.k === "tip").length;
  const tipping = v.phase === "TIPS" && printed && canTip(v, me) && tipCards > 0 && !b.doneByMe && !done;
  const tipWindow = v.phase === "TIPS" && deadline?.kind === "TIPS" ? Math.max(0, Math.min(1, (deadline.at - now) / 10_000)) : null;
  const left = deadline ? Math.max(0, Math.ceil((deadline.at - now) / 1000)) : 0;
  const each = Math.ceil(Math.max(0, b.total) / (pals.length + 1));

  const plan = !b.plan ? "" : b.plan.mode === "split" ? `全桌平摊，每人 ${each}` : `${mine ? "你" : payer}找${b.plan.target === me ? "你" : name(b.plan.target!)}一人一半`;
  const say = !printed ? "" : v.phase === "TIPS" && b.plan
    ? tipping ? `${plan}。加一张小费多 ${b.tipEach}` : `${plan}，还能加小费`
    : v.phase === "TIPS"
    ? mine ? "大家在想要不要给你加小费" : tipping ? `你有 ${tipCards} 张小费，加一张多 ${b.tipEach}` : !canTip(v, me) ? "你在厕所，听着外面热闹" : "可以往账单里加小费"
    : v.phase === "SPLIT" ? mine ? target ? "找谁一起付？" : "你有能分账的牌，用不用？" : `${payer}在翻找分账的牌`
    : !paid ? b.mode === "half" ? "一人一半" : b.mode === "split" ? `全桌平摊，每人 ${each}` : ""
    : b.total < 0 ? "折扣比菜还多，这顿不要钱" : b.total === 0 ? "加起来正好是 0，这顿不要钱" : over ? "" : b.reward ? mine ? v.players[me].limit < 10 ? "可以换掉不想要的牌，手牌上限再加 1 张" : "可以换掉不想要的牌，手牌上限已经到 10 张" : `${payer}在换手牌` : mine ? "牌数没够，手牌全部换新" : `${payer}的手牌要全部换掉`;

  return (
    <section className={"lc-scene" + (instant ? " instant" : "") + (bust ? " bust" : "")} data-testid="lc-scene" ref={root} aria-label="结账">
      <div className="lc-lamps" aria-hidden="true"><Lamp /><Lamp /></div>
      <header className="lc-caller">
        <Bust who={faces[b.payer]} mood={payerMood} />
        <h2 className="lc-scene-title"><span><i className="lc-bell" aria-hidden="true" />{b.forced ? "没牌了，我请" : "我买单！"}</span><small><b>{payer}</b>{b.forced ? "没牌可出，只好买单" : "喊了买单"}</small></h2>
      </header>
      <div className={"lc-receipt" + (torn ? " torn" : "") + (paid ? " paid" : "")} onClick={() => setPrinted(true)}>
        {(torn ? ["l", "r"] : ["l"]).map((side) => (
          <div key={side} className={"lc-slip-paper " + side} aria-hidden={side === "r"}>
            <div className={"lc-paper-roll" + (printed ? " full" : "")} ref={side === "l" ? paper : undefined}>
              <div className="lc-receipt-head"><b>{SHOPS[shopOf(v.round)].name}</b><small>第 {v.round} 家店，{v.players.length} 位客人</small></div>
              {lines.map((l, i) => <p key={i} className={l.amount < 0 ? "off" : ""} style={{ animationDelay: (i + 1) * step + "ms" }}><img src={`/assets/lc/${l.art}.webp`} alt="" /><span>{l.name}</span><i aria-hidden="true" /><span>{signed(l.amount)}</span></p>)}
              {!lines.length && <p><span>什么都没点</span><span>0</span></p>}
              {b.tips.map((t, i) => <p key={"t" + i} className="tip"><img src="/assets/lc/tip.webp" alt="" /><span>小费，{name(t.by)}</span><i aria-hidden="true" /><span>{t.amount}</span></p>)}
            </div>
            <p className={"lc-sum" + (printed ? " on" : "")} key={b.total}><span>合计</span><b data-testid={side === "l" ? "lc-bill-total" : undefined}>{euro(total)}</b></p>
          </div>
        ))}
        {paid && !!b.mode && <span className="lc-stamp">{b.total <= 0 ? "免单" : "已付清"}</span>}
      </div>

      <div className="lc-after">
        {paid && b.pays.length > 0 && <ul className={"lc-shares n" + Math.min(8, b.pays.length)}>{b.pays.map((p, i) => <li key={p.seat} style={{ animationDelay: i * 90 + "ms" }}>{b.pays.length > 1 && <Bust who={faces[p.seat]} mood={p.left <= 0 ? "broke" : p.amount >= 120 ? "shock" : p.amount ? "worry" : "happy"} />}<b>{name(p.seat)}</b><span className="lc-minus">{p.amount ? "−" + p.amount : 0}</span><i className="lc-purse" aria-hidden="true"><i style={{ "--from": Math.min(1, (p.left + p.amount) / purse), "--to": Math.min(1, p.left / purse) } as React.CSSProperties} /></i><span className="lc-left">剩 <Left from={p.left + p.amount} to={p.left} /></span></li>)}</ul>}
        {say && !bust && <p className="lc-say">{say}</p>}
        {tipWindow !== null && printed && <i className="lc-timer" aria-hidden="true"><i style={{ transform: `scaleX(${tipWindow})` }} /></i>}
        {bust && <div className="lc-bust"><svg viewBox="0 0 120 70" aria-hidden="true"><path d="M18 18q42-14 84 0l-6 34q-36 10-72 0z" fill="#8c5230" stroke="#2b1a14" strokeWidth="3" /><path d="M20 24q40 12 80 0" fill="none" stroke="#2b1a14" strokeWidth="3" /><path d="M36 52q-4 12 6 14M80 52q6 10-4 15" fill="none" stroke="#d9b99a" strokeWidth="5" strokeLinecap="round" /></svg><b>{broke.map(name).join("、")}的钱花光了</b><span>今晚就到这儿</span></div>}
        {!bust && !target && v.players.length > 1 && <ul className={"lc-crowd n" + (v.players.length - 1)} aria-hidden="true">{v.players.map((p, i) => i === b.payer ? null : (
          <li key={i} data-crowd={i} className={(p.wc ? "wc" : "") + (tipper === i ? " tipping" : "") + (paid && !b.pays.some((p) => p.seat === i && p.amount > 0) ? " cheer" : "")}>{line && speaker === i && <q key={line}>{line}</q>}{p.wc ? <em>厕所</em> : <Bust who={faces[i]} mood={crowdMood(i)} />}<span>{name(i)}</span></li>))}</ul>}
        {!bust && !target && spread.length > 0 && <div className="lc-spread" aria-hidden="true">{spread.map((a, i) => <img key={a} src={`/assets/lc/${a}.webp`} alt="" className={a} style={{ animationDelay: 0.25 + i * 0.05 + "s" }} />)}</div>}
        <div className="lc-choices">
          {tipping && <><button type="button" className="lc-btn big" data-testid="lc-tip-no" onClick={() => { setDone(true); void send({ type: "TIP_DONE" }); }}>不加了</button><button type="button" className="lc-btn big gold" data-testid="lc-tip" disabled={busy} onClick={() => void send({ type: "TIP" })}>加小费 +{b.tipEach}</button></>}
          {v.phase === "SPLIT" && mine && printed && !target && <>
            <button type="button" className="lc-btn big" data-testid="lc-pay-all" disabled={busy} onClick={() => void send({ type: "PAY", mode: "all" })}>自己全付<small>{b.total}</small></button>
            {half && <button type="button" className="lc-btn big gold" data-testid="lc-pay-half" onClick={() => setTarget(true)}>一人一半<small>每人约 {Math.ceil(b.total / 2)}</small></button>}
            {split && <button type="button" className="lc-btn big gold" data-testid="lc-pay-split" disabled={busy} onClick={() => void send({ type: "PAY", mode: "split" })}>全桌平摊<small>{pals.length + 1} 个人，每人 {each}</small></button>}
          </>}
          {v.phase === "SPLIT" && mine && target && <>{pals.map((i) => <button type="button" key={i} className="lc-btn pal" data-testid={"lc-pal-" + i} disabled={busy} onClick={() => void send({ type: "PAY", mode: "half", target: i }).then((ok) => { if (ok) setTarget(false); })}><Bust who={faces[i]} mood={v.players[i].money <= 300 ? "worry" : "calm"} /><span>{v.players[i].name}<small>还有 {v.players[i].money}</small></span></button>)}<button type="button" className="lc-btn" onClick={() => setTarget(false)}>返回</button></>}
          {v.phase === "CLEANUP" && mine && paid && (b.reward ? <button type="button" className="lc-btn big gold" data-testid="lc-sort" onClick={onSort}>整理手牌</button>
            : <button type="button" className="lc-btn big gold" data-testid="lc-next" disabled={busy} onClick={() => void send({ type: "CLEANUP" })}>去下一家<small>{left} 秒后自动</small></button>)}
          {bust && <button type="button" className="lc-btn big gold" data-testid="lc-see-result" onClick={onResult}>看看谁赢了</button>}
        </div>
      </div>
    </section>
  );
}
function Lamp() {
  return <svg viewBox="0 0 60 96" stroke="#2b1510" strokeWidth="2.5" strokeLinejoin="round"><path d="M30 0v50" /><circle cx="30" cy="78" r="8" fill="#fff3c4" /><path d="M8 76Q10 50 30 50t22 26z" fill="var(--stripe)" /><path d="M16 70q2-12 11-14" fill="none" stroke="#fff6" strokeWidth="3" strokeLinecap="round" /></svg>;
}
function Left({ from, to }: { from: number; to: number }) {
  const [value, set] = useState(from);
  useEffect(() => { const t = setTimeout(() => set(to), 350); return () => clearTimeout(t); }, []);
  return <>{useRoll(value, 0, 700)}</>;
}
