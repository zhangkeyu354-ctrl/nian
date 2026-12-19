// A per-tab label, not permission or a choice. It never enables capture on its own.
type MicSeat = { code: string; memberId: string; modeVersion: number };
const key = "party:mic-recovery";
export function rememberPartyCapture(seat: MicSeat) {
  try { sessionStorage.setItem(key, JSON.stringify(seat)); } catch { /* storage may be disabled */ }
}
export function canOfferPartyCapture(seat: MicSeat) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as MicSeat | null;
    return saved?.code === seat.code && saved.memberId === seat.memberId && saved.modeVersion === seat.modeVersion;
  } catch { return false; }
}
export function clearPartyCapture() {
  try { sessionStorage.removeItem(key); } catch { /* no retained hint */ }
}
