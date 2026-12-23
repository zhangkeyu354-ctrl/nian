import { useSyncExternalStore } from "react";

/** 一局正打着：这时候不提示更新，打完（出总结算）或回到房间再提示 */
let playing = false;
const listeners = new Set<() => void>();
export function setPlaying(value: boolean) {
  if (playing === value) return;
  playing = value;
  listeners.forEach(listener => listener());
}
export const usePlaying = () => useSyncExternalStore(
  listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
  () => playing,
);
/** 不经过「开房间」、直接用游戏房号进的老入口：网页不知道这局打完没有，提示里请大家打完再点 */
export const inDirectRoom = (search: string) => {
  const q = new URLSearchParams(search);
  return !q.has("party") && q.has("room");
};
