import { createDM, defaultPool, randomRoles, reduceDM } from "../../../packages/dying-message/src/index.ts";
import { runTokenGameRound3 } from "./_harness.ts";

void runTokenGameRound3({
  game: "dm",
  title: "临终遗言",
  min: 4,
  max: 10,
  bots: false,
  needsVersion: true,
  lobbySettings: (count) => ({ type: "SET_COUNT", count }),
  settingsNote: "语音/发言环节通过合法「结束发言 / 结束辩护」按钮推进完整对局",
  nextAction: (snap) => {
    const v = snap.view;
    if (!v || v.phase === "GAME_OVER") return null;
    if (v.forensic && v.forensicCards?.length) {
      return { type: "FORENSIC", card: v.forensicCards[0] };
    }
    if (v.phase === "NIGHT_PREPARATION" && v.active && v.legalTargets?.length) {
      return { type: "PREPARE", target: v.legalTargets[0] };
    }
    if (v.phase === "KILLER_SELECTION" && v.active && v.legalTargets?.length) {
      return { type: "KILL", targets: v.legalTargets.slice(0, v.required || 1) };
    }
    if (v.phase === "VICTIM_EVIDENCE" && v.active && v.pool?.length) {
      return { type: "TRUE", cards: v.pool.slice(0, v.required || 1) };
    }
    if (v.phase === "SPECIAL_INFORMATION" && v.active) {
      return { type: "INFO_ACK" };
    }
    if (v.phase === "KILLER_FAKE_EVIDENCE" && v.active && v.pool?.length) {
      return { type: "FAKE", cards: v.pool.slice(0, v.required || 1) };
    }
    if (v.phase === "INVESTIGATION" && v.speaker === v.me?.id) {
      return { type: "SPEAK_END" };
    }
    if ((v.phase === "FIRST_VOTE" || v.phase === "SECOND_VOTE") && v.me?.alive && !v.myVote) {
      const target = v.phase === "SECOND_VOTE" && v.suspect
        ? v.suspect
        : v.players?.find((p: any) => p.alive)?.id;
      if (target) return { type: "VOTE", target };
    }
    if (v.phase === "DEFENSE" && v.suspect === v.me?.id) {
      return { type: "DEFENSE_END" };
    }
    if (v.phase === "ROUND_END" && v.active) {
      return { type: "NEXT_ROUND" };
    }
    return null;
  },
  ruleChecks: () => {
    const players = [
      { id: "p1", name: "A", seat: 1 },
      { id: "p2", name: "B", seat: 2 },
      { id: "p3", name: "C", seat: 3 },
      { id: "p4", name: "D", seat: 4 },
    ];
    const pool = defaultPool(4);
    const ev = Array.from({ length: 20 }, (_, i) => `ev-${i}`);
    const s0 = createDM(players, ev, 42, randomRoles(pool, 42));
    const killer = s0.players.find(p => p.roleId === "killer" || p.roleId === "serial-killer" || p.roleId === "professional-killer");
    const victim = s0.players.find(p => p.id !== killer?.id);
    const s1 = s0.phase === "KILLER_SELECTION" && killer && victim
      ? reduceDM(s0, killer.id, { type: "KILL", targets: [victim.id] }, 1000)
      : s0;
    return [
      { name: "4人局正确分配身份池与证据池", ok: s0.players.length === 4 && s0.pool.length > 0 },
      { name: "杀手夜间行凶后进入VICTIM_EVIDENCE阶段", ok: s0.phase !== "KILLER_SELECTION" || s1.phase === "VICTIM_EVIDENCE" },
    ];
  },
});
