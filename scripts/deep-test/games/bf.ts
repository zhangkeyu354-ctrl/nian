import {
  BOSSES,
  CLASSES,
  RACES,
  botFor,
  createGame,
  newCampaign,
  reduce,
  setupFor,
} from "../../../packages/boss-fighters/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

const RACE_IDS = [...(RACES as readonly string[])];
const CLASS_IDS = [...(CLASSES as readonly string[])];

void runLobbyCmdGameRound3({
  game: "bf",
  title: "魔王试炼",
  min: 2,
  max: 4,
  bots: true,
  isFinished: (snap) => snap.view?.phase === "won" || snap.view?.phase === "lost",
  setupLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_MODE", mode: "single" });
    await sendLobby(seats[0], { type: "SET_DIFFICULTY", difficulty: "beginner" });
    for (let i = 0; i < seats.length; i++) {
      await sendLobby(seats[i], { type: "PICK", race: RACE_IDS[i % RACE_IDS.length], cls: CLASS_IDS[i % CLASS_IDS.length] });
    }
  },
  setupPartyLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_MODE", mode: "single" });
    await sendLobby(seats[0], { type: "SET_DIFFICULTY", difficulty: "beginner" });
    for (let i = 0; i < seats.length; i++) {
      await sendLobby(seats[i], { type: "PICK", race: RACE_IDS[i % RACE_IDS.length], cls: CLASS_IDS[i % CLASS_IDS.length] });
    }
  },
  onPartyGameMounted: async (a, b) => {
    for (const p of [a, b]) {
      const skip = p.getByRole("button", { name: /跳过|开始|进入/ }).first();
      if (await skip.isVisible().catch(() => false)) await skip.click().catch(() => {});
    }
  },
  nextCommand: (snap, _pid, _seatIdx, isHost) => {
    const v = snap.view;
    if (!v || v.phase === "won" || v.phase === "lost") return null;
    const mySeat: number = typeof snap.mySeat === "number" ? snap.mySeat : -1;
    if (mySeat < 0) return null;
    if (v.phase === "chooseStarter") {
      return isHost ? { type: "CHOOSE_STARTER", starter: v.heroes?.[0]?.seat ?? 0, version: snap.version } : null;
    }
    const cmd = botFor(v, mySeat);
    if (!cmd) return null;
    const { seat: _s, ...rest } = cmd as any;
    return { ...rest, version: snap.version };
  },
  ruleChecks: () => {
    const c = newCampaign("测试团", [
      { name: "A", race: RACE_IDS[0], cls: CLASS_IDS[0] },
      { name: "B", race: RACE_IDS[1], cls: CLASS_IDS[1] },
    ]);
    const bossId = Object.keys(BOSSES)[0];
    let s = createGame(setupFor(c, bossId, "beginner", 42));
    s = reduce(s, { type: "CHOOSE_STARTER", seat: s.heroes[0].seat, by: 0 });
    const afterGiveUp = reduce(s, { type: "GIVE_UP", seat: s.heroes[0].seat });
    return [
      { name: "选定先手英雄后进入action战斗阶段", ok: s.phase === "action" },
      { name: "放弃挑战立即进入lost终局状态", ok: afterGiveUp.phase === "lost" },
    ];
  },
});
