import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { dialogDrag } from "./feel/sheet-drag.ts";

const MAIN_LINE = "https://43-132-188-224.sslip.io/";
const BACKUP_LINES = [
  "https://152-175-245-117.sslip.io/",
  "https://152.175.245.117.nip.io/",
] as const;
const ALL_LINES = [MAIN_LINE, ...BACKUP_LINES];
type ProbeResult = { url: string; name: string; passed: number; total: number; ms: number | null };
type Decision = { url: string | null; kind: "stay" | "recommend" | "available" | "similar" | "none" };
type Probe = {
  supported(): boolean;
  measure(signal: AbortSignal): Promise<ProbeResult[] | null>;
  choose(results: ProbeResult[], current: string): Decision;
  resultText(result?: ProbeResult): string;
  message(result: Decision, current: string): string;
};
declare global { interface Window { ZailaiRouteProbe?: Probe } }

let loader: Promise<Probe> | null = null;
function loadProbe(): Promise<Probe> {
  if (window.ZailaiRouteProbe) return Promise.resolve(window.ZailaiRouteProbe);
  if (!loader) loader = new Promise<Probe>((resolve, reject) => {
    // Not an opening-screen dependency. Loading failure leaves every normal
    // hyperlink and copy button available, even on an old/unreliable browser.
    const script = document.createElement("script");
    const done = (ok: boolean) => {
      clearTimeout(timer); script.remove();
      const api = window.ZailaiRouteProbe;
      if (ok && api) resolve(api);
      else reject(new Error("probe unavailable"));
    };
    const timer = window.setTimeout(() => done(false), 5000);
    script.src = "/route-probe-v1.js"; script.async = true;
    script.onload = () => done(true);
    script.onerror = () => done(false);
    document.head.appendChild(script);
  }).catch(error => { loader = null; throw error; });
  return loader;
}

function label(url: string) {
  return url === MAIN_LINE ? "主站" : url === BACKUP_LINES[0] ? "备用线路 1" : "备用线路 2";
}
export function hallNetworkLine(origin: string) {
  const current = origin + "/";
  if (!ALL_LINES.includes(current)) return null;
  return {
    current,
    title: current === MAIN_LINE ? "备用线路" : "返回主站",
    destinations: ALL_LINES.filter(url => url !== current),
  };
}

