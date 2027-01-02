import { RuleSources } from "./rule-sources/RuleSources.tsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Room } from "./PublicLobby.tsx";
import { ResumeRoom } from "./ResumeRoom.tsx";
import { coverSrcAt, savedCoverRoute, useCoverImage } from "./cover-loader.ts";
import "./game-lobby.css";
import "./game-hall.css";
import { ObjectArt } from "./rr/Objects.tsx";
import { FakeArtistCover, TelephoneCover } from "./drawing/Covers.tsx";
// 内置最新一条玩家公告，未打开完整历史前无需下载旧公告和开发者条目。
type PlayerNotice = (typeof import("./update-notices.ts").PLAYER_NOTICES)[number];
declare const __LATEST_PLAYER_NOTICE__: PlayerNotice | null;
declare const __PLAYER_NOTICE_HISTORY_URL__: string;
const LATEST_NOTICE = typeof __LATEST_PLAYER_NOTICE__ === "undefined" ? null : __LATEST_PLAYER_NOTICE__;
import { FeedbackSheet } from "./SiteFeedback.tsx";
import { getNickname, setNickname, NICKNAME_MAX } from "./nickname.ts";
import { TucanoCover } from "./tc/cards.tsx";
import { DoodleDashCover } from "./dd/art.tsx";
import { PresagesCover } from "./ps/cards.tsx";
import { Flip7Cover } from "./fl/cards.tsx";
import { SixNimmtCover } from "./nm/art.tsx";
import { LiarsTavernCover } from "./lt/art.tsx";
import { haptic, rejectFeedback, useHapticSetting } from "./feel/index.ts";
import { dialogDrag, sheetDrag } from "./feel/sheet-drag.ts";
import { getSiteSound, setSiteSound } from "./feel/site-sound.ts";
import { HomeScreenRow } from "./HomeScreen.tsx";
import { favoriteGame, readPlays } from "./play-log.ts";
import { AccountCard } from "./AccountCard.tsx";
import { getAccount, accountEdit, subscribeAccount, accountPending } from "./account.ts";
import { PersonalPlayHistory } from "./PersonalPlayHistory.tsx";
import { hallNetworkLine, HallNetworkDialog } from "./HallNetworkSwitch.tsx";

/** 新大厅（方案 A：游戏机桌面）。每个游戏一张「卡带」，点开从底部升起详情。 */

interface Game {
  id: string;
  title: string;
  en?: string;
  min: number;
  max: number;
  tag: string;
  blurb: string;
  art: React.ReactNode;
  /** 卡带封面底色 */
  bg: string;
  /** 封面图是否铺满 */
  fill?: boolean;
  online: string;
  join: (code: string) => string;
  extra?: React.ReactNode;
  /**
   * 上线日期（东京时间，YYYY-MM-DD）。决定「新」标签，规则见 docs/新游戏标签规则.md：
   * 上线 7 天内一定显示；超过 7 天后，只要之后还没有更新的游戏上线，也继续显示。
   */
  added?: string;
  /**
   * 大更新日期（东京时间，YYYY-MM-DD）。更新后 7 天内显示「更新」角标（已有「新」时不重复显示）。
   * 因为大更新把游戏挪到前面时，必须同时写这个日期，见 docs/新游戏标签规则.md。
   */
  updated?: string;
  isBeta?: boolean;
  time?: string;
}

const DAY = 86_400_000;

/** 大厅筛选的人数档：8 表示「8 人及以上」。 */
export const PLAYER_STEPS = [1, 2, 3, 4, 5, 6, 7, 8] as const;
/** 1人玩法：独立单人规则（可含专用自动对手），与普通多人规则的人机补位分开。
 * 新游戏若支持一人开局，请核验实际模式后登记；仅支持掉线托管不算人机补位。
 */
export const NATIVE_SOLO_GAMES = ["wft", "ed", "clever", "fn", "sp", "mi", "ag", "gh", "nm", "ca", "hm"];
export const BOT_SOLO_GAMES = ["fc", "bw", "moa", "gd", "sky", "ct", "mb", "mt", "mq", "mz", "rose", "dy", "hg", "tg", "bb", "pq", "tt", "wl", "gc", "fv", "lv", "ab", "aw", "rt", "lc", "az", "pkm", "ek", "ll", "cr", "scout", "sd", "gm", "un", "cb", "lt", "wm", "itb", "fl", "hd", "tw", "dd", "nn", "ps", "tc", "ww", "ba", "ma", "sk", "du", "bf", "ta", "kb", "rk", "rr", "dbd"];
export const SOLO_GAMES = [...NATIVE_SOLO_GAMES, ...BOT_SOLO_GAMES];
export function soloKind(id: string): "native" | "bots" | null {
  return NATIVE_SOLO_GAMES.includes(id) ? "native" : BOT_SOLO_GAMES.includes(id) ? "bots" : null;
}
export function groupSoloGames<T extends Pick<Game, "id">>(list: T[]) {
  return { native: list.filter(g => soloKind(g.id) === "native"), bots: list.filter(g => soloKind(g.id) === "bots") };
}
/**
 * 大厅分类（参考 Board Game Arena 的快捷标签和「机制」筛选，2026-12-16 用户确认）。
 * 一款游戏可以在多个分类里。新游戏上线时记得在这里给它分类（测试会检查每款至少一类）。
 */
export const CATEGORIES: { key: string; label: string; games: string[] }[] = [
  { key: "party", label: "派对聚会", games: ["fc", "bw", "mt", "mq", "mz", "dy", "hg", "pq", "gc", "ld", "fv", "lv", "ab", "aw", "we", "rt", "lc", "avalon", "quest", "ek", "di", "uc", "cz", "un", "hw", "tp", "tw", "dd", "ww", "md", "jx", "nd", "xb", "fa", "lt", "fl", "cn", "sc"] },
  { key: "role", label: "身份推理", games: ["bw", "mq", "rose", "gc", "ab", "aw", "we", "avalon", "quest", "ll", "di", "uc", "hd", "nn", "crime-scene", "ta", "wt", "fa", "dm", "ss", "lt", "ba", "xb"] },
  { key: "word", label: "文字猜词", games: ["fc", "ld", "we", "uc", "cz", "wm", "sc", "dc", "md", "jx", "cn"] },
  { key: "draw", label: "画画看图", games: ["di", "hw", "tp", "tw", "dd", "fa", "dm"] },
  { key: "card", label: "纸牌出牌", games: ["gd", "ed", "mb", "mt", "ds", "dy", "hg", "fn", "tg", "tt", "wl", "fv", "lc", "pkm", "ek", "ll", "scout", "un", "cb", "lt", "nm", "ba", "sk", "du", "kb", "tc", "ps", "rk", "fl", "bf"] },
  { key: "strategy", label: "策略烧脑", games: ["wft", "moa", "gd", "sky", "ed", "ct", "mb", "ds", "dy", "clever", "tg", "bb", "tt", "wl", "lv", "mi", "ag", "gh", "rt", "az", "hm", "ca", "pkm", "cr", "scout", "gm", "sd", "itb", "dbd", "ma", "rk", "sk"] },
  { key: "luck", label: "运气手速", games: ["ct", "mt", "camel", "hg", "clever", "fv", "lv", "mi", "ab", "aw", "rt", "lc", "fl", "sp", "rr", "dd", "ma"] },
  { key: "team", label: "合作组队", games: ["wft", "gd", "sky", "ed", "ds", "tg", "bb", "pq", "tt", "ld", "rt", "sc", "nd", "bf", "nm", "dc", "ps", "cn", "ba", "kb"] },
  { key: "duo", label: "两人也好玩", games: ["wft", "moa", "sky", "ed", "mb", "mt", "mz", "dy", "hg", "clever", "fn", "bb", "pq", "tt", "wl", "ld", "lv", "mi", "ab", "ag", "gh", "we", "rt", "az", "ca", "pkm", "ek", "ll", "cr", "scout", "sd", "gm", "tc", "cb", "rk", "sp", "du"] },
];
const norm = (s: string) => s.toLowerCase().replace(/[\s·・\-–!！:：']/g, "");
/** 按分类、人数（能容纳这么多人）和关键字（中文名、英文名、类型）筛选游戏。 */
// 深海独立桌能玩2人，但派对房仍需3人。此范围仅用于大厅展示与检索。
const hallMin = (g: Pick<Game, "id" | "min">) => g.id === "ds" ? 2 : g.min;
export function filterGames<T extends Pick<Game, "id" | "title" | "en" | "tag" | "min" | "max">>(list: T[], players: number | null, query: string, category: string | null = null): T[] {
  const q = norm(query);
  const inCat = category ? CATEGORIES.find((c) => c.key === category)?.games ?? [] : null;
  return list.filter((g) => {
    if (inCat && !inCat.includes(g.id)) return false;
    if (players === 1) { if (!SOLO_GAMES.includes(g.id)) return false; }
    else if (players != null && !(players >= 8 ? g.max >= 8 : hallMin(g) <= players && players <= g.max)) return false;
    return !q || [g.title, g.en ?? "", g.tag].some((f) => norm(f).includes(q));
  });
}
const addedAt = (d: string) => Date.parse(d + "T00:00:00+09:00");
/** 「新」标签：上线 7 天内显示；或者它属于最近一批上线的游戏（之后还没有别的新游戏）。 */
export function isNewGame(g: Pick<Game, "added">, all: Pick<Game, "added">[] = GAMES, now = Date.now()) {
  if (!g.added) return false;
  const latest = Math.max(...all.map((x) => (x.added ? addedAt(x.added) : 0)));
  return now - addedAt(g.added) < 7 * DAY || addedAt(g.added) === latest;
}

const img = (src: string, fit: "cover" | "contain" = "cover") => <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: fit }} />;
const DecryptoCover = () => <div aria-hidden="true" style={{ position: "relative", width: "100%", height: "100%", background: "radial-gradient(120% 100% at 50% 20%, #1f3050, #0d1628 60%, #070d19)", display: "grid", placeItems: "center", overflow: "hidden" }}><div style={{ display: "flex", gap: "3%", padding: "4% 6%", borderRadius: 12, background: "#041714", boxShadow: "inset 0 0 0 3px #0a2b26, 0 12px 26px rgba(0,0,0,.5)", marginTop: "-14%" }}>{["3", "1", "4"].map((d, i) => <span key={i} style={{ fontFamily: "ui-monospace, Menlo, monospace", fontWeight: 900, fontSize: "min(13vw,58px)", color: i === 1 ? "#ffb547" : "#35e0c8", textShadow: "0 0 14px currentColor" }}>{d}</span>)}</div><b style={{ position: "absolute", bottom: "12%", fontSize: "min(10vw,44px)", fontWeight: 900, color: "#f3eee2", letterSpacing: ".1em", textShadow: "0 2px 12px rgba(0,0,0,.6)" }}>截码战</b></div>;
const SpotsCover = () => <div aria-hidden="true" style={{ position: "relative", width: "100%", height: "100%", background: "linear-gradient(#fbf5e9 62%, #6fae43 62%, #6fae43 70%, #8a5a37 70%)", overflow: "hidden" }}>{[3, 6, 1, 5].map((v, i) => <svg key={i} viewBox="0 0 100 100" style={{ position: "absolute", left: `${10 + i * 21}%`, top: i % 2 ? "14%" : "24%", width: "19%", transform: `rotate(${(i - 1.5) * 12}deg)`, filter: "drop-shadow(0 4px 6px rgba(60,40,20,.25))" }}><rect x="3" y="3" width="94" height="94" rx="22" fill="#fff" stroke="#e3d8c4" strokeWidth="2" />{({ 1: [[50, 50, 15]], 3: [[27, 27, 10], [51, 52, 11], [74, 74, 10]], 5: [[27, 27, 9], [73, 27, 9], [50, 50, 10], [27, 73, 9], [73, 73, 9]], 6: [[29, 24, 8.5], [71, 24, 8.5], [29, 50, 8.5], [71, 50, 8.5], [29, 76, 8.5], [71, 76, 8.5]] } as Record<number, number[][]>)[v].map(([x, y, r], k) => <ellipse key={k} cx={x} cy={y} rx={r * 1.08} ry={r * 0.9} transform={`rotate(${k * 37} ${x} ${y})`} fill="#1f1a17" />)}</svg>)}<b style={{ position: "absolute", left: 0, right: 0, bottom: "36%", textAlign: "center", fontSize: "min(10vw,42px)", fontWeight: 900, color: "#2b2420", letterSpacing: ".06em", textShadow: "0 3px 0 #fff" }}>狗运当骰</b><span style={{ position: "absolute", right: "8%", bottom: "8%", fontSize: "min(9vw,36px)" }}>🐕</span></div>;
const TwinsCover = () => <div aria-hidden="true" style={{ position: "relative", width: "100%", height: "100%", background: "radial-gradient(120% 100% at 50% 30%, #1d4a45, #12302d 60%, #0a1c1a)", display: "grid", placeItems: "center", overflow: "hidden" }}>{["🌵", "🦔", "🍋", "🌙"].map((e, i) => <span key={i} style={{ position: "absolute", left: `${12 + i * 20}%`, top: i % 2 ? "14%" : "22%", width: "22%", aspectRatio: "1", background: "#fbf6ea", borderRadius: 8, boxShadow: "0 2px 0 #d9ccb2, 0 10px 18px rgba(0,0,0,.45)", display: "grid", placeItems: "center", fontSize: "min(9vw,40px)", transform: `rotate(${(i - 1.5) * 8}deg)` }}>{e}</span>)}<b style={{ position: "absolute", bottom: "12%", fontSize: "min(10vw,44px)", fontWeight: 900, color: "#f2c45a", letterSpacing: ".08em", textShadow: "0 2px 12px rgba(0,0,0,.5)" }}>双胞胎</b></div>;
const CrimeSceneCover = ({ kind }: { kind: "card" | "wide" }) => <div className={`cs-hall-cover ${kind}`} aria-hidden="true"><span className="cs-hall-board"><i /><i /><i /><i /><i /><i /></span><span className="cs-hall-card clue" /><span className="cs-hall-card means" /><img className="cs-hall-art" src={coverUrl("crime-scene-cover")} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} /><span className="cs-hall-title"><b>犯罪现场</b><small>DECEPTION</small></span></div>;
/** 「更新」标签：大更新后 7 天内显示；正在显示「新」的游戏不再叠加「更新」。 */
export function isUpdatedGame(g: Pick<Game, "added" | "updated">, all: Pick<Game, "added">[] = GAMES, now = Date.now()) {
  if (!g.updated || isNewGame(g, all, now)) return false;
  const d = now - addedAt(g.updated);
  return d >= 0 && d < 7 * DAY;
}

