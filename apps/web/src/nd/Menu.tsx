/** 菜单、规则、每一轮的卡、这桌的人，都从下面的抽屉里出来 */
import { useState } from "react";
import type { NDSnapshot } from "../../../../packages/shared/src/nd-protocol.ts";
import { FLIP_WAIT_MS } from "../../../../packages/naodong-scale/src/show.ts";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { Face, hue, Sheet } from "./parts.tsx";
import type { Room, View } from "./Table.tsx";
import { cue } from "./sfx.ts";
import { recapRounds } from "./ui-model.ts";

export type Page = "menu" | "rules" | "review" | "players";
const TITLE: Record<Page, string> = { menu: "菜单", rules: "怎么玩", review: "每一轮的卡", players: "这桌的人" };
export function Menu({ page, go, room, s }: { page: Page; go: (p: Page | null) => void; room: Room; s: NDSnapshot }) {
  const [sound, setSound] = useState(soundOn), v = s.view;
  // 离座后服务器会先收走座位、不一定回话，最多等半秒就走；顺手清掉凭证和回房记录，不然入口页会把人拉回来
  const leave = async () => {
    await Promise.race([room.act({ type: "LEAVE" }), new Promise((r) => setTimeout(r, 500))]);
    try { localStorage.removeItem("nd:" + s.code); localStorage.removeItem("resume:last"); } catch {}
    history.replaceState(null, "", "/?game=nd");
    location.reload();
  };
  return (
    <Sheet title={TITLE[page]} onClose={() => go(null)}>
      {page === "menu" && <nav className="nd-menu">
        <button type="button" className="nd-secondary" onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) cue("right", 5); }}>声音：{sound ? "开着" : "关了"}</button>
        <button type="button" className="nd-secondary" onClick={() => go("rules")}>怎么玩</button>
        {v && <button type="button" className="nd-secondary" onClick={() => go("review")}>每一轮的卡</button>}
        <button type="button" className="nd-secondary" onClick={() => go("players")}>这桌的人</button>
        {v ? <p className="nd-note">对局中座位会留着，关掉网页后用原来的链接就能回来。</p>
          : <button type="button" className="nd-danger" onClick={() => void leave()}>退出房间</button>}
      </nav>}
      {page === "rules" && <Rules />}
      {page === "review" && v && <Review v={v} />}
      {page === "players" && <ul className="nd-people">{s.players.map((p) => <li key={p.id}><Face i={p.seat} name={p.name} /><b>{p.name}</b><span>{[p.seat === s.mySeat && "我", p.id === s.hostId && "房主", v && p.seat === v.captain && "队长", !p.connected && "掉线了"].filter(Boolean).join(" · ")}</span></li>)}</ul>}
    </Sheet>
  );
}
export function Rules() {
  return (
    <div className="nd-rules">
      <p>大家是一队，一起闯过五轮。灯泡就是还能错的次数，4 人局 4 盏，人越多灯越多，最多 8 盏。</p>
      <ol>
        <li>每轮一位队长，从两道题里挑一道。</li>
        <li>其他人各拿到一个秘密数字，1 到 10，谁和谁都不一样。按数字的程度写一句回答，别把数字写出来。</li>
        <li>队长看着大家的回答，从小排到大，锁定后不能改。</li>
        <li>一张张翻开：后一张的数字比前一张小，就灭一盏灯。只跟前面紧挨着的那张比。</li>
        <li>灯全灭了就输。五轮之后还有灯亮着，全队获胜。</li>
      </ol>
      <p><b>点名翻牌：</b>照原版的翻法。4–8 人时队长也拿数字、也写一句。写完不排序，队长点一个人，这个人翻开自己的数字，队长看过再点下一个，从小点到大，自己也要点到。新翻的比刚才那张小，就灭一盏灯。被点到的人 {FLIP_WAIT_MS / 1000} 秒没翻会自动翻开。</p>
      <p><b>专家玩法（4–8 人）：</b>队长也有数字。不用排序，队长挑人猜准确的数字，猜错一次灭一盏灯。最后大家一起猜队长的数字，猜中能把灭掉的灯点亮一盏。</p>
      <p><b>计时：</b>写卡时间到了，没交的算「（没写）」，照样参加排序。其他时候只是提醒，不会替你操作。</p>
    </div>
  );
}
export function Review({ v }: { v: View }) {
  const rounds = recapRounds(v.history).filter((r) => r.reveals.length);
  if (!rounds.length) return <p className="nd-note">翻过的卡会留在这里。</p>;
  return (
    <div className="nd-review">{rounds.map((r) => (
      <section key={r.round}><h3>第 {r.round} 轮 <small>{r.mistakes ? `错了 ${r.mistakes} 次` : "一次没错"}</small></h3>
        <ul>{r.reveals.map((e) => <li key={e.id} className={e.correct ? "" : "wrong"} style={hue(e.number!)}><b>{e.number}</b><span><strong>{e.answer ?? "（队长的数字）"}</strong><small>{v.players[e.seat!]?.name}{e.guess !== undefined ? `，猜的是 ${e.guess}` : e.correct ? "" : "，排反了"}</small></span></li>)}</ul></section>))}
    </div>
  );
}
