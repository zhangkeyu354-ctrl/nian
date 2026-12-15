import { useEffect, useId, useRef, useState } from "react";
import { feel } from "../drawing/feel.ts";
import { toast } from "../feel/index.ts";

/** Ordinary-room contact only: share the public game and code, no other URL parameters. */
export function SplendorInvite({ code, game }: { code: string; game: "gm" | "sd" }) {
  const [copied, setCopied] = useState(false);
  const [copying, setCopying] = useState(false);
  const [manual, setManual] = useState(false);
  const pending = useRef(false);
  const copyButton = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const sectionId = useId();
  const href = new URL(location.pathname, location.origin);
  href.searchParams.set("game", game);
  href.searchParams.set("room", code);
  const url = href.href;

  useEffect(() => {
    if (!manual) return;
    field.current?.focus();
    field.current?.select();
  }, [manual]);
  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(id);
  }, [copied]);

  const close = () => {
    setManual(false);
    copyButton.current?.focus();
  };
  async function copy() {
    if (pending.current) return;
    feel("tap");
    setCopied(false);
    pending.current = true;
    setCopying(true);
    try {
      const clipboard = navigator.clipboard;
      if (typeof clipboard?.writeText !== "function") throw Error("Clipboard unavailable");
      await clipboard.writeText(url);
      setManual(false);
      setCopied(true);
      toast("邀请链接已复制，发给朋友就能加入", "success", 2200);
    } catch {
      if (manual) {
        field.current?.focus();
        field.current?.select();
      } else setManual(true);
    } finally {
      pending.current = false;
      setCopying(false);
    }
  }

  return <section className="gm-sec gm-invite" aria-label="邀请朋友">
    <div className="gm-invite-head">
      <div><small>房间号</small><b className="gm-code-big">{code}</b></div>
      <button type="button" className="gm-btn" ref={copyButton} onClick={() => void copy()}
        aria-expanded={manual} aria-controls={manual ? sectionId : undefined} aria-busy={copying || undefined}>
        {copied ? "已复制链接" : copying ? "正在复制…" : "复制邀请链接"}
      </button>
    </div>
    {manual && <div className="gm-invite-manual" id={sectionId} onKeyDown={(e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      close();
    }}>
      <label className="gm-field">
        <span>手动复制邀请链接</span>
        <input ref={field} value={url} readOnly inputMode="none" spellCheck={false}
          aria-describedby={sectionId + "-help"} />
      </label>
      <div className="gm-invite-help">
        <p className="gm-hint" id={sectionId + "-help"}>自动复制不可用。长按链接，或按 Ctrl/Cmd + C 复制。</p>
        <button type="button" className="gm-btn gm-ghost" onClick={close}>关闭手动复制</button>
      </div>
    </div>}
  </section>;
}
