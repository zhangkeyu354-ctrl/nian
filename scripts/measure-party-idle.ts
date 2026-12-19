import { io } from "socket.io-client";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const duration = Number(process.env.PARTY_IDLE_MS ?? 600_000);
const traffic = async () => (await (await fetch(base + "/api/health")).json()).traffic.ws as Array<[string, [number, number]]>;
const before = new Map(await traffic());
const clients = [];
let inboundWireBytes = 0;
let inboundPackets = 0;
let setupWireBytes = 0;
let setupPackets = 0;
try {
  let code = "";
  for (let n = 0; n < 4; n++) {
    const socket = io(base, { transports: ["websocket"], autoConnect: false });
    socket.io.on("open", () => socket.io.engine.on("packet", packet => {
      inboundPackets++;
      const data = packet.data;
      inboundWireBytes += 1 + 2 + (typeof data === "string" ? Buffer.byteLength(data) : data?.byteLength ?? 0);
    }));
    clients.push(socket);
    socket.connect();
    await new Promise<void>(resolve => socket.once("connect", resolve));
    const joined = await socket.timeout(8000).emitWithAck(n ? "party:join" : "party:create", n ? { code, name: `测量${n + 1}` } : { name: "测量1", mode: "voice" }) as { ok: boolean; code: string; token: string; snapshot: { modeVersion: number } };
    if (!joined.ok) throw Error("party join failed");
    code = joined.code;
    const voice = await socket.timeout(8000).emitWithAck("voice:join", { code, token: joined.token, modeVersion: joined.snapshot.modeVersion }) as { ok: boolean };
    if (!voice.ok) throw Error("voice join failed");
  }
  setupWireBytes = inboundWireBytes; setupPackets = inboundPackets;
  inboundWireBytes = 0; inboundPackets = 0;
  await new Promise(resolve => setTimeout(resolve, duration));
  const after = new Map(await traffic());
  const rows = [...after].filter(([name]) => name.startsWith("party:") || name.startsWith("voice:")).map(([name, [bytes, count]]) => {
    const prior = before.get(name) ?? [0, 0];
    return { event: name, bytes: bytes - prior[0], messages: count - prior[1] };
  });
  console.log(JSON.stringify({ code, durationMs: duration, rows, totalPayloadBytes: rows.reduce((sum, row) => sum + row.bytes, 0), setupWireBytesEstimate: setupWireBytes, setupPackets, idleWireBytesEstimate: inboundWireBytes, idlePackets: inboundPackets, totalWireBytesEstimate: setupWireBytes + inboundWireBytes }, null, 2));
} finally { clients.forEach(socket => socket.disconnect()); }
