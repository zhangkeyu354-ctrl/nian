export const UC_MIN = 4, UC_MAX = 12, UC_WHITE_MIN = 5;
export const UC_BASE_THEMES = {"food": "吃喝", "home": "居家用品", "school": "校园职场", "travel": "出行场所", "fun": "娱乐休闲", "life": "生活日常"} as const;
export const UC_SPECIAL_THEMES = {"schoolRetro": "童年与校园回忆", "netOops": "上网与社交翻车", "romance": "恋爱", "newYear": "过年回家", "workLife": "打工人", "webMemes": "网络热梗"} as const;
export const UC_THEMES = { mixed:"基础混合", ...UC_BASE_THEMES, ...UC_SPECIAL_THEMES } as const;
export type UcTheme = keyof typeof UC_THEMES;
export type UcPhase = "lobby"|"deal"|"clue"|"vote"|"reveal"|"white-guess"|"finished";
export type UcRole = "civilian"|"undercover"|"white";
export type UcSettings = { white:boolean; theme:UcTheme };
export type UcAction =
  | {type:"SETTINGS";settings:UcSettings} | {type:"KICK_OFFLINE";target:string} | {type:"START"} | {type:"RESTART"}
  | ({match:number;round:number;step:number}&({type:"READY"}|{type:"REDRAW_WORD"}|{type:"CLUE";text:string}|{type:"VOTE";target:string}|{type:"ADVANCE"}|{type:"WHITE_GUESS";text:string}));
export const UC_EVENTS = { create:"uc:create", join:"uc:join", claim:"uc:claim", act:"uc:act", update:"uc:update" } as const;
export type UcSnapshot = {
  code:string; version:number; serverNow:number; mySeat:string|null;
  players:{id:string;name:string;online:boolean;host:boolean;alive:boolean}[];
  phase:UcPhase; settings:UcSettings; match:number; round:number; step:number;
  canRedraw:boolean; redrawUsed:boolean;
  deadline:number|null; turn:string|null; order:string[]; ready:string[];
  clues:{id:string;text:string}[]; pastClues:{round:number;clues:{id:string;text:string}[]}[]; candidates:string[]; voted:string[];
  myVote:string|null; whiteGuesser:string|null;
  mine:{word:string|null;white:boolean}|null;
  reveal:{counts:{id:string;votes:number}[];eliminated:string|null;role:UcRole|null;tied:boolean}|null;
  outcome:{winner:UcRole;civilian:string;undercover:string;roles:{id:string;role:UcRole}[];whiteGuess:string|null}|null;
};
