import { useState } from "react";
import type { RefObject } from "react";
import { dialogDrag } from "./feel/sheet-drag.ts";

const MAIN_LINE = "https://43-132-188-224.sslip.io/";
const BACKUP_LINES = [
  "https://152-175-245-117.sslip.io/",
  "https://152.175.245.117.nip.io/",
] as const;

export function hallNetworkLine(origin: string) {
  if (origin === MAIN_LINE.slice(0, -1)) {
    return { title: "备用线路", destinations: BACKUP_LINES };
  }
  if (BACKUP_LINES.some(url => origin === url.slice(0, -1))) {
    return { title: "返回主站", destinations: [MAIN_LINE] as const };
  }
  return null;
}

export function HallNetworkDialog({
  dialog, line,
}: {
  dialog: RefObject<HTMLDialogElement | null>;
  line: NonNullable<ReturnType<typeof hallNetworkLine>>;
}) {
  const [copy, setCopy] = useState<{url: string; status: string} | null>(null);
  const copyLine = async (url: string, button: HTMLButtonElement) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopy({url, status: "已复制"});
    } catch {
      const address = button.closest(".hall-line-destination")?.querySelector<HTMLInputElement>("input");
      if (address) {
        address.focus();
        address.select();
        address.setSelectionRange(0, address.value.length);
      }
      setCopy({url, status: "请长按上方网址复制"});
    }
  };
  return (
    <dialog className="hall-updates hall-line-dialog" ref={dialog}
      aria-labelledby="hall-line-title" data-testid="hall-line-dialog"
      onClick={e => e.target === e.currentTarget && dialog.current?.close()} onClose={() => setCopy(null)} {...dialogDrag()}>
      <header className="hall-updates-head">
        <h2 id="hall-line-title">{line.title === "返回主站" ? "切回主站" : "网络不佳？换条线路"}</h2>
        <button type="button" aria-label="关闭" onClick={() => dialog.current?.close()}>✕</button>
      </header>
      <div className="hall-line-body">
        <p>同一个服务器，只换访问网址。当前线路不稳定时，可以尝试另一条。</p>
        <aside className="hall-line-note">
          <strong>建议打完这一局再切换。</strong>
          <p>账号需要重新登录；游客在本机保存的记录不跨网址共享。对局中途切换不保证能回原座位。</p>
        </aside>
        <div className="hall-line-links">
          {line.destinations.map((url, index) => (
            <div className="hall-line-destination" key={url}>
              <div className="hall-line-buttons">
                <a className={index === 0 ? "hall-line-open primary" : "hall-line-open"} href={url}
                  rel="noreferrer" referrerPolicy="no-referrer"
                  data-testid={"hall-line-open-" + index}>
                  {line.title === "返回主站" ? "打开主站" : index === 0 ? "打开备用线路 1" : "打开备用线路 2"}
                  <span aria-hidden="true">›</span>
                </a>
                <button type="button" className="hall-line-copy" aria-label={"复制" + (line.title === "返回主站" ? "主站网址" : "备用线路 " + (index + 1) + " 网址")}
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
      </div>
    </dialog>
  );
}
