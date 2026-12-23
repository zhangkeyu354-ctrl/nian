import { useState } from "react";
import { Flag } from "./Deck.tsx";
import type { useSKRoom } from "./sk-net.ts";
import { CARDS, SUIT_NAME, PIRATE_NAME, PIRATE_SKILL, cardName, type SKView, type Suit } from "../../../../packages/skull-king/src/index.ts";

/** 骷髅王入口、候场和牌桌共用的零件：牌面、规则、教学、弹层、计分表 */
export type Room = ReturnType<typeof useSKRoom>;
export const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

const SUIT_ICON: Record<Suit, string> = { green: "🦜", purple: "🗺️", yellow: "💰", black: "☠️" };
/** 特殊牌左上角的单字角标：手牌叠在一起时也能一眼认出是什么（2026-12-14） */
const SP_TAG: Record<string, string> = { escape: "逃", pirate: "盗", tigress: "虎", king: "王", mermaid: "鱼", kraken: "章", whale: "鲸", loot: "宝" };
const KIND_ICON: Record<string, string> = { escape: "🏳️", pirate: "🏴‍☠️", tigress: "🐯", king: "👑", mermaid: "🧜‍♀️", kraken: "🐙", whale: "🐋", loot: "🪙" };


/* ---------------- 牌的说明 ---------------- */
export function shortName(id: number) {
  const c = CARDS[id];
  if (c.kind === "suit") return SUIT_NAME[c.suit!] + (c.suit === "black" ? "·王牌" : "");
  if (c.kind === "pirate") return "海盗";
  return cardName(id);
}
export function explain(id: number): string {
  const c = CARDS[id];
  switch (c.kind) {
    case "suit":
      return c.suit === "black"
        ? `黑色是王牌：能压过所有鹦鹉、藏宝图、宝箱。输给海盗、骷髅王、美人鱼。`
        : `${SUIT_NAME[c.suit!]}${c.n}：这墩要跟${SUIT_NAME[c.suit!]}时，比数字大小。会被黑色王牌和所有角色牌压住。`;
    case "escape":
      return "逃跑：一定不赢。不想再吃墩时打它。";
    case "pirate":
      return `海盗（${PIRATE_NAME[c.pirate!]}）：压过所有数字牌和美人鱼，但怕骷髅王。`;
    case "tigress":
      return "母老虎：打出时自己选，当海盗（想赢）或当逃跑（想输）。";
    case "king":
      return "骷髅王：压过所有数字牌和海盗。唯一怕美人鱼。";
    case "mermaid":
      return "美人鱼：压过所有数字牌，输给海盗；但能抓骷髅王（+40）。";
    case "kraken":
      return "克拉肯：这一墩直接作废，谁也不赢。";
    case "whale":
      return "白鲸：特殊牌全部失效，只比数字大小，不看颜色。";
    case "loot":
      return "战利品：当逃跑用。谁收走它，就和你结盟，两人都猜中各 +20。";
  }
}

const TUTORIAL = [
  { t: "每轮先猜能吃几墩", d: "看完手牌，猜自己这一轮能赢几墩（一墩 = 每人各出一张，最大的人收走）。所有人同时亮出。" },
  { t: "正好猜中才得分", d: "猜 2 吃 2：+40。猜 2 吃 3：扣 10。猜 0 一墩不吃：张数 × 10 分。吃多吃少都扣分，所以有时要故意输。" },
  { t: "牌的大小", d: "要跟第一张数字牌的颜色。黑色是王牌，压过其他颜色。海盗 > 数字；骷髅王 > 海盗；美人鱼 > 骷髅王；海盗 > 美人鱼。逃跑一定输。" },
  { t: "看提示出牌", d: "点一张牌会放大并告诉你：打出去现在会不会是最大。上方一直显示你还要吃几墩，或者已经够了别再赢。" },
];

