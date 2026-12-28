import { getAccount, accountEdit, accountPending, pendingAccountId, subscribeAccount } from "./account.ts";
/**
 * 全站统一昵称（玩家反馈 2026-12-09）：设一次，进任何游戏、派对房都自动带出。
 *
 * 各游戏原本各存各的名字（dc:name、cn-name、party-name……）。这里不逐个改游戏代码，
 * 而是在 localStorage 这一层把这些「名字 key」接到同一个昵称上：
 *  - 读任一名字 key：有全站昵称就返回全站昵称；
 *  - 写任一名字 key：同时更新全站昵称。
 * 这样每款游戏原有的读写逻辑完全不变，出问题时删掉 installNicknameBridge() 一行即可回退。
 * 新游戏如果要存昵称，直接用 getNickname / setNickname。
 */
export const NICKNAME_KEY = "zl:nickname";
export const NICKNAME_MAX = 12;

/** 各游戏、派对房存名字用的 key（只列真正存昵称的，不含 CSS 类名之类）。 */
export const LEGACY_NAME_KEYS = [
  "party-name", "cz-name", "arthur:nickname",
  "dc:name", "dd:name", "du:name", "fl:name", "fv:name", "hd:name", "jx:name", "md:name", "hw:name", "nn:name",
  "ps:name", "sc:name", "sk:name", "sp:name", "tc:name", "tw:name", "ww:name",
  "cn-name", "ma-name", "dm-name", "dp-name", "wt-name", "xb-name", "ba-name",
  "kb-name", "rr-name", "bf-name", "ta-name", "itb-name", "nm-name", "lt-name", "wm-name", "cb-name", "un-name", "gm-name", "sd-name",
];
const NAME_KEYS = new Set(LEGACY_NAME_KEYS);

type RawStorage = { get: (k: string) => string | null; set: (k: string, v: string) => void };
let raw: RawStorage = {
  get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* 无痕模式等：昵称只在本页有效 */ } },
};
let memory = "";

const clean = (name: string) => [...name.trim()].slice(0, NICKNAME_MAX).join("");
const HANDOFF="zl:account-name-handoff";type Handoff={id:string;name:string;at:number};let transient:Handoff|null=null,syncing=false;
function pendingName(){try{const v=JSON.parse(sessionStorage.getItem(HANDOFF)??"null") as Handoff|null;if(v&&Date.now()-v.at<300_000&&typeof v.name==="string")return v;}catch{}return transient&&Date.now()-transient.at<300_000?transient:null;}
function writeHandoff(value:Handoff|null){transient=value;try{if(value)sessionStorage.setItem(HANDOFF,JSON.stringify(value));else sessionStorage.removeItem(HANDOFF);}catch{}}
function syncName(){const a=getAccount(),p=pendingName();if(!p||syncing)return;if(!a){if(!accountPending())writeHandoff(null);return;}if(p.id!==a.accountId){writeHandoff(null);return;}if(p.name===a.nickname){writeHandoff(null);return;}syncing=true;void accountEdit("profile",{nickname:p.name}).then(()=>{if(pendingName()?.at===p.at)writeHandoff(null);}).catch(()=>window.dispatchEvent(new Event("account-save-failed"))).finally(()=>{syncing=false;if(pendingName()?.at!==p.at)syncName();});}
subscribeAccount(syncName);

export function getNickname(): string {
  const a=getAccount(),id=a?.accountId??pendingAccountId(),p=pendingName();if(id&&p?.id===id)return p.name;if(a)return a.nickname;if(accountPending())return "";
  return raw.get(NICKNAME_KEY) ?? memory;
}
export function setNickname(name: string) {
  const n = clean(name);
  if (!n) return; // 清空输入框不等于删除昵称
  const id=getAccount()?.accountId??pendingAccountId();if(id){writeHandoff({id,name:n,at:Date.now()});syncName();return;}
  memory = n;
  raw.set(NICKNAME_KEY, n);
}

const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("zh", { granularity: "grapheme" }) : null;
/** 头像上显示的第一个字。表情在字符串里占好几位，直接 slice(0, 1) 会切坏变成问号。 */
export function nameInitial(name: string | undefined): string {
  const n = (name ?? "").trim();
  if (!n) return "";
  return graphemes ? [...graphemes.segment(n)][0]!.segment : Array.from(n)[0]!;
}

let installed = false;
export function installNicknameBridge() {
  if (installed || typeof Storage === "undefined") return;
  installed = true;
  let proto: Storage;
  let ls: Storage;
  try {
    ls = localStorage;
    proto = Object.getPrototypeOf(ls) as Storage;
  } catch {
    return;
  }
  const origGet = proto.getItem;
  const origSet = proto.setItem;
  raw = {
    get: (k) => { try { return origGet.call(ls, k); } catch { return null; } },
    set: (k, v) => { try { origSet.call(ls, k, v); } catch { /* ignore */ } },
  };
  // 迁移：还没有全站昵称时，沿用玩家之前在任意游戏里填过的名字（派对房优先）
  if (!clean(raw.get(NICKNAME_KEY) ?? "")) {
    for (const k of LEGACY_NAME_KEYS) {
      const v = clean(raw.get(k) ?? "");
      if (v) { raw.set(NICKNAME_KEY, v); break; }
    }
  }
  proto.getItem = function (this: Storage, key: string) {
    if (this === ls && NAME_KEYS.has(key)) {
      const nick = getNickname();
      if (nick) return nick;
      if(getAccount()||accountPending())return null;
    }
    return origGet.call(this, key);
  };
  proto.setItem = function (this: Storage, key: string, value: string) {
    if(this===ls&&NAME_KEYS.has(key)&&(getAccount()||accountPending())){setNickname(String(value));return;}
    origSet.call(this,key,value);
    if(this===ls&&NAME_KEYS.has(key))setNickname(String(value));
  };
}
