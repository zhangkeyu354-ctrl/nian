import { HMRoom } from "../hm-rooms.ts";
import { versionedParty } from "./versioned.ts";
import { rankScores } from "./action.ts";

/** 只转发 HM 的版本设置，人数、序号和命令本身永远不从传入对象复制。 */
function hmSettings(count: number, raw?: unknown) {
  const cmd: {type: string; count: number; [k: string]: unknown} = {type:"SET_SETTINGS",count};
  if (!raw || typeof raw !== "object") return cmd;
  for (const key of ["side","spirits","pulse","trex","sanctuaries","sprites"]) {
    if (Object.hasOwn(raw,key)) cmd[key]=(raw as Record<string,unknown>)[key];
  }
  return cmd;
}

export const harmoniesParty = (rooms: Map<string, HMRoom>, directory: string) => ({
  ...versionedParty({ game: "hm", min: 1, max: 4, bots: true, rooms, directory, create: code => HMRoom.create(code, directory),
    settings: hmSettings,
    ranking: state => state?.phase === "ended" && state.results ? rankScores(state.results.map(s => s.total)) : null }),
  replaySettings(code: string) {
    const previous=rooms.get(code)?.file.state;
    if(previous?.phase==="ended") return {...previous.config};
  },
});