/** 加群：群满 200 人后不能扫码进，改放站长个人微信码（apps/web/public/assets/brand/wechat-owner.jpg，不会过期），加好友后由站长拉进群（2026-12-19）。 */

export const GAMES: Game[] = [
  { id: "wft", added: "2027-01-02", title: "巫师飞塔", en: "Wandering Towers", min: 1, max: 6, tag: "记忆 · 走位", time: "30–45 分钟", blurb: "塔会走路，还会一座叠一座，把巫师压在底下。送自己的巫师进乌鸦堡，趁机盖住别人装满药水，还能施法把局面搅乱。别忘了自己人压在哪一层。", art: img("/assets/hall/wft-card.webp"), bg: "#241f5c", fill: true, online: "/?game=wft", join: (c) => "/?game=wft&room=" + c.toUpperCase() },
  { id: "fc", added: "2027-01-02", title: "第一类接触", en: "First Contact", min: 2, max: 7, tag: "学外星话 · 猜礼物", time: "20–40 分钟", blurb: "外星人落在古埃及，只会写星文。地球人指着东西一个字一个字地学，记在笔记里，再猜他们想要什么礼物。说话的字幕照你自己的笔记翻，记错了它也跟着错。人不够能加电脑。", art: img("/assets/hall/fc-card.webp"), bg: "#e59a4f", fill: true, online: "/?game=fc", join: (c) => "/?game=fc&room=" + c.toUpperCase() },
  { id: "bw", added: "2027-01-02", title: "百万美金", en: "Millions of Dollars", min: 3, max: 9, tag: "谈判 · 吹牛", time: "20–40 分钟", blurb: "一伙人一起抢银行。每人暗中选一个身份，撞了身份就一起出局，所以得谈：出钱请人走，或者收钱走人，嘴上说的可以是假的。留下的人分赃。有 2016、2024 两个版本，人不够能加电脑。", art: img("/assets/hall/bw-card.webp"), bg: "#8b3f1f", fill: true, online: "/?game=bw", join: (c) => "/?game=bw&room=" + c.toUpperCase() },
  { id: "moa", added: "2027-01-02", title: "现代艺术", en: "Modern Art", min: 2, max: 5, tag: "拍卖 · 手牌", time: "45–60 分钟", blurb: "你是画商，也是买家。每人 100 万，轮流把手里的画挂上墙拍卖：公开喊价、一轮定输赢、暗标、定价，还有两幅一起卖。同一位画家挂满五幅，这一季就收场，最红的三位才值钱。四季以后钱最多的人赢。70 幅画全是本站自己画的，人不够能加电脑。", art: img("/assets/hall/moa-card.webp"), bg: "#efe8dd", fill: true, online: "/?game=moa", join: (c) => "/?game=moa&room=" + c.toUpperCase() },
  { id: "gd", added: "2027-01-01", title: "掼蛋", en: "Guandan", min: 4, max: 6, tag: "两两搭档 · 升级", time: "20–60 分钟", blurb: "四个人两副牌，对家是搭档。谁先出完谁是头游，一队从 2 升到 A，先打过 A 就赢。攒够炸弹就往桌上掼。还能玩团团转、六人局、不洗牌，人不够可以加电脑。", art: img("/assets/hall/gd-card.webp"), bg: "#1f6b52", fill: true, online: "/?game=gd", join: (c) => "/?game=gd&room=" + c.toUpperCase() },
  { id: "sky", added: "2026-12-31", title: "天合小队", en: "Sky Team", min: 2, max: 2, tag: "双人合作 · 骰子", time: "15–20 分钟", blurb: "两个人开一架客机，一个机长，一个副机长。先商量怎么飞，掷完骰就不能再说话，轮流把骰子放上仪表盘：扳平机身、推油门、请走前面的飞机、放起落架。七轮以内要稳稳停在跑道上。59 条航线一条比一条难，飞成会自动存档，没人陪也能和电脑飞。", art: img("/assets/hall/sky-card.webp"), bg: "#1c252b", fill: true, online: "/?game=sky", join: (c) => "/?game=sky&room=" + c.toUpperCase() },
  { id: "ed", added: "2026-12-31", title: "永恒牌", en: "Eternal Decks", min: 1, max: 4, tag: "合作 · 手牌", time: "30–60 分钟", blurb: "大家是一队，轮流把手牌接进三行场地，放满一行就叫醒一个永恒族。它送来一整副牌，也带来一道诅咒，要做颗宝石才能解开。手牌不能说，只能用圆片提示队友。七章一章比一章难，打过的会自动存档，人不够能加电脑。", art: img("/assets/hall/ed-card.webp"), bg: "#14100f", fill: true, online: "/?game=ed", join: (c) => "/?game=ed&room=" + c.toUpperCase() },
  { id: "ct", added: "2026-12-31", title: "卡坦岛", en: "CATAN", min: 2, max: 6, tag: "经典 · 交易建设", time: "60–90 分钟", blurb: "在一座小岛上铺路、盖村庄、升城市。掷出几点，那块地就给旁边的人发资源；缺什么就和朋友谈条件换。先凑够分的人赢。航海家、城市与骑士、商人与蛮族、探险家与海盗都能玩，人不够可以加电脑。", art: img("/assets/hall/ct-card.webp"), bg: "#0f5a73", fill: true, online: "/?game=ct", join: (c) => "/?game=ct&room=" + c.toUpperCase() },
  { id: "mb", added: "2026-12-30", title: "夺心魔虫", en: "Mindbug", min: 2, max: 2, tag: "双人对战 · 卡牌", time: "10–20 分钟", blurb: "两个人派怪兽对打，先把对方三条命打光就赢。每人有两只夺心魔虫：对手打出一只厉害的，你可以当场抢过来。所以好牌什么时候出，得想一想。没有人陪，也能和电脑打。", art: img("/assets/hall/mb-card.webp"), bg: "#4a2a72", fill: true, online: "/?game=mb", join: (c) => "/?game=mb&room=" + c.toUpperCase() },
  { id: "mt", added: "2026-12-29", title: "吸爆松饼", en: "Muffin Time", min: 2, max: 8, tag: "派对 · 互坑", time: "10–20 分钟", blurb: "手里正好 10 张牌，就喊「松饼时间」，守到下一次轮到自己就赢。别人会想尽办法多塞你一张、少你一张：抽牌、换牌、埋陷阱、让你闭嘴。230 张怪牌，有的还要抢按、猜拳、投票。人不够能加电脑。", art: img("/assets/hall/mt-card.webp"), bg: "#1767b8", fill: true, online: "/?game=mt", join: (c) => "/?game=mt&room=" + c.toUpperCase() },
  { id: "camel", title: "骆驼大赛", en: "Camel Up", min: 2, max: 10, tag: "竞速 · 预测", blurb: "骆驼叠在一起，上面的搭便车。抢票、使坏，悄悄押谁夺冠、谁垫底。五种玩法任选。", art: img("/assets/hall/camel-card.webp"), bg: "#eda443", fill: true, added: "2026-12-28", time: "20–30 分钟", online: "/camel.html", join: c => "/camel.html?room="+encodeURIComponent(c) },
  { id: "ds", added: "2026-12-28", title: "深海任务", en: "The Crew: Mission Deep Sea", min: 3, max: 5, tag: "合作 · 吃墩", time: "5–20 分钟", blurb: "跟着首家出牌，把关键的一墩送给队友。每个人只能用一次声纳，公开一张手牌。3–5 人可直接开房；双人从独立桌开始。", art: img("/assets/hall/ds-card.webp"), bg: "#12348f", fill: true, online: "/deep-sea.html", join: (c) => "/deep-sea.html?room=" + encodeURIComponent(c.toLowerCase()) },
  { id: "mq", added: "2026-12-28", title: "化妆舞会", en: "Mascarade", min: 4, max: 12, tag: "身份推理 · 吹牛", time: "20–30 分钟", blurb: "面具换来换去，没人说得准自己是谁。说一句「我是国王」，没人反对就拿钱。先攒到 13 枚金币赢，人不够能加电脑。", art: img("/assets/hall/mq-card.webp"), bg: "#e6877f", fill: true, online: "/?game=mq", join: (c) => "/?game=mq&room=" + c.toUpperCase() },
  { id: "mz", added: "2026-12-27", title: "似帽非帽", en: "That's Not a Hat", min: 2, max: 8, tag: "记忆 · 送礼物", time: "10–15 分钟", blurb: "记住礼物，扣过来照箭头送。别人说这是牙刷，你信吗？不信就翻开，谁错谁留下。", art: img("/assets/hall/mz-card.webp"), bg: "#f6b52e", fill: true, online: "/?game=mz", join: (c) => "/?game=mz&room=" + c.toUpperCase() },
  { id: "rose", added: "2026-12-27", title: "血与刃的白蔷薇", en: "Blades & Rose", min: 5, max: 10, tag: "身份 · 暗出", time: "20–40 分钟", blurb: "金币交给谁，谁就发动水晶。暗中送出白蔷薇，别让它和血刃一起翻开。可加电脑。", art: img("/assets/rose/key.webp"), bg: "#191723", fill: true, online: "/?game=rose", join: (c) => "/?game=rose&room=" + c.toUpperCase() },
  { id: "hg", added: "2026-12-26", title: "德国心脏病", en: "Halli Galli", min: 2, max: 6, tag: "抢铃 · 比手速", time: "5–10 分钟", blurb: "轮流翻牌，桌上同一种水果正好 5 个，就抢着拍铃。抢到的拿走全桌的牌，拍错了要赔。人不够能加电脑。还有小丑、极限、音乐派对三种玩法。", art: img("/assets/hall/hg-card.webp"), bg: "#2f6f6c", fill: true, online: "/?game=hg", join: (c) => "/?game=hg&room=" + c.toUpperCase() },
  { id: "clever", added: "2026-12-26", title: "聪明绝顶", en: "Ganz schön clever", min: 1, max: 4, tag: "掷骰 · 连锁策略", time: "30 分钟", blurb: "六颗骰子，五色连锁。单人、同屏或邀请好友联机，挑战九张计分盘。", art: <img src="/clever/cover.svg" alt="" style={{width:"100%"}} />, bg: "#083c39", fill: true, online: "/clever/station.html", join: (code) => "/clever/table.html?room=" + encodeURIComponent(code.toUpperCase()) },
  { id: "dy", added: "2026-12-27", title: "小动物大眼萌", en: "Collect!", min: 2, max: 5, tag: "凑动物", time: "15 分钟", blurb: "翻一张大眼睛小动物，放到自己那列的左边或右边，再用它的本事叼走、挪动、换掉别人的牌。四张连着、凑齐七种，或者摆出三对就赢一轮，攒够两枚半冠赢下全场。人不够能加电脑，四个人还能两两一队。", art: img("/assets/hall/dy-card.webp"), bg: "#2b3a78", fill: true, online: "/?game=dy", join: (c) => "/?game=dy&room=" + c.toUpperCase() },
  { id: "fn", added: "2026-12-26", title: "方鸟", en: "CuBirds", min: 1, max: 5, tag: "凑鸟群", time: "20 分钟", blurb: "四排栏杆上站满了方方正正的小鸟。把手里同一种鸟放到一排的头或尾，夹在中间的全归你。攒够一群就能收藏，先收齐七种，或者两种各三只就赢。人不够能加电脑，也能一个人对罗宾。", art: img("/assets/hall/fn-card.webp"), bg: "#4fb0ea", fill: true, online: "/?game=fn", join: (c) => "/?game=fn&room=" + c.toUpperCase() },
  { id: "tg", added: "2026-12-26", title: "纸牌帮", en: "The Gang", min: 3, max: 10, tag: "合作 · 德州扑克", time: "15–30 分钟", blurb: "一伙人合作的德州扑克。谁也不能说自己的牌，只能靠拿筹码告诉大家自己排第几，拿错了还能从别人手里换。从弱到强全排对，金库就开。有挑战、专家和八种牌局，人不够能加电脑。", art: img("/assets/hall/tg-card.webp"), bg: "#1d4a4e", fill: true, online: "/?game=tg", join: (c) => "/?game=tg&room=" + c.toUpperCase() },
  { id: "bb", added: "2026-12-25", title: "炸弹克星", en: "Bomb Busters", min: 2, max: 5, tag: "合作 · 推理", time: "10–30 分钟", blurb: "大家一起拆弹。自己的线自己看得见，队友的线要靠提示猜，两根一样的才能一起剪，剪到红线就爆炸。66 关，从只有六个数字的训练打起，一路加上红线、装备、约束和小机器人，人不够能加电脑。", art: img("/assets/hall/bb-card.webp"), bg: "#1f6b62", fill: true, online: "/?game=bb", join: (c) => "/?game=bb&room=" + c.toUpperCase() },
  { id: "pq", added: "2026-12-25", title: "动物礼仪师", en: "Petiquette", min: 2, max: 6, tag: "默契 · 找规律", time: "10–15 分钟", blurb: "墙上挂着五张戴帽子的动物肖像，还空着一格。你觉得该挂哪张？没有标准答案，和别人挂得一模一样才得分。也可以大家一起猜一个人的心思。人不够能加电脑。", art: img("/assets/hall/pq-card.webp"), bg: "#234a3d", fill: true, online: "/?game=pq", join: (c) => "/?game=pq&room=" + c.toUpperCase() },
  { id: "tt", added: "2026-12-25", title: "时序谜局", en: "Take Time", min: 2, max: 4, tag: "合作 · 默契", time: "每关 5–10 分钟", blurb: "先一起商量，看了牌就不能再说话。每人把日牌、月牌暗着放到钟面六个时段，让点数一圈只增不减，钟才会打开。四十面钟一关比一关难，加上「幻影」四面，人不够能加电脑。", art: img("/assets/hall/tt-card.webp"), bg: "#1f3350", fill: true, online: "/?game=tt", join: (c) => "/?game=tt&room=" + c.toUpperCase() },
  { id: "wl", added: "2026-12-25", title: "森森不息", en: "Forest Shuffle", min: 2, max: 5, tag: "种树 · 搭配得分", time: "40–60 分钟", blurb: "种下一棵棵树，让鹿、狐狸、猫头鹰、蝴蝶和蘑菇住到树的四面。手牌既是住户也是费用，付对颜色还有奖励。第三场雪落下，这一年就结束，比谁的森林最热闹。能加高山、林缘扩展，人不够能加电脑。", art: img("/assets/hall/wl-card.webp"), bg: "#dfeec8", fill: true, online: "/?game=wl", join: (c) => "/?game=wl&room=" + c.toUpperCase() },
  { id: "gc", added: "2026-12-25", title: "无间风云", en: "Good Cop Bad Cop", min: 4, max: 8, tag: "身份 · 对峙", time: "10–30 分钟", blurb: "警队里有内鬼。每人三张底细，决定你是忠诚还是变节。查别人、拿枪、瞄准，把对方的首领打倒就赢，全程能说真话也能骗人。能选潜伏战线、晋升、僵尸三种扩展，人不够能加电脑。", art: img("/assets/hall/gc-card.webp"), bg: "#23375b", fill: true, online: "/?game=gc", join: (c) => "/?game=gc&room=" + c.toUpperCase() },
  { id: "ld", added: "2026-12-25", title: "神秘导语", en: "Landmarks", min: 2, max: 10, tag: "猜词 · 丛林寻宝", time: "15–20 分钟", blurb: "只有向导看得到整座岛，一次只能给一个词。大家猜这个词该挨着哪个旧词，翻开丛林找宝藏，避开陷阱和诅咒，再赶在水喝完前离岛。人多可以分两队抢宝藏。", art: img("/assets/hall/ld-card.webp"), bg: "#0f6b78", fill: true, online: "/?game=ld", join: (c) => "/?game=ld&room=" + c.toUpperCase() },
  { id: "sp", added: "2026-12-02", updated: "2026-12-25", title: "狗运当骰", en: "Spots", min: 1, max: 4, tag: "骰子 · 推运气", time: "20 分钟", blurb: "掷骰子填满狗狗身上的斑点，放不下的只能埋进院子——院子超过 7 点就「爆院」，没完成的狗全部清空！选把戏、花骨头重掷，先完成 6 只狗的人赢。可以单人挑战 Aila。", art: <SpotsCover />, bg: "#fbf5e9", fill: true, online: "/?game=sp", join: (c) => "/?game=sp&room=" + c.toUpperCase() },
  { id: "rt", added: "2026-12-23", title: "大富翁", min: 2, max: 8, tag: "棋盘 · 经营", time: "30–90 分钟", blurb: "绕着手绘小镇掷骰子，买地盖楼收租，炒股票、用道具坑朋友，路上还有三十多款小游戏大家一起比。两张地图，47 种道具，人不够可以加电脑。手机横过来玩。", art: img("/assets/hall/rt-card.webp"), bg: "#cfe6b4", fill: true, online: "/?game=rt", join: (c) => "/?game=rt&room=" + c.toUpperCase() },
  { id: "dbd", updated: "2026-12-25", title: "黎明杀机", en: "桌游版", min: 3, max: 5, tag: "非对称对抗", blurb: "逃生者修好发电机逃出大门，杀手要把他们挂上钩子。每个人只看得到自己的秘密移动牌。", art: <img src="/assets/brand_lantern-252.webp" alt="" style={{ width: 84, height: 84 }} />, bg: "#2a2420", online: "/?online=1", join: (c) => `/?room=${c}`, extra: <a href="/?hotseat=1">同一台设备轮流玩</a> },
  { id: "fv", added: "2026-12-24", title: "Flip 7 复仇版", en: "Flip 7: With a Vengeance", min: 3, max: 10, tag: "运气 · 互坑", time: "20 分钟", blurb: "《Flip 7》的续作，照样一张张翻牌赌胆，但这回谁都别想安心：偷牌、换牌、弃牌、逼人连翻四张，停了牌也躲不掉。倒霉 7 清空你面前的牌，归零让你一分没有，凑满 7 张才能翻身。可开残酷模式，分数能打成负的。人不够可以加电脑。", art: img("/assets/hall/fv-card.webp"), bg: "#7a1424", fill: true, online: "/?game=fv", join: (c) => "/?game=fv&room=" + c.toUpperCase() },
  { id: "ss", updated: "2026-12-24", title: "汽水走私犯", en: "Soda Smugglers", min: 3, max: 8, tag: "吹牛 · 推理", blurb: "秘密装好手提箱，和缉私警长斗智，带着汽水顺利过关。", art: img("/assets/soda-smugglers/box-logo.webp", "contain"), bg: "#3d2b4a", online: "/?game=ss", join: (c) => "/?game=ss&room=" + c.toUpperCase() },
  { id: "lv", added: "2026-12-24", title: "拉斯维加斯", en: "Las Vegas", min: 2, max: 8, tag: "骰子 · 抢钞票", time: "20–45 分钟", blurb: "掷一把骰子，挑一个点数全押进那家赌场。骰子最多的拿走最大的钞票，打平的谁都没有，只放一颗也可能捡到大钱。能选豪华版、经典版和 2025 新版，豪华版还有猜大小、彩池、包场等 16 种特别玩法。人不够能加电脑。", art: img("/assets/hall/lv-card.webp"), bg: "#7c3456", fill: true, online: "/?game=lv", join: (c) => "/?game=lv&room=" + c.toUpperCase() },
  { id: "mi", added: "2026-12-24", title: "美味水果串", en: "Miams", min: 1, max: 5, tag: "骰子 · 凑水果", time: "20–40 分钟", blurb: "掷骰子凑水果，一样的串成一串，喂饱你的仓鼠。掷出叉，对手就得划掉格子，说不定反而帮了他。攒星星买能力牌，先吃满 50 颗爱心就收摊。一个人可以和仓鼠亚瑟比，人不够也能加电脑。", art: img("/assets/hall/mi-card.webp"), bg: "#2fa893", fill: true, online: "/?game=mi", join: (c) => "/?game=mi&room=" + c.toUpperCase() },
  { id: "nd", updated: "2026-12-24", title: "脑洞量表", en: "Top Ten", min: 4, max: 9, tag: "合作 · 派对", blurb: "一个数字，一张答题卡。队长看卡把大家从小到大排好，或者一个一个点人翻牌，一起闯过五轮。", art: img("/assets/naodong-scale/box.webp", "contain"), bg: "#1d6a73", online: "/?game=nd", join: (c) => "/?game=nd&room=" + c.toUpperCase() },
  { id: "ag", added: "2026-12-23", title: "农场主", en: "Agricola", min: 1, max: 6, tag: "策略 · 经营", time: "每人约 30 分钟", blurb: "夫妻俩从两间木屋起家：开荒种地、围牧场养牲口、盖房添人口，还得让全家每次收获都吃得上饭。1000 多张职业和小改良，每局摸到的都不一样。可以加上沼泽、父母、四季、灌溉，四个人还能两人一队；一个人能玩单人局，人不够也能加电脑。", art: img("/assets/hall/ag-card.webp"), bg: "#f0e5c7", fill: true, online: "/?game=ag", join: (c) => "/?game=ag&room=" + c.toUpperCase() },
  { id: "dc", added: "2026-12-02", updated: "2026-12-23", title: "截码战", en: "Decrypto", min: 4, max: 8, tag: "团队 · 猜词推理", time: "30 分钟", blurb: "两队各有 4 个秘密关键词。加密者用 3 条线索把密码传给队友，对手却在旁边偷听截获——线索要让自己人懂，又不能被对手看穿。", art: <DecryptoCover />, bg: "#0d1628", fill: true, online: "/?game=dc", join: (c) => "/?game=dc&room=" + c.toUpperCase() },
  { id: "cr", added: "2026-12-16", updated: "2026-12-23", title: "胡闹咖啡厅", en: "Coffee Rush", min: 2, max: 4, tag: "策略 · 路线与订单", time: "约 30 分钟", blurb: "在共享备料格上挑路线，把食材装进三只杯子，在客人等不及走掉之前端出去。", art: img("/assets/hall/cr-card.webp"), bg: "#315a4b", fill: true, online: "/?game=cr", join: c=>"/?game=cr&room="+c.toUpperCase() },
  { id: "tp", updated: "2026-12-23", title: "传情画意", min: 3, max: 10, tag: "画画 · 派对", blurb: "一句话变成一幅画，再变成一句话。最后一起翻开跑偏的传话本。", art: <TelephoneCover logo={false} />, bg: "#3a2a7a", fill: true, online: "/?game=tp", join: (c) => "/?game=tp&room=" + c },
  { id: "jx", added: "2026-11-30", updated: "2026-12-23", title: "JinxO", en: "JinxO", min: 4, max: 8, tag: "派对 · 文字联想", time: "30 分钟", blurb: "同一个话题，每人写三个答案填进 3×3 答题板。和别人想到一块就得分，正好只和一个人撞上就是 JinxO！", art: img("/assets/jinxo/cover.webp"), bg: "#e8407a", fill: true, online: "/?game=jx", join: (c) => "/?game=jx&room=" + c.toUpperCase() },
  { id: "tw", added: "2026-12-01", updated: "2026-12-23", title: "双胞胎", en: "Twins", min: 3, max: 8, tag: "派对 · 图片联想", time: "20 分钟", blurb: "11 张图，90 秒，每人偷偷配成 5 对、剩 1 张烂苹果。和越多人想到一块分越高——没有标准答案，揭晓时一起吐槽脑洞。", art: <TwinsCover />, bg: "#f1ebe0", fill: true, online: "/?game=tw", join: (c) => "/?game=tw&room=" + c.toUpperCase() },
  { id: "ab", added: "2026-12-23", title: "出包魔法师", en: "Abraca…What?", min: 2, max: 5, tag: "推理 · 赌运气", time: "约 20 分钟", blurb: "自己的法术石自己看不见，别人全看得见。大声念一个法术：手里有就放出去，还能接着念；没有就炸到自己。扔火球、召巨龙、偷看秘密石，先爬到塔顶的人赢。人不够可以加电脑。", art: img("/assets/hall/ab-card.webp"), bg: "#fa839b", fill: true, online: "/?game=ab", join: (c) => "/?game=ab&room=" + c.toUpperCase() },
  { id: "aw", added: "2026-12-23", title: "出包魔法师：我是谁", en: "Abraca Who?", min: 3, max: 6, tag: "推理 · 决斗", time: "约 15 分钟", blurb: "《出包魔法师》的续作。闯进幽灵宅邸，你头上多了一个只有别人看得见的身份。猜出自己是谁就能用他的本事，猜错就掉血；也可以直接找人决斗，翻开比大小。先集齐 7 颗宝石的人赢。人不够可以加电脑。", art: img("/assets/hall/aw-card.webp"), bg: "#0e7c79", fill: true, online: "/?game=aw", join: (c) => "/?game=aw&room=" + c.toUpperCase() },
  { id: "gh", added: "2026-12-23", title: "奥地利大饭店", en: "Grand Austria Hotel", min: 1, max: 4, tag: "策略 · 经营", time: "50–100 分钟", blurb: "在维也纳开一家大饭店：拿骰子备餐、备房间、雇员工，把客人一位位送进房间，还得讨皇帝欢心。含「华尔兹」扩展的舞会、名人、各家酒店等五个模块，想开哪个开哪个。一个人可以挑战官方单人对手，人不够也能加电脑。", art: img("/assets/hall/gh-card.webp"), bg: "#c9d2b4", fill: true, online: "/?game=gh", join: (c) => "/?game=gh&room=" + c.toUpperCase() },
  { id: "we", added: "2026-12-23", title: "狼人真言", en: "Werewords", min: 2, max: 20, tag: "猜词 · 隐藏身份", time: "10 分钟", blurb: "村长心里有个词，只能回答「是」或「不是」。大家抢着提问，狼人知道答案却在带偏你。猜中了，狼人还能靠认出先知翻盘；没猜中，就投票抓狼。打字和语音都能玩。", art: img("/assets/hall/we-card.webp"), bg: "#27418a", fill: true, online: "/?game=we", join: (c) => "/?game=we&room=" + c.toUpperCase() },
  { id: "crime-scene", updated: "2026-12-23", added: "2026-11-21", title: "犯罪现场", en: "Deception: Murder in Hong Kong", min: 4, max: 12, tag: "推理 · 隐藏身份", time: "20 分钟", blurb: "鉴证专家只能用场景板给出提示。调查员要在公开的证物和行凶手法中找出真正的组合，凶手与帮凶会混在讨论中误导大家。", art: <CrimeSceneCover kind="card" />, bg: "#30201c", fill: true, online: "/?game=crime-scene", join: (c) => `/?game=crime-scene&room=${c.toUpperCase()}` },
  { id: "hw", added: "2026-12-10", updated: "2026-12-23", title: "画物语", en: "Hua Wu Yu", min: 3, max: 12, tag: "派对 · 看图说故事", time: "30 分钟", blurb: "说书人看着手里的一张图说一句话，大家各挑一张最像的图混进去，再投票找出说书人那张。说得太直白、太玄都拿不到分——要有人懂、有人不懂。支持打字或语音。", art: img("/assets/hall/hw-card.webp"), bg: "#1a2144", fill: true, online: "/?game=hw", join: (c) => "/?game=hw&room=" + c.toUpperCase() },
  { id: "ma", updated: "2026-12-23", title: "魔法运动员", en: "Magical Athlete", min: 2, max: 8, tag: "赛跑 · 选秀", blurb: "选秀怪咖选手，每场派上场比赛。香蕉让人滑倒、巨婴挡住整条跑道。", art: img("/assets/magical-athlete/lobby/cover.webp"), bg: "#2c6a3a", fill: true, online: "/?game=ma", join: (c) => `/?game=ma&room=${c}` },
  { id: "nm", added: "2026-12-10", updated: "2026-12-23", title: "牛头王", en: "6 nimmt!", min: 1, max: 10, tag: "卡牌 · 同时出牌", time: "20 分钟", blurb: "所有人同时暗出一张牌，翻开后从小到大接到桌上四排里——谁放成第 6 张，就得把前 5 张连牛头一起吞下。牛头最少的人赢。含传牌、可变排长、30 周年四张粉丝牌和合作模式「击败水牛」。", art: <SixNimmtCover />, bg: "#f3b13f", fill: true, online: "/?game=nm", join: (c) => "/?game=nm&room=" + c.toUpperCase() },
  { id: "rk", updated: "2026-12-23", title: "拉密", en: "Rummikub", min: 2, max: 6, tag: "数字组合", blurb: "同色连成顺子，同数凑成一组。拆开桌面的可能，把手中的牌全部打出去。", art: img("/assets/rummikub/box-classic.webp", "contain"), bg: "#1f4d3a", online: "/?game=rk", join: (c) => "/?game=rk&room=" + c.toUpperCase() },
  { id: "sk", added: "2026-11-19", updated: "2026-12-23", title: "骷髅王", en: "Skull King", min: 2, max: 8, tag: "猜墩 · 卡牌", time: "30 分钟", blurb: "每轮先猜自己能赢几墩，正好猜中才得分。海盗压数字、骷髅王压海盗、美人鱼诱捕骷髅王。", art: img("/assets/skullking/board/cover.webp"), bg: "#2a1a10", fill: true, online: "/?game=sk", join: (c) => "/?game=sk&room=" + c.toUpperCase() },
  { id: "xb", updated: "2026-12-23", title: "瞎掰王", min: 3, max: 10, tag: "冷知识 · 语音推理", blurb: "谁知道真正答案，谁又在一本正经地瞎掰？配合语音，一起找出老实人。", art: img("/assets/xiabaiwang-v4/host-1.webp"), bg: "#1b1d2b", fill: true, online: "/?game=xb", join: (c) => "/?game=xb&room=" + c.toUpperCase() },
  { id: "fl", added: "2026-12-04", updated: "2026-12-23", title: "Flip 7", en: "Flip 7", min: 2, max: 10, tag: "运气 · 胆量", time: "20 分钟", blurb: "一张一张翻牌，数字越多分越高——可翻到和自己重复的数字就爆牌，本轮白干。凑满 7 张不同数字直接 +15！冻结对手、逼人连抽三张、第二次机会救命，先到 200 分的人获胜。", art: <Flip7Cover />, bg: "#123b52", fill: true, online: "/?game=fl", join: (c) => "/?game=fl&room=" + c.toUpperCase() },
  { id: "dd", added: "2026-12-01", updated: "2026-12-23", title: "秒懂", en: "Doodle Dash", min: 3, max: 7, tag: "派对 · 抢画", time: "20 分钟", blurb: "一人猜，其余人同时画同一个词。第一个画完拿金色圆柱，第二个拿骰子狂掷，掷出「停」所有人立刻放下笔。先翻最快那幅画，在哪一组猜中，那组画手和猜词者一起得分。", art: <DoodleDashCover />, bg: "#ffcb2e", fill: true, online: "/?game=dd", join: (c) => "/?game=dd&room=" + c.toUpperCase() },
  { id: "ek", added: "2026-12-18", updated: "2026-12-23", title: "炸弹猫", min: 2, max: 10, tag: "纸牌 · 派对", time: "15 分钟", blurb: "先出牌再摸牌，摸到炸弹猫就得拆除，拆不掉就出局，最后没炸的人赢。基础、双人、派对等 12 种版本可选，房主可在开局前用人机补位。", art: img("/assets/hall/ek-card.webp"), bg: "#46614d", fill: true, online: "/?game=ek", join: (code: string) => "/?game=ek&room=" + encodeURIComponent(code.toUpperCase()) },
  { id: "un", added: "2026-12-14", updated: "2026-12-23", title: "UNO", en: "UNO", min: 2, max: 10, tag: "纸牌 · 派对", time: "15 分钟", blurb: "出同色、同数字或同符号的牌，用跳过、反转、+2、万能+4 整下家，剩一张记得喊「UNO」，先出完的人赢，也可以选「全部打完才结束」排出名次。经典版可开叠加、7 换 0 传、抢出；无情版 +6 +10 随便叠，25 张直接出局。", art: img("/assets/hall/un-card.webp"), bg: "#d8262c", fill: true, online: "/?game=un", join: (c) => "/?game=un&room=" + c.toUpperCase() },
  { id: "nn", added: "2026-12-01", updated: "2026-12-23", title: "忍者之夜", en: "Night of the Ninja", min: 4, max: 11, tag: "推理 · 隐藏身份", time: "20 分钟", blurb: "莲花与仙鹤两派忍者暗中对决。轮抽忍者牌，夜里依次偷看、调包、暗杀——找出敌方首领并干掉他，还要小心别误伤自己人。", art: img("/assets/hall/nn-card.webp"), bg: "#1a1230", fill: true, online: "/?game=nn", join: (c) => "/?game=nn&room=" + c.toUpperCase() },
  { id: "ca", added: "2026-12-19", updated: "2026-12-23", title: "卡斯卡迪亚之旅", min: 1, max: 4, tag: "策略 · 拼图", time: "30–45 分钟", blurb: "每次挑一块栖息地和一只动物，把山川拼成自己的保护地。基础标准或家庭玩法 1–4 人，启用扩展地块后可到 6 人。", art: img("/assets/hall/ca-card.webp"), bg: "#305744", fill: true, online: "/?game=ca", join: (code: string) => "/?game=ca&room=" + encodeURIComponent(code.toUpperCase()) },
  { id: "cb", added: "2026-12-13", updated: "2026-12-23", title: "卡波", en: "Cabo", min: 2, max: 5, tag: "纸牌 · 记忆", time: "20 分钟", blurb: "每人 4 张牌扣着放，开局只能偷看 2 张。摸牌换掉大牌、偷看、侦察、和别人盲换，觉得自己点数最小就喊「Cabo」。打到 100 分，总分最少的人赢。房主可开专家模式、抢拍等玩法。", art: img("/assets/hall/cb-card.webp"), bg: "#efe6d2", fill: true, online: "/?game=cb", join: (c) => "/?game=cb&room=" + c.toUpperCase() },
  { id: "lc", added: "2026-12-23", title: "买单", en: "La Cuenta", min: 3, max: 8, tag: "纸牌 · 派对", time: "10–25 分钟", blurb: "一桌人轮流点菜，同一类只能越点越贵，接不上的人付整桌的钱。也可以趁便宜抢着买单，再被朋友加小费、拉着分账。有人钱花光就结束，剩钱最多的人赢。", art: img("/assets/hall/lc-card.webp"), bg: "#fc8323", fill: true, online: "/?game=lc", join: (c) => "/?game=lc&room=" + c.toUpperCase() },
  { id: "gm", added: "2026-12-14", updated: "2026-12-23", title: "璀璨宝石", en: "Splendor", min: 2, max: 4, tag: "策略 · 收集", time: "30 分钟", blurb: "扮演文艺复兴的宝石商人：拿宝石、买发展卡，买下的牌永久打折，越滚越快。攒够某几种颜色的牌，贵族会来拜访加分。先到 15 分的人触发最后一轮，分最高的赢。", art: img("/assets/hall/gm-card.webp"), bg: "#13252a", fill: true, online: "/?game=gm", join: (c) => "/?game=gm&room=" + c.toUpperCase() },
  { id: "sd", added: "2026-12-15", updated: "2026-12-23", title: "璀璨宝石·对决", en: "Splendor Duel", min: 2, max: 2, tag: "策略 · 双人", time: "30 分钟", blurb: "两个人的璀璨宝石：宝石摆在 5×5 的棋盘上，一次拿一条直线；用特权卷轴插队，买卡触发再来一回合、偷对手宝石等能力。先到 20 分、10 个皇冠或一种颜色 10 分就赢。可开「赝品商」扩展。", art: img("/assets/hall/sd-card.webp"), bg: "#2a1d10", fill: true, online: "/?game=sd", join: (c) => "/?game=sd&room=" + c.toUpperCase() },
  { id: "ll", added: "2026-12-16", updated: "2026-12-22", title: "情书", min: 2, max: 8, tag: "纸牌 · 推理", time: "20 分钟", blurb:"手中两张牌，只能留下一名送信人。偷看、交换或猜中对手，也能悄悄保住自己的信。普通房与跨游戏房间都能开；不同版本支持 2–8 人。", art:null, bg:"#523448", fill:true, online:"/?game=ll",join:code=>"/?game=ll&room="+code },
  { id: "az", added: "2026-12-22", title: "花砖物语", en: "Azul", min: 2, max: 4, tag: "策略 · 拼图", time: "30–45 分钟", blurb: "从圆盘里挑同色花砖，拼满自己的墙。一次收齐五款：花砖物语、夏日行宫、双人对决、彩绘玻璃、女王花园，连同各自的扩展都能选。", art: img("/assets/hall/az-card.webp"), bg: "#1d4f7c", fill: true, online: "/?game=az", join: (code: string) => "/?game=az&room=" + code.toUpperCase() },
  { id: "hm", added: "2026-12-20", updated: "2026-12-22", title: "自然和弦", en: "Harmonies", min: 1, max: 4, tag: "策略 · 拼图", time: "30 分钟", blurb: "每回合拿 3 枚彩色标记，叠出河流、山峦、树林和村庄，再按动物卡上的图案为它们安家。风景和动物都算分，单人也能挑战太阳数。", art: img("/assets/hall/hm-card.webp"), bg: "#e9dcab", fill: true, online: "/?game=hm", join: (c) => "/?game=hm&room=" + c.toUpperCase() },
  { id: "avalon", added: "2026-12-22", title:"阿瓦隆", en:"The Resistance: Avalon", min:5, max:10, tag:"组队投票", time:"约 30 分钟", blurb:"队长提名，圆桌逐席表决。远征失败时只知道混入几张失败票，不知道是谁投的。守住三次任务，还要保护梅林。", art:img("/assets/hall/avalon-card.webp"), bg:"#dfd5bf",fill:true,online:"/?game=avalon", join:c=>"/?game=avalon&room="+c.toUpperCase() },
  { id: "quest", added: "2026-12-22", title:"亚瑟传奇", en:"Quest", min:4, max:10, tag:"魔法令牌", time:"约 30 分钟", blurb:"领袖不经表决直接选人出征，并指定一人持有魔法令牌。任务失利后，最后的讨论与指认仍可能改变结局。", art:img("/assets/hall/quest-card.webp"), bg:"#cbd8d1",fill:true,online:"/?game=quest", join:c=>"/?game=quest&room="+c.toUpperCase() },
  { id: "pkm", added: "2026-12-18", title: "璀璨宝石：宝可梦", min: 2, max: 4, tag: "策略 · 收集", time: "30 分钟", blurb: "收集彩球、捕捉宝可梦，用它们的加成免费进化。率先到十八分的人触发最后一轮。韩版本体，少人可加练习搭档。可开同人扩展：超级进化、道具商店。", art: img("/assets/hall/pkm-card.webp"), bg: "#455d43", fill: true, online: "/?game=pkm", join: (code: string) => "/?game=pkm&room=" + encodeURIComponent(code.toUpperCase()) },
  { id: "scout", added: "2026-12-22", updated: "2026-12-22", title: "马戏星探", min: 2,max: 5, tag:"纸牌 · 组牌", time:"约 20 分钟", blurb:"手牌顺序不能改，靠演出压过对手，或从舞台两端挖走一张牌，把新团员插进正好的位置。支持双人独立规则和 3–5 人完整局。", art:null, bg:"#813f70", fill:true, online:"/?game=scout",join:code=>"/?game=scout&room="+code },
  { id: "di", added: "2026-12-16", title: "画里有鬼", en: "Drawing Impostor", min: 3, max: 12, tag: "画画 · 隐藏身份", time: "约 10 分钟", blurb: "大家各画一幅，偏有人只知道一半题目。画着画着偷学两笔，摊开就能看出是谁在装懂。3–12 人，含夜间淘汰和逐笔回放。", art: img("/assets/hall/di-card.webp"), bg: "#ccb6e6", fill: true, online: "/?game=di", join: (c) => "/?game=di&room=" + c.toUpperCase() },
  { id: "uc", added: "2026-12-15", title: "谁是卧底", en: "Undercover", min: 4, max: 12, tag: "派对 · 隐藏身份", time: "10–20 分钟", blurb: "人人拿到一张私密词卡，轮流描述，再秘密投票找出混进来的卧底。可选择多个原创主题词库，也可开白板局：没拿到词的人，要靠别人的线索藏好自己。", art: img("/assets/hall/uc-card.webp"), bg: "#142437", fill: true, online: "/?game=uc", join: (c) => "/?game=uc&room=" + c.toUpperCase() },
  { id: "cz", title: "猜字解底", min: 3, max: 6, tag: "聚会 · 猜字", time: "约 15 分钟", blurb: "每人拿到一个隐藏字，各给两个能组词的提示。猜中别人的字能得分，再找出能和每个人的字分别组词的中央谜底。3–6 人，含 200 张原创题。", art: img("/assets/hall/cz-card.webp"), bg: "#163835", fill: true, online: "/?game=cz", join: (c) => "/?game=cz&room=" + c.toUpperCase() },
  { id: "lt", added: "2026-12-12", title: "骗子酒馆", en: "Liar’s Tavern", min: 2, max: 8, tag: "卡牌 · 吹牛", time: "10 分钟", blurb: "经典和恶魔牌用 A、K、Q 和万能小丑互相试探。也可玩叫骰，看谁先识破虚报。", art: <LiarsTavernCover />, bg: "#33241d", fill: true, online: "/?game=lt", join: (c) => "/?game=lt&room=" + c.toUpperCase() },
  { id: "wm", added: "2026-12-10", title: "文字麻将", en: "Word Mahjong", min: 2, max: 8, tag: "文字 · 麻将", time: "15 分钟", blurb: "麻将的玩法，牌上是汉字。摸一张打一张，凑齐 14 个字拼成一句话、凑成 7 个两字词，或凑成 4 个三字词加 1 个两字词，就能喊胡——算不算数，由其他人投票决定。最多 8 人，人多时能胡好几个，按分算输赢。房主可设字池、胡法、谁能吃牌、要不要特殊牌。", art: img("/assets/hall/wm-card.webp"), bg: "#f8f2e4", fill: true, online: "/?game=wm", join: (c) => "/?game=wm&room=" + c.toUpperCase() },
  { id: "itb", title: "我是大老板", en: "I'm the Boss!", min: 3, max: 6, tag: "谈判 · 交易", added: "2026-12-09", blurb: "六大家族争夺 15 笔大生意。出差、挖人、抢老板，谈好分成才能成交。", art: <div style={{position:"relative",width:"100%",height:"100%",overflow:"hidden"}}><img src="/assets/im-the-boss/art/board-center.webp" alt="" loading="lazy" decoding="async" style={{width:"100%",height:"100%",objectFit:"cover"}} /><span style={{position:"absolute",inset:0,display:"grid",placeItems:"center",background:"linear-gradient(180deg,#091a2044,#091a20b8)",fontWeight:900,fontSize:38,lineHeight:1.1,color:"#f7d98c",textShadow:"0 4px 16px #000c",textAlign:"center"}}>我是<br/>大老板</span></div>, bg: "#123940", fill: true, online: "/?game=itb", join: c => `/?game=itb&room=${c.toUpperCase()}` },
  { id: "sc", added: "2026-12-05", title: "幸运四叶草", en: "So Clover!", min: 3, max: 6, tag: "文字 · 合作", time: "30 分钟", blurb: "每人写四个提示词，大家合作把卡牌拼回四叶草。旋转、摆放、猜词，一起挑战满分。", art: img("/assets/hall/sc-card.webp"), bg: "#dcebd2", fill: true, online: "/?game=sc", join: (c) => "/?game=sc&room=" + c.toUpperCase() },
  { id: "hd", added: "2026-12-04", title: "犯人在跳舞", en: "Criminal Dance", min: 3, max: 8, tag: "推理 · 隐藏身份", time: "10 分钟", blurb: "犯人就在我们之中——可犯人牌一直在大家手里换来换去。打出侦探问“你是犯人吗”，放神犬去咬，或者拿着不在场证明装无辜；犯人只要撑到最后一张打出去，就逃脱成功。", art: <img src="/assets/hall/hd-card.webp" alt="" />, bg: "#1b1118", fill: true, online: "/?game=hd", join: (c) => "/?game=hd&room=" + c.toUpperCase() },
  { id: "ps", added: "2026-12-01", title: "奥秘小队", en: "Présages", min: 4, max: 6, tag: "团队 · 出牌", time: "30 分钟", blurb: "分成小队、全程不许说话，只靠出牌互相读懂。每张牌都有独特效果：弃掉别人、交换手牌、改变谁赢。小队里有人只剩一张牌就赢下一轮。", art: <PresagesCover />, bg: "#1b1c55", fill: true, online: "/?game=ps", join: (c) => "/?game=ps&room=" + c.toUpperCase() },
  { id: "tc", added: "2026-12-01", title: "巨嘴鸟", en: "Tucano", min: 2, max: 4, tag: "卡牌 · 收集", time: "15 分钟", blurb: "三列水果牌，轮到你就整列拿走。每种水果计分不同，有的越多越香，有的一张就扣分。巨嘴鸟会帮你送牌、抢牌或把水果翻面藏起来。", art: <TucanoCover />, bg: "#4dae95", fill: true, online: "/?game=tc", join: (c) => "/?game=tc&room=" + c.toUpperCase() },
  { id: "ww", added: "2026-11-30", title: "一智千金", en: "Wits & Wagers", min: 3, max: 7, tag: "派对 · 冷知识", time: "25 分钟", blurb: "7 道数字冷知识题，人人写个答案摆上下注版——不知道答案也没关系，押中最接近的那个人就能赢钱！", art: null, bg: "#1b2758", fill: true, online: "/?game=ww", join: (c) => "/?game=ww&room=" + c.toUpperCase() },
  { id: "md", added: "2026-11-30", title: "喵电感应", en: "Maudit Mot Dit", min: 3, max: 6, tag: "派对 · 猜词", time: "30 分钟", blurb: "一人给提示、大家猜词——但必须在规定的第几条提示时正好猜中！太明显被抢答，太模糊没人懂。支持打字或语音。", art: null, bg: "#2b1942", fill: true, online: "/?game=md", join: (c) => "/?game=md&room=" + c.toUpperCase() },
  { id: "ba", added: "2026-11-24", title: "双黑A五十K", en: "Black A 510K", min: 4, max: 4, tag: "纸牌 · 隐藏阵营", blurb: "目前只支持 4 人局。四人抢分，边打牌边寻找队友。遇到问题或知道 6 人、8 人两副牌的具体规则，欢迎点首页「反馈」告诉我们。", art: <span style={{display:"grid",placeItems:"center",width:"100%",height:"100%",fontSize:"clamp(30px,11vw,54px)",fontWeight:800,color:"#f8edce",letterSpacing:2,textShadow:"0 3px 10px #0007"}}>A♠ A♣</span>, bg: "#174f3e", online: "/?game=ba", join: (c) => "/?game=ba&room=" + c.toUpperCase() },
  { id: "du", added: "2026-11-19", title: "反转王牌", en: "Dnup", min: 2, max: 6, tag: "爬梯出牌", time: "15 分钟", blurb: "每张牌上下两个数字，牌一回到手里就反转。压过别人、塞牌、拿牌或整手翻转——最先出完的人得分。", art: img("/assets/dnup/cover.webp"), bg: "#111713", fill: true, online: "/?game=du", join: (c) => "/?game=du&room=" + c.toUpperCase() },
  { id: "bf", title: "魔王试炼", en: "Boss Fighters QR", min: 2, max: 4, tag: "合作 · 卡牌", blurb: "组队讨伐魔王！先看清魔王要打谁，再出牌打破护盾、保护队友。可加机器人队友。", art: img("/assets/bf/bg/menu.webp"), bg: "#2b2140", fill: true, online: "/?game=bf", join: (c) => "/?game=bf&room=" + c.toUpperCase() },
  { id: "ta", title: "我们之中的威胁", en: "The Menace Among Us", min: 4, max: 8, tag: "隐藏身份", blurb: "飞船失去动力，氧气一格格流失。大家暗中出牌修船，内鬼却在其中破坏。", art: img("/assets/menace/box.webp"), bg: "#1d1410", fill: true, online: "/?game=ta", join: (c) => "/?game=ta&room=" + c.toUpperCase() },
  { id: "kb", title: "卡里巴湖", en: "Kariba", min: 2, max: 8, tag: "卡牌 · 可组队", blurb: "凑满三只同种动物，就能把水塘边较小的动物赶跑收走。只有老鼠吓得跑大象。", art: img("/assets/kariba/box.webp", "contain"), bg: "#1b5b63", online: "/?game=kb", join: (c) => "/?game=kb&room=" + c.toUpperCase() },
  { id: "wt", title: "女巫镇", en: "Salem 1692", min: 4, max: 12, tag: "隐藏身份", blurb: "白天互相指控，夜里女巫袭击。揭开所有女巫牌，小镇才能得救。", art: <WitchArt />, bg: "#14202b", online: "/?game=wt", join: (c) => "/?game=wt&room=" + c.toUpperCase() },
  { id: "fa", title: "纽约伪画家", min: 3, max: 10, tag: "画画 · 卧底", blurb: "大家轮流在同一张纸上画一笔，只有一人不知道题目。你能找出伪画家吗？", art: <FakeArtistCover logo={false} />, bg: "#b8325e", fill: true, online: "/?game=fa", join: (c) => "/?game=fa&room=" + c },
  { id: "rr", title: "眼疾手快", en: "Reflex Race", min: 2, max: 6, tag: "拼手速", blurb: "所有人同时看到一张图，抢先点出正确的物品。点对 +1，点错 −1。", art: <span className="box-rr-art"><ObjectArt obj={3} color={1} /><ObjectArt obj={2} color={0} /></span>, bg: "#2d5aa8", online: "/?game=rr", join: (c) => "/?game=rr&room=" + c },
  { id: "dm", title: "请留遗言", en: "Dying Message", min: 4, max: 10, tag: "圆桌推理", blurb: "死者留下一张真实线索，杀手混入假遗言。按座位轮流发言，从图片中找出杀手。", art: <img className="box-dm-art" src="/assets/dying-message/DM176.webp" alt="" />, bg: "#efe2c8", online: "/?game=dm", join: (c) => "/?game=dm&room=" + c },
  { id: "cn", title: "行动代号", en: "Codenames", min: 4, max: 16, tag: "组队 · 词语", blurb: "队长只能说一个词加一个数字，队友从 25 个词里找出自己人。踩中刺客直接输。", art: <span className="box-cn-art" style={{ width: "100%", height: "100%", display: "block" }} />, bg: "#26324f", fill: true, online: "/?game=cn", join: (c) => `/?game=cn&room=${c}` },
];

