import { useEffect, useRef, useState } from "react";

/** 香港新站试用期间，只在旧网址的首页显示：一张大横幅，加每台设备弹一次的提示。搬完或不搬了就删掉这个组件。 */
export const NEW_SITE = "https://43-132-188-224.sslip.io";
const OLD_HOST = "dbd-boardgame-8qky.onrender.com";
const SEEN = "hall:newsite-seen";
const seen = () => { try { return localStorage.getItem(SEEN) === "1"; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem(SEEN, "1"); } catch { /* 存不了就算了 */ } };

export function NewSiteBar() {
  const [ok, setOk] = useState(false);
  const ask = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (location.hostname !== OLD_HOST) return;
    // 先从玩家自己的网络试连一次，连不上就不显示，免得点过去是白屏
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 6000);
    fetch(NEW_SITE + "/api/health?lite=1", { mode: "no-cors", cache: "no-store", credentials: "omit", signal: stop.signal })
      .then(() => setOk(true), () => {})
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); stop.abort(); };
  }, []);
  useEffect(() => {
    // 已经打开了别的弹窗（公告、游戏详情）就不抢，下次进首页再弹
    if (!ok || seen() || document.querySelector("dialog[open], .hall-sheet-bg")) return;
    ask.current?.showModal();
    markSeen();
  }, [ok]);
  if (!ok) return null;
  return (
    <>
      <a className="hall2-newsite" href={NEW_SITE + "/"} data-testid="hall-newsite">
        <span className="hall2-newsite-text">
          <b>新网站开放试玩</b>
          <small>游戏都一样，可能更顺。两边房间不相通，和朋友约好一起过去</small>
        </span>
        <span className="hall2-newsite-go">去新网站</span>
      </a>
      <dialog ref={ask} className="hall2-newsite-ask" aria-labelledby="newsite-title" data-testid="hall-newsite-ask" onClick={(e) => e.target === e.currentTarget && ask.current?.close()}>
        <div>
          <h2 id="newsite-title">新网站开放试玩</h2>
          <p>我们在试一个新网站，希望大家玩得更顺。游戏都一样，不用注册，点一下就过去。</p>
          <p>两边的房间、收藏和名字不相通，记得和朋友约好一起过去。</p>
          <a className="hall2-newsite-go" href={NEW_SITE + "/"}>去新网站</a>
          <button type="button" onClick={() => ask.current?.close()}>先留在这里</button>
        </div>
      </dialog>
    </>
  );
}
