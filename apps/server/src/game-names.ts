/**
 * 全部游戏代号 → 中文名，状态页和每日统计共用这一份。
 * 名字要和大厅 GameHall.tsx 的 GAMES 标题一致；新游戏漏写时 apps/server/test/game-names.test.ts 会失败。
 */
export const GAME_NAMES: Record<string, string> = {
  ds: "深海任务", camel: "骆驼大赛", dbd: "黎明杀机", ma: "魔法运动员", cn: "行动代号", dm: "请留遗言", rk: "拉密", ss: "汽水走私犯", du: "反转王牌", tc: "巨嘴鸟",
  hm: "自然和弦", az: "花砖物语", sp: "狗运当骰", dd: "秒懂", ps: "奥秘小队", sk: "骷髅王", nn: "忍者之夜", hd: "犯人在跳舞",
  fl: "Flip 7", fv: "Flip 7 复仇版", rr: "眼疾手快", xb: "瞎掰王", ll: "情书", ek: "炸弹猫", pkm: "璀璨宝石：宝可梦", scout: "马戏星探", rt: "大富翁",
  rose: "血与刃的白蔷薇",
  di: "画里有鬼", wft: "巫师飞塔", nd: "脑洞量表", cr: "胡闹咖啡厅", gh: "奥地利大饭店", mi: "美味水果串", gc: "无间风云", tt: "时序谜局", wl: "森森不息", bb: "炸弹克星", ed: "永恒牌", sky: "天合小队", tg: "纸牌帮", gd: "掼蛋", mb: "夺心魔虫", ct: "卡坦岛", mt: "吸爆松饼", dy: "小动物大眼萌", fn: "方鸟", mz: "似帽非帽", moa: "现代艺术", mq: "化妆舞会", bw: "百万美金", fc: "第一类接触", hg: "德国心脏病", clever: "聪明绝顶", pq: "动物礼仪师", lv: "拉斯维加斯", ld: "神秘导语", ab: "出包魔法师", aw: "出包魔法师：我是谁", ag: "农场主",
  uc: "谁是卧底", we: "狼人真言", jx: "JinxO", tw: "双胞胎", avalon: "阿瓦隆", quest: "亚瑟传奇", dc: "截码战", sc: "幸运四叶草",
  md: "喵电感应", hw: "画物语", ww: "一智千金", kb: "卡里巴湖", nm: "牛头王", lt: "骗子酒馆", wm: "文字麻将", cb: "卡波",
  gm: "璀璨宝石", ca: "卡斯卡迪亚之旅", sd: "璀璨宝石·对决", cz: "猜字解底", un: "UNO", lc: "买单", ba: "双黑A五十K", bf: "魔王试炼",
  ta: "我们之中的威胁", cs: "犯罪现场", itb: "我是大老板", wt: "女巫镇",
  // 传情画意、纽约伪画家共用 dp: 房间；统计时按房间里实际玩的那款分开记
  tp: "传情画意", fa: "纽约伪画家", dp: "传情画意 / 纽约伪画家",
  party: "房间",
};

/** Socket.IO 房间名 → 游戏代号。语音信令房间返回 null（和派对房是同一批人），大厅里等公开房间消息的频道也返回 null */
export function gameCodeOfRoom(name: string): string | null {
  const m = /^([a-z]+):/.exec(name);
  if (!m) return /^[A-Z0-9]{4,8}$/.test(name) ? "dbd" : null;
  return m[1] === "voice" ? null : m[1];
}

/** 每日统计里这个房间算哪款游戏；派对房大厅、语音不算开局，返回 null */
export function statsGameName(name: string, drawingMode: (code: string) => string | undefined): string | null {
  let code = gameCodeOfRoom(name);
  if (!code || code === "party") return null;
  if (code === "dp") code = drawingMode(name.slice(3)) ?? code;
  return GAME_NAMES[code] ?? code;
}
