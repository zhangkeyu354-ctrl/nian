import { useEffect, useId, useRef, type ReactNode } from "react";

/** 弹层：用浏览器自带的 dialog，能按 Esc 关，焦点不会跑到牌桌上 */
export function Sheet({ title, children, onClose, className = "" }: { title: string; children: ReactNode; onClose: () => void; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => { if (d.open) d.close(); };
  }, []);
  return (
    <dialog ref={ref} className={"lc-sheet " + className} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="lc-sheet-in">
        <header><h2 id={id}>{title}</h2><button type="button" className="lc-btn lc-mini" onClick={onClose}>关闭</button></header>
        {children}
      </div>
    </dialog>
  );
}
