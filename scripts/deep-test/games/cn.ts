import { CHINESE_WORDS, createCNGame, reduceCN } from "../../../packages/codenames/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

void runLobbyCmdGameRound3({
  game: "cn",
  title: "行动代号",
  min: 4,
  max: 8,
  bots: false,
  isFinished: (snap) => snap.view?.phase === "over",
  setupLobby: async (_code, seats, sendLobby) => {
    for (let i = 0; i < seats.length; i++) {
      await sendLobby(seats[i], { type: "JOIN_TEAM", team: i % 2 === 0 ? "red" : "blue" });
    }
  },
  setupPartyLobby: async (_code, seats, sendLobby) => {
    for (let i = 0; i < seats.length; i++) {
      await sendLobby(seats[i], { type: "JOIN_TEAM", team: i % 2 === 0 ? "red" : "blue" });
    }
  },
  nextCommand: (snap, pid) => {
    const v = snap.view;
    if (!v || v.phase === "over") return null;
    const myPlayer = snap.players?.find((p: any) => p.playerId === pid);
    const myTeam = myPlayer?.team;
    if (v.phase === "clue" && v.captains?.[v.turn] === pid) {
      return { type: "GIVE_CLUE", word: `甲乙${(v.history?.length ?? 0) + 1}`, number: 1 };
    }
    if (v.phase === "guess" && myTeam === v.turn && v.captains?.[v.turn] !== pid) {
      const idx = (v.cards ?? []).findIndex((c: any) => !c.revealed);
      if (idx >= 0) return { type: "REVEAL", index: idx };
    }
    return null;
  },
  ruleChecks: () => {
    const now = 1_700_000_000_000;
    const s0 = createCNGame({
      players: [
        { id: "p1", name: "A", team: "red" },
        { id: "p2", name: "B", team: "red" },
        { id: "p3", name: "C", team: "blue" },
        { id: "p4", name: "D", team: "blue" },
      ],
      captains: { red: "p1", blue: "p3" },
      words: CHINESE_WORDS,
      seed: 42,
      now,
    });
    const cap = s0.captains[s0.turn];
    const guesser = s0.turn === "red" ? "p2" : "p4";
    const s1 = reduceCN(s0, { type: "GIVE_CLUE", player: cap, word: "测试", number: 1, at: now + 100 });
    const assassinIdx = s1.cards.findIndex(c => c.role === "assassin");
    const s2 = reduceCN(s1, { type: "REVEAL", player: guesser, index: assassinIdx, at: now + 200 });
    return [
      { name: "队长给线索后进入guess阶段", ok: s1.phase === "guess" },
      { name: "翻开杀手词立即判负并进入over阶段", ok: s2.phase === "over" && s2.winner !== s0.turn },
    ];
  },
});
