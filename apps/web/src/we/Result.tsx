import { useEffect, useState, type CSSProperties } from "react";
import { WE_ROLE_NAMES, WE_TABLE, WE_TOKEN_NAMES, type WeOutcome, type WeSnapshot } from "../../../../packages/werewords/src/protocol.ts";
import { Hills, RoleArt } from "./Art.tsx";
import type { Net } from "./net.ts";
import { haptic } from "../feel/index.ts";
import { calm, Claws, Confetti, Howl, Parade, Tally } from "./Scenes.tsx";
import { Btn } from "./Btn.tsx";
import { cue } from "./sfx.ts";

const WHY: Record<WeOutcome["reason"], string> = {
  found: "狼人认出了知道词的人", hidden: "词猜中了，狼人也没认出先知", caught: "投票抓到了狼人这边的人", wrong: "投出去的是好人",
  circle: "刚好每人一票，谁也没抓到", novote: "没有人投票", abort: "房主把这局作废了，没有输赢", free: "词猜中了，狼人牌扣在桌上，没人是狼人", duel: "",
  slip: "狼人自己说出了词", judge: "", jester: "大家把小丑投出去了，只有他赢",
};
const evil = (r: string) => r === "werewolf" || r === "minion";
/** 先翻被指认 / 得票最多的人，再报输赢，最后摊开所有身份 */
export function Result({ net, snap: s, party, host }: { net: Net; snap: WeSnapshot; party: boolean; host: boolean }) {
  const o = s.outcome!, name = (id: string) => id === WE_TABLE ? "桌上那张牌" : s.players.find((p) => p.id === id)?.name ?? "离开的人";
  const role = (id: string) => id === WE_TABLE ? o.extra! : o.roles.find((r) => r.id === id)!.role;
  const label = (id: string) => { const r = o.roles.find((x) => x.id === id); return (r?.doppel ? "分身怪，变成" : "") + (r?.mutant ? role(id) === "werewolf" ? "变异者，成了" : "" : "") + WE_ROLE_NAMES[role(id)] + (r?.broke ? "（犯规）" : ""); };
  const hunt = s.endedBy === "correct", two = o.extra !== null, played = o.roles.some((r) => r.id === s.mySeat);
  const won = played && o.winner ? o.winners.includes(s.mySeat!) : null;
  const [step, setStep] = useState(() => o.reason === "abort" || calm() ? 2 : 0), [msg, setMsg] = useState("");
  const [counting, setCounting] = useState(() => o.reason !== "abort" && !calm() && s.endedBy !== "correct" && !o.extra && o.picks.length > 0);
  const claw = o.reason === "found" || o.reason === "hidden", hit = o.reason === "found" || o.reason === "caught" || o.reason === "slip";
  // 先开票或亮爪痕，再翻牌，最后报输赢；点一下屏幕可以跳过
  useEffect(() => {
    if (counting || step === 2) return;
    const a = claw && step === 0 ? setTimeout(() => { cue("claw"); haptic("error"); }, 650) : undefined;
    const t = setTimeout(() => { setStep(step + 1); if (step === 0 && o.shown.length) { cue("flip"); setTimeout(() => cue(hit ? "correct" : "miss"), 450); } }, step === 0 ? o.shown.length ? 1500 : 700 : o.shown.length ? 1900 : 300);
    return () => { clearTimeout(a); clearTimeout(t); };
  }, [step, counting]);
  useEffect(() => { if (step === 2 && o.winner) { cue(o.winner); haptic(won ? "success" : "tap"); } }, [step]);
  const wolf = o.roles.find((r) => r.role === "werewolf"), caught = wolf && o.picks.some((p) => p.target === wolf.id);
  const other = o.roles.find((r) => r.id !== s.mayor);
  const why = o.reason === "judge" ? !o.picks.length ? "村长没有判断" : `${name(other!.id)} 是${WE_ROLE_NAMES[other!.role]}，村长${o.winner === "village" ? "看对了" : "看错了"}` : o.reason === "duel" ? !wolf ? "狼人牌扣在桌上，指对的人赢" : caught ? "狼人被指出来了" : "狼人没被指出来" : two && o.reason === "found" ? "狼人指中了知道词的人" : two && o.reason === "hidden" ? "词猜中了，狼人没指中" : WHY[o.reason];
  const title = o.winner && two ? o.winners.length === 2 ? "两人都赢了" : o.winners.length ? `${name(o.winners[0])}赢了` : "谁也没赢" : o.winner === "village" ? "村民赢了" : o.winner === "wolves" ? "狼人赢了" : o.winner === "jester" ? "小丑赢了" : "这局作废";
  const asks = s.lines.filter((l) => l.kind === "ask" && l.answer);
  const skip = () => { if (step < 2) { setCounting(false); setStep(2); } };
  const parade = o.winners.map((id) => o.roles.find((r) => r.id === id)!);
  const lead = counting ? "开票" : o.reason === "free" || o.reason === "duel" ? "翻开桌上那张牌" : o.reason === "judge" ? `${o.shown.map(name)} 到底是谁` : o.reason === "slip" ? `${o.shown.map(name)} 说出了词` : o.shown.length ? hunt ? `狼人指认了 ${o.shown.map(name).join("、")}` : `得票最多：${o.shown.map(name).join("、")}` : o.reason === "circle" ? "每人正好一票" : "没有人投票";
  return <div className="we-result" data-testid="we-finished" data-sky={step < 2 ? hunt ? "blood" : "dusk" : o.winner === "wolves" ? "blood" : o.winner ? "day" : "dusk"} data-step={step} data-win={(step > 1 && o.winner) || undefined} onClick={step < 2 ? skip : undefined}>
    <Hills />{step > 1 && o.winners.length > 0 && o.winner !== "wolves" && <Confetti tone={o.winner === "jester" ? "joke" : "win"} n={44} />}
    <header>{step < 2 ? <h1 key={lead}>{lead}</h1>
      : <>{o.winner === "wolves" && <Howl />}<h1 data-testid="we-winner" data-long={title.length > 5 || undefined}>{title}</h1><p>{why}{won !== null && `，你${won ? "赢" : "输"}了`}</p></>}</header>
    {counting && <Tally outcome={o} name={name} onDone={() => setCounting(false)} />}
    {!counting && step < 2 && o.shown.length > 0 && <ul className="we-shown" data-n={o.shown.length > 3 ? "many" : undefined}>{o.shown.map((id, i) => <li key={id} data-open={step > 0 || undefined} style={{ "--i": i } as CSSProperties}><div><span className="back">?</span><span className="face"><RoleArt role={role(id)} /></span>{claw && <Claws />}</div><b>{name(id)}</b><small>{step > 0 ? label(id) : "\u00a0"}</small></li>)}</ul>}
    {!counting && step === 1 && o.shown.length > 0 && <p className="we-punch" data-hit={hit || undefined}>{claw ? hit ? "被认出来了" : "扑空了" : o.reason === "caught" ? "抓到了" : o.reason === "wrong" ? "抓错人了" : o.reason === "jester" ? "上当了" : "\u00a0"}</p>}
    {step > 1 && parade.length > 0 && <Parade roles={parade} name={name} tone={o.winner!} />}
    {step > 1 && <div className="we-paper">
      {o.word && <p className="we-word"><small>这局的词</small><b>{o.word}</b></p>}
      <ul className="we-all">{o.roles.map((r) => { const got = o.counts.find((c) => c.id === r.id)?.votes ?? 0, pick = o.picks.find((p) => p.by === r.id); return <li key={r.id} data-win={((two || r.broke || o.winner === "jester") && o.winners.includes(r.id)) || undefined} data-evil={evil(r.role) || undefined}><RoleArt role={r.role} /><span><b>{name(r.id)}</b><small>{label(r.id)}{r.id === s.mayor && " · 村长"}{r.id === s.guesser && " · 猜中的人"}</small></span><em>{pick && (o.reason === "judge" ? pick.target === "@table" ? "判断对方是村民" : "判断对方是狼人" : `${hunt || two ? "指认" : "投"} ${name(pick.target)}`)}{got > 0 && <i>{got} 票</i>}</em></li>; })}{o.extra && <li data-evil={evil(o.extra) || undefined}><RoleArt role={o.extra} /><span><b>桌上那张牌</b><small>{WE_ROLE_NAMES[o.extra]}</small></span></li>}</ul>
      {asks.length > 0 && <details><summary>翻看 {asks.length} 个回答</summary><ol className="we-feed">{asks.map((l) => <li key={l.n} data-kind="ask"><div><b>{name(l.by)}</b><span>{l.text || "（开口问的）"}</span><i className="we-chip" data-token={l.answer!}>{WE_TOKEN_NAMES[l.answer!]}{l.changed && "（改）"}</i></div></li>)}</ol></details>}
    </div>}
    <div className="we-room-tools" hidden={step < 2} />
    {step > 1 && <footer className="we-foot">{party ? <p>马上回到房间</p> : <>{host ? <Btn className="we-btn main" data-testid="we-again" onTap={async () => setMsg((await net.act({ type: "RESTART" })) ?? "")}>再来一局</Btn> : <p>等房主再开一局</p>}<a className="we-btn" href="/">回大厅</a></>}{msg && <p className="we-error" role="alert">{msg}</p>}</footer>}
  </div>;
}