export function Tutorial({ onClose }: { onClose: () => void }) {
  const [i, setI] = useState(0);
  const step = TUTORIAL[i];
  return (
    <Sheet title={`怎么玩（${i + 1}/${TUTORIAL.length}）`} onClose={onClose}>
      <div className="sk-tut" data-testid="sk-tutorial">
        <h3>{step.t}</h3>
        <p>{step.d}</p>
        {i === 2 && <img className="sk-hier" src="/assets/skullking/ui/hierarchy.webp" alt="" />}
      </div>
      <div className="sk-choices">
        {i > 0 && (
          <button className="sk-btn" onClick={() => setI(i - 1)}>
            上一步
          </button>
        )}
        <button className="sk-btn main" onClick={() => (i + 1 < TUTORIAL.length ? setI(i + 1) : onClose())} data-testid="sk-tut-next">
          {i + 1 < TUTORIAL.length ? "下一步" : "知道了，开打"}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------------- 卡牌 ---------------- */
export function SKCard({ id, as, size = "md", selected, dim, onClick, testid }: { id: number; as?: "pirate" | "escape"; size?: "sm" | "md" | "lg"; selected?: boolean; dim?: boolean; onClick?: () => void; testid?: string }) {
  const c = CARDS[id];
  const [art, setArt] = useState(true);
  const El = onClick ? "button" : "span";
  const cls = c.kind === "suit" ? "suit-" + c.suit : "kind-" + c.kind;
  return (
    <El
      {...(onClick ? { type: "button" as const } : {})}
      className={`sk-card sk-${size} ${cls}${selected ? " sel" : ""}${dim ? " dim" : ""}`}
      onClick={onClick}
      aria-label={cardName(id)}
      data-testid={testid ?? `sk-card-${id}`}
    >
      {c.kind === "suit" ? (
        <>
          <span className="sk-num tl">{c.n}</span>
          <span className="sk-icon">{SUIT_ICON[c.suit!]}</span>
          <span className="sk-num br">{c.n}</span>
        </>
      ) : (
        <>
          <span className="sk-icon">{KIND_ICON[c.kind]}</span>
          <span className="sk-label">{c.kind === "pirate" ? PIRATE_NAME[c.pirate!].replace(/·.*/, "").slice(0, 4) : cardName(id)}</span>
          {c.kind === "pirate" && <span className="sk-sub">海盗</span>}
        </>
      )}
      {art && <img className="sk-art" draggable={false} src={`/assets/skullking/cards/${c.key}.webp`} alt="" onError={() => setArt(false)} />}
      {art && c.kind === "suit" && <span className="sk-badge">{c.n}</span>}
      {art && c.kind !== "suit" && <span className="sk-badge sp">{SP_TAG[c.kind]}</span>}
      {art && <span className="sk-name">{shortName(id)}</span>}
      {as && <span className={`sk-as ${as}`}>{as === "pirate" ? "当海盗" : "当逃跑"}</span>}
    </El>
  );
}

/* ---------------- 规则 ---------------- */
export const RULES = (
  <div className="sk-rules">
    <h3>目标</h3>
    <p>每轮先猜自己能赢几墩，<b>正好猜中</b>才得分。打完所有轮，总分最高的人成为七海船长。</p>
    <h3>轮数与发牌</h3>
    <p>标准 10 轮：第 1 轮每人 1 张，第 2 轮 2 张……第 10 轮 10 张。每轮全部牌重新洗。7–8 人时牌不够，最后几轮重复发能平均发的最大张数（8 人第 9、10 轮各 8 张）。发牌人轮流向左换。</p>
    <h3>下注</h3>
    <p>看完手牌，所有人同时亮出自己猜的墩数（0 到本轮张数）。</p>
    <h3>出牌</h3>
    <p>发牌人左手边先出，顺时针每人一张为一墩，最大的人收下这墩并先出下一墩。</p>
    <p>
      <b>跟色：</b>第一张数字牌决定花色，有这个颜色的数字牌就必须出这个颜色；没有才能出别的颜色。<b>特殊牌随时都能出</b>，不受跟色限制。
    </p>
    <h3>牌的大小</h3>
    <img className="sk-hier" src="/assets/skullking/ui/hierarchy.webp" alt="克制关系：海盗克美人鱼，美人鱼克骷髅王，骷髅王克海盗" />
    <ul>
      <li>数字牌：鹦鹉、藏宝图、宝箱 三色，各 1–14。跟出的颜色里数字大的赢；别的颜色不能赢。</li>
      <li>骷髅旗（黑色）是王牌，比其他三色都大。</li>
      <li>逃跑：永远输。全是逃跑时第一张赢。</li>
      <li>海盗：大过所有数字牌。几个海盗同墩，先出的赢。</li>
      <li>母老虎：打出时自选当海盗或当逃跑。</li>
      <li>骷髅王：大过所有海盗和数字牌，只怕美人鱼。</li>
      <li>美人鱼：大过数字牌，输给海盗；但能诱捕骷髅王。两条同墩先出的赢。</li>
      <li>海盗、骷髅王、美人鱼三者同墩：美人鱼赢。</li>
    </ul>
    <h3>特殊引牌</h3>
    <p>逃跑（或当逃跑的母老虎、战利品）开头：下一个出数字牌的人决定花色。海盗/骷髅王/美人鱼/巨兽开头：这墩没有花色，随便出。</p>
    <h3>骷髅王计分（经典）</h3>
    <ul>
      <li>猜 1 墩以上并猜中：每墩 +20。猜错：差几墩扣几个 10。</li>
      <li>猜 0 墩并做到：+10 × 本轮张数；吃到墩：−10 × 本轮张数。</li>
    </ul>
    <h3>奖励分（必须猜中才拿）</h3>
    <ul>
      <li>收到鹦鹉/藏宝图/宝箱 14：每张 +10；收到黑色 14：+20（谁出的都算）。</li>
      <li>海盗赢下美人鱼：每条 +20。骷髅王赢下海盗：每个 +30。美人鱼赢下骷髅王：+40。</li>
      <li>母老虎当逃跑时被收走不算奖励。</li>
    </ul>
    <h3>无赖计分（可选）</h3>
    <p>每轮人人潜在分数相同：10 × 本轮张数。猜中拿全部（奖励也全拿），差 1 拿一半（奖励也一半），差 2 以上 0 分。</p>
    <p>加炮弹规则时，下注后再同时选：霰弹＝按上面算；炮弹＝猜中得 15 × 张数（加全部奖励），差 1 也是 0。</p>
    <h3>进阶牌（可选）</h3>
    <ul>
      <li>克拉肯：这墩直接作废谁也不赢；本来会赢的人带下一墩。</li>
      <li>白鲸：所有特殊牌失效，数字牌不分颜色比大小（相同先出赢）；只有特殊牌就作废，白鲸主人带下一墩。</li>
      <li>克拉肯和白鲸同墩：后出的那只生效，先出的当逃跑。</li>
      <li>战利品（2 张）：当逃跑打出；收走它的人和你结盟，本轮两人都猜中各 +20。</li>
    </ul>
    <h3>海盗技能（可选）</h3>
    <p>用海盗<b>赢下</b>一墩才能立刻发动（只被收走不算），不能留到下一轮。最后一墩只有哈利能用。</p>
    <ul>
      {(["rosie", "bendt", "rascal", "juanita", "harry"] as const).map((p) => (
        <li key={p}>
          <b>{PIRATE_NAME[p]}</b>：{PIRATE_SKILL[p]}
        </li>
      ))}
    </ul>
    <h3>双人局</h3>
    <p>额外发一手给「灰胡子幽灵」。他不下注不计分，永远第二个出（从他那手牌顶上翻一张），不用跟色，母老虎当逃跑；他赢了就由他带下一墩。两名玩家每轮轮流先出。</p>
  </div>
);

export function Sheet({ title, onClose, children }: { title: string; onClose?: () => void; children: React.ReactNode }) {
  return (
    <div className="sk-sheet-bg" onClick={onClose}>
      <div className="sk-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sk-sheet-head">
          <b>{title}</b>
          {onClose && (
            <button type="button" className="sk-x" onClick={onClose}>
              关闭
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function Logo() {
  const [img, setImg] = useState(true);
  return (
    <div className="sk-logo">
      {img ? (
        <img className="sk-logo-img" src="/assets/skullking/logo.webp" alt="骷髅王" onError={() => setImg(false)} />
      ) : (
        <>
          <span className="sk-logo-skull"></span>
          <span className="sk-logo-cn">骷髅王</span>
          <span className="sk-logo-en">海盗猜墩</span>
        </>
      )}
    </div>
  );
}

export function ScoreTable({ v }: { v: SKView }) {
  return (
    <div className="sk-score-wrap">
      <table className="sk-score">
        <thead>
          <tr>
            <th>轮</th>
            {v.players.map((p, i) => (
              <th key={i} className={i === v.me ? "me" : ""}>
                <Flag seat={i} />
                <span>{p.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {v.counts.map((k, r) => (
            <tr key={r} className={r === v.round ? "cur" : ""}>
              <td>
                {r + 1}
                <small>{k}张</small>
              </td>
              {v.players.map((p, i) => {
                const row = p.rows[r];
                return (
                  <td key={i} className={row ? row.hit : ""}>
                    {row ? (
                      <>
                        <span className="sk-bw">
                          {row.bid}/{row.won}
                          {row.shot === "cannon" ? "炮" : ""}
                        </span>
                        <b>{row.total > 0 ? "+" + row.total : row.total}</b>
                      </>
                    ) : (
                      "·"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="sum">
            <td>总分</td>
            {v.players.map((p, i) => (
              <td key={i}>
                <b>{p.score}</b>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="sk-sub small">每格上面是“猜/吃”，下面是这轮得分</p>
    </div>
  );
}
