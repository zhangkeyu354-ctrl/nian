import { expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo } from "socket.io-client";
import { attachDoodleDash } from "../src/dd-rooms.ts";
import { attachTwins } from "../src/tw-rooms.ts";
import { doodleDashParty } from "../src/party-adapters/dd.ts";
import { twinsParty } from "../src/party-adapters/tw.ts";
import { attachDnup } from "../src/du-rooms.ts";
import { attachPresages } from "../src/ps-rooms.ts";
import { attachTucano } from "../src/tc-rooms.ts";
import { attachSpots } from "../src/sp-rooms.ts";
import { attachNightNinja } from "../src/nn-rooms.ts";
import { attachCriminalDance } from "../src/hd-rooms.ts";
import { attachFlip7 } from "../src/fl-rooms.ts";
import { flip7Party } from "../src/party-adapters/fl.ts";
import { attachFlip7V } from "../src/fv-rooms.ts";
import { flip7VParty } from "../src/party-adapters/fv.ts";
import { criminalDanceParty } from "../src/party-adapters/hd.ts";
import { attachSkullKing } from "../src/sk-rooms.ts";
import { dnupParty } from "../src/party-adapters/du.ts";
import { presagesParty } from "../src/party-adapters/ps.ts";
import { tucanoParty } from "../src/party-adapters/tc.ts";
import { spotsParty } from "../src/party-adapters/sp.ts";
import { nightNinjaParty } from "../src/party-adapters/nn.ts";
import { skullKingParty } from "../src/party-adapters/sk.ts";
import { attachJinxO } from "../src/jx-rooms.ts";
import { attachMiaoDian } from "../src/md-rooms.ts";
import { attachHuaWuYu } from "../src/hw-rooms.ts";
import { huaWuYuParty } from "../src/party-adapters/hw.ts";
import { attachWitsWagers } from "../src/ww-rooms.ts";
import { jinxOParty } from "../src/party-adapters/jx.ts";
import { miaoDianParty } from "../src/party-adapters/md.ts";
import { witsWagersParty } from "../src/party-adapters/ww.ts";
import { attachNaodongScale } from "../src/nd-rooms.ts";
import { attachRummikub } from "../src/rk-rooms.ts";
import { attachSodaSmugglers } from "../src/ss-rooms.ts";
import { naodongParty } from "../src/party-adapters/nd.ts";
import { rummikubParty } from "../src/party-adapters/rk.ts";
import { sodaParty } from "../src/party-adapters/ss.ts";
import { attachMagicalAthlete } from "../src/ma-rooms.ts";
import { attachCodenames } from "../src/cn-rooms.ts";
import { attachReflexRace } from "../src/rr-rooms.ts";
import { attachKariba } from "../src/kb-rooms.ts";
import { attachBossFighters } from "../src/bf-rooms.ts";
import { attachMenace } from "../src/ta-rooms.ts";
import { magicalAthleteParty } from "../src/party-adapters/ma.ts";
import { codenamesParty } from "../src/party-adapters/cn.ts";
import { reflexRaceParty } from "../src/party-adapters/rr.ts";
import { karibaParty } from "../src/party-adapters/kb.ts";
import { bossFightersParty } from "../src/party-adapters/bf.ts";
import { menaceParty } from "../src/party-adapters/ta.ts";

