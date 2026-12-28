import type { AgView } from "../../../../packages/agricola/src/protocol.ts";
import type { Act } from "./Ask.tsx";
import { cue } from "./sfx.ts";

/** 与提问面板、可横滚导航独立：撤回后仍在同一位置，两种命令不互相替代。 */
export function UndoControls({ v, myTurn, busy, act }: { v: AgView; myTurn: boolean; busy: boolean; act: Act }) {
  if (!myTurn || v.over || !(v.undo || v.undoAll || v.interaction.stateId === "wait")) return null;
  const go = (whole: boolean) => {
    if (busy || !(whole ? v.undoAll : v.undo)) return;
    cue("undo");
    void act({ t: "undo", whole });
  };
  const protectedStep = !v.undo && !v.undoAll;
  return <div className="ag-undo-controls" role="group" aria-label="撤回操作">
    <button type="button" className="ag-btn" data-testid="ag-undo" disabled={busy || !v.undo} onClick={() => go(false)}>撤回一步</button>
    <button type="button" className="ag-btn" data-testid="ag-undo-all" disabled={busy || !v.undoAll} onClick={() => go(true)}>撤回本次行动</button>
    {protectedStep && <small role="status">当前不能撤回</small>}
  </div>;
}
