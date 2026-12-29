import type { Kind } from "./art.ts";
/** 第一版画面用到的牌：中文名、完整效果、牌脚上的短句 */
export const FACE: Record<string, { name: string; kind: Kind; text: string; tag: string }> = {
  "BASE-015": { name: "有饼干！", kind: "action", text: "从其他每个人手里各抽走 1 张牌。", tag: "每人夺 1 张" },
  "BASE-008": { name: "去死吧土豆", kind: "action", text: "选一个人，弃掉 3 张牌。", tag: "弃 3 张" },
  "BASE-070": { name: "天降菠萝", kind: "action", text: "所有人布下的陷阱全部弃掉。", tag: "清空陷阱" },
  "BASE-021": { name: "拿好", kind: "action", text: "选一个人，跟对方交换全部手牌。", tag: "换手牌" },
  "BASE-011": { name: "我爱火车", kind: "action", text: "所有人同时把整手牌传给下一家。", tag: "整手传走" },
  "BASE-120": { name: "吸爆松饼", kind: "action", text: "摸 5 张牌。", tag: "摸 5 张" },
  "BASE-098": { name: "蛇胳膊", kind: "action", text: "从每位男生手里各抽走 1 张牌。", tag: "各夺 1 张" },
  "BASE-024": { name: "别碰", kind: "trap", text: "把这张牌放到别处。谁把它捡起来，谁弃 5 张牌。", tag: "弃 5 张" },
  "BASE-116": { name: "峰回路转", kind: "trap", text: "你一张手牌都没有的时候，摸 10 张牌。", tag: "空手摸 10" },
  "BASE-003": { name: "你好呀", kind: "trap", text: "跟人打招呼。他回应了，就抽走对方 3 张牌。", tag: "夺 3 张" },
  "BASE-052": { name: "带刀的狗", kind: "counter", text: "挡掉刚翻开的陷阱。", tag: "挡陷阱" },
  "BASE-013": { name: "今天不行", kind: "counter", text: "挡掉刚打出的行动、陷阱或反击。", tag: "全都能挡" },
  "BASE-118": { name: "邪恶蝴蝶", kind: "counter", text: "挡掉刚打出的反击，把那张牌收进自己手里。", tag: "抢走反击" },
  "BASE-045": { name: "没有松饼", kind: "counter", text: "挡掉「吸爆松饼」，自己摸 5 张牌。", tag: "挡松饼 摸 5" },
};
export const KIND_NAME: Record<Kind, string> = { action: "行动", trap: "陷阱", counter: "反击" };
