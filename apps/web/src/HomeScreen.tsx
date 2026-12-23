import React, { useRef, useState } from "react";
import { haptic } from "./feel/index.ts";
import { dialogDrag } from "./feel/sheet-drag.ts";

type InstallEvent = Event & { prompt: () => Promise<unknown> };
let install: InstallEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); install = e as InstallEvent; });
  window.addEventListener("appinstalled", () => { install = null; });
}
const isApp = () => matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;

/** 「我的」页：把网站放到手机桌面，打开后没有浏览器的地址栏。已经从桌面打开、或在电脑上时不显示。 */
export function HomeScreenRow() {
  const [hidden, setHidden] = useState(() => isApp() || !matchMedia("(pointer: coarse)").matches);
  const help = useRef<HTMLDialogElement>(null);
  if (hidden) return null;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const add = async () => {
    haptic("tap");
    if (!install) { help.current?.showModal(); return; }
    const event = install;
    install = null; // 浏览器只允许用一次
    await event.prompt().catch(() => {});
    if (isApp()) setHidden(true);
  };
  return <>
    <button type="button" className="me-row" data-testid="me-install" onClick={() => void add()}><span>放到手机桌面<small>像 app 一样打开，没有地址栏</small></span><em aria-hidden="true">›</em></button>
    <dialog className="hall-updates" ref={help} aria-labelledby="me-install-title" onClick={(e) => e.target === e.currentTarget && help.current?.close()} {...dialogDrag()}>
      <header className="hall-updates-head"><h2 id="me-install-title">放到手机桌面</h2><button type="button" onClick={() => help.current?.close()} aria-label="关闭">✕</button></header>
      <div className="me-install">
        {/MicroMessenger/i.test(ua) && <p>现在是在微信里打开的，先点右上角「…」，选「在浏览器打开」，再按下面做。</p>}
        <ol>
          {ios ? <><li>点浏览器的「分享」按钮（方框里一个向上的箭头）</li><li>往下找到「添加到主屏幕」，点它</li><li>点右上角「添加」</li></>
            : <><li>点浏览器的菜单（一般是三个点或三条横线）</li><li>选「添加到主屏幕」或「安装应用」</li><li>点「添加」</li></>}
        </ol>
        <p>桌面上会多一个「再来一局」的图标。第一次从那里打开，昵称和收藏可能要重新设一次。</p>
      </div>
    </dialog>
  </>;
}
