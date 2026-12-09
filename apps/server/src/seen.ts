// 跨房间记住「玩过的题」：每台手机把自己见过的题号报上来，开局时避开在场所有人见过的题。
export const SEEN_CAP = 1500;
export interface SeenFile {
  seen?: Record<string, string[]>;
}
/** 存某位玩家报上来的题号（只留最近 SEEN_CAP 个）。 */
export function storeSeen(file: SeenFile, playerId: string, ids: unknown) {
  if (!Array.isArray(ids) || ids.length > 3000 || !ids.every((x) => typeof x === "string" && x.length > 0 && x.length <= 120))
    throw Error("题号格式不对");
  file.seen ??= {};
  file.seen[playerId] = [...new Set(ids as string[])].slice(-SEEN_CAP);
}
/** 在场玩家见过的题号合集。 */
export function seenBy(file: SeenFile, playerIds: string[]) {
  const out = new Set<string>();
  for (const id of playerIds) for (const x of file.seen?.[id] ?? []) out.add(x);
  return [...out];
}
/** 离开或被移出的玩家，不再参与避题。 */
export function forgetSeen(file: SeenFile, playerId: string) {
  if (file.seen) delete file.seen[playerId];
}
