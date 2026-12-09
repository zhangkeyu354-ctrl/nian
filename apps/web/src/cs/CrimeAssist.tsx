import { useEffect, useRef, useState, type ReactNode } from "react";

export function crimePreference(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem(`crime-scene:${key}`, value);
    return localStorage.getItem(`crime-scene:${key}`);
  } catch {
    return null;
  }
}

export function useEvidenceNotes(room?: string, deal?: number) {
  const key = room && deal !== undefined ? `crime-scene:notes:${room}` : null;
  const [notes, setNotes] = useState<{ key: string; deal: number; cards: string[] } | null>(null);
  useEffect(() => {
    if (!key || deal === undefined) return;
    let cards: string[] = [];
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
      if (saved?.deal === deal && Array.isArray(saved.cards)) cards = saved.cards;
      else sessionStorage.removeItem(key);
    } catch { /* Local notes remain usable in memory. */ }
    setNotes({ key, deal, cards });
  }, [key, deal]);
  const current = notes?.key === key && notes.deal === deal ? notes.cards : [];
  const save = (cards: string[]) => {
    if (!key || deal === undefined) return;
    setNotes({ key, deal, cards });
    try { sessionStorage.setItem(key, JSON.stringify({ deal, cards })); } catch { /* Optional persistence. */ }
  };
  return { cards: current, toggle: (id: string) => save(current.includes(id) ? current.filter((card) => card !== id) : [...current, id]), reset: () => save([]) };
}

export function CaseBoard({ children, open, close }: { children: ReactNode; open: boolean; close: () => void }) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const dragStart = useRef<number | null>(null);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    return () => { if (trigger?.isConnected) trigger.focus({ preventScroll: true }); };
  }, [open]);
  return <div className={`cs-case-board ${open ? "is-open" : ""}`}>
    <button type="button" className="cs-case-shade" aria-label="收起案件板" tabIndex={-1} onClick={close} />
    <div className="cs-case-sheet" id="cs-case-sheet" role={open ? "dialog" : undefined} aria-label="案件板"
      onKeyDown={(event) => { if (event.key === "Escape") close(); }}>
      <div className="cs-case-handle" onPointerDown={(event) => {
        if (event.target instanceof HTMLButtonElement) return;
        dragStart.current = event.clientY;
        event.currentTarget.setPointerCapture(event.pointerId);
      }} onPointerCancel={() => { dragStart.current = null; }} onPointerUp={(event) => {
        if (dragStart.current !== null && event.clientY - dragStart.current > 45) close();
        dragStart.current = null;
      }}>
        <span aria-hidden="true" />
        <button type="button" ref={closeButton} onClick={close} aria-label="关闭案件板">关闭</button>
      </div>
      {children}
    </div>
  </div>;
}

export function ForensicGuide({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return <dialog ref={dialog} className="cs-dialog cs-forensic-guide" aria-labelledby="cs-guide-title" onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === event.currentTarget) close(); }}>
    <section>
      <button className="cs-close" onClick={close} aria-label="关闭操作说明">×</button>
      <h2 id="cs-guide-title">鉴证专家操作说明</h2>
      <p>用案件板上的标记给提示。简报时只听其他玩家发言。</p>
      <ol>
        <li><strong>准备案卷</strong>　选择一块案发地点板，等待凶手秘密选完两张证物。</li>
        <li><strong>第一轮搜证</strong>　在死因、地点及四块场景板上各标记一个选项，确认后锁定。</li>
        <li><strong>简报</strong>　标记齐全后开始简报，按顺序请玩家发言，可用「下一位」推进。</li>
        <li><strong>第二、三轮</strong>　各抽一块新板，换掉一块橙色场景板。在新板上放一个标记，再开始简报。若启用并抽到特殊事件，按事件牌上的说明处理。</li>
      </ol>
      <div className="cs-guide-example" aria-label="标记示意"><span className="cs-bullet visible" aria-hidden="true" />案发地点 · 选中的选项</div>
      <label><input type="checkbox" defaultChecked={crimePreference("forensic-guide-skip") === "1"} onChange={(event) => crimePreference("forensic-guide-skip", event.target.checked ? "1" : "0")} />不再自动显示</label>
      <button className="cs-primary" onClick={close}>知道了</button>
    </section>
  </dialog>;
}