function WitchArt() {
  return (
    <svg className="box-wt-art" viewBox="0 0 160 110" aria-hidden="true">
      <circle cx="118" cy="28" r="17" fill="#e9e3cc" />
      <circle cx="111" cy="24" r="16" fill="#14202b" />
      <path d="M10 98V62l18-16 18 16v36zM52 98V52l22-24 22 24v46zM100 98V68l14-12 14 12v30z" fill="#0b131d" stroke="#3a4b5a" />
      <rect x="68" y="62" width="12" height="16" rx="2" fill="#e3bd79" />
      <path d="M0 98h160v12H0z" fill="#241e1c" />
    </svg>
  );
}

const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
const recentIds = (): string[] => {
  const a=getAccount();if(a)return a.recent;if(accountPending())return [];
  try {
    return JSON.parse(store.get("hall:recent") ?? "[]");
  } catch {
    return [];
  }
};
/** 告诉下一页的开屏（index.html 里的 #boot）要进哪款游戏，好显示它的封面和名字。 */
const announceGame = (id: string) => {
  const g = GAMES.find((x) => x.id === id);
  if (!g) return;
  try { sessionStorage.setItem("boot-game", JSON.stringify({ title: g.title, cover: coverSrcAt(coverUrl(id + "-card"), savedCoverRoute()), at: Date.now() })); } catch { /* 没有就用站标 */ }
};
const remember=(id:string)=>{if(accountPending())return;if(getAccount()){void accountEdit("profile",{game:id,recent:true}).catch(()=>window.dispatchEvent(new Event("account-save-failed")));return;}store.set("hall:recent",JSON.stringify([id,...recentIds().filter(x=>x!==id)].slice(0,4)));};

