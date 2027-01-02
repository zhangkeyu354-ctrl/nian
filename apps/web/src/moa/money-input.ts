/** 保留输入中的整数草稿（不逐位钳制），只接受当前拍卖的合法整数。 */
export function bidDraftValue(draft: string, min: number, max: number): number | null {
  if (!/^\d{1,9}$/.test(draft)) return null;
  const n = Number(draft);
  return Number.isSafeInteger(n) && min <= n && n <= max ? n : null;
}
export function editBidDraft(draft: string, key: string, replace: boolean): string {
  if (key === "Delete") return "";
  if (key === "Backspace") return draft.slice(0, -1);
  if (!/^\d$/.test(key)) return draft;
  const next = (replace ? key : draft + key).replace(/^0+(?=\d)/, "");
  return next.length <= 9 ? next : draft;
}