for (const game of ["dd", "tw"] as const) it(`${game}: party starts and each credential joins its own seat`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${game}-`));
  const http = createServer(); const io = new Server(http);
  const attached = game === "dd" ? attachDoodleDash(io, dir, { maxRooms: 5, idleMs: 60_000 }) : attachTwins(io, dir, { maxRooms: 5, idleMs: 60_000 });
  const adapter = game === "dd" ? doodleDashParty((attached as ReturnType<typeof attachDoodleDash>).rooms, dir) : twinsParty((attached as ReturnType<typeof attachTwins>).rooms, dir);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const started = adapter.start([{ name: "甲" }, { name: "乙" }, { name: "丙" }, { name: "丁" }], { addBots: 0 });
    expect(started.seats).toHaveLength(4);
    for (let i = 0; i < 4; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const result = await socket.timeout(2000).emitWithAck(`${game}:join`, { code: started.code, token: started.seats[i].token }) as any;
      expect(result.ok).toBe(true);
      const probe = await socket.timeout(2000).emitWithAck(`room:version:${game}`, { code: started.code }) as any;
      expect(probe).toEqual({ ok: true, version: result.snapshot.version });
      expect(result.snapshot.mySeat).toBe(game === "dd" ? started.seats[i].playerId : i);
    }
  } finally {
    clients.forEach(c => c.disconnect()); attached.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const test of [
  { game: "ma", attach: attachMagicalAthlete, adapt: magicalAthleteParty },
  { game: "cn", attach: attachCodenames, adapt: codenamesParty },
  { game: "rr", attach: attachReflexRace, adapt: reflexRaceParty },
  { game: "kb", attach: attachKariba, adapt: karibaParty },
  { game: "bf", attach: attachBossFighters, adapt: bossFightersParty },
  { game: "ta", attach: attachMenace, adapt: menaceParty },
] as const) it(`${test.game}: party members join original game rooms`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${test.game}-`));
  const http = createServer(); const io = new Server(http);
  const attached = test.attach(io, dir, { maxRooms: 5, idleMs: 60_000 });
  const adapter = (test.adapt as (store: any) => any)(attached);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const started = adapter.start(Array.from({ length: 4 }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    for (let i = 0; i < 4; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const result = await socket.timeout(2000).emitWithAck(`${test.game}:join`, { code: started.code, token: started.seats[i].token }) as any;
      expect(result.ok).toBe(true);
      const probe = await socket.timeout(2000).emitWithAck(`room:version:${test.game}`, { code: started.code }) as any;
      expect(probe).toEqual({ ok: true, version: result.snapshot.version });
      if (test.game === "bf") expect(result.snapshot.seats[i].id).toBe(started.seats[i].playerId);
      else expect(result.snapshot.mySeat).toBe(started.seats[i].playerId);
    }
  } finally {
    clients.forEach(c => c.disconnect());
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const test of [
  { game: "nd", attach: attachNaodongScale, adapt: naodongParty },
  { game: "rk", attach: attachRummikub, adapt: rummikubParty },
  { game: "ss", attach: attachSodaSmugglers, adapt: sodaParty },
] as const) it(`${test.game}: four party members join their original room seats`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${test.game}-`));
  const http = createServer(); const io = new Server(http);
  const attached = test.attach(io, dir, { maxRooms: 5, idleMs: 60_000 });
  const adapter = (test.adapt as (rooms: any, dir: string) => any)(attached.rooms, dir);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const started = adapter.start(Array.from({ length: 4 }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    for (let i = 0; i < 4; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const result = await socket.timeout(2000).emitWithAck(`${test.game}:join`, { code: started.code, token: started.seats[i].token }) as any;
      expect(result.ok).toBe(true);
      const probe = await socket.timeout(2000).emitWithAck(`room:version:${test.game}`, { code: started.code }) as any;
      expect(probe).toEqual({ ok: true, version: result.snapshot.version });
      expect(result.snapshot.mySeat).toBe(test.game === "nd" ? i : started.seats[i].playerId);
    }
  } finally {
    clients.forEach(c => c.disconnect()); attached.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

for (const test of [
  { game: "jx", min: 4, attach: attachJinxO, adapt: jinxOParty },
  { game: "md", min: 3, attach: attachMiaoDian, adapt: miaoDianParty },
  { game: "hw", min: 3, attach: attachHuaWuYu, adapt: huaWuYuParty },
  { game: "ww", min: 3, attach: attachWitsWagers, adapt: witsWagersParty },
] as const) it(`${test.game}: party seats join with private credentials`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${test.game}-`));
  const http = createServer(); const io = new Server(http);
  const attached = test.attach(io, dir, { maxRooms: 5, idleMs: 60_000 });
  const adapter = (test.adapt as (rooms: any, dir: string) => any)(attached.rooms, dir);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const count = Math.max(test.min, 4);
    const started = adapter.start(Array.from({ length: count }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    for (let i = 0; i < count; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const result = await socket.timeout(2000).emitWithAck(`${test.game}:join`, { code: started.code, token: started.seats[i].token }) as any;
      expect(result.ok).toBe(true);
      const probe = await socket.timeout(2000).emitWithAck(`room:version:${test.game}`, { code: started.code }) as any;
      expect(probe).toEqual({ ok: true, version: result.snapshot.version });
      expect(result.snapshot.mySeat).toBe(i);
    }
  } finally {
    clients.forEach(c => c.disconnect()); attached.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});

const versions = [
  { game: "du", min: 2, attach: attachDnup, adapt: dnupParty },
  { game: "ps", min: 4, attach: attachPresages, adapt: presagesParty },
  { game: "tc", min: 2, attach: attachTucano, adapt: tucanoParty },
  { game: "sp", min: 1, attach: attachSpots, adapt: spotsParty },
  { game: "nn", min: 4, attach: attachNightNinja, adapt: nightNinjaParty },
  { game: "hd", min: 3, attach: attachCriminalDance, adapt: criminalDanceParty },
  { game: "fv", min: 3, attach: attachFlip7V, adapt: flip7VParty },
  { game: "fl", min: 2, attach: attachFlip7, adapt: flip7Party },
  { game: "sk", min: 2, attach: attachSkullKing, adapt: skullKingParty },
] as const;
for (const test of versions) it(`${test.game}: party credentials join game seats`, async () => {
  const dir = mkdtempSync(join(tmpdir(), `party-${test.game}-`));
  const http = createServer(); const io = new Server(http);
  const attached = test.attach(io, dir, { maxRooms: 5, idleMs: 60_000 });
  const adapter = (test.adapt as (rooms: any, dir: string) => any)(attached.rooms, dir);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const clients: ReturnType<typeof clientIo>[] = [];
  try {
    const count = Math.max(test.min, 4);
    const started = adapter.start(Array.from({ length: count }, (_, i) => ({ name: `玩家${i}` })), { addBots: 0 });
    for (let i = 0; i < count; i++) {
      const socket = clientIo(`http://127.0.0.1:${(http.address() as { port: number }).port}`, { transports: ["websocket"] }); clients.push(socket);
      await new Promise<void>(resolve => socket.once("connect", resolve));
      const result = await socket.timeout(2000).emitWithAck(`${test.game}:join`, { code: started.code, token: started.seats[i].token }) as any;
      expect(result.ok).toBe(true);
      const probe = await socket.timeout(2000).emitWithAck(`room:version:${test.game}`, { code: started.code }) as any;
      expect(probe).toEqual({ ok: true, version: result.snapshot.version });
      expect(result.snapshot.mySeat).toBe(started.seats[i].playerId);
    }
  } finally {
    clients.forEach(c => c.disconnect()); attached.close();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(dir, { recursive: true, force: true });
  }
});
