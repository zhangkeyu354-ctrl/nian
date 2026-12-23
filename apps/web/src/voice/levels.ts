/** 房间语音的实时音量，按昵称发布给正在玩的游戏（0–1）。没开语音时为空。 */
type Levels = Record<string, number>;
let current: Levels = {};
const listeners = new Set<(levels: Levels) => void>();
export function publishVoiceLevels(levels: Levels) { current = levels; for (const fn of listeners) fn(levels); }
export function onVoiceLevels(fn: (levels: Levels) => void) { listeners.add(fn); fn(current); return () => { listeners.delete(fn); }; }
