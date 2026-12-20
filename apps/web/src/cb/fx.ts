/** 卡波牌桌动效：只改显示。按 data-tid 跟踪每张牌：位置变了就滑过去，点数从看不到变成看得到就翻面。尊重「减少动态效果」。 */

export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface TableShot { rects: Map<string, DOMRect>; vals: Map<string, string | undefined>; deck: DOMRect | null }

export function snapshotTable(root: HTMLElement): TableShot {
  const rects = new Map<string, DOMRect>();
  const vals = new Map<string, string | undefined>();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) {
    rects.set(el.dataset.tid!, el.getBoundingClientRect());
    vals.set(el.dataset.tid!, el.dataset.v);
  }
  return { rects, vals, deck: root.querySelector("[data-deck] .cb-card")?.getBoundingClientRect() ?? null };
}

export function animateTable(root: HTMLElement, before: TableShot) {
  if (reducedMotion()) return;
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) {
    const id = el.dataset.tid!;
    const to = el.getBoundingClientRect();
    if (!to.width) continue;
    const from = before.rects.get(id) ?? (el.closest(".cb-drawn") ? before.deck : null);
    const flipped = before.vals.has(id) && before.vals.get(id) === undefined && el.dataset.v !== undefined;
    const frames: Keyframe[] = [];
    // 选中/取消选中只是上下抬几像素（CSS 过渡自己处理），不算移动
    const moved = !!from && !!from.width && (Math.abs(from.left - to.left) > 3 || Math.abs(from.width - to.width) > 3 || Math.abs(from.top - to.top) > 12);
    if (from && moved) {
      const dx = from.left + from.width / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      const k = from.width / to.width;
      frames.push(
        { transform: `translate(${dx}px, ${dy}px) scale(${k})`, zIndex: 20 },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 14}px) scale(${(k + 1) / 2 + 0.05}) rotate(-3deg)`, offset: 0.55, zIndex: 20 },
        { transform: "none", zIndex: 20 },
      );
      el.animate(frames, { duration: 420, easing: "cubic-bezier(.3,.7,.2,1)" });
    } else if (flipped) {
      el.animate([{ transform: "rotateY(90deg)" }, { transform: "rotateY(0)" }], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
}

/**
 * 把屏幕用满：按牌桌实际可用的宽和高，算出对手牌、牌堆、摸到的牌、自己牌能放多大。
 * 先按每一排的宽度算出上限，再统一按比例缩，直到整列内容刚好放进一屏（底栏另算）。
 * 只用于竖向排版（手机竖屏、电脑）；手机横屏是两栏网格，交给 CSS。
 */
const CAP = { opp: 110, pile: 140, drawn: 170, me: 190 };
let fitKey = "";
let fitOn = false;
let fitRoot: HTMLElement | null = null;
/** 返回 true 表示这次重新算了尺寸（牌会整体变大变小），调用方这一帧不要再做飞牌动画。 */
export function fitTable(root: HTMLElement, extraReserve = 0): boolean {
  const party = root.closest<HTMLElement>(".party-game");
  const H = (party ? party.clientHeight : innerHeight) - 2;
  const key = [innerWidth, H, extraReserve, root.className.replace(/\s*(fit|pick-\w+)\b/g, ""), ...Array.from(root.querySelectorAll(".cb-row")).map((r) => r.childElementCount)].join("|");
  // 尺寸条件没变就沿用上次结果。React 改 className（比如进入/退出选牌）会把 fit 类冲掉，这里补回即可，
  // 不能因此重算——重算会让对手牌整体缩放抽搐（2026-12-20 反馈 #3396）。
  if (key === fitKey && root === fitRoot) { if (fitOn) root.classList.add("fit"); return false; }
  fitKey = key;
  fitRoot = root;
  fitOn = false;
  const cs = getComputedStyle(root);
  // 手机横屏是两栏网格，尺寸交给 CSS
  if (matchMedia("(orientation: landscape) and (max-height: 520px)").matches || (cs.display !== "flex" && cs.display !== "grid")) { root.classList.remove("fit"); return true; }
  const inner = (el: Element | null) => {
    if (!el) return 0;
    const s = getComputedStyle(el);
    return (el as HTMLElement).clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  };
  const gapOf = (el: Element | null) => (el ? parseFloat(getComputedStyle(el).columnGap) || 0 : 0);
  // 每排宽度给出的上限
  const oppRows = Array.from(root.querySelectorAll(".cb-opp .cb-row.small"));
  const oppN = Math.max(4, ...oppRows.map((r) => r.querySelectorAll(".cb-card").length));
  // 取最窄的那一排（4–5 人时第二排对手是半宽）
  // 牌间距 = 牌宽的 10%（CSS 里同样这么算），所以 N 张牌要 N + 0.1(N-1) 个牌宽，再留 2px 余量防换行
  const per = (W: number, n: number, minGap: number) => Math.min((W - 2 - minGap * (n - 1)) / n, (W - 2) / (n + 0.1 * (n - 1)));
  const maxOpp = oppRows.length ? Math.min(...oppRows.map((r) => per(inner(r), oppN, 4))) : CAP.opp;
  const mineRow = root.querySelector(".cb-row.mine");
  const mineN = Math.max(1, mineRow?.querySelectorAll(".cb-card").length ?? 4);
  const ms = mineRow ? getComputedStyle(mineRow) : null;
  const cols = ms && ms.display === "grid" ? ms.gridTemplateColumns.split(" ").length : mineN;
  const maxMe = mineRow ? per(inner(mineRow), cols, 8) - 4 : CAP.me;
  const tbl = root.querySelector(".cb-table");
  const tw = inner(tbl) - gapOf(tbl) * 2 - 16;
  const maxPile = tw / 3.5, maxDrawn = maxPile * 1.3;
  const lim = {
    opp: Math.min(CAP.opp, maxOpp), pile: Math.min(CAP.pile, maxPile), drawn: Math.min(CAP.drawn, maxDrawn), me: Math.min(CAP.me, maxMe),
  };
  // 牌之间保持层次：自己的牌最大，摸到的牌和它差不多，牌堆、对手依次小一点
  lim.opp = Math.min(lim.opp, lim.me * 0.9);
  lim.pile = Math.min(lim.pile, lim.me * 0.9);
  lim.drawn = Math.min(lim.drawn, lim.me * 1.05);
  const apply = (so: number, sm = 1) => {
    root.style.setProperty("--fit-opp", (lim.opp * so).toFixed(1) + "px");
    root.style.setProperty("--fit-pile", (lim.pile * so).toFixed(1) + "px");
    root.style.setProperty("--fit-drawn", (lim.drawn * so).toFixed(1) + "px");
    root.style.setProperty("--fit-me", (lim.me * sm).toFixed(1) + "px");
  };
  // 内容实际要多高：临时去掉「至少一屏高」，量自然高度（自动留白的 margin 会归零）
  const used = () => {
    const old = root.style.minHeight;
    root.style.minHeight = "0px";
    const h = root.scrollHeight;
    root.style.minHeight = old;
    return h + extraReserve;
  };
  root.classList.add("fit");
  fitOn = true;
  // 先缩对手和牌桌（最多缩到 55%），自己的牌尽量保持最大；还放不下再一起缩
  apply(1);
  if (used() <= H) {
    // 屏幕还有富余（2–3 人竖屏常见）：放宽层次，对手牌、牌堆、摸到的牌再放大，尽量把空白用掉
    const roomy = {
      opp: Math.min(CAP.opp, maxOpp, lim.me), pile: Math.min(CAP.pile, tw / 3.1, lim.me), drawn: Math.min(CAP.drawn, tw / 2.5, lim.me * 1.3), me: lim.me,
    };
    const tight = { ...lim };
    Object.assign(lim, roomy);
    apply(1);
    if (used() <= H) return true;
    // 放不下就在原尺寸和放大尺寸之间找最大的
    let a = 0, b = 1;
    const mix = (t: number) => { for (const k of ["opp", "pile", "drawn"] as const) lim[k] = tight[k] + (roomy[k] - tight[k]) * t; apply(1); };
    for (let i = 0; i < 7; i++) { const m = (a + b) / 2; mix(m); if (used() <= H) a = m; else b = m; }
    mix(a);
    return true;
  }
  let lo = 0.55, hi = 1;
  apply(lo);
  if (used() <= H) {
    for (let i = 0; i < 7; i++) { const m = (lo + hi) / 2; apply(m); if (used() <= H) lo = m; else hi = m; }
    apply(lo);
    return true;
  }
  lo = 0.3; hi = 1;
  for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; apply(0.55 * m, m); if (used() <= H) lo = m; else hi = m; }
  apply(0.55 * lo, lo);
  return true;
}
