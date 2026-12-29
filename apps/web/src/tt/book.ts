import { TOKEN_IDS } from "../../../../packages/take-time/src/engine.ts";
import { cleanBook, emptyBook, mergeBook, type Book } from "../../../../packages/take-time/src/protocol.ts";

import { getAccount, accountEdit, accountPending, pendingAccountId, subscribeAccount } from "../account.ts";
const KEY = "tt-book", COOKIE = "zl_tt_book";
/** 每个人自己的过关进度。存两份：微信有时会清掉 localStorage。 */
export function loadGuestBook(): Book {
  let a = emptyBook(), b = a;
  try { a = cleanBook(JSON.parse(localStorage.getItem(KEY) ?? "null"), TOKEN_IDS); } catch { /* 无痕模式或存坏了 */ }
  try { const raw = document.cookie.split("; ").find(x => x.startsWith(COOKIE + "="))?.slice(COOKIE.length + 1); if (raw) for (const x of raw.split("_")) { const [id, tried, n] = x.split("."); b = mergeBook(b, cleanBook({ tried: { [id]: Number(tried) }, done: Number(n) ? { [id]: { n: Number(n), tokens: [] } } : {} }, TOKEN_IDS)); } } catch { /* 禁用 cookie */ }
  return mergeBook(a, b);
}
let pending:{id:string;book:Book}|null=null;
subscribeAccount(()=>{if(!pending)return;const a=getAccount();if(a?.accountId===pending.id){const book=pending.book;pending=null;void accountEdit("progress",{book}).catch(()=>window.dispatchEvent(new Event("account-save-failed")));}else if(!accountPending()){pending=null;window.dispatchEvent(new Event("account-save-failed"));}});
export function loadBook(): Book {return getAccount()?.book??(accountPending()?emptyBook():loadGuestBook());}
export function saveBook(from: Book) {
  const all = mergeBook(loadBook(), from);
  const account=getAccount();if(account){if(JSON.stringify(account.book)!==JSON.stringify(all))void accountEdit("progress",{book:all}).catch(()=>window.dispatchEvent(new Event("account-save-failed")));return all;}
  if(accountPending()){const id=pendingAccountId()!;const first=pending?.id!==id;pending={id,book:pending?.id===id?mergeBook(pending.book,from):cleanBook(from,TOKEN_IDS)};if(first&&typeof window!=="undefined")window.dispatchEvent(new Event("account-save-failed"));return all;}
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* 无痕模式 */ }
  try { document.cookie = `${COOKIE}=${Object.entries(all.tried).map(([id, t]) => `${id}.${t}.${all.done[id]?.n ?? 0}`).join("_")}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; } catch { /* 禁用 cookie */ }
  return all;
}
/** 我有而房间没有的，才需要带进去 */
export const adds = (mine: Book, room: Book) => Object.keys(mine.tried).some(x => !room.tried[x]) || Object.keys(mine.done).some(x => !room.done[x]);
