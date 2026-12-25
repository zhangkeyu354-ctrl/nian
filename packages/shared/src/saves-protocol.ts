/** 关卡存档：所有关卡类游戏共用。请求都带 game（游戏代号）和 code（房号）。 */
export const SAVE_EVENTS = { list: "saves:list", load: "saves:load" } as const;

export interface SaveCard {
  id: string;
  /** 6 位存档码 */
  code: string;
  /** 例如「接下来：第 4 关 水晶巨像」 */
  title: string;
  detail: string;
  /** 上次存的时刻 */
  at: number;
  /** 一起玩过的人，用上次的昵称 */
  names: string[];
  /** 其中几个人现在就在房间里 */
  here: number;
}
export interface SaveList { host: boolean; open: boolean; saves: SaveCard[] }
