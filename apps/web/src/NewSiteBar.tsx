import { useEffect, useRef, useState } from "react";

/** 网站搬到香港新站：只在旧网址的首页显示一张大横幅，加每台设备每天弹一次的提示。旧站关掉后可以删掉这个组件。 */
export const NEW_SITE = "https://43-132-188-224.sslip.io";
const OLD_HOST = "dbd-boardgame-8qky.onrender.com";
const SEEN = "hall:newsite-seen";
const today = () => new Date().toDateString();
const seen = () => { try { return localStorage.getItem(SEEN) === today(); } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN, today()); } catch { /* 存不了就算了 */ } };

export function NewSiteBar() {
  const [state, setState] = useState<"" | "ok" | "fail">("");
  const ok = state === "ok";
  const ask = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.hostname !== OLD_HOST) return;
    // 先从玩家自己的网络试连一次：连得上才弹窗催人过去；连不上只留横幅，并请他告诉我们
    const stop = new AbortController();
    let left = false;
    const timer = setTimeout(() => stop.abort(), 10_000);
    fetch(NEW_SITE + "/api/health?lite=1", { mode: "no-cors", cache: "no-store", credentials: "omit", signal: stop.signal })
      .then(() => setState("ok"), () => { if (!left) setState("fail"); })
      .finally(() => clearTimeout(timer));
    return () => { left = true; clearTimeout(timer); stop.abort(); };
  }, []);
  useEffect(() => {
    // 已经打开了别的弹窗（公告、游戏详情）就不抢，下次进首页再弹
    if (!ok || seen() || document.querySelector("dialog[open], .hall-sheet-bg")) return;
    ask.current?.showModal();
    markSeen();
  }, [ok]);
  if (!state) return null;
  return (
    <>
      <a className="hall2-newsite" href={NEW_SITE + "/"} data-testid="hall-newsite">
        <span className="hall2-newsite-text">
          <b>网站搬家了，快去新网站玩</b>
          <small>{ok ? "这个旧网站不再更新，以后会关闭" : "这个旧网站以后会关闭。你的网络好像连不上新网站，打不开就点「反馈」告诉我们"}</small>
        </span>
        <span className="hall2-newsite-go">去新网站</span>
      </a>
      <dialog ref={ask} className="hall2-newsite-ask" aria-labelledby="newsite-title" data-testid="hall-newsite-ask" onClick={(e) => e.target === e.currentTarget && ask.current?.close()}>
        <div>
          <h2 id="newsite-title">网站搬家了</h2>
          <p>这个旧网站不再更新，以后会关闭。大家快去新网站玩，游戏都在，不用注册。</p>
          <p>叫上朋友一起过去，两边的房间不相通。到了新网站，记得收藏网址。</p>
          <a className="hall2-newsite-go" href={NEW_SITE + "/"}>去新网站</a>
          <button type="button" onClick={() => ask.current?.close()}>打完这局再去</button>
        </div>
      </dialog>
    </>
  );
}
