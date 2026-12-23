import { HWRoom } from "../hw-rooms.ts";
import { sequencedParty } from "./sequenced.ts";
import { rankScores } from "./action.ts";
import { DEFAULT_TARGET, isVariant, variantAllows } from "../../../../packages/hua-wu-yu/src/index.ts";
export const huaWuYuParty = (rooms: Map<string, HWRoom>, directory: string) => {
  const adapter = sequencedParty({ game: "hw", min: 3, max: 12, bots: false, rooms, directory, create: code => HWRoom.create(code, directory), settings: (count, settings) => {
  const s = settings as { mode?: string; variant?: string } | undefined;
  // 派对房：指定了合适的玩法就用；否则 3–8 人经典，9–12 人双票
  const variant = isVariant(s?.variant) && variantAllows(s.variant, count) ? s.variant : count > 8 ? "double" : "classic";
  return { type: "SET_SETTINGS", count, mode: s?.mode === "text" ? "text" : "voice", target: DEFAULT_TARGET, variant };
}, ranking: state => state?.phase === "FINISHED" ? rankScores(state.score) : null });
  return { ...adapter, result: (code: string) => (Date.now() < (rooms.get(code)?.showUntil ?? 0) ? null : adapter.result(code)) };
};
