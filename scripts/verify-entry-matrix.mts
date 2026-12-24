import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { io, type Socket } from "socket.io-client";
import { randomUUID } from "node:crypto";
import type { RoomSnapshot, LobbyAction } from "../packages/shared/src/protocol.ts";
import type { LLSnapshot } from "../packages/love-letter/src/protocol.ts";
import type { ScoutSnapshot } from "../packages/shared/src/scout-protocol.ts";
import type { CrSnapshot } from "../packages/coffee/src/protocol.ts";
import type { CaRoomView } from "../packages/shared/src/ca-protocol.ts";
import type { PkmRoomSnapshot } from "../packages/shared/src/pkm-protocol.ts";

const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3210";
if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname)) {
  throw new Error("进入矩阵只允许运行在本地测试服务器");
}
type Game = { game: string; min: number; max: number; bots: boolean };
type Seat = { game: string; code: string; token: string; playerId: string };
type Reply = { ok: boolean; error?: string; code: string; token: string; memberId: string; snapshot: { games: Game[] }; enter?: Seat };
type Cell = { game: string; people: number; mode: string; outcome: string; step: string; detail?: string };
const cells: Cell[] = [];
const clients = new Set<Socket>();
const actionGames = new Set(["dd", "dm", "du", "jx", "md", "nd", "nn", "hd", "fl", "fv", "ps", "rk", "sk", "sp", "ss", "tc", "tw", "ww", "dc", "sc"]);
const lobbyGames = new Set(["cn", "ma", "rr", "kb", "ta", "bf", "nm", "lt"]);
async function connect() {
  const socket = io(base, { transports: ["websocket"], reconnection: false, timeout: 15000 });
  clients.add(socket);
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}
function ack(socket: Socket, event: string, payload: object): Promise<Reply> {
  return socket.timeout(15000).emitWithAck(event, payload);
}
function ok(reply: Reply) {
  assert.equal(reply.ok, true, reply.error);
  return reply;
}
function disconnectAll() {
  for (const socket of clients) socket.disconnect();
  clients.clear();
}
async function locate(code: string, kind: string, game?: string, parent?: string) {
  const response = await fetch(base + "/api/locate?code=" + encodeURIComponent(code));
  const body = await response.json();
  assert(body.matches.some((entry: {kind: string;game?: string;url:string}) =>
    entry.kind === kind && entry.game === game && (parent === undefined || entry.url === "/?party=" + parent)), JSON.stringify(body));
  if (parent) assert.equal(body.matches.length,1,"同一个子房号只返回原房间入口，不能另造身份");
}

