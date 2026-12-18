import { useCallback, useEffect, useState } from "react";

const key = "ca:first-actual-play-v1";
const earlierPrivatePreviewKey = "ca:first-party-play-v1";
let seenInThisPage = false;

/** This preference belongs to a browser, not a seat or a particular room. */
export function useCaFirstTip(eligible:boolean) {
  const [visible,setVisible]=useState(false),[paused,pause]=useState(false);
  const dismiss=useCallback(()=>{setVisible(false);pause(false)},[]);
  useEffect(()=>{
    if (!eligible) { dismiss(); return; }
    if (seenInThisPage) return;
    seenInThisPage=true;
    try {
      if (localStorage.getItem(key)==="1"||localStorage.getItem(earlierPrivatePreviewKey)==="1") return;
      localStorage.setItem(key,"1");
    } catch {
      try {
        if (sessionStorage.getItem(key)==="1"||sessionStorage.getItem(earlierPrivatePreviewKey)==="1") return;
        sessionStorage.setItem(key,"1");
      } catch { /* A single appearance in this document if storage is blocked. */ }
    }
    setVisible(true);
  },[eligible,dismiss]);
  useEffect(()=>{
    if (!visible||paused) return;
    const timer=window.setTimeout(dismiss,12000);
    return ()=>window.clearTimeout(timer);
  },[visible,paused,dismiss]);
  return {visible:eligible&&visible,dismiss,pause};
}

export function CaFirstTip({settingUp,dismiss,pause}:{settingUp:boolean;dismiss:()=>void;pause:(focused:boolean)=>void}) {
  return <span className="ca-first-tip" data-ca-first-tip="">
    <span className="ca-first-tip-copy"><b>初次探访</b>
      <span>{settingUp?"先拼额外原生地。":"选供给、拼地、放动物。"}</span>
    </span>
    <button type="button" onFocus={()=>pause(true)} onBlur={()=>pause(false)} onClick={event=>{
      if (event.detail===0) event.currentTarget.closest(".ca-world")?.querySelector<HTMLButtonElement>(".ca-menu")?.focus();
      dismiss();
    }}>知道了</button>
  </span>;
}
