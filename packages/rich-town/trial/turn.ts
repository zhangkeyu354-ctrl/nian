// 只做横屏：手机竖着拿的时候，整个画面自己转九十度，把手机横过来看正好是正的（锁了自动旋转也能玩）。
export const view = { w: 1, h: 1, /** 画面有没有被转过来 */ turn: false, /** 手机横屏那种矮屏幕，或者电脑上拉得很窄的窗口 */ small: false };
/** 拿在手里能转的才转：手机和平板。电脑窗口拉得再窄也不转（触屏笔记本、电脑版微信的窄窗口也算电脑）。 */
const UA = navigator.userAgent, HAND = !/Windows|MacWechat|CrOS/.test(UA) && (/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(UA) || (navigator.maxTouchPoints > 1 && matchMedia("(pointer:coarse)").matches));
export function layout() {
  const W = innerWidth, H = innerHeight; view.turn = H > W && HAND; view.w = view.turn ? H : W; view.h = view.turn ? W : H; view.small = view.h < 560 || view.w < 1000;
  const b = document.body, r = document.documentElement.style; b.classList.toggle("turn", view.turn); b.classList.toggle("small", view.small); b.classList.toggle("slim", !view.turn && view.small && view.h >= 560); r.setProperty("--w", view.w + "px"); r.setProperty("--h", view.h + "px"); r.setProperty("--az", String(Math.min(1, Math.max(0.6, (view.h - 104) / 300))));
}
/** 手指在画面里的位置（按转过来之后的方向算）。 */
export const pt = (e: { clientX: number; clientY: number }) => (view.turn ? { x: e.clientY, y: innerWidth - e.clientX } : { x: e.clientX, y: e.clientY });
export const rect = (n: Element) => { const r = n.getBoundingClientRect(); return view.turn ? { left: r.top, top: innerWidth - r.right, right: r.bottom, bottom: innerWidth - r.left, width: r.height, height: r.width } : { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
