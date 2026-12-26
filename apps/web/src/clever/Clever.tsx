import { useEffect, useMemo, useRef } from "react";

/** 房间里的聪明绝顶：牌桌是独立页面（public/clever），这里把座位凭证放好再嵌进来。 */
export function Clever({ code, token }: { code: string; token: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const src = useMemo(() => {
    try { localStorage.setItem("clever.seat." + code, token); } catch { return ""; }
    return "/clever/table.html?party=1&room=" + encodeURIComponent(code);
  }, [code, token]);
  // 高度正好是房间顶栏以下剩的地方，外面不出现第二条滚动条。顶上会临时冒出提示条，所以隔一会儿量一次
  useEffect(() => {
    const fit = () => {
      const el = frame.current;
      if (!el) return;
      const h = Math.max(320, Math.round(window.innerHeight - el.getBoundingClientRect().top - window.scrollY)) + "px";
      if (el.style.height !== h) el.style.height = h;
    };
    fit();
    const timer = window.setInterval(fit, 500);
    window.addEventListener("resize", fit);
    return () => { window.clearInterval(timer); window.removeEventListener("resize", fit); };
  }, [src]);
  if (!src) return <p role="alert" style={{ padding: 24, textAlign: "center" }}>这款游戏要在浏览器里存座位，请关掉无痕模式再进来</p>;
  return <iframe ref={frame} src={src} title="聪明绝顶" allow="autoplay" data-testid="clever-frame" style={{ display: "block", width: "100%", height: "calc(100dvh - 45px)", border: 0, background: "#f4dfae" }} />;
}
