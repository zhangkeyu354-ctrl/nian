import { useEffect, useState } from "react";

const firstPartyPlayKey = "ca:first-party-play-v1";
let seenInThisPage = false;

/** The existing map's status slot is only borrowed on the first seated party game. */
export function useCaFirstTip(eligible: boolean) {
  const [visible,setVisible] = useState(false);
  useEffect(() => {
    if (!eligible) { setVisible(false); return; }
    if (seenInThisPage) return;
    seenInThisPage = true;
    try {
      if (localStorage.getItem(firstPartyPlayKey) === "1") return;
      localStorage.setItem(firstPartyPlayKey,"1");
    } catch {
      try {
        if (sessionStorage.getItem(firstPartyPlayKey) === "1") return;
        sessionStorage.setItem(firstPartyPlayKey,"1");
      } catch { /* Still once in this document if storage is unavailable. */ }
    }
    setVisible(true);
  },[eligible]);
  useEffect(() => {
    if (!visible) return;
    const timer=window.setTimeout(() => setVisible(false),9000);
    return () => window.clearTimeout(timer);
  },[visible]);
  return eligible && visible;
}

export function CaFirstTip({settingUp}:{settingUp:boolean}) {
  return <span className="ca-first-tip" data-ca-first-tip="">
    <b>初次探访 · 更多看规则</b>
    <span>{settingUp?"先拼好一块额外原生地。":"选供给、拼地、安置动物。"}</span>
  </span>;
}
