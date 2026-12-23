import { createContext, useContext, useId, useLayoutEffect, useRef } from "react";
import { COLOR_NAME, COLORS, DARK_COLORS, KIND_NAME, isWild, type Card, type Color } from "../../../../packages/uno/src/index.ts";
import { cardArt, flipArt, type FlipColor, type FlipFace, type UNColor, type UNFace } from "./card-art.ts";

/** 小标签上的简写 */
export const SYMBOL: Partial<Record<Card["k"], string>> = { skip: "⊘", rev: "⇄", d2: "+2", d4: "+4", w4: "+4", wr4: "+4", w6: "+6", w10: "+10", dall: "全弃", skall: "全跳", wroul: "轮盘", w: "", d1: "+1", wd2: "+2", flip: "翻", d5: "+5", wdc: "抽色" };
export const cardText = (c: Card) => (c.c ? COLOR_NAME[c.c] : "") + (c.k === "n" ? String(c.v) : KIND_NAME[c.k]);

/** 牌面全部用 Codex 复刻的 SVG（用户认可的牌面，不要改） */
const COLOR_EN: Partial<Record<Color, UNColor>> = { r: "red", y: "yellow", g: "green", b: "blue" };
const FACE_OF: Partial<Record<Card["k"], UNFace>> = {
  skip: "skip", rev: "reverse", d2: "draw2", w: "wild", w4: "wild-draw4",
  d4: "no-mercy-colored-draw4", dall: "no-mercy-discard-color", skall: "no-mercy-skip-all",
  wr4: "no-mercy-reverse-draw4", w6: "no-mercy-draw6", w10: "no-mercy-draw10", wroul: "no-mercy-color-roulette",
};
/** Flip 模式下当前朝上的一面（null=不是 Flip），牌面按这一面取 Codex 复刻的 Flip 牌 */
export const FlipSideCtx = createContext<"light" | "dark" | null>(null);
const FLIP_COLOR: Partial<Record<Color, FlipColor>> = { r: "red", y: "yellow", g: "green", b: "blue", p: "pink", t: "teal", o: "orange", u: "purple" };
const FLIP_FACE: Partial<Record<Card["k"], FlipFace>> = { d1: "draw1", rev: "reverse", skip: "skip", flip: "flip", d5: "draw5", skall: "skip-everyone", w: "wild", wd2: "wild-draw2", wdc: "wild-draw-color" };
function flipArtFor(card: Omit<Card, "id">, side: "light" | "dark"): string | null {
  const dark = card.c ? ["p", "t", "o", "u"].includes(card.c) : card.k === "wdc" || (card.k === "w" && side === "dark");
  const face = card.k === "n" ? (String(card.v) as FlipFace) : FLIP_FACE[card.k];
  if (!face) return null;
  try { return flipArt(dark ? "dark" : "light", card.c ? FLIP_COLOR[card.c]! : null, face); } catch { return null; }
}
export function artFor(card: Card | Omit<Card, "id"> | null, flipSide: "light" | "dark" | null = null): string | null {
  if (!card) return cardArt(null, "back");
  if (flipSide) return flipArtFor(card, flipSide);
  if (card.k === "n") return cardArt(COLOR_EN[card.c!]!, String(card.v) as UNFace);
  const f = FACE_OF[card.k];
  if (!f) return null;
  return isWild(card.k) ? cardArt(null, f) : cardArt(COLOR_EN[card.c!]!, f);
}

export function CardFace({ card, size = "md" }: { card: Card | null; size?: "sm" | "md" | "lg" }) {
  const side = useContext(FlipSideCtx);
  return <span className={"un-card " + size} aria-label={card ? cardText(card) : "牌背"}><img src={artFor(card, side) ?? undefined} alt="" draggable={false} /></span>;
}

/** 选颜色：四瓣色轮，写明手里每种颜色还有几张 */
export function ColorRow({ onPick, dark, hand = [] }: { onPick: (c: Color) => void; dark?: boolean; hand?: Card[] }) {
  return (
    <div className="un-colors" data-testid="un-colors">
      {(dark ? DARK_COLORS : COLORS).map((c) => {
        const n = hand.filter((x) => x.c === c).length;
        return <button key={c} className={"un-color c-" + c} data-testid={"un-color-" + c} onClick={() => onPick(c)}><span>{COLOR_NAME[c]}<small>{n ? `手里 ${n} 张` : "手里没有"}</small></span></button>;
      })}
    </div>
  );
}

const UNO_MODAL_FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]';

export function Modal({ title, children, onClose, restoreFocus, wheel }: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  restoreFocus?: () => HTMLElement | null;
  /** 色轮：不要白底卡片，浮在牌桌中间 */
  wheel?: boolean;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef(restoreFocus);
  restoreRef.current = restoreFocus;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!dialog.open) dialog.showModal();
    // Never put initial keyboard focus on a destructive takeover.
    cancelRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      // Run after React removes this dialog (and after any native focus restoration).
      queueMicrotask(() => {
        if (dialog.isConnected || document.querySelector(".un-modal[open]")) return;
        const preferred = restoreRef.current?.() ?? opener;
        if (preferred?.isConnected && preferred.tabIndex >= 0 && !preferred.matches(":disabled")) preferred.focus();
      });
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={"un-modal" + (wheel ? " wheel" : "")}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => {
        if (e.key !== "Tab") return;
        const focusable = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(UNO_MODAL_FOCUSABLE))
          .filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.getClientRects().length);
        const first = focusable[0], last = focusable.at(-1);
        if (!first || !last) return;
        if (e.shiftKey && (document.activeElement === first || !e.currentTarget.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !e.currentTarget.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }}
    >
      <div className="un-modal-card">
        <h3 id={titleId}>{title}</h3>
        {children}
        <button ref={cancelRef} className="un-btn un-ghost" onClick={onClose}>取消</button>
      </div>
    </dialog>
  );
}

export const COLOR_CN: Record<Color, string> = { r: "红色", y: "黄色", g: "绿色", b: "蓝色", p: "粉色", t: "青色", o: "橙色", u: "紫色" };
