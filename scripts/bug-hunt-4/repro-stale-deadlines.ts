import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MDRoom } from "../../apps/server/src/md-rooms.ts";
import { TWRoom } from "../../apps/server/src/tw-rooms.ts";
import { WWRoom } from "../../apps/server/src/ww-rooms.ts";
import { JXRoom } from "../../apps/server/src/jx-rooms.ts";
import { FLRoom } from "../../apps/server/src/fl-rooms.ts";
import { HDRoom } from "../../apps/server/src/hd-rooms.ts";
import { NNRoom } from "../../apps/server/src/nn-rooms.ts";

interface ReproResult {
  game: string;
  staleDeadline: number | null;
  phase: string;
  extraTicksFiredOnFinishedOrUntimed: number;
  threwError?: string;
}

const results: ReproResult[] = [];

function checkRoomAfterTimeout(game: string, room: any, now: number, runToTimeoutEnd: () => number) {
  const endNow = runToTimeoutEnd();
  const phase = room.file.state?.phase ?? "lobby";
  const staleDeadline = room.file.deadline ?? null;
  let extra = 0;
  let threwError: string | undefined;
  let t = endNow;
  for (let i = 0; i < 5; i++) {
    t += 1000;
    try {
      if (room.tick(t)) extra++;
    } catch (e: any) {
      threwError = e?.message ?? String(e);
      break;
    }
  }
  results.push({ game, staleDeadline, phase, extraTicksFiredOnFinishedOrUntimed: extra, ...(threwError ? { threwError } : {}) });
}

// 1. md (妙语点睛): let phase timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = MDRoom.create("MDAA", mkdtempSync(join(tmpdir(), "repro-md-")), { clock: () => now, allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2")];
  room.action(ps[0].token, 1, { type: "SET_SETTINGS", count: 3, mode: "text" });
  ps.forEach((p, i) => room.action(p.token, i === 0 ? 2 : 1, { type: "READY" }));
  room.action(ps[0].token, 3, { type: "START", seed: 42 });
  checkRoomAfterTimeout("md", room, now, () => {
    for (let s = 0; s < 5000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 2. tw (双胞胎): let timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = TWRoom.create("TWAA", mkdtempSync(join(tmpdir(), "repro-tw-")), { clock: () => now, allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2")];
  room.action(ps[0].token, 1, { type: "SET_SETTINGS", count: 3 });
  ps.forEach((p, i) => room.action(p.token, i === 0 ? 2 : 1, { type: "READY" }));
  room.action(ps[0].token, 3, { type: "START", seed: 42 });
  checkRoomAfterTimeout("tw", room, now, () => {
    for (let s = 0; s < 5000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 3. ww (一智千金): let timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = WWRoom.create("WWAA", mkdtempSync(join(tmpdir(), "repro-ww-")), { clock: () => now, allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2")];
  room.action(ps[0].token, 1, { type: "SET_SETTINGS", count: 3 });
  ps.forEach((p, i) => room.action(p.token, i === 0 ? 2 : 1, { type: "READY" }));
  room.action(ps[0].token, 3, { type: "START", seed: 42 });
  checkRoomAfterTimeout("ww", room, now, () => {
    for (let s = 0; s < 5000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 4. jx (撞词大作战): choose topic -> write -> let MATCH timeout into ROUND_END (0 nextReady -> key="")
{
  let now = 1_000_000;
  const room = JXRoom.create("JXAA", mkdtempSync(join(tmpdir(), "repro-jx-")), { clock: () => now, allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2"), room.claim("玩家3")];
  const seq = [0, 0, 0, 0];
  const act = (i: number, c: any) => room.action(ps[i].token, ++seq[i], c);
  act(0, { type: "SET_SETTINGS", count: 4 });
  ps.forEach((_, i) => act(i, { type: "READY" }));
  act(0, { type: "START", seed: 42 });
  for (let i = 0; i < 4; i++) {
    try { act(i, { type: "CHOOSE_TOPIC", index: 0 }); break; } catch { seq[i]--; }
  }
  for (let i = 0; i < 4; i++) {
    act(i, { type: "SUBMIT", answers: [{ cell: 0, text: `词${i}_1` }, { cell: 1, text: `词${i}_2` }, { cell: 2, text: `词${i}_3` }] });
  }
  checkRoomAfterTimeout("jx", room, now, () => {
    for (let s = 0; s < 600 && room.file.state?.phase === "MATCH"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 5. fl (Flip 7): let timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = FLRoom.create("FLAA", mkdtempSync(join(tmpdir(), "repro-fl-")), { allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1")];
  const seq = [0, 0];
  const act = (i: number, c: any) => room.action(ps[i].token, room.file.version, ++seq[i], c, now);
  act(0, { type: "SET_COUNT", count: 2 });
  act(0, { type: "READY" });
  act(1, { type: "READY" });
  act(0, { type: "START", seed: 42 });
  checkRoomAfterTimeout("fl", room, now, () => {
    for (let s = 0; s < 10000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 6. hd (犯人在跳舞): let timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = HDRoom.create("HDAA", mkdtempSync(join(tmpdir(), "repro-hd-")), { allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2")];
  const seq = [0, 0, 0];
  const act = (i: number, c: any) => room.action(ps[i].token, room.file.version, ++seq[i], c, now);
  act(0, { type: "SET_COUNT", count: 3 });
  ps.forEach((_, i) => act(i, { type: "READY" }));
  act(0, { type: "START", seed: 42 });
  checkRoomAfterTimeout("hd", room, now, () => {
    for (let s = 0; s < 10000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

// 7. nn (忍者之夜): let timeout carry game to FINISHED
{
  let now = 1_000_000;
  const room = NNRoom.create("NNAA", mkdtempSync(join(tmpdir(), "repro-nn-")), { allowFixedSeed: true });
  const ps = [room.claim("房主"), room.claim("玩家1"), room.claim("玩家2"), room.claim("玩家3")];
  const seq = [0, 0, 0, 0];
  const act = (i: number, c: any) => room.action(ps[i].token, room.file.version, ++seq[i], c, now);
  act(0, { type: "SET_COUNT", count: 4 });
  ps.forEach((_, i) => act(i, { type: "READY" }));
  act(0, { type: "START", seed: 42 });
  checkRoomAfterTimeout("nn", room, now, () => {
    for (let s = 0; s < 10000 && room.file.state?.phase !== "FINISHED"; s++) { now += 1000; room.tick(now); }
    return now;
  });
}

console.log("=== REPRO STALE DEADLINE BUGS (7 GAMES) ===");
console.log(JSON.stringify(results, null, 2));