const FAV_KEY = "hall:favs";
const favIds = (): string[] => {
  const a=getAccount();if(a)return a.favorites;if(accountPending())return [];
  try {
    const v = JSON.parse(store.get(FAV_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const favListeners = new Set<() => void>();
export function toggleFavorite(id: string) {
  const cur = favIds();
  if(accountPending()){window.dispatchEvent(new Event("account-save-failed"));return;}
  if(getAccount()){void accountEdit("profile",{game:id,favorite:!cur.includes(id)}).catch(()=>window.dispatchEvent(new Event("account-save-failed")));return;}
  store.set(FAV_KEY, JSON.stringify(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  favListeners.forEach((f) => f());
}
export function useFavorites() {
  const [ids, setIds] = useState(favIds);
  useEffect(() => {
    const f = () => setIds(favIds());
    favListeners.add(f);const unsub=subscribeAccount(f);f();
    return()=>{favListeners.delete(f);unsub();};
  }, []);
  return ids;
}

declare const __HALL_COVER_V__: Record<string, string>;
/** 封面地址带内容指纹：换了图地址就变，手机不会继续显示缓存的旧封面 */
/** 打赏入口开关：用户 2026-12-18 要求先下架爱发电打赏，需要恢复时改回 true。 */
const TIP_ENABLED = false;
const coverUrl = (name: string) => {
  const v = typeof __HALL_COVER_V__ === "object" ? __HALL_COVER_V__[name] : undefined;
  return `/assets/hall/${name}.webp` + (v ? `?v=${v}` : "");
};
/** Codex 统一绘制的大厅封面：/assets/hall/<id>-card.webp（4:3）与 <id>-wide.webp（16:9）。没有时退回原来的图。 */
function Cover(props: { g: Game; kind: "card" | "wide"; eager?: boolean }) {
  if (props.g.id === "crime-scene") return <CrimeSceneCover kind={props.kind} />;
  // 分成两个组件：不能在提前 return 之后再调用 hook（React #300）
  return <ImageCover key={props.g.id} {...props} />;
}
function ImageCover({ g, kind, eager = false }: { g: Game; kind: "card" | "wide"; eager?: boolean }) {
  const id = `${g.id}-${kind}`;
  const isEager = kind === "wide" || eager;
  const c = useCoverImage(id, isEager);
  const hasCover = typeof __HALL_COVER_V__ !== "object" || !!__HALL_COVER_V__[id];
  if (!hasCover && g.art) return <>{g.art}</>;
  if (c.failed) return <span className="hall-cover-fallback"><b>{g.title}</b></span>;
  return (
    <>
      {!c.loaded && <span className="hall-cover-placeholder" aria-hidden="true"><b>{g.title}</b></span>}
      <img
        ref={c.ref}
        key={`${id}-${c.stage}`}
        className={`hall-cover-img${c.loaded ? " ready" : ""}`}
        src={c.canLoad ? coverSrcAt(coverUrl(id), c.stage) : undefined}
        alt=""
        decoding="async"
        loading={isEager ? "eager" : "lazy"}
        fetchPriority={isEager ? "high" : undefined}
        data-stage={c.stage}
        onLoad={c.onLoad}
        onError={c.onError}
      />
    </>
  );
}

function Cart({ g, onOpen, small, i = 0, eager = false, solo }: { g: Game; onOpen: (rect?: DOMRect) => void; small?: boolean; i?: number; eager?: boolean; solo?: "native" | "bots" }) {
  return (
    <button
      type="button"
      className={`cart tap${small ? " small" : ""}${!small && i < 6 ? " shine" : ""}`}
      style={{ "--i": Math.min(i, 8) } as React.CSSProperties}
      onClick={(e) => {
        haptic("tap");
        onOpen(e.currentTarget.getBoundingClientRect());
      }}
      data-testid={"cart-" + g.id}
    >
      <span className={`cart-art${g.fill ? " fill" : ""}`} style={{ background: g.bg }}>
        <Cover g={g} kind="card" eager={eager} />
        {isNewGame(g) && <span className="cart-new">新</span>}
        {isUpdatedGame(g) && <span className="cart-new cart-updated">更新</span>}
        {g.isBeta && <span className="cart-beta">测试</span>}
      </span>
      <span className="cart-label">
        <b>{g.title}</b>
        {!small && (
          <small>
            {solo && <>{solo === "native" ? "单人玩法" : "可加人机"} · </>}{hallMin(g) === g.max ? g.max : `${hallMin(g)}–${g.max}`} 人{!solo && <> · {g.tag}</>}
          </small>
        )}
      </span>
    </button>
  );
}

/** 首页「开房间」下面的收藏：一排横滑，放不下时右边渐隐；没收藏时留一条说明，让人知道有这个功能 */
function FavoriteShelf({ games, onOpen }: { games: Game[]; onOpen: (g: Game, rect?: DOMRect) => void }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const count = games.length;
  const before = useRef(count);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () => {
      const left = el.scrollLeft > 4, right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    // 刚收藏的排在最后，滑过去让人看到它进来了
    if (count > before.current) el.scrollTo({ left: el.scrollWidth });
    before.current = count;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    return () => { el.removeEventListener("scroll", measure); removeEventListener("resize", measure); };
  }, [count]);
  const page = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section className="hall2-sec hall-favs" data-testid="hall-favs">
      <h3>我的收藏 {count > 0 && <span>{count}</span>}</h3>
      {count === 0 ? (
        <p className="hall-favs-empty"><i aria-hidden="true">☆</i>点开游戏，按「收藏」，常玩的就会排在这里</p>
      ) : (
        <div className={"hall-favs-wrap" + (more.left ? " more-left" : "") + (more.right ? " more-right" : "")}>
          <div className="hall2-recent" ref={row}>
            {games.map((g) => <Cart key={g.id} g={g} small onOpen={(rect) => onOpen(g, rect)} />)}
          </div>
          {more.left && <button type="button" className="hall-favs-go left" aria-label="往左看收藏" onClick={() => page(-1)}>‹</button>}
          {more.right && <button type="button" className="hall-favs-go right" aria-label="往右看更多收藏" onClick={() => page(1)}>›</button>}
        </div>
      )}
    </section>
  );
}

function Detail({ g, origin, closing, onClose, publicRooms }: { g: Game; origin?: { x: number; y: number } | null; closing: boolean; onClose: () => void; publicRooms: Room[] }) {
  const playing = publicRooms.filter(room => room.status === "IN_GAME" && (room.game === g.id || room.game === "cs" && g.id === "crime-scene") && room.occupied < room.capacity);
  const partyId = g.id === "crime-scene" ? "cs" : g.id;
  const recruiting = publicRooms.find(room => room.recruit && room.game === partyId && room.occupied < room.capacity);
  const fav = useFavorites().includes(g.id);
  const [czBusy, setCzBusy] = useState(false);
  const [czError, setCzError] = useState("");
  const czOpening = useRef(false);
  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const panel = sheet.current;
    if (g.id !== "cz" || !panel) return;
    const origin = document.activeElement;
    panel.querySelector<HTMLElement>(".hall-primary")?.focus({ preventScroll: true });
    const cycle = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = panel.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)");
      const first = items[0], last = items[items.length - 1];
      if (!first || !last) return;
      if (!panel.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener("keydown", cycle);
    return () => {
      window.removeEventListener("keydown", cycle);
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true });
    };
  }, [g.id]);
  // Only the actual CTA creates a room. A copied/previewed link or a page reload
  // still opens the manual entry page and cannot silently spawn a second room.
  const openGame = async (event: React.MouseEvent<HTMLAnchorElement>) => {
    remember(g.id);
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) announceGame(g.id);
    if ((g.id === "uc" || g.id === "ll") && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
      const link = event.currentTarget;
      if (!new URL(link.href).searchParams.has("t")) {
        const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
        const launch = new URL(link.href);
        launch.searchParams.set("new", "1");
        launch.searchParams.set("t", nonce);
        link.href = launch.href;
      }
      return;
    }
    if (g.id !== "cz" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    if (czOpening.current || closing) return;
    const link = event.currentTarget;
    const active = () => link.isConnected && !link.closest(".hall-sheet-bg.out");
    czOpening.current = true;
    setCzBusy(true);
    setCzError("");
    try {
      const { createCzRoom } = await import("./cz/cz-net.ts");
      if (!active()) return;
      const result = await createCzRoom();
      if (!active()) return;
      if (result.ok) { location.assign(g.join(result.code)); return; }
      setCzError(result.error);
    } catch {
      if (active()) setCzError("开房暂时失败，请重试或从游戏入口进入。");
    }
    czOpening.current = false;
    setCzBusy(false);
  };
  useEffect(() => {
    if (g.id !== "cz") return;
    const reset = () => { czOpening.current = false; setCzBusy(false); };
    window.addEventListener("pageshow", reset);
    return () => window.removeEventListener("pageshow", reset);
  }, [g.id]);
  const close = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className={`hall-sheet-bg${closing ? " out" : ""}`} onClick={close}>
      <div
        ref={sheet}
        aria-modal={g.id === "cz" || undefined}
        className="hall-sheet"
        style={{
          "--tint": g.bg,
          "--from-x": `${origin?.x ?? 0}px`,
          "--from-y": `${origin?.y ?? 60}px`,
        } as React.CSSProperties}
        onClick={(e) => e.stopPropagation()}
        {...sheetDrag(close)}
        role="dialog"
        aria-label={g.title}
        data-testid="hall-detail"
      >
        <span className="hall-grab" />
        <div className={`hall-sheet-art${g.fill ? " fill" : ""}`} style={{ background: g.bg }}>
          <Cover g={g} kind="wide" />
        </div>
        <h2>
          {g.title}
          {g.en && <small>{g.en}</small>}
        </h2>
        <div className="hall-chips">
          <span>👥 {hallMin(g) === g.max ? g.max : `${hallMin(g)}–${g.max}`} 人</span>
          <span>{g.tag}</span>
          {g.isBeta && <span>Beta 测试版</span>}
          {g.time && <span>⏱ {g.time}</span>}
        </div>
        <p className="hall-blurb">{g.blurb}</p>
        <div className="hall-primary-row">
          <a className="hall-primary" href={g.id==="ds"?"/?party=new&choose=1&want=ds":g.online} onClick={openGame} data-testid={"open-" + g.id}
            aria-busy={czBusy || undefined} aria-disabled={czBusy || undefined}>
            {czBusy ? "开房中…" : "开房间"}
          </a>
          <button type="button" className={"hall-fav tap" + (fav ? " on" : "")} aria-pressed={fav} aria-label={fav ? "取消收藏" : "收藏"} data-testid={"fav-" + g.id} onClick={() => { haptic("tap"); toggleFavorite(g.id); }}>
            <span aria-hidden="true">{fav ? "★" : "☆"}</span>{fav ? "已收藏" : "收藏"}
          </button>
        </div>
        {g.id === "ds" && <a className="hall-ds-alt tap" data-testid="open-ds-standalone" href="/deep-sea.html"><b>独立桌 · 2–5 人</b><small>双人从这里开始 <span aria-hidden="true">›</span></small></a>}
        {czError && <p role="alert" className="hall2-msg">{czError} <a href={g.online}>游戏入口</a></p>}
        {recruiting
          ? <a className="hall-recruit on" href={"/?party=" + recruiting.code + "&invite=1"}><b>有人在等人玩这款 · 加入</b><small>{recruiting.online} 人在房间里</small></a>
          : <a className="hall-recruit" data-testid="hall-recruit" href={"/?party=new&choose=1&public=1&want=" + partyId}><b>公开招人</b><small>没人一起玩？开一间显示在大厅的房</small></a>}
        {playing.length > 0 && <a className="pl-join" href={"/?party=" + playing[0].code + "&invite=1"}>有 {playing.length} 个公开房在玩这个 · 加入</a>}
        {g.extra && <p className="hall-extra">{g.extra}</p>}
        <RuleSources game={g} />
        <p className="hall-note">房间里随时可以看规则和教学</p>
      </div>
    </div>
  );
}

