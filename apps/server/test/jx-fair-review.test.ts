import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { JXRoom, JX_MATCH_MS, JX_CONFIRM_MS, JX_VOTE_MS } from "../src/jx-rooms.ts";
import { jinxOParty } from "../src/party-adapters/jx.ts";
import { type JXAction } from "../../../packages/shared/src/jx-protocol.ts";
import { scoreBoard } from "../../../packages/jinxo/src/index.ts";

function setup(dir: string, n: number, mode: "standard" | "advanced" | "mixed", party = false) {
  let now = 1_700_000_000_000;
  const names = Array.from({ length: n }, (_, i) => "玩家" + i);
  const rooms = new Map<string, JXRoom>();
  let room: JXRoom, tokens: string[];
  if (party) {
    const p = jinxOParty(rooms, dir).start(names.map(name => ({ name })), { addBots: 0, settings: { topics: mode } });
    room = rooms.get(p.code)!;
    tokens = room.file.players.map(x => x.token);
  } else {
    room = JXRoom.create("ABCD", dir, { allowFixedSeed: true, clock: () => now });
    tokens = [room.claim(names[0]).token];
    room.action(tokens[0], 1, { type: "SET_SETTINGS", count: n, topics: mode }, now);
    for (let i = 1; i < n; i++) tokens.push(room.claim(names[i]).token);
    for (let i = 0; i < n; i++) room.action(tokens[i], room.file.seq[room.file.players[i].id] + 1, { type: "READY" }, now);
    room.action(tokens[0], room.file.seq[room.file.players[0].id] + 1, { type: "START", seed: 3 }, now);
  }
  const act = (seat: number, a: JXAction, when = now, key?: string) => room.action(tokens[seat], room.file.seq[room.file.players[seat].id] + 1, a, when, key);
  const first = room.file.state!.firstPlayer, synonym = names.findIndex((_, i) => i !== first);
  for (let t = 0; t < 3; t++) {
    act((room.file.state!.firstPlayer + t) % n, { type: "CHOOSE_TOPIC", index: 0 });
    for (let p = 0; p < n; p++) act(p, { type: "SUBMIT", answers: [0,1,2].map(k => ({ cell: t * 3 + k, text: p === first && t === 0 && k === 0 ? "土豆" : p === synonym && t === 0 && k === 0 ? "马铃薯" : `词${p}-${t}-${k}` })) });
  }
  const at = (x: number) => { now = x; };
  const get = () => room;
  const reload = () => {
    room = new JXRoom(JSON.parse(readFileSync(join(dir, room.code + ".json"), "utf8")), dir, { clock: () => now });
  };
  return { get, act, at, reload, tokens };
}
function fixture(f: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), "jx-fair-"));
  try { f(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}
for (const mode of ["standard", "advanced", "mixed"] as const) for (const party of [false, true]) {
  it(`45秒最后1毫秒认领、20秒独立质疑、20秒投票及重连：${mode} ${party ? "派对" : "独立桌"}`, () => fixture(dir => {
    const { get, act, at, reload, tokens } = setup(dir, 4, mode, party);
    let room = get(), caller = room.file.state!.active, claimant = (caller + 1) % 4, watcher = (caller + 2) % 4, voter = (caller + 3) % 4;
    const board = () => get().file.state!.boards;
    act(caller, { type: "CALL", cell: 0 });
    const deadline = room.file.deadline!;
    expect(deadline - room.file.updatedAt).toBe(JX_MATCH_MS);
    at(deadline - 1);
    act(claimant, { type: "CLAIM", cell: 0 });
    expect(room.file.deadline).toBe(deadline);
    expect(board()[claimant][0]!.mark).toBe("open");
    at(deadline);
    expect(() => act(watcher, { type: "CLAIM", cell: 0 })).toThrow(/时间已到/);
    // 原漏洞：MATCH timeout 在此已经结算，其他人再也不能提出质疑。
    expect(room.tick(deadline)).toBe(true);
    expect(room.file.state?.call?.awaitConfirm).toBe(true);
    expect(room.file.deadline).toBe(deadline + JX_CONFIRM_MS);
    expect(board()[claimant][0]!.mark).toBe("open");
    expect(() => act(claimant, { type: "CLAIM", cell: 1 })).toThrow(/锁定/);
    act(caller, { type: "CONFIRM" });
    expect(room.file.state?.call?.awaitConfirm).toBe(true);
    // 真实磁盘重读，座位凭证、截止时间、公开与私密格均不变。
    reload(); room = get();
    const snap = room.snapshot(tokens[watcher], deadline);
    expect(snap.mySeat).toBe(watcher);
    expect(snap.deadline).toBe(deadline + JX_CONFIRM_MS);
    expect(snap.view!.boards[claimant][0]!.text).not.toBe("");
    expect(snap.view!.boards[claimant][1]).toMatchObject({ text: "", hidden: true });
    at(deadline + JX_CONFIRM_MS - 1);
    act(watcher, { type: "CHALLENGE", target: claimant });
    expect(room.file.deadline).toBe(deadline + JX_CONFIRM_MS);
    expect(board()[claimant][0]!.mark).toBe("open");
    const reviewEnd = room.file.deadline!;
    at(reviewEnd);
    expect(() => act(voter, { type: "CHALLENGE", target: claimant })).toThrow(/时间已到/);
    room.tick(reviewEnd);
    expect(room.file.state?.phase).toBe("VOTE");
    expect(room.file.deadline).toBe(reviewEnd + JX_VOTE_MS);
    act(caller, { type: "VOTE", target: claimant, ok: false });
    act(voter, { type: "VOTE", target: claimant, ok: true });
    expect(board()[caller][0]!.mark).toBe("cross");
    expect(board()[claimant][0]!.mark).toBe("open");
    expect(scoreBoard(board()[claimant]).total).toBe(0);
  }));
}

it("7名配对者最后一毫秒快速认领、所有异议都有窗口；正好一项同义词获分", () => fixture(dir => {
  const { get, act, at } = setup(dir, 8, "mixed");
  const room = get();
  // 使用第一位喊题者真实文字；其他座位的未公开格不应暴露。
  const caller = room.file.state!.active, rest = room.file.players.map((_, i) => i).filter(i => i !== caller), valid = rest[0];
  act(caller, { type: "CALL", cell: 0 });
  expect(room.file.state!.call?.text).toBe("土豆");
  expect(room.file.state!.boards[valid][0]?.text).toBe("马铃薯");
  const end = room.file.deadline!;
  at(end - 1);
  for (const p of rest) act(p, { type: "CLAIM", cell: 0 });
  expect(room.file.deadline).toBe(end - 1 + JX_CONFIRM_MS);
  expect(room.file.state?.call?.claims).toHaveLength(7);
  const reviewEnd = room.file.deadline!;
  act(caller, { type: "CONFIRM" });
  at(reviewEnd - 1);
  for (const p of rest) act(caller, { type: "CHALLENGE", target: p });
  expect(room.file.deadline).toBe(reviewEnd);
  expect(room.file.state!.boards.every(b => b[0]?.mark === "open")).toBe(true);
  at(reviewEnd); room.tick(reviewEnd);
  expect(room.file.state?.phase).toBe("VOTE");
  for (const target of rest) for (let voter = 0; voter < 8; voter++) if (voter !== target && voter !== caller) act(voter, { type: "VOTE", target, ok: target === valid });
  expect(room.file.state!.boards[caller][0]).toMatchObject({ mark: "circle", star: true });
  expect(room.file.state!.boards[valid][0]).toMatchObject({ mark: "circle", star: true });
  for (const p of rest.slice(1)) expect(room.file.state!.boards[p][0]!.mark).toBe("open");
  expect(scoreBoard(room.file.state!.boards[valid]).total).toBe(3);
}));

it("9格恶意手速配对旧逻辑39分，新窗口可逐项质疑，实际0分且不会重复结算", () => fixture(dir => {
  const { get, act, at } = setup(dir, 8, "advanced");
  const room = get(), initial = room.file.state!.active, thief = (initial + 7) % 8;
  let falseClaims = 0;
  for (let i = 0; i < 9; i++) {
    const st = room.file.state!, caller = st.active, cell = caller === thief ? 7 : st.boards[caller].findIndex(x => x?.mark === "open");
    act(caller, { type: "CALL", cell });
    const claimant = caller === thief ? (caller + 1) % 8 : thief;
    const targetCell = caller === thief ? st.boards[claimant].findIndex(x => x?.mark === "open") : i;
    const deadline = room.file.deadline!;
    at(deadline - 1);
    act(claimant, { type: "CLAIM", cell: targetCell });
    at(deadline); room.tick(deadline);
    expect(room.file.state?.call?.awaitConfirm).toBe(true);
    const end = room.file.deadline!;
    at(end - 1);
    const challenger = (claimant + 1) % 8;
    act(challenger, { type: "CHALLENGE", target: claimant });
    at(end); room.tick(end);
    expect(room.file.state?.phase).toBe("VOTE");
    for (let p = 0; p < 8; p++) if (p !== claimant && p !== challenger) act(p, { type: "VOTE", target: claimant, ok: false });
    falseClaims++;
    expect(scoreBoard(room.file.state!.boards[thief]).total).toBe(0);
    expect(room.file.state!.boards[claimant][targetCell]!.mark).toBe("open");
  }
  expect(falseClaims).toBe(9);
  // 用同样8人同样9次恶意配对，模拟旧 timeout 的连跳两阶段：没有给任何人质疑机会。
  const old = setup(join(dir, "old"), 8, "advanced"), oldRoom = old.get(), oldThief = (oldRoom.file.state!.active + 7) % 8;
  delete oldRoom.file.state!.manualBallot; // 历史存档仍用原判法作对照
  for (let i = 0; i < 9; i++) {
    const state = oldRoom.file.state!, caller = state.active, cell = caller === oldThief ? 7 : state.boards[caller].findIndex(x => x?.mark === "open");
    old.act(caller, { type: "CALL", cell });
    const claimant = caller === oldThief ? (caller + 1) % 8 : oldThief;
    const target = caller === oldThief ? state.boards[claimant].findIndex(x => x?.mark === "open") : i;
    const deadline = oldRoom.file.deadline!;
    old.at(deadline - 1); old.act(claimant, { type: "CLAIM", cell: target });
    old.at(deadline); oldRoom.tick(deadline);
    // 旧版在同一次 timeout 里直接执行下一阶段的结算。这里通过第二次 tick 精确复现该旧路径。
    old.at(oldRoom.file.deadline!); oldRoom.tick(oldRoom.file.deadline!);
  }
  expect(scoreBoard(oldRoom.file.state!.boards[oldThief]).total).toBe(39);
  expect(scoreBoard(room.file.state!.boards[thief]).total).toBe(0);
}));

it("点击时的喊词标识拒绝跨局面迟到的认领，正确新喊词仍可操作", () => fixture(dir => {
  const { get, act, at } = setup(dir, 4, "standard");
  const room = get(), caller = room.file.state!.active;
  act(caller, { type: "CALL", cell: 0 });
  const staleKey = room.file.state!.round + ":" + room.file.state!.calledTexts.length;
  const deadline = room.file.deadline!;
  at(deadline); room.tick(deadline); // 无认领，普通结算
  const next = room.file.state!.active;
  act(next, { type: "CALL", cell: 1 });
  const freshKey = room.file.state!.round + ":" + room.file.state!.calledTexts.length;
  const claimant = (next + 1) % 4;
  expect(() => act(claimant, { type: "CLAIM", cell: 2 }, deadline + 1, staleKey)).toThrow(/喊词已经结束/);
  expect(room.file.state!.call!.claims).toHaveLength(0);
  act(claimant, { type: "CLAIM", cell: 2 }, deadline + 2, freshKey);
  expect(room.file.state!.call!.claims).toHaveLength(1);
}));

it("全部人已在质疑期明确投了不算，仍保留完整质疑窗口，之后不重复等第二次表决",()=>fixture(dir=>{
  const {get,act,at}=setup(dir,4,"standard"), r=get(), caller=r.file.state!.active, claimant=(caller+1)%4;
  act(caller,{type:"CALL",cell:0});
  act(claimant,{type:"CLAIM",cell:0});
  for (let i=0;i<4;i++) if (i!==caller && i!==claimant) act(i,{type:"CLAIM",cell:null});
  const deadline=r.file.deadline!;
  for (let i=0;i<4;i++) if (i!==claimant) act(i,{type:"CHALLENGE",target:claimant});
  expect(r.file.state!.call?.awaitConfirm).toBe(true);
  expect(r.file.deadline).toBe(deadline); at(deadline); r.tick(deadline);
  expect(r.file.state!.phase).toBe("CALL");
  expect(r.file.state!.boards[claimant][0]?.mark).toBe("open");
}));
