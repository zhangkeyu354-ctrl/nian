import { useEffect, useRef, useState, type CSSProperties } from "react";
import { WE_ROLE_NAMES, WE_TABLE, WE_TOKEN_NAMES, type WeOutcome, type WeSnapshot } from "../../../../packages/werewords/src/protocol.ts";
import { Hills, RoleArt } from "./Art.tsx";
import type { Net } from "./net.ts";
import { cue } from "./sfx.ts";

const WHY: Record<WeOutcome["reason"], string> = {
  found: "狼人认出了知道词的人", hidden: "词猜中了，狼人也没认出先知", caught: "投票抓到了狼人这边的人", wrong: "投出去的是好人",
  circle: "刚好每人一票，谁也没抓到", novote: "没有人投票", abort: "房主把这局作废了，没有输赢", free: "词猜中了，狼人牌扣在桌上，没人是狼人", duel: "",
};
const evil = (r: string) => r === "werewolf" || r === "minion";
/** 先翻被指认 / 得票最多的人，再报输赢，最后摊开所有身份 */
export function Result({ net, snap: s, party, host }: { net: Net; snap: WeSnapshot; party: boolean; host: boolean }) {
  const o = s.outcome!, name = (id: string) => id === WE_TABLE ? "桌上那张牌" : s.players.find((p) => p.id === id)?.name ?? "离开的人";
  const role = (id: string) => id === WE_TABLE ? o.extra! : o.roles.find((r) => r.id === id)!.role;
  const label = (id: string) => (o.roles.find((r) => r.id === id)?.doppel ? "分身怪，变成" : "") + WE_ROLE_NAMES[role(id)];
  const [step, setStep] = useState(() => o.reason === "abort" || matchMedia("(prefers-reduced-motion: reduce)").matches ? 2 : 0), [msg, setMsg] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    const go = [setTimeout(() => { if (step < 1) { setStep(1); cue("flip"); } }, o.shown.length ? 1100 : 300), setTimeout(() => { setStep(2); if (o.winner) cue(o.winner); }, o.shown.length ? 2500 : 900)];
    return () => go.forEach(clearTimeout);
  }, []);
  const hunt = s.endedBy === "correct", two = o.extra !== null, played = o.roles.some((r) => r.id === s.mySeat);
  const won = played && o.winner ? o.winners.includes(s.mySeat!) : null;
  const wolf = o.roles.find((r) => r.role === "werewolf"), caught = wolf && o.picks.some((p) => p.target === wolf.id);
  const why = o.reason === "duel" ? !wolf ? "狼人牌扣在桌上，指对的人赢" : caught ? "狼人被指出来了" : "狼人没被指出来" : two && o.reason === "found" ? "狼人指中了知道词的人" : two && o.reason === "hidden" ? "词猜中了，狼人没指中" : WHY[o.reason];
  const title = o.winner && two ? o.winners.length === 2 ? "两人都赢了" : o.winners.length ? `${name(o.winners[0])}赢了` : "谁也没赢" : o.winner === "village" ? "村民赢了" : o.winner === "wolves" ? "狼人赢了" : "这局作废";
  const asks = s.lines.filter((l) => l.kind === "ask" && l.answer);
  return <div className="we-result" data-testid="we-finished" data-sky={step < 2 ? hunt ? "blood" : "dusk" : o.winner === "wolves" ? "blood" : o.winner ? "day" : "dusk"} data-step={step}>
    <Hills />
    <header>{step < 2 ? <h1>{o.reason === "free" || o.reason === "duel" ? "翻开桌上那张牌" : o.shown.length ? hunt ? `狼人指认了 ${o.shown.map(name).join("、")}` : `得票最多的是 ${o.shown.map(name).join("、")}` : "开票"}</h1>
      : <><h1 data-testid="we-winner" data-long={title.length > 5 || undefined}>{title}</h1><p>{why}{won !== null && `，你${won ? "赢" : "输"}了`}</p></>}</header>
    {o.shown.length > 0 && <ul className="we-shown">{o.shown.map((id, i) => <li key={id} data-open={step > 0 || undefined} style={{ "--i": i } as CSSProperties}><div><span className="back">?</span><span className="face"><RoleArt role={role(id)} /></span></div><b>{name(id)}</b><small>{step > 0 ? label(id) : "\u00a0"}</small></li>)}</ul>}
    {step > 1 && <div className="we-paper">
      {o.word && <p className="we-word"><small>这局的词</small><b>{o.word}</b></p>}
      <ul className="we-all">{o.roles.map((r) => { const got = o.counts.find((c) => c.id === r.id)?.votes ?? 0, pick = o.picks.find((p) => p.by === r.id); return <li key={r.id} data-win={(two && o.winners.includes(r.id)) || undefined} data-evil={evil(r.role) || undefined}><RoleArt role={r.role} /><span><b>{name(r.id)}</b><small>{label(r.id)}{r.id === s.mayor && " · 村长"}{r.id === s.guesser && " · 猜中的人"}</small></span><em>{pick && `${hunt || two ? "指认" : "投"} ${name(pick.target)}`}{got > 0 && <i>{got} 票</i>}</em></li>; })}{o.extra && <li data-evil={evil(o.extra) || undefined}><RoleArt role={o.extra} /><span><b>桌上那张牌</b><small>{WE_ROLE_NAMES[o.extra]}</small></span></li>}</ul>
      {asks.length > 0 && <details><summary>翻看 {asks.length} 个回答</summary><ol className="we-feed">{asks.map((l) => <li key={l.n} data-kind="ask"><div><b>{name(l.by)}</b><span>{l.text || "（开口问的）"}</span><i className="we-chip" data-token={l.answer!}>{WE_TOKEN_NAMES[l.answer!]}{l.changed && "（改）"}</i></div></li>)}</ol></details>}
    </div>}
    {step > 1 && <footer className="we-foot">{party ? <p>马上回到房间</p> : <>{host ? <button className="we-btn main" data-testid="we-again" onClick={async () => setMsg((await net.act({ type: "RESTART" })) ?? "")}>再来一局</button> : <p>等房主再开一局</p>}<a className="we-btn" href="/">回大厅</a></>}{msg && <p className="we-error" role="alert">{msg}</p>}</footer>}
  </div>;
}
