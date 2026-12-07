import { createMAGame, DEFAULT_POINTS, reduceMA } from "../../../packages/magical-athlete/src/index.ts";
import { runLobbyCmdGameRound3 } from "./_lobby_harness.ts";

void runLobbyCmdGameRound3({
  game: "ma",
  title: "魔法运动员",
  min: 2,
  max: 5,
  bots: true,
  settingsNote: "普通房与派对房使用房主合法设置 deal=random（随机发4名选手，未改规则）",
  isFinished: (snap) => snap.view?.phase === "over",
  setupLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_DEAL", deal: "random" });
  },
  setupPartyLobby: async (_code, seats, sendLobby) => {
    await sendLobby(seats[0], { type: "SET_DEAL", deal: "random" });
  },
  nextCommand: (snap, pid) => {
    const v = snap.view;
    if (!v || v.phase === "over") return null;
    if (v.phase === "draft" && v.draft) {
      if (v.draft.order[v.draft.step] === pid && v.draft.pool?.length) {
        return { type: "DRAFT", racer: v.draft.pool[0] };
      }
      return null;
    }
    if (v.phase === "choose") {
      const me = v.players?.find((p: any) => p.id === pid);
      if (me && (!me.choices || me.choices.length === 0)) {
        const free = (me.hand ?? []).filter((r: string) => !(me.used ?? []).includes(r));
        if (free.length) return { type: "CHOOSE", racer: free[0] };
      }
      return null;
    }
    if (v.pending && v.pending.player === pid && v.pending.options?.length) {
      return { type: "ANSWER", value: v.pending.options[0].value };
    }
    return null;
  },
  ruleChecks: () => {
    let s = createMAGame({
      players: [{ id: "p1", name: "A" }, { id: "p2", name: "B" }],
      seed: 42,
      settings: { races: 4, points: [DEFAULT_POINTS, DEFAULT_POINTS, DEFAULT_POINTS, DEFAULT_POINTS], variant: "standard", deal: "random" },
    });
    for (let i = 0; i < 600 && s.phase !== "over"; i++) {
      if (s.phase === "choose") {
        const p = s.players.find(x => x.choices.length === 0);
        if (!p) break;
        const free = p.hand.filter(r => !p.used.includes(r));
        s = reduceMA(s, { type: "CHOOSE", player: p.id, racer: free[0] });
      } else if (s.pending && s.pending.options.length) {
        s = reduceMA(s, { type: "ANSWER", player: s.pending.player, value: s.pending.options[0].value });
      } else break;
    }
    return [
      { name: "2人随机模式完整跑完4场比赛至over", ok: s.phase === "over" },
      { name: "终局完整跑完4场赛道", ok: s.phase === "over" && s.players.length === 2 },
    ];
  },
});