const indexSocket = await connect();
const { snapshot } = ok(await ack(indexSocket, "party:create", { name: "矩阵索引" }));
disconnectAll();
for (const game of snapshot.games) {
  if (process.env.ENTRY_GAME && !process.env.ENTRY_GAME.split(",").includes(game.game)) continue;
  const counts = (game.game === "ca" || game.game === "di" || game.game === "scout" || game.game === "ll") ? Array.from({length:game.max+1},(_,i)=>i+1)
    : [...new Set([1, game.min - 1, game.min, Math.floor((game.min + game.max) / 2), game.max, game.max + 1])].filter(n => n > 0);
  for (const people of counts) for (const addBots of [false, true]) {
    if (addBots && !game.bots) {
      cells.push({ game: game.game, people, mode: "补人机", outcome: "不适用", step: "适配器未提供人机" });
      continue;
    }
    const cell: Cell = { game: game.game, people, mode: addBots ? "补人机" : "不补", outcome: "通过", step: "建房间" };
    try {
      const host = await connect();
      const party = ok(await ack(host, "party:create", { name: "矩阵房主" }));
      const players = [{ socket: host, reply: party }];
      for (let i = 1; i < people; i++) {
        cell.step = `第 ${i + 1} 人加入房间`;
        const socket = await connect();
        players.push({ socket, reply: ok(await ack(socket, "party:join", { code: party.code, name: `矩阵玩家${i + 1}` })) });
      }
      const entered = new Map<Socket, Seat>();
      const waiting = new Set<Socket>();
      for (const { socket } of players) {
        socket.on("party:enter", seat => entered.set(socket, seat));
        socket.on("party:spectate", () => waiting.add(socket));
      }
      cell.step = "派对分发游戏座位";
      ok(await ack(host, "party:start", { code: party.code, token: party.token, game: game.game, addBots }));
      for (let tick = 0; entered.size + waiting.size < people && tick < 50; tick++) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.equal(entered.size, Math.min(people, game.max));
      assert.equal(waiting.size, Math.max(0, people - game.max));
      const selected = players[Math.min(1, entered.size - 1)];
      const seat = entered.get(selected.socket)!;
      cell.step = "定位房间和游戏房";
      await locate(party.code, "party", undefined, party.code);
      // The 2026-12-13 anti-duplicate rule intentionally routes an active game code back through its parent Party.
      await locate(seat.code, "party", undefined, party.code);
      if (game.game === "ca") {
        cell.step = "卡斯卡迪亚实际开局、正确人数和原座身份";
        const badges = async (socket: Socket, member: Seat) => {
          const data = ok(await ack(socket, "ca:join", {code: member.code, token: member.token})).snapshot as unknown as CaRoomView;
          assert.equal(data.seats[data.me]?.id, member.playerId);
          return data;
        };
        for (const [sock,member] of entered) assert.equal((await badges(sock,member)).phase,"waiting");
        const member = entered.get(host)!;
        const before = await badges(host,member);
        const started = ok(await ack(host,"ca:act",{code:member.code,token:member.token,version:before.version,command:{type:"START", options:{mode:"standard"}}})).snapshot as unknown as CaRoomView;
        assert.equal(started.phase,"playing");
        assert.equal(started.info?.players.length,Math.min(people,game.max));
        assert.equal(started.info?.market.length,4);
        for(const [sock,s] of entered) assert.equal((await badges(sock,s)).phase,"playing");
      }
      if (game.game === "pkm") {
        cell.step = "宝可梦候场座位、明确先手与人数门槛";
        const enteredPlayers = [...entered];
        const seats = await Promise.all(enteredPlayers.map(async ([socket, credentials]) => {
          const reply = ok(await ack(socket, "pkm:join", { code: credentials.code, token: credentials.token }));
          return { socket, credentials, s: reply.snapshot as unknown as PkmRoomSnapshot };
        }));
        const hostSeat = seats.find(s => s.socket === host)!;
        assert.equal(hostSeat.s.phase, "waiting");
        assert.equal(hostSeat.s.hostId, hostSeat.credentials.playerId);
        const total = Math.min(people, game.max) + (addBots ? Math.max(0, game.min - people) : 0);
        assert.equal(hostSeat.s.players.length, total);
        assert.equal(hostSeat.s.players.filter(p => p.bot).length, total - entered.size);
        const refreshed = ok(await ack(host, "pkm:join", { code: hostSeat.credentials.code, token: hostSeat.credentials.token }));
        const current = refreshed.snapshot as unknown as PkmRoomSnapshot;
        const start = await ack(host, "pkm:act", {
          code: hostSeat.credentials.code, token: hostSeat.credentials.token, version: current.version, seq: current.nextSeq,
          action: { type: "START", firstPlayerId: hostSeat.credentials.playerId },
        });
        if (total < 2) {
          assert.equal(start.ok, false);
          assert.match(start.error ?? "", /至少需要两位/);
        } else {
          const played = ok(start).snapshot as unknown as PkmRoomSnapshot;
          assert.equal(played.phase, "playing");
          assert.equal(played.view?.firstPlayerId, hostSeat.credentials.playerId);
          assert.deepEqual(played.view?.deckCounts, { 1: 31, 2: 26, 3: 11, rare: 4, legendary: 4 });
          assert.equal(played.view?.supply.master, 5);
          assert.equal(played.view?.supply.red, total === 2 ? 4 : total === 3 ? 5 : 7);
        }
      }
      if (game.game === "ek") {
        cell.step = "炸弹猫预览牌量、旁观、原游戏子桌与人数门槛";
        type Ek = {
          code: string; version: number; me: number; phase: string;
          seats: { id: string; name: string; online: boolean; bot?: boolean }[];
          privateZone: { cards: string[]; known: string[] } | null;
          info: { remaining: number; edition: string; counts: number[] } | null;
        };
        const owner = entered.get(host)!;
        const read = async (socket: Socket, member: Seat) => {
          const reply = ok(await ack(socket, "ek:join", { code: member.code, token: member.token }));
          const state = reply.snapshot as unknown as Ek;
          assert.equal(state.seats[state.me]?.id, member.playerId);
          return state;
        };
        const act = (socket: Socket, member: Seat, version: number, edition: string) =>
          ack(socket, "ek:act", { code: member.code, version, command: {
            type: "START", options: { edition, starter: 0, short: false },
          } });
        for (const [socket, member] of entered) assert.equal((await read(socket, member)).privateZone, null);
        const before = await read(host, owner);
        const observer = await connect();
        const watcher = async () => {
          const r = ok(await ack(observer, "ek:join", { code: owner.code, watch: true }));
          const view = r.snapshot as unknown as Ek;
          assert.equal(view.me, -1);
          assert.equal(view.privateZone, null);
          assert(view.seats.every(x => !("token" in x) && !("hand" in x)));
          return view;
        };
        const rejected = await act(host, owner, before.version, "journal");
        assert.equal(rejected.ok, false);
        const started = await act(host, owner, before.version, "party120");
        // 派对只向真人分发座位凭证；勾选补人机时，子桌会先补到最低开局人数。
        const humans = Math.min(people, game.max);
        const bots = addBots && game.bots ? Math.max(0, game.min - humans) : 0;
        const n = humans + bots;
        assert.equal(before.seats.length, n, "炸弹猫候场席数不符");
        assert.equal(before.seats.filter(s => s.bot).length, bots, "炸弹猫补人机数不符");
        if (n < game.min) {
          assert.equal(started.ok, false);
          assert.equal((await watcher()).phase, "waiting");
        } else {
          ok(started);
          for (const [socket, member] of entered) {
            const current = await read(socket, member);
            assert.equal(current.phase, "playing");
            assert.equal(current.seats.length, n);
            assert.equal(current.info?.edition, "party120");
            assert.equal(current.privateZone?.cards[0], "recover");
            assert.equal(current.privateZone?.cards.length, 8);
            assert.equal(current.info?.remaining, (n <= 3 ? 44 : n <= 7 ? 67 : 111) - 8*n + n - 1);
          }
          const publicState = await watcher();
          assert.deepEqual(publicState.info?.counts, Array(n).fill(8));
          assert(!("internal" in publicState) && !("privateZones" in publicState));
          const reroute = ok(await ack(observer, "ek:join", { code: owner.code })) as Reply & {parent?: string};
          assert.equal(reroute.parent, party.code);
        }
      }
      if(game.game === "di") {
        cell.step = "画里有鬼开局与人数门槛";
        for (const [socket, member] of entered) {
          const reply = ok(await ack(socket, "di:enter", {code:member.code, token:member.token}));
          const snap = reply.snapshot as unknown as {me:string;view:unknown};
          assert.equal(snap.me,member.playerId); assert.equal(snap.view,null);
          if(socket!==host) ok(await ack(socket,"di:action",{code:member.code, token:member.token, action:{type:"READY",ready:true}}));
        }
        const owner=entered.get(host)!;
        const started=await ack(host,"di:action", {code:owner.code, token:owner.token, action:{type:"START"}});
        if(people<game.min) { assert.equal(started.ok,false,"少于三人不能开经典"); assert(started.error); }
        else {
          ok(started);
          const current=ok(await ack(host,"di:enter",{code:owner.code,token:owner.token}));
          const snap=current.snapshot as unknown as {view:{actors:unknown[]; phase:string}};
          assert.equal(snap.view.phase,"ROLE"); assert.equal(snap.view.actors.length,Math.min(people,game.max));
        }
      }
      if (game.game === "ll") {
        cell.step = "情书准备房、牌数与按座位投影";
        const owner=entered.get(host)!;
        const read=async (socket:Socket,p:Seat)=>{
          const s=ok(await ack(socket,"ll:join",{code:p.code,token:p.token})).snapshot as unknown as LLSnapshot;
          assert.equal(s.players[s.mySeat]?.id,p.playerId);return s;
        };
        for(const [socket,p] of entered)assert.equal((await read(socket,p)).table,null);
        const before=await read(host,owner);
        const started=await ack(host,"ll:act",{code:owner.code,token:owner.token,version:before.version,action:{type:"START"}});
        if(people<game.min){assert.equal(started.ok,false);assert.match(started.error??"",/2–6/);}
        else{
          ok(started);
          for(const [socket,p] of entered){
            const s=await read(socket,p),table=s.table;
            assert(table&&s.self);assert.equal(table.seats.length,Math.min(people,game.max));
            assert.equal(s.edition,people>6?"big":"modern");
            assert.equal(table.deckCount,(people<=6?21:people===7?28:30)-Math.min(people,8)-2-(people===2?3:0));
            assert.equal(table.exposed.length,people===2?3:0);
            assert.equal(s.self.hand.length,s.mySeat===table.turn?2:1);
            assert(table.seats.every(seat=>!("hand" in seat)&&!("intel" in seat)));
            assert(!("reserve" in table)&&!("deck" in table));
          }
          const spectator=await connect(),view=ok(await ack(spectator,"ll:join",{code:owner.code})).snapshot as unknown as LLSnapshot;
          assert.equal(view.mySeat,-1);assert.equal(view.self,null);
        }
      }
      if (game.game === "scout") {
        cell.step = "马戏星探开局、私有手牌与人数门槛";
        const owner = entered.get(host)!;
        const read = async (socket:Socket, player:Seat) =>
          ok(await ack(socket,"scout:join",{code:player.code,token:player.token})).snapshot as unknown as ScoutSnapshot;
        const act = async (socket:Socket, player:Seat, type:"READY_LOBBY"|"START") => {
          const s = await read(socket,player);
          assert.notEqual(s.mySeat,null);
          assert.equal(s.players[s.mySeat!]?.id,player.playerId);
          return ack(socket,"scout:action",{code:player.code,token:player.token,version:s.version,seq:s.nextSeq,epoch:s.gameEpoch,round:s.view?.round??0,action:{type}});
        };
        for(const [socket,player] of entered) if(socket!==host)ok(await act(socket,player,"READY_LOBBY"));
        const started=await act(host,owner,"START");
        if(people<game.min){assert.equal(started.ok,false);assert.match(started.error??"",/至少需要两位/)}
        else{
          ok(started);
          const dealt = new Set<string>();
          for(const [socket,player] of entered){
            const s=await read(socket,player);
            const v=s.view!;
            assert.equal(v.phase,"orient"); assert.equal(v.n,Math.min(game.max,people));
            assert.equal(v.hand.length,v.n===3?12:v.n===5?9:11);
            assert(!Object.hasOwn(v,"hands")&&!Object.hasOwn(v,"seed")&&!Object.hasOwn(v,"reserved"));
            for(const c of v.hand){assert(!dealt.has(c.id));dealt.add(c.id)}
          }
          const audience=await connect();
          const visible=ok(await ack(audience,"scout:join",{code:owner.code})).snapshot as unknown as ScoutSnapshot;
          assert.equal(visible.mySeat,null);assert.deepEqual(visible.view?.hand,[]);
        }
      }
      if (game.game === "cr") {
        cell.step = "咖啡厅人数边界、原座、授权、牌堆隔离";
        const owner = entered.get(host)!;
        const read = async (socket:Socket, player:Seat, includeToken=true) =>
          ok(await ack(socket,"cr:join",{code:player.code,...(includeToken?{token:player.token}:{})})).snapshot as unknown as CrSnapshot;
        for (const [socket, member] of entered) assert.equal((await read(socket,member)).mySeat,member.playerId);
        const current=await read(host,owner);
        if (entered.size>1){
          const [g, member]=[...entered].find(([socket])=>socket!==host)!;
          const rejected=await ack(g,"cr:act",{code:member.code,token:member.token,version:current.version,action:{type:"START"}});
          assert.equal(rejected.ok,false);assert.match(rejected.error??"",/仅房主/);
        }
        const started=await ack(host,"cr:act",{code:owner.code,token:owner.token,version:current.version,action:{type:"START"}});
        if (people<game.min){assert.equal(started.ok,false);assert(started.error);}
        else{
          ok(started);
          for(const [socket,member] of entered){
            const s=await read(socket,member);
            assert.equal(s.mySeat,member.playerId);assert.equal(s.view?.seats.length,Math.min(game.max,people));assert.equal(s.view?.phase,"place");
            assert(!Object.hasOwn(s.view!,"deck")&&!Object.hasOwn(s.view!,"discard")&&!Object.hasOwn(s.view!,"placeQueue"));
            assert(!Object.hasOwn(s.players[0],"token"));
          }
          const observer=await connect();
          assert.equal((await read(observer,owner,false)).mySeat,null);
        }
      }
      if (game.game === "ba") {
        cell.step = "确认自动发牌状态";
        const hostSeat = entered.get(host)!;
        const result = ok(await ack(host, "ba:join", { code: hostSeat.code, token: hostSeat.token }));
        const snapshot = result.snapshot as unknown as { round?: unknown };
        assert.equal(Boolean(snapshot.round), people >= game.min || addBots);
      }
      if (game.game === "dbd") {
        cell.step = "黎明杀机选阵营和角色";
        const players = [...entered];
        const room = async (socket: Socket, seat: Seat) =>
          ok(await ack(socket, "room:join", { code: seat.code, token: seat.token })).snapshot as unknown as RoomSnapshot;
        const lobby = (socket: Socket, seat: Seat, action: LobbyAction) =>
          ack(socket, "room:lobby", { code: seat.code, token: seat.token, action });
        for (const [index, [socket, player]] of players.entries()) {
          await room(socket, player);
          ok(await lobby(socket, player, { type: "SET_SIDE", side: index === 0 ? "killer" : "survivor" }));
          if (index > 0 && players.length < 5) ok(await lobby(socket, player, { type: "SET_VOLUNTEER", volunteer: true }));
        }
        const first = entered.get(host)!;
        const practice = people === 1 && addBots;
        const started = await lobby(host, first, practice ? { type: "START_PRACTICE", level: "normal" } : { type: "START" });
        if (people < game.min && !practice) {
          assert.equal(started.ok, false, "人不足却允许开局");
          assert(started.error);
        } else {
          ok(started);
          for (const [socket, player] of players) {
            const current = await room(socket, player);
            const slots = current.lobby.draft?.slots.filter(slot => slot.playerId === current.mySeat && !slot.pick) ?? [];
            for (const slot of slots) {
              const refreshed = await room(socket, player);
              const choice = refreshed.lobby.draft?.slots.find(item => item.slotId === slot.slotId)?.options?.[0];
              assert(choice, "选角名额没有可选角色");
              ok(await lobby(socket, player, { type: "PICK", slotId: slot.slotId, characterId: choice }));
            }
          }
          let playing = await room(host, first);
          if (practice && playing.lobby.stage === "draft") {
            playing = await new Promise<RoomSnapshot>((resolve, reject) => {
              const onUpdate = (next: RoomSnapshot) => {
                if (next.lobby.stage !== "game") return;
                clearTimeout(timer);
                host.off("room:update", onUpdate);
                resolve(next);
              };
              const timer = setTimeout(() => {
                host.off("room:update", onUpdate);
                reject(new Error("人机选角未在 15 秒内完成"));
              }, 15000);
              host.on("room:update", onUpdate);
            });
          }
          assert.equal(playing.lobby.stage, "game");
          assert(playing.view);
        }
      }
      if (actionGames.has(game.game) || lobbyGames.has(game.game)) {
        const hostSeat = entered.get(host)!;
        cell.step = "房主游戏内开局";
        const join = await ack(host, game.game + ":join", { code: hostSeat.code, token: hostSeat.token });
        ok(join);
        let before = join.snapshot as unknown as { version: number; nextSeq: number; view?: unknown };
        assert.equal(before.view ?? null, null, "派对应先进准备房");
        const lobby = lobbyGames.has(game.game);
        const credentials = { code: hostSeat.code, token: hostSeat.token };
        if (game.game === "bf" && (people >= game.min || addBots)) {
          for (const [socket, player] of entered) {
            const auth = { code: player.code, token: player.token };
            const snapshot = ok(await ack(socket, "bf:join", auth)).snapshot as unknown as { seats: { race?: string }[] };
            const race = ["troll", "halfling", "dwarf", "elf"].find(value => !snapshot.seats.some(seat => seat.race === value));
            assert(race, "没有剩余种族");
            ok(await ack(socket, "bf:lobby", { ...auth, action: { type: "PICK", race, cls: "warrior" } }));
          }
        }
        if (game.game === "cn" && people >= game.min) {
          ok(await ack(host, "cn:lobby", { ...credentials, action: { type: "SET_MODE", mode: "random" } }));
          ok(await ack(host, "cn:lobby", { ...credentials, action: { type: "SHUFFLE" } }));
        }
        if (game.game === "dc" && people >= game.min) {
          ok(await ack(host, "dc:action", { ...credentials, version: before.version, seq: before.nextSeq, action: { type: "SHUFFLE_TEAMS" } }));
          for (const [socket, player] of entered) {
            const auth = { code: player.code, token: player.token };
            const snapshot = ok(await ack(socket, "dc:join", auth)).snapshot as unknown as typeof before;
            ok(await ack(socket, "dc:action", { ...auth, version: snapshot.version, seq: snapshot.nextSeq, action: { type: "READY" } }));
          }
          before = ok(await ack(host, "dc:join", credentials)).snapshot as unknown as typeof before;
        }
        if (game.game === "sc" && people >= game.min) {
          for (const [socket, player] of entered) {
            const auth = { code: player.code, token: player.token };
            const snapshot = ok(await ack(socket, "sc:join", auth)).snapshot as unknown as typeof before;
            ok(await ack(socket, "sc:action", { ...auth, version: snapshot.version, seq: snapshot.nextSeq, action: { type: "READY_LOBBY" } }));
          }
          before = ok(await ack(host, "sc:join", credentials)).snapshot as unknown as typeof before;
        }
        const started = await ack(host, game.game + (lobby ? ":lobby" : ":action"), {
          ...credentials,
          ...(!lobby && !["jx", "md", "ww"].includes(game.game) ? { version: before.version } : {}),
          ...(lobby || game.game === "dm" ? {} : { seq: before.nextSeq ?? 1 }),
          action: { type: "START" },
        });
        if (people >= game.min || addBots) {
          ok(started);
          const playing = ok(await ack(host, game.game + ":join", credentials));
          assert((playing.snapshot as unknown as { view?: unknown })?.view, "开局后未收到玩家视图");
        } else {
          assert.equal(started.ok, false, "人不足却允许开局");
          assert(started.error, "人不足时未返回提示");
        }
      }
      if (["tp", "fa", "cs", "xb"].includes(game.game)) {
        const hostSeat = entered.get(host)!;
        const auth = { code: hostSeat.code, token: hostSeat.token };
        const prefix = ["tp", "fa"].includes(game.game) ? "dp" : game.game;
        cell.step = "房主游戏内开局";
        ok(await ack(host, prefix + ":join", auth));
        const started = prefix === "dp"
          ? await ack(host, "dp:action", { ...auth, op: randomUUID(), scope: "lobby", action: { type: "START" } })
          : prefix === "cs"
            ? await ack(host, "cs:lobby", { ...auth, action: { type: "start" } })
            : await ack(host, "xb:command", { command: { type: "START" } });
        if (people < game.min) {
          assert.equal(started.ok, false, "人不足却允许开局");
          assert(started.error, "人不足时未返回提示");
        } else {
          assert((ok(started).snapshot as unknown as { view?: unknown }).view, "开局后未收到玩家视图");
        }
      }
      cell.step = "派对断线恢复原游戏座位";
      selected.socket.disconnect();
      const replacement = await connect();
      const recovered = ok(await ack(replacement, "party:join", { code: party.code, token: selected.reply.token }));
      assert.deepEqual(recovered.enter, seat);
    } catch (error) {
      cell.outcome = "失败";
      cell.detail = error instanceof Error ? error.message : String(error);
    } finally {
      disconnectAll();
      cells.push(cell);
    }
    console.log(JSON.stringify(cell));
  }
}
if (!process.env.ENTRY_GAME || process.env.ENTRY_GAME.split(",").includes("di")) {
  const cell:Cell={game:"di",people:1,mode:"独立房",outcome:"通过",step:"普通房号直达普通画室"};
  try {
    const socket=await connect();
    const ordinary=ok(await ack(socket,"di:create",{name:"普通画室房主"})).snapshot as unknown as {code:string};
    await locate(ordinary.code,"game","di");
  } catch(error) { cell.outcome="失败";cell.detail=error instanceof Error?error.message:String(error); }
  finally { disconnectAll();cells.push(cell); }
  console.log(JSON.stringify(cell));
}
for (const game of snapshot.games.filter(game => ["dd", "rk", "rr", "sc"].includes(game.game))) {
  if (process.env.ENTRY_GAME && !process.env.ENTRY_GAME.split(",").includes(game.game)) continue;
  const counts = [...new Set([1, game.min - 1, game.min, Math.floor((game.min + game.max) / 2), game.max, game.max + 1])];
  const prefix = game.game;
  for (const people of counts) {
    const cell: Cell = { game: prefix, people, mode: "独立房", outcome: "通过", step: "创建独立房" };
    try {
      const host = await connect();
      const { code } = ok(await ack(host, prefix + ":create", {}));
      await locate(code, "game", prefix);
      const first = ok(await ack(host, prefix + ":claim", { code, name: "独立房房主" }));
      const seats = [{ socket: host, token: first.token }];
      const act = async (seat: typeof seats[number], command: object) => {
        const auth = { code, token: seat.token };
        if (prefix === "rr") return ack(seat.socket, "rr:lobby", { ...auth, action: command });
        const snap = ok(await ack(seat.socket, prefix + ":join", auth)).snapshot as unknown as { version: number; nextSeq: number };
        return ack(seat.socket, prefix + ":action", { ...auth, version: snap.version, seq: snap.nextSeq, action: command });
      };
      const count = Math.max(game.min, Math.min(game.max, people));
      if (prefix !== "rr") ok(await act(seats[0], { type: "SET_SETTINGS", count, ...(prefix === "rk" ? { variant: count > 4 ? "xp" : "classic" } : {}) }));
      for (let index = 1; index < people; index++) {
        cell.step = `第 ${index + 1} 人直接入座`;
        const socket = await connect();
        ok(await ack(socket, prefix + ":join", { code }));
        const claim = await ack(socket, prefix + ":claim", { code, name: "独立房玩家" + index });
        if (index >= game.max) {
          assert.equal(claim.ok, false);
          assert.match(claim.error ?? "", /满/);
        } else {
          seats.push({ socket, token: ok(claim).token });
        }
      }
      cell.step = "独立房准备并开局";
      if (prefix !== "rr") for (const seat of seats) ok(await act(seat, { type: prefix === "sc" ? "READY_LOBBY" : "READY" }));
      const start = await act(seats[0], { type: "START" });
      if (people < game.min) {
        assert.equal(start.ok, false);
        assert(start.error);
      } else {
        ok(start);
        const guest = seats[1];
        const auth = { code, token: guest.token };
        const prior = ok(await ack(guest.socket, prefix + ":join", auth)).snapshot as unknown as { mySeat: unknown; view?: unknown };
        guest.socket.disconnect();
        cell.step = "已开局，从新连接恢复座位";
        const after = ok(await ack(await connect(), prefix + ":join", auth)).snapshot as unknown as typeof prior;
        assert(after.view);
        assert.notEqual(after.mySeat, null);
        assert.equal(after.mySeat, prior.mySeat);
      }
    } catch (error) {
      cell.outcome = "失败";
      cell.detail = error instanceof Error ? error.message : String(error);
    } finally {
      disconnectAll();
      cells.push(cell);
    }
    console.log(JSON.stringify(cell));
  }
}
if (!process.env.ENTRY_GAME || process.env.ENTRY_GAME.split(",").includes("bf")) {
  for (const people of [1, 2, 3, 4, 5]) {
    const cell: Cell = { game: "bf", people, mode: "独立房", outcome: "通过", step: "创建房间" };
    try {
      const host = await connect();
      const { code } = ok(await ack(host, "bf:create", {}));
      await locate(code, "game", "bf");
      const seats: { socket: Socket; token: string }[] = [];
      for (let i = 0; i < people; i++) {
        const socket = i === 0 ? host : await connect();
        cell.step = `第 ${i + 1} 人直连房间`;
        ok(await ack(socket, "bf:join", { code }));
        const claim = await ack(socket, "bf:claim", { code, name: "魔王试炼玩家" + i });
        if (i === 4) {
          ok(claim);
          const snapshot = ok(await ack(socket, "bf:join", { code, token: claim.token })).snapshot as unknown as { me: string; seats: { id: string }[] };
          assert.equal(snapshot.seats.length, 4);
          assert(!snapshot.seats.some(seat => seat.id === snapshot.me), "超出四人时只允许观战");
          const pick = await ack(socket, "bf:lobby", { code, token: claim.token, action: { type: "PICK", race: "elf", cls: "warrior" } });
          assert.equal(pick.ok, false, "观战玩家不能占用座位");
          continue;
        }
        const { token } = ok(claim);
        seats.push({ socket, token });
        ok(await ack(socket, "bf:lobby", { code, token, action: { type: "PICK", race: ["troll", "halfling", "dwarf", "elf"][i], cls: "warrior" } }));
      }
      cell.step = "房主开局";
      const start = await ack(host, "bf:lobby", { code, token: seats[0].token, action: { type: "START" } });
      if (people < 2) {
        assert.equal(start.ok, false);
        assert(start.error);
      } else {
        ok(start);
        cell.step = "换连接恢复游戏凭证";
        const guest = seats[1];
        guest.socket.disconnect();
        const joined = ok(await ack(await connect(), "bf:join", { code, token: guest.token }));
        assert((joined.snapshot as unknown as { view?: unknown }).view);
      }
    } catch (error) {
      cell.outcome = "失败";
      cell.detail = error instanceof Error ? error.message : String(error);
    } finally {
      disconnectAll();
      cells.push(cell);
    }
    console.log(JSON.stringify(cell));
  }
}
if (!process.env.ENTRY_GAME || process.env.ENTRY_GAME.split(",").includes("wt")) {
  type WTState = { version: number; mySeat: string; stage: string; view?: unknown };
  async function wt<T>(socket: Socket, event: string, payload: object): Promise<T> {
    const reply = await socket.timeout(5000).emitWithAck("wt:" + event, payload);
    assert.equal(reply.ok, true, reply.error);
    return reply.data;
  }
  for (const people of [1, 3, 4, 8, 12, 13]) {
    const cell: Cell = { game: "wt", people, mode: "独立房", outcome: "通过", step: "创建房间" };
    try {
      const host = await connect();
      const { code } = await wt<{ code: string }>(host, "create", { capacity: Math.max(4, Math.min(12, people)) });
      await locate(code, "game", "wt");
      const seats: { socket: Socket; token: string; playerId: string }[] = [];
      for (let i = 0; i < people; i++) {
        const socket = i === 0 ? host : await connect();
        const payload = { code, name: "女巫镇玩家" + i, claimKey: randomUUID() };
        cell.step = `第 ${i + 1} 人认领席位`;
        if (i === 12) {
          const full = await socket.timeout(5000).emitWithAck("wt:claim", payload);
          assert.equal(full.ok, false);
          assert.match(full.error, /FULL/);
          continue;
        }
        seats.push({ socket, ...await wt<{ token: string; playerId: string }>(socket, "claim", payload) });
      }
      const action = async (seat: typeof seats[number], command: object) => {
        const before = await wt<WTState>(seat.socket, "join", { code, token: seat.token });
        return wt<WTState>(seat.socket, "action", { code, request: { requestId: randomUUID(), version: before.version, action: command } });
      };
      cell.step = "准备并尝试开局";
      for (const seat of seats) await action(seat, { type: "READY", ready: true });
      if (people < 4) await assert.rejects(action(seats[0], { type: "START" }), /FULL|COUNT|PLAYER/);
      else {
        const started = await action(seats[0], { type: "START" });
        assert.equal(started.stage, "game");
        assert(started.view);
        cell.step = "开局后按凭证恢复原席位";
        const player = seats[1];
        const previous = await wt<WTState>(player.socket, "join", { code, token: player.token });
        player.socket.disconnect();
        const after = await wt<WTState>(await connect(), "join", { code, token: player.token });
        assert.equal(after.mySeat, previous.mySeat);
        assert(after.view);
      }
    } catch (error) {
      cell.outcome = "失败";
      cell.detail = error instanceof Error ? error.message : String(error);
    } finally {
      disconnectAll();
      cells.push(cell);
    }
    console.log(JSON.stringify(cell));
  }
}
const report = process.env.ENTRY_REPORT ?? "output/entry-matrix.json";
mkdirSync(dirname(report), { recursive: true });
writeFileSync(report, JSON.stringify(cells, null, 2));
if (cells.some(cell => cell.outcome === "失败")) process.exitCode = 1;
