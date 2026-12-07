import type { Page } from "playwright";

export interface UIAnomaly {
  kind: "DUPLICATE_BUTTON" | "STRAY_ROOM_BTN" | "HORIZONTAL_OVERFLOW" | "BUTTON_OCCLUDED" | "TEXT_CLIPPED" | "DIALOG_STUCK";
  severity: "P0" | "P1" | "P2";
  detail: string;
}

const SINGLETON_BTN_RE = /^(暂离|解散房间|解散|换座|离开房间|退出房间|回到座位|返回大厅|返回派对房|继续|确认|提交|开始游戏|开始对局|开始牌局|再来一局|同一批人再来|下一轮|下一局|认领座位)$/;
const ROOM_CTRL_RE = /(暂离|解散房间|换座|踢出|移出)/;

export async function auditPageUI(page: Page, label: string): Promise<UIAnomaly[]> {
  return page.evaluate(
    ({ lbl, singletonSrc, roomCtrlSrc }) => {
      const singletonRe = new RegExp(singletonSrc);
      const roomCtrlRe = new RegExp(roomCtrlSrc);
      const issues: UIAnomaly[] = [];
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // 1. Horizontal overflow
      if (document.documentElement.scrollWidth > vw + 2) {
        issues.push({
          kind: "HORIZONTAL_OVERFLOW",
          severity: "P1",
          detail: `${lbl}: scrollWidth=${document.documentElement.scrollWidth} > innerWidth=${vw}`,
        });
      }

      // 2. Scan all visible interactive buttons / summaries
      const btns = [...document.querySelectorAll<HTMLElement>('button, [role="button"], summary')].filter((el) => {
        const st = getComputedStyle(el);
        if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.05) return false;
        const r = el.getBoundingClientRect();
        return r.width > 2 && r.height > 2;
      });

      const counts = new Map<string, number>();
      const strayRoomBtns: string[] = [];
      const occludedBtns: string[] = [];
      const clippedTexts: string[] = [];

      for (const el of btns) {
        const txt = (el.innerText || el.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
        if (!txt) continue;
        const r = el.getBoundingClientRect();

        // Count singleton room/action buttons
        if (singletonRe.test(txt)) {
          counts.set(txt, (counts.get(txt) ?? 0) + 1);
        }

        // Detect room-control buttons leaking inside card/tile/rack/hand/grid containers
        if (roomCtrlRe.test(txt)) {
          const insideGameItem = el.closest(
            '[class*="tile"], [class*="rack"], [class*="card"], [class*="hand"], [class*="board"], [class*="grid"], [data-testid*="card"], [data-testid*="tile"]',
          );
          if (insideGameItem && !el.closest(".rk-menu, .menu, dialog, [role='dialog'], .party-people, .host-kick-list")) {
            strayRoomBtns.push(`${txt} inside <${insideGameItem.tagName.toLowerCase()}.${insideGameItem.className}>`);
          }
        }

        // Check occlusion for in-viewport enabled buttons
        const disabled = (el as HTMLButtonElement).disabled || el.getAttribute("aria-disabled") === "true";
        if (!disabled && r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw && r.width >= 16 && r.height >= 16) {
          const cx = Math.min(vw - 2, Math.max(2, r.left + r.width / 2));
          const cy = Math.min(vh - 2, Math.max(2, r.top + r.height / 2));
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
            const hitDesc = `${hit.tagName.toLowerCase()}${hit.className ? "." + String(hit.className).trim().split(/\s+/).slice(0, 2).join(".") : ""}`;
            // Ignore decorative pointer-events overlays that shouldn't block, or report real blockers
            occludedBtns.push(`"${txt.slice(0, 16)}" occluded by ${hitDesc}`);
          }
        }

        // Check horizontal text clipping on buttons with overflow hidden
        const st = getComputedStyle(el);
        if ((st.overflowX === "hidden" || st.overflow === "hidden") && el.scrollWidth > el.clientWidth + 6 && txt.length >= 2) {
          clippedTexts.push(`"${txt.slice(0, 20)}" (${el.scrollWidth}>${el.clientWidth})`);
        }
      }

      for (const [txt, n] of counts) {
        if (n > 1) {
          issues.push({
            kind: "DUPLICATE_BUTTON",
            severity: "P1",
            detail: `${lbl}: 按钮「${txt}」在页面上重复出现 ${n} 次`,
          });
        }
      }
      if (strayRoomBtns.length > 0) {
        issues.push({
          kind: "STRAY_ROOM_BTN",
          severity: "P0",
          detail: `${lbl}: 房间操作按钮异常出现在牌/卡区域旁 (${strayRoomBtns.length}处，如 ${strayRoomBtns.slice(0, 3).join("; ")})`,
        });
      }
      if (occludedBtns.length > 0) {
        issues.push({
          kind: "BUTTON_OCCLUDED",
          severity: "P1",
          detail: `${lbl}: 按钮被遮挡 (${occludedBtns.slice(0, 3).join("; ")})`,
        });
      }
      if (clippedTexts.length > 0) {
        issues.push({
          kind: "TEXT_CLIPPED",
          severity: "P2",
          detail: `${lbl}: 按钮文字被裁切 (${clippedTexts.slice(0, 3).join("; ")})`,
        });
      }

      return issues;
    },
    { lbl: label, singletonSrc: SINGLETON_BTN_RE.source, roomCtrlSrc: ROOM_CTRL_RE.source },
  );
}
