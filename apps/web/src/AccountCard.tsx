import {useEffect,useState,useRef,type FormEvent} from "react";
import {createPortal} from "react-dom";
import {accountAction,accountReady,getAccount,subscribeAccount,importBrowserData,refreshAccount} from "./account.ts";
import {loadGuestBook} from "./tt/book.ts";
import {getNickname} from "./nickname.ts";
import {haptic} from "./feel/index.ts";
import "./account.css";
type Mode="login"|"register"|"recover"|"manage"|"delete"|"change";
export function AccountCard(){
 const dialogRef=useRef<HTMLElement>(null), triggerRef=useRef<HTMLElement|null>(null);
 const [a,setA]=useState(getAccount),[ready,setReady]=useState(accountReady);
 const [mode,setMode]=useState<Mode|null>(null),[username,setUsername]=useState(""),[password,setPassword]=useState(""),[newPassword,setNewPassword]=useState(""),[recovery,setRecovery]=useState(""),[issued,setIssued]=useState(""),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[imported,setImported]=useState(false);
 useEffect(()=>{const update=()=>{setA(getAccount());setReady(accountReady());};const unsubscribe=subscribeAccount(update);update();const failed=()=>setErr("本次资料尚未同步，请检查网络后再试。");window.addEventListener("account-save-failed",failed);return()=>{unsubscribe();window.removeEventListener("account-save-failed",failed);};},[]);
 useEffect(()=>{if(!mode)return;const node=dialogRef.current;if(!node)return;const previous=document.activeElement as HTMLElement|null;triggerRef.current=previous;const target=node.querySelector<HTMLElement>("input,button");target?.focus();return()=>{triggerRef.current?.focus();};},[mode]);
 const choose=(m:Mode|null)=>{if(busy||issued)return;setMode(m);setErr("");setPassword("");setNewPassword("");setRecovery("");};
 const submit=async(e:FormEvent)=>{e.preventDefault();setBusy(true);setErr("");
 try{if(!mode||mode==="manage")return;const path=mode==="change"?"change-password":mode;const result=await accountAction(path,{username,password,newPassword,recovery,nickname:mode==="register"?getNickname():""});
 setPassword("");setNewPassword("");setRecovery("");haptic("success");if(result.recovery)setIssued(result.recovery);else setMode(null);
 }catch(e){setErr(e instanceof Error?e.message:"暂时无法连接，请稍后再试");}finally{setBusy(false);}};
 const logout=async()=>{setBusy(true);setErr("");try{await accountAction("logout",{});setMode(null);setImported(false);haptic("success");}catch(e){setErr(String(e));}finally{setBusy(false);}};
 const importData=async()=>{if(!window.confirm("将本浏览器的旧对局、收藏、时序迷局、深海任务及卡斯卡迪亚剧本成绩合并至此账号？旧对局是本机估算记录，可能包含共用此设备的人玩过的内容。"))return;setBusy(true);setErr("");try{await importBrowserData(loadGuestBook());setImported(true);window.dispatchEvent(new Event("personal-history-changed"));haptic("success");}catch(e){setErr(String(e));}finally{setBusy(false);}};
 return <section className="hall2-sec account-card" data-testid="account-card" aria-label="账号与云端档案">
 <div className="account-top"><span className="account-emblem" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><path d="M4 15a5 5 0 0 1 2-9 7 7 0 0 1 13 4 4 4 0 1 1 0 8H9"/><path d="m10 13 3 3 5-5"/></svg></span><div><b>{a?"云端档案":"随时随地，再来一局"}</b><small>{a?"已登录 · "+a.username:"账号是可选的，游客照常游玩"}</small></div>{a?<span className="account-tag">已连接</span>:null}</div>
 {!ready?<div><p className="account-desc">正在确认账号。不影响游玩，暂时无法同步档案。</p><button className="account-secondary tap" onClick={()=>void refreshAccount()}>重新连接</button></div>:a?<><p className="account-desc">手机和电脑共用对局、时长、收藏、昵称及时序迷局、深海任务独立桌和卡斯卡迪亚剧本成绩。当前房间的座位凭证仍留在本设备。</p><div className="account-actions"><button className="account-primary tap" disabled={busy} onClick={importData}>{imported?"再次合并本机档案":"合并本机旧档案"}</button><button className="account-secondary tap" disabled={busy} onClick={()=>choose("manage")}>账号设置</button></div></>:<><p className="account-desc">注册只需账号和密码。登录后换设备，游玩记忆也跟着你。</p><div className="account-actions"><button className="account-primary tap" data-testid="account-login" onClick={()=>choose("login")}>登录</button><button className="account-secondary tap" data-testid="account-register" onClick={()=>choose("register")}>注册账号</button></div><button className="account-link account-guest tap" data-testid="account-continue-guest" onClick={()=>location.assign("/")}>继续游客 · 返回大厅</button></>}
 {!mode&&err&&<p className="account-error" role="alert">{err}</p>}
 {mode&&createPortal(<div className="account-overlay" onClick={()=>choose(null)}><section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="account-title" className="account-sheet" onClick={e=>e.stopPropagation()} onKeyDown={e=>{if(e.key==="Escape"&&!issued&&!busy){e.preventDefault();choose(null);}if(e.key==="Tab"){const els=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),input:not(:disabled)")??[]);const first=els[0],last=els[els.length-1];if(first&&last&&e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(first&&last&&!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}}>
 <div className="account-sheet-head"><h3 id="account-title">{issued?"请保存恢复码":mode==="register"?"创建账号":mode==="recover"?"恢复账号":mode==="manage"?"账号设置":mode==="delete"?"删除账号":mode==="change"?"修改密码":"欢迎回来"}</h3><button className="account-close tap" aria-label="关闭" onClick={()=>choose(null)} disabled={busy||!!issued}>×</button></div>
 {issued?<><p>这是唯一一次展示恢复码的机会。忘记密码时，用它恢复账号。请自己复制保存，不要发给别人。</p><code className="account-recovery" data-testid="account-recovery">{issued}</code><button className="account-primary tap" onClick={async()=>{try{if(!navigator.clipboard)throw Error();await navigator.clipboard.writeText(issued);setErr("已复制");}catch{setErr("请长按恢复码并复制");}}}>复制恢复码</button><button className="account-secondary tap" onClick={()=>{setIssued("");setMode(null);}}>已安全保存</button></>:mode==="manage"?<><p>本账号不绑定手机或邮箱。忘记密码时只能使用恢复码。</p><button className="account-secondary tap" onClick={()=>choose("change")}>修改密码（生成新恢复码）</button><button className="account-secondary tap" disabled={busy} onClick={logout}>退出此设备</button><button className="account-danger tap" onClick={()=>choose("delete")}>删除账号及云端档案</button></>:<form onSubmit={submit} className="account-form">
 {!(mode==="delete"||mode==="change")&&<label>账号<input data-testid="account-username" value={username} onChange={e=>setUsername(e.target.value)} autoComplete="username" maxLength={24} required placeholder="4–24 位字母、数字或下划线"/></label>}
 {mode==="recover"&&<label>恢复码<input value={recovery} onChange={e=>setRecovery(e.target.value)} autoComplete="off" required /></label>}
 {mode==="delete"&&<p className="account-error">删除后所有设备的登录会失效，云端游玩档案、收藏和个人进度将删除，无法撤销。原本的游客本机数据不会被删除。</p>}
 <label>{mode==="recover"?"新密码":mode==="change"?"当前密码":"密码"}<input data-testid="account-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete={mode==="recover"||mode==="register"?"new-password":"current-password"} required maxLength={128} minLength={10} placeholder="至少 10 位"/></label>
 {mode==="change"&&<label>新密码<input type="password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" minLength={10} maxLength={128} required/></label>}
 <button className={mode==="delete"?"account-danger tap":"account-primary tap"} type="submit" disabled={busy}>{busy?"请稍等…":mode==="register"?"创建并登录":mode==="recover"?"恢复并登录":mode==="delete"?"确认永久删除":mode==="change"?"修改密码":"登录"}</button>
 {mode==="login"&&<button className="account-link tap" type="button" onClick={()=>choose("recover")}>忘记密码？使用恢复码</button>}
 {mode==="register"&&<small>账号数据保存在本站服务器；不会公开你的历史对局或密码。请安全保存注册后显示的恢复码。</small>}
 </form>}
 {err&&<p className="account-error" role="alert">{err}</p>}</section></div>,document.body)}
 </section>;
}
