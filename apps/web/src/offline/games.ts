import type { ComponentType } from "react";
import type { Server } from "socket.io";

type Opts = { maxRooms: number; idleMs: number };
export type OfflineGame = {
  id: string; title: string; people: string; time: string; line: string;
  page: () => Promise<ComponentType>;
  /** 平时在服务器上跑的房间代码，离线时在手机里跑同一份 */
  room: () => Promise<(io: Server, dir: string, opts: Opts) => unknown>;
};
/** 收进离线版的游戏：都有电脑玩家，一个人能从头打到尾。加新的要在 scripts/verify-offline.mts 里跑通。 */
export const OFFLINE_GAMES: OfflineGame[] = [
  { id: "cb", title: "卡波", people: "2–5 人", time: "20 分钟", line: "记住自己的牌，把点数压到最低", page: () => import("../cb/Cabo.tsx").then(m => m.Cabo), room: () => import("../../../server/src/cb-rooms.ts").then(m => m.attachCabo) },
  { id: "un", title: "UNO", people: "2–10 人", time: "15 分钟", line: "先把手里的牌出完", page: () => import("../un/Uno.tsx").then(m => m.Uno), room: () => import("../../../server/src/un-rooms.ts").then(m => m.attachUno) },
  { id: "gm", title: "璀璨宝石", people: "2–4 人", time: "30 分钟", line: "攒宝石买卡，越买越便宜", page: () => import("../gm/Splendor.tsx").then(m => m.Splendor), room: () => import("../../../server/src/gm-rooms.ts").then(m => m.attachSplendor) },
  { id: "sd", title: "璀璨宝石·对决", people: "2 人", time: "30 分钟", line: "和一个电脑一对一", page: () => import("../sd/Duel.tsx").then(m => m.SplendorDuel), room: () => import("../../../server/src/sd-rooms.ts").then(m => m.attachSplendorDuel) },
  { id: "ag", title: "农场主", people: "1–6 人", time: "每人 30 分钟", line: "开荒、养牲口、养活一家人", page: () => import("../ag/Agricola.tsx").then(m => m.Agricola), room: () => import("../../../server/src/ag-rooms.ts").then(m => m.attachAg) },
  { id: "wl", title: "森森不息", people: "2–5 人", time: "40–60 分钟", line: "种树，让动物住进来", page: () => import("../wl/Woodland.tsx").then(m => m.Woodland), room: () => import("../../../server/src/wl-rooms.ts").then(m => m.attachWl) },
  { id: "az", title: "花砖物语", people: "2–4 人", time: "30–45 分钟", line: "挑同色花砖，拼满自己的墙", page: () => import("../az/Azul.tsx").then(m => m.Azul), room: () => import("../../../server/src/az-rooms.ts").then(m => m.attachAzul) },
  { id: "hm", title: "自然和弦", people: "1–4 人", time: "30 分钟", line: "叠出山水，给动物安家", page: () => import("../hm/Harmonies.tsx").then(m => m.Harmonies), room: () => import("../../../server/src/hm-rooms.ts").then(m => m.attachHarmonies) },
  { id: "ca", title: "卡斯卡迪亚之旅", people: "1–4 人", time: "30–45 分钟", line: "拼出自己的保护地", page: () => import("../ca/Cascadia.tsx").then(m => m.Cascadia), room: async () => {
    const [{ attachCascadia }, { BASE_CATALOG }, { LANDMARK_EXPANSION_CATALOG }] = await Promise.all([import("../../../server/src/ca-rooms.ts"), import("../../../../packages/shared/src/ca/ca-catalog.ts"), import("../../../../packages/shared/src/ca/landmark-catalog.ts")]);
    return (io, dir, opts) => { const store = attachCascadia(io, dir, { ...opts, parentFor: () => undefined, allowExpansionWildlife: true }, BASE_CATALOG, LANDMARK_EXPANSION_CATALOG); store.restore(); return store; };
  } },
  { id: "gh", title: "奥地利大饭店", people: "1–4 人", time: "50–100 分钟", line: "在维也纳开一家大饭店", page: () => import("../gh/GrandHotel.tsx").then(m => m.GrandHotel), room: () => import("../../../server/src/gh-rooms.ts").then(m => m.attachGh) },
  { id: "lv", title: "拉斯维加斯", people: "2–8 人", time: "20–45 分钟", line: "掷骰子抢赌场里的钞票", page: () => import("../lv/LasVegas.tsx").then(m => m.LasVegas), room: () => import("../../../server/src/lv-rooms.ts").then(m => m.attachLv) },
  { id: "mi", title: "美味水果串", people: "1–5 人", time: "20–40 分钟", line: "掷骰子凑水果，喂饱仓鼠", page: () => import("../mi/Miams.tsx").then(m => m.Miams), room: () => import("../../../server/src/mi-rooms.ts").then(m => m.attachMi) },
  { id: "fl", title: "Flip 7", people: "2–10 人", time: "20 分钟", line: "一张张翻牌，重复就爆", page: () => import("../fl/Flip7.tsx").then(m => m.Flip7), room: () => import("../../../server/src/fl-rooms.ts").then(m => m.attachFlip7) },
  { id: "fv", title: "Flip 7 复仇版", people: "3–10 人", time: "20 分钟", line: "偷牌、换牌、互相坑", page: () => import("../fv/Flip7V.tsx").then(m => m.Flip7V), room: () => import("../../../server/src/fv-rooms.ts").then(m => m.attachFlip7V) },
  { id: "sk", title: "骷髅王", people: "2–8 人", time: "30 分钟", line: "先猜自己能赢几墩", page: () => import("../sk/SkullKing.tsx").then(m => m.SkullKing), room: () => import("../../../server/src/sk-rooms.ts").then(m => m.attachSkullKing) },
  { id: "nm", title: "牛头王", people: "1–10 人", time: "20 分钟", line: "同时出牌，别放第 6 张", page: () => import("../nm/SixNimmt.tsx").then(m => m.SixNimmt), room: () => import("../../../server/src/nm-rooms.ts").then(m => m.attachSixNimmt) },
  { id: "lc", title: "买单", people: "3–8 人", time: "10–25 分钟", line: "接不上菜的人付整桌的钱", page: () => import("../lc/LaCuenta.tsx").then(m => m.LaCuenta), room: () => import("../../../server/src/lc-rooms.ts").then(m => m.attachLaCuenta) },
  { id: "ll", title: "情书", people: "2–8 人", time: "20 分钟", line: "两张牌，只留一名送信人", page: () => import("../ll/LoveLetter.tsx").then(m => m.LoveLetter), room: () => import("../../../server/src/ll-rooms.ts").then(m => m.attachLoveLetter) },
  { id: "rk", title: "拉密", people: "2–6 人", time: "30 分钟", line: "拆开桌面，把牌全部打出去", page: () => import("../rk/Rummikub.tsx").then(m => m.Rummikub), room: () => import("../../../server/src/rk-rooms.ts").then(m => m.attachRummikub) },
  { id: "scout", title: "马戏星探", people: "2–5 人", time: "20 分钟", line: "手牌不能换位置，压过别人", page: () => import("../scout/ScoutCircus.tsx").then(m => m.ScoutCircus), room: () => import("../../../server/src/scout-rooms.ts").then(m => m.attachScout) },
  { id: "kb", title: "卡里巴湖", people: "2–8 人", time: "15 分钟", line: "大动物赶走小动物", page: () => import("../kb/Kariba.tsx").then(m => m.Kariba), room: () => import("../../../server/src/kb-rooms.ts").then(m => m.attachKariba) },
  { id: "rt", title: "大富翁", people: "2–8 人", time: "30–90 分钟", line: "掷骰子买地盖楼，坑别人", page: () => import("../rt/RichTown.tsx").then(m => m.RichTown), room: () => import("../../../server/src/rt-rooms.ts").then(m => m.attachRichTown) },
  { id: "ma", title: "魔法运动员", people: "2–8 人", time: "", line: "选怪咖选手，派上场赛跑", page: () => import("../ma/MagicalAthlete.tsx").then(m => m.MagicalAthlete), room: () => import("../../../server/src/ma-rooms.ts").then(m => m.attachMagicalAthlete) },
  { id: "pkm", title: "璀璨宝石：宝可梦", people: "2–4 人", time: "30 分钟", line: "攒精灵球，收服宝可梦", page: () => import("../pkm/PokemonSplendor.tsx").then(m => m.PokemonSplendor), room: () => Promise.all([import("../../../server/src/pkm-rooms.ts"), import("../../../../packages/splendor-pokemon/src/index.ts")]).then(([m, engine]) => (io, dir, opts) => m.attachPkm(io, dir, opts, engine)) },
  { id: "ek", title: "炸弹猫", people: "2–10 人", time: "15 分钟", line: "别摸到炸弹猫", page: () => import("../ek/EkPreview.tsx").then(m => m.EkPreview), room: () => import("../../../server/src/ek-rooms.ts").then(m => (io, dir, opts) => { const store = m.attachEkPreview(io, dir, { ...opts, parentFor: () => undefined }); store.restore(); return store; }) },
  { id: "cr", title: "胡闹咖啡厅", people: "2–4 人", time: "30 分钟", line: "赶在客人走掉前端出咖啡", page: () => import("../cr/CoffeeRush.tsx").then(m => m.CoffeeRush), room: () => import("../../../server/src/cr-rooms.ts").then(m => m.attachCr) },
  { id: "ab", title: "出包魔法师", people: "2–5 人", time: "20 分钟", line: "猜自己手里的法术石", page: () => import("../ab/Abraca.tsx").then(m => m.Abraca), room: () => Promise.all([import("../../../server/src/abraca-rooms.ts"), import("../../../../packages/abraca/src/what.ts")]).then(([m, r]) => (io, dir, opts) => m.attachAbraca(io, r.what, dir, opts)) },
  { id: "aw", title: "出包魔法师：我是谁", people: "3–6 人", time: "15 分钟", line: "猜出自己头上的身份", page: () => import("../aw/Who.tsx").then(m => m.Who), room: () => Promise.all([import("../../../server/src/abraca-rooms.ts"), import("../../../../packages/abraca/src/who.ts")]).then(([m, r]) => (io, dir, opts) => m.attachAbraca(io, r.who, dir, opts)) },
  { id: "gc", title: "无间风云", people: "4–8 人", time: "10–30 分钟", line: "查出内鬼，打倒对方首领", page: () => import("../gc/GoodCop.tsx").then(m => m.GoodCop), room: () => import("../../../server/src/gc-rooms.ts").then(m => m.attachGc) },
  { id: "tt", title: "时序谜局", people: "2–4 人", time: "每关 5–10 分钟", line: "和电脑合作，一关关拨开时钟", page: () => import("../tt/TakeTime.tsx").then(m => m.TakeTime), room: () => import("../../../server/src/tt-rooms.ts").then(m => m.attachTt) },
  { id: "hg", title: "德国心脏病", people: "2–6 人", time: "5–10 分钟", line: "水果正好 5 个就抢铃", page: () => import("../hg/HalliGalli.tsx").then(m => m.HalliGalli), room: () => import("../../../server/src/hg-rooms.ts").then(m => m.attachHg) },
  { id: "fn", title: "方鸟", people: "1–5 人", time: "20 分钟", line: "夹住别的鸟，攒成一群", page: () => import("../fn/Cubirds.tsx").then(m => m.Cubirds), room: () => import("../../../server/src/fn-rooms.ts").then(m => m.attachFn) },
  { id: "sky", title: "天合小队", people: "2 人", time: "15–20 分钟", line: "和电脑一起开飞机，七轮以内落地", page: () => import("../sky/SkyTeam.tsx").then(m => m.SkyTeam), room: () => import("../../../server/src/sky-rooms.ts").then(m => m.attachSky) },
  { id: "ed", title: "永恒牌", people: "1–4 人", time: "30–60 分钟", line: "和电脑一队，一章章叫醒永恒族", page: () => import("../ed/EternalDecks.tsx").then(m => m.EternalDecks), room: () => import("../../../server/src/ed-rooms.ts").then(m => m.attachEd) },
  { id: "ct", title: "卡坦岛", people: "2–6 人", time: "60–90 分钟", line: "铺路盖房子，缺什么就找人换", page: () => import("../ct/Catan.tsx").then(m => m.Catan), room: () => import("../../../server/src/ct-rooms.ts").then(m => m.attachCt) },
  { id: "mb", title: "夺心魔虫", people: "2 人", time: "10–20 分钟", line: "好牌一打出来，就可能被对手抢走", page: () => import("../mb/Mindbug.tsx").then(m => m.Mindbug), room: () => import("../../../server/src/mb-rooms.ts").then(m => m.attachMb) },
  { id: "mt", title: "吸爆松饼", people: "2–8 人", time: "15 分钟", line: "正好 10 张手牌，守一圈就赢", page: () => import("../mt/Muffin.tsx").then(m => m.Muffin), room: () => import("../../../server/src/mt-rooms.ts").then(m => m.attachMt) },
  { id: "gd", title: "掼蛋", people: "4 或 6 人", time: "20–60 分钟", line: "和电脑搭档，从 2 打到 A", page: () => import("../gd/Guandan.tsx").then(m => m.Guandan), room: () => import("../../../server/src/gd-rooms.ts").then(m => m.attachGd) },
  { id: "tg", title: "纸牌帮", people: "3–10 人", time: "20 分钟", line: "不能说牌，靠筹码排大小", page: () => import("../tg/TheGang.tsx").then(m => m.TheGang), room: () => import("../../../server/src/tg-rooms.ts").then(m => m.attachTg) },
  { id: "pq", title: "动物礼仪师", people: "2–6 人", time: "10–15 分钟", line: "空着的那格该挂哪张肖像", page: () => import("../pq/Petiquette.tsx").then(m => m.Petiquette), room: () => import("../../../server/src/pq-rooms.ts").then(m => m.attachPq) },
  { id: "bf", title: "魔王试炼", people: "2–4 人", time: "", line: "带电脑队友打魔王", page: () => import("../bf/BossFighters.tsx").then(m => m.BossFighters), room: () => import("../../../server/src/bf-rooms.ts").then(m => m.attachBossFighters) },
  { id: "itb", title: "我是大老板", people: "3–6 人", time: "", line: "谈生意，分钞票", page: () => import("../itb/ImTheBoss.tsx").then(m => m.ImTheBoss), room: () => import("../../../server/src/itb-rooms.ts").then(m => m.attachImTheBoss) },
  { id: "ta", title: "我们之中的威胁", people: "4–8 人", time: "", line: "找出混在队伍里的威胁", page: () => import("../ta/Menace.tsx").then(m => m.Menace), room: () => import("../../../server/src/ta-rooms.ts").then(m => m.attachMenace) },
  { id: "nn", title: "忍者之夜", people: "4–11 人", time: "20 分钟", line: "夜里偷看、调包、暗杀", page: () => import("../nn/NightNinja.tsx").then(m => m.NightNinja), room: () => import("../../../server/src/nn-rooms.ts").then(m => m.attachNightNinja) },
  { id: "hd", title: "犯人在跳舞", people: "3–8 人", time: "10 分钟", line: "犯人牌传来传去，抓住它", page: () => import("../hd/CriminalDance.tsx").then(m => m.CriminalDance), room: () => import("../../../server/src/hd-rooms.ts").then(m => m.attachCriminalDance) },
  { id: "sp", title: "狗运当骰", people: "1–4 人", time: "20 分钟", line: "掷骰子填满狗狗的斑点", page: () => import("../sp/Spots.tsx").then(m => m.Spots), room: () => import("../../../server/src/sp-rooms.ts").then(m => m.attachSpots) },
  { id: "lt", title: "骗子酒馆", people: "2–8 人", time: "10 分钟", line: "吹牛出牌，被抓就开枪", page: () => import("../lt/LiarsTavern.tsx").then(m => m.LiarsTavern), room: () => import("../../../server/src/lt-rooms.ts").then(m => m.attachLiarsTavern) },
  { id: "wm", title: "文字麻将", people: "2–8 人", time: "15 分钟", line: "用字牌凑成词", page: () => import("../wm/WordMahjong.tsx").then(m => m.WordMahjong), room: () => import("../../../server/src/wm-rooms.ts").then(m => m.attachWordMahjong) },
  { id: "ps", title: "奥秘小队", people: "4–6 人", time: "30 分钟", line: "两队默契出牌", page: () => import("../ps/Presages.tsx").then(m => m.Presages), room: () => import("../../../server/src/ps-rooms.ts").then(m => m.attachPresages) },
  { id: "ba", title: "双黑A五十K", people: "4 人", time: "", line: "双黑 A 对两家", page: () => import("../ba/BlackA.tsx").then(m => m.BlackA), room: () => import("../../../server/src/ba-rooms.ts").then(m => m.attachBlackA510K) },
  { id: "tc", title: "巨嘴鸟", people: "2–4 人", time: "15 分钟", line: "一次收走一列水果", page: () => import("../tc/Tucano.tsx").then(m => m.Tucano), room: () => import("../../../server/src/tc-rooms.ts").then(m => m.attachTucano) },
  { id: "du", title: "反转王牌", people: "2–6 人", time: "15 分钟", line: "手牌能整副倒过来用", page: () => import("../du/Dnup.tsx").then(m => m.Dnup), room: () => import("../../../server/src/du-rooms.ts").then(m => m.attachDnup) },
  { id: "ww", title: "一智千金", people: "3–7 人", time: "25 分钟", line: "猜数字，再押谁最准", page: () => import("../ww/WitsWagers.tsx").then(m => m.WitsWagers), room: () => import("../../../server/src/ww-rooms.ts").then(m => m.attachWitsWagers) },
  { id: "tw", title: "双胞胎", people: "3–8 人", time: "20 分钟", line: "把 11 张图配成对", page: () => import("../tw/Twins.tsx").then(m => m.Twins), room: () => import("../../../server/src/tw-rooms.ts").then(m => m.attachTwins) },
  { id: "rr", title: "眼疾手快", people: "2–6 人", time: "", line: "和电脑比手速", page: () => import("../rr/ReflexRace.tsx").then(m => m.ReflexRace), room: () => import("../../../server/src/rr-rooms.ts").then(m => m.attachReflexRace) },
];
