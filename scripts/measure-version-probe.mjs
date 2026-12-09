import { io } from "socket.io-client";

const base = process.env.BASE ?? "http://127.0.0.1:3334";
const call = (socket, event, request) => socket.timeout(5000).emitWithAck(event, request);
const sockets = Array.from({ length: 4 }, () => io(base));
try {
  const created = await call(sockets[0], "ps:create", { name: "房主" });
  if (!created.ok) throw Error(created.error);
  const code = created.code;
  for (let i = 0; i < 4; i++) {
    const joined = await call(sockets[i], "ps:join", { code });
    if (!joined.ok) throw Error(joined.error);
    const claimed = await call(sockets[i], "ps:claim", { code, name: i ? "玩家" + i : "房主" });
    if (!claimed.ok) throw Error(claimed.error);
  }
  let sent = 0, received = 0, probes = 0;
  for (const socket of sockets) {
    socket.io.engine.on("packetCreate", packet => { sent += Buffer.byteLength(String(packet.data ?? "")); });
    socket.io.engine.on("packet", packet => { received += Buffer.byteLength(String(packet.data ?? "")); });
  }
  for (let round = 0; round < 3; round++) {
    await Promise.all(sockets.map(async socket => {
      const answer = await call(socket, "room:version:ps", { code });
      if (!answer.ok || typeof answer.version !== "number") throw Error(answer.error ?? "版本响应无效");
      probes++;
    }));
  }
  console.log(JSON.stringify({ probes, sent, received, payloadBytesPerProbe: (sent + received) / probes, projectedPayloadBytesPerHour: (sent + received) / probes * 4 * 3600 / 5 }));
} finally {
  for (const socket of sockets) socket.disconnect();
}