type OpenSheet = { g: Game; origin: { x: number; y: number } | null };
const sheetInHistory = () => GAMES.find((g) => g.id === (history.state as { hallSheet?: string } | null)?.hallSheet);
/**
 * 游戏详情卡。打开时往浏览记录里放一格，手机返回键就只关卡片；从游戏里返回时卡片还在。
 */
function useGameSheet() {
  const [open, setOpen] = useState<OpenSheet | null>(() => { const g = sheetInHistory(); return g ? { g, origin: null } : null; });
  const [closing, setClosing] = useState(false);
  const timer = useRef(0);
  const dismiss = () => {
    setClosing(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setOpen(null); setClosing(false); }, 180);
  };
  useEffect(() => {
    const pop = () => {
      const g = sheetInHistory();
      if (g) { window.clearTimeout(timer.current); setClosing(false); setOpen({ g, origin: null }); } else dismiss();
    };
    addEventListener("popstate", pop);
    return () => { removeEventListener("popstate", pop); window.clearTimeout(timer.current); };
  }, []);
  const openCard = (g: Game, rect?: DOMRect) => {
    if (g.id === "clever") { location.assign(g.online); return; }
    window.clearTimeout(timer.current);
    setClosing(false);
    setOpen({ g, origin: rect ? { x: Math.round(rect.left + rect.width / 2 - window.innerWidth / 2), y: Math.round(rect.top + rect.height / 2 - window.innerHeight * 0.62) } : null });
    history.pushState({ ...history.state, hallSheet: g.id }, "");
  };
  const close = () => {
    if (closing) return;
    dismiss();
    if (sheetInHistory()) history.back();
  };
  return { open, closing, openCard, close };
}

