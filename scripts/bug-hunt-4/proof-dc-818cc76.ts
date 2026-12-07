import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

async function main() {
  const dcModPath = process.env.DC_ROOM_MODULE ?? "../../apps/server/src/dc-rooms.ts";
  const engineModPath = process.env.DC_ENGINE_MODULE ?? "../../packages/decrypto/src/index.ts";
  const dcMod = await import(dcModPath.includes(":") ? pathToFileURL(dcModPath).href : dcModPath);
  const engMod = await import(engineModPath.includes(":") ? pathToFileURL(engineModPath).href : engineModPath);

  const { DCRoom, DC_SAND_MS, DC_NEXT_MS } = dcMod;
  const { encryptorOf } = engMod;

  let now = 1_000_000;
  const room = DCRoom.create("PRDC", mkdtempSync(join(tmpdir(), "dcproof-")), {
    clock: () => now,
    allowFixedSeed: true,
  });

  const ps = [room.claim("房主")];
  room.action(ps[0].token, 1, { type: "SET_SETTINGS", count: 4 });
  for (let i = 1; i < 4; i++) ps.push(room.claim(`玩家${i}`));
  const seq = [1, 0, 0, 0];
  const act = (i: number, c: object) => room.action(ps[i].token, ++seq[i], c);

  for (let i = 0; i < 4; i++) act(i, { type: "READY" });
  act(0, { type: "START", seed: 42 });

  const bugs: string[] = [];

  // Round 1 CLUE: Team 0 submits clues immediately, Team 1 stalls until DC_SAND_MS timeout
  const s1 = room.file.state!;
  const enc0 = encryptorOf(s1, 0);
  act(enc0, { type: "CLUE", clues: ["苹果", "香蕉", "西瓜"] });

  const sandStart = now;
  const sandDeadline = room.file.deadline;
  console.log(`[Round 1 CLUE] Team 0 submitted. deadline=${sandDeadline} (delta=${sandDeadline ? sandDeadline - sandStart : null}ms, DC_SAND_MS=${DC_SAND_MS})`);

  // Advance 1s at a time until timeout fires for Team 1
  for (let sec = 0; sec < 400; sec++) {
    now += 1000;
    const fired = room.tick(now);
    if (fired) {
      console.log(`[Round 1 CLUE timeout] fired at +${(now - sandStart) / 1000}s -> phase=${room.file.state!.phase} round=${room.file.state!.round}`);
      break;
    }
  }

  // Round 1 GUESS: Team 0 decodes immediately, Team 1 stalls until timeout
  if (room.file.state!.phase === "GUESS") {
    const st = room.file.state!;
    const dec0 = [0, 1, 2, 3].find((i) => room.file.players[i].team === 0 && encryptorOf(st, 0) !== i)!;
    act(dec0, { type: "GUESS", kind: "decode", guess: [1, 2, 3] });
    for (let sec = 0; sec < 400 && room.file.state!.phase === "GUESS"; sec++) {
      now += 1000;
      room.tick(now);
    }
    console.log(`[Round 1 GUESS done] -> phase=${room.file.state!.phase} round=${room.file.state!.round} deadline=${room.file.deadline}`);
  }

  // Round 1 RESULT: Nobody clicks "继续" — wait for DC_NEXT_MS auto-advance to Round 2
  const resultStart = now;
  for (let sec = 0; sec < 120 && room.file.state!.phase === "RESULT"; sec++) {
    now += 1000;
    const fired = room.tick(now);
    if (fired) {
      console.log(`[Round 1 RESULT auto-advance] fired at +${(now - resultStart) / 1000}s -> phase=${room.file.state!.phase} round=${room.file.state!.round} deadline=${room.file.deadline}`);
      break;
    }
  }

  // CRITICAL CHECK on Round 2 entry:
  const s2 = room.file.state!;
  console.log(`[Round 2 entry] round=${s2.round} phase=${s2.phase} clues=${JSON.stringify(s2.clues)} deadline=${room.file.deadline} now=${now}`);
  if (s2.phase === "CLUE" && room.file.deadline !== null && room.file.deadline !== undefined) {
    bugs.push(`BUG: 第 ${s2.round} 轮 CLUE 刚开局无人交线索却残留过期 deadline=${room.file.deadline} (now=${now})`);
  }

  // Tick 1 second into Round 2 — nobody has submitted anything yet!
  const beforeTickPhase = `${s2.round}:${s2.phase}`;
  now += 1000;
  const bogusFired = room.tick(now);
  const afterTick = room.file.state!;
  if (bogusFired || `${afterTick.round}:${afterTick.phase}` !== beforeTickPhase) {
    bugs.push(
      `BUG: 第 ${s2.round} 轮刚开局 1 秒就被立刻超时跳过！(${beforeTickPhase} -> ${afterTick.round}:${afterTick.phase}, clues=${JSON.stringify(afterTick.clues)})`,
    );
  }

  // Continue ticking 30s without anyone acting to see if game prematurely finishes with empty clues
  for (let sec = 0; sec < 30 && room.file.state!.phase !== "FINISHED"; sec++) {
    now += 1000;
    room.tick(now);
  }
  if (room.file.state!.phase === "FINISHED") {
    bugs.push(`BUG: 无人操作的情况下，整局在第 ${room.file.state!.round} 轮被提前超时结束！(phase=FINISHED, clues=${JSON.stringify(room.file.state!.clues)})`);
  }

  console.log(`=== PROOF DC (${process.env.TAG ?? "current"}) ===`);
  console.log("Detected bugs:", JSON.stringify(bugs, null, 2));
}

void main();
