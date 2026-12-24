/** 脑洞量表的演出时长。网页按它演，服务器按它把倒计时往后推，改时长只改这里。 */
/** 一张答题卡：飞到灯下、试管一格一格往上涨、判对错、放回去 */
export const REVEAL_MS = 2900;
/** 试管开始涨；每涨一格多久 */
export const RISE_AT = 700;
export const RISE_STEP = 85;
/** 判对错的那一下 */
export const JUDGE_AT = 1750;
/** 快放时一张多久 */
export const FAST_MS = 950;
/** 点名翻牌：被点到的人这么久没翻，服务器替他翻，免得有人走开整桌卡住 */
export const FLIP_WAIT_MS = 15000;
/** 最后一轮翻完，先停在结果上让大家看清楚；派对房里停这么久自动进结算 */
export const LOOK_MS = 6000;
/** 结算演完、看一眼，派对房再弹总结算 */
export const FINAL_MS = 7500;