/** 游戏页的筛选和滚动位置：切页签、进游戏再回来都还在（只在这个浏览器标签里，2 小时内有效）。 */
const VIEW_KEY = "hall:view";
type HallView = { query: string; players: number | null; category: string | null; y: number; at: number };
const loadView = (): HallView => {
  const empty = { query: "", players: null, category: null, y: 0, at: 0 };
  try {
    const v = JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? "null");
    return v && Date.now() - v.at < 2 * 3_600_000 ? { ...empty, ...v } : empty;
  } catch { return empty; }
};
const saveView = (v: Omit<HallView, "at">) => { try { sessionStorage.setItem(VIEW_KEY, JSON.stringify({ ...v, at: Date.now() })); } catch { /* 记不住就从头看 */ } };

type DialogRef = React.RefObject<HTMLDialogElement | null>;
/** 加群和更新公告：游戏页顶栏和「我的」页共用。 */
function GroupDialog({ dialog }: { dialog: DialogRef }) {
  return (
    <dialog className="hall-updates hall-group" ref={dialog} aria-labelledby="hall2-group-title" onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} {...dialogDrag()}>
      <header className="hall-updates-head">
        <h2 id="hall2-group-title">加入玩家群</h2>
        <button onClick={() => dialog.current?.close()} aria-label="关闭">
          ✕
        </button>
      </header>
      <div className="hall-group-body">
        <>
            <p>一起约局、提建议、第一时间知道新游戏。群已超过 200 人不能扫码进，<b>先加站长微信</b>，备注「再来一局」，我拉你进群。</p>
            <img src="/assets/brand/wechat-owner.jpg" alt="站长微信二维码" width={888} height={896} loading="lazy" />
            <ol>
              <li>
                在电脑上看：直接用微信<b>扫一扫</b>
              </li>
              <li>
                在手机上看：<b>长按图片保存</b>，再打开微信「扫一扫」，点右下角从相册选这张图
              </li>
            </ol>
          </>
      </div>
    </dialog>
  );
}
function NoticesDialog({ dialog, requested }: { dialog: DialogRef; requested: boolean }) {
  const [history, setHistory] = useState<PlayerNotice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!requested || history) return;
    const controller = new AbortController();
    const url = typeof __PLAYER_NOTICE_HISTORY_URL__ === "string" ? __PLAYER_NOTICE_HISTORY_URL__ : "";
    if (!url) { setFailed(true); return; }
    // A transient history-file failure must not activate the global game
    // chunk recovery/reload logic. Retry fetches the immutable file again.
    void fetch(url, { signal: controller.signal, cache: attempt ? "reload" : "default" })
      .then(async response => {
        if (!response.ok) throw new Error("notice history " + response.status);
        const entries = await response.json() as PlayerNotice[];
        if (!Array.isArray(entries) || (entries[0]?.id ?? "") !== (LATEST_NOTICE?.id ?? "") || entries.some(n => n.dev))
          throw new Error("notice history version");
        if (!controller.signal.aborted) setHistory(entries);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [requested, history, attempt]);
  // 最新一条在慢网也能立即看到；完整历史使用同源内容指纹静态文件，可长期缓存。
  const shown = history ?? (requested && LATEST_NOTICE ? [LATEST_NOTICE] : []);
  return (
    <dialog className="hall-updates" ref={dialog} aria-labelledby="hall2-updates-title" onClick={(e) => e.target === e.currentTarget && dialog.current?.close()} {...dialogDrag()}>
      <header className="hall-updates-head">
        <h2 id="hall2-updates-title">更新公告</h2>
        <button onClick={() => dialog.current?.close()} aria-label="关闭">
          ✕
        </button>
      </header>
      <div className="hall-updates-list">
        {shown.map((n) => (
          <article key={n.id}>
            <p className="hall-updates-meta">
              <time dateTime={n.date}>{n.date}</time> · {n.game}
            </p>
            <h3>{n.title}</h3>
            <p>{n.text}</p>
              {n.source && <p><a href={n.source.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", color: "inherit" }}>{n.source.label}</a></p>}
          </article>
        ))}
        {requested && !history && <p className="hall-updates-meta" role="status">{failed ? <>历史公告暂时加载失败，最新一条仍可阅读。 <button type="button" className="hall-updates-retry" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>重试</button> 若网站刚更新，请刷新页面后再打开。</> : "正在加载历史公告…"}</p>}
      </div>
    </dialog>
  );
}

export function GameHall({ publicRooms = [] }: { publicRooms?: Room[] }) {
  const { open, closing, openCard, close } = useGameSheet();
  const [saved] = useState(loadView);
  const [hapticOn, setHapticOn] = useHapticSetting();
  const favs = useFavorites();
  const favGames = favs.map((id) => GAMES.find((g) => g.id === id)).filter(Boolean) as Game[];
  const [query, setQuery] = useState(saved.query);
  const [players, setPlayers] = useState<number | null>(saved.players);
  const [category, setCategory] = useState<string | null>(saved.category);
  const shown = useMemo(() => filterGames(GAMES, players, query, category), [players, query, category]);
  const soloGroups = useMemo(() => groupSoloGames(shown), [shown]);
  const filtering = players != null || query.trim() !== "" || category != null;
  const scrollY = useRef(saved.y);
  useLayoutEffect(() => { if (saved.y > 0) window.scrollTo(0, saved.y); }, [saved]);
  useEffect(() => {
    const save = () => saveView({ query, players, category, y: scrollY.current });
    const onScroll = () => { scrollY.current = window.scrollY; };
    save();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("pagehide", save);
    return () => { removeEventListener("scroll", onScroll); removeEventListener("pagehide", save); save(); };
  }, [query, players, category]);
  const [fb, setFb] = useState(false);
  const tip = useRef<HTMLDialogElement>(null);
  const roomHelp = useRef<HTMLDialogElement>(null);
  const roomHelpButton = useRef<HTMLButtonElement>(null);
  const [code, setCode] = useState("");
  const [joinMsg, setJoinMsg] = useState("");
  const [choices, setChoices] = useState<{kind: string; game?: string; url: string}[]>([]);
  const [busy, setBusy] = useState(false);
  const line = hallNetworkLine(window.location.origin);
  const network = useRef<HTMLDialogElement>(null);
  const [networkOpenSequence, setNetworkOpenSequence] = useState(0);
  const group = useRef<HTMLDialogElement>(null);
  const notices = useRef<HTMLDialogElement>(null);
  const [noticesOpened, setNoticesOpened] = useState(false);
  const latest = LATEST_NOTICE?.id ?? "";
  const [unread, setUnread] = useState(() => store.get("hall:seen") !== latest);
  useEffect(() => {
    document.title = "再来一局";
  }, []);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim();
    if (!c) return;
    setBusy(true);
    setJoinMsg("");
    setChoices([]);
    try {
      const response = await fetch("/api/locate?code=" + encodeURIComponent(c));
      const result = await response.json();
      const found = result.matches ?? [];
      if (found.length === 1) {
        if (found[0].game) { remember(found[0].game); announceGame(found[0].game); }
        location.assign(found[0].url);
      } else if (found.length > 1) setChoices(found);
      else {
        const msg = result.error ?? "没找到这个房间，可能已经结束了";
        setJoinMsg(msg);
        rejectFeedback(msg);
      }
    } catch {
      setJoinMsg("网络有点问题，再试一次");
      rejectFeedback("网络有点问题，再试一次");
    }
    setBusy(false);
  };

  return (
    <main className={"hall2" + (saved.y > 0 ? " restored" : "")} data-testid="hall2">
      <header className={"hall2-top" + (line ? " has-line-switch" : "")}>
        <span className="hall2-brand">
          <img className="hall2-logo" src="/assets/brand/logo.svg" alt="" width={34} height={34} />
          再来一局
        </span>
        <span className="hall2-actions">
        {TIP_ENABLED && <button className="hall2-bell hall2-tip-btn" onClick={() => tip.current?.showModal()} aria-label="支持我们" data-testid="hall-tip-top">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 5.3 3.1 1.7-1.9 3.2-3.1 5.3-3.1 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21Z"/></svg>
          支持
        </button>}
        {line && <button type="button" className="hall2-bell hall2-line-btn" aria-haspopup="dialog" aria-label={line.title} data-testid="hall-line" onClick={() => { haptic("tap"); network.current?.showModal(); setNetworkOpenSequence(n => n+1); }}>{line.title}</button>}
        <button className="hall2-bell hall2-group-btn" onClick={() => group.current?.showModal()} aria-label="加入玩家群" data-testid="hall-group">
          加群
        </button>
        <button className="hall2-bell" onClick={() => setFb(true)} aria-label="建议反馈" data-testid="hall-feedback">
          反馈
        </button>
        <button
          className="hall2-bell"
          onClick={() => {
            setNoticesOpened(true);
            if (notices.current && !notices.current.open) notices.current.showModal();
            store.set("hall:seen", latest);
            setUnread(false);
          }}
          aria-label="更新公告"
          data-testid="hall-notices"
        >
          公告
          {unread && <span className="hall2-dot" />}
        </button>
        </span>
      </header>
      <section className="hall2-party-entry" aria-label="开房间">
        <a href="/?party=new&choose=1"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 9a6 6 0 0 0 12 0M12 18v3m-3 0h6"/></svg>开房间</a>
        <button
          ref={roomHelpButton}
          className="hall2-room-help-button"
          type="button"
          aria-label="开房间怎么用"
          aria-haspopup="dialog"
          aria-controls="hall-room-help"
          onClick={() => roomHelp.current?.showModal()}
        >
          <span aria-hidden="true">?</span>
        </button>
      <form className="hall2-join" onSubmit={join}>
        <span className="hall2-key" aria-hidden="true">#</span>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="输入房号加入" maxLength={8} aria-label="房间号" data-testid="hall-code" />
        <button type="submit" disabled={busy || !code.trim()} data-testid="hall-join">
          {busy ? "…" : "加入"}
        </button>
      </form>
      </section>
      {false && <button className="hall2-tipbar" onClick={() => tip.current?.showModal()} data-testid="hall-tip-bar">
        <span className="hall2-tipbar-cup" aria-hidden="true">🧋</span>
        <span>觉得好玩？可以支持我们一下</span>
        <span className="hall2-tipbar-go" aria-hidden="true">›</span>
      </button>}
      {joinMsg && <p className="hall2-msg" role="alert">{joinMsg}</p>}
      <ResumeRoom />
      {choices.length > 0 && (
        <div className="hall2-choices">
          <span>这个房间号在几个游戏里都有，选一个：</span>
          {choices.map((g) => (
            <a key={g.url} href={g.url} onClick={() => { if (g.game) remember(g.game); }}>
              {g.kind === "party" ? "房间" : GAMES.find(item => item.id === g.game)?.title ?? g.game}
            </a>
          ))}
        </div>
      )}

      <FavoriteShelf games={favGames} onOpen={openCard} />

      <section className="hall2-sec">
        <div className="hall-catalog">
          <h3>全部游戏 <span data-testid="hall-count">{filtering ? `${shown.length} / ${GAMES.length}` : GAMES.length}</span></h3>
          <RuleSources games={GAMES} />
        </div>
        <div className="hall2-filter">
          <label className="hall2-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜游戏名" aria-label="搜索游戏" enterKeyHint="search" data-testid="hall-search" />
            {query && <button type="button" onClick={() => setQuery("")} aria-label="清空搜索">✕</button>}
          </label>
          <div className="hall2-people" role="group" aria-label="按人数筛选">
            <span>人数</span>
            {PLAYER_STEPS.map((n) => (
              <button key={n} type="button" className={players === n ? "on" : ""} aria-pressed={players === n} data-testid={"hall-players-" + n} onClick={() => { haptic("tap"); setPlayers(players === n ? null : n); }}>
                {n >= 8 ? "8+" : n}
              </button>
            ))}
          </div>
          <div className="hall2-cats" role="group" aria-label="按分类筛选">
            <button type="button" className={category == null ? "on" : ""} aria-pressed={category == null} data-testid="hall-cat-all" onClick={() => { haptic("tap"); setCategory(null); }}>全部</button>
            {CATEGORIES.map((c) => (
              <button key={c.key} type="button" className={category === c.key ? "on" : ""} aria-pressed={category === c.key} data-testid={"hall-cat-" + c.key} onClick={() => { haptic("tap"); setCategory(category === c.key ? null : c.key); }}>
                {c.label}
              </button>
            ))}
          </div>
        </div>
        {shown.length === 0 && (
          <p className="hall2-empty">
            没有符合的游戏
            <button type="button" onClick={() => { setQuery(""); setPlayers(null); setCategory(null); }}>清除筛选</button>
          </p>
        )}
        {players === 1 && shown.length > 0 ? (
          <div className="hall2-solo-results" data-testid="hall-solo-results">
            <p className="hall2-solo-intro">一个人也能开局。单人玩法和需要电脑补位的游戏分开显示，人数仍是牌桌总座位数。</p>
            {([{ kind: "native", title: "单人玩法", description: "有专门的单人模式" }, { kind: "bots", title: "可与人机游玩", description: "按多人规则开局，在准备界面添加人机补足人数" }] as const).map(({ kind, title, description }) => {
              const group = soloGroups[kind];
              if (!group.length) return null;
              return <section key={kind} className="hall2-solo-group" aria-labelledby={`hall-solo-title-${kind}`} data-testid={`hall-solo-${kind}`}>
                <h4 id={`hall-solo-title-${kind}`}>{title}<span>{group.length} 款</span></h4>
                <p>{description}</p>
                <div className="hall2-grid">{group.map((g, i) => {
                  const rank = kind === "native" ? i : soloGroups.native.length + i;
                  const eagerCount = typeof window === "undefined" ? 6 : window.innerWidth >= 1600 ? 24 : window.innerWidth >= 1280 ? 15 : window.innerWidth >= 960 ? 12 : 6;
                  return <Cart key={g.id} g={g} i={rank} eager={rank < eagerCount} solo={kind} onOpen={(rect) => openCard(g, rect)} />;
                })}</div>
              </section>;
            })}
          </div>
        ) : (
          <div className="hall2-grid">
            {shown.map((g, i) => {
              const eagerCount = typeof window === "undefined" ? 6 : window.innerWidth >= 1600 ? 24 : window.innerWidth >= 1280 ? 15 : window.innerWidth >= 960 ? 12 : 6;
              return <Cart key={g.id} g={g} i={i} eager={i < eagerCount} onOpen={(rect) => openCard(g, rect)} />;
            })}
          </div>
        )}
      </section>

      {open && <Detail g={open.g} origin={open.origin} closing={closing} publicRooms={publicRooms} onClose={close} />}
      {fb && <FeedbackSheet games={GAMES.map((g) => g.title)} onClose={() => setFb(false)} />}
      <button className="hall2-fbfoot tap" onClick={() => setFb(true)}>遇到问题或者有想法？点这里告诉我们</button>
      <button className="hall2-fbfoot tap" data-testid="hall-haptic-toggle" onClick={() => setHapticOn(!hapticOn)}>
        震动反馈：{hapticOn ? "已开启（点此关闭）" : "已关闭（点此开启）"}
      </button>
      {TIP_ENABLED && <button className="hall2-fbfoot hall2-tipfoot" onClick={() => tip.current?.showModal()} data-testid="hall-tip">觉得好玩？可以支持我们一下 ♥</button>}

      <dialog
        id="hall-room-help"
        className="hall-updates hall-room-help"
        ref={roomHelp}
        aria-labelledby="hall-room-help-title"
        onClick={(e) => e.target === e.currentTarget && roomHelp.current?.close()}
        onClose={() => roomHelpButton.current?.focus({ preventScroll: true })}
      >
        <header className="hall-updates-head hall-room-help-head">
          <h2 id="hall-room-help-title">开房间怎么用？</h2>
          <button type="button" onClick={() => roomHelp.current?.close()}>关闭</button>
        </header>
        <div className="hall-room-help-body">
          <section aria-label="怎么选房型">
            <ul className="hall-room-help-choices">
              <li>
                <h3>只想打字，或正在用微信通话</h3>
                <p>开<strong>文字房</strong>，用房内聊天。不会申请麦克风。</p>
              </li>
              <li>
                <h3>想听大家说话，自己不开麦</h3>
                <p>进语音房点<strong>「闭麦加入（只听）」</strong>。想说话时再点麦克风。</p>
              </li>
              <li>
                <h3>想边玩边聊</h3>
                <p>进语音房点<strong>「开麦加入」</strong>。允许使用麦克风才能说话；拒绝也能继续玩。</p>
              </li>
            </ul>
          </section>
          <section className="hall-room-help-questions" aria-label="开房后的常见问题">
            <details>
              <summary>怎么叫朋友进来？</summary>
              <p>发房号、邀请链接或二维码。只想约熟人就用私密房：大厅不展示，但拿到邀请的人仍能加入。公开房会出现在大厅，谁都能进。开房时直接选，开好后也能在「房间设置」里改。</p>
            </details>
            <details>
              <summary>怎么选游戏、接着玩？</summary>
              <p>房主可以搜游戏名，也可以按人数筛选。结算后点「同一批人再来」继续，或点「换一款」回房选别的游戏，不用重发链接。晚到的朋友可以先进房等下一局。</p>
            </details>
            <details>
              <summary>开到一半想换文字或语音？</summary>
              <p>房主可以在房间设置里切换，不用重开，也不会换座。切到文字房会关掉房间语音；切到语音房后，每个人自己选开麦还是只听。</p>
            </details>
            <details>
              <summary>听不到，或提示麦克风被占用？</summary>
              <p>看到「点一下开启声音」就点它，不会开启麦克风。麦克风被占用时，可以先只听。要继续用微信语音通话，建议选文字房；网页和微信同时播放时，音量可能会变。</p>
            </details>
          </section>
        </div>
      </dialog>

      <dialog className="hall-updates hall-group" ref={tip} aria-labelledby="hall2-tip-title" onClick={(e) => e.target === e.currentTarget && tip.current?.close()}>
        <header className="hall-updates-head">
          <h2 id="hall2-tip-title">支持我们</h2>
          <button onClick={() => tip.current?.close()} aria-label="关闭">
            ✕
          </button>
        </header>
        <div className="hall-group-body">
          <p>所有游戏都免费玩，打赏完全自愿。<br />收到的每一笔打赏都会用在网站的持续更新和维护上，谢谢你的支持！</p>
          <a className="hall2-tip-link" href="https://afdian.com/a/xiaonianlai" target="_blank" rel="noopener noreferrer">打开爱发电页面</a>
          <img src="/assets/brand/afdian-tip.webp" alt="爱发电「再来一局开发者」二维码" width={320} height={418} loading="lazy" />
          <ol>
            <li>
              在手机上看：直接点上面的<b>「打开爱发电页面」</b>
            </li>
            <li>
              在电脑上看：用微信或支付宝<b>扫一扫</b>上面的二维码
            </li>
          </ol>
        </div>
      </dialog>

      {line && <HallNetworkDialog dialog={network} line={line} openSequence={networkOpenSequence} />}
      <GroupDialog dialog={group} />
      <NoticesDialog dialog={notices} requested={noticesOpened} />
    </main>
  );
}


/** 「我的」页：昵称 + 收藏的游戏 + 最近玩过 */
export function MyPage({ publicRooms = [] }: { publicRooms?: Room[] }) {
  const favs = useFavorites();
  const favGames = favs.map((id) => GAMES.find((g) => g.id === id)).filter(Boolean) as Game[];
  const [currentAccount,setCurrentAccount]=useState(getAccount);const [recentList,setRecentList]=useState(recentIds);
  const recent=useMemo(()=>recentList.map(id=>GAMES.find(g=>g.id===id)).filter(Boolean) as Game[],[recentList]);
  const [nick, setNick] = useState(getNickname);
  const [editing, setEditing] = useState(!getNickname());
  const [draft, setDraft] = useState(getNickname);
  const [saved, setSaved] = useState(false);
  const { open, closing, openCard, close } = useGameSheet();
  const [soundOn, setSoundOn] = useState(getSiteSound);
  const [plays] = useState(readPlays);
  const top = GAMES.find((g) => g.id === favoriteGame(plays));
  const [fb, setFb] = useState(false);
  const group = useRef<HTMLDialogElement>(null);
  const notices = useRef<HTMLDialogElement>(null);
  const [noticesOpened, setNoticesOpened] = useState(false);
  const latest = LATEST_NOTICE?.id ?? "";
  const [unread, setUnread] = useState(() => store.get("hall:seen") !== latest);
  const [hapticOn, setHapticOn] = useHapticSetting();
  useEffect(()=>{document.title="我的 · 再来一局";const update=()=>{setCurrentAccount(getAccount());setRecentList(recentIds());setNick(getNickname());setDraft(getNickname());setEditing(!getNickname());};const unsub=subscribeAccount(update);update();return unsub;},[]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    if(getAccount()){try{await accountEdit("profile",{nickname:draft});}catch{window.dispatchEvent(new Event("account-save-failed"));return;}}else setNickname(draft);
    setNick(getNickname());
    setEditing(false);
    setSaved(true);
    haptic("success");
    setTimeout(() => setSaved(false), 1800);
  };
  return (
    <main className="hall2 me-page" data-testid="me-page">
      <header className="me-head"><h1>我的</h1></header>
      <AccountCard />
      <section className="me-card" aria-label="我的昵称">
        <span className="me-avatar" aria-hidden="true">{[...(nick || "?")][0]}</span>
        {editing ? (
          <form className="me-name-form" onSubmit={save}>
            <label htmlFor="me-name">我的昵称</label>
            <div>
              <input id="me-name" data-testid="me-name-input" value={draft} maxLength={NICKNAME_MAX} onChange={(e) => setDraft(e.target.value)} placeholder="起个名字" enterKeyHint="done" autoComplete="off" autoFocus={!!nick} />
              <button type="submit" className="tap" disabled={!draft.trim()} data-testid="me-name-save">保存</button>
            </div>
          </form>
        ) : (
          <div className="me-name">
            <b data-testid="me-name">{nick}</b>
            <small>{saved ? "已保存 ✓" : "进任何游戏和房间都会自动用这个名字"}</small>
          </div>
        )}
        {!editing && <button className="me-edit tap" onClick={() => { setDraft(nick); setEditing(true); }} data-testid="me-name-edit">修改</button>}
      </section>

      <PersonalPlayHistory games={GAMES} cover={(id) => {
        const game = GAMES.find(g => g.id === id);
        return game ? <Cover g={game} kind="card" /> : <span>♟</span>;
      }} />

      {!currentAccount && plays.total > 0 && top && (
        <details className="personal-history-legacy" data-testid="me-stats">
          <summary>旧版游玩记录 <b>{plays.total} 次</b><span>仅旧口径，不与新档案相加</span></summary>
          <section className="me-stats" aria-label="旧版粗略记录">
            <div><b>{plays.total}</b><small>旧口径次数</small></div>
            <div><b>{Object.keys(plays.games).length}</b><small>旧口径游戏数</small></div>
            <button type="button" className="tap" onClick={(e) => { haptic("tap"); openCard(top, e.currentTarget.getBoundingClientRect()); }}><b>{top.title}</b><small>旧口径最常玩</small></button>
          </section>
        </details>
      )}

      <section className="hall2-sec">
        <h3>我的收藏 {favGames.length > 0 && <span>{favGames.length}</span>}</h3>
        {favGames.length ? (
          <div className="hall2-grid">
            {favGames.map((g, i) => <Cart key={g.id} g={g} i={i} eager onOpen={(rect) => openCard(g, rect)} />)}
          </div>
        ) : (
          <p className="me-empty">还没有收藏。在游戏页点开一款游戏，按「☆ 收藏」，它就会出现在这里，也会排在游戏页「开房间」下面。</p>
        )}
      </section>

      {recent.length > 0 && (
        <section className="hall2-sec">
          <h3>最近玩过</h3>
          <div className="hall2-recent">
            {recent.map((g) => <Cart key={g.id} g={g} small onOpen={(rect) => openCard(g, rect)} />)}
          </div>
        </section>
      )}

      <section className="hall2-sec">
        <h3>设置</h3>
        <div className="me-list">
          <button type="button" role="switch" aria-checked={soundOn} className="me-row" data-testid="me-sound" onClick={() => { haptic("tap"); setSiteSound(!soundOn); setSoundOn(!soundOn); }}>
            <span>游戏声音<small>{soundOn ? "各游戏里还能单独静音" : "所有游戏都不出声，好友语音不受影响"}</small></span><i className="me-switch" aria-hidden="true" />
          </button>
          <button type="button" role="switch" aria-checked={hapticOn} className="me-row" data-testid="me-haptic" onClick={() => setHapticOn(!hapticOn)}>
            <span>震动</span><i className="me-switch" aria-hidden="true" />
          </button>
        </div>
      </section>

      <section className="hall2-sec">
        <h3>更多</h3>
        <div className="me-list">
          <HomeScreenRow />
          <button type="button" className="me-row" onClick={() => { haptic("tap"); group.current?.showModal(); }}><span>加玩家群</span><em aria-hidden="true">›</em></button>
          <button type="button" className="me-row" onClick={() => { haptic("tap"); setFb(true); }}><span>提建议、报问题</span><em aria-hidden="true">›</em></button>
          <button type="button" className="me-row" data-testid="me-notices" onClick={() => { haptic("tap"); setNoticesOpened(true); notices.current?.showModal(); store.set("hall:seen", latest); setUnread(false); }}><span>更新公告</span>{unread && <b className="me-unread">有新的</b>}<em aria-hidden="true">›</em></button>
        </div>
      </section>
      <GroupDialog dialog={group} />
      <NoticesDialog dialog={notices} requested={noticesOpened} />
      {fb && <FeedbackSheet games={GAMES.map((g) => g.title)} onClose={() => setFb(false)} />}
      {open && <Detail g={open.g} origin={open.origin} closing={closing} publicRooms={publicRooms} onClose={close} />}
    </main>
  );
}