const COOLDOWN = 30_000;
export function HallNetworkDialog({
  dialog, line, openSequence,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  line: NonNullable<ReturnType<typeof hallNetworkLine>>;
  openSequence: number;
}) {
  const [copy, setCopy] = useState<{url: string; status: string} | null>(null);
  const [results, setResults] = useState<ProbeResult[]>([]);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [status, setStatus] = useState("打开后可自动比较当前线路。");
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const probe = useRef<Probe | null>(null);
  const controller = useRef<AbortController | null>(null);
  const started = useRef(0);
  const lastSequence = useRef(0);
  const stop = () => { controller.current?.abort(); controller.current = null; };
  const run = async () => {
    if (controller.current || Date.now() - started.current < COOLDOWN) return;
    if (typeof AbortController !== "function") {
      setStatus("此浏览器暂不支持自动检测，请手动打开网址。");
      return;
    }
    const ctl = new AbortController(); controller.current = ctl;
    started.current = Date.now(); setSeconds(Math.ceil(COOLDOWN / 1000));
    setResults([]); setDecision(null); setRunning(true);
    setStatus("正在进行 3 次短检测… 手动入口仍可直接使用。");
    try {
      const api = await loadProbe();
      if (ctl.signal.aborted) return;
      probe.current = api;
      if (!api.supported()) {
        setStatus("此浏览器暂不支持自动检测，请手动打开网址。"); return;
      }
      const found = await api.measure(ctl.signal);
      if (!found || ctl.signal.aborted) return;
      const best = api.choose(found, line.current);
      setResults(found); setDecision(best); setStatus(api.message(best, line.current));
    } catch {
      if (!ctl.signal.aborted) setStatus("检测未完成，请手动尝试下方入口。");
    } finally {
      if (controller.current === ctl) {
        controller.current = null; setRunning(false);
      }
    }
  };
  useEffect(() => {
    if (openSequence > lastSequence.current) {
      lastSequence.current = openSequence;
      if (dialog.current?.open) void run();
    }
  }, [openSequence]);
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setInterval(() => setSeconds(Math.max(0, Math.ceil((started.current + COOLDOWN - Date.now()) / 1000))), 1000);
    return () => window.clearInterval(timer);
  }, [seconds > 0]);
  useEffect(() => {
    const hide = () => {
      if (controller.current) { stop(); setRunning(false); setStatus("检测已停止，请稍后重试或手动打开网址。"); }
    };
    window.addEventListener("pagehide", hide);
    return () => { window.removeEventListener("pagehide", hide); stop(); };
  }, []);

  const copyLine = async (url: string, button: HTMLButtonElement) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopy({url, status: "已复制"});
    } catch {
      const address = button.closest(".hall-line-destination")?.querySelector<HTMLInputElement>("input");
      if (address) {
        try { address.focus(); address.select(); address.setSelectionRange(0, address.value.length); } catch { /* manual long-press still available */ }
      }
      setCopy({url, status: "请长按上方网址复制"});
    }
  };
  const result = (url: string) => probe.current?.resultText(results.find(r => r.url === url)) ?? "待检测";
  const recommended = (url: string) => decision?.url === url && decision.kind !== "stay";
  return (
    <dialog className="hall-updates hall-line-dialog" ref={dialog}
      aria-labelledby="hall-line-title" data-testid="hall-line-dialog"
      onClick={e => e.target === e.currentTarget && dialog.current?.close()}
      onClose={() => {
        setCopy(null);
        if (controller.current) { stop(); setRunning(false); setStatus("检测已停止，请稍后重试或手动打开网址。"); }
      }} {...dialogDrag()}>
      <header className="hall-updates-head">
        <h2 id="hall-line-title">网络不佳？换条线路</h2>
        <button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}>✕</button>
      </header>
      <div className="hall-line-body">
        <p>同一游戏服务器，三个访问网址。两个备用网址共用一台备用机器。</p>
        <section className="hall-line-probe" aria-label="线路检测">
          <header><strong>本次网络检测</strong>
            <button type="button" data-testid="hall-line-retry" disabled={running || seconds>0} onClick={() => void run()}>
              {running ? "检测中…" : seconds>0 ? `${seconds} 秒后重测` : "重新检测"}
            </button>
          </header>
          <p role="status" aria-live="polite" data-testid="hall-line-probe-status">{status}</p>
          <div className="hall-line-current">
            <b>{label(line.current)} · 当前</b><span data-testid="hall-line-current-result">{result(line.current)}</span>
          </div>
        </section>
        <p className="hall-line-switch-warning">打完再切换 · 账号需要重新登录</p>
        <div className="hall-line-links">
          {line.destinations.map((url, index) => (
            <div className={"hall-line-destination" + (recommended(url) ? " is-recommended" : "")} key={url}>
              <div className="hall-line-result">
                {recommended(url) && <b>本次建议</b>}
                <span data-testid={"hall-line-result-" + index}>{result(url)}</span>
              </div>
              <div className="hall-line-buttons">
                <a className={"hall-line-open" + (recommended(url) ? " primary" : "")} href={url}
                  rel="noreferrer" referrerPolicy="no-referrer"
                  data-testid={"hall-line-open-" + index}>
                  打开{label(url)}<span aria-hidden="true">›</span>
                </a>
                <button type="button" className="hall-line-copy" aria-label={"复制" + label(url) + "网址"}
                  onClick={e => void copyLine(url, e.currentTarget)} data-testid={"hall-line-copy-" + index}>
                  {copy?.url === url && copy.status === "已复制" ? "已复制" : "复制网址"}
                </button>
              </div>
              <input type="text" readOnly value={url} aria-label={"线路网址 " + (index + 1)} className="hall-line-address"
                onFocus={e => e.currentTarget.select()} spellCheck={false}/>
              <small role="status">{copy?.url === url && copy.status !== "已复制" ? copy.status : ""}</small>
            </div>
          ))}
        </div>
        <p className="hall-line-probe-limit">检测仅参考本次接口连通及成功请求的中位耗时，不代表实际图片、语音或对局速度；未测通也可能是浏览器限制。结果不上传。</p>
        <aside className="hall-line-note">
          <strong>建议打完这一局再切换。</strong>
          <p>与朋友仍可用同一房间号。账号需要重新登录；游客在本机保存的记录不跨网址共享。对局中途切换不保证能回原座位。</p>
        </aside>
      </div>
    </dialog>
  );
}