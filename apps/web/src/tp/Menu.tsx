/** 菜单、规则、这桌的人 */
import { useState } from "react";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { toast } from "../feel/index.ts";
import { Drawer, Face } from "./parts.tsx";
import { cue } from "./sfx.ts";
import type { Room, TpSnapshot } from "./tp-net.ts";

export type MenuPage = "menu" | "rules" | "people";
export const invite = async (code: string) => { try { await navigator.clipboard.writeText(`${location.origin}/?game=tp&room=${code}`); toast("已复制邀请链接", "success"); } catch { toast(`复制不了，把房间号 ${code} 发给朋友就行`); } };
export function Menu({ page, go, room, s, party }: { page: MenuPage; go: (p: MenuPage | null) => void; room: Room; s: TpSnapshot; party: boolean }) {
  const [sound, setSound] = useState(soundOn), [sure, setSure] = useState(false), v = s.view, host = s.host === s.me, gone = !s.players.find((p) => p.id === s.host)?.connected;
  const leave = async () => { await Promise.race([room.act({ type: "LEAVE" }), new Promise((r) => setTimeout(r, 600))]); room.forget(); history.replaceState(null, "", "/?game=tp"); location.reload(); };
  return (
    <Drawer title={{ menu: "菜单", rules: "怎么玩", people: "这桌的人" }[page]} onClose={() => go(null)}>
      {page === "menu" && <nav className="tp-menu">
        <button type="button" className="tp-second" onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) cue("good"); }}>声音：{sound ? "开着" : "关了"}</button>
        <button type="button" className="tp-second" onClick={() => go("rules")}>怎么玩</button>
        <button type="button" className="tp-second" onClick={() => go("people")}>这桌的人</button>
        {!party && <button type="button" className="tp-second" onClick={() => void invite(s.code)}>复制邀请链接</button>}
        {gone && !host && <button type="button" className="tp-second" onClick={() => { void room.act({ type: "TAKE_HOST" }); go(null); }}>房主掉线了，我来当房主</button>}
        {v && host && v.phase !== "RESULT" && <button type="button" className="tp-danger" onClick={() => { if (sure) { void room.act({ type: "ABORT" }); go(null); } else setSure(true); }}>{sure ? "再点一下就结束，画不会保留" : "结束这一局"}</button>}
        {v ? <p>对局中座位会留着，关掉网页后用原来的链接就能回来。</p> : <button type="button" className="tp-danger" onClick={() => void leave()}>退出房间</button>}
        {s.ephemeral && <p>网站更新时对局会清掉，喜欢的画记得存下来。</p>}
      </nav>}
      {page === "rules" && <Rules />}
      {page === "people" && <ul className="tp-people">{s.players.map((p, i) => <li key={p.id}><Face i={i} /><b>{p.name}</b><span>{[p.id === s.me && "我", p.id === s.host && "房主", !p.connected && "掉线了"].filter(Boolean).join("、")}</span></li>)}</ul>}
    </Drawer>
  );
}
export function Rules() {
  return (
    <div className="tp-rules">
      <ol>
        <li>投票选主题，每人在自己的本子上写一个题目。</li>
        <li>本子传给下一位。拿到一句话，就把它画出来。</li>
        <li>再传。拿到一幅画，就猜它画的是什么，写下来。</li>
        <li>画和猜轮流来，每个人只看得到上一页。</li>
        <li>传完一起翻开，看每本跑偏了多远。</li>
        <li>每本翻完，先投票判断传到了没有，再选出 MVP 和坑货。</li>
      </ol>
      <p>没有输赢，画得越离谱越好玩。出题 60 秒，画 90 秒，猜 40 秒；到点时写了、画了多少算多少。</p>
      <p>交了以后，大家还没交齐就能拿回来改。</p>
      <p>电脑上可以用快捷键：Ctrl+Z 撤销，E 换橡皮，方括号调粗细，数字键换颜色。</p>
    </div>
  );
}
